import { useEffect, useRef, useState } from 'react';
import { Sparkles, Wand2, SkipForward, Check, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  localNowString,
  OUTCOMES,
  type DispositionDraft,
  type OutcomeKey,
} from '../types';
import { streamTidyNotes, suggestCallOutcome } from '../lib/ai';

interface DispositionPanelProps {
  callId: string | null;
  contactName: string;
  value: DispositionDraft;
  onChange: (next: DispositionDraft) => void;
  canSave: boolean;
  saving: boolean;
  qualified: boolean;
  onSave: (advance: boolean) => void;
  onSkip: () => void;
}

export function DispositionPanel({
  callId,
  contactName,
  value,
  onChange,
  canSave,
  saving,
  qualified,
  onSave,
  onSkip,
}: DispositionPanelProps) {
  const [tidying, setTidying] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [autoPicking, setAutoPicking] = useState(false);
  const [aiPicked, setAiPicked] = useState(false);
  const [aiReason, setAiReason] = useState('');
  const manualRef = useRef(false);
  const lastAutoNotesRef = useRef('');
  const activeCallIdRef = useRef<string | null>(callId);
  const debounceRef = useRef<number | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  activeCallIdRef.current = callId;

  useEffect(() => {
    setAiReason('');
    setAiPicked(false);
    setAutoPicking(false);
    manualRef.current = false;
    lastAutoNotesRef.current = '';
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }, [callId]);

  const setPatch = (patch: Partial<DispositionDraft>) => {
    onChange({ ...valueRef.current, ...patch });
  };

  useEffect(() => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const trimmed = value.notes.trim();
    if (
      !callId ||
      manualRef.current ||
      value.outcome ||
      suggesting ||
      trimmed.length < 18 ||
      trimmed === lastAutoNotesRef.current
    ) {
      return;
    }

    let cancelled = false;
    const expectedCallId = callId;
    debounceRef.current = window.setTimeout(() => {
      if (cancelled || manualRef.current || valueRef.current.outcome) return;
      lastAutoNotesRef.current = trimmed;
      setAutoPicking(true);
      void suggestCallOutcome({
        notes: trimmed,
        local_now: localNowString(),
        contactName,
        qualified,
      })
        .then((res) => {
          if (
            cancelled ||
            manualRef.current ||
            valueRef.current.outcome ||
            activeCallIdRef.current !== expectedCallId
          ) {
            return;
          }
          setAiReason(res.reason || '');
          setAiPicked(true);
          onChange({
            ...valueRef.current,
            outcome: res.outcome,
            ...(res.callback_at ? { callbackAt: res.callback_at } : {}),
            ...(res.appointment_at ? { appointmentAt: res.appointment_at } : {}),
          });
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setAutoPicking(false);
        });
    }, 1800);

    return () => {
      cancelled = true;
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
    // Intentionally track primitive fields only to prevent timer thrashing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, value.notes, value.outcome, contactName, qualified, suggesting]);

  const handlePickOutcome = (key: OutcomeKey) => {
    manualRef.current = true;
    setAiPicked(false);
    setAutoPicking(false);
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setPatch({ outcome: key });
  };

  const handleSuggest = async () => {
    const notes = valueRef.current.notes.trim();
    if (!notes) {
      toast.error('Add a few call notes first so AI can suggest the outcome.');
      return;
    }
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setAutoPicking(false);
    setSuggesting(true);
    try {
      const res = await suggestCallOutcome({
        notes,
        local_now: localNowString(),
        contactName,
        qualified,
      });
      setAiReason(res.reason || '');
      setAiPicked(false);
      setPatch({
        outcome: res.outcome,
        ...(res.callback_at ? { callbackAt: res.callback_at } : {}),
        ...(res.appointment_at ? { appointmentAt: res.appointment_at } : {}),
      });
      toast.success('AI suggested an outcome from your notes.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to suggest outcome.');
    } finally {
      setSuggesting(false);
    }
  };

  const handleTidyNotes = async () => {
    const notes = valueRef.current.notes.trim();
    if (!notes) {
      toast.error('Type some rough notes to tidy up.');
      return;
    }
    setTidying(true);
    let accumulated = '';
    try {
      await streamTidyNotes(notes, valueRef.current.outcome, (chunk) => {
        accumulated += chunk;
        setPatch({ notes: accumulated });
      });
      toast.success('Notes tidied.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to tidy notes.');
    } finally {
      setTidying(false);
    }
  };

  return (
    <section id="dialer-disposition" className="surface-panel p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Call outcome & notes</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Log the result to update the queue and automatically promote leads.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={tidying || !value.notes.trim()}
            onClick={handleTidyNotes}
            className="btn-secondary !py-1.5 !px-3 text-xs"
          >
            {tidying ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
            Tidy notes
          </button>
          <button
            type="button"
            disabled={suggesting || !value.notes.trim()}
            onClick={handleSuggest}
            className="btn-secondary !py-1.5 !px-3 text-xs"
          >
            {suggesting ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            Suggest outcome
          </button>
        </div>
      </div>

      {/* Outcome selector grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {OUTCOMES.map((o) => {
          const selected = value.outcome === o.key;
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => handlePickOutcome(o.key)}
              className={`px-3 py-2.5 rounded-lg border text-xs font-medium text-left transition-colors whitespace-nowrap ${
                selected
                  ? o.activeCls
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>

      {autoPicking && !value.outcome && (
        <div className="flex items-center gap-2 text-xs text-sky-600 dark:text-indigo-300 bg-sky-500/10 border border-sky-500/25 rounded-lg px-3.5 py-2.5 animate-pulse">
          <Loader2 size={14} className="animate-spin shrink-0" />
          <span>AI is reading your notes to pick the outcome…</span>
        </div>
      )}

      {aiReason && !autoPicking && (
        <div className="flex items-start gap-2 text-xs text-sky-600 dark:text-indigo-300 bg-sky-500/10 border border-sky-500/25 rounded-lg px-3.5 py-2.5">
          <Sparkles size={14} className="shrink-0 mt-0.5" />
          <span>
            <strong className="font-semibold">{aiPicked ? 'AI pick: ' : 'AI suggestion: '}</strong>
            {aiReason}
          </span>
        </div>
      )}

      {/* Qualification warning for appointments */}
      {value.outcome === 'appointment' && !qualified && (
        <div className="flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3.5 py-2.5">
          <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" />
          <span>
            Confirm roof age (8+ yrs), active homeowners insurance, and decision-maker availability
            in the script checklist before booking an appointment.
          </span>
        </div>
      )}

      {/* Conditional date/time inputs */}
      {value.outcome === 'callback' && (
        <div className="space-y-1.5">
          <label className="field-label" htmlFor="dispo-callback-at">
            Callback date & time
          </label>
          <input
            id="dispo-callback-at"
            type="datetime-local"
            className="field-input max-w-xs"
            value={value.callbackAt}
            onChange={(e) => setPatch({ callbackAt: e.target.value })}
          />
        </div>
      )}

      {value.outcome === 'appointment' && (
        <div className="space-y-1.5">
          <label className="field-label" htmlFor="dispo-appointment-at">
            Inspection appointment date & time
          </label>
          <input
            id="dispo-appointment-at"
            type="datetime-local"
            className="field-input max-w-xs"
            value={value.appointmentAt}
            onChange={(e) => setPatch({ appointmentAt: e.target.value })}
          />
        </div>
      )}

      {/* Notes */}
      <div className="space-y-1.5">
        <label className="field-label" htmlFor="dispo-notes">
          Call notes
        </label>
        <textarea
          id="dispo-notes"
          rows={4}
          className="field-input resize-y"
          placeholder="Roof age, insurance carrier, homeowner availability, next steps..."
          value={value.notes}
          onChange={(e) => setPatch({ notes: e.target.value })}
        />
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          disabled={!callId || saving}
          onClick={onSkip}
          className="btn-secondary text-xs"
        >
          <SkipForward size={14} />
          Skip contact
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={!canSave || !value.outcome || saving}
            onClick={() => onSave(false)}
            className="btn-secondary text-xs"
          >
            Save & pause
          </button>
          <button
            type="button"
            disabled={!canSave || !value.outcome || saving}
            onClick={() => onSave(true)}
            className="btn-primary text-xs"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Save & dial next
          </button>
        </div>
      </div>
    </section>
  );
}
