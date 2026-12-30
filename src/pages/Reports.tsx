import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Award, ShieldCheck, TrendingUp, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { fetchCalls, fetchEstimates, fetchJobs, fetchLeads } from '../lib/db';
import { downloadCsvFile } from '../lib/crmSuite';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency, type CallLog, type Estimate, type Job, type Lead } from '../types';

export function Reports() {
  const { profile } = useAuth();
  const { trade, settings } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);

  useEffect(() => {
    if (!profile) return;
    setLoading(true);
    Promise.all([
      fetchCalls(profile).catch(() => []),
      fetchLeads(profile).catch(() => []),
      fetchEstimates(profile).catch(() => []),
      fetchJobs(profile).catch(() => []),
    ])
      .then(([cs, ls, est, jb]) => {
        setCalls(cs);
        setLeads(ls);
        setEstimates(est);
        setJobs(jb);
      })
      .finally(() => setLoading(false));
  }, [profile]);

  const funnel = useMemo(() => {
    const totalCalls = calls.length;
    const connected = calls.filter(
      (c) => c.status === 'completed' && !['no_answer', 'busy', 'voicemail', 'wrong_number'].includes(c.outcome)
    ).length;
    const appointments = leads.filter((l) => l.status === 'appointment' || Boolean(l.appointmentAt)).length;
    const estSent = estimates.length;
    const dealsSigned = estimates.filter((e) => e.status === 'signed').length + jobs.length;
    const maxCount = Math.max(1, totalCalls, leads.length, estSent, dealsSigned);

    return [
      { label: 'Outbound Calls', count: totalCalls, pct: Math.round((totalCalls / maxCount) * 100) },
      { label: 'Live Connections', count: connected, pct: Math.round((connected / maxCount) * 100) },
      { label: `${trade.appointmentLabel}s Set`, count: appointments, pct: Math.round((appointments / maxCount) * 100) },
      { label: 'Estimates Sent', count: estSent, pct: Math.round((estSent / maxCount) * 100) },
      { label: 'Won Deals & Jobs', count: dealsSigned, pct: Math.round((dealsSigned / maxCount) * 100) },
    ];
  }, [calls, leads, estimates, jobs, trade.appointmentLabel]);

  const leaderboard = useMemo(() => {
    const map: Record<
      string,
      { name: string; calls: number; appts: number; revenue: number; commission: number }
    > = {};
    const ensure = (name: string) => {
      const k = name || 'Team Member';
      if (!map[k]) map[k] = { name: k, calls: 0, appts: 0, revenue: 0, commission: 0 };
      return map[k];
    };
    calls.forEach((c) => {
      const r = ensure(c.agentName);
      r.calls += 1;
      if (c.outcome === 'appointment') r.appts += 1;
    });
    jobs.forEach((j) => {
      const r = ensure(j.assignedToName || j.createdByName);
      r.revenue += j.jobValue;
      r.commission += j.commissionAmount;
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue || b.appts - a.appts || b.calls - a.calls);
  }, [calls, jobs]);

  const dncCount = useMemo(
    () => calls.filter((c) => c.outcome === 'do_not_call').length,
    [calls]
  );

  const handleExport = (kind: 'leads' | 'calls' | 'estimates' | 'jobs' | 'summary') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'leads') {
      downloadCsvFile(
        `autodialer-leads-${stamp}.csv`,
        ['Name', 'Phone', 'Email', 'Address', 'Status', 'Carrier', 'Est Reroof Cost', 'Rep'],
        leads.map((l) => [
          l.name,
          l.phone,
          l.email,
          l.address,
          l.status,
          l.property?.insuranceCarrier || '',
          l.property?.estimatedReroofCost || 0,
          l.agentName,
        ])
      );
    } else if (kind === 'calls') {
      downloadCsvFile(
        `autodialer-calls-${stamp}.csv`,
        ['Contact', 'To', 'Agent', 'Status', 'Outcome', 'Duration Sec', 'Notes', 'Created'],
        calls.map((c) => [c.contactName, c.to, c.agentName, c.status, c.outcome, c.duration, c.notes, c.createdAt || ''])
      );
    } else if (kind === 'estimates') {
      downloadCsvFile(
        `autodialer-estimates-${stamp}.csv`,
        ['Title', 'Customer', 'Address', 'Status', 'Total', 'Deposit Paid', 'Created'],
        estimates.map((e) => [e.title, e.leadName, e.address, e.status, e.total, e.depositPaid ? 'Yes' : 'No', e.createdAt || ''])
      );
    } else if (kind === 'jobs') {
      downloadCsvFile(
        `autodialer-jobs-${stamp}.csv`,
        ['Title', 'Customer', 'Stage', 'Job Value', 'Commission', 'Payment Status', 'Rep'],
        jobs.map((j) => [j.title, j.customerName, j.stage, j.jobValue, j.commissionAmount, j.paymentStatus, j.assignedToName])
      );
    } else {
      downloadCsvFile(
        `autodialer-executive-summary-${stamp}.csv`,
        ['Stage', 'Count', 'Pct of Max'],
        funnel.map((s) => [s.label, s.count, `${s.pct}%`])
      );
    }
    toast.success(`Downloaded ${kind} CSV export`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Exports"
        subtitle={`Conversion funnel, rep leaderboard, commission accounting, compliance audit, and CSV exports for ${trade.name}.`}
      />

      {/* CSV Export Bar */}
      <section className="surface-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
            One-Click CSV Exports
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Download live workspace data for spreadsheets, accounting, and carrier packets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['summary', 'Executive Summary'],
              ['leads', `Leads (${leads.length})`],
              ['calls', `Call Logs (${calls.length})`],
              ['estimates', `Estimates (${estimates.length})`],
              ['jobs', `Jobs (${jobs.length})`],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              onClick={() => handleExport(kind)}
              className="btn-secondary text-xs !py-1.5 !px-3"
            >
              <Download size={13} className="text-[#8BF000]" />
              {label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Conversion Funnel */}
        <section className="lg:col-span-6 surface-panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp size={17} className="text-[#8BF000]" />
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              End-to-End Conversion Funnel
            </h2>
          </div>

          {loading ? (
            <div className="py-8 text-xs text-[var(--text-secondary)]">Calculating funnel…</div>
          ) : (
            <div className="space-y-3.5">
              {funnel.map((stage) => (
                <div key={stage.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">{stage.label}</span>
                    <span className="font-mono font-bold text-[#8BF000] tabular-nums">
                      {stage.count.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-[var(--track-bar)] overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, stage.pct)}%` }}
                      className="h-full rounded-full bg-[#8BF000] transition-all duration-300"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Compliance & Governance Summary */}
        <section className="lg:col-span-6 surface-panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck size={17} className="text-[#8BF000]" />
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Compliance &amp; Outbound Governance
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[var(--bg-elevated)] p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">Allowed Calling Hours</div>
              <div className="font-mono text-base font-bold text-[var(--text-primary)] mt-1">
                {settings.compliance?.callingHoursStart || '08:00'} –{' '}
                {settings.compliance?.callingHoursEnd || '20:30'}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">DNC Suppressed Numbers</div>
              <div className="font-mono text-base font-bold text-rose-400 mt-1 tabular-nums">
                {dncCount}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">DNC Auto-Screening</div>
              <div className="text-sm font-bold text-[#8BF000] mt-1">
                {settings.compliance?.enforceDnc !== false ? 'Enabled' : 'Paused'}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">SMS Opt-Out Footer</div>
              <div className="text-sm font-bold text-[#8BF000] mt-1">
                {settings.compliance?.smsOptOutFooter !== false ? 'STOP Enforced' : 'Optional'}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Rep Leaderboard & Commission Table */}
      <section className="surface-panel p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Award size={17} className="text-[#8BF000]" />
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
            Sales Rep Leaderboard &amp; Commissions
          </h2>
        </div>

        {leaderboard.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--text-secondary)] flex flex-col items-center gap-2">
            <BarChart3 size={22} className="text-[var(--text-muted)]" />
            <span>Make calls or schedule field jobs to populate rep leaderboard stats.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  <th className="py-2.5 pr-4">Representative</th>
                  <th className="py-2.5 px-4 text-right">Calls</th>
                  <th className="py-2.5 px-4 text-right">Appointments</th>
                  <th className="py-2.5 px-4 text-right">Closed Job Revenue</th>
                  <th className="py-2.5 pl-4 text-right">Commissions Earned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {leaderboard.map((rep, idx) => (
                  <tr key={rep.name} className="hover:bg-[#8BF000]/[0.04]">
                    <td className="py-3 pr-4 font-semibold text-[var(--text-primary)] flex items-center gap-2.5">
                      <span className="h-6 w-6 rounded-full bg-[#8BF000]/15 text-[#8BF000] font-mono text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      {rep.name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {rep.calls}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-sky-400 font-semibold">
                      {rep.appts}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                      {fmtCurrency(rep.revenue)}
                    </td>
                    <td className="py-3 pl-4 text-right font-mono tabular-nums font-bold text-[#8BF000]">
                      {fmtCurrency(rep.commission)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
