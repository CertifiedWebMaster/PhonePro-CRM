import { useState } from 'react';
import {
  Phone,
  PhoneOff,
  PhoneCall,
  Mic,
  MicOff,
  Pause,
  Play,
  Hash,
  PhoneMissed,
  MapPin,
  Mail,
} from 'lucide-react';
import { fmtDur, type Contact } from '../types';

export type DialPhase = 'idle' | 'connecting' | 'ringing' | 'live' | 'wrapup' | 'done';

interface LiveDockProps {
  phase: DialPhase;
  contact: Contact | null;
  listName: string;
  callerId: string;
  seconds: number;
  muted: boolean;
  held: boolean;
  onToggleMute: () => void;
  onToggleHold: () => void;
  onSimulateAnswer: () => void;
  onHangup: () => void;
  onDigit: (digit: string) => void;
  onQuickNoAnswer: () => void;
  noAnswerBusy: boolean;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

const PHASE_COPY: Record<DialPhase, { label: string; color: string }> = {
  idle: { label: 'Ready to dial', color: 'text-[var(--text-secondary)]' },
  connecting: { label: 'Connecting…', color: 'text-amber-400' },
  ringing: { label: 'Ringing prospect', color: 'text-amber-500 animate-pulse' },
  live: { label: 'Connected · Live call', color: 'text-emerald-500' },
  wrapup: { label: 'Call ended · Log outcome', color: 'text-sky-500' },
  done: { label: 'List complete', color: 'text-[#8BF000]' },
};

export function LiveDock({
  phase,
  contact,
  listName,
  callerId,
  seconds,
  muted,
  held,
  onToggleMute,
  onToggleHold,
  onSimulateAnswer,
  onHangup,
  onDigit,
  onQuickNoAnswer,
  noAnswerBusy,
}: LiveDockProps) {
  const [padOpen, setPadOpen] = useState(false);
  const [dtmfTrail, setDtmfTrail] = useState('');
  const active = phase === 'ringing' || phase === 'live';
  const meta =
    phase === 'live' && held
      ? { label: 'On hold · Timer paused', color: 'text-amber-500' }
      : PHASE_COPY[phase];

  const handleDigit = (d: string) => {
    setDtmfTrail((prev) => (prev + d).slice(-16));
    onDigit(d);
  };

  return (
    <section
      id="dialer-live-dock"
      className={`surface-panel p-5 sm:p-6 transition-colors ${
        phase === 'live' && !held
          ? 'border-[#8BF000]/50'
          : phase === 'ringing' || (phase === 'live' && held)
            ? 'border-amber-500/45'
            : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`font-semibold ${meta.color}`}>{meta.label}</span>
            {listName && (
              <>
                <span className="text-[var(--text-muted)]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[var(--text-secondary)] truncate max-w-[260px]">
                  {listName}
                </span>
              </>
            )}
            {callerId && (
              <>
                <span className="text-[var(--text-muted)]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                  From {callerId}
                </span>
              </>
            )}
          </div>

          {contact ? (
            <>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight truncate">
                {contact.name || 'Unnamed Homeowner'}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
                <span className="font-mono text-base font-semibold text-emerald-500 tabular-nums">
                  {contact.phone}
                </span>
                {contact.address && (
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] text-xs sm:text-sm">
                    <MapPin size={14} className="text-[var(--text-muted)] shrink-0" />
                    <span className="truncate max-w-[360px]">{contact.address}</span>
                  </span>
                )}
                {contact.email && (
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] text-xs">
                    <Mail size={13} className="text-[var(--text-muted)] shrink-0" />
                    <span>{contact.email}</span>
                  </span>
                )}
              </div>
              {contact.attempts > 1 && (
                <p className="text-xs text-[var(--text-secondary)]">
                  Attempt #{contact.attempts}
                  {contact.notes ? ` · Prior note: ${contact.notes.slice(0, 120)}` : ''}
                </p>
              )}
            </>
          ) : (
            <div className="pt-1">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {phase === 'done' ? 'Nothing left to dial' : 'No active call'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                {phase === 'done'
                  ? 'Every eligible contact in this list has been dialed. Requeue unanswered numbers or import a new Excel/CSV sheet.'
                  : 'Select a dialing list above and click Start dialing, or choose any contact from the queue below.'}
              </p>
            </div>
          )}
        </div>

        {/* Right: Timer + Call Controls */}
        <div className="flex flex-col items-end gap-3 shrink-0">
          <div className="flex items-center gap-3">
            {phase === 'live' && !held && (
              <div className="flex items-end gap-1 h-5" aria-hidden="true">
                <span className="w-1 h-2 bg-[#8BF000] rounded-sm animate-pulse" />
                <span className="w-1 h-4 bg-[#8BF000] rounded-sm animate-pulse" />
                <span className="w-1 h-3 bg-[#8BF000] rounded-sm animate-pulse" />
                <span className="w-1 h-5 bg-[#8BF000] rounded-sm animate-pulse" />
              </div>
            )}
            <span className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
              {fmtDur(seconds)}
            </span>
          </div>

          {active && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {phase === 'ringing' && (
                <button
                  type="button"
                  onClick={onSimulateAnswer}
                  className="btn-primary text-xs !py-2"
                >
                  <PhoneCall size={15} />
                  Prospect answered
                </button>
              )}

              {phase === 'live' && (
                <button
                  type="button"
                  onClick={onToggleHold}
                  className={`btn-secondary text-xs !py-2 ${
                    held ? '!border-amber-500/60 !text-amber-500' : ''
                  }`}
                >
                  {held ? <Play size={15} /> : <Pause size={15} />}
                  {held ? 'Resume' : 'Hold'}
                </button>
              )}

              <button
                type="button"
                onClick={onToggleMute}
                className={`btn-secondary text-xs !py-2 ${
                  muted ? '!border-amber-500/60 !text-amber-500' : ''
                }`}
              >
                {muted ? <MicOff size={15} /> : <Mic size={15} />}
                {muted ? 'Unmute' : 'Mute'}
              </button>

              <button
                type="button"
                onClick={() => setPadOpen((v) => !v)}
                className={`btn-secondary text-xs !py-2 ${
                  padOpen ? '!border-[#8BF000]/60 !text-[#8BF000]' : ''
                }`}
              >
                <Hash size={15} />
                Keypad
              </button>

              <button
                type="button"
                disabled={noAnswerBusy}
                onClick={onQuickNoAnswer}
                className="btn-secondary text-xs !py-2"
              >
                <PhoneMissed size={15} />
                No answer
              </button>

              <button type="button" onClick={onHangup} className="btn-danger text-xs !py-2">
                <PhoneOff size={15} />
                End call
              </button>
            </div>
          )}

          {phase === 'wrapup' && contact && (
            <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
              <Phone size={13} className="text-[#8BF000]" />
              <span>Select an outcome below to save and advance</span>
            </div>
          )}
        </div>
      </div>

      {/* Expandable DTMF Dialpad */}
      {active && padOpen && (
        <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-start justify-between gap-4">
          <div className="text-xs text-[var(--text-secondary)]">
            <div>Send DTMF keypad tones</div>
            {dtmfTrail && (
              <div className="mt-1 font-mono text-sm text-[var(--text-primary)] tracking-widest">
                {dtmfTrail}
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 w-48">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handleDigit(k)}
                className="h-10 rounded-lg bg-[var(--bg-elevated)] hover:border-[#8BF000]/60 border border-[var(--border-subtle)] font-mono text-sm font-semibold text-[var(--text-primary)] transition-colors"
              >
                {k}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
