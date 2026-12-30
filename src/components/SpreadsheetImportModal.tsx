import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Download,
  PhoneCall,
  ListPlus,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { appendContactsToList, createDialListWithContacts } from '../lib/db';
import {
  MAPPING_FIELDS,
  MAX_IMPORT_ROWS,
  SPREADSHEET_ACCEPT,
  autoMapColumns,
  buildContactsFromSheet,
  downloadCallingListTemplate,
  parseSpreadsheetFile,
  suggestListNameFromFile,
  type ColumnMapping,
  type ColumnMappingKey,
  type ParsedSpreadsheet,
} from '../lib/spreadsheetImport';
import type { DialList } from '../types';

export interface SpreadsheetImportResult {
  listId: string;
  listName: string;
  importedCount: number;
  mode: 'create' | 'append';
  createdList?: DialList;
  openDialer: boolean;
}

interface SpreadsheetImportModalProps {
  open: boolean;
  onClose: () => void;
  existingLists: DialList[];
  defaultTargetListId?: string;
  initialFile?: File | null;
  onImported: (result: SpreadsheetImportResult) => void;
}

export function SpreadsheetImportModal({
  open,
  onClose,
  existingLists,
  defaultTargetListId,
  initialFile,
  onImported,
}: SpreadsheetImportModalProps) {
  const { profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [parsed, setParsed] = useState<ParsedSpreadsheet | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>(() => autoMapColumns([]));
  const [deduplicate, setDeduplicate] = useState(true);
  const [showAdvancedMapping, setShowAdvancedMapping] = useState(false);

  const [mode, setMode] = useState<'create' | 'append'>(
    defaultTargetListId ? 'append' : 'create'
  );
  const [listName, setListName] = useState('');
  const [targetListId, setTargetListId] = useState(defaultTargetListId || '');

  const resetState = () => {
    setParsed(null);
    setSheetIndex(0);
    setMapping(autoMapColumns([]));
    setDeduplicate(true);
    setShowAdvancedMapping(false);
    setMode(defaultTargetListId ? 'append' : 'create');
    setTargetListId(defaultTargetListId || existingLists[0]?.id || '');
    setListName('');
    setDragging(false);
    setParsing(false);
    setSubmitting(false);
  };

  useEffect(() => {
    if (!open) {
      resetState();
      return;
    }
    setMode(defaultTargetListId ? 'append' : 'create');
    setTargetListId(defaultTargetListId || existingLists[0]?.id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTargetListId]);

  const loadFile = async (file: File) => {
    setParsing(true);
    try {
      const result = await parseSpreadsheetFile(file);
      const firstSheet = result.sheets[0];
      setParsed(result);
      setSheetIndex(0);
      setMapping(autoMapColumns(firstSheet.headers));
      const baseName = suggestListNameFromFile(result.fileName);
      setListName(
        result.fileType === 'excel' &&
          result.sheets.length > 1 &&
          firstSheet.name &&
          firstSheet.name.toLowerCase() !== 'sheet1'
          ? `${baseName} — ${firstSheet.name}`
          : baseName
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to parse spreadsheet.');
    } finally {
      setParsing(false);
    }
  };

  useEffect(() => {
    if (open && initialFile) {
      void loadFile(initialFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile]);

  const activeSheet = parsed?.sheets[sheetIndex] || null;

  const handleSheetChange = (nextIdx: number) => {
    if (!parsed) return;
    const sheet = parsed.sheets[nextIdx];
    if (!sheet) return;
    setSheetIndex(nextIdx);
    setMapping(autoMapColumns(sheet.headers));
    const baseName = suggestListNameFromFile(parsed.fileName);
    setListName(
      sheet.name && sheet.name.toLowerCase() !== 'sheet1'
        ? `${baseName} — ${sheet.name}`
        : baseName
    );
  };

  const handleMappingChange = (key: ColumnMappingKey, column: string) => {
    setMapping((prev) => ({ ...prev, [key]: column }));
  };

  const mappedResult = useMemo(() => {
    if (!activeSheet) return null;
    return buildContactsFromSheet(activeSheet.rows, mapping, {
      deduplicate,
      maxRows: MAX_IMPORT_ROWS,
    });
  }, [activeSheet, mapping, deduplicate]);

  const primaryFields = MAPPING_FIELDS.slice(0, 7);
  const secondaryFields = MAPPING_FIELDS.slice(7);

  const handleSubmit = async (openDialer: boolean) => {
    if (!profile || !parsed || !mappedResult) return;
    if (mappedResult.contacts.length === 0) {
      toast.error('No valid phone numbers found. Check your Phone column mapping.');
      return;
    }

    if (mode === 'append' && !targetListId) {
      toast.error('Select a calling list to append these contacts to.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const finalName =
          listName.trim() || suggestListNameFromFile(parsed.fileName) || 'Imported Calling List';
        const created = await createDialListWithContacts(
          profile,
          finalName,
          parsed.fileName,
          mappedResult.contacts
        );
        toast.success(
          `Created "${created.name}" with ${created.totalCount} contact${created.totalCount === 1 ? '' : 's'}.`
        );
        onImported({
          listId: created.id,
          listName: created.name,
          importedCount: created.totalCount,
          mode: 'create',
          createdList: created,
          openDialer,
        });
      } else {
        const added = await appendContactsToList(targetListId, profile, mappedResult.contacts);
        const existing = existingLists.find((l) => l.id === targetListId);
        const name = existing?.name || 'Calling List';
        toast.success(`Added ${added} contact${added === 1 ? '' : 's'} to "${name}".`);
        onImported({
          listId: targetListId,
          listName: name,
          importedCount: added,
          mode: 'append',
          openDialer,
        });
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to import contacts.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-spreadsheet-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#8BF000]/15 border border-[#8BF000]/35 flex items-center justify-center shrink-0">
              <FileSpreadsheet size={18} className="text-[#8BF000]" />
            </div>
            <div className="min-w-0">
              <h2
                id="import-spreadsheet-title"
                className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate"
              >
                Import Excel or CSV Calling List
              </h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                Upload .xlsx, .xls, .csv, or .tsv sheets, map columns, remove duplicates, and load straight into the Power Dialer.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Close import modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept={SPREADSHEET_ACCEPT}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void loadFile(file);
            }}
          />

          {/* Step 1: Dropzone */}
          {!parsed ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void loadFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
                  dragging
                    ? 'border-[#8BF000] bg-[#8BF000]/10'
                    : 'border-[var(--border-strong)] bg-[var(--bg-elevated)]/60 hover:border-[#8BF000]/60'
                }`}
              >
                {parsing ? (
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 size={32} className="animate-spin text-[#8BF000]" />
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Reading spreadsheet rows…
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-12 w-12 rounded-2xl bg-[#8BF000]/15 border border-[#8BF000]/35 flex items-center justify-center">
                      <Upload size={22} className="text-[#8BF000]" />
                    </div>
                    <div className="space-y-1">
                      <div className="font-display text-base font-bold text-[var(--text-primary)]">
                        Drop your Excel or CSV file here, or click to browse
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Supports .xlsx, .xls, .xlsm, .ods, .csv, and .tsv · Up to {MAX_IMPORT_ROWS} contacts per import (10 MB max)
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-4 py-3">
                <div className="text-xs text-[var(--text-secondary)]">
                  Need a clean starter sheet? Download a pre-formatted calling list template.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadCallingListTemplate('xlsx')}
                    className="btn-secondary !py-1.5 !px-3 text-xs"
                  >
                    <Download size={13} />
                    Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadCallingListTemplate('csv')}
                    className="btn-secondary !py-1.5 !px-3 text-xs"
                  >
                    <Download size={13} />
                    CSV (.csv)
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* File summary bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet size={18} className="text-[#8BF000] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {parsed.fileName}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {parsed.fileType === 'excel' ? 'Excel Workbook' : 'CSV Sheet'} ·{' '}
                      {parsed.sheets.length} sheet{parsed.sheets.length === 1 ? '' : 's'} ·{' '}
                      {activeSheet?.rows.length || 0} rows detected
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary !py-1.5 !px-3 text-xs"
                >
                  <RefreshCw size={13} />
                  Replace file
                </button>
              </div>

              {/* Worksheet picker (if multi-sheet Excel) */}
              {parsed.sheets.length > 1 && (
                <div className="space-y-1.5">
                  <label className="field-label" htmlFor="excel-sheet-select">
                    Select Excel Worksheet
                  </label>
                  <select
                    id="excel-sheet-select"
                    value={sheetIndex}
                    onChange={(e) => handleSheetChange(Number(e.target.value))}
                    className="field-input"
                  >
                    {parsed.sheets.map((s, idx) => (
                      <option key={s.name} value={idx}>
                        {s.name} ({s.rows.length} rows)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Destination: Create New List vs Append to Existing */}
              <div className="grid sm:grid-cols-12 gap-3.5 items-end">
                <div className="sm:col-span-5 space-y-1.5">
                  <span className="field-label">Import destination</span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setMode('create')}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                        mode === 'create'
                          ? 'bg-[#8BF000] text-[#070A05]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      New Calling List
                    </button>
                    <button
                      type="button"
                      disabled={existingLists.length === 0}
                      onClick={() => {
                        setMode('append');
                        if (!targetListId && existingLists[0]) {
                          setTargetListId(existingLists[0].id);
                        }
                      }}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${
                        mode === 'append'
                          ? 'bg-[#8BF000] text-[#070A05]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Add to Existing
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-7 space-y-1.5">
                  {mode === 'create' ? (
                    <>
                      <label className="field-label" htmlFor="import-list-name">
                        Calling List Name
                      </label>
                      <input
                        id="import-list-name"
                        type="text"
                        className="field-input"
                        placeholder="e.g. Orange County Storm Leads — Dec"
                        value={listName}
                        onChange={(e) => setListName(e.target.value)}
                      />
                    </>
                  ) : (
                    <>
                      <label className="field-label" htmlFor="import-target-list">
                        Select Existing Calling List
                      </label>
                      <select
                        id="import-target-list"
                        className="field-input"
                        value={targetListId}
                        onChange={(e) => setTargetListId(e.target.value)}
                      >
                        {existingLists.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name} ({l.totalCount} contacts)
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              </div>

              {/* Column Mapping */}
              {activeSheet && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[#8BF000]">
                        Column Mapping
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Auto-matched from your headers. Adjust any dropdown if a column looks off.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedMapping((v) => !v)}
                      className="text-xs font-semibold text-[#8BF000] hover:underline"
                    >
                      {showAdvancedMapping ? 'Hide extra fields' : 'Map City / State / Zip / Notes'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {(showAdvancedMapping ? MAPPING_FIELDS : primaryFields).map((field) => {
                      const missingRequired = field.required && !mapping[field.key];
                      return (
                        <div key={field.key} className="space-y-1">
                          <label
                            htmlFor={`map-${field.key}`}
                            className={`text-[11px] font-semibold flex items-center gap-1 ${
                              missingRequired ? 'text-amber-400' : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {field.label}
                            {field.required && <span className="text-[#8BF000]">*</span>}
                          </label>
                          <select
                            id={`map-${field.key}`}
                            value={mapping[field.key]}
                            onChange={(e) => handleMappingChange(field.key, e.target.value)}
                            className={`field-input !py-1.5 text-xs ${
                              missingRequired ? '!border-amber-500/60' : ''
                            }`}
                          >
                            <option value="">— Skip —</option>
                            {activeSheet.headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>

                  {!showAdvancedMapping && (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Auto-mapped extra fields:{' '}
                      {secondaryFields
                        .filter((f) => Boolean(mapping[f.key]))
                        .map((f) => `${f.label} (${mapping[f.key]})`)
                        .join(', ') || 'none'}
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={deduplicate}
                      onChange={(e) => setDeduplicate(e.target.checked)}
                      className="rounded border-[var(--border-strong)] accent-[#8BF000]"
                    />
                    Automatically skip duplicate phone numbers in this sheet
                  </label>
                </div>
              )}

              {/* Stats & Warnings */}
              {mappedResult && (
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold border ${
                      mappedResult.contacts.length > 0
                        ? 'bg-[#8BF000]/10 border-[#8BF000]/35 text-[#8BF000]'
                        : 'bg-rose-500/10 border-rose-500/35 text-rose-400'
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    {mappedResult.contacts.length} ready to load
                  </span>
                  {mappedResult.skippedNoPhone > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 bg-amber-500/10 border border-amber-500/35 text-amber-400">
                      <AlertTriangle size={13} />
                      {mappedResult.skippedNoPhone} skipped (no phone)
                    </span>
                  )}
                  {mappedResult.duplicatesSkipped > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      {mappedResult.duplicatesSkipped} duplicate{mappedResult.duplicatesSkipped === 1 ? '' : 's'} removed
                    </span>
                  )}
                  {mappedResult.truncated > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 bg-amber-500/10 border border-amber-500/35 text-amber-400">
                      <AlertTriangle size={13} />
                      Capped at {MAX_IMPORT_ROWS} rows ({mappedResult.truncated} extra omitted)
                    </span>
                  )}
                </div>
              )}

              {/* Preview Table */}
              {mappedResult && mappedResult.contacts.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                  <div className="px-4 py-2 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                    Preview (first {Math.min(6, mappedResult.contacts.length)} of {mappedResult.contacts.length} contacts)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                          <th className="py-2 px-3">Name</th>
                          <th className="py-2 px-3">Phone</th>
                          <th className="py-2 px-3">Address</th>
                          <th className="py-2 px-3">Email</th>
                          <th className="py-2 px-3">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {mappedResult.contacts.slice(0, 6).map((c, idx) => (
                          <tr key={`${c.phone}-${idx}`}>
                            <td className="py-2 px-3 font-medium text-[var(--text-primary)] whitespace-nowrap">
                              {c.name}
                            </td>
                            <td className="py-2 px-3 font-mono text-[var(--text-primary)] whitespace-nowrap">
                              {c.phone}
                            </td>
                            <td className="py-2 px-3 text-[var(--text-secondary)] max-w-[200px] truncate">
                              {c.address || '—'}
                            </td>
                            <td className="py-2 px-3 text-[var(--text-secondary)] max-w-[160px] truncate">
                              {c.email || '—'}
                            </td>
                            <td className="py-2 px-3 text-[var(--text-secondary)] max-w-[180px] truncate">
                              {c.notes || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur">
          <button type="button" onClick={onClose} className="btn-secondary text-xs">
            Cancel
          </button>
          {parsed && mappedResult && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={submitting || mappedResult.contacts.length === 0}
                onClick={() => void handleSubmit(false)}
                className="btn-secondary text-xs"
              >
                {submitting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ListPlus size={14} />
                )}
                {mode === 'create' ? 'Create Calling List' : 'Add to Calling List'}
              </button>
              <button
                type="button"
                disabled={submitting || mappedResult.contacts.length === 0}
                onClick={() => void handleSubmit(true)}
                className="btn-primary text-xs"
              >
                {submitting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <PhoneCall size={14} />
                )}
                {mode === 'create' ? 'Create & Load Dialer' : 'Add & Load Dialer'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
