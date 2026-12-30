import { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Phone, ExternalLink, Search, RefreshCw } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { fetchLeads } from '../lib/db';
import { SHOWCASE_CARRIER_DIRECTORY, type CarrierDirectoryItem } from '../lib/crmSuite';
import { focusElement } from '../lib/scrollFocus';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency, type Lead } from '../types';

export function InsuranceCarriers() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [mode, setMode] = useState<'live' | 'showcase'>('showcase');
  const [pickedMode, setPickedMode] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(SHOWCASE_CARRIER_DIRECTORY[0].id);

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const ls = await fetchLeads(profile).catch(() => []);
      setLeads(ls);
      if (!pickedMode) setMode(ls.length >= 4 ? 'live' : 'showcase');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const carriers = useMemo<CarrierDirectoryItem[]>(() => {
    if (mode === 'live' && leads.length > 0) {
      const colors = ['#EF4444', '#38BDF8', '#22C55E', '#3B82F6', '#A855F7', '#F59E0B'];
      const map: Record<string, { name: string; count: number; approved: number; denied: number; val: number }> = {};
      leads.forEach((l) => {
        const name = (l.property?.insuranceCarrier || 'Direct / Unassigned').trim();
        if (!map[name]) map[name] = { name, count: 0, approved: 0, denied: 0, val: 0 };
        map[name].count += 1;
        if (l.status === 'won') map[name].approved += 1;
        if (l.status === 'lost') map[name].denied += 1;
        map[name].val += l.property?.estimatedReroofCost || 17500;
      });
      return Object.values(map)
        .sort((a, b) => b.count - a.count)
        .map((c, idx) => ({
          id: `live_${idx}_${c.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
          name: c.name,
          color: colors[idx % colors.length],
          claimsFiled: c.count,
          approved: c.approved,
          pending: Math.max(0, c.count - c.approved - c.denied),
          denied: c.denied,
          approvalRate: c.count > 0 ? Math.round((c.approved / c.count) * 100) : 0,
          avgPayout: c.count > 0 ? Math.round(c.val / c.count) : 0,
          avgDaysToDecision: 14,
          supplementSuccessPct: 68,
          directLine: 'See policy card',
          claimsPortal: '',
          note: 'Derived from live Firestore lead property records.',
        }));
    }
    return SHOWCASE_CARRIER_DIRECTORY;
  }, [mode, leads]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return carriers;
    return carriers.filter((c) => c.name.toLowerCase().includes(q));
  }, [carriers, query]);

  const active = filtered.find((c) => c.id === selectedId) || filtered[0] || null;
  const maxFiled = Math.max(1, ...carriers.map((c) => c.claimsFiled));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Insurance Carriers"
        subtitle="Track approval velocity, average payout scopes, supplement success, and claims contact lines by carrier."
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
              aria-label="Refresh carriers"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        }
      />

      {/* Search + Carrier Bar Comparison */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 space-y-4">
          <div className="surface-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Claims Volume &amp; Approval Breakdown
              </h2>
              <div className="relative w-full sm:w-56">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter carrier..."
                  className="field-input !py-1.5 !pl-9 !text-xs"
                />
              </div>
            </div>

            <div className="space-y-3">
              {filtered.map((c) => {
                const widthPct = Math.max(10, Math.round((c.claimsFiled / maxFiled) * 100));
                const isSelected = active?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      focusElement('carrier-detail-card', { block: 'nearest' });
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all space-y-2 ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] border-[#8BF000]'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.name}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                        {c.claimsFiled} claims ·{' '}
                        <strong className="text-[var(--text-primary)]">{c.approvalRate}% approved</strong> ·{' '}
                        {fmtCurrency(c.avgPayout)} avg
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--track-bar)] overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%`, backgroundColor: c.color }}
                        className="h-full rounded-full transition-all duration-300"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Carrier Detail Card */}
        <aside id="carrier-detail-card" className="lg:col-span-5 surface-panel p-5 space-y-4">
          {!active ? (
            <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
              No carrier selected.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-10 w-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: active.color }}
                  >
                    <ShieldCheck size={20} />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                      {active.name}
                    </h3>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {active.claimsFiled} total claims tracked
                    </div>
                  </div>
                </div>
                <span className="font-display text-2xl font-extrabold text-[var(--accent-lime-text)] tabular-nums">
                  {active.approvalRate}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Approved</div>
                  <div className="font-mono text-lg font-bold text-emerald-500 dark:text-[#8BF000] tabular-nums">
                    {active.approved}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Pending Review</div>
                  <div className="font-mono text-lg font-bold text-amber-500 tabular-nums">
                    {active.pending}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Avg. Payout Scope</div>
                  <div className="font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                    {fmtCurrency(active.avgPayout)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                  <div className="text-[var(--text-muted)]">Avg. Decision Time</div>
                  <div className="font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                    {active.avgDaysToDecision} Days
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Supplement Success Rate</span>
                  <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                    {active.supplementSuccessPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--track-bar)] overflow-hidden">
                  <div
                    style={{ width: `${active.supplementSuccessPct}%`, backgroundColor: active.color }}
                    className="h-full rounded-full"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] space-y-1.5 text-xs">
                <div className="font-semibold text-[var(--text-primary)]">Adjuster &amp; Filing Notes</div>
                <p className="text-[var(--text-secondary)] leading-relaxed">{active.note}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono text-[var(--text-primary)]">
                  <Phone size={13} className="text-[#8BF000]" />
                  {active.directLine}
                </span>
                {active.claimsPortal && (
                  <span className="inline-flex items-center gap-1 text-sky-500 dark:text-sky-400">
                    <ExternalLink size={12} />
                    {active.claimsPortal}
                  </span>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
