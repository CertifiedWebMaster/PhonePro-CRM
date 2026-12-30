import { useEffect, useMemo, useState } from 'react';
import { Trophy, Award, RefreshCw } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { fetchCalls, fetchJobs, fetchLeads, fetchTeamUsers } from '../lib/db';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency, type CallLog, type Job, type Lead, type UserProfile } from '../types';

type SortBy = 'revenue' | 'signups' | 'approved' | 'efficiency';
type RangeKey = '7D' | '30D' | '90D' | '1Y';

interface RepRow {
  id: string;
  name: string;
  initials: string;
  signups: number;
  claims: number;
  approved: number;
  calls: number;
  efficiency: number;
  revenue: number;
  commission: number;
  color: string;
}

const MULT: Record<RangeKey, number> = { '7D': 0.28, '30D': 1, '90D': 2.7, '1Y': 9.2 };

const SHOWCASE_LEADERBOARD: Omit<RepRow, 'commission'>[] = [
  { id: 'r1', name: 'Alex Martinez', initials: 'AM', signups: 62, claims: 47, approved: 34, calls: 418, efficiency: 87, revenue: 428000, color: '#8BF000' },
  { id: 'r2', name: 'Sarah Johnson', initials: 'SJ', signups: 58, claims: 42, approved: 28, calls: 392, efficiency: 81, revenue: 364000, color: '#22C55E' },
  { id: 'r3', name: 'Mike Davis', initials: 'MD', signups: 48, claims: 34, approved: 22, calls: 341, efficiency: 71, revenue: 268000, color: '#38BDF8' },
  { id: 'r4', name: 'Jessica Wilson', initials: 'JW', signups: 40, claims: 29, approved: 19, calls: 309, efficiency: 68, revenue: 188000, color: '#F59E0B' },
  { id: 'r5', name: 'Daniel Brooks', initials: 'DB', signups: 32, claims: 22, approved: 15, calls: 264, efficiency: 63, revenue: 146000, color: '#A855F7' },
];

export function SalesLeaderboard() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [team, setTeam] = useState<UserProfile[]>([]);

  const [mode, setMode] = useState<'live' | 'showcase'>('showcase');
  const [pickedMode, setPickedMode] = useState(false);
  const [range, setRange] = useState<RangeKey>('30D');
  const [sortBy, setSortBy] = useState<SortBy>('revenue');

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [ls, cs, jb, tm] = await Promise.all([
        fetchLeads(profile).catch(() => []),
        fetchCalls(profile).catch(() => []),
        fetchJobs(profile).catch(() => []),
        profile.role === 'admin' ? fetchTeamUsers().catch(() => []) : Promise.resolve([]),
      ]);
      setLeads(ls);
      setCalls(cs);
      setJobs(jb);
      setTeam(tm);
      if (!pickedMode) setMode(ls.length >= 4 || jb.length >= 2 ? 'live' : 'showcase');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const rows = useMemo<RepRow[]>(() => {
    const rate = trade.defaultCommissionRate;
    let base: RepRow[];
    if (mode === 'live' && (leads.length > 0 || calls.length > 0 || jobs.length > 0)) {
      const colors = ['#8BF000', '#22C55E', '#38BDF8', '#F59E0B', '#A855F7'];
      const map: Record<string, { name: string; signups: number; claims: number; approved: number; calls: number; revenue: number; comm: number }> = {};
      const ensure = (n: string) => {
        const key = n || 'Team Rep';
        if (!map[key]) map[key] = { name: key, signups: 0, claims: 0, approved: 0, calls: 0, revenue: 0, comm: 0 };
        return map[key];
      };
      team.forEach((t) => ensure(t.name));
      calls.forEach((c) => {
        ensure(c.agentName).calls += 1;
      });
      leads.forEach((l) => {
        const r = ensure(l.agentName || profile?.name || 'Lead Rep');
        r.signups += 1;
        if (l.status !== 'lost') r.claims += 1;
        if (l.status === 'won' || l.status === 'appointment') r.approved += 1;
      });
      jobs.forEach((j) => {
        const r = ensure(j.assignedToName || j.createdByName);
        r.revenue += j.jobValue;
        r.comm += j.commissionAmount;
      });
      base = Object.values(map)
        .filter((r) => r.signups > 0 || r.calls > 0 || r.revenue > 0)
        .map((r, idx) => {
          const rev = r.revenue || r.approved * 15500;
          return {
            id: `live_lb_${idx}`,
            name: r.name,
            initials: r.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() || '')
              .join(''),
            signups: r.signups,
            claims: r.claims,
            approved: r.approved,
            calls: r.calls,
            efficiency: r.signups > 0 ? Math.min(98, Math.round(((r.approved + r.claims * 0.4) / r.signups) * 70)) : 50,
            revenue: rev,
            commission: r.comm || Math.round((rev * rate) / 100),
            color: colors[idx % colors.length],
          };
        });
    } else {
      const m = MULT[range];
      base = SHOWCASE_LEADERBOARD.map((r) => {
        const rev = Math.round(r.revenue * m);
        return {
          ...r,
          signups: Math.max(1, Math.round(r.signups * m)),
          claims: Math.max(1, Math.round(r.claims * m)),
          approved: Math.max(1, Math.round(r.approved * m)),
          calls: Math.max(1, Math.round(r.calls * m)),
          revenue: rev,
          commission: Math.round((rev * rate) / 100),
        };
      });
    }
    return [...base].sort((a, b) => b[sortBy] - a[sortBy]);
  }, [mode, leads, calls, jobs, team, profile?.name, range, sortBy, trade.defaultCommissionRate]);

  const top3 = rows.slice(0, 3);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales Leaderboard"
        subtitle={`Live rankings, conversion efficiency, revenue closed, and ${trade.defaultCommissionRate}% commission payouts.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
                Live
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
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              {(['7D', '30D', '90D', '1Y'] as RangeKey[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold ${
                    range === r ? 'bg-sky-500 text-white' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="btn-secondary text-xs !px-3"
              aria-label="Refresh leaderboard"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        }
      />

      {/* Top 3 Podium Cards */}
      <section className="grid md:grid-cols-3 gap-4">
        {top3.map((rep, idx) => {
          const r = 24;
          const circ = 2 * Math.PI * r;
          const dash = (rep.efficiency / 100) * circ;
          return (
            <div
              key={rep.id}
              className={`surface-panel p-5 flex flex-col justify-between gap-4 ${
                idx === 0 ? 'border-[#8BF000]/60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-11 w-11 rounded-full font-display text-sm font-extrabold flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-[#8BF000] text-[#070A05]'
                        : 'bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)]'
                    }`}
                  >
                    {rep.initials}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-[var(--text-muted)]">
                      Rank #{idx + 1}
                    </div>
                    <div className="font-display text-base font-extrabold text-[var(--text-primary)] truncate">
                      {rep.name}
                    </div>
                  </div>
                </div>
                <div className="relative h-14 w-14 flex items-center justify-center shrink-0">
                  <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
                    <circle cx="28" cy="28" r={r} fill="none" stroke="var(--track-bar)" strokeWidth="5" />
                    <circle
                      cx="28"
                      cy="28"
                      r={r}
                      fill="none"
                      stroke={rep.color}
                      strokeWidth="5"
                      strokeDasharray={`${dash} ${circ - dash}`}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-mono text-xs font-extrabold text-[var(--text-primary)] tabular-nums">
                    {rep.efficiency}%
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs">
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">Signups</div>
                  <div className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                    {rep.signups}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">Approved</div>
                  <div className="font-mono font-bold text-sky-500 dark:text-sky-400 tabular-nums">
                    {rep.approved}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[var(--text-muted)]">Revenue</div>
                  <div className="font-mono font-bold text-[var(--accent-lime-text)] tabular-nums">
                    {fmtCurrency(rep.revenue)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Full Rankings Table */}
      <section className="surface-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy size={17} className="text-amber-400" />
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Full Team Standings
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[var(--text-muted)]">Sort by:</span>
            {(['revenue', 'signups', 'approved', 'efficiency'] as SortBy[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setSortBy(key)}
                className={`px-2.5 py-1 rounded-lg capitalize font-semibold ${
                  sortBy === key
                    ? 'bg-[#8BF000] text-[#070A05]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                <th className="py-2.5 pr-4">Representative</th>
                <th className="py-2.5 px-3 text-right">Calls</th>
                <th className="py-2.5 px-3 text-right">Signups</th>
                <th className="py-2.5 px-3 text-right">Claims</th>
                <th className="py-2.5 px-3 text-right">Approved</th>
                <th className="py-2.5 px-3 text-right">Efficiency</th>
                <th className="py-2.5 px-3 text-right">Revenue</th>
                <th className="py-2.5 pl-3 text-right">Est. Commission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {rows.map((rep, idx) => (
                <tr key={rep.id} className="hover:bg-[#8BF000]/[0.04]">
                  <td className="py-3 pr-4 font-semibold text-[var(--text-primary)] flex items-center gap-2.5">
                    <span className="h-6 w-6 rounded-full bg-[var(--bg-elevated)] font-mono text-xs font-bold flex items-center justify-center">
                      {idx === 0 ? <Award size={13} className="text-[#8BF000]" /> : idx + 1}
                    </span>
                    {rep.name}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                    {rep.calls}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                    {rep.signups}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                    {rep.claims}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sky-500 dark:text-sky-400 font-semibold">
                    {rep.approved}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[var(--text-primary)]">
                    {rep.efficiency}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[var(--text-primary)]">
                    {fmtCurrency(rep.revenue)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums font-bold text-[var(--accent-lime-text)]">
                    {fmtCurrency(rep.commission)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
