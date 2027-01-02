import { Call, Device } from '@twilio/voice-sdk';
import { auth } from './firebase';

export interface TwilioCallerIdItem {
  number: string;
  label: string;
  source: 'incoming' | 'verified';
}

export interface TwilioCallerIdsResponse {
  configured: boolean;
  default: string;
  numbers: TwilioCallerIdItem[];
}

export interface TwilioCallStatus {
  found: boolean;
  callId: string;
  status: string;
  duration: number;
}

export interface LiveCallHandlers {
  to: string;
  from: string;
  callId: string;
  onAccept: () => void;
  onDisconnect: () => void;
  onError: (message: string, code: number) => void;
}

const FATAL_RESET_CODES = new Set([31005, 31204, 31205, 20101]);

/** Converts Twilio Voice SDK errors into clear, actionable messages. */
export function friendlyTwilioError(err: unknown): string {
  const e = err as { code?: number | string; message?: string; name?: string } | null;
  const msg = String(e?.message || err || 'Call failed');
  const code = Number(e?.code || (/\((\d{4,5})\)/.exec(msg)?.[1] ?? 0));

  if (code === 31005) {
    return "Call couldn't connect to the dialing webhook (31005). Open Settings and click Reconnect Twilio, then verify the phone number is real and permitted on your Twilio account.";
  }
  if (code === 31000) {
    return 'Twilio lost the call connection (31000). Check your internet connection and try again.';
  }
  if (code === 31204 || code === 31205 || code === 20101) {
    return 'Your calling session expired. Try dialing again to refresh your Twilio connection.';
  }
  if (code === 31401 || code === 31403) {
    return 'Microphone permission is blocked. Allow microphone access in your browser settings and try again.';
  }
  if (code === 21210 || code === 21211 || code === 21214) {
    return 'Twilio rejected the phone number or caller ID. Use a valid phone number and a verified Twilio caller ID.';
  }
  if (code === 21219) {
    return 'Twilio trial accounts can only call verified numbers. Upgrade your Twilio account or verify this number in Settings.';
  }
  return msg;
}

/** Returns true for NANPA-reserved fictional 555-01xx US numbers that carriers cannot connect. */
export function isFictionalUsNumber(phone?: string | null): boolean {
  const digits = String(phone || '').replace(/\D/g, '');
  return /^1?\d{3}55501\d{2}$/.test(digits);
}

class TwilioVoiceClient {
  private device: Device | null = null;
  private activeCall: Call | null = null;
  private initPromise: Promise<Device> | null = null;

  private async fetchAuthHeader(): Promise<Record<string, string>> {
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in required to access Twilio Voice.');
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  }

  private async fetchToken(): Promise<string> {
    const headers = await this.fetchAuthHeader();
    const res = await fetch('/api/twilio/token', { headers });
    const data = (await res.json().catch(() => ({}))) as { token?: string; detail?: string };
    if (!res.ok || typeof data.token !== 'string') {
      throw new Error(data.detail || 'Twilio Voice token is unavailable.');
    }
    return data.token;
  }

  resetDevice(): void {
    this.disconnect();
    if (this.device) {
      try {
        this.device.destroy();
      } catch {
        // ignore
      }
      this.device = null;
    }
  }

  async ensureDevice(): Promise<Device> {
    if (this.device) return this.device;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const token = await this.fetchToken();
      const device = new Device(token, {
        codecPreferences: [Call.Codec.Opus, Call.Codec.PCMU],
        closeProtection: true,
        logLevel: 1,
      });
      device.on('tokenWillExpire', () => {
        void this.fetchToken()
          .then((fresh) => device.updateToken(fresh))
          .catch(() => this.resetDevice());
      });
      device.on('error', (err) => {
        const code = Number((err as { code?: number })?.code || 0);
        if (FATAL_RESET_CODES.has(code)) {
          this.resetDevice();
        }
      });
      this.device = device;
      return device;
    })();

    try {
      return await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async prepareCall(input: { callId: string; to: string; from: string }): Promise<void> {
    const headers = await this.fetchAuthHeader();
    const res = await fetch('/api/twilio/prepare-call', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(data.detail || 'Unable to register outbound call with Twilio.');
    }
  }

  async connect(params: LiveCallHandlers): Promise<void> {
    await this.prepareCall({
      callId: params.callId,
      to: params.to,
      from: params.from,
    });
    const device = await this.ensureDevice();
    this.disconnect();
    const call = await device.connect({
      params: {
        call_id: params.callId,
      },
    });
    this.activeCall = call;
    call.on('accept', () => params.onAccept());
    const finish = () => {
      if (this.activeCall === call) {
        this.activeCall = null;
      }
      params.onDisconnect();
    };
    call.on('disconnect', finish);
    call.on('cancel', finish);
    call.on('reject', finish);
    call.on('error', (err) => {
      const code = Number((err as { code?: number })?.code || 0);
      if (FATAL_RESET_CODES.has(code)) {
        this.resetDevice();
      }
      params.onError(friendlyTwilioError(err), code);
      finish();
    });
  }

  setMute(muted: boolean): void {
    if (this.activeCall) {
      this.activeCall.mute(muted);
    }
  }

  sendDigits(digits: string): void {
    if (this.activeCall && /^[0-9*#w]+$/.test(digits)) {
      this.activeCall.sendDigits(digits);
    }
  }

  disconnect(): void {
    if (this.activeCall) {
      try {
        this.activeCall.disconnect();
      } catch {
        // ignore if already ended
      }
      this.activeCall = null;
    }
  }

  destroy(): void {
    this.resetDevice();
  }

  async fetchCallerIds(forceRefresh = false): Promise<TwilioCallerIdsResponse> {
    const headers = await this.fetchAuthHeader();
    const qs = forceRefresh ? '?refresh=1' : '';
    const res = await fetch(`/api/twilio/caller-ids${qs}`, { headers });
    if (!res.ok) {
      return { configured: false, default: '', numbers: [] };
    }
    const data = (await res.json()) as Partial<TwilioCallerIdsResponse>;
    return {
      configured: Boolean(data.configured),
      default: typeof data.default === 'string' ? data.default : '',
      numbers: Array.isArray(data.numbers) ? data.numbers : [],
    };
  }

  async fetchCallStatus(callId: string): Promise<TwilioCallStatus | null> {
    try {
      const headers = await this.fetchAuthHeader();
      const res = await fetch(`/api/twilio/call-status/${encodeURIComponent(callId)}`, { headers });
      if (!res.ok) return null;
      return (await res.json()) as TwilioCallStatus;
    } catch {
      return null;
    }
  }

  async setupTwilio(): Promise<Record<string, unknown>> {
    const headers = await this.fetchAuthHeader();
    const res = await fetch('/api/twilio/setup', { method: 'POST', headers });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(String(data.detail || 'Could not connect Twilio browser calling.'));
    }
    this.resetDevice();
    return data;
  }

  async verifyCaller(
    number: string,
    name: string
  ): Promise<{ number: string; validationCode: string }> {
    const headers = await this.fetchAuthHeader();
    const res = await fetch('/api/twilio/verify-caller', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ number, name }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      number?: string;
      validationCode?: string;
      detail?: string;
    };
    if (!res.ok) {
      throw new Error(data.detail || 'Could not start caller ID verification.');
    }
    return {
      number: data.number || number,
      validationCode: data.validationCode || '',
    };
  }
}

export const twilioVoiceClient = new TwilioVoiceClient();
