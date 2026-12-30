import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Play,
  RotateCcw,
  Search,
  PhoneCall,
  UserPlus,
  Plus,
  X,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import {
  addContactToList,
  fetchListById,
  fetchListContacts,
  requeueUnansweredContacts,
} from '../lib/db';
import type { Contact, ContactStatus, DialList } from '../types';
import { PageHeader } from '../components/PageHeader';
import { ContactStatusText, OutcomeText, ProgressBar } from '../components/StatusLabels';
import { SpreadsheetImportModal } from '../components/SpreadsheetImportModal';

const TABS: Array<{ key: ContactStatus | ''; label: string }> = [
  { key: '', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'callback', label: 'Callback' },
  { key: 'completed', label: 'Completed' },
];

export function ListDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [list, setList] = useState<DialList | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [tab, setTab] = useState<ContactStatus | ''>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [requeueing, setRequeueing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addAddress, setAddAddress] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [meta, rows] = await Promise.all([
        fetchListById(id),
        fetchListContacts(id, tab),
      ]);
      setList(meta);
      setContacts(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load list contacts.');
    } finally {
      setLoading(false);
    }
  }, [id, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const handleRequeue = async () => {
    if (!id) return;
    setRequeueing(true);
    try {
      const count = await requeueUnansweredContacts(id);
      toast.success(
        count > 0
          ? `Requeued ${count} contact${count === 1 ? '' : 's'}.`
          : 'No unanswered contacts to requeue.'
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to requeue list.');
    } finally {
      setRequeueing(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !profile) return;
    setAdding(true);
    try {
      const created = await addContactToList(id, profile, {
        name: addName,
        phone: addPhone,
        email: addEmail,
        address: addAddress,
      });
      toast.success(`Added ${created.name} to list.`);
      setAddName('');
      setAddPhone('');
      setAddEmail('');
      setAddAddress('');
      setAddOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add contact.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <Link to="/lists" className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)]">
            <ArrowLeft size={13} />
            Lists
          </Link>
        }
        title={list?.name || 'Contact List'}
        subtitle={
          list
            ? `${list.totalCount} total contacts · ${list.pendingCount} pending · ${list.callbackCount} callbacks · ${list.completedCount} completed`
            : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="btn-secondary text-xs"
            >
              <FileSpreadsheet size={14} className="text-[#8BF000]" />
              Import Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => setAddOpen((v) => !v)}
              className="btn-secondary text-xs"
            >
              {addOpen ? <X size={14} /> : <UserPlus size={14} />}
              {addOpen ? 'Cancel' : 'Add Contact'}
            </button>
            <button
              type="button"
              disabled={requeueing}
              onClick={handleRequeue}
              className="btn-secondary text-xs"
            >
              <RotateCcw size={14} />
              Requeue unanswered
            </button>
            {id && (
              <Link to={`/dialer?listId=${encodeURIComponent(id)}`} className="btn-primary text-xs">
                <Play size={14} />
                Dial This List
              </Link>
            )}
          </div>
        }
      />

      {addOpen && (
        <form
          onSubmit={(e) => void handleAddContact(e)}
          className="surface-panel p-4 grid sm:grid-cols-5 gap-3 items-end"
        >
          <input
            type="text"
            required
            placeholder="Name"
            value={addName}
            onChange={(e) => setAddName(e.target.value)}
            className="field-input text-xs"
          />
          <input
            type="tel"
            required
            placeholder="Phone"
            value={addPhone}
            onChange={(e) => setAddPhone(e.target.value)}
            className="field-input text-xs font-mono"
          />
          <input
            type="email"
            placeholder="Email (optional)"
            value={addEmail}
            onChange={(e) => setAddEmail(e.target.value)}
            className="field-input text-xs"
          />
          <input
            type="text"
            placeholder="Address (optional)"
            value={addAddress}
            onChange={(e) => setAddAddress(e.target.value)}
            className="field-input text-xs"
          />
          <button type="submit" disabled={adding} className="btn-primary text-xs justify-center">
            {adding ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
            Save Contact
          </button>
        </form>
      )}

      {list && (
        <div className="surface-panel p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-elevated)] rounded-lg border border-[var(--border-subtle)]">
            {TABS.map((t) => (
              <button
                key={t.key || 'all'}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === t.key
                    ? 'bg-[#8BF000] text-[#070A05] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 flex-1 justify-end min-w-[240px]">
            <div className="relative max-w-xs w-full">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="search"
                className="field-input !pl-9 !py-1.5 text-xs"
                placeholder="Search name, phone, address…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="hidden md:block w-44">
              <ProgressBar completed={list.completedCount} total={list.totalCount} />
            </div>
          </div>
        </div>
      )}

      <section className="surface-panel overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 rounded bg-[var(--bg-elevated)] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
            No contacts match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-3 px-4">Homeowner</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Property address</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-4 text-right">Attempts</th>
                  <th className="py-3 px-4 text-right">Dial</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-elevated)]/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[var(--text-primary)]">{c.name || 'Unnamed'}</div>
                      {c.notes && (
                        <div className="text-xs text-[var(--text-secondary)] truncate max-w-xs mt-0.5">
                          {c.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                      {c.phone}
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--text-secondary)] max-w-xs truncate">
                      {c.address || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <ContactStatusText status={c.status} />
                    </td>
                    <td className="py-3 px-4">
                      <OutcomeText outcome={c.outcome} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                      {c.attempts}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {id && (c.status === 'pending' || c.status === 'callback') ? (
                        <Link
                          to={`/dialer?listId=${encodeURIComponent(id)}&contactId=${encodeURIComponent(c.id)}`}
                          className="btn-secondary !py-1 !px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <PhoneCall size={12} className="text-[#8BF000]" />
                          Dial
                        </Link>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <SpreadsheetImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingLists={list ? [list] : []}
        defaultTargetListId={id}
        onImported={(result) => {
          if (result.openDialer) {
            navigate(`/dialer?listId=${encodeURIComponent(result.listId)}`);
          } else {
            void load();
          }
        }}
      />
    </div>
  );
}
