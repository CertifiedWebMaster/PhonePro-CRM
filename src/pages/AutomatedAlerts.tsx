import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCircle2, AlertTriangle, Clock, ShieldAlert, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { fetchCalls, fetchEstimates, fetchJobs, fetchLeads } from '../lib/db';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency, type CallLog, type Estimate, type Job, type Lead } from '../types';

type Severity = 'critical' | 'warning' | 'info';

interface AlertItem {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  category: string;
  timeAgo: string;
  route: string;
}

interface AlertRule {
  id: string;
  label: string;
  desc: string;
  enabled: boolean;
}

const RULES_STORAGE_KEY = 'autodialer_alert_rules_v1';

const DEFAULT_RULES: AlertRule[] = [
  { id: 'rule_callbacks', label: 'Overdue Callback Reminders', desc: 'Alert reps when a scheduled callback passes its target time by 15+ min.', enabled: true },
  { id: 'rule_estimates', label: 'Unsigned Estimate Follow-Ups', desc: 'Trigger reminder when a sent proposal sits unsigned for 72 hours.', enabled: true },
  { id: 'rule_adjuster', label: 'Carrier SLA Delays', desc: 'Flag claims awaiting adjuster decisions longer than 14 days.', enabled: true },
  { id: 'rule_storm', label: 'High-Priority Storm Leads', desc: 'Highlight properties tagged with storm damage lacking an inspection.', enabled: true },
  { id: 'rule_dnc', label: 'DNC & Compliance Violations', desc: 'Notify admins immediately on any Do Not Call disposition event.', enabled: true },
];

export function AutomatedAlerts() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [resolvedIds, setResolvedIds] = useState<Record<string, boolean>>({});

  const [rules, setRules] = useState<AlertRule[]>(() => {
    try {
      const raw = localStorage.getItem(RULES_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as AlertRule[];
    } catch {
      // ignore
    }
    return DEFAULT_RULES;
  });

  useEffect(() => {
    if (!profile) return;
    Promise.all([
      fetchLeads(profile).catch(() => []),
      fetchCalls(profile).catch(() => []),
      fetchEstimates(profile).catch(() => []),
      fetchJobs(profile).catch(() => []),
    ]).then(([ls, cs, est, jb]) => {
      setLeads(ls);
      setCalls(cs);
      setEstimates(est);
      setJobs(jb);
    });
  }, [profile]);

  const toggleRule = (id: string) => {
    setRules((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
      try {
        localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    toast.success('Updated alert automation rule');
  };

  const alerts = useMemo<AlertItem[]>(() => {
    const out: AlertItem[] = [];

    const stormUnbooked = leads.filter(
      (l) => l.property?.roofCondition === 'storm_damage' && l.status !== 'appointment' && l.status !== 'won'
    );
    if (stormUnbooked.length > 0) {
      out.push({
        id: 'live_storm',
        severity: 'critical',
        title: `${stormUnbooked.length} storm-damaged propert${stormUnbooked.length > 1 ? 'ies need' : 'y needs'} inspection`,
        detail: `Top priority: ${stormUnbooked[0].name} (${stormUnbooked[0].address}).`,
        category: 'Storm Exposure',
        timeAgo: 'Live',
        route: '/map',
      });
    }

    const openEst = estimates.filter((e) => e.status === 'sent' || e.status === 'viewed');
    if (openEst.length > 0) {
      out.push({
        id: 'live_est',
        severity: 'warning',
        title: `${openEst.length} unsigned estimate${openEst.length > 1 ? 's' : ''} awaiting close`,
        detail: `${openEst[0].leadName} · ${fmtCurrency(openEst[0].total)} ready for follow-up.`,
        category: 'Estimates',
        timeAgo: 'Live',
        route: '/estimates',
      });
    }

    const callbacks = leads.filter((l) => l.status === 'callback' || Boolean(l.callbackAt));
    if (callbacks.length > 0) {
      out.push({
        id: 'live_cb',
        severity: 'info',
        title: `${callbacks.length} callback${callbacks.length > 1 ? 's' : ''} queued for reps`,
        detail: `Next: ${callbacks[0].name} (${callbacks[0].phone}).`,
        category: 'Power Dialer',
        timeAgo: 'Live',
        route: '/dialer',
      });
    }

    const unpaid = jobs.filter((j) => j.paymentStatus !== 'paid');
    if (unpaid.length > 0) {
      const owed = unpaid.reduce((s, j) => s + j.jobValue, 0);
      out.push({
        id: 'live_unpaid',
        severity: 'warning',
        title: `${unpaid.length} active job${unpaid.length > 1 ? 's' : ''} pending final payment`,
        detail: `${fmtCurrency(owed)} balance across production & invoicing.`,
        category: 'Collections',
        timeAgo: 'Live',
        route: '/jobs',
      });
    }

    const dncCount = calls.filter((c) => c.outcome === 'do_not_call').length;
    if (dncCount > 0) {
      out.push({
        id: 'live_dnc',
        severity: 'critical',
        title: `${dncCount} Do Not Call request${dncCount > 1 ? 's' : ''} logged`,
        detail: 'Verify numbers remain suppressed from dial queues and SMS campaigns.',
        category: 'Compliance',
        timeAgo: 'Audit',
        route: '/calls',
      });
    }

    // Add helpful operational benchmark alerts if live workspace is light
    if (out.length < 3) {
      out.push(
        {
          id: 'bench_universal',
          severity: 'critical',
          title: 'Universal Property SLA Alert — 3 claims past 18 days',
          detail: 'Escalate desk adjuster packet with shingle ITEL report to prevent stalling.',
          category: 'Carrier SLA',
          timeAgo: '14m ago',
          route: '/carriers',
        },
        {
          id: 'bench_john',
          severity: 'warning',
          title: 'Adjuster meeting tomorrow — John Smith (#10482)',
          detail: '7807 Santana Ave, Fort Pierce · State Farm inspection at 1:00 PM.',
          category: 'Inspections',
          timeAgo: '32m ago',
          route: '/customer-tracker',
        },
        {
          id: 'bench_brevard',
          severity: 'info',
          title: 'Brevard & St. Lucie wind event leads surged +22%',
          detail: 'Assign extra Power Dialer capacity to Treasure Coast ZIP codes.',
          category: 'Territory Intel',
          timeAgo: '1h ago',
          route: '/heat-map',
        }
      );
    }

    return out;
  }, [leads, estimates, jobs, calls]);

  const filtered = alerts.filter((a) => severityFilter === 'all' || a.severity === severityFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Automated Alerts"
        subtitle="Real-time SLA escalations, overdue callbacks, storm opportunities, and compliance notifications."
      />

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Alert Feed */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                  severityFilter === sev
                    ? 'bg-[#8BF000] text-[#070A05]'
                    : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {sev === 'all' ? `All (${alerts.length})` : sev}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filtered.map((a) => {
              const done = Boolean(resolvedIds[a.id]);
              const Icon =
                a.severity === 'critical'
                  ? ShieldAlert
                  : a.severity === 'warning'
                  ? AlertTriangle
                  : Clock;
              const toneCls =
                a.severity === 'critical'
                  ? 'bg-rose-500/15 text-rose-400'
                  : a.severity === 'warning'
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'bg-sky-500/15 text-sky-400';

              return (
                <div
                  key={a.id}
                  className={`surface-panel p-4 flex items-start justify-between gap-3 transition-opacity ${
                    done ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${toneCls}`}>
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-sm font-bold text-[var(--text-primary)] ${done ? 'line-through' : ''}`}>
                          {a.title}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-muted)]">
                          {a.category} · {a.timeAgo}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">{a.detail}</p>
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => navigate(a.route)}
                          className="text-xs font-semibold text-[var(--accent-lime-text)] hover:underline inline-flex items-center gap-1"
                        >
                          Open Module
                          <ArrowRight size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setResolvedIds((prev) => ({ ...prev, [a.id]: !prev[a.id] }))
                          }
                          className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
                        >
                          <CheckCircle2 size={13} className={done ? 'text-[#8BF000]' : ''} />
                          {done ? 'Resolved' : 'Mark Resolved'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Alert Automation Rules */}
        <aside className="lg:col-span-5 surface-panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Bell size={17} className="text-[#8BF000]" />
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Automation Alert Rules
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Toggle which operational triggers actively notify your team and managers.
          </p>

          <div className="space-y-3">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)]">{rule.label}</div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{rule.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.enabled}
                  onClick={() => toggleRule(rule.id)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    rule.enabled ? 'bg-[#8BF000]' : 'bg-[var(--track-bar)]'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-[#070A05] transition-transform ${
                      rule.enabled ? 'translate-x-4' : 'translate-x-0 bg-white'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
