import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Search, ChevronDown, ChevronRight, PhoneCall } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { fetchCalls, fetchTeamUsers } from '../lib/db';
import { fmtDate, fmtDur, OUTCOMES, type CallLog, type UserProfile } from '../types';
import { PageHeader } from '../components/PageHeader';
import { OutcomeText } from '../components/StatusLabels';

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function exportCallsCsv(calls: CallLog[]) {
  const head = [
    'Date',
    'Agent',
    'Contact',
    'Phone',
    'List',
    'Status',
    'Duration (s)',
    'Outcome',
    'Notes',
    'Callback',
    'Appointment',
  ];
  const rows = calls.map((c) => [
    c.createdAt || '',
    c.agentName,
    c.contactName,
    c.to,
    c.listName,
    c.status,
    c.duration,
    c.outcome,
    c.notes,
    c.callbackAt,
    c.appointmentAt,
  ]);
  const blob = new Blob([[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'call-history.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function Calls() {
  const { profile } = useAuth();
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [agents, setAgents] = useState<UserProfile[]>([]);
  const [agentFilter, setAgentFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return;
    fetchTeamUsers()
      .then(setAgents)
      .catch(() => {});
  }, [isAdmin]);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const rows = await fetchCalls(profile, {
        agentId: agentFilter || undefined,
        outcome: outcomeFilter || undefined,
      });
      setCalls(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load call history.');
    } finally {
      setLoading(false);
    }
  }, [profile, agentFilter, outcomeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return calls;
    return calls.filter(
      (c) =>
        c.contactName.toLowerCase().includes(q) ||
        c.to.toLowerCase().includes(q) ||
        c.listName.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }, [calls, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Call History"
        subtitle="Audit outbound call attempts, durations, outcomes, and logged call notes."
        actions={
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportCallsCsv(filtered)}
            className="btn-secondary text-xs"
          >
            <Download size={14} />
            Export CSV
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="surface-panel p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            className="field-input !pl-9 !py-1.5 text-xs"
            placeholder="Search homeowner, phone, list, notes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          aria-label="Filter by outcome"
          className="field-input !w-auto min-w-[160px] !py-1.5 text-xs"
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value)}
        >
          <option value="">All outcomes</option>
          {OUTCOMES.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>

        {isAdmin && agents.length > 0 && (
          <select
            aria-label="Filter by rep"
            className="field-input !w-auto min-w-[160px] !py-1.5 text-xs"
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
          >
            <option value="">All reps</option>
            {agents.map((a) => (
              <option key={a.uid} value={a.uid}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Calls Table */}
      <section className="surface-panel overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 rounded bg-[var(--bg-elevated)] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
            No calls logged yet. Complete a call in the Power Dialer to see records here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-3 px-4 w-8" />
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">List</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4">Rep</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {filtered.map((c) => {
                  const isOpen = expandedId === c.id;
                  return (
                    <Fragment key={c.id}>
                      <tr
                        onClick={() => setExpandedId(isOpen ? null : c.id)}
                        className="hover:bg-[var(--bg-elevated)]/60 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 text-[var(--text-muted)]">
                          {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                          {fmtDate(c.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-medium text-[var(--text-primary)]">
                          {c.contactName || 'Unnamed'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                          {c.to}
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] max-w-[180px] truncate">
                          {c.listName}
                        </td>
                        <td className="py-3 px-4">
                          <OutcomeText outcome={c.outcome} />
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
                          {fmtDur(c.duration)}
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {c.agentName}
                        </td>
                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {c.listId ? (
                            <Link
                              to={`/dialer?listId=${encodeURIComponent(c.listId)}${c.contactId ? `&contactId=${encodeURIComponent(c.contactId)}` : ''}`}
                              className="btn-secondary !py-1 !px-2.5 text-xs inline-flex items-center gap-1"
                            >
                              <PhoneCall size={11} className="text-[#8BF000]" />
                              Dial
                            </Link>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-[var(--bg-elevated)]/70">
                          <td colSpan={9} className="px-6 py-4 text-xs text-[var(--text-primary)] space-y-2">
                            <div className="flex flex-wrap gap-x-6 gap-y-1 text-[var(--text-secondary)]">
                              <span>
                                Caller ID:{' '}
                                <strong className="font-mono text-[var(--text-primary)]">{c.from || '—'}</strong>
                              </span>
                              <span>
                                Status: <strong className="text-[var(--text-primary)]">{c.status}</strong>
                              </span>
                              {c.callbackAt && (
                                <span>
                                  Callback:{' '}
                                  <strong className="text-sky-500">{fmtDate(c.callbackAt)}</strong>
                                </span>
                              )}
                              {c.appointmentAt && (
                                <span>
                                  Appointment:{' '}
                                  <strong className="text-amber-500">
                                    {fmtDate(c.appointmentAt)}
                                  </strong>
                                </span>
                              )}
                            </div>
                            <div className="pt-1 text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                              {c.notes || 'No notes recorded for this call.'}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
