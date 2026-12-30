import { useState } from 'react';
import { X, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import { assignListMembers } from '../lib/db';
import type { DialList, UserProfile } from '../types';

interface AssignModalProps {
  list: DialList | null;
  users: UserProfile[];
  onClose: () => void;
  onSaved: (listId: string, assignedTo: string[]) => void;
}

export function AssignModal({ list, users, onClose, onSaved }: AssignModalProps) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(list?.assignedTo || []));
  const [saving, setSaving] = useState(false);

  if (!list) return null;

  const toggle = (uid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const ids = Array.from(selected);
      await assignListMembers(list.id, ids);
      onSaved(list.id, ids);
      toast.success('Team assignments saved.');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save assignments.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="surface-panel max-w-md w-full p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Assign dialing list</h2>
            <p className="text-xs text-slate-400 mt-1">{list.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X size={17} />
          </button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {users.map((u) => {
            const checked = selected.has(u.uid);
            return (
              <label
                key={u.uid}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0F17] border border-white/[0.08] cursor-pointer hover:border-white/20"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">{u.name}</div>
                  <div className="text-xs text-slate-400 truncate">
                    {u.role === 'admin' ? 'Admin' : 'Agent'} · {u.email}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(u.uid)}
                  className="accent-indigo-500 h-4 w-4 shrink-0"
                />
              </label>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.07]">
          <button type="button" onClick={onClose} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="button" disabled={saving} onClick={handleSave} className="btn-primary text-xs">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Save access
          </button>
        </div>
      </div>
    </div>
  );
}
