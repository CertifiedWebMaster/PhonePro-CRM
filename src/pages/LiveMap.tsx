import { useEffect, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import {
  Search,
  Plus,
  MapPin,
  Sparkles,
  Loader2,
  Home,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  X,
  SlidersHorizontal,
  ShieldAlert,
  List,
  Map as MapIcon,
  FileCheck2,
  Upload,
  ExternalLink,
  UserPlus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import {
  createLead,
  fetchTeamUsers,
  loadSampleTerritoryLeads,
  subscribeLeads,
} from '../lib/db';
import { geocodeAddress } from '../lib/ai';
import {
  buildBuildZoomLookupUrl,
  clearStoredImportedPermits,
  formatCompactCurrency,
  loadStoredImportedPermits,
  parseBuildZoomCsv,
  PERMIT_STATUS_META,
  SAMPLE_BUILDZOOM_PERMITS,
  saveStoredImportedPermits,
  type BuildZoomPermit,
} from '../lib/buildzoomPermits';
import {
  fmtCurrency,
  fmtShortDate,
  LEAD_STATUS_META,
  ROOF_CONDITION_META,
  type Lead,
  type LeadStatus,
  type RoofCondition,
  type UserProfile,
} from '../types';
import {
  GoogleLeadsMap,
  STAGE_PIN_COLOR,
  type MapBoundsLiteral,
  type MapColorMode,
} from '../components/GoogleLeadsMap';
import { LeadDrawer } from '../components/LeadDrawer';

const STAGE_FILTERS: Array<{ key: LeadStatus | ''; label: string }> = [
  { key: '', label: 'All' },
  { key: 'appointment', label: 'Appt' },
  { key: 'new', label: 'New' },
  { key: 'callback', label: 'Callback' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'won', label: 'Won' },
];

type RoofFilter = 'all' | 'urgent' | 'aging_plus';
type PermitFilter = 'all' | 'aging_12' | 'finaled' | 'issued' | 'open' | 'expired';

function parseOptNum(raw: string): number | undefined {
  const cleaned = raw.replace(/[$,\s]/g, '').trim();
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export function LiveMap() {
  const { profile } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // BuildZoom Permit Layer state
  const [permits, setPermits] = useState<BuildZoomPermit[]>(() => [
    ...loadStoredImportedPermits(),
    ...SAMPLE_BUILDZOOM_PERMITS,
  ]);
  const [showPermits, setShowPermits] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'leads' | 'permits'>('permits');
  const [permitFilter, setPermitFilter] = useState<PermitFilter>('all');
  const [selectedPermit, setSelectedPermit] = useState<BuildZoomPermit | null>(null);
  const [importingPermits, setImportingPermits] = useState(false);
  const [promotingPermitId, setPromotingPermitId] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Filters & search
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStatus | ''>('');
  const [roofFilter, setRoofFilter] = useState<RoofFilter>('all');
  const [filterByViewport, setFilterByViewport] = useState(false);
  const [viewportBounds, setViewportBounds] = useState<MapBoundsLiteral | null>(null);
  const [colorMode, setColorMode] = useState<MapColorMode>('stage');

  // Map & drawer interaction state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobilePane, setMobilePane] = useState<'map' | 'list'>('map');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [hoveredLeadId, setHoveredLeadId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);

  // Add New Property Lead Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPropName, setNewPropName] = useState('');
  const [newMarketVal, setNewMarketVal] = useState('');
  const [newAssessedVal, setNewAssessedVal] = useState('');
  const [newPurchaseDate, setNewPurchaseDate] = useState('');
  const [newPurchasedFrom, setNewPurchasedFrom] = useState('');
  const [newPurchasePrice, setNewPurchasePrice] = useState('');
  const [newRoofCond, setNewRoofCond] = useState<RoofCondition>('aging');
  const [newRoofMat, setNewRoofMat] = useState('Architectural Asphalt Shingle');
  const [newRoofAge, setNewRoofAge] = useState('');
  const [newInsurance, setNewInsurance] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const isAdmin = profile?.role === 'admin';

  // Live Firestore subscription for leads
  useEffect(() => {
    if (!profile) return;
    setLoading(true);
    const unsub = subscribeLeads(
      profile,
      (rows) => {
        setLeads(rows);
        setLoading(false);
        setSelectedLead((prev) =>
          prev ? rows.find((r) => r.id === prev.id) || null : null
        );
      },
      (err) => {
        setLoading(false);
        toast.error(err.message || 'Unable to stream live leads.');
      }
    );

    if (isAdmin) {
      fetchTeamUsers()
        .then(setTeamUsers)
        .catch(() => {});
    }

    return () => unsub();
  }, [profile, isAdmin]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter && l.status !== stageFilter) return false;
      if (roofFilter === 'urgent') {
        const c = l.property?.roofCondition;
        if (c !== 'needs_replacement' && c !== 'storm_damage' && c !== 'worn') return false;
      } else if (roofFilter === 'aging_plus') {
        if ((l.property?.roofAgeYears || 0) < 12) return false;
      }

      if (q) {
        const p = l.property || {};
        const haystack = [
          l.name,
          l.phone,
          l.address,
          l.notes,
          p.propertyName,
          p.subdivision,
          p.county,
          p.parcelId,
          p.purchasedFrom,
          p.roofMaterial,
          p.insuranceCarrier,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (
        filterByViewport &&
        viewportBounds &&
        typeof l.lat === 'number' &&
        typeof l.lng === 'number'
      ) {
        if (
          l.lat > viewportBounds.north ||
          l.lat < viewportBounds.south ||
          l.lng > viewportBounds.east ||
          l.lng < viewportBounds.west
        ) {
          return false;
        }
      }
      return true;
    });
  }, [leads, search, stageFilter, roofFilter, filterByViewport, viewportBounds]);

  // Leads shown as pins on Google Maps (don't hide pins when viewport-filtering the list!)
  const mapPins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter && l.status !== stageFilter) return false;
      if (roofFilter === 'urgent') {
        const c = l.property?.roofCondition;
        if (c !== 'needs_replacement' && c !== 'storm_damage' && c !== 'worn') return false;
      } else if (roofFilter === 'aging_plus') {
        if ((l.property?.roofAgeYears || 0) < 12) return false;
      }
      if (!q) return true;
      const p = l.property || {};
      const haystack = [
        l.name,
        l.phone,
        l.address,
        l.notes,
        p.propertyName,
        p.subdivision,
        p.county,
        p.parcelId,
        p.purchasedFrom,
        p.roofMaterial,
        p.insuranceCarrier,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [leads, search, stageFilter, roofFilter]);

  const importedPermitCount = useMemo(
    () => permits.filter((p) => p.source === 'buildzoom_csv').length,
    [permits]
  );

  const mapPermits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return permits.filter((p) => {
      if (permitFilter === 'aging_12') {
        if ((p.roofAgeEstimate ?? 0) < 12) return false;
      } else if (permitFilter !== 'all' && p.status !== permitFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        p.permitNumber,
        p.address,
        p.city,
        p.county,
        p.zip,
        p.permitType,
        p.trade,
        p.description,
        p.contractorName,
        p.contractorLicense,
        p.ownerHint,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [permits, search, permitFilter]);

  const filteredPermits = useMemo(() => {
    if (!filterByViewport || !viewportBounds) return mapPermits;
    return mapPermits.filter((p) => {
      if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return false;
      return (
        p.lat <= viewportBounds.north &&
        p.lat >= viewportBounds.south &&
        p.lng <= viewportBounds.east &&
        p.lng >= viewportBounds.west
      );
    });
  }, [mapPermits, filterByViewport, viewportBounds]);

  const handleSelectPermit = (permit: BuildZoomPermit) => {
    setSelectedLead(null);
    setSelectedPermit(permit);
    setMobilePane('map');
    if (typeof permit.lat === 'number' && typeof permit.lng === 'number') {
      setFocusRequest({
        lat: permit.lat,
        lng: permit.lng,
        zoom: 16,
        seq: Date.now(),
      });
    }
  };

  const handleImportBuildZoomCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingPermits(true);
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const parsed = parseBuildZoomCsv(results.data || []);
          if (parsed.length === 0) {
            toast.error('No valid permit rows with addresses found in CSV.');
            return;
          }
          // Geocode up to first 10 rows that do not include coordinates
          let geocoded = 0;
          const nextRows = [...parsed];
          for (let i = 0; i < nextRows.length && geocoded < 10; i++) {
            const row = nextRows[i];
            if (typeof row.lat !== 'number' || typeof row.lng !== 'number') {
              try {
                const coords = await geocodeAddress(row.address);
                if (coords) {
                  nextRows[i] = { ...row, lat: coords.lat, lng: coords.lng };
                  geocoded++;
                }
              } catch {
                // Keep row unmapped if geocoder fails
              }
            }
          }
          const combined = [...nextRows, ...permits];
          setPermits(combined);
          saveStoredImportedPermits(combined);
          setShowPermits(true);
          setSidebarTab('permits');
          const firstMapped = nextRows.find(
            (r) => typeof r.lat === 'number' && typeof r.lng === 'number'
          );
          if (firstMapped && typeof firstMapped.lat === 'number' && typeof firstMapped.lng === 'number') {
            setSelectedPermit(firstMapped);
            setFocusRequest({
              lat: firstMapped.lat,
              lng: firstMapped.lng,
              zoom: 14,
              seq: Date.now(),
            });
          }
          toast.success(
            `Imported ${nextRows.length} permit records${geocoded > 0 ? ` (${geocoded} auto-geocoded)` : ''}.`
          );
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Unable to parse permit CSV.');
        } finally {
          setImportingPermits(false);
        }
      },
      error: () => {
        setImportingPermits(false);
        toast.error('Failed to read CSV file.');
      },
    });
  };

  const handleClearImportedPermits = () => {
    clearStoredImportedPermits();
    setPermits(SAMPLE_BUILDZOOM_PERMITS);
    setSelectedPermit(null);
    toast.success('Cleared imported CSV permits; showing Florida reference set.');
  };

  const handlePromotePermit = async (permit: BuildZoomPermit) => {
    if (!profile) return;
    setPromotingPermitId(permit.id);
    try {
      const estAge = permit.roofAgeEstimate;
      const created = await createLead(profile, {
        name: permit.ownerHint || `Property Owner (${permit.address.split(',')[0]})`,
        phone: 'Pending lookup',
        email: '',
        address: permit.address,
        lat: permit.lat,
        lng: permit.lng,
        status: 'new',
        outcome: 'interested',
        listName: 'BuildZoom Permits',
        notes: [
          `BuildZoom permit #${permit.permitNumber} (${permit.trade} · ${PERMIT_STATUS_META[permit.status].label})`,
          `Issued: ${permit.issueDate}${permit.jobValue > 0 ? ` · Value: ${fmtCurrency(permit.jobValue)}` : ''}`,
          `Contractor: ${permit.contractorName}${permit.contractorLicense ? ` (${permit.contractorLicense})` : ''}`,
          permit.description,
        ].join('\n'),
        property: {
          county: permit.county || undefined,
          roofMaterial: permit.roofMaterial || undefined,
          roofAgeYears: typeof estAge === 'number' ? estAge : undefined,
          lastReroofDate: permit.issueDate,
          lastReroofPermit: permit.permitNumber,
          roofCondition:
            typeof estAge === 'number' && estAge >= 12 ? 'aging' : 'good',
        },
      });
      toast.success('Permit converted to CRM Lead and pinned on the live map.');
      setSelectedPermit(null);
      setSelectedLead(created);
      setSidebarTab('leads');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to convert permit to lead.');
    } finally {
      setPromotingPermitId(null);
    }
  };

  const handleSelectLeadFromList = (lead: Lead) => {
    setSelectedLead(lead);
    setMobilePane('map');
    if (typeof lead.lat === 'number' && typeof lead.lng === 'number') {
      setFocusRequest({
        lat: lead.lat,
        lng: lead.lng,
        zoom: 17,
        seq: Date.now(),
      });
    }
  };

  const handleSelectLeadFromMap = (lead: Lead) => {
    setSelectedLead(lead);
    if (typeof lead.lat === 'number' && typeof lead.lng === 'number') {
      setFocusRequest({
        lat: lead.lat,
        lng: lead.lng,
        zoom: 17,
        seq: Date.now(),
      });
    }
  };

  const handleLoadSamples = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const count = await loadSampleTerritoryLeads(profile);
      toast.success(`Pinned ${count} Florida properties with full roof & deed dossiers.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load sample properties.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreatePropertyLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!newName.trim() || !newPhone.trim() || !newAddress.trim()) {
      toast.error('Homeowner name, phone, and property address are required.');
      return;
    }
    setAdding(true);
    try {
      const coords = await geocodeAddress(newAddress.trim());
      const marketVal = parseOptNum(newMarketVal);
      const purchaseVal = parseOptNum(newPurchasePrice);
      const created = await createLead(profile, {
        name: newName.trim(),
        phone: newPhone.trim(),
        email: newEmail.trim(),
        address: newAddress.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        status: 'new',
        notes: newNotes.trim(),
        listName: 'Live Territory Map',
        property: {
          propertyName: newPropName.trim() || undefined,
          marketValueNow: marketVal,
          assessedValue: parseOptNum(newAssessedVal),
          purchaseDate: newPurchaseDate || undefined,
          purchasedFrom: newPurchasedFrom.trim() || undefined,
          purchasePrice: purchaseVal,
          estimatedEquity:
            marketVal && purchaseVal ? Math.max(0, marketVal - Math.round(purchaseVal * 0.65)) : undefined,
          roofCondition: newRoofCond,
          roofMaterial: newRoofMat.trim() || undefined,
          roofAgeYears: parseOptNum(newRoofAge),
          insuranceCarrier: newInsurance.trim() || undefined,
        },
      });
      toast.success(
        coords
          ? 'Home pinned on the live map.'
          : 'Lead saved (address coordinates could not be resolved automatically).'
      );
      setAddModalOpen(false);
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      setNewAddress('');
      setNewPropName('');
      setNewMarketVal('');
      setNewAssessedVal('');
      setNewPurchaseDate('');
      setNewPurchasedFrom('');
      setNewPurchasePrice('');
      setNewRoofAge('');
      setNewInsurance('');
      setNewNotes('');
      setSelectedLead(created);
      if (coords) {
        setFocusRequest({ lat: coords.lat, lng: coords.lng, zoom: 17, seq: Date.now() });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add property lead.');
    } finally {
      setAdding(false);
    }
  };

  const mappedTotal = leads.filter(
    (l) => typeof l.lat === 'number' && typeof l.lng === 'number'
  ).length;
  const mappedPermitTotal = permits.filter(
    (p) => typeof p.lat === 'number' && typeof p.lng === 'number'
  ).length;

  return (
    <div className="relative flex h-[calc(100vh-4rem)] lg:h-screen w-full overflow-hidden bg-[#0B0F17]">
      {/* Hidden BuildZoom CSV file input */}
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleImportBuildZoomCsv}
      />

      {/* Left Google Maps-Style Property & Permit Directory Panel */}
      <aside
        className={`${
          mobilePane === 'list' ? 'flex w-full' : 'hidden'
        } lg:flex flex-col bg-[#0D1320] border-r border-white/[0.08] transition-all duration-200 z-20 shrink-0 ${
          sidebarOpen ? 'lg:w-[395px]' : 'lg:w-0 lg:overflow-hidden lg:border-r-0'
        }`}
      >
        {/* Directory Header & Search */}
        <div className="p-4 border-b border-white/[0.08] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold text-white leading-none">
                  Live Territory Map
                </h1>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {mappedTotal + mappedPermitTotal} pins
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Renova Restoration &amp; Roofing CRM leads &amp; county permit layer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="btn-primary !px-2.5 !py-1.5 text-xs shrink-0"
            >
              <Plus size={14} />
              Pin Home
            </button>
          </div>

          {/* Directory Tabs: Homes vs BuildZoom Permits */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B0F17] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setSidebarTab('permits')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                sidebarTab === 'permits'
                  ? 'bg-[#8BF000] text-[#0B0F17]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <FileCheck2 size={13} />
              Permits ({filteredPermits.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('leads')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                sidebarTab === 'leads'
                  ? 'bg-indigo-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Home size={13} />
              CRM Homes ({filteredLeads.length})
            </button>
          </div>

          {/* Search box */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              className="field-input !pl-9 !py-2 text-xs"
              placeholder={
                sidebarTab === 'permits'
                  ? 'Search address, county, ZIP, permit #, contractor…'
                  : 'Search address, homeowner, seller, carrier, parcel…'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {sidebarTab === 'leads' ? (
            <>
              {/* Stage filter pills */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {STAGE_FILTERS.map((f) => (
                  <button
                    key={f.key || 'all'}
                    type="button"
                    onClick={() => setStageFilter(f.key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      stageFilter === f.key
                        ? 'bg-indigo-500/25 text-white border border-indigo-400/50'
                        : 'bg-[#0B0F17] text-slate-400 border border-white/[0.07] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Roof condition & viewport sync filters */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="inline-flex items-center gap-1 text-slate-400">
                  <SlidersHorizontal size={12} />
                  <select
                    aria-label="Filter by roof condition"
                    value={roofFilter}
                    onChange={(e) => setRoofFilter(e.target.value as RoofFilter)}
                    className="bg-[#0B0F17] border border-white/[0.09] rounded-md px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="all">All roof conditions</option>
                    <option value="urgent">Storm / Worn / Needs Re-Roof</option>
                    <option value="aging_plus">Roof 12+ years old</option>
                  </select>
                </div>

                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={filterByViewport}
                    onChange={(e) => setFilterByViewport(e.target.checked)}
                    className="rounded border-white/20 bg-[#0B0F17] accent-indigo-500"
                  />
                  <span>In map view only</span>
                </label>
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              {/* Permit status filters */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(
                  [
                    ['all', 'All'],
                    ['aging_12', '12+ yrs'],
                    ['finaled', 'Finaled'],
                    ['issued', 'Issued'],
                    ['open', 'Open'],
                    ['expired', 'Expired'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPermitFilter(key)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      permitFilter === key
                        ? 'bg-[#8BF000]/20 text-[#8BF000] border border-[#8BF000]/50'
                        : 'bg-[#0B0F17] text-slate-400 border border-white/[0.07] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={importingPermits}
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B0F17] hover:bg-white/[0.06] border border-white/[0.12] text-slate-100 text-[11px] font-semibold transition-colors"
                >
                  {importingPermits ? (
                    <Loader2 size={12} className="animate-spin text-[#8BF000]" />
                  ) : (
                    <Upload size={12} className="text-[#8BF000]" />
                  )}
                  Import BuildZoom CSV
                </button>
                {importedPermitCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearImportedPermits}
                    className="inline-flex items-center gap-1 text-[11px] text-rose-300 hover:text-rose-200"
                  >
                    <Trash2 size={11} />
                    Clear CSV ({importedPermitCount})
                  </button>
                )}
              </div>

              <p className="text-[10px] text-slate-400 leading-snug rounded-md bg-white/[0.03] border border-white/[0.06] px-2.5 py-1.5">
                Showing {importedPermitCount > 0 ? `${importedPermitCount} imported CSV + ` : ''}
                {SAMPLE_BUILDZOOM_PERMITS.length} Florida reference BuildZoom-format permit records.
                Import your own BuildZoom export CSV anytime.
              </p>
            </div>
          )}
        </div>

        {/* Scrollable Directory List */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
          {sidebarTab === 'permits' ? (
            filteredPermits.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-slate-400">
                  No permits match the current filter
                  {filterByViewport ? ' in this map view.' : '.'}
                </p>
              </div>
            ) : (
              filteredPermits.map((permit) => {
                const statusMeta = PERMIT_STATUS_META[permit.status];
                const isSelected = selectedPermit?.id === permit.id;
                const isPromoting = promotingPermitId === permit.id;

                return (
                  <div
                    key={permit.id}
                    onClick={() => handleSelectPermit(permit)}
                    className={`cursor-pointer px-4 py-3.5 transition-colors space-y-2 ${
                      isSelected
                        ? 'bg-[#8BF000]/10 border-l-2 border-l-[#8BF000]'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${statusMeta.badgeCls}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {permit.permitNumber}
                          </span>
                        </div>
                        <div className="font-semibold text-xs text-white mt-1 truncate">
                          {permit.permitType} · {permit.trade}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                          {formatCompactCurrency(permit.jobValue)}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {permit.issueDate}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-300 truncate">
                      <MapPin size={11} className="shrink-0 text-amber-300" />
                      <span className="truncate">{permit.address}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span className="truncate">
                        {permit.contractorName}
                        {typeof permit.roofAgeEstimate === 'number'
                          ? ` · Est. ${permit.roofAgeEstimate}y`
                          : ''}
                      </span>
                      <span className="shrink-0 text-amber-300/90 font-medium">
                        {permit.source === 'buildzoom_sample' ? 'Sample Ref' : 'CSV'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isPromoting}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handlePromotePermit(permit);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#8BF000] hover:bg-[#a2ff29] text-[#0B0F17] text-[11px] font-bold transition-colors disabled:opacity-60"
                      >
                        {isPromoting ? (
                          <Loader2 size={11} className="animate-spin" />
                        ) : (
                          <UserPlus size={11} />
                        )}
                        Pin as Lead
                      </button>
                      <a
                        href={buildBuildZoomLookupUrl(permit.address, permit.permitNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200"
                      >
                        BuildZoom Lookup
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                );
              })
            )
          ) : loading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : leads.length === 0 ? (
            <div className="p-6 text-center space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mx-auto text-indigo-300">
                <MapPin size={20} />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-base font-bold text-white">
                  No CRM homes pinned yet
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Convert any BuildZoom permit to a lead, dial prospects in the Power Dialer, or load
                  8 sample Florida homes with full roof &amp; deed dossiers.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleLoadSamples}
                  className="btn-primary w-full text-xs"
                >
                  {seeding ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Sparkles size={14} />
                  )}
                  Load 8 Sample Florida Homes
                </button>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="btn-secondary w-full text-xs"
                >
                  <Plus size={14} />
                  Pin a Custom Property
                </button>
              </div>
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs text-slate-400">
                No properties match the current filters
                {filterByViewport ? ' in this map area.' : '.'}
              </p>
              {filterByViewport && (
                <button
                  type="button"
                  onClick={() => setFilterByViewport(false)}
                  className="text-xs text-indigo-400 hover:text-indigo-200 underline"
                >
                  Show all {leads.length} properties
                </button>
              )}
            </div>
          ) : (
            filteredLeads.map((lead) => {
              const prop = lead.property || {};
              const roofMeta = prop.roofCondition
                ? ROOF_CONDITION_META[prop.roofCondition]
                : null;
              const isSelected = selectedLead?.id === lead.id;
              const stageColor = STAGE_PIN_COLOR[lead.status] || '#6366F1';

              return (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => handleSelectLeadFromList(lead)}
                  onMouseEnter={() => setHoveredLeadId(lead.id)}
                  onMouseLeave={() => setHoveredLeadId((prev) => (prev === lead.id ? null : prev))}
                  className={`w-full text-left px-4 py-3.5 transition-colors space-y-2 ${
                    isSelected
                      ? 'bg-indigo-500/15 border-l-2 border-l-indigo-400'
                      : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: stageColor }}
                        />
                        <span className="font-semibold text-sm text-white truncate">
                          {lead.name || lead.phone}
                        </span>
                      </div>
                      <div className="text-[11px] text-indigo-300 font-medium truncate mt-0.5">
                        {prop.propertyName || lead.listName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {prop.marketValueNow ? (
                        <div className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                          {fmtCurrency(prop.marketValueNow)}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          {LEAD_STATUS_META[lead.status]?.label}
                        </span>
                      )}
                      {prop.purchasePrice && (
                        <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                          Paid {fmtCurrency(prop.purchasePrice)}
                        </div>
                      )}
                    </div>
                  </div>

                  {lead.address && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                      <Home size={11} className="shrink-0 text-slate-500" />
                      <span className="truncate">{lead.address}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        roofMeta ? roofMeta.textCls : 'text-slate-400'
                      }`}
                    >
                      <ShieldAlert size={11} />
                      {roofMeta ? roofMeta.label.split(' (')[0] : 'Roof uninspected'}
                      {prop.roofAgeYears !== undefined ? ` · ${prop.roofAgeYears}y` : ''}
                    </span>

                    {lead.appointmentAt ? (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-mono text-[10px]">
                        <CalendarClock size={11} />
                        {fmtShortDate(lead.appointmentAt)}
                      </span>
                    ) : prop.purchaseDate ? (
                      <span className="text-[10px] text-slate-500">
                        Bought {prop.purchaseDate.slice(0, 4)}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500">
                        {LEAD_STATUS_META[lead.status]?.label}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer quick-load helper if on CRM Homes tab with few leads */}
        {sidebarTab === 'leads' && leads.length > 0 && leads.length < 4 && (
          <div className="p-3 border-t border-white/[0.08] bg-[#0B0F17]/80 shrink-0">
            <button
              type="button"
              disabled={seeding}
              onClick={handleLoadSamples}
              className="btn-secondary w-full !py-1.5 text-xs"
            >
              {seeding ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              Add 8 Sample Florida Homes to Map
            </button>
          </div>
        )}
      </aside>

      {/* Desktop Sidebar Collapse Handle */}
      <button
        type="button"
        onClick={() => setSidebarOpen((v) => !v)}
        aria-label={sidebarOpen ? 'Collapse property list' : 'Expand property list'}
        className="hidden lg:flex items-center justify-center absolute top-1/2 -translate-y-1/2 z-30 w-6 h-12 rounded-r-lg bg-[#0D1320]/95 border border-l-0 border-white/[0.12] text-slate-300 hover:text-white shadow-lg transition-all"
        style={{ left: sidebarOpen ? '395px' : '0px' }}
      >
        {sidebarOpen ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
      </button>

      {/* Full-Height Google Map Canvas */}
      <div
        className={`${
          mobilePane === 'map' ? 'flex' : 'hidden'
        } lg:flex flex-1 relative h-full w-full`}
      >
        <GoogleLeadsMap
          leads={mapPins}
          permits={mapPermits}
          showPermits={showPermits}
          selectedLeadId={selectedLead?.id || null}
          selectedPermitId={selectedPermit?.id || null}
          hoveredLeadId={hoveredLeadId}
          focusRequest={focusRequest}
          colorMode={colorMode}
          onColorModeChange={setColorMode}
          onSelectLead={handleSelectLeadFromMap}
          onSelectPermit={handleSelectPermit}
          onPromotePermit={(p) => void handlePromotePermit(p)}
          onTogglePermits={() => setShowPermits((v) => !v)}
          onBoundsChanged={setViewportBounds}
          heightClassName="h-full w-full"
        />
      </div>

      {/* Mobile Map / List Switcher Floating Pill */}
      <div className="lg:hidden fixed bottom-20 left-1/2 -translate-x-1/2 z-30 inline-flex items-center p-1 rounded-full bg-[#0D1320]/95 border border-white/[0.15] shadow-2xl backdrop-blur">
        <button
          type="button"
          onClick={() => setMobilePane('map')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium ${
            mobilePane === 'map' ? 'bg-indigo-500 text-white' : 'text-slate-300'
          }`}
        >
          <MapIcon size={13} />
          Map
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('list')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium ${
            mobilePane === 'list' ? 'bg-indigo-500 text-white' : 'text-slate-300'
          }`}
        >
          <List size={13} />
          {sidebarTab === 'permits'
            ? `Permits (${filteredPermits.length})`
            : `Homes (${filteredLeads.length})`}
        </button>
      </div>

      {/* Full Property & Lead Dossier Drawer (opens on clicking any home) */}
      <LeadDrawer
        lead={selectedLead}
        teamUsers={teamUsers}
        isAdmin={isAdmin}
        onClose={() => setSelectedLead(null)}
        onUpdated={(updated) => setSelectedLead(updated)}
        onDeleted={() => setSelectedLead(null)}
      />

      {/* Pin New Home Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#111827] border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Pin New Home on Map</h2>
                <p className="text-xs text-slate-400">
                  Address is geocoded automatically and added live to your territory map.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleCreatePropertyLead}
              className="p-5 space-y-4 overflow-y-auto"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-name">Homeowner Name *</label>
                  <input id="new-name" required className="field-input" placeholder="e.g. Elena & Marco Diaz" value={newName} onChange={(e) => setNewName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-phone">Phone *</label>
                  <input id="new-phone" required className="field-input font-mono" placeholder="+1 (813) 555-0190" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="field-label" htmlFor="new-address">Property Address *</label>
                  <input id="new-address" required className="field-input" placeholder="1204 Bayshore Blvd, Tampa, FL 33606" value={newAddress} onChange={(e) => setNewAddress(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-pname">Property / Residence Name</label>
                  <input id="new-pname" className="field-input" placeholder="e.g. Hyde Park Residence" value={newPropName} onChange={(e) => setNewPropName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-email">Email</label>
                  <input id="new-email" type="email" className="field-input" placeholder="owner@example.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.07] grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-mval">Market Value Now ($)</label>
                  <input id="new-mval" className="field-input font-mono" placeholder="685000" value={newMarketVal} onChange={(e) => setNewMarketVal(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-aval">Assessed Value ($)</label>
                  <input id="new-aval" className="field-input font-mono" placeholder="540000" value={newAssessedVal} onChange={(e) => setNewAssessedVal(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-pdate">Purchase Date</label>
                  <input id="new-pdate" type="date" className="field-input" value={newPurchaseDate} onChange={(e) => setNewPurchaseDate(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-pprice">Purchase Price ($)</label>
                  <input id="new-pprice" className="field-input font-mono" placeholder="410000" value={newPurchasePrice} onChange={(e) => setNewPurchasePrice(e.target.value)} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="field-label" htmlFor="new-seller">Bought From (Previous Owner)</label>
                  <input id="new-seller" className="field-input" placeholder="e.g. Suncoast Coastal Homes LLC" value={newPurchasedFrom} onChange={(e) => setNewPurchasedFrom(e.target.value)} />
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.07] grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-rcond">Re-Roof Condition</label>
                  <select id="new-rcond" className="field-input" value={newRoofCond} onChange={(e) => setNewRoofCond(e.target.value as RoofCondition)}>
                    {Object.entries(ROOF_CONDITION_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-rage">Roof Age (Years)</label>
                  <input id="new-rage" className="field-input font-mono" placeholder="14" value={newRoofAge} onChange={(e) => setNewRoofAge(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-rmat">Roof Material</label>
                  <input id="new-rmat" className="field-input" value={newRoofMat} onChange={(e) => setNewRoofMat(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="new-ins">Insurance Carrier</label>
                  <input id="new-ins" className="field-input" placeholder="e.g. Tower Hill, Citizens" value={newInsurance} onChange={(e) => setNewInsurance(e.target.value)} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="field-label" htmlFor="new-notes">Field / Roof Notes</label>
                  <textarea id="new-notes" rows={2} className="field-input resize-y" placeholder="Visible wear, storm exposure, homeowner notes…" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={adding} className="btn-primary text-xs">
                  {adding ? <Loader2 size={14} className="animate-spin" /> : <MapPin size={14} />}
                  Pin Home to Map
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
