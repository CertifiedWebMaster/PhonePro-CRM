import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  PhoneCall,
  Briefcase,
  MapPin,
  Download,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { fetchJobs, fetchLeads } from '../lib/db';
import { PageHeader } from '../components/PageHeader';
import { fmtDate, fmtShortDate, type Job, type Lead } from '../types';

type EventKind = 'appointment' | 'callback' | 'job';

interface ScheduleEvent {
  id: string;
  kind: EventKind;
  title: string;
  customer: string;
  address: string;
  whenIso: string;
  owner: string;
  route: string;
}

function downloadIcs(ev: ScheduleEvent) {
  const start = new Date(ev.whenIso);
  const safeStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const end = new Date(safeStart.getTime() + 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RenovaRestoration//Dispatch//EN',
    'BEGIN:VEVENT',
    `UID:${ev.id}@autodialerpro`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(safeStart)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${ev.title} — ${ev.customer}`,
    `LOCATION:${ev.address || 'On-site / Phone'}`,
    `DESCRIPTION:Assigned to ${ev.owner}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ev.kind}-${ev.customer.replace(/\s+/g, '-').toLowerCase()}.ics`;
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Calendar invite (.ics) downloaded.');
}

export function Calendar() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [kindFilter, setKindFilter] = useState<EventKind | 'all'>('all');

  useEffect(() => {
    if (!profile) return;
    setLoading(true);
    Promise.all([fetchLeads(profile).catch(() => []), fetchJobs(profile).catch(() => [])])
      .then(([ls, jb]) => {
        setLeads(ls);
        setJobs(jb);
      })
      .finally(() => setLoading(false));
  }, [profile]);

  const events = useMemo<ScheduleEvent[]>(() => {
    const list: ScheduleEvent[] = [];

    leads.forEach((l) => {
      if (l.appointmentAt) {
        list.push({
          id: `appt_${l.id}`,
          kind: 'appointment',
          title: trade.appointmentLabel,
          customer: l.name,
          address: l.address,
          whenIso: l.appointmentAt,
          owner: l.agentName,
          route: '/leads',
        });
      }
      if (l.callbackAt) {
        list.push({
          id: `cb_${l.id}`,
          kind: 'callback',
          title: 'Scheduled Callback',
          customer: l.name,
          address: l.phone,
          whenIso: l.callbackAt,
          owner: l.agentName,
          route: '/dialer',
        });
      }
    });

    jobs.forEach((j) => {
      if (j.scheduledDate) {
        list.push({
          id: `job_${j.id}`,
          kind: 'job',
          title: j.title,
          customer: j.customerName,
          address: j.address,
          whenIso: j.scheduledDate,
          owner: j.assignedToName,
          route: '/jobs',
        });
      }
    });

    return list.sort((a, b) => a.whenIso.localeCompare(b.whenIso));
  }, [leads, jobs, trade.appointmentLabel]);

  const filtered = useMemo(
    () => (kindFilter === 'all' ? events : events.filter((e) => e.kind === kindFilter)),
    [events, kindFilter]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar & Field Dispatch"
        subtitle={`Unified schedule for ${trade.appointmentLabel}s, power-dialer callbacks, and field crew dispatches.`}
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => navigate('/jobs')} className="btn-primary text-xs">
              + Schedule Job
            </button>
            <button type="button" onClick={() => navigate('/map')} className="btn-secondary text-xs">
              <MapPin size={14} className="text-[#8BF000]" />
              View Route Map
            </button>
          </div>
        }
      />

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['all', `All Events (${events.length})`],
            ['appointment', `${trade.appointmentLabel}s (${events.filter((e) => e.kind === 'appointment').length})`],
            ['callback', `Callbacks (${events.filter((e) => e.kind === 'callback').length})`],
            ['job', `Field Jobs (${events.filter((e) => e.kind === 'job').length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setKindFilter(key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              kindFilter === key
                ? 'bg-[#8BF000] text-[#070A05]'
                : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="surface-panel p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading dispatch calendar…
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-panel p-10 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-[#8BF000]/15 text-[#8BF000] flex items-center justify-center mx-auto">
            <CalendarDays size={22} />
          </div>
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
            No scheduled events yet
          </h3>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Book an appointment in the Power Dialer, add a callback in Leads, or schedule a Field
            Job and it will appear automatically on your dispatch calendar.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ev) => {
            const Icon =
              ev.kind === 'job' ? Briefcase : ev.kind === 'callback' ? PhoneCall : CalendarDays;
            const accent =
              ev.kind === 'job'
                ? 'bg-[#8BF000] text-[#070A05]'
                : ev.kind === 'appointment'
                ? 'bg-sky-500/20 text-sky-400'
                : 'bg-teal-500/20 text-teal-400';

            return (
              <div
                key={ev.id}
                className="surface-panel p-4 flex flex-wrap items-center justify-between gap-4 hover:border-[#8BF000]/40 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                        {ev.title}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">· {ev.customer}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] mt-0.5">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock size={12} className="text-[#8BF000]" />
                        {ev.whenIso.includes('T') ? fmtDate(ev.whenIso) : fmtShortDate(ev.whenIso)}
                      </span>
                      {ev.address && <span className="truncate">{ev.address}</span>}
                      <span>Rep: {ev.owner}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadIcs(ev)}
                    className="btn-secondary text-xs !py-1.5"
                  >
                    <Download size={13} />
                    .ICS Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(ev.route)}
                    className="btn-primary text-xs !py-1.5"
                  >
                    Open
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
