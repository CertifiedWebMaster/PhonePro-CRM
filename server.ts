import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  clampLookbackDays,
  getRecentScrapedPermits,
  getScraperStatus,
  requireFirebaseAuth,
  runPermitScrape,
  sanitizeCounties,
  startPermitScraperScheduler,
  updateScraperConfig,
  type CountySourceId,
} from './server/permitScraper.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const VALID_OUTCOMES = [
  'interested',
  'appointment',
  'not_interested',
  'voicemail',
  'no_answer',
  'busy',
  'wrong_number',
  'callback',
  'do_not_call',
] as const;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Simple in-memory geocode cache to avoid redundant Nominatim requests
const geocodeCache = new Map<string, { lat: number; lng: number } | null>();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Health / Twilio Voice status endpoint
  app.get('/api/twilio/status', (_req, res) => {
    const accountSid = Boolean(process.env.TWILIO_ACCOUNT_SID);
    const authToken = Boolean(process.env.TWILIO_AUTH_TOKEN);
    const apiKey = Boolean(process.env.TWILIO_API_KEY && process.env.TWILIO_API_SECRET);
    const twimlApp = Boolean(process.env.TWILIO_TWIML_APP_SID);
    const callerId = process.env.TWILIO_CALLER_ID || '';
    const liveReady = accountSid && authToken && apiKey && twimlApp && Boolean(callerId);

    res.json({
      configured: liveReady,
      mode: liveReady ? 'twilio_live' : 'browser_softphone',
      checks: {
        accountSid,
        authToken,
        apiKey,
        twimlApp,
        callerId: Boolean(callerId),
      },
      defaultCallerId: callerId,
      voiceWebhookUrl: `${process.env.APP_URL || ''}/api/twilio/voice`,
    });
  });

  // Authenticated Twilio Voice AccessToken (HS256 JWT matching Twilio's AccessToken spec)
  app.get('/api/twilio/token', requireFirebaseAuth, (req, res) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID || '';
    const apiKey = process.env.TWILIO_API_KEY || '';
    const apiSecret = process.env.TWILIO_API_SECRET || '';
    const twimlAppSid = process.env.TWILIO_TWIML_APP_SID || '';

    if (!accountSid || !apiKey || !apiSecret || !twimlAppSid) {
      res.status(503).json({
        configured: false,
        mode: 'browser_softphone',
        detail: 'Live Twilio Voice credentials are not configured. Using built-in browser softphone.',
      });
      return;
    }

    const authUser = (req as { authUser?: { uid?: string } }).authUser;
    const rawIdentity = (authUser?.uid || 'agent').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'agent';
    const now = Math.floor(Date.now() / 1000);
    const exp = now + 3600;

    const b64url = (input: string | Buffer) =>
      Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'HS256', cty: 'twilio-fpa;v=1' }));
    const payload = b64url(
      JSON.stringify({
        jti: `${apiKey}-${now}-${crypto.randomBytes(4).toString('hex')}`,
        iss: apiKey,
        sub: accountSid,
        iat: now,
        nbf: now,
        exp,
        grants: {
          identity: rawIdentity,
          voice: {
            incoming: { allow: false },
            outgoing: { application_sid: twimlAppSid },
          },
        },
      })
    );
    const signature = b64url(
      crypto.createHmac('sha256', apiSecret).update(`${header}.${payload}`).digest()
    );

    res.json({
      configured: true,
      mode: 'twilio_live',
      identity: rawIdentity,
      expiresAt: new Date(exp * 1000).toISOString(),
      token: `${header}.${payload}.${signature}`,
    });
  });

  // Authenticated Twilio Caller IDs listing (reads real Twilio incoming + verified numbers when configured)
  app.get('/api/twilio/caller-ids', requireFirebaseAuth, async (_req, res) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID || '';
    const authToken = process.env.TWILIO_AUTH_TOKEN || '';
    const defaultCallerId = process.env.TWILIO_CALLER_ID || '';

    if (!accountSid || !authToken) {
      res.json({
        configured: false,
        default: defaultCallerId,
        numbers: [],
      });
      return;
    }

    try {
      const authHeader = `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`;
      const base = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}`;
      const [incRes, verRes] = await Promise.all([
        fetch(`${base}/IncomingPhoneNumbers.json?PageSize=30`, {
          headers: { Authorization: authHeader },
          signal: AbortSignal.timeout(8000),
        }),
        fetch(`${base}/OutgoingCallerIds.json?PageSize=30`, {
          headers: { Authorization: authHeader },
          signal: AbortSignal.timeout(8000),
        }),
      ]);

      const numbers: Array<{ number: string; label: string; source: 'incoming' | 'verified' }> = [];
      const seen = new Set<string>();
      const pushNum = (num: unknown, label: unknown, source: 'incoming' | 'verified') => {
        if (typeof num !== 'string' || !num.trim() || seen.has(num.trim())) return;
        seen.add(num.trim());
        numbers.push({
          number: num.trim(),
          label: typeof label === 'string' && label.trim() ? label.trim() : num.trim(),
          source,
        });
      };

      if (incRes.ok) {
        const inc = (await incRes.json()) as {
          incoming_phone_numbers?: Array<{ phone_number?: string; friendly_name?: string }>;
        };
        (inc.incoming_phone_numbers || []).forEach((n) => pushNum(n.phone_number, n.friendly_name, 'incoming'));
      }
      if (verRes.ok) {
        const ver = (await verRes.json()) as {
          outgoing_caller_ids?: Array<{ phone_number?: string; friendly_name?: string }>;
        };
        (ver.outgoing_caller_ids || []).forEach((n) => pushNum(n.phone_number, n.friendly_name, 'verified'));
      }

      res.json({
        configured: true,
        default: defaultCallerId || numbers[0]?.number || '',
        numbers,
      });
    } catch (err) {
      console.error('Twilio caller-ids lookup error:', err instanceof Error ? err.message : err);
      res.status(502).json({
        configured: true,
        default: defaultCallerId,
        numbers: [],
        detail: 'Unable to reach Twilio REST API for caller IDs.',
      });
    }
  });

  // TwiML Voice webhook for live Twilio Voice apps
  app.post('/api/twilio/voice', express.urlencoded({ extended: false }), (req, res) => {
    const to = typeof req.body?.To === 'string' ? req.body.To.replace(/[^\d+]/g, '') : '';
    const from =
      typeof req.body?.From === 'string'
        ? req.body.From.replace(/[^\d+]/g, '')
        : (process.env.TWILIO_CALLER_ID || '').replace(/[^\d+]/g, '');
    const safeTo = to.slice(0, 20);
    const safeFrom = from.slice(0, 20);
    if (!safeTo || safeTo.replace(/\D/g, '').length < 7) {
      res.type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response><Say>Invalid destination number.</Say></Response>');
      return;
    }
    res.type('text/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?><Response><Dial callerId="${safeFrom}" record="record-from-answer-dual"><Number>${safeTo}</Number></Dial></Response>`
    );
  });

  // AI Talking Points (Interactions API with gemini-helium)
  app.post('/api/ai/talking-points', async (req, res) => {
    try {
      const { contact, listName, providerStyle } = req.body || {};
      if (!contact || typeof contact !== 'object') {
        res.status(400).json({ detail: 'Contact details are required.' });
        return;
      }

      const ai = getAiClient();
      const contactSummary = [
        contact.name ? `Homeowner: ${String(contact.name).slice(0, 120)}` : '',
        contact.address ? `Property Address: ${String(contact.address).slice(0, 240)}` : '',
        contact.phone ? `Phone: ${String(contact.phone).slice(0, 40)}` : '',
        listName ? `Campaign List: ${String(listName).slice(0, 120)}` : '',
        contact.notes ? `Prior Notes: ${String(contact.notes).slice(0, 500)}` : '',
        contact.extraFields && typeof contact.extraFields === 'object'
          ? `Additional Record Fields: ${JSON.stringify(contact.extraFields).slice(0, 500)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const toneHint =
        providerStyle === 'concise'
          ? 'Keep each bullet ultra-brief (under 14 words) for fast cold-call scanning.'
          : 'Make each bullet warm, conversational, and directly usable verbatim on a live call.';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a top-performing outbound sales coach for Renova Restoration & Roofing. Generate tailored, compliant call talking points for scheduling qualified free roof, attic, and interior moisture inspections (8+ year old roof, active leaks or storm exposure, active homeowners insurance, decision-makers present). Never promise insurance approval or claim coverage. Return valid JSON only.',
        input: `${toneHint}\n\nGenerate 4 tailored talking points and 1 likely objection response for this contact:\n${contactSummary}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              points: {
                type: 'array',
                items: { type: 'string' },
                description: '4 short, tailored talking points for the rep.',
              },
              objectionTip: {
                type: 'string',
                description: '1 concise rebuttal tip for the most likely homeowner hesitation.',
              },
            },
            required: ['points', 'objectionTip'],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim());
      res.json({
        points: Array.isArray(parsed.points) ? parsed.points.slice(0, 6) : [],
        objectionTip: typeof parsed.objectionTip === 'string' ? parsed.objectionTip : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate talking points.';
      console.error('AI talking-points error:', message);
      res.status(502).json({ detail: message });
    }
  });

  // AI Suggest Outcome from raw call notes
  app.post('/api/ai/suggest-outcome', async (req, res) => {
    try {
      const { notes, local_now, contactName, qualified } = req.body || {};
      const cleanNotes = typeof notes === 'string' ? notes.trim().slice(0, 2000) : '';
      if (!cleanNotes) {
        res.status(400).json({ detail: 'Call notes are required to suggest an outcome.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You classify outbound roofing inspection call notes into one of these exact outcome keys: ${VALID_OUTCOMES.join(', ')}. If the notes mention a specific callback date/time or appointment date/time relative to the provided local_now, convert it to an HTML datetime-local string (YYYY-MM-DDTHH:MM). If the contact is NOT marked qualified (${Boolean(qualified)}), prefer "callback" or "interested" over "appointment" unless notes explicitly state an inspection was booked. Return JSON only.`,
        input: `Local current time: ${String(local_now || new Date().toISOString()).slice(0, 80)}\nContact: ${String(contactName || 'Homeowner').slice(0, 120)}\nQualification checklist complete: ${Boolean(qualified)}\nCall notes:\n${cleanNotes}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              outcome: {
                type: 'string',
                enum: [...VALID_OUTCOMES],
              },
              reason: {
                type: 'string',
                description: 'One short sentence explaining why this outcome fits.',
              },
              callback_at: {
                type: 'string',
                description: 'Optional YYYY-MM-DDTHH:MM if a callback time was mentioned, else empty string.',
              },
              appointment_at: {
                type: 'string',
                description: 'Optional YYYY-MM-DDTHH:MM if an appointment time was mentioned, else empty string.',
              },
            },
            required: ['outcome', 'reason'],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim());
      const outcome = VALID_OUTCOMES.includes(parsed.outcome) ? parsed.outcome : 'interested';
      res.json({
        outcome,
        reason: typeof parsed.reason === 'string' ? parsed.reason : '',
        callback_at: typeof parsed.callback_at === 'string' ? parsed.callback_at : '',
        appointment_at: typeof parsed.appointment_at === 'string' ? parsed.appointment_at : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to suggest outcome.';
      console.error('AI suggest-outcome error:', message);
      res.status(502).json({ detail: message });
    }
  });

  // AI Tidy Notes (streaming SSE text response)
  app.post('/api/ai/tidy-notes', async (req, res) => {
    try {
      const { notes, outcome } = req.body || {};
      const cleanNotes = typeof notes === 'string' ? notes.trim().slice(0, 2000) : '';
      if (!cleanNotes) {
        res.status(400).json({ detail: 'Enter some rough notes first.' });
        return;
      }

      const ai = getAiClient();
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      const stream = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        stream: true,
        system_instruction:
          'Rewrite messy outbound sales call notes into crisp, professional, factual CRM notes (2-4 concise sentences or short bullet points). Preserve every concrete detail (roof age, insurance carrier, decision-maker, agreed time, phone/address notes). Do not invent details. Output plain text only, no markdown headers.',
        input: `Selected outcome: ${String(outcome || 'unspecified').slice(0, 40)}\nRough notes:\n${cleanNotes}`,
        generation_config: { thinking_level: 'minimal' },
      });

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
        }
      }
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to tidy notes.';
      console.error('AI tidy-notes error:', message);
      if (!res.headersSent) {
        res.status(502).json({ detail: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Geocode proxy for Live Map (Google Maps Geocoding API v4 server-side, Nominatim fallback)
  app.post('/api/geocode', async (req, res) => {
    try {
      const address = typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 240) : '';
      if (!address) {
        res.status(400).json({ detail: 'Address required.' });
        return;
      }
      if (geocodeCache.has(address)) {
        res.json({ coords: geocodeCache.get(address) });
        return;
      }

      const gmpKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
      if (gmpKey) {
        try {
          const encoded = encodeURIComponent(address);
          const gmpRes = await fetch(
            `https://geocode.googleapis.com/v4/geocode/address/${encoded}?regionCode=us&languageCode=en`,
            {
              headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': gmpKey,
                'X-Goog-FieldMask': 'results.location,results.formattedAddress',
                'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
              },
            }
          );
          if (gmpRes.status === 429) {
            res.status(429).json({
              coords: null,
              quotaExceeded: true,
              error: { status: 'RESOURCE_EXHAUSTED' },
            });
            return;
          }
          if (gmpRes.ok) {
            const gmpData = (await gmpRes.json()) as {
              results?: Array<{ location?: { latitude?: number; longitude?: number } }>;
              error?: { status?: string };
            };
            if (gmpData.error?.status === 'RESOURCE_EXHAUSTED') {
              res.status(429).json({ coords: null, quotaExceeded: true, error: gmpData.error });
              return;
            }
            const loc = gmpData.results?.[0]?.location;
            if (typeof loc?.latitude === 'number' && typeof loc?.longitude === 'number') {
              const coords = { lat: loc.latitude, lng: loc.longitude };
              geocodeCache.set(address, coords);
              res.json({ coords, provider: 'google_maps' });
              return;
            }
          }
        } catch {
          // Fall through to Nominatim backup if network hiccups
        }
      }

      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
      const response = await fetch(url, {
        headers: { 'User-Agent': 'AutoDialer-Workspace/1.0' },
      });
      if (!response.ok) {
        res.json({ coords: null });
        return;
      }
      const data = (await response.json()) as Array<{ lat?: string; lon?: string }>;
      const first = data?.[0];
      const coords =
        first && first.lat && first.lon
          ? { lat: Number(first.lat), lng: Number(first.lon) }
          : null;
      geocodeCache.set(address, coords);
      res.json({ coords, provider: 'nominatim' });
    } catch {
      res.json({ coords: null });
    }
  });

  // Mass SMS Marketing Batch Sender (Twilio REST API when configured, or Built-In Simulator)
  app.post('/api/sms/send-batch', async (req, res) => {
    try {
      const fromRaw = typeof req.body?.from === 'string' ? req.body.from.trim() : '';
      const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];

      if (recipients.length === 0 || recipients.length > 250) {
        res.status(400).json({ detail: 'Provide between 1 and 250 recipients per batch.' });
        return;
      }

      const sid = process.env.TWILIO_ACCOUNT_SID || '';
      const token = process.env.TWILIO_AUTH_TOKEN || '';
      const envFrom = process.env.TWILIO_CALLER_ID || '';
      const twilioLive = Boolean(sid && token);
      const effectiveFrom = (envFrom || fromRaw).replace(/[^\d+]/g, '');

      const results: Array<{
        contactId: string;
        to: string;
        status: 'queued' | 'sent' | 'simulated' | 'failed';
        providerSid: string;
        errorMessage: string;
      }> = [];

      for (const item of recipients) {
        const contactId = String(item?.contactId || '').slice(0, 128);
        const toRaw = String(item?.phone || '').trim();
        const digits = toRaw.replace(/\D/g, '');
        const normalizedTo = digits.length === 10 ? `+1${digits}` : toRaw.startsWith('+') ? `+${digits}` : `+${digits}`;
        const body = String(item?.body || '').trim().slice(0, 1200);

        if (digits.length < 10 || !body) {
          results.push({
            contactId,
            to: toRaw || 'Invalid',
            status: 'failed',
            providerSid: '',
            errorMessage: digits.length < 10 ? 'Invalid phone number format.' : 'Empty message body.',
          });
          continue;
        }

        if (twilioLive && effectiveFrom) {
          try {
            const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
            const params = new URLSearchParams({
              To: normalizedTo,
              From: effectiveFrom,
              Body: body,
            });
            const twRes = await fetch(
              `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Basic ${authHeader}`,
                  'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: params.toString(),
              }
            );
            const twData = (await twRes.json()) as { sid?: string; message?: string };
            if (!twRes.ok) {
              results.push({
                contactId,
                to: toRaw,
                status: 'failed',
                providerSid: '',
                errorMessage: String(twData.message || `Twilio error (${twRes.status})`).slice(0, 280),
              });
            } else {
              results.push({
                contactId,
                to: toRaw,
                status: 'queued',
                providerSid: String(twData.sid || '').slice(0, 128),
                errorMessage: '',
              });
            }
          } catch (err) {
            results.push({
              contactId,
              to: toRaw,
              status: 'failed',
              providerSid: '',
              errorMessage: (err instanceof Error ? err.message : 'Network error').slice(0, 280),
            });
          }
        } else {
          // Built-in Simulator mode when Twilio credentials are not set
          const simSid = `SM_SIM_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
          results.push({
            contactId,
            to: toRaw,
            status: 'simulated',
            providerSid: simSid,
            errorMessage: '',
          });
        }
      }

      res.json({
        mode: twilioLive && effectiveFrom ? 'twilio_live' : 'simulated',
        results,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to process SMS batch.';
      console.error('SMS batch error:', message);
      res.status(500).json({ detail: message });
    }
  });

  // AI Marketing SMS Copywriter (Gemini Interactions API)
  app.post('/api/ai/draft-sms', async (req, res) => {
    try {
      const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim().slice(0, 400) : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.slice(0, 60) : 'storm_alert';
      const includeOptOut = req.body?.includeOptOut !== false;

      if (!goal) {
        res.status(400).json({ detail: 'Describe your SMS marketing goal first.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You write high-converting, compliant outbound SMS marketing copy for Florida Roof Consultants. Keep messages crisp and human (aim for 150-290 characters total). Use merge tags like {{first_name}}, {{address}}, or {{rep_name}} naturally where helpful. Never promise insurance claim approval or guaranteed coverage. Return JSON only.',
        input: `Campaign category: ${category}\nGoal: ${goal}\nInclude opt-out footer ("Reply STOP to opt out."): ${includeOptOut}\n\nGenerate a suggested campaign title and SMS message body.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              campaignName: { type: 'string', description: 'Short descriptive campaign name.' },
              message: { type: 'string', description: 'Ready-to-send SMS copy with merge tags.' },
            },
            required: ['campaignName', 'message'],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim());
      res.json({
        campaignName: typeof parsed.campaignName === 'string' ? parsed.campaignName : '',
        message: typeof parsed.message === 'string' ? parsed.message : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to draft SMS message.';
      console.error('AI draft-sms error:', message);
      res.status(502).json({ detail: message });
    }
  });

  // AI Jarvis Workspace Command Center (Gemini Interactions API)
  app.post('/api/ai/jarvis', async (req, res) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 800) : '';
      const tradeName = typeof req.body?.tradeName === 'string' ? req.body.tradeName.slice(0, 80) : 'Home Services';
      const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};

      if (!question) {
        res.status(400).json({ detail: 'Enter a question or command for Jarvis.' });
        return;
      }

      const ai = getAiClient();
      const contextJson = JSON.stringify(context).slice(0, 12000);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are Jarvis, the AI Operations & Sales Intelligence Assistant for Renova Restoration & Roofing (${tradeName}). Answer questions strictly from the provided live workspace snapshot (leads, calls, estimates, jobs, team reps). Be concrete, cite exact customer names, rep names, dollar amounts, and counts when present. If a dataset is empty, state that clearly and give the next step. Return valid JSON only.`,
        input: `Manager / Rep Question:\n${question}\n\nLive Workspace Snapshot:\n${contextJson}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string', description: 'Clear, direct executive answer grounded in the live data.' },
              highlights: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 5 bullet insights with specific names, counts, or dollar amounts.',
              },
              recommendedActions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    detail: { type: 'string' },
                    route: { type: 'string', description: 'App route like /leads, /dialer, /estimates, /jobs, /calendar, /map, /campaigns, /team' },
                  },
                  required: ['label', 'detail', 'route'],
                },
              },
            },
            required: ['answer', 'highlights', 'recommendedActions'],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim());
      res.json({
        answer: typeof parsed.answer === 'string' ? parsed.answer : 'Analysis complete.',
        highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 6) : [],
        recommendedActions: Array.isArray(parsed.recommendedActions) ? parsed.recommendedActions.slice(0, 4) : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Jarvis could not process your request.';
      console.error('AI jarvis error:', message);
      res.status(502).json({ detail: message });
    }
  });

  // AI Call Summary, Lead Temperature & Live Objection Handling
  app.post('/api/ai/call-summary', async (req, res) => {
    try {
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 2500) : '';
      const contactName = typeof req.body?.contactName === 'string' ? req.body.contactName.slice(0, 120) : 'Customer';
      const tradeName = typeof req.body?.tradeName === 'string' ? req.body.tradeName.slice(0, 80) : 'Home Services';
      const objection = typeof req.body?.objection === 'string' ? req.body.objection.trim().slice(0, 300) : '';

      if (!notes && !objection) {
        res.status(400).json({ detail: 'Provide call notes or an objection to analyze.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are an elite real-time outbound sales coach for ${tradeName}. Summarize the call, score lead quality (1-100), classify temperature (hot, warm, or cold), suggest the single best next follow-up action, and give a verbatim compliant rebuttal for any homeowner objection. Return JSON only.`,
        input: `Contact: ${contactName}\nCall notes / transcript:\n${notes || '(none yet)'}\nHomeowner objection:\n${objection || '(none specified)'}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              temperature: { type: 'string', enum: ['hot', 'warm', 'cold'] },
              leadScore: { type: 'integer' },
              nextAction: { type: 'string' },
              objectionRebuttal: { type: 'string' },
            },
            required: ['summary', 'temperature', 'leadScore', 'nextAction', 'objectionRebuttal'],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim());
      res.json({
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        temperature: ['hot', 'warm', 'cold'].includes(parsed.temperature) ? parsed.temperature : 'warm',
        leadScore: Math.max(1, Math.min(100, Math.round(Number(parsed.leadScore) || 65))),
        nextAction: typeof parsed.nextAction === 'string' ? parsed.nextAction : '',
        objectionRebuttal: typeof parsed.objectionRebuttal === 'string' ? parsed.objectionRebuttal : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze call.';
      console.error('AI call-summary error:', message);
      res.status(502).json({ detail: message });
    }
  });

  // -------- COUNTY RE-ROOF PERMIT SCRAPER (AUTHENTICATED) --------

  app.get('/api/permits/scraper/status', requireFirebaseAuth, (_req, res) => {
    res.json(getScraperStatus());
  });

  app.get('/api/permits/scraper/recent', requireFirebaseAuth, (req, res) => {
    const days = clampLookbackDays(req.query.days ?? 7);
    const rawCounty = typeof req.query.county === 'string' ? req.query.county : 'all';
    const county: CountySourceId | 'all' =
      rawCounty === 'miami-dade' || rawCounty === 'orlando' ? rawCounty : 'all';
    const data = getRecentScrapedPermits({ days, county });
    const status = getScraperStatus();
    res.json({
      ...data,
      total: data.permits.length,
      lastRunAt: status.lastRunAt,
      nextRunAt: status.nextRunAt,
      isRunning: status.isRunning,
    });
  });

  app.post('/api/permits/scraper/run', requireFirebaseAuth, async (req, res) => {
    try {
      const lookbackDays =
        req.body?.lookbackDays !== undefined ? clampLookbackDays(req.body.lookbackDays) : undefined;
      const counties =
        req.body?.counties !== undefined ? sanitizeCounties(req.body.counties) : undefined;
      const run = await runPermitScrape({
        trigger: 'manual',
        lookbackDays,
        counties,
      });
      const recent = getRecentScrapedPermits({ days: run.lookbackDays });
      res.json({
        run,
        status: getScraperStatus(),
        cutoffDate: recent.cutoffDate,
        lookbackDays: recent.lookbackDays,
        permits: recent.permits,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to run permit scraper.';
      const statusCode = message.includes('already running') ? 409 : 502;
      res.status(statusCode).json({ detail: message });
    }
  });

  app.post('/api/permits/scraper/config', requireFirebaseAuth, (req, res) => {
    const patch: {
      autoRunEnabled?: boolean;
      lookbackDays?: number;
      counties?: CountySourceId[];
    } = {};
    if (typeof req.body?.autoRunEnabled === 'boolean') {
      patch.autoRunEnabled = req.body.autoRunEnabled;
    }
    if (req.body?.lookbackDays !== undefined) {
      patch.lookbackDays = clampLookbackDays(req.body.lookbackDays);
    }
    if (req.body?.counties !== undefined) {
      patch.counties = sanitizeCounties(req.body.counties);
    }
    const updated = updateScraperConfig(patch);
    res.json({ config: updated, status: getScraperStatus() });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AutoDialer server listening on http://0.0.0.0:${PORT}`);
    startPermitScraperScheduler();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
