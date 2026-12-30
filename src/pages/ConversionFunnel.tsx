import { useEffect, useMemo, useState } from 'react';
import { Filter, ArrowRight, RefreshCw } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { fetchCalls, fetchEstimates, fetchJobs, fetchLeads } from '../lib/db';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency, type CallLog, type Estimate, type Job, type Lead } from '../types';

export function ConversionFunnel() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [mode, setMode] = useState<'live' | 'showcase'>('showcase');
  const [pickedMode, setPickedMode] = useState(false);

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [ls, cs, est, jb] = await Promise.all([
        fetchLeads(profile).catch(() => []),
        fetchCalls(profile).catch(() => []),
        fetchEstimates(profile).catch(() => []),
        fetchJobs(profile).catch(() => []),
      ]);
      setLeads(ls);
      setCalls(cs);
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

  const stages = useMemo(() => {
    if (mode === 'live' && (leads.length > 0 || calls.length > 0)) {
      const total = Math.max(leads.length, 1);
      const contacted = leads.filter((l) => l.status !== 'new').length || calls.length;
      const appts = leads.filter((l) => l.status === 'appointment' || Boolean(l.appointmentAt)).length;
      const estSent = estimates.length;
      const signed = estimates.filter((e) => e.status === 'signed').length + jobs.length;
      return [
        { label: 'Total Signups & Leads', count: leads.length, color: '#2563EB', value: leads.length * 16500 },
        { label: 'Contacted & Qualified', count: Math.min(leads.length, contacted), color: '#0EA5E9', value: contacted * 16500 },
        { label: 'Inspections Booked', count: appts, color: '#22C55E', value: appts * 17200 },
        { label: 'Estimates / Claims Filed', count: estSent, color: '#F59E0B', value: estimates.reduce((s, e) => s + e.total, 0) },
        { label: 'Approved & Closed', count: signed, color: '#8BF000', value: jobs.reduce((s, j) => s + j.jobValue, 0) || signed * 18500 },
      ].map((s) => ({ ...s, pct: Math.min(100, Math.round((s.count / total) * 100)) }));
    }

    return [
      { label: 'Total Customer Signups', count: 248, pct: 100, color: '#2563EB', value: 4092000 },
      { label: 'Claims Filed', count: 176, pct: 71, color: '#22C55E', value: 2904000 },
      { label: 'Inspections Completed', count: 94, pct: 38, color: '#F59E0B', value: 1551000 },
      { label: 'Claims Approved', count: 82, pct: 33, color: '#A855F7', value: 1353000 },
      { label: 'Contracts & Revenue', count: 71, pct: 29, color: '#8BF000', value: 1248000 },
    ];
  }, [mode, leads, calls, estimates, jobs]);

  const channels = useMemo(
    () => [
      { name: 'Power Dialer Outbound', signups: 98, conv: 34, revenue: 512000, color: '#8BF000' },
      { name: 'Mass SMS Campaigns', signups: 64, conv: 27, revenue: 318000, color: '#38BDF8' },
      { name: 'Door-to-Door Live Map', signups: 52, conv: 31, revenue: 268000, color: '#22C55E' },
      { name: 'Referrals & Organic', signups: 34, conv: 42, revenue: 150000, color: '#A855F7' },
    ],
    []
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Conversion Funnel"
        subtitle="Stage-by-stage drop-off diagnostics, revenue potential at risk, and channel conversion benchmarks."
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
              aria-label="Refresh funnel"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        }
      />

      {/* Full Width Tapered Funnel + Stage Drop-off Cards */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 surface-panel p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter size={17} className="text-sky-400" />
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                End-to-End Funnel Breakdown
              </h2>
            </div>
            <span className="font-mono text-xs font-bold text-[var(--accent-lime-text)] tabular-nums">
              {stages[stages.length - 1]?.pct ?? 0}% Overall Close Rate
            </span>
          </div>

          <div className="space-y-3">
            {stages.map((st, idx) => {
              const widthPct = [100, 86, 72, 60, 48][idx] || 48;
              const taper = [4, 5, 6, 7, 8][idx] || 6;
              const prev = idx > 0 ? stages[idx - 1].count : st.count;
              const stepConv = prev > 0 ? Math.round((st.count / prev) * 100) : 0;
              return (
                <div key={st.label} className="grid grid-cols-12 items-center gap-4">
                  <div className="col-span-7 flex justify-center">
                    <div
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: st.color,
                        clipPath: `polygon(0 0, 100% 0, ${100 - taper}% 100%, ${taper}% 100%)`,
                      }}
                      className="h-12 flex items-center justify-center shadow-sm"
                    >
                      <span
                        className={`font-display text-base font-extrabold tabular-nums ${
                          idx === 4 ? 'text-[#070A05]' : 'text-white'
                        }`}
                      >
                        {st.count.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <div className="col-span-5 space-y-0.5">
                    <div className="text-sm font-bold text-[var(--text-primary)] leading-tight">
                      {st.label}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-secondary)] tabular-nums">
                      {st.pct}% of total
                      {idx > 0 && ` · ${stepConv}% from prev.`}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--accent-lime-text)] tabular-nums">
                      {fmtCurrency(st.value)} scope
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Channel Conversion Table */}
        <section className="lg:col-span-5 surface-panel p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
            Conversion by Acquisition Channel
          </h2>
          <div className="space-y-3.5">
            {channels.map((ch) => (
              <div key={ch.name} className="p-3.5 rounded-xl bg-[var(--bg-elevated)] space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--text-primary)]">{ch.name}</span>
                  <span className="font-mono font-bold text-[var(--accent-lime-text)] tabular-nums">
                    {fmtCurrency(ch.revenue)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--track-bar)] overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, ch.conv * 2)}%`, backgroundColor: ch.color }}
                    className="h-full rounded-full"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                  <span>{ch.signups} signups</span>
                  <span>{ch.conv}% conversion</span>
                </div>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-center justify-between">
            <span>Biggest drop-off stage</span>
            <span className="font-semibold text-amber-500 inline-flex items-center gap-1">
              Claims <ArrowRight size={12} /> Inspections
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
