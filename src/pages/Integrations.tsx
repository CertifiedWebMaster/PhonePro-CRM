import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PhoneCall,
  MapPin,
  Sparkles,
  CalendarDays,
  FileSpreadsheet,
  CreditCard,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { fetchTwilioStatus, type TwilioStatusResponse } from '../lib/ai';
import { PageHeader } from '../components/PageHeader';

export function Integrations() {
  const navigate = useNavigate();
  const [twilio, setTwilio] = useState<TwilioStatusResponse | null>(null);

  useEffect(() => {
    fetchTwilioStatus()
      .then(setTwilio)
      .catch(() => setTwilio(null));
  }, []);

  const hasMapsKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  const cards = [
    {
      name: 'Twilio Voice & Mass SMS',
      category: 'Telephony & Messaging',
      status: twilio?.configured ? 'Connected (Live)' : 'Built-In Softphone Active',
      active: true,
      description:
        'Multi-line outbound voice dialing, TwiML webhooks, voicemail drop, and bulk SMS marketing delivery.',
      icon: PhoneCall,
      actionLabel: 'Configure Caller IDs',
      route: '/settings',
    },
    {
      name: 'Google Maps Platform',
      category: 'Satellite & Territory Intel',
      status: hasMapsKey ? 'Connected' : 'Pending Key',
      active: hasMapsKey,
      description:
        'Interactive satellite property pins, address geocoding, roof/property dossiers, and territory coverage.',
      icon: MapPin,
      actionLabel: 'Open Live Map',
      route: '/map',
    },
    {
      name: 'Gemini AI Jarvis & Call Coach',
      category: 'Sales Intelligence',
      status: 'Active',
      active: true,
      description:
        'Live talking points, real-time objection rebuttals, automated call summaries, SMS copywriter, and Jarvis Q&A.',
      icon: Sparkles,
      actionLabel: 'Open AI Jarvis',
      route: '/jarvis',
    },
    {
      name: 'Google & Apple Calendar (.ICS)',
      category: 'Scheduling & Dispatch',
      status: 'Ready',
      active: true,
      description:
        'One-click .ICS export for appointments, callbacks, and crew field dispatches directly from Calendar.',
      icon: CalendarDays,
      actionLabel: 'Open Calendar',
      route: '/calendar',
    },
    {
      name: 'CSV Lead Lists & CRM Sync',
      category: 'Data Pipeline',
      status: 'Active',
      active: true,
      description:
        'Bulk upload homeowner CSV lists with automatic phone normalization, geocoding, and property detail mapping.',
      icon: FileSpreadsheet,
      actionLabel: 'Manage Lists',
      route: '/lists',
    },
    {
      name: 'Deposits, Invoicing & Payouts',
      category: 'Billing & Commissions',
      status: 'Built-In Tracker',
      active: true,
      description:
        'Track proposal deposits, paid job invoices, and rep commission payouts across every trade workflow.',
      icon: CreditCard,
      actionLabel: 'Open Estimates',
      route: '/estimates',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations & Connected Services"
        subtitle="Manage telephony, mapping, AI intelligence, calendar sync, and billing modules powering your platform."
      />

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.name} className="surface-panel p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="h-10 w-10 rounded-xl bg-[#8BF000] text-[#070A05] flex items-center justify-center shrink-0">
                    <Icon size={18} />
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full ${
                      item.active
                        ? 'bg-[#8BF000]/15 text-[#8BF000]'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    <CheckCircle2 size={12} />
                    {item.status}
                  </span>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                    {item.category}
                  </div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)] mt-0.5">
                    {item.name}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(item.route)}
                className="btn-secondary w-full text-xs !py-2 justify-between"
              >
                <span>{item.actionLabel}</span>
                <ArrowUpRight size={14} className="text-[#8BF000]" />
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
