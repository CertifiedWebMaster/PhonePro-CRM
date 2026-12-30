import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Map, List, Search, CalendarClock, PhoneCall } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { fetchLeads, fetchTeamUsers, updateLead } from '../lib/db';
import {
  fmtDate,
  LEAD_STATUS_META,
  type Lead,
  type LeadStatus,
  type UserProfile,
} from '../types';
import { PageHeader } from '../components/PageHeader';
import { LeadStatusText } from '../components/StatusLabels';
import { UpcomingAppointments } from '../components/UpcomingAppointments';
import { LeadsMap } from '../components/LeadsMap';
import { LeadDrawer } from '../components/LeadDrawer';

const TABS: Array<{ key: LeadStatus | ''; label: string }> = [
  { key: '', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'callback', label: 'Call back' },
  { key: 'appointment', label: 'Appointment set' },
  { key: 'won', label: 'Won' },
  { key: 'lost', label: 'Lost' },
];

export function Leads() {
  const { profile } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [tab, setTab] = useState<LeadStatus | ''>('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const isAdmin = profile?.role === 'admin';

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [rows, users] = await Promise.all([
        fetchLeads(profile, tab),
        isAdmin ? fetchTeamUsers() : Promise.resolve([]),
      ]);
      setLeads(rows);
      setTeamUsers(users);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load leads.');
    } finally {
      setLoading(false);
    }
  }, [profile, tab, isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q) ||
        l.notes.toLowerCase().includes(q)
    );
  }, [leads, search]);

  const handleQuickStatus = async (lead: Lead, nextStatus: LeadStatus) => {
    try {
      await updateLead(lead.id, { status: nextStatus });
      setLeads((prev) => prev.map((x) => (x.id === lead.id ? { ...x, status: nextStatus } : x)));
      toast.success(`Moved to ${LEAD_STATUS_META[nextStatus].label}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update lead status.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads & Appointments"
        subtitle="Track interested homeowners, schedule roof inspections, and map your territory."
        actions={
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-elevated)] rounded-lg border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setView('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                view === 'list' ? 'bg-[#8BF000] text-[#070A05]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List size={14} />
              Pipeline
            </button>
            <button
              type="button"
              onClick={() => setView('map')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                view === 'map' ? 'bg-[#8BF000] text-[#070A05]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Map size={14} />
              Territory map
            </button>
          </div>
        }
      />

      <UpcomingAppointments leads={leads} onSelectLead={setSelectedLead} />

      {/* Filter Toolbar */}
      <div className="surface-panel p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-elevated)] rounded-lg border border-[var(--border-subtle)]">
          {TABS.map((t) => (
            <button
              key={t.key || 'all'}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === t.key ? 'bg-[#8BF000] text-[#070A05]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            className="field-input !pl-9 !py-1.5 text-xs"
            placeholder="Search homeowner, phone, address…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {view === 'map' ? (
        <section className="surface-panel p-5">
          <LeadsMap
            leads={filtered}
            onSelectLead={setSelectedLead}
            onLeadGeocoded={(leadId, lat, lng) =>
              setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, lat, lng } : l)))
            }
          />
        </section>
      ) : (
        <section className="surface-panel overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 rounded bg-[var(--bg-elevated)] animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">No leads yet</h3>
              <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
                Leads appear here automatically whenever a call is logged as Interested, Callback,
                or Appointment set in the Power Dialer.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                    <th className="py-3 px-4">Homeowner</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Property address</th>
                    <th className="py-3 px-4">Appointment / Callback</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4">Rep</th>
                    <th className="py-3 px-4 text-right">Dial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {filtered.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLead(lead)}
                      className="hover:bg-[var(--bg-elevated)]/60 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[var(--text-primary)]">{lead.name || 'Unnamed'}</div>
                        <div className="text-xs text-[var(--text-secondary)] truncate max-w-xs mt-0.5">
                          {lead.notes || lead.listName}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-emerald-500 tabular-nums whitespace-nowrap">
                        {lead.phone}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)] max-w-xs truncate">
                        {lead.address || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs tabular-nums whitespace-nowrap">
                        {lead.appointmentAt ? (
                          <span className="inline-flex items-center gap-1.5 text-amber-500">
                            <CalendarClock size={13} />
                            {fmtDate(lead.appointmentAt)}
                          </span>
                        ) : lead.callbackAt ? (
                          <span className="text-sky-500">CB · {fmtDate(lead.callbackAt)}</span>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td
                        className="py-3.5 px-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Stage for ${lead.name}`}
                          className="bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-md px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#8BF000]"
                          value={lead.status}
                          onChange={(e) =>
                            void handleQuickStatus(lead, e.target.value as LeadStatus)
                          }
                        >
                          {Object.entries(LEAD_STATUS_META).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                        <div>{lead.agentName}</div>
                        <LeadStatusText status={lead.status} />
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {lead.listId ? (
                          <Link
                            to={`/dialer?listId=${encodeURIComponent(lead.listId)}${lead.contactId ? `&contactId=${encodeURIComponent(lead.contactId)}` : ''}`}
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <LeadDrawer
        lead={selectedLead}
        teamUsers={teamUsers}
        isAdmin={isAdmin}
        onClose={() => setSelectedLead(null)}
        onUpdated={(updated) => {
          setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
          setSelectedLead(updated);
        }}
        onDeleted={(id) => {
          setLeads((prev) => prev.filter((l) => l.id !== id));
          setSelectedLead(null);
        }}
      />
    </div>
  );
}
