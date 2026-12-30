import { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, Loader2 } from 'lucide-react';
import { fetchTalkingPoints } from '../lib/ai';
import type { AiProviderStyle, Contact } from '../types';

interface TalkingPointsProps {
  contact: Contact | null;
  listName: string;
  providerStyle: AiProviderStyle;
}

export function TalkingPoints({ contact, listName, providerStyle }: TalkingPointsProps) {
  const [points, setPoints] = useState<string[]>([]);
  const [objectionTip, setObjectionTip] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async (target: Contact) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchTalkingPoints(target, listName, providerStyle);
      setPoints(res.points);
      setObjectionTip(res.objectionTip);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate talking points.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPoints([]);
    setObjectionTip('');
    setError('');
    if (contact) {
      void load(contact);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.id, providerStyle]);

  return (
    <section className="surface-panel p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-indigo-400 shrink-0" />
          <h3 className="font-display text-base font-bold text-white">AI talking points</h3>
        </div>
        {contact && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void load(contact)}
            className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 transition-colors"
          >
            {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            Refresh
          </button>
        )}
      </div>

      {!contact && (
        <p className="text-xs text-slate-400">
          Tailored opening lines and objection guidance appear automatically once a contact is active.
        </p>
      )}

      {contact && loading && points.length === 0 && (
        <div className="space-y-2 py-2">
          <div className="h-3.5 bg-white/[0.06] rounded w-5/6 animate-pulse" />
          <div className="h-3.5 bg-white/[0.06] rounded w-4/5 animate-pulse" />
          <div className="h-3.5 bg-white/[0.06] rounded w-3/4 animate-pulse" />
        </div>
      )}

      {error && <p className="text-xs text-rose-300">{error}</p>}

      {points.length > 0 && (
        <ul className="space-y-2 text-xs text-slate-200 leading-relaxed">
          {points.map((pt, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="font-mono text-indigo-400 shrink-0">{idx + 1}.</span>
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      )}

      {objectionTip && (
        <div className="pt-3 border-t border-white/[0.07] text-xs">
          <div className="font-medium text-amber-300 mb-1">Likely objection rebuttal</div>
          <p className="text-slate-300 leading-relaxed">{objectionTip}</p>
        </div>
      )}
    </section>
  );
}
