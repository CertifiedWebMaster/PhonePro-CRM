import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  PhoneCall,
  PhoneForwarded,
  Radio,
  Users,
  CheckCircle2,
  Coffee,
  Clock,
  CircleOff,
  ListChecks,
  Loader2,
  Play,
  Square,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import {
  forceCloseStuckCall,
  subscribeAgentPresence,
  subscribeDialLists,
  subscribeLiveCalls,
  upsertAgentPresence,
} from '../lib/db';
import { focusElement } from '../lib/scrollFocus';
import {
  AGENT_STATUS_META,
  fmtDur,
  OUTCOMES,
  type AgentAvailabilityStatus,
  type AgentPresence,
  type CallLog,
  type DialList,
} from '../types';
import { PageHeader } from '../components/PageHeader';
import { OutcomeText, ProgressBar } from '../components/StatusLabels';

type CallFilter = 'all' | 'in_progress' | 'ringing';
type AgentFilter = 'all' | 'available' | 'busy' | 'away';

const SELF_STATUS_OPTIONS: Array<{
  key: AgentAvailabilityStatus;
  label: string;
  icon: typeof CheckCircle2;
}> = [
  { key: 'available', label: 'Available', icon: CheckCircle2 },
  { key: 'wrap_up', label: 'Wrap-Up', icon: Clock },
  { key: 'break', label: 'Break', icon: Coffee },
  { key: 'offline', label: 'Offline', icon: CircleOff },
];

const STATUS_ICONS: Record<AgentAvailabilityStatus, typeof CheckCircle2> = {
  available: CheckCircle2,
  ringing: PhoneForwarded,
  on_call: PhoneCall,
  wrap_up: Clock,
  break: Coffee,
  offline: CircleOff,
};

function elapsedSecondsSince(iso?: string, nowMs = Date.now()): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((nowMs - t) / 1000));
}

function relativeTime(iso?: string, nowMs = Date.now()): string {
  if (!iso) return '—';
  const sec = elapsedSecondsSince(iso, nowMs);
  if (sec < 10) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ago`;
}

function initialsOf(name: string): string {
  return (name || 'A')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function LiveOps() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();

  const [calls, setCalls] = useState<CallLog[]>([]);
  const [lists, setLists] = useState<DialList[]>([]);
  const [presenceRows, setPresenceRows] = useState<AgentPresence[]>([]);

  const [loadingCalls, setLoadingCalls] = useState(true);
  const [loadingLists, setLoadingLists] = useState(true);
  const [loadingPresence, setLoadingPresence] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [callFilter, setCallFilter] = useState<CallFilter>('all');
  const [agentFilter, setAgentFilter] = useState<AgentFilter>('all');
  const [updatingStatus, setUpdatingStatus] = useState<AgentAvailabilityStatus | null>(null);
  const [closingCallId, setClosingCallId] = useState<string | null>(null);

  // Pure local 1-second clock tick for formatting elapsed call timers (zero Firestore polling)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Real-time Firestore subscriptions with cleanup
  useEffect(() => {
    if (!profile) return;
    setStreamError(null);

    const unsubCalls = subscribeLiveCalls(
      profile,
      (rows) => {
        setCalls(rows);
        setLoadingCalls(false);
      },
      (err) => {
        setStreamError(err.message);
        setLoadingCalls(false);
      }
    );

    const unsubLists = subscribeDialLists(
      profile,
      (rows) => {
        setLists(rows);
        setLoadingLists(false);
      },
      (err) => {
        setStreamError(err.message);
        setLoadingLists(false);
      }
    );

    const unsubPresence = subscribeAgentPresence(
      profile,
      (rows) => {
        setPresenceRows(rows);
        setLoadingPresence(false);
      },
      (err) => {
        setStreamError(err.message);
        setLoadingPresence(false);
      }
    );

    return () => {
      unsubCalls();
      unsubLists();
      unsubPresence();
    };
  }, [profile]);

  const startOfDayMs = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, []);

  const activeCalls = useMemo(
    () =>
      calls.filter(
        (c) => c.status === 'dialing' || c.status === 'ringing' || c.status === 'in_progress'
      ),
    [calls]
  );

  const filteredActiveCalls = useMemo(() => {
    if (callFilter === 'in_progress') {
      return activeCalls.filter((c) => c.status === 'in_progress');
    }
    if (callFilter === 'ringing') {
      return activeCalls.filter((c) => c.status === 'ringing' || c.status === 'dialing');
    }
    return activeCalls;
  }, [activeCalls, callFilter]);

  const todaysCalls = useMemo(
    () => calls.filter((c) => c.createdAt && new Date(c.createdAt).getTime() >= startOfDayMs),
    [calls, startOfDayMs]
  );

  const recentCompletedCalls = useMemo(
    () =>
      calls
        .filter((c) => c.status === 'completed' || c.status === 'no_answer' || c.status === 'busy')
        .slice(0, 8),
    [calls]
  );

  // Merge agentPresence documents with live call activity so every active/recent agent appears accurately
  const roster = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        name: string;
        role: 'admin' | 'agent';
        status: AgentAvailabilityStatus;
        activeContactName: string;
        activeListName: string;
        activeLineCount: number;
        dialMode: string;
        updatedAt?: string;
        callsToday: number;
        appointmentsToday: number;
      }
    >();

    for (const p of presenceRows) {
      map.set(p.uid, {
        uid: p.uid,
        name: p.name,
        role: p.role,
        status: p.status,
        activeContactName: p.activeContactName,
        activeListName: p.activeListName,
        activeLineCount: p.activeLineCount,
        dialMode: p.dialMode,
        updatedAt: p.updatedAt,
        callsToday: 0,
        appointmentsToday: 0,
      });
    }

    if (profile && !map.has(profile.uid)) {
      map.set(profile.uid, {
        uid: profile.uid,
        name: profile.name,
        role: profile.role,
        status: 'offline',
        activeContactName: '',
        activeListName: '',
        activeLineCount: 0,
        dialMode: '',
        callsToday: 0,
        appointmentsToday: 0,
      });
    }

    for (const c of todaysCalls) {
      const existing = map.get(c.agentId) || {
        uid: c.agentId,
        name: c.agentName || 'Agent',
        role: 'agent' as const,
        status: 'offline' as AgentAvailabilityStatus,
        activeContactName: '',
        activeListName: '',
        activeLineCount: 0,
        dialMode: '',
        updatedAt: c.updatedAt || c.createdAt,
        callsToday: 0,
        appointmentsToday: 0,
      };
      existing.callsToday += 1;
      if (c.outcome === 'appointment') existing.appointmentsToday += 1;
      map.set(c.agentId, existing);
    }

    // Override status if an active call document exists for that agent
    for (const ac of activeCalls) {
      const existing = map.get(ac.agentId);
      if (existing) {
        existing.status = ac.status === 'in_progress' ? 'on_call' : 'ringing';
        existing.activeContactName = existing.activeContactName || ac.contactName || ac.to;
        existing.activeListName = existing.activeListName || ac.listName;
        existing.updatedAt = ac.updatedAt || ac.createdAt || existing.updatedAt;
      }
    }

    const order: Record<AgentAvailabilityStatus, number> = {
      on_call: 0,
      ringing: 1,
      available: 2,
      wrap_up: 3,
      break: 4,
      offline: 5,
    };
    return Array.from(map.values()).sort((a, b) => {
      const diff = order[a.status] - order[b.status];
      return diff !== 0 ? diff : b.callsToday - a.callsToday;
    });
  }, [activeCalls, presenceRows, profile, todaysCalls]);

  const filteredRoster = useMemo(() => {
    if (agentFilter === 'available') return roster.filter((r) => r.status === 'available');
    if (agentFilter === 'busy') {
      return roster.filter((r) => r.status === 'on_call' || r.status === 'ringing' || r.status === 'wrap_up');
    }
    if (agentFilter === 'away') return roster.filter((r) => r.status === 'break' || r.status === 'offline');
    return roster;
  }, [agentFilter, roster]);

  const myStatus = useMemo<AgentAvailabilityStatus>(() => {
    if (!profile) return 'offline';
    const me = roster.find((r) => r.uid === profile.uid);
    return me?.status || 'offline';
  }, [profile, roster]);

  // Queue totals across all lists
  const queueTotals = useMemo(() => {
    return lists.reduce(
      (acc, l) => {
        acc.total += l.totalCount;
        acc.pending += l.pendingCount;
        acc.inProgress += l.inProgressCount;
        acc.callbacks += l.callbackCount;
        acc.completed += l.completedCount;
        return acc;
      },
      { total: 0, pending: 0, inProgress: 0, callbacks: 0, completed: 0 }
    );
  }, [lists]);

  // KPIs
  const liveConnectedCount = activeCalls.filter((c) => c.status === 'in_progress').length;
  const liveRingingCount = activeCalls.filter((c) => c.status === 'ringing' || c.status === 'dialing').length;
  const availableCount = roster.filter((r) => r.status === 'available').length;
  const busyCount = roster.filter((r) => r.status === 'on_call' || r.status === 'ringing' || r.status === 'wrap_up').length;
  const queueRemaining = queueTotals.pending + queueTotals.callbacks;

  const connectedToday = todaysCalls.filter(
    (c) =>
      c.duration > 0 ||
      ['interested', 'appointment', 'callback', 'not_interested'].includes(c.outcome)
  ).length;
  const connectRate = todaysCalls.length > 0 ? Math.round((connectedToday / todaysCalls.length) * 100) : 0;
  const appointmentsToday = todaysCalls.filter((c) => c.outcome === 'appointment').length;

  // Today's outcome distribution
  const outcomeStats = useMemo(() => {
    const palette: Record<string, string> = {
      appointment: '#8BF000',
      interested: '#10B981',
      callback: '#38BDF8',
      voicemail: '#818CF8',
      no_answer: '#F59E0B',
      busy: '#EAB308',
      not_interested: '#F43F5E',
      wrong_number: '#64748B',
      do_not_call: '#EF4444',
    };
    const counts = new Map<string, number>();
    for (const c of todaysCalls) {
      if (c.outcome) counts.set(c.outcome, (counts.get(c.outcome) || 0) + 1);
    }
    const items = OUTCOMES.map((o) => ({
      key: o.key,
      label: o.label,
      count: counts.get(o.key) || 0,
      color: palette[o.key] || '#64748B',
    })).filter((i) => i.count > 0);
    const total = items.reduce((s, i) => s + i.count, 0);
    return { items, total };
  }, [todaysCalls]);

  const handleSetMyStatus = async (status: AgentAvailabilityStatus) => {
    if (!profile) return;
    setUpdatingStatus(status);
    try {
      await upsertAgentPresence(profile, {
        status,
        activeCallId: '',
        activeContactName: '',
        activePhone: '',
        activeListName: '',
        activeLineCount: 0,
        dialMode: '',
      });
      toast.success(`Availability updated to ${AGENT_STATUS_META[status].label}.`);
      focusElement('liveops-status-bar', { block: 'nearest', highlight: true, delayMs: 40 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update availability.');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleCloseStuckCall = async (call: CallLog) => {
    setClosingCallId(call.id);
    try {
      await forceCloseStuckCall(call);
      toast.success(`Closed call for ${call.contactName || call.to}.`);
      focusElement('liveops-active-calls', { block: 'nearest', highlight: true, delayMs: 40 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to close call.');
    } finally {
      setClosingCallId(null);
    }
  };

  const isLoading = loadingCalls || loadingLists || loadingPresence;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Live Operations"
        subtitle={
          profile?.role === 'admin'
            ? `Real-time active calls, team availability, and queue velocity across ${trade.name}.`
            : `Real-time view of your active calls, availability, and assigned queues.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              id="liveops-status-bar"
              className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
              role="group"
              aria-label="My availability status"
            >
              {SELF_STATUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = myStatus === opt.key;
                const busy = updatingStatus === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={updatingStatus !== null}
                    onClick={() => void handleSetMyStatus(opt.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#8BF000] text-[#070A05]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Icon size={13} />}
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <Link to="/dialer" className="btn-primary text-xs whitespace-nowrap shrink-0">
              <Play size={14} />
              Power Dialer
            </Link>
          </div>
        }
      />

      {streamError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-rose-400">
          <AlertCircle size={15} className="shrink-0" />
          <span>Realtime stream notice: {streamError}</span>
        </div>
      )}

      {/* 5 Live KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="surface-panel p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>Active Calls</span>
            <Radio size={14} className={activeCalls.length > 0 ? 'text-[#8BF000] animate-pulse' : 'text-[var(--text-muted)]'} />
          </div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[var(--text-primary)] tabular-nums">
            {isLoading ? '—' : activeCalls.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {liveConnectedCount} connected · {liveRingingCount} ringing
          </div>
        </div>

        <div className="surface-panel p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>Agents Available</span>
            <Users size={14} className="text-emerald-500" />
          </div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-emerald-500 tabular-nums">
            {isLoading ? '—' : availableCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {busyCount} busy · {roster.length} tracked
          </div>
        </div>

        <div className="surface-panel p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>Queue Remaining</span>
            <ListChecks size={14} className="text-sky-500" />
          </div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[var(--text-primary)] tabular-nums">
            {isLoading ? '—' : queueRemaining.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {queueTotals.callbacks} callbacks · {queueTotals.pending} pending
          </div>
        </div>

        <div className="surface-panel p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>Connect Rate Today</span>
            <Activity size={14} className="text-[#8BF000]" />
          </div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[#8BF000] tabular-nums">
            {isLoading ? '—' : `${connectRate}%`}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {connectedToday} of {todaysCalls.length} dials today
          </div>
        </div>

        <div className="surface-panel p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>{trade.appointmentLabel}s Today</span>
            <CheckCircle2 size={14} className="text-teal-500" />
          </div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-teal-400 tabular-nums">
            {isLoading ? '—' : appointmentsToday}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {queueTotals.completed.toLocaleString()} total completed
          </div>
        </div>
      </section>

      {/* Row 1: Active Calls Monitor (7) + Agent Availability Board (5) */}
      <section className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Active Calls Monitor */}
        <div id="liveops-active-calls" className="lg:col-span-7 surface-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Active Calls
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Live dialing, ringing, and connected sessions streaming in real time.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              {(
                [
                  { key: 'all', label: `All (${activeCalls.length})` },
                  { key: 'in_progress', label: `Connected (${liveConnectedCount})` },
                  { key: 'ringing', label: `Ringing (${liveRingingCount})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setCallFilter(t.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    callFilter === t.key
                      ? 'bg-[#8BF000] text-[#070A05]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {loadingCalls ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
              ))}
            </div>
          ) : filteredActiveCalls.length === 0 ? (
            <div className="py-12 px-4 text-center rounded-xl border border-dashed border-[var(--border-subtle)] space-y-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No active calls right now
              </p>
              <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
                As soon as you or your team start dialing, live ringing and connected calls will appear here automatically.
              </p>
              <Link to="/dialer" className="btn-primary text-xs !py-2 inline-flex">
                <Play size={13} />
                Open Power Dialer
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 px-3">Prospect</th>
                    <th className="py-2.5 px-3">Agent</th>
                    <th className="py-2.5 px-3">Queue</th>
                    <th className="py-2.5 px-3 text-right">Elapsed</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {filteredActiveCalls.map((call) => {
                    const isLive = call.status === 'in_progress';
                    const secs = elapsedSecondsSince(call.updatedAt || call.createdAt, nowMs);
                    const canClose = profile?.role === 'admin' || call.agentId === profile?.uid;
                    return (
                      <tr key={call.id} className="hover:bg-[var(--bg-elevated)]/60">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isLive ? 'text-[#8BF000]' : 'text-amber-500'
                            }`}
                          >
                            {isLive ? <PhoneCall size={13} /> : <PhoneForwarded size={13} />}
                            {isLive ? 'Connected' : call.status === 'ringing' ? 'Ringing' : 'Dialing'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[var(--text-primary)] truncate max-w-[160px]">
                            {call.contactName || 'Homeowner'}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {call.to}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[var(--text-primary)] whitespace-nowrap">
                          {call.agentName || 'Agent'}
                        </td>
                        <td className="py-3 px-3 text-[var(--text-secondary)] truncate max-w-[150px]">
                          {call.listName || '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                          {fmtDur(secs)}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          {canClose && (
                            <button
                              type="button"
                              disabled={closingCallId === call.id}
                              onClick={() => void handleCloseStuckCall(call)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 hover:underline disabled:opacity-50"
                            >
                              {closingCallId === call.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <Square size={11} />
                              )}
                              End
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Agent Availability Board */}
        <div className="lg:col-span-5 surface-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Agent Availability
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {profile?.role === 'admin'
                  ? 'Live status across all team members.'
                  : 'Your real-time dialing status.'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'available', label: 'Ready' },
                  { key: 'busy', label: 'Active' },
                  { key: 'away', label: 'Away' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setAgentFilter(f.key)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    agentFilter === f.key
                      ? 'bg-[#8BF000] text-[#070A05]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loadingPresence ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
              ))}
            </div>
          ) : filteredRoster.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-secondary)] rounded-xl border border-dashed border-[var(--border-subtle)]">
              No agents match this availability filter.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredRoster.map((agent) => {
                const meta = AGENT_STATUS_META[agent.status];
                const Icon = STATUS_ICONS[agent.status];
                const isSelf = agent.uid === profile?.uid;
                return (
                  <div key={agent.uid} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-display font-bold text-xs text-[var(--text-primary)] flex items-center justify-center shrink-0">
                        {initialsOf(agent.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] truncate">
                          <span className="truncate">{agent.name}</span>
                          {isSelf && (
                            <span className="text-[11px] font-normal text-[var(--text-muted)]">
                              (you)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate">
                          {agent.activeContactName
                            ? `${agent.activeContactName} · ${agent.activeListName || 'Dialer'}`
                            : `${agent.callsToday} calls today · ${agent.appointmentsToday} appts`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textCls}`}>
                        <Icon size={13} />
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                        {agent.updatedAt ? relativeTime(agent.updatedAt, nowMs) : 'Not active yet'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Row 2: Live Queue Health (7) + Outcomes & Recent Activity (5) */}
      <section className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Queue Health by List */}
        <div className="lg:col-span-7 surface-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Queue Metrics by List
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Real-time pending, in-progress, callback, and completion counts.
              </p>
            </div>
            <Link to="/lists" className="text-xs font-semibold text-[#8BF000] hover:underline whitespace-nowrap">
              Manage Lists
            </Link>
          </div>

          {loadingLists ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
              ))}
            </div>
          ) : lists.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-[var(--border-subtle)] space-y-3">
              <p className="text-xs text-[var(--text-secondary)]">
                No dialing queues exist yet. Upload a CSV list to begin tracking live queue health.
              </p>
              <Link to="/lists" className="btn-secondary text-xs !py-1.5 inline-flex">
                Upload Contact List
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3">Queue Name</th>
                    <th className="py-2.5 px-2 text-right">Pending</th>
                    <th className="py-2.5 px-2 text-right">Active</th>
                    <th className="py-2.5 px-2 text-right">Callbacks</th>
                    <th className="py-2.5 px-3">Progress</th>
                    <th className="py-2.5 pl-2 text-right">Dial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {lists.map((list) => (
                    <tr key={list.id} className="hover:bg-[var(--bg-elevated)]/60">
                      <td className="py-3 pr-3">
                        <Link
                          to={`/lists/${list.id}`}
                          className="font-semibold text-[var(--text-primary)] hover:text-[#8BF000] transition-colors truncate block max-w-[200px]"
                        >
                          {list.name}
                        </Link>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                          {list.totalCount.toLocaleString()} total
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {list.pendingCount}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-[#8BF000] font-semibold">
                        {list.inProgressCount}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-sky-400">
                        {list.callbackCount}
                      </td>
                      <td className="py-3 px-3">
                        <ProgressBar completed={list.completedCount} total={list.totalCount} />
                      </td>
                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        <Link
                          to={`/dialer?listId=${encodeURIComponent(list.id)}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#8BF000] hover:underline"
                        >
                          <Play size={11} />
                          Dial
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Today's Outcome Distribution + Recent Finalized Calls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="surface-panel p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Today’s Call Outcomes
              </h2>
              <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                {outcomeStats.total} logged
              </span>
            </div>

            {outcomeStats.total === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-3">
                Completed call dispositions from today will break down here automatically.
              </p>
            ) : (
              <>
                <div className="h-3 w-full rounded-full overflow-hidden flex bg-[var(--track-bar)]">
                  {outcomeStats.items.map((item) => (
                    <div
                      key={item.key}
                      title={`${item.label}: ${item.count}`}
                      style={{
                        width: `${(item.count / outcomeStats.total) * 100}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-1">
                  {outcomeStats.items.map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-[var(--text-secondary)] truncate">{item.label}</span>
                      </span>
                      <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="surface-panel p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Recent Completed Calls
              </h2>
              <Link to="/calls" className="text-xs font-semibold text-[#8BF000] hover:underline whitespace-nowrap">
                History
              </Link>
            </div>

            {recentCompletedCalls.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-3">
                No completed calls logged yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {recentCompletedCalls.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)] truncate">
                        {c.contactName || c.to}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {c.agentName} · {fmtDur(c.duration)} · {relativeTime(c.updatedAt || c.createdAt, nowMs)}
                      </div>
                    </div>
                    <OutcomeText outcome={c.outcome} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
