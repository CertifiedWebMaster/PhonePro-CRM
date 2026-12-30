import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Briefcase,
  Trash2,
  Calendar,
  CheckCircle2,
  DollarSign,
  Loader2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { createJob, deleteJob, fetchJobs, fetchLeads, updateJob } from '../lib/db';
import { PageHeader } from '../components/PageHeader';
import {
  fmtCurrency,
  fmtShortDate,
  JOB_STAGE_META,
  type Job,
  type JobPaymentStatus,
  type JobStage,
  type Lead,
} from '../types';

export function Jobs() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stageFilter, setStageFilter] = useState<JobStage | 'all'>('all');

  const [creating, setCreating] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [address, setAddress] = useState('');
  const [title, setTitle] = useState('');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [assignedToName, setAssignedToName] = useState('');
  const [jobValue, setJobValue] = useState(12500);
  const [commissionRate, setCommissionRate] = useState(trade.defaultCommissionRate);
  const [crewNotes, setCrewNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [jb, ls] = await Promise.all([fetchJobs(profile), fetchLeads(profile)]);
      setJobs(jb);
      setLeads(ls);
      setAssignedToName(profile.name);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load jobs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [profile]);

  const handleCreate = async () => {
    if (!profile || !customerName.trim() || !title.trim()) {
      toast.error('Enter customer name and job title.');
      return;
    }
    setSaving(true);
    try {
      const created = await createJob(profile, {
        customerName: customerName.trim(),
        address: address.trim(),
        tradeId: trade.id,
        title: title.trim(),
        stage: 'scheduled',
        scheduledDate,
        assignedToName: assignedToName.trim() || profile.name,
        crewNotes,
        jobValue,
        commissionRate,
        paymentStatus: 'unpaid',
        progressPct: 20,
      });
      setJobs((prev) => [created, ...prev]);
      setCreating(false);
      setCustomerName('');
      setAddress('');
      setTitle('');
      setCrewNotes('');
      toast.success('Field job scheduled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create job.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (
    job: Job,
    patch: Partial<Pick<Job, 'stage' | 'paymentStatus' | 'progressPct'>>
  ) => {
    try {
      await updateJob(job.id, patch);
      setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, ...patch } : j)));
      toast.success('Job updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update job.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteJob(id);
      setJobs((prev) => prev.filter((j) => j.id !== id));
      toast.success('Job deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete job.');
    }
  };

  const filtered = useMemo(
    () => (stageFilter === 'all' ? jobs : jobs.filter((j) => j.stage === stageFilter)),
    [jobs, stageFilter]
  );

  const metrics = useMemo(() => {
    const activeValue = jobs.reduce((s, j) => s + j.jobValue, 0);
    const paidValue = jobs.filter((j) => j.paymentStatus === 'paid').reduce((s, j) => s + j.jobValue, 0);
    const totalCommissions = jobs.reduce((s, j) => s + j.commissionAmount, 0);
    return { activeValue, paidValue, totalCommissions };
  }, [jobs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Projects & Field Jobs · ${trade.shortName}`}
        subtitle="Track work orders, field crew progress, trade checklists, invoices, and rep commission payouts."
        actions={
          <button
            type="button"
            onClick={() => {
              setTitle(trade.estimateTemplates[0]?.title || `${trade.shortName} Installation`);
              setCommissionRate(profile?.commissionRate ?? trade.defaultCommissionRate);
              setCreating(true);
            }}
            className="btn-primary"
          >
            <Plus size={15} />
            Schedule Field Job
          </button>
        }
      />

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-panel p-4">
          <div className="text-xs text-[var(--text-secondary)]">Total Work Order Value</div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
            {fmtCurrency(metrics.activeValue)}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="text-xs text-[var(--text-secondary)]">Collected / Paid Revenue</div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-[#8BF000] mt-1">
            {fmtCurrency(metrics.paidValue)}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="text-xs text-[var(--text-secondary)]">Rep Commissions Accrued</div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-amber-400 mt-1">
            {fmtCurrency(metrics.totalCommissions)}
          </div>
        </div>
      </div>

      {/* Stage Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['all', 'scheduled', 'in_progress', 'inspection', 'completed', 'invoiced'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              stageFilter === st
                ? 'bg-[#8BF000] text-[#070A05]'
                : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {st === 'all' ? 'All Jobs' : JOB_STAGE_META[st].label}
          </button>
        ))}
      </div>

      {/* Create Job Modal/Panel */}
      {creating && (
        <section className="surface-panel p-6 space-y-4 border-[#8BF000]/40">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Schedule New Field Job
            </h2>
            <button type="button" onClick={() => setCreating(false)} className="p-1 text-[var(--text-secondary)]">
              <X size={18} />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="field-label">Pick from Leads (optional)</label>
              <select
                onChange={(e) => {
                  const found = leads.find((l) => l.id === e.target.value);
                  if (found) {
                    setCustomerName(found.name);
                    setAddress(found.address);
                  }
                }}
                className="field-input"
              >
                <option value="">Manual entry</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Customer name</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Homeowner name"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Property address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, City, State"
                className="field-input"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="field-label">Job / Work order title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Scheduled date</label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="field-input font-mono"
              />
            </div>
            <div>
              <label className="field-label">Lead technician / Rep</label>
              <input
                type="text"
                value={assignedToName}
                onChange={(e) => setAssignedToName(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="field-label">Contract value ($)</label>
              <input
                type="number"
                min={0}
                value={jobValue}
                onChange={(e) => setJobValue(Number(e.target.value) || 0)}
                className="field-input font-mono"
              />
            </div>
            <div>
              <label className="field-label">Rep commission rate (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={commissionRate}
                onChange={(e) => setCommissionRate(Number(e.target.value) || 0)}
                className="field-input font-mono"
              />
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3">
              <div className="text-[11px] text-[var(--text-secondary)]">Calculated Rep Payout</div>
              <div className="font-display text-lg font-extrabold text-[#8BF000] tabular-nums">
                {fmtCurrency((jobValue * commissionRate) / 100)}
              </div>
            </div>
          </div>

          <div>
            <label className="field-label">Crew instructions &amp; materials</label>
            <textarea
              rows={2}
              value={crewNotes}
              onChange={(e) => setCrewNotes(e.target.value)}
              placeholder="Gate code, material staging notes, permit number..."
              className="field-input"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" disabled={saving} onClick={() => void handleCreate()} className="btn-primary">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Create Field Job
            </button>
          </div>
        </section>
      )}

      {/* Jobs Grid */}
      {loading ? (
        <div className="surface-panel p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading field jobs…
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-panel p-10 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-[#8BF000]/15 text-[#8BF000] flex items-center justify-center mx-auto">
            <Briefcase size={22} />
          </div>
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
            No field jobs in this stage
          </h3>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Convert any signed estimate into a field job, or schedule a new work order directly
            above.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          {filtered.map((job) => {
            const meta = JOB_STAGE_META[job.stage];
            return (
              <article key={job.id} className="surface-panel p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        {job.title}
                      </h3>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] ${meta.textCls}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      {job.customerName}
                      {job.address ? ` · ${job.address}` : ''}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)] mt-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={12} />
                        {fmtShortDate(job.scheduledDate)}
                      </span>
                      <span>Crew/Rep: {job.assignedToName}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                      {fmtCurrency(job.jobValue)}
                    </div>
                    <div className="text-[11px] font-mono text-[#8BF000] tabular-nums">
                      Payout: {fmtCurrency(job.commissionAmount)} ({job.commissionRate}%)
                    </div>
                  </div>
                </div>

                {/* Progress Control */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Field Completion Progress</span>
                    <span className="font-mono font-bold text-[#8BF000] tabular-nums">
                      {job.progressPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={job.progressPct}
                    onChange={(e) =>
                      void handleUpdate(job, { progressPct: Number(e.target.value) })
                    }
                    className="w-full accent-[#8BF000] cursor-pointer"
                  />
                </div>

                {/* Trade Field Checklist Reference */}
                <div className="rounded-xl bg-[var(--bg-elevated)] p-3 space-y-1">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                    {trade.shortName} Quality Milestones
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {trade.jobChecklist.slice(0, 4).map((step, i) => (
                      <span
                        key={step}
                        className={`text-[11px] px-2 py-0.5 rounded-md ${
                          job.progressPct >= (i + 1) * 25
                            ? 'bg-[#8BF000]/20 text-[#8BF000] font-semibold'
                            : 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                        }`}
                      >
                        {step}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={job.stage}
                      onChange={(e) => {
                        const st = e.target.value as JobStage;
                        const pctMap: Record<JobStage, number> = {
                          scheduled: 20,
                          in_progress: 55,
                          inspection: 80,
                          completed: 95,
                          invoiced: 100,
                        };
                        void handleUpdate(job, { stage: st, progressPct: pctMap[st] });
                      }}
                      className="rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="in_progress">In Progress</option>
                      <option value="inspection">Inspection / QC</option>
                      <option value="completed">Completed</option>
                      <option value="invoiced">Invoiced &amp; Paid</option>
                    </select>

                    <select
                      value={job.paymentStatus}
                      onChange={(e) =>
                        void handleUpdate(job, { paymentStatus: e.target.value as JobPaymentStatus })
                      }
                      className="rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="unpaid">Unpaid</option>
                      <option value="deposit_paid">Deposit Paid</option>
                      <option value="paid">Paid in Full</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDelete(job.id)}
                    className="p-2 rounded-full text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10"
                    aria-label="Delete job"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
