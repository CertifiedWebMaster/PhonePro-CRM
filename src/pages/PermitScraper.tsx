import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  RefreshCw,
  Download,
  MapPin,
  UserPlus,
  Database,
  Search,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Clock,
  Building2,
  Phone,
  DollarSign,
  FileSpreadsheet,
  Trash2,
  Power,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { auth } from '../lib/firebase';
import {
  createLead,
  deleteScrapedPermit,
  fetchSavedScrapedPermits,
  saveScrapedPermitsBatch,
} from '../lib/db';
import {
  loadStoredImportedPermits,
  saveStoredImportedPermits,
  type BuildZoomPermit,
} from '../lib/buildzoomPermits';
import { PageHeader } from '../components/PageHeader';
import {
  fmtCurrency,
  fmtDate,
  fmtShortDate,
  type ScrapedCountyId,
  type ScrapedPermitRecord,
} from '../types';

interface ScraperCountyResult {
  countyId: ScrapedCountyId;
  countyName: string;
  fetchedCount: number;
  inWindowCount: number;
  error?: string;
}

interface ScraperRunRecord {
  id: string;
  trigger: 'scheduled_midnight' | 'manual' | 'startup';
  startedAt: string;
  completedAt: string;
  lookbackDays: number;
  cutoffDate: string;
  totalUniquePermits: number;
  newPermitsAdded: number;
  countyResults: ScraperCountyResult[];
}

interface ScraperConfig {
  autoRunEnabled: boolean;
  lookbackDays: number;
  counties: ScrapedCountyId[];
  timezone: 'America/New_York';
  scheduleLabel: string;
}

interface ScraperStatus {
  config: ScraperConfig;
  isRunning: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastRun: ScraperRunRecord | null;
  cachedPermitCount: number;
  recentRuns: ScraperRunRecord[];
  sources: Array<{
    id: ScrapedCountyId;
    name: string;
    portalUrl: string;
    coverage: string;
  }>;
}

interface LivePermit extends ScrapedPermitRecord {
  daysAgo?: number;
}

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  return `"${s.replace(/"/g, '""')}"`;
}

function formatTriggerLabel(trigger: ScraperRunRecord['trigger']): string {
  if (trigger === 'scheduled_midnight') return 'Midnight ET Auto-Run';
  if (trigger === 'startup') return 'Startup Warm-Up';
  return 'Manual Scrape';
}

function formatNextRunCountdown(iso: string | null): string {
  if (!iso) return 'Schedule paused';
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return '12:00 AM ET';
  const diffMs = target - Date.now();
  if (diffMs <= 0) return 'Running soon';
  const hrs = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return `${hrs}h ${mins}m (12:00 AM ET)`;
}

function computeClientDaysAgo(dateYmd: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd);
  if (!m) return 0;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.max(0, Math.round((todayUtc - dUtc) / (1000 * 60 * 60 * 24)));
}

const COUNTY_SHORT_LABEL: Record<ScrapedCountyId, string> = {
  'miami-dade': 'Miami-Dade',
  orlando: 'Orange / Orlando',
  volusia: 'Volusia',
  seminole: 'Seminole',
};

const COUNTY_SOURCES: Array<{
  id: ScrapedCountyId;
  label: string;
  url: string;
  extraLabel?: string;
  extraUrl?: string;
}> = [
  {
    id: 'miami-dade',
    label: 'Miami-Dade County (ArcGIS)',
    url: 'https://gis-mdc.opendata.arcgis.com/',
  },
  {
    id: 'orlando',
    label: 'Orange County / Orlando (Socrata)',
    url: 'https://data.cityoforlando.net/',
    extraLabel: 'OC Fast Track',
    extraUrl: 'https://fasttrack.ocfl.net/OnlineServices/',
  },
  {
    id: 'volusia',
    label: 'Volusia County (AMANDA ArcGIS)',
    url: 'https://connectlivepermits.org/',
  },
  {
    id: 'seminole',
    label: 'Seminole County (Inspections ArcGIS)',
    url: 'https://aca-prod.accela.com/SEMINOLECO/Cap/CapHome.aspx?module=Building',
  },
];

export function PermitScraper() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'live' | 'archive'>('live');
  const [status, setStatus] = useState<ScraperStatus | null>(null);
  const [livePermits, setLivePermits] = useState<LivePermit[]>([]);
  const [archivePermits, setArchivePermits] = useState<ScrapedPermitRecord[]>([]);
  const [cutoffDate, setCutoffDate] = useState('');
  const [lookbackDays, setLookbackDays] = useState<number>(7);
  const [countyFilter, setCountyFilter] = useState<'all' | ScrapedCountyId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCounties, setSelectedCounties] = useState<ScrapedCountyId[]>([
    'miami-dade',
    'orlando',
    'volusia',
    'seminole',
  ]);

  const [loadingLive, setLoadingLive] = useState(true);
  const [loadingArchive, setLoadingArchive] = useState(false);
  const [runningScrape, setRunningScrape] = useState(false);
  const [syncingArchive, setSyncingArchive] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [busyPermitId, setBusyPermitId] = useState<string | null>(null);
  const [convertedIds, setConvertedIds] = useState<Set<string>>(() => new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authFetch = useCallback(async (url: string, init?: RequestInit) => {
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in to access county permit records.');
    const token = await user.getIdToken();
    const res = await fetch(url, {
      ...init,
      headers: {
        ...(init?.headers || {}),
        Authorization: `Bearer ${token}`,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }, []);

  const loadLiveData = useCallback(
    async (daysToFetch: number) => {
      setLoadingLive(true);
      setErrorMsg(null);
      try {
        const [statusRes, recentRes] = await Promise.all([
          authFetch('/api/permits/scraper/status'),
          authFetch(`/api/permits/scraper/recent?days=${daysToFetch}`),
        ]);
        const s = statusRes as ScraperStatus;
        setStatus(s);
        setSelectedCounties(s.config.counties);
        const permits = Array.isArray(recentRes?.permits)
          ? (recentRes.permits as LivePermit[])
          : [];
        setLivePermits(permits);
        setCutoffDate(typeof recentRes?.cutoffDate === 'string' ? recentRes.cutoffDate : '');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load county permit scraper.';
        setErrorMsg(msg);
      } finally {
        setLoadingLive(false);
      }
    },
    [authFetch]
  );

  const loadArchiveData = useCallback(async () => {
    if (!profile) return;
    setLoadingArchive(true);
    try {
      const rows = await fetchSavedScrapedPermits(profile);
      setArchivePermits(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load saved permit archive.');
    } finally {
      setLoadingArchive(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadLiveData(lookbackDays);
  }, [loadLiveData, lookbackDays]);

  useEffect(() => {
    if (activeTab === 'archive') {
      void loadArchiveData();
    }
  }, [activeTab, loadArchiveData]);

  const handleRunScrape = async () => {
    if (selectedCounties.length === 0) {
      toast.error('Select at least one county source before running.');
      return;
    }
    setRunningScrape(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/permits/scraper/run', {
        method: 'POST',
        body: JSON.stringify({ lookbackDays, counties: selectedCounties }),
      });
      const run = res.run as ScraperRunRecord;
      if (res.status) setStatus(res.status as ScraperStatus);
      if (Array.isArray(res.permits)) setLivePermits(res.permits as LivePermit[]);
      if (typeof res.cutoffDate === 'string') setCutoffDate(res.cutoffDate);
      const errors = run.countyResults.filter((r) => r.error);
      if (errors.length > 0) {
        toast.warning(
          `Found ${run.totalUniquePermits} permits (${errors.length} county feed had an issue).`
        );
      } else {
        toast.success(
          `Scraped ${run.totalUniquePermits} recent re-roof permits (${run.newPermitsAdded} new).`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Scrape failed.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setRunningScrape(false);
    }
  };

  const handleToggleAutoRun = async () => {
    if (!status) return;
    setSavingConfig(true);
    try {
      const nextEnabled = !status.config.autoRunEnabled;
      const res = await authFetch('/api/permits/scraper/config', {
        method: 'POST',
        body: JSON.stringify({
          autoRunEnabled: nextEnabled,
          lookbackDays,
          counties: selectedCounties,
        }),
      });
      setStatus(res.status as ScraperStatus);
      toast.success(
        nextEnabled
          ? 'Nightly 12:00 AM ET automatic scraper enabled.'
          : 'Nightly automatic scraper paused.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update schedule.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleCounty = async (countyId: ScrapedCountyId) => {
    const exists = selectedCounties.includes(countyId);
    const next = exists
      ? selectedCounties.filter((c) => c !== countyId)
      : [...selectedCounties, countyId];
    if (next.length === 0) {
      toast.error('At least one county source must stay enabled.');
      return;
    }
    setSelectedCounties(next);
    try {
      const res = await authFetch('/api/permits/scraper/config', {
        method: 'POST',
        body: JSON.stringify({ counties: next, lookbackDays }),
      });
      setStatus(res.status as ScraperStatus);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update county list.');
    }
  };

  const sourceList = activeTab === 'live' ? livePermits : archivePermits;

  const filteredPermits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceList.filter((p) => {
      if (countyFilter !== 'all' && p.countyId !== countyFilter) return false;
      if (!q) return true;
      return (
        p.permitNumber.toLowerCase().includes(q) ||
        p.propertyAddress.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.contractorName.toLowerCase().includes(q) ||
        p.contractorLicense.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
      );
    });
  }, [sourceList, countyFilter, searchQuery]);

  const kpis = useMemo(() => {
    const miamiCount = filteredPermits.filter((p) => p.countyId === 'miami-dade').length;
    const orlandoCount = filteredPermits.filter((p) => p.countyId === 'orlando').length;
    const volusiaCount = filteredPermits.filter((p) => p.countyId === 'volusia').length;
    const seminoleCount = filteredPermits.filter((p) => p.countyId === 'seminole').length;
    const totalValue = filteredPermits.reduce((sum, p) => sum + (p.estimatedValue || 0), 0);
    return {
      total: filteredPermits.length,
      miamiCount,
      orlandoCount,
      volusiaCount,
      seminoleCount,
      totalValue,
    };
  }, [filteredPermits]);

  const handleExportCsv = () => {
    if (filteredPermits.length === 0) {
      toast.error('No permits available to export.');
      return;
    }
    const headers = [
      'Permit Number',
      'County',
      'Issued Date',
      'Property Address',
      'City',
      'Owner Name',
      'Estimated Value',
      'Description',
      'Permit Type',
      'Contractor Name',
      'Contractor License',
      'Contractor Phone',
      'Parcel / Folio',
      'Property Class',
      'Status',
      'Latitude',
      'Longitude',
      'Source URL',
    ];
    const lines = [
      headers.map(csvCell).join(','),
      ...filteredPermits.map((p) =>
        [
          p.permitNumber,
          p.countyName,
          p.issuedDate,
          p.propertyAddress,
          p.city,
          p.ownerName,
          p.estimatedValue,
          p.description,
          p.permitType,
          p.contractorName,
          p.contractorLicense,
          p.contractorPhone,
          p.parcelOrFolio,
          p.propertyClass,
          p.status,
          p.lat ?? '',
          p.lng ?? '',
          p.sourceUrl,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `renova-reroof-permits-${lookbackDays}d-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredPermits.length} re-roof permits to CSV.`);
  };

  const handleSyncToFirestore = async () => {
    if (!profile) return;
    if (filteredPermits.length === 0) {
      toast.error('No permits to archive.');
      return;
    }
    setSyncingArchive(true);
    try {
      const res = await saveScrapedPermitsBatch(profile, filteredPermits);
      toast.success(
        `Archived ${res.saved} new permit${res.saved === 1 ? '' : 's'} to Firestore (${res.skipped} already saved or capped).`
      );
      if (activeTab === 'archive') {
        await loadArchiveData();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to sync permits to Firestore.');
    } finally {
      setSyncingArchive(false);
    }
  };

  const handleSendToMap = () => {
    if (filteredPermits.length === 0) {
      toast.error('No permits to send to Live Map.');
      return;
    }
    const existing = loadStoredImportedPermits();
    const existingNums = new Set(existing.map((e) => e.permitNumber.toUpperCase()));
    const mapped: BuildZoomPermit[] = [];

    for (const p of filteredPermits) {
      if (existingNums.has(p.permitNumber.toUpperCase())) continue;
      mapped.push({
        id: `bz_csv_scraper_${p.id}`,
        permitNumber: p.permitNumber,
        address: p.propertyAddress,
        city: p.city || 'Florida',
        county: p.countyName,
        zip: (p.propertyAddress.match(/\b(\d{5})\b/) || ['', ''])[1],
        lat: p.lat,
        lng: p.lng,
        permitType: p.permitType || 'Re-Roof',
        trade: 'Roofing',
        status: 'issued',
        issueDate: p.issuedDate,
        jobValue: p.estimatedValue,
        description: p.description,
        contractorName: p.contractorName || 'County Record',
        contractorLicense: p.contractorLicense || undefined,
        ownerHint: p.ownerName || undefined,
        source: 'buildzoom_csv',
      });
    }

    if (mapped.length === 0) {
      toast.info('All filtered permits are already in your Live Map layer.');
      navigate('/map');
      return;
    }

    saveStoredImportedPermits([...mapped, ...existing]);
    toast.success(`Added ${mapped.length} county re-roof permits to Live Map.`);
    navigate('/map');
  };

  const handleConvertToLead = async (permit: LivePermit) => {
    if (!profile) return;
    setBusyPermitId(permit.id);
    try {
      const contractorDetail = [
        permit.contractorName ? `Contractor: ${permit.contractorName}` : '',
        permit.contractorLicense ? `License: ${permit.contractorLicense}` : '',
        permit.contractorPhone ? `Contractor Phone (NOT homeowner): ${permit.contractorPhone}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      await createLead(profile, {
        name:
          permit.ownerName && permit.ownerName !== 'Owner on County Record'
            ? permit.ownerName
            : `Property Owner (${permit.permitNumber})`,
        phone: 'Pending lookup',
        address: permit.propertyAddress,
        lat: permit.lat,
        lng: permit.lng,
        status: 'new',
        outcome: 'interested',
        listName: `County Permit Scraper (${permit.countyName})`,
        notes: [
          `County Re-Roof Permit #${permit.permitNumber} (${permit.countyName})`,
          `Issued: ${fmtShortDate(permit.issuedDate)} | Est. Value: ${fmtCurrency(permit.estimatedValue)}`,
          `Scope: ${permit.description}`,
          permit.parcelOrFolio ? `Parcel/Folio: ${permit.parcelOrFolio}` : '',
          contractorDetail,
          'Note: Homeowner phone requires skip-tracing lookup.',
        ]
          .filter(Boolean)
          .join('\n'),
        property: {
          county: permit.countyName,
          parcelId: permit.parcelOrFolio || undefined,
          lastReroofDate: permit.issuedDate,
          lastReroofPermit: permit.permitNumber,
          estimatedReroofCost: permit.estimatedValue > 0 ? permit.estimatedValue : undefined,
        },
      });
      setConvertedIds((prev) => new Set(prev).add(permit.id));
      toast.success(`Lead created for ${permit.propertyAddress}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create lead.');
    } finally {
      setBusyPermitId(null);
    }
  };

  const handleDeleteArchivePermit = async (permitId: string) => {
    try {
      await deleteScrapedPermit(permitId);
      setArchivePermits((prev) => prev.filter((p) => p.id !== permitId));
      toast.success('Removed permit from Firestore archive.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete permit.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="County Re-Roof Permit Scraper"
        subtitle="Automatically checks live Florida county open-data records every night at 12:00 AM ET and compiles newly added re-roof permits going back 7 days."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-secondary text-xs"
            >
              <Download size={14} />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void handleSyncToFirestore()}
              disabled={syncingArchive || filteredPermits.length === 0}
              className="btn-secondary text-xs"
            >
              {syncingArchive ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />}
              Save to Archive
            </button>
            <button
              type="button"
              onClick={handleSendToMap}
              className="btn-secondary text-xs"
            >
              <MapPin size={14} />
              Send to Live Map
            </button>
            <button
              type="button"
              onClick={() => void handleRunScrape()}
              disabled={runningScrape}
              className="btn-primary text-xs"
            >
              <RefreshCw size={14} className={runningScrape ? 'animate-spin' : ''} />
              {runningScrape ? 'Checking Counties…' : 'Run Live Scrape Now'}
            </button>
          </div>
        }
      />

      {/* Nightly Midnight Schedule Control Card */}
      <section className="surface-panel p-5 space-y-4 border-[#8BF000]/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#8BF000]/15 border border-[#8BF000]/40 text-[#8BF000] flex items-center justify-center shrink-0">
              <CalendarClock size={20} />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Nightly Midnight ET Schedule
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                    status?.config.autoRunEnabled
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                  }`}
                >
                  {status?.config.autoRunEnabled ? 'Armed (12:00 AM ET)' : 'Paused'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Next run: <span className="font-semibold text-[var(--text-primary)]">{formatNextRunCountdown(status?.nextRunAt || null)}</span>
                {' · '}
                Last run: <span className="font-semibold text-[var(--text-primary)]">{status?.lastRunAt ? fmtDate(status.lastRunAt) : 'Pending initial warm-up'}</span>
                {cutoffDate ? ` · Showing permits since ${fmtShortDate(cutoffDate)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Lookback</span>
              <select
                value={lookbackDays}
                onChange={(e) => setLookbackDays(Number(e.target.value))}
                className="field-input !w-auto !py-1.5 text-xs font-semibold"
                aria-label="Permit lookback days"
              >
                <option value={7}>Last 7 days</option>
                <option value={14}>Last 14 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => void handleToggleAutoRun()}
              disabled={savingConfig || !status}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[#8BF000] transition-colors"
            >
              <Power size={13} className={status?.config.autoRunEnabled ? 'text-[#8BF000]' : 'text-[var(--text-muted)]'} />
              {status?.config.autoRunEnabled ? 'Pause Auto-Run' : 'Enable Auto-Run'}
            </button>
          </div>
        </div>

        {/* County Source Toggles */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mr-1">
            Live County Sources:
          </span>
          {COUNTY_SOURCES.map((src) => {
            const enabled = selectedCounties.includes(src.id);
            return (
              <div key={src.id} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleToggleCounty(src.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    enabled
                      ? 'bg-[#8BF000]/15 text-[#8BF000] border-[#8BF000]/40'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <CheckCircle2 size={12} className={enabled ? 'opacity-100' : 'opacity-30'} />
                  {src.label}
                </button>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${src.label} portal`}
                  className="p-1 text-[var(--text-muted)] hover:text-[#8BF000]"
                >
                  <ExternalLink size={12} />
                </a>
                {src.extraUrl && src.extraLabel && (
                  <a
                    href={src.extraUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open ${src.extraLabel}`}
                    className="text-[10px] font-semibold text-sky-400 hover:underline mr-1"
                  >
                    {src.extraLabel}
                  </a>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          Seminole County publishes active daily roofing inspections via ArcGIS (weekdays); check the Accela OneStop link above for full permit history.
        </p>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="surface-panel p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <FileSpreadsheet size={14} className="text-[#8BF000]" />
            <span>{lookbackDays}-Day Total</span>
          </div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-[var(--text-primary)] mt-1.5">
            {kpis.total}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Building2 size={14} className="text-sky-400" />
            <span>Miami-Dade</span>
          </div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-sky-400 mt-1.5">
            {kpis.miamiCount}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Building2 size={14} className="text-amber-400" />
            <span>Orange / Orlando</span>
          </div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-amber-400 mt-1.5">
            {kpis.orlandoCount}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Building2 size={14} className="text-violet-400" />
            <span>Volusia County</span>
          </div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-violet-400 mt-1.5">
            {kpis.volusiaCount}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Building2 size={14} className="text-cyan-400" />
            <span>Seminole County</span>
          </div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-cyan-400 mt-1.5">
            {kpis.seminoleCount}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <DollarSign size={14} className="text-emerald-400" />
            <span>Est. Project Vol.</span>
          </div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-[#8BF000] mt-1.5">
            {fmtCurrency(kpis.totalValue)}
          </div>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'live'
                ? 'bg-[#8BF000] text-[#070A05]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Live {lookbackDays}-Day Feed ({livePermits.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'archive'
                ? 'bg-[#8BF000] text-[#070A05]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Saved Firestore Archive ({archivePermits.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={countyFilter}
            onChange={(e) => setCountyFilter(e.target.value as 'all' | ScrapedCountyId)}
            className="field-input !w-auto !py-2 text-xs font-semibold"
            aria-label="Filter by county"
          >
            <option value="all">All Counties</option>
            <option value="miami-dade">Miami-Dade County</option>
            <option value="orlando">Orange County / Orlando</option>
            <option value="volusia">Volusia County</option>
            <option value="seminole">Seminole County</option>
          </select>
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search address, permit #, contractor…"
              className="field-input !pl-9 !py-2 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Permits Table / Cards */}
      <section className="surface-panel overflow-hidden">
        {(activeTab === 'live' && loadingLive) || (activeTab === 'archive' && loadingArchive) ? (
          <div className="p-10 text-center text-xs text-[var(--text-secondary)] flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin text-[#8BF000]" />
            Loading county re-roof permit records…
          </div>
        ) : filteredPermits.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              No re-roof permits matched your current filter.
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeTab === 'live'
                ? 'Click "Run Live Scrape Now" to pull the latest Florida county filings.'
                : 'Click "Save to Archive" from the Live tab to persist permits to Firestore.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-bold">Permit / Issued</th>
                  <th className="py-3 px-4 font-bold">Property &amp; Owner</th>
                  <th className="py-3 px-4 font-bold">Scope / Value</th>
                  <th className="py-3 px-4 font-bold">Contractor (On Filing)</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredPermits.map((p) => {
                  const daysAgo =
                    typeof (p as LivePermit).daysAgo === 'number'
                      ? (p as LivePermit).daysAgo!
                      : computeClientDaysAgo(p.issuedDate);
                  const converted = convertedIds.has(p.id);
                  return (
                    <tr key={p.id} className="hover:bg-white/[0.02] transition-colors align-top">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-[var(--text-primary)]">
                          {p.permitNumber}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {fmtShortDate(p.issuedDate)}
                        </div>
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#8BF000]">
                          <Clock size={10} />
                          {daysAgo === 0 ? 'Today' : `${daysAgo}d ago`}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                          {COUNTY_SHORT_LABEL[p.countyId] || p.countyName}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-[280px]">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {p.propertyAddress}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          Owner: {p.ownerName || 'On county record'}
                        </div>
                        {p.parcelOrFolio && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                            Folio/Parcel: {p.parcelOrFolio}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 max-w-[260px]">
                        <div className="font-semibold text-[var(--text-primary)] line-clamp-2">
                          {p.description}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="font-mono font-bold text-emerald-400">
                            {p.estimatedValue > 0 ? fmtCurrency(p.estimatedValue) : 'Value pending'}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {p.permitType} · {p.propertyClass}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-[240px]">
                        <div className="font-medium text-[var(--text-primary)]">
                          {p.contractorName || 'Unlisted'}
                        </div>
                        {p.contractorLicense && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                            Lic: {p.contractorLicense}
                          </div>
                        )}
                        {p.contractorPhone && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-sky-400 mt-0.5">
                            <Phone size={10} />
                            <span>Contractor: {p.contractorPhone}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyPermitId === p.id || converted}
                            onClick={() => void handleConvertToLead(p)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                              converted
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-[#8BF000] text-[#070A05] hover:bg-[#9DFF14]'
                            }`}
                          >
                            {busyPermitId === p.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <UserPlus size={12} />
                            )}
                            {converted ? 'Lead Added' : 'Create Lead'}
                          </button>
                          {activeTab === 'archive' && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteArchivePermit(p.id)}
                              title="Remove from archive"
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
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

      {/* Recent Scrape Run History */}
      {status && status.recentRuns.length > 0 && (
        <section className="surface-panel p-5 space-y-3">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
            Recent Scrape Runs
          </h3>
          <div className="space-y-2">
            {status.recentRuns.slice(0, 6).map((run) => (
              <div
                key={run.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[var(--text-primary)]">
                    {formatTriggerLabel(run.trigger)}
                  </span>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span className="text-[var(--text-secondary)]">{fmtDate(run.completedAt)}</span>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span className="text-[#8BF000] font-semibold">
                    {run.totalUniquePermits} permits ({run.newPermitsAdded} new)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                  {run.countyResults.map((cr) => (
                    <span key={cr.countyId} className={cr.error ? 'text-rose-400' : ''}>
                      {COUNTY_SHORT_LABEL[cr.countyId] || cr.countyName}:{' '}
                      {cr.error ? 'Error' : cr.inWindowCount}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
