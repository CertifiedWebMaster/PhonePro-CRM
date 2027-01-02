import { useState } from 'react';
import { PhoneIncoming, RefreshCw, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { twilioVoiceClient } from '../lib/twilioVoice';

export function CallerVerify({ onRefresh }: { onRefresh: (verifiedNumber: string) => void }) {
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState<{ number: string; validationCode: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (!number.trim()) return;
    setBusy(true);
    try {
      const result = await twilioVoiceClient.verifyCaller(number.trim(), name.trim());
      setCode(result);
      toast.success(`Twilio is calling ${result.number} now.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start caller ID verification.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <PhoneIncoming size={15} className="text-[#8BF000]" />
        <span className="text-xs font-bold text-[var(--text-primary)]">
          Verify a Real Cell / Office Caller ID with Twilio
        </span>
      </div>
      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
        Twilio will call your number immediately. Answer and dial the 6-digit code shown below to
        authorize it as a live outbound Caller ID.
      </p>
      <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2">
        <input
          type="tel"
          className="field-input font-mono text-xs"
          placeholder="(407) 555-2345"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
        <input
          type="text"
          className="field-input text-xs"
          placeholder="Label, e.g. Renova Main"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="button"
          className="btn-primary text-xs justify-center"
          disabled={!number.trim() || busy}
          onClick={() => void start()}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : null}
          {busy ? 'Calling…' : 'Verify number'}
        </button>
      </div>

      {code && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#8BF000]/35 bg-[#8BF000]/10 px-4 py-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Enter this code when Twilio calls {code.number}
            </div>
            <div className="font-mono text-2xl font-extrabold tracking-[0.28em] text-[#8BF000] mt-0.5">
              {code.validationCode}
            </div>
          </div>
          <button
            type="button"
            className="btn-secondary !py-1.5 !px-3 text-xs"
            onClick={() => {
              onRefresh(code.number);
              setCode(null);
              setNumber('');
              setName('');
            }}
          >
            <RefreshCw size={13} />
            I entered it — refresh
          </button>
        </div>
      )}
    </div>
  );
}
