import { CalendarPlus, Download } from 'lucide-react';
import { downloadIcs, googleCalendarUrl } from '../lib/calendar';
import type { Lead } from '../types';

export function CalendarButtons({ lead }: { lead: Lead }) {
  if (!lead.appointmentAt) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={googleCalendarUrl(lead)}
        target="_blank"
        rel="noreferrer"
        className="btn-secondary !py-1.5 !px-3 text-xs"
      >
        <CalendarPlus size={13} />
        Google Calendar
      </a>
      <button
        type="button"
        onClick={() => downloadIcs(lead)}
        className="btn-secondary !py-1.5 !px-3 text-xs"
      >
        <Download size={13} />
        Download .ics
      </button>
    </div>
  );
}
