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

export interface LiveCallHandlers {
  to: string;
  from: string;
  callId: string;
  onAccept: () => void;
  onDisconnect: () => void;
  onError: (message: string) => void;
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data.token !== 'string') {
      throw new Error(data.detail || 'Twilio Voice token is unavailable.');
    }
    return data.token;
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
          .catch(() => undefined);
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

  async connect(params: LiveCallHandlers): Promise<void> {
    const device = await this.ensureDevice();
    this.disconnect();
    const call = await device.connect({
      params: {
        call_id: params.callId,
        To: params.to,
        From: params.from,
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
      params.onError(err?.message || 'Twilio call encountered an error.');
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

  async fetchCallerIds(): Promise<TwilioCallerIdsResponse> {
    const headers = await this.fetchAuthHeader();
    const res = await fetch('/api/twilio/caller-ids', { headers });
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
}

export const twilioVoiceClient = new TwilioVoiceClient();
