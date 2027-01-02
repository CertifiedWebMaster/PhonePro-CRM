import fs from 'fs';
import path from 'path';
import twilio from 'twilio';

const APP_NAME = 'Renova AutoDialer Browser Calling';
const CONFIG_DIR = path.resolve(process.cwd(), '.data');
const CONFIG_FILE = path.join(CONFIG_DIR, 'twilio-config.json');

export interface TwilioCallerNumber {
  number: string;
  label: string;
  source: 'incoming' | 'verified';
}

export interface TwilioAppEntry {
  base_url: string;
  sid: string;
}

export interface TwilioSettingsState {
  account_sid?: string;
  twiml_app_sid?: string;
  api_key_sid?: string;
  api_key_secret?: string;
  base_url?: string;
  apps?: TwilioAppEntry[];
  updated_at?: string;
}

export interface TwilioCredDiagnostics {
  sid_length: number;
  token_length: number;
  sid_valid_format: boolean;
  token_valid_format: boolean;
  is_api_key: boolean;
  likely_swapped: boolean;
}

export interface PreparedVoiceCall {
  callId: string;
  agentId: string;
  to: string;
  from: string;
  status: string;
  duration: number;
  callSid: string | null;
  dialSid: string | null;
  createdAt: number;
  updatedAt: number;
}

const cleanSecret = (raw: string | undefined): string =>
  (raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\s+/g, '');

export function normalizeE164(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const digits = s.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  if (s.startsWith('+') && digits.length >= 7 && digits.length <= 15) return `+${digits}`;
  if (digits.length >= 7 && digits.length <= 15) return `+${digits}`;
  return '';
}

export function getTwilioCreds(): { sid: string; authToken: string } {
  return {
    sid: cleanSecret(process.env.TWILIO_ACCOUNT_SID),
    authToken: cleanSecret(process.env.TWILIO_AUTH_TOKEN),
  };
}

export function getTwilioCredDiagnostics(): TwilioCredDiagnostics {
  const { sid, authToken } = getTwilioCreds();
  const sidValid = /^AC[a-f0-9]{32}$/i.test(sid);
  const tokenValid = /^[a-f0-9]{32}$/i.test(authToken);
  const isApiKey = sid.startsWith('SK');
  const likelySwapped = !sidValid && /^AC[a-f0-9]{32}$/i.test(authToken);
  return {
    sid_length: sid.length,
    token_length: authToken.length,
    sid_valid_format: sidValid,
    token_valid_format: tokenValid,
    is_api_key: isApiKey,
    likely_swapped: likelySwapped,
  };
}

export function formatTwilioError(err: unknown): string {
  const msg = String((err as Error)?.message || err || 'Unknown Twilio error');
  const code = Number((err as { code?: number | string })?.code || 0);
  const diag = getTwilioCredDiagnostics();
  if (code === 20003 || /invalid username|authenticate/i.test(msg)) {
    if (diag.is_api_key) {
      return "TWILIO_ACCOUNT_SID starts with 'SK' (an API key). Replace it with your 34-character 'AC' Account SID from Twilio Console.";
    }
    if (diag.likely_swapped) {
      return 'Your TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN look swapped. Swap them in Secrets and try again.';
    }
    if (!diag.sid_valid_format) {
      return `Your TWILIO_ACCOUNT_SID format looks invalid (${diag.sid_length} chars; expected 34 characters starting with AC). Update it in Secrets.`;
    }
    if (!diag.token_valid_format) {
      return `Your TWILIO_AUTH_TOKEN format looks invalid (${diag.token_length} chars; expected 32 hex characters). Update it in Secrets.`;
    }
    return 'Twilio rejected your credentials (invalid Account SID or Auth Token). Copy the exact 34-char Account SID (AC...) and Auth Token from Twilio Console > Account Info into Secrets.';
  }
  return `Twilio rejected the request: ${msg}`;
}

export function hasTwilioCreds(): boolean {
  const { sid, authToken } = getTwilioCreds();
  return Boolean(sid && authToken);
}

export function getTwilioClient() {
  const { sid, authToken } = getTwilioCreds();
  return twilio(sid, authToken);
}

let cachedState: TwilioSettingsState | null = null;

export function loadTwilioState(): TwilioSettingsState {
  if (cachedState) return cachedState;
  const envFallback: TwilioSettingsState = {
    account_sid: cleanSecret(process.env.TWILIO_ACCOUNT_SID) || undefined,
    twiml_app_sid: cleanSecret(process.env.TWILIO_TWIML_APP_SID) || undefined,
    api_key_sid: cleanSecret(process.env.TWILIO_API_KEY) || undefined,
    api_key_secret: cleanSecret(process.env.TWILIO_API_SECRET) || undefined,
    base_url: (process.env.APP_URL || '').trim().replace(/\/+$/, '') || undefined,
    apps: [],
  };
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as TwilioSettingsState;
      cachedState = {
        ...envFallback,
        ...raw,
        // Always let explicit env vars take precedence if provided
        twiml_app_sid: raw.twiml_app_sid || envFallback.twiml_app_sid,
        api_key_sid: raw.api_key_sid || envFallback.api_key_sid,
        api_key_secret: raw.api_key_secret || envFallback.api_key_secret,
      };
      return cachedState;
    }
  } catch {
    // ignore corrupt cache file
  }
  cachedState = envFallback;
  return cachedState;
}

export function saveTwilioState(next: TwilioSettingsState): TwilioSettingsState {
  cachedState = next;
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // ignore disk errors in read-only runtimes
  }
  return cachedState;
}

export function isTwilioReady(s: TwilioSettingsState | undefined): boolean {
  const { sid } = getTwilioCreds();
  return Boolean(
    hasTwilioCreds() &&
      sid.startsWith('AC') &&
      s &&
      s.account_sid === sid &&
      s.twiml_app_sid &&
      s.api_key_sid &&
      s.api_key_secret
  );
}

const stripTrailingSlash = (u: string) => u.trim().replace(/\/+$/, '');
const firstHeaderVal = (v?: string | null) => (v || '').split(',')[0].trim();

function isLocalHost(host: string): boolean {
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(host);
}

function isInternalPreviewHost(host: string): boolean {
  return /^ais-(dev|pre)-/i.test(host);
}

function extractOrigin(raw?: string | null): string {
  const s = (raw || '').trim();
  if (!s.startsWith('http://') && !s.startsWith('https://')) return '';
  try {
    return new URL(s).origin;
  } catch {
    return '';
  }
}

export interface PublicBaseInput {
  appUrl?: string | null;
  forwardedHost?: string | null;
  host?: string | null;
  forwardedProto?: string | null;
  origin?: string | null;
}

/**
 * Resolves the publicly reachable origin for Twilio webhooks.
 * Prefers public reverse-proxy hosts over auth-gated preview hosts so Twilio POST callbacks succeed.
 */
export function resolvePublicBase(input: PublicBaseInput): string {
  const xfHost = firstHeaderVal(input.forwardedHost);
  const host = firstHeaderVal(input.host);
  const protoHeader = firstHeaderVal(input.forwardedProto);
  const origin = extractOrigin(input.origin);
  const appUrl = stripTrailingSlash(input.appUrl || '');

  for (const candidateHost of [xfHost, host]) {
    if (candidateHost && !isLocalHost(candidateHost) && !isInternalPreviewHost(candidateHost)) {
      return `https://${candidateHost}`;
    }
  }
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (!isLocalHost(originHost) && !isInternalPreviewHost(originHost)) {
        return origin;
      }
    } catch {
      // ignore invalid origin
    }
  }
  if (appUrl && (appUrl.startsWith('https://') || appUrl.startsWith('http://'))) {
    return appUrl;
  }
  const fallbackHost = xfHost || host || 'localhost:3000';
  const fallbackProto = isLocalHost(fallbackHost) ? 'http' : protoHeader || 'https';
  return `${fallbackProto}://${fallbackHost}`;
}

export interface CandidateWebhookBasesInput extends PublicBaseInput {
  savedBase?: string | null;
  savedApps?: Array<string | null | undefined>;
}

export function candidateWebhookBases(input: CandidateWebhookBasesInput): string[] {
  const out = new Set<string>();
  const add = (raw?: string | null) => {
    const clean = stripTrailingSlash(raw || '');
    if (clean && (clean.startsWith('https://') || clean.startsWith('http://'))) {
      out.add(clean);
    }
  };
  add(resolvePublicBase(input));
  const xfHost = firstHeaderVal(input.forwardedHost);
  const host = firstHeaderVal(input.host);
  for (const h of [xfHost, host]) {
    if (h) {
      add(`https://${h}`);
      add(`http://${h}`);
    }
  }
  add(input.savedBase);
  add(input.appUrl);
  add(extractOrigin(input.origin));
  for (const a of input.savedApps || []) {
    add(a);
  }
  return Array.from(out);
}

/**
 * Auto-provisions / updates the Twilio TwiML App webhook URL and Browser Token API Key.
 * Mirrors PhonePro-Working so only TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN are required.
 */
export async function setupTwilioApp(
  existing: TwilioSettingsState | undefined,
  baseUrl: string
): Promise<TwilioSettingsState> {
  const client = getTwilioClient();
  const { sid } = getTwilioCreds();
  const out: TwilioSettingsState =
    existing?.account_sid === sid ? { ...existing } : {};

  const apps = [...(out.apps || [])].filter((a) => a.base_url && a.sid);
  if (out.twiml_app_sid && out.base_url && !apps.some((a) => a.sid === out.twiml_app_sid)) {
    apps.push({ base_url: out.base_url, sid: out.twiml_app_sid });
  }

  const voiceUrl = `${stripTrailingSlash(baseUrl)}/api/twilio/voice`;
  let mine = apps.find((a) => a.base_url === stripTrailingSlash(baseUrl));
  if (mine) {
    await client.applications(mine.sid).update({ voiceUrl, voiceMethod: 'POST' });
  } else {
    const host = baseUrl.split('//').pop()?.slice(0, 40) || 'app';
    const created = await client.applications.create({
      friendlyName: `${APP_NAME} (${host})`,
      voiceUrl,
      voiceMethod: 'POST',
    });
    mine = { base_url: stripTrailingSlash(baseUrl), sid: created.sid };
    apps.push(mine);
  }

  if (!out.api_key_sid || !out.api_key_secret) {
    const key = await client.newKeys.create({ friendlyName: 'Renova AutoDialer browser tokens' });
    out.api_key_sid = key.sid;
    out.api_key_secret = key.secret;
  }

  out.account_sid = sid;
  out.base_url = stripTrailingSlash(baseUrl);
  out.twiml_app_sid = mine.sid;
  out.apps = apps;
  out.updated_at = new Date().toISOString();

  return saveTwilioState(out);
}

let cachedNumbers: { numbers: TwilioCallerNumber[]; fetchedAt: number } | null = null;

export async function listTwilioNumbers(forceRefresh = false): Promise<TwilioCallerNumber[]> {
  if (!forceRefresh && cachedNumbers && Date.now() - cachedNumbers.fetchedAt < 60_000) {
    return cachedNumbers.numbers;
  }
  const client = getTwilioClient();
  const [incoming, outgoing] = await Promise.all([
    client.incomingPhoneNumbers.list({ limit: 100 }),
    client.outgoingCallerIds.list({ limit: 100 }),
  ]);

  const seen = new Set<string>();
  const numbers: TwilioCallerNumber[] = [];
  for (const n of incoming) {
    if (seen.has(n.phoneNumber)) continue;
    seen.add(n.phoneNumber);
    numbers.push({
      number: n.phoneNumber,
      label: n.friendlyName || n.phoneNumber,
      source: 'incoming',
    });
  }
  for (const n of outgoing) {
    if (seen.has(n.phoneNumber)) continue;
    seen.add(n.phoneNumber);
    numbers.push({
      number: n.phoneNumber,
      label: n.friendlyName || n.phoneNumber,
      source: 'verified',
    });
  }
  cachedNumbers = { numbers, fetchedAt: Date.now() };
  return numbers;
}

export async function verifyTwilioCaller(phoneNumber: string, friendlyName: string): Promise<string> {
  const client = getTwilioClient();
  const res = await client.validationRequests.create({
    phoneNumber,
    friendlyName: friendlyName || phoneNumber,
  });
  cachedNumbers = null;
  return String(res.validationCode ?? '');
}

export function createVoiceToken(settings: TwilioSettingsState, identity: string): string {
  const { sid } = getTwilioCreds();
  const { AccessToken } = twilio.jwt;
  const { VoiceGrant } = AccessToken;
  const token = new AccessToken(sid, settings.api_key_sid || '', settings.api_key_secret || '', {
    identity,
    ttl: 3600,
  });
  token.addGrant(
    new VoiceGrant({ outgoingApplicationSid: settings.twiml_app_sid, incomingAllow: false })
  );
  return token.toJwt();
}

export function validateTwilioSignature(
  url: string,
  params: Record<string, string>,
  signature: string
): boolean {
  const { authToken } = getTwilioCreds();
  if (!authToken || !signature) return false;
  return twilio.validateRequest(authToken, signature, url, params);
}

export function createVoiceResponse() {
  return new twilio.twiml.VoiceResponse();
}

// In-memory registry binding prepared calls to authenticated agent UIDs & capturing dial-status webhooks
const voiceCalls = new Map<string, PreparedVoiceCall>();
const CALL_TTL_MS = 6 * 60 * 60 * 1000;

function pruneOldCalls(): void {
  const cutoff = Date.now() - CALL_TTL_MS;
  for (const [id, c] of voiceCalls.entries()) {
    if (c.updatedAt < cutoff) voiceCalls.delete(id);
  }
}

export function registerPreparedCall(input: {
  callId: string;
  agentId: string;
  to: string;
  from: string;
}): PreparedVoiceCall {
  pruneOldCalls();
  const now = Date.now();
  const record: PreparedVoiceCall = {
    callId: input.callId,
    agentId: input.agentId,
    to: input.to,
    from: input.from,
    status: 'queued',
    duration: 0,
    callSid: null,
    dialSid: null,
    createdAt: now,
    updatedAt: now,
  };
  voiceCalls.set(input.callId, record);
  return record;
}

export function getPreparedCall(callId: string): PreparedVoiceCall | undefined {
  return voiceCalls.get(callId);
}

export function updatePreparedCall(
  callId: string,
  patch: Partial<Pick<PreparedVoiceCall, 'status' | 'duration' | 'callSid' | 'dialSid'>>
): PreparedVoiceCall | undefined {
  const existing = voiceCalls.get(callId);
  if (!existing) return undefined;
  const updated: PreparedVoiceCall = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };
  voiceCalls.set(callId, updated);
  return updated;
}
