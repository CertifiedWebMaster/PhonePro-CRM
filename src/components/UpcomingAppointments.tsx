import { CalendarClock, MapPin } from 'lucide-react';
import { fmtDate, type Lead } from '../types';
import { CalendarButtons } from './CalendarButtons';

interface UpcomingAppointmentsProps {
  leads: Lead[];
  onSelectLead: (lead: Lead) => void;
}

export function UpcomingAppointments({ leads, onSelectLead }: UpcomingAppointmentsProps) {
  const upcoming = leads
    .filter((l) => Boolean(l.appointmentAt))
    .sort((a, b) => new Date(a.appointmentAt).getTime() - new Date(b.appointmentAt).getTime())
    .slice(0, 6);

  if (upcoming.length === 0) return null;

  return (
    <section className="surface-panel p-5 mb-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock size={17} className="text-amber-400" />
          <h2 className="font-display text-lg font-bold text-white">Upcoming inspections</h2>
        </div>
        <span className="text-xs text-slate-400 tabular-nums">{upcoming.length} scheduled</span>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {upcoming.map((lead) => (
          <div
            key={lead.id}
            className="rounded-xl bg-[#0B0F17] border border-white/[0.08] p-4 space-y-2.5 hover:border-amber-500/35 transition-colors"
          >
            <button
              type="button"
              onClick={() => onSelectLead(lead)}
              className="w-full text-left space-y-1"
            >
              <div className="text-xs font-mono text-amber-300 tabular-nums">
                {fmtDate(lead.appointmentAt)}
              </div>
              <div className="text-sm font-semibold text-white truncate">
                {lead.name || lead.phone}
              </div>
              {lead.address && (
                <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
                  <MapPin size={12} className="shrink-0 text-slate-500" />
                  <span className="truncate">{lead.address}</span>
                </div>
              )}
            </button>
            <CalendarButtons lead={lead} />
          </div>
        ))}
      </div>
    </section>
  );
}
