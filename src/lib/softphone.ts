// Browser Softphone Audio Engine using Web Audio API
// Produces authentic North American ringback, DTMF keypad tones, connected chime, and hangup tone.

const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
};

class SoftphoneAudio {
  private ctx: AudioContext | null = null;
  private ringTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playDualTone(f1: number, f2: number, durationMs: number, volume = 0.06) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.frequency.value = f1;
    osc2.frequency.value = f2;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.setValueAtTime(volume, now + durationMs / 1000 - 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationMs / 1000 + 0.02);
    osc2.stop(now + durationMs / 1000 + 0.02);
  }

  startRinging() {
    this.stopRinging();
    // Standard US ringback: 440Hz + 480Hz, 1.4s on every 3.4s
    this.playDualTone(440, 480, 1200, 0.04);
    this.ringTimer = window.setInterval(() => {
      this.playDualTone(440, 480, 1200, 0.04);
    }, 3200);
  }

  stopRinging() {
    if (this.ringTimer !== null) {
      window.clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
  }

  playConnected() {
    this.stopRinging();
    this.playDualTone(523.25, 659.25, 160, 0.05);
  }

  playHangup() {
    this.stopRinging();
    this.playDualTone(380, 290, 200, 0.045);
  }

  playDigit(digit: string) {
    const pair = DTMF_FREQS[digit];
    if (!pair) return;
    this.playDualTone(pair[0], pair[1], 140, 0.07);
  }
}

export const softphoneAudio = new SoftphoneAudio();
