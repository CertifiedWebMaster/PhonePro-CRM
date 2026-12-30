import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Papa from 'papaparse';
import {
  Upload,
  RotateCcw,
  Trash2,
  Users,
  Plus,
  Loader2,
  ArrowRight,
  Download,
  Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import {
  createDialListWithContacts,
  deleteDialList,
  fetchListContacts,
  fetchLists,
  fetchTeamUsers,
  requeueUnansweredContacts,
  SAMPLE_FLORIDA_CONTACTS,
  type NewContactInput,
} from '../lib/db';
import { fmtDate, type DialList, type UserProfile } from '../types';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/StatusLabels';
import { AssignModal } from '../components/AssignModal';

function pickField(row: Record<string, unknown>, candidates: string[]): string {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const found = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === cand);
    if (found && row[found] != null && String(row[found]).trim()) {
      return String(row[found]).trim();
    }
  }
  return '';
}

function parseCsvRows(rows: Array<Record<string, unknown>>): NewContactInput[] {
  return rows
    .map((r) => {
      const first = pickField(r, ['firstname', 'first', 'fname']);
      const last = pickField(r, ['lastname', 'last', 'lname']);
      const fullName =
        pickField(r, ['name', 'fullname', 'homeowner', 'owner', 'contact']) ||
        [first, last].filter(Boolean).join(' ');
      const phone = pickField(r, [
        'phone',
        'phonenumber',
        'mobile',
        'cell',
        'telephone',
        'tel',
        'primaryphone',
      ]);
      const email = pickField(r, ['email', 'emailaddress', 'mail']);
      const street = pickField(r, ['address', 'propertyaddress', 'street', 'streetaddress']);
      const city = pickField(r, ['city']);
      const state = pickField(r, ['state', 'st']);
      const zip = pickField(r, ['zip', 'zipcode', 'postal', 'postalcode']);
      const address = [street, city, [state, zip].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(', ');
      return { name: fullName || 'Homeowner', phone, email, address };
    })
    .filter((c) => c.phone.length >= 3);
}

export function Lists() {
  const { profile } = useAuth();
  const [lists, setLists] = useState<DialList[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [listName, setListName] = useState('');
  const [assignTarget, setAssignTarget] = useState<DialList | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = profile?.role === 'admin';

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [fetched, users] = await Promise.all([
        fetchLists(profile),
        isAdmin ? fetchTeamUsers() : Promise.resolve([]),
      ]);
      setLists(fetched);
      setTeamUsers(users);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load lists.');
    } finally {
      setLoading(false);
    }
  }, [profile, isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile) return;

    setUploading(true);
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const parsed = parseCsvRows(results.data);
          if (parsed.length === 0) {
            toast.error('No rows with a valid Phone column were found in this CSV.');
            return;
          }
          const title = listName.trim() || file.name.replace(/\.csv$/i, '');
          const created = await createDialListWithContacts(profile, title, file.name, parsed);
          setLists((prev) => [created, ...prev]);
          setListName('');
          toast.success(`Imported ${created.totalCount} contacts into "${created.name}".`);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Failed to import CSV.');
        } finally {
          setUploading(false);
        }
      },
      error: (err) => {
        toast.error(err.message || 'Could not parse CSV file.');
        setUploading(false);
      },
    });
  };

  const handleSample = async () => {
    if (!profile) return;
    setUploading(true);
    try {
      const created = await createDialListWithContacts(
        profile,
        'Tampa Bay Storm Belt — Sample List',
        'tampa-bay-sample.csv',
        SAMPLE_FLORIDA_CONTACTS
      );
      setLists((prev) => [created, ...prev]);
      toast.success('Sample dialing list added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create sample list.');
    } finally {
      setUploading(false);
    }
  };

  const handleRequeue = async (list: DialList) => {
    setBusyId(list.id);
    try {
      const count = await requeueUnansweredContacts(list.id);
      if (count === 0) {
        toast.info('No unanswered or busy contacts to requeue.');
      } else {
        toast.success(`Requeued ${count} contact${count === 1 ? '' : 's'} back to pending.`);
        await load();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to requeue contacts.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = async (list: DialList) => {
    try {
      const contacts = await fetchListContacts(list.id);
      const csv = Papa.unparse(
        contacts.map((c) => ({
          Name: c.name,
          Phone: c.phone,
          Email: c.email,
          Address: c.address,
          Status: c.status,
          Outcome: c.outcome,
          Attempts: c.attempts,
          Notes: c.notes,
        }))
      );
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${list.name.replace(/[^\w-]+/g, '-')}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export list.');
    }
  };

  const handleDelete = async (list: DialList) => {
    setBusyId(list.id);
    try {
      await deleteDialList(list.id);
      setLists((prev) => prev.filter((l) => l.id !== list.id));
      toast.success(`Deleted "${list.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete list.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dialing Lists"
        subtitle="Upload CSV contact lists, track queue completion, and assign lists to reps."
        actions={
          <button
            type="button"
            disabled={uploading}
            onClick={handleSample}
            className="btn-secondary text-xs"
          >
            <Plus size={14} />
            Load sample list
          </button>
        }
      />

      {/* CSV Upload Bar */}
      <section className="surface-panel p-5 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[220px] space-y-1.5">
          <label className="field-label" htmlFor="new-list-name">
            List name (optional — defaults to CSV filename)
          </label>
          <input
            id="new-list-name"
            type="text"
            className="field-input"
            placeholder="e.g. Clearwater Hail Zone — North"
            value={listName}
            onChange={(e) => setListName(e.target.value)}
          />
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="btn-primary"
          >
            {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
            Upload CSV
          </button>
        </div>
        <p className="w-full text-xs text-[var(--text-secondary)]">
          Auto-detects Name (or First/Last), Phone, Email, Address, City, State, and Zip columns.
        </p>
      </section>

      {/* Lists Table */}
      <section className="surface-panel overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
            ))}
          </div>
        ) : lists.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">No dialing lists yet</h3>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
              Upload any homeowner CSV or load our sample Renova Restoration &amp; Roofing list to start
              dialing immediately.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button type="button" onClick={handleSample} className="btn-primary text-xs">
                <Plus size={14} />
                Load sample list
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="btn-secondary text-xs"
              >
                <Upload size={14} />
                Upload CSV
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-3 px-4">List</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4 text-right">Pending</th>
                  <th className="py-3 px-4 text-right">Callbacks</th>
                  <th className="py-3 px-4 text-right">Completed</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {lists.map((l) => (
                  <tr key={l.id} className="hover:bg-[var(--bg-elevated)]/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <Link
                        to={`/lists/${l.id}`}
                        className="font-semibold text-[var(--text-primary)] hover:text-[#8BF000] inline-flex items-center gap-1.5"
                      >
                        <span>{l.name}</span>
                        <ArrowRight size={13} className="text-[var(--text-muted)]" />
                      </Link>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                        {l.totalCount} contacts · {l.assignedTo.length} rep
                        {l.assignedTo.length === 1 ? '' : 's'} · {fmtDate(l.createdAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 w-52">
                      <ProgressBar completed={l.completedCount} total={l.totalCount} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
                      {l.pendingCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-sky-500 tabular-nums">
                      {l.callbackCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-emerald-500 tabular-nums">
                      {l.completedCount}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/dialer?listId=${encodeURIComponent(l.id)}`}
                          className="btn-primary !py-1.5 !px-2.5 text-xs mr-1"
                          title="Open in Power Dialer"
                        >
                          <Play size={12} />
                          Dial
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === l.id}
                          onClick={() => void handleRequeue(l)}
                          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                          title="Requeue unanswered/busy contacts"
                        >
                          <RotateCcw size={15} />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setAssignTarget(l)}
                            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                            title="Assign reps"
                          >
                            <Users size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleExportCsv(l)}
                          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                          title="Download CSV"
                        >
                          <Download size={15} />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === l.id}
                          onClick={() => void handleDelete(l)}
                          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10"
                          title="Delete list"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AssignModal
        list={assignTarget}
        users={teamUsers}
        onClose={() => setAssignTarget(null)}
        onSaved={(id, assignedTo) =>
          setLists((prev) => prev.map((l) => (l.id === id ? { ...l, assignedTo } : l)))
        }
      />
    </div>
  );
}
