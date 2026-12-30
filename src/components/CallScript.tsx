import { useState } from 'react';
import { ChevronDown, ChevronUp, FileText, CheckCircle2 } from 'lucide-react';
import { isLeadQualified, type QualificationChecks } from '../types';
import { useWorkspace } from '../lib/workspace';

interface CallScriptProps {
  repName: string;
  checks: QualificationChecks;
  onChange: (next: QualificationChecks) => void;
}

function Say({ children }: { children: React.ReactNode }) {
  return <p className="text-[15px] leading-relaxed text-[var(--text-primary)]">“{children}”</p>;
}

function Rule({ children }: { children: React.ReactNode }) {
  return <li className="text-xs text-amber-400">• {children}</li>;
}

export function CallScript({ repName, checks, onChange }: CallScriptProps) {
  const { trade, settings } = useWorkspace();
  const [open, setOpen] = useState(true);

  const firstName = repName ? repName.split(' ')[0] : 'Sam';
  const company =
    settings.companyName &&
    settings.companyName !== 'AutoDialer Pro Services' &&
    settings.companyName !== 'Florida Roof Advisors'
      ? settings.companyName
      : 'Renova Restoration & Roofing';

  const interpolate = (text: string) =>
    text.replace(/\{\{rep\}\}/g, firstName).replace(/\{\{company\}\}/g, company);

  const qualItems: Array<[keyof QualificationChecks, string]> = [
    ['roof', trade.qualificationLabels.roof],
    ['insurance', trade.qualificationLabels.insurance],
    ['both', trade.qualificationLabels.both],
    ['sole', trade.qualificationLabels.sole],
    ['datetime', trade.qualificationLabels.datetime],
    ['verified', trade.qualificationLabels.verified],
  ];

  const doneCount = qualItems.filter(([key]) => checks[key]).length;
  const qualified = isLeadQualified(checks);

  const toggle = (key: keyof QualificationChecks) => {
    onChange({ ...checks, [key]: !checks[key] });
  };

  return (
    <section className="surface-panel p-5 sm:p-6">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 text-left"
      >
        <span className="flex items-center gap-2.5">
          <FileText size={18} className="text-[#8BF000] shrink-0" />
          <span className="font-display text-lg font-bold text-[var(--text-primary)]">
            {trade.shortName} · Qualified appointment script
          </span>
        </span>
        <span className="flex items-center gap-3 text-xs shrink-0">
          <span
            className={`font-semibold tabular-nums ${
              qualified ? 'text-[#8BF000]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {doneCount}/6 complete{qualified ? ' · Qualified' : ''}
          </span>
          {open ? (
            <ChevronUp size={16} className="text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown size={16} className="text-[var(--text-secondary)]" />
          )}
        </span>
      </button>

      {open && (
        <div className="mt-5 pt-5 border-t border-[var(--border-subtle)] space-y-5">
          <div>
            <h4 className="text-xs font-bold text-[#8BF000] mb-2">Opening</h4>
            <div className="space-y-2.5">
              {trade.scriptOpening.map((line, i) => (
                <Say key={i}>{interpolate(line)}</Say>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold text-[#8BF000] mb-2">Appointment transition</h4>
            <Say>{interpolate(trade.scriptTransition)}</Say>
          </div>

          <div>
            <h4 className="text-xs font-bold text-[#8BF000] mb-3">
              Key qualification questions
            </h4>
            <ol className="space-y-3.5">
              {trade.qualificationQuestions.map((q) => (
                <li key={q.title}>
                  <div className="text-sm font-semibold text-[var(--text-primary)] mb-1">
                    {q.title}
                  </div>
                  <Say>{interpolate(q.say)}</Say>
                  <ul className="mt-1 space-y-0.5">
                    <Rule>{q.rule}</Rule>
                  </ul>
                </li>
              ))}
            </ol>
          </div>

          {/* Qualification Checklist */}
          <div className="pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Rep qualification checklist · {doneCount}/6 complete
              </span>
              {qualified && (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8BF000]">
                  <CheckCircle2 size={14} />
                  Qualified for {trade.appointmentLabel}
                </span>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {qualItems.map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#8BF000]/40 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={checks[key]}
                    onChange={() => toggle(key)}
                    className="accent-[#8BF000] h-4 w-4 mt-0.5 shrink-0"
                  />
                  <span className="text-xs text-[var(--text-primary)] leading-snug">{label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
