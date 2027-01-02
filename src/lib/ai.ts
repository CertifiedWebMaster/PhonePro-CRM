import type { AiProviderStyle, Contact, OutcomeKey } from '../types';

export interface TalkingPointsResponse {
  points: string[];
  objectionTip: string;
}

export interface SuggestOutcomeResponse {
  outcome: OutcomeKey;
  reason: string;
  callback_at?: string;
  appointment_at?: string;
}

export interface TwilioStatusResponse {
  configured: boolean;
  hasCredentials?: boolean;
  connected?: boolean;
  mode: 'twilio_live' | 'browser_softphone';
  checks: {
    accountSid: boolean;
    authToken: boolean;
    apiKey: boolean;
    twimlApp: boolean;
    callerId: boolean;
  };
  credDiagnostics?: {
    sid_length: number;
    token_length: number;
    sid_valid_format: boolean;
    token_valid_format: boolean;
    is_api_key: boolean;
    likely_swapped: boolean;
  } | null;
  defaultCallerId: string;
  webhookBase?: string;
  voiceWebhookUrl: string;
}

export async function fetchTalkingPoints(
  contact: Contact,
  listName: string,
  providerStyle: AiProviderStyle
): Promise<TalkingPointsResponse> {
  const res = await fetch('/api/ai/talking-points', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contact: {
        name: contact.name,
        phone: contact.phone,
        address: contact.address,
        notes: contact.notes,
      },
      listName,
      providerStyle: providerStyle === 'gemini_concise' ? 'concise' : 'conversational',
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Could not generate talking points.');
  }
  return data;
}

export async function suggestCallOutcome(params: {
  notes: string;
  local_now: string;
  contactName: string;
  qualified: boolean;
}): Promise<SuggestOutcomeResponse> {
  const res = await fetch('/api/ai/suggest-outcome', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Could not suggest call outcome.');
  }
  return data;
}

export async function streamTidyNotes(
  notes: string,
  outcome: string,
  onChunk: (text: string) => void
): Promise<void> {
  const res = await fetch('/api/ai/tidy-notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes, outcome }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Could not tidy notes.');
  }
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() || '';
    for (const block of lines) {
      const line = block.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;
      try {
        const parsed = JSON.parse(payload);
        if (parsed.error) throw new Error(parsed.error);
        if (parsed.text) onChunk(parsed.text);
      } catch (e) {
        if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
          throw e;
        }
      }
    }
  }
}

export async function fetchTwilioStatus(): Promise<TwilioStatusResponse> {
  const res = await fetch('/api/twilio/status');
  if (!res.ok) throw new Error('Unable to read voice engine status.');
  return res.json();
}

export async function geocodeAddress(
  address: string
): Promise<{ lat: number; lng: number } | null> {
  const res = await fetch('/api/geocode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address }),
  });
  if (res.status === 429) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return null;
  }
  if (!res.ok) return null;
  const data = await res.json();
  if (data?.quotaExceeded || data?.error?.status === 'RESOURCE_EXHAUSTED') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return null;
  }
  return data.coords || null;
}

export interface SmsBatchRecipient {
  contactId: string;
  name: string;
  phone: string;
  body: string;
}

export interface SmsBatchResultItem {
  contactId: string;
  to: string;
  status: 'queued' | 'sent' | 'simulated' | 'failed';
  providerSid: string;
  errorMessage: string;
}

export interface SmsBatchResponse {
  mode: 'twilio_live' | 'simulated';
  results: SmsBatchResultItem[];
}

export async function sendSmsBatch(
  from: string,
  recipients: SmsBatchRecipient[]
): Promise<SmsBatchResponse> {
  const res = await fetch('/api/sms/send-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, recipients }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Could not send SMS batch.');
  }
  return data;
}

export async function draftMarketingSms(params: {
  goal: string;
  category: string;
  includeOptOut: boolean;
}): Promise<{ campaignName: string; message: string }> {
  const res = await fetch('/api/ai/draft-sms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Could not draft SMS copy.');
  }
  return data;
}

export interface JarvisAction {
  label: string;
  detail: string;
  route: string;
}

export interface JarvisResponse {
  answer: string;
  highlights: string[];
  recommendedActions: JarvisAction[];
}

export async function askJarvis(params: {
  question: string;
  tradeName: string;
  context: Record<string, unknown>;
}): Promise<JarvisResponse> {
  const res = await fetch('/api/ai/jarvis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Jarvis is temporarily unavailable.');
  }
  return data;
}

export interface CallCoachResponse {
  summary: string;
  temperature: 'hot' | 'warm' | 'cold';
  leadScore: number;
  nextAction: string;
  objectionRebuttal: string;
}

export async function analyzeCallWithAi(params: {
  notes: string;
  contactName: string;
  tradeName: string;
  objection?: string;
}): Promise<CallCoachResponse> {
  const res = await fetch('/api/ai/call-summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Could not analyze call.');
  }
  return data;
}


