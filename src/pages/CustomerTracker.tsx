import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  CheckCircle2,
  ArrowRight,
  ChevronRight,
  Phone,
  MapPin,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { fetchEstimates, fetchJobs, fetchLeads, updateLead } from '../lib/db';
import {
  mapLeadsToTrackerRecords,
  readStageOverrides,
  SEVENTEEN_STAGES,
  SHOWCASE_TRACKER_RECORDS,
  writeStageOverride,
  type TrackerRecord,
} from '../lib/crmSuite';
import { focusElement } from '../lib/scrollFocus';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency, type Estimate, type Job, type Lead } from '../types';

export function CustomerTracker() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [overrides, setOverrides] = useState<Record<string, number>>(() => readStageOverrides());

  const [mode, setMode] = useState<'live' | 'showcase'>('showcase');
  const [pickedMode, setPickedMode] = useState(false);
  const [query, setQuery] = useState('');
  const [carrierFilter, setCarrierFilter] = useState('all');
  const [phaseFilter, setPhaseFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  const carriers = useMemo(
    () => Array.from(new Set(records.map((r) => r.carrier))).sort(),
    [records]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      const stage = SEVENTEEN_STAGES[r.stageStep - 1];
      if (carrierFilter !== 'all' && r.carrier !== carrierFilter) return false;
      if (phaseFilter !== 'all' && stage?.phase !== phaseFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.address.toLowerCase().includes(q) ||
        r.carrier.toLowerCase().includes(q) ||
        r.repName.toLowerCase().includes(q)
      );
    });
  }, [records, query, carrierFilter, phaseFilter]);

  const activeRecord = useMemo(
    () => filtered.find((r) => r.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const handleAdvance = async (rec: TrackerRecord) => {
    if (rec.stageStep >= 17) {
      toast.success(`${rec.name} is already at stage 17 (Paid & Closed).`);
      return;
    }
    const nextStep = rec.stageStep + 1;
    writeStageOverride(rec.id, nextStep);
    setOverrides((prev) => ({ ...prev, [rec.id]: nextStep }));

    if (rec.isLive && rec.leadId) {
      if (nextStep === 4) {
        await updateLead(rec.leadId, { status: 'appointment' }).catch(() => undefined);
      } else if (nextStep >= 13) {
        await updateLead(rec.leadId, { status: 'won' }).catch(() => undefined);
      }
    }

    const stageDef = SEVENTEEN_STAGES[nextStep - 1];
    toast.success(`Moved ${rec.name} to Stage ${nextStep}: ${stageDef.label}`);
    focusElement(`tracker-detail-card`, { block: 'nearest' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Tracker"
        subtitle="Track every homeowner across all 17 acquisition, claim, inspection, approval, and payout milestones."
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
                  mode === 'live'
                    ? 'bg-[#8BF000] text-[#070A05]'
                    : 'text-[var(--text-secondary)]'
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
                  mode === 'showcase'
                    ? 'bg-[#8BF000] text-[#070A05]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Showcase
              </button>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="btn-secondary text-xs !px-3"
              aria-label="Refresh customers"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="surface-panel p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer, claim #, address, carrier, or rep..."
            className="field-input !pl-10"
          />
        </div>
        <select
          value={carrierFilter}
          onChange={(e) => setCarrierFilter(e.target.value)}
          aria-label="Filter by carrier"
          className="field-input md:w-48"
        >
          <option value="all">All Carriers</option>
          {carriers.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={phaseFilter}
          onChange={(e) => setPhaseFilter(e.target.value)}
          aria-label="Filter by phase"
          className="field-input md:w-52"
        >
          <option value="all">All Phases</option>
          <option value="Acquisition">1. Acquisition</option>
          <option value="Inspection & Filing">2. Inspection &amp; Filing</option>
          <option value="Adjuster & Approval">3. Adjuster &amp; Approval</option>
          <option value="Production & Payout">4. Production &amp; Payout</option>
        </select>
      </div>

      {/* Main Split: Customer List + Active 17-Stage Detail */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 surface-panel overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No matching customers found
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Try clearing filters or switching to Showcase mode.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] max-h-[680px] overflow-y-auto">
              {filtered.map((rec) => {
                const st = SEVENTEEN_STAGES[rec.stageStep - 1];
                const pct = Math.round((rec.stageStep / 17) * 100);
                const selected = activeRecord?.id === rec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(rec.id);
                      focusElement('tracker-detail-card', { block: 'nearest' });
                    }}
                    className={`w-full p-4 text-left transition-colors flex flex-col gap-2.5 ${
                      selected
                        ? 'bg-[#8BF000]/[0.08]'
                        : 'hover:bg-[var(--bg-elevated)]/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                            {rec.name}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                            {rec.code}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                          {rec.address}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums">
                          {fmtCurrency(rec.estValue)}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">{rec.carrier}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: st.color === '#8BF000' ? 'var(--accent-lime-text)' : st.color }}
                      >
                        Stage {rec.stageStep}/17 · {st.label}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                        {pct}% · {rec.repName}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[var(--track-bar)] overflow-hidden">
                      <div
                        style={{ width: `${pct}%`, backgroundColor: st.color }}
                        className="h-full rounded-full transition-all duration-300"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Customer Detail Panel */}
        <aside
          id="tracker-detail-card"
          className="lg:col-span-5 surface-panel p-5 space-y-4 lg:sticky lg:top-20"
        >
          {!activeRecord ? (
            <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
              Select a customer record to inspect milestones.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <div className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                    {activeRecord.name}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mt-0.5">
                    <MapPin size={12} />
                    <span className="truncate">{activeRecord.address}</span>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-[var(--accent-lime-text)] tabular-nums shrink-0">
                  {activeRecord.code}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Carrier</div>
                  <div className="font-semibold text-[var(--text-primary)] mt-0.5 flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-sky-400" />
                    {activeRecord.carrier}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Estimated Scope</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] mt-0.5 tabular-nums">
                    {fmtCurrency(activeRecord.estValue)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Phone</div>
                  <div className="font-mono text-[var(--text-primary)] mt-0.5 flex items-center gap-1.5">
                    <Phone size={12} className="text-[#8BF000]" />
                    {activeRecord.phone}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Condition</div>
                  <div className="font-semibold text-[var(--text-primary)] mt-0.5 capitalize">
                    {activeRecord.roofCondition}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleAdvance(activeRecord)}
                  disabled={activeRecord.stageStep >= 17}
                  className="btn-primary text-xs flex-1"
                >
                  {activeRecord.stageStep >= 17 ? (
                    'All 17 Stages Complete'
                  ) : (
                    <>
                      Advance to Stage {activeRecord.stageStep + 1}
                      <ChevronRight size={14} />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/pipeline-17')}
                  className="btn-secondary text-xs"
                >
                  Board View
                  <ArrowRight size={13} />
                </button>
              </div>

              {/* Compact 17-Stage Checklist */}
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                {SEVENTEEN_STAGES.map((st) => {
                  const done = st.step < activeRecord.stageStep || activeRecord.stageStep === 17;
                  const current = st.step === activeRecord.stageStep && activeRecord.stageStep < 17;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        writeStageOverride(activeRecord.id, st.step);
                        setOverrides((prev) => ({ ...prev, [activeRecord.id]: st.step }));
                        toast.success(`Set ${activeRecord.name} to Stage ${st.step}: ${st.label}`);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors ${
                        current
                          ? 'bg-[#8BF000]/15 border border-[#8BF000]/45 font-bold text-[var(--text-primary)]'
                          : done
                          ? 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {done ? (
                          <CheckCircle2 size={14} className="text-emerald-500 dark:text-[#8BF000] shrink-0" />
                        ) : (
                          <span
                            className={`h-4 w-4 rounded-full font-mono text-[9px] flex items-center justify-center shrink-0 ${
                              current
                                ? 'bg-[#8BF000] text-[#070A05] font-bold'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                            }`}
                          >
                            {st.step}
                          </span>
                        )}
                        <span className="truncate">{st.label}</span>
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                        {st.targetDays}d SLA
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
