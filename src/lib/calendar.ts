import type { Lead } from '../types';

export interface AppointmentInviteInput {
  id: string;
  title: string;
  customerName: string;
  address?: string;
  phone?: string;
  notes?: string;
  whenIso?: string;
  assignedTo?: string;
  companyName?: string;
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function formatIcsUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function parseStartEnd(whenIso?: string): { start: Date; end: Date } {
  const parsed = whenIso ? new Date(whenIso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const start = Number.isNaN(parsed.getTime())
    ? new Date(Date.now() + 24 * 60 * 60 * 1000)
    : parsed;
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return { start, end };
}

export function downloadAppointmentIcs(ev: AppointmentInviteInput): void {
  const { start, end } = parseStartEnd(ev.whenIso);

  const descriptionParts = [
    ev.companyName ? `Company: ${ev.companyName}` : 'Company: Renova Restoration & Roofing',
    ev.assignedTo ? `Assigned to: ${ev.assignedTo}` : '',
    ev.phone ? `Phone: ${ev.phone}` : '',
    ev.notes ? `Notes: ${ev.notes}` : '',
  ].filter(Boolean);

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RenovaRestoration//Dialer//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${ev.id}@renova`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(`${ev.title} — ${ev.customerName}`)}`,
    `LOCATION:${escapeIcsText(ev.address || 'On-site / Phone')}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slug = (ev.customerName || 'appointment')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  a.download = `renova-inspection-${slug || 'appointment'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadIcs(lead: Lead): void {
  downloadAppointmentIcs({
    id: lead.id,
    title: 'Roof Inspection',
    customerName: lead.name || lead.phone,
    address: lead.address,
    phone: lead.phone,
    notes: lead.notes,
    whenIso: lead.appointmentAt,
    assignedTo: lead.agentName,
    companyName: 'Renova Restoration & Roofing',
  });
}

export function googleCalendarUrl(lead: Lead): string {
  const { start, end } = parseStartEnd(lead.appointmentAt);
  const details = [
    'Company: Renova Restoration & Roofing',
    lead.phone ? `Phone: ${lead.phone}` : '',
    lead.agentName ? `Assigned rep: ${lead.agentName}` : '',
    lead.notes ? `Notes: ${lead.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Roof Inspection — ${lead.name || lead.phone}`,
    dates: `${formatIcsUtc(start)}/${formatIcsUtc(end)}`,
    location: lead.address || '',
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
