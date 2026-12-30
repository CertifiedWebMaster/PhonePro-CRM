import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { fetchEstimates, fetchJobs, fetchLeads, updateLead } from '../lib/db';
import {
  mapLeadsToTrackerRecords,
  PIPELINE_PHASES,
  readStageOverrides,
  SEVENTEEN_STAGES,
  SHOWCASE_TRACKER_RECORDS,
  writeStageOverride,
  type PipelineStageDef,
  type TrackerRecord,
} from '../lib/crmSuite';
import { focusElement } from '../lib/scrollFocus';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency, type Estimate, type Job, type Lead } from '../types';

export function Pipeline17() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [overrides, setOverrides] = useState<Record<string, number>>(() => readStageOverrides());

  const [mode, setMode] = useState<'live' | 'showcase'>('showcase');
  const [pickedMode, setPickedMode] = useState(false);
  const [selectedPhase, setSelectedPhase] = useState<PipelineStageDef['phase'] | 'All'>('All');

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [ls, est, jb] = await Promise.all([
        fetchLeads(profile).catch(() => []),
        fetchEstimates(profile).catch(() => []),
        fetchJobs(profile).catch(() => []),
      ]);
      setLeads(ls);
      setEstimates(est);
      setJobs(jb);
      if (!pickedMode) setMode(ls.length >= 4 ? 'live' : 'showcase');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const records = useMemo<TrackerRecord[]>(() => {
    if (mode === 'live') {
      return mapLeadsToTrackerRecords(leads, estimates, jobs, overrides);
    }
    return SHOWCASE_TRACKER_RECORDS.map((r) => ({
      ...r,
      stageStep: overrides[r.id] || r.stageStep,
    }));
  }, [mode, leads, estimates, jobs, overrides]);

  const totalPipelineValue = useMemo(
    () => records.reduce((s, r) => s + r.estValue, 0),
    [records]
  );

  const visibleStages = useMemo(
    () =>
      selectedPhase === 'All'
        ? SEVENTEEN_STAGES
        : SEVENTEEN_STAGES.filter((s) => s.phase === selectedPhase),
    [selectedPhase]
  );

  const moveRecord = async (rec: TrackerRecord, delta: number) => {
    const nextStep = Math.max(1, Math.min(17, rec.stageStep + delta));
    if (nextStep === rec.stageStep) return;
    writeStageOverride(rec.id, nextStep);
    setOverrides((prev) => ({ ...prev, [rec.id]: nextStep }));
    if (rec.isLive && rec.leadId) {
      if (nextStep === 4) await updateLead(rec.leadId, { status: 'appointment' }).catch(() => undefined);
      else if (nextStep >= 13) await updateLead(rec.leadId, { status: 'won' }).catch(() => undefined);
    }
    const target = SEVENTEEN_STAGES[nextStep - 1];
    toast.success(`${rec.name} → Stage ${nextStep}: ${target.shortLabel}`);
    focusElement(`stage-col-${nextStep}`, { block: 'nearest' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="17-Stage Pipeline"
        subtitle={`${records.length} active accounts · ${fmtCurrency(totalPipelineValue)} total claim & job volume across 4 operational phases.`}
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  setPickedMode(true);
                  setMode('live');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  mode === 'live' ? 'bg-[#8BF000] text-[#070A05]' : 'text-[var(--text-secondary)]'
                }`}
              >
                Live ({leads.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickedMode(true);
                  setMode('showcase');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  mode === 'showcase' ? 'bg-[#8BF000] text-[#070A05]' : 'text-[var(--text-secondary)]'
                }`}
              >
                Showcase
              </button>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="btn-secondary text-xs !px-3"
              aria-label="Refresh pipeline"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        }
      />

      {/* 4 Phase Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {PIPELINE_PHASES.map((phase) => {
          const stagesInPhase = SEVENTEEN_STAGES.filter((s) => s.phase === phase);
          const recs = records.filter((r) =>
            stagesInPhase.some((s) => s.step === r.stageStep)
          );
          const val = recs.reduce((s, r) => s + r.estValue, 0);
          const active = selectedPhase === phase;
          return (
            <button
              key={phase}
              type="button"
              onClick={() => setSelectedPhase((prev) => (prev === phase ? 'All' : phase))}
              className={`surface-panel p-4 text-left transition-all ${
                active ? 'border-[#8BF000] ring-1 ring-[#8BF000]/40' : 'hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                {phase}
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-2">
                <span className="font-display text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
                  {recs.length}
                </span>
                <span className="font-mono text-xs font-bold text-[var(--accent-lime-text)] tabular-nums">
                  {fmtCurrency(val)}
                </span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">
                Stages {stagesInPhase[0].step}–{stagesInPhase[stagesInPhase.length - 1].step}
              </div>
            </button>
          );
        })}
      </section>

      {/* Horizontal 17-Stage Board */}
      <section className="overflow-x-auto pb-3">
        <div className="flex gap-3 min-w-max">
          {visibleStages.map((stage) => {
            const items = records.filter((r) => r.stageStep === stage.step);
            const stageVal = items.reduce((s, r) => s + r.estValue, 0);
            return (
              <div
                key={stage.id}
                id={`stage-col-${stage.step}`}
                className="w-[248px] surface-panel p-3 flex flex-col gap-2.5 shrink-0"
              >
                <div className="pb-2 border-b border-[var(--border-subtle)] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-mono font-bold"
                      style={{ color: stage.color === '#8BF000' ? 'var(--accent-lime-text)' : stage.color }}
                    >
                      Stage {stage.step}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[var(--text-primary)] tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {stage.label}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                    <span>{fmtCurrency(stageVal)}</span>
                    <span>{stage.targetDays}d SLA</span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-[var(--track-bar)] overflow-hidden">
                    <div
                      className="h-full w-full rounded-full"
                      style={{ backgroundColor: stage.color }}
                    />
                  </div>
                </div>

                {items.length === 0 ? (
                  <div className="py-6 text-center text-[11px] text-[var(--text-muted)]">
                    No deals here
                  </div>
                ) : (
                  <div className="space-y-2">
                    {items.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {rec.name}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                            {rec.code}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate">
                          {rec.carrier} · {rec.county}
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono text-xs font-bold text-[var(--accent-lime-text)] tabular-nums">
                            {fmtCurrency(rec.estValue)}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={stage.step <= 1}
                              onClick={() => void moveRecord(rec, -1)}
                              className="h-6 w-6 rounded-md bg-[var(--bg-card)] border border-[var(--border-subtle)] disabled:opacity-30 flex items-center justify-center hover:border-[#8BF000]"
                              aria-label={`Move ${rec.name} back one stage`}
                            >
                              <ChevronLeft size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={stage.step >= 17}
                              onClick={() => void moveRecord(rec, 1)}
                              className="h-6 w-6 rounded-md bg-[var(--bg-card)] border border-[var(--border-subtle)] disabled:opacity-30 flex items-center justify-center hover:border-[#8BF000]"
                              aria-label={`Advance ${rec.name} to next stage`}
                            >
                              <ChevronRight size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
