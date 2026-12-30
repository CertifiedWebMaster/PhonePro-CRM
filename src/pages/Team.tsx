import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Ban, RotateCcw, Trash2, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { fetchJobs, fetchTeamUsers, removeTeamUser, updateTeamUser } from '../lib/db';
import { fmtCurrency, fmtDate, type Job, type UserProfile, type UserRole } from '../types';
import { PageHeader } from '../components/PageHeader';

export function Team() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [list, allJobs] = await Promise.all([
        fetchTeamUsers(),
        fetchJobs(profile).catch(() => []),
      ]);
      setUsers(list);
      setJobs(allJobs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load team members.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile?.role === 'admin') {
      void load();
    }
  }, [profile?.role, load]);

  const payoutsByName = useMemo(() => {
    const map: Record<string, { earned: number; owed: number; jobs: number }> = {};
    jobs.forEach((j) => {
      const k = (j.assignedToName || j.createdByName || '').toLowerCase();
      if (!map[k]) map[k] = { earned: 0, owed: 0, jobs: 0 };
      map[k].jobs += 1;
      map[k].earned += j.commissionAmount;
      if (j.paymentStatus !== 'paid') map[k].owed += j.commissionAmount;
    });
    return map;
  }, [jobs]);

  if (profile?.role !== 'admin') {
    return (
      <div className="surface-panel p-8 text-center text-sm text-[var(--text-secondary)]">
        Administrator permissions are required to manage team members and commissions.
      </div>
    );
  }

  const handleRoleChange = async (u: UserProfile, role: UserRole) => {
    setBusyUid(u.uid);
    try {
      await updateTeamUser(u.uid, { role });
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, role } : x)));
      toast.success(`Updated ${u.name} to ${role}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleCommissionChange = async (u: UserProfile, rate: number) => {
    const safeRate = Math.max(0, Math.min(100, rate));
    setBusyUid(u.uid);
    try {
      await updateTeamUser(u.uid, { commissionRate: safeRate });
      setUsers((prev) =>
        prev.map((x) => (x.uid === u.uid ? { ...x, commissionRate: safeRate } : x))
      );
      toast.success(`Updated ${u.name}'s commission rate to ${safeRate}%.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update commission rate.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSuspend = async (u: UserProfile) => {
    setBusyUid(u.uid);
    try {
      const next = !u.suspended;
      await updateTeamUser(u.uid, { suspended: next });
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, suspended: next } : x)));
      toast.success(next ? `Suspended ${u.name}.` : `Restored ${u.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update member status.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemove = async (u: UserProfile) => {
    setBusyUid(u.uid);
    try {
      await removeTeamUser(u.uid);
      setUsers((prev) => prev.filter((x) => x.uid !== u.uid));
      toast.success(`Removed ${u.name} from workspace.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove user.');
    } finally {
      setBusyUid(null);
    }
  };

  const totalOwed = jobs
    .filter((j) => j.paymentStatus !== 'paid')
    .reduce((s, j) => s + j.commissionAmount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team & Commission Payouts"
        subtitle={`Manage rep roles, set individual commission rates (default ${trade.defaultCommissionRate}% for ${trade.shortName}), and track earned payouts.`}
        actions={
          <div className="surface-panel px-4 py-2 flex items-center gap-2 text-xs">
            <DollarSign size={14} className="text-[#8BF000]" />
            <span className="text-[var(--text-secondary)]">Pending Payouts:</span>
            <span className="font-mono font-bold text-[#8BF000] tabular-nums">
              {fmtCurrency(totalOwed)}
            </span>
          </div>
        }
      />

      <section className="surface-panel overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 rounded bg-[var(--bg-elevated)] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)]">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Commission %</th>
                  <th className="py-3 px-4 text-right">Earned / Owed</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {users.map((u) => {
                  const isSelf = u.uid === profile.uid;
                  const pay = payoutsByName[u.name.toLowerCase()] || { earned: 0, owed: 0, jobs: 0 };
                  return (
                    <tr key={u.uid} className="hover:bg-[#8BF000]/[0.03]">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {u.name}{' '}
                          {isSelf && (
                            <span className="text-xs text-[var(--text-secondary)]">(You)</span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          disabled={isSelf || busyUid === u.uid}
                          aria-label={`Role for ${u.name}`}
                          className="bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-lg px-2.5 py-1 text-xs text-[var(--text-primary)] disabled:opacity-50"
                          value={u.role}
                          onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                        >
                          <option value="agent">Agent</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            defaultValue={u.commissionRate ?? trade.defaultCommissionRate}
                            onBlur={(e) => {
                              const next = Number(e.target.value);
                              if (
                                Number.isFinite(next) &&
                                next !== (u.commissionRate ?? trade.defaultCommissionRate)
                              ) {
                                void handleCommissionChange(u, next);
                              }
                            }}
                            className="w-16 bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-lg px-2 py-1 text-xs font-mono text-[var(--text-primary)]"
                            aria-label={`Commission rate for ${u.name}`}
                          />
                          <span className="text-xs text-[var(--text-muted)]">%</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                        <div className="font-bold text-[#8BF000]">{fmtCurrency(pay.earned)}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {fmtCurrency(pay.owed)} due · {pay.jobs} jobs
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {u.suspended ? (
                          <span className="text-rose-400 font-medium">Suspended</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#8BF000] font-semibold">
                            <ShieldCheck size={13} />
                            Active
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                        {fmtDate(u.createdAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isSelf || busyUid === u.uid}
                            onClick={() => void handleToggleSuspend(u)}
                            className="btn-secondary !py-1 !px-2.5 text-xs"
                          >
                            {u.suspended ? <RotateCcw size={13} /> : <Ban size={13} />}
                            {u.suspended ? 'Restore' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || busyUid === u.uid}
                            onClick={() => void handleRemove(u)}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
                            title="Remove user"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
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
