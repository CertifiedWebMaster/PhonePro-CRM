import {
  CONTACT_STATUS_META,
  LEAD_STATUS_META,
  OUTCOMES,
  type ContactStatus,
  type LeadStatus,
} from '../types';

export function OutcomeText({ outcome }: { outcome?: string }) {
  const meta = OUTCOMES.find((o) => o.key === outcome);
  if (!meta) return <span className="text-slate-500 text-xs">—</span>;
  return <span className={`text-xs font-medium whitespace-nowrap ${meta.textCls}`}>{meta.label}</span>;
}

export function ContactStatusText({ status }: { status: ContactStatus }) {
  const meta = CONTACT_STATUS_META[status] || CONTACT_STATUS_META.pending;
  return <span className={`text-xs font-medium whitespace-nowrap ${meta.textCls}`}>{meta.label}</span>;
}

export function LeadStatusText({ status }: { status: LeadStatus }) {
  const meta = LEAD_STATUS_META[status] || LEAD_STATUS_META.new;
  return <span className={`text-xs font-medium whitespace-nowrap ${meta.textCls}`}>{meta.label}</span>;
}

export function ProgressBar({ completed, total }: { completed: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  return (
    <div className="flex items-center gap-3 min-w-[140px]">
      <div className="h-1.5 flex-1 rounded-full bg-[var(--track-bar)] overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-500 to-[#8BF000] transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums w-9 text-right">{pct}%</span>
    </div>
  );
}
