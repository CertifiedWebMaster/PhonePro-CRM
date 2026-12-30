import { useEffect, useRef, useState } from 'react';
import { Paperclip, Upload, Download, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import {
  deleteAttachment,
  fetchContactAttachments,
  uploadContactAttachment,
} from '../lib/db';
import type { Attachment } from '../types';

interface AttachmentsProps {
  contactId: string;
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function Attachments({ contactId }: AttachmentsProps) {
  const { profile } = useAuth();
  const [files, setFiles] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!profile || !contactId) return;
    setLoading(true);
    fetchContactAttachments(profile, contactId)
      .then(setFiles)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Failed to load attachments.'))
      .finally(() => setLoading(false));
  }, [profile, contactId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile) return;
    setUploading(true);
    try {
      const created = await uploadContactAttachment(profile, contactId, file);
      setFiles((prev) => [created, ...prev]);
      toast.success(`Attached ${created.fileName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to upload attachment.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAttachment(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      toast.success('Attachment removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove attachment.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Paperclip size={15} className="text-slate-400" />
          <span>Attachments</span>
          <span className="text-xs font-normal text-slate-400 tabular-nums">({files.length})</span>
        </div>
        <div>
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={handleUpload}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="btn-secondary !py-1.5 !px-3 text-xs"
          >
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            Attach file
          </button>
        </div>
      </div>

      {loading && <p className="text-xs text-slate-500">Loading attachments…</p>}

      {!loading && files.length === 0 && (
        <p className="text-xs text-slate-500">
          No files attached yet (photos, roof reports, or insurance declarations up to 240 KB).
        </p>
      )}

      {files.length > 0 && (
        <ul className="divide-y divide-white/[0.06] border border-white/[0.07] rounded-xl overflow-hidden bg-[#0B0F17]">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="text-slate-200 font-medium truncate">{f.fileName}</div>
                <div className="text-slate-500 tabular-nums">
                  {fmtSize(f.size)} · {f.uploadedByName}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={f.dataUrl}
                  download={f.fileName}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                  title="Download file"
                >
                  <Download size={14} />
                </a>
                <button
                  type="button"
                  onClick={() => void handleDelete(f.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                  title="Delete attachment"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
