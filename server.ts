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
import {
  candidateWebhookBases,
  createVoiceResponse,
  createVoiceToken,
  formatTwilioError,
  getPreparedCall,
  getTwilioCredDiagnostics,
  getTwilioCreds,
  hasTwilioCreds,
  isTwilioReady,
  listTwilioNumbers,
  loadTwilioState,
  normalizeE164,
  registerPreparedCall,
  resolvePublicBase,
  setupTwilioApp,
  updatePreparedCall,
  validateTwilioSignature,
  verifyTwilioCaller,
} from './server/twilioService.ts';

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

  // -------- TWILIO BROWSER CALLING (PHONEPRO-WORKING ENGINE) --------
  const publicBaseFromReq = (req: express.Request) =>
    resolvePublicBase({
      appUrl: process.env.APP_URL,
      forwardedHost: String(req.headers['x-forwarded-host'] || ''),
      host: String(req.headers.host || ''),
      forwardedProto: String(req.headers['x-forwarded-proto'] || req.protocol || 'https'),
      origin: String(req.headers.origin || ''),
    });

  let twilioSetupPromise: Promise<void> | null = null;

  async function ensureTwilioReady(req: express.Request) {
    const base = publicBaseFromReq(req);
    const current = loadTwilioState();
    const { sid } = getTwilioCreds();
    const stale =
      !current.updated_at || Date.now() - new Date(current.updated_at).getTime() > 10 * 60 * 1000;
    const needsSetup =
      hasTwilioCreds() &&
      sid.startsWith('AC') &&
      (!isTwilioReady(current) || current.base_url !== base || stale);

    if (!needsSetup) return current;

    if (!twilioSetupPromise) {
      twilioSetupPromise = (async () => {
        try {
          await setupTwilioApp(loadTwilioState(), base);
        } finally {
          twilioSetupPromise = null;
        }
      })();
    }

    try {
      await twilioSetupPromise;
    } catch (err) {
      const latest = loadTwilioState();
      if (!isTwilioReady(latest) || latest.base_url !== base) {
        throw new Error(formatTwilioError(err));
      }
    }
    return loadTwilioState();
  }

  function buildTwilioStatusPayload() {
    const state = loadTwilioState();
    const { sid, authToken } = getTwilioCreds();
    const hasCreds = hasTwilioCreds();
    const connected = isTwilioReady(state);
    const callerId = (process.env.TWILIO_CALLER_ID || '').trim();
    const webhookBase = state.base_url || (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    const mode: 'twilio_live' | 'browser_softphone' =
      hasCreds && sid.startsWith('AC') ? 'twilio_live' : 'browser_softphone';

    return {
      configured: connected || (hasCreds && sid.startsWith('AC')),
      hasCredentials: hasCreds,
      connected,
      mode,
      checks: {
        accountSid: Boolean(sid),
        authToken: Boolean(authToken),
        apiKey: Boolean(state.api_key_sid && state.api_key_secret),
        twimlApp: Boolean(state.twiml_app_sid),
        callerId: Boolean(callerId),
      },
      credDiagnostics: hasCreds ? getTwilioCredDiagnostics() : null,
      defaultCallerId: callerId,
      webhookBase,
      voiceWebhookUrl: `${webhookBase}/api/twilio/voice`,
    };
  }

  function verifiedTwilioWebhook(
    req: express.Request,
    routePath: string
  ): { params: Record<string, string>; base: string } | null {
    const state = loadTwilioState();
    const params: Record<string, string> = {};
    if (req.body && typeof req.body === 'object') {
      for (const [k, v] of Object.entries(req.body as Record<string, unknown>)) {
        params[k] = String(v ?? '');
      }
    }
    const queryIdx = req.originalUrl.indexOf('?');
    const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
    const sig = String(req.headers['x-twilio-signature'] || '');
    const bases = candidateWebhookBases({
      appUrl: process.env.APP_URL,
      forwardedHost: String(req.headers['x-forwarded-host'] || ''),
      host: String(req.headers.host || ''),
      forwardedProto: String(req.headers['x-forwarded-proto'] || req.protocol || 'https'),
      origin: String(req.headers.origin || ''),
      savedBase: state.base_url,
      savedApps: (state.apps || []).map((a) => a.base_url),
    });
    const matched = bases.find((b) =>
      validateTwilioSignature(`${b}${routePath}${query}`, params, sig)
    );
    if (!matched) {
      console.warn(`[twilio] Signature mismatch on ${routePath}`, {
        hasSignature: Boolean(sig),
        checkedBases: bases,
      });
      return null;
    }
    return { params, base: matched };
  }

  // Health / Twilio Voice status endpoint
  app.get('/api/twilio/status', (_req, res) => {
    res.json(buildTwilioStatusPayload());
  });

  // One-click auto-provision / reconnect Twilio TwiML App & Browser Token API Key
  app.post('/api/twilio/setup', requireFirebaseAuth, async (req, res) => {
    if (!hasTwilioCreds()) {
      res.status(409).json({
        detail: 'Add TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN in environment secrets first.',
      });
      return;
    }
    if (!getTwilioCreds().sid.startsWith('AC')) {
      res.status(400).json({
        detail:
          "The saved TWILIO_ACCOUNT_SID must start with 'AC' (an 'SK' value is an API key, not the Account SID).",
      });
      return;
    }
    try {
      await setupTwilioApp(loadTwilioState(), publicBaseFromReq(req));
      res.json(buildTwilioStatusPayload());
    } catch (err) {
      res.status(400).json({ detail: formatTwilioError(err) });
    }
  });

  // Register outbound call metadata server-side before device.connect() (PhonePro-Working flow)
  app.post('/api/twilio/prepare-call', requireFirebaseAuth, (req, res) => {
    const authUser = (req as { authUser?: { uid?: string } }).authUser;
    const agentId = (authUser?.uid || '').trim();
    const callId = String(req.body?.callId || '').trim().slice(0, 128);
    const to = normalizeE164(req.body?.to);
    const from =
      normalizeE164(req.body?.from) || normalizeE164(process.env.TWILIO_CALLER_ID);

    if (!callId || !agentId) {
      res.status(400).json({ detail: 'Valid callId and authenticated session are required.' });
      return;
    }
    if (!to) {
      res.status(400).json({ detail: 'Enter a valid destination phone number.' });
      return;
    }
    const prepared = registerPreparedCall({ callId, agentId, to, from });
    res.json({ ok: true, callId: prepared.callId, to: prepared.to, from: prepared.from });
  });

  // Read latest Twilio carrier status + duration captured by /api/twilio/dial-status
  app.get('/api/twilio/call-status/:callId', requireFirebaseAuth, (req, res) => {
    const authUser = (req as { authUser?: { uid?: string } }).authUser;
    const call = getPreparedCall(String(req.params.callId || ''));
    if (!call || (authUser?.uid && call.agentId !== authUser.uid)) {
      res.json({ found: false, callId: req.params.callId, status: '', duration: 0 });
      return;
    }
    res.json({
      found: true,
      callId: call.callId,
      status: call.status,
      duration: call.duration,
    });
  });

  // Authenticated Twilio Voice AccessToken (auto-provisions TwiML App + API Key when needed)
  app.get('/api/twilio/token', requireFirebaseAuth, async (req, res) => {
    if (!hasTwilioCreds()) {
      res.status(503).json({
        configured: false,
        mode: 'browser_softphone',
        detail: 'Live Twilio credentials are not configured. Using built-in browser softphone.',
      });
      return;
    }
    try {
      const state = await ensureTwilioReady(req);
      if (!isTwilioReady(state)) {
        res.status(409).json({
          configured: false,
          mode: 'browser_softphone',
          detail: "Twilio isn't connected yet. Open Settings and click Reconnect Twilio.",
        });
        return;
      }
      const authUser = (req as { authUser?: { uid?: string } }).authUser;
      const identity =
        (authUser?.uid || 'agent').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'agent';
      res.json({
        configured: true,
        mode: 'twilio_live',
        identity,
        token: createVoiceToken(state, identity),
      });
    } catch (err) {
      res.status(409).json({
        configured: false,
        mode: 'browser_softphone',
        detail: err instanceof Error ? err.message : 'Unable to create Twilio Voice token.',
      });
    }
  });

  // Authenticated Twilio Caller IDs listing (incoming + verified numbers via Twilio SDK)
  app.get('/api/twilio/caller-ids', requireFirebaseAuth, async (req, res) => {
    const defaultCallerId = (process.env.TWILIO_CALLER_ID || '').trim();
    if (!hasTwilioCreds() || !getTwilioCreds().sid.startsWith('AC')) {
      res.json({ configured: false, default: defaultCallerId, numbers: [] });
      return;
    }
    try {
      const forceRefresh = req.query.refresh === '1';
      const numbers = await listTwilioNumbers(forceRefresh);
      res.json({
        configured: true,
        default: defaultCallerId || numbers[0]?.number || '',
        numbers,
      });
    } catch (err) {
      res.status(400).json({
        configured: true,
        default: defaultCallerId,
        numbers: [],
        detail: formatTwilioError(err),
      });
    }
  });

  // Start Twilio phone verification call for adding a real cell/office caller ID
  app.post('/api/twilio/verify-caller', requireFirebaseAuth, async (req, res) => {
    const phone = normalizeE164(req.body?.number);
    if (!phone) {
      res.status(400).json({ detail: 'Enter a valid phone number.' });
      return;
    }
    if (!hasTwilioCreds() || !getTwilioCreds().sid.startsWith('AC')) {
      res.status(409).json({ detail: 'Twilio credentials are missing or invalid.' });
      return;
    }
    try {
      const validationCode = await verifyTwilioCaller(
        phone,
        String(req.body?.name || '').trim().slice(0, 60)
      );
      res.json({ number: phone, validationCode });
    } catch (err) {
      res.status(400).json({ detail: formatTwilioError(err) });
    }
  });

  // TwiML Voice webhook (signature-validated, uses prepared call binding & dial-status callback)
  app.post('/api/twilio/voice', express.urlencoded({ extended: false }), (req, res) => {
    const verified = verifiedTwilioWebhook(req, '/api/twilio/voice');
    if (!verified) {
      res.status(403).type('text/plain').send('Invalid Twilio signature');
      return;
    }
    const { params, base } = verified;
    const twiml = createVoiceResponse();
    const callId = String(params.call_id || '').trim();
    const prepared = callId ? getPreparedCall(callId) : undefined;

    if (prepared) {
      if (params.From && params.From !== `client:${prepared.agentId}`) {
        twiml.say('This call could not be verified. Please hang up and try dialing again.');
        res.type('application/xml').send(twiml.toString());
        return;
      }
      const callerId = prepared.from || normalizeE164(process.env.TWILIO_CALLER_ID);
      if (!callerId || !prepared.to) {
        updatePreparedCall(callId, { status: 'failed' });
        twiml.say('Missing caller ID or destination number. Please check Settings.');
        res.type('application/xml').send(twiml.toString());
        return;
      }
      updatePreparedCall(callId, {
        status: 'initiated',
        callSid: params.CallSid || null,
      });
      const dial = twiml.dial({
        callerId,
        answerOnBridge: true,
        timeout: 30,
        method: 'POST',
        action: `${base}/api/twilio/dial-status?call_id=${encodeURIComponent(callId)}`,
      });
      dial.number(prepared.to);
      res.type('application/xml').send(twiml.toString());
      return;
    }

    // Fallback check when invoked with direct To/From
    const to = normalizeE164(params.To);
    const from =
      normalizeE164(params.From) || normalizeE164(process.env.TWILIO_CALLER_ID);
    if (!to || !from) {
      twiml.say('This call could not be placed. Please hang up and try dialing again.');
      res.type('application/xml').send(twiml.toString());
      return;
    }
    const dial = twiml.dial({
      callerId: from,
      answerOnBridge: true,
      timeout: 30,
      method: 'POST',
      action: `${base}/api/twilio/dial-status`,
    });
    dial.number(to);
    res.type('application/xml').send(twiml.toString());
  });

  // TwiML Dial Status webhook (captures real carrier status + billable duration)
  app.post('/api/twilio/dial-status', express.urlencoded({ extended: false }), (req, res) => {
    const verified = verifiedTwilioWebhook(req, '/api/twilio/dial-status');
    if (!verified) {
      res.status(403).type('text/plain').send('Invalid Twilio signature');
      return;
    }
    const { params } = verified;
    const callId = String(req.query.call_id || '').trim();
    if (callId) {
      updatePreparedCall(callId, {
        status: params.DialCallStatus || 'completed',
        duration: Number.parseInt(params.DialCallDuration || '0', 10) || 0,
        dialSid: params.DialCallSid || null,
      });
    }
    res.type('application/xml').send(createVoiceResponse().toString());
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
