import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useApiLoadingStatus,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  Home,
  Crosshair,
  Maximize2,
  Layers,
  Navigation,
  ArrowUpRight,
  FileCheck2,
  ExternalLink,
  UserPlus,
} from 'lucide-react';
import {
  fmtCurrency,
  LEAD_STATUS_META,
  ROOF_CONDITION_META,
  type Lead,
  type LeadStatus,
} from '../types';
import {
  buildBuildZoomLookupUrl,
  formatCompactCurrency,
  PERMIT_STATUS_META,
  type BuildZoomPermit,
} from '../lib/buildzoomPermits';
import { geocodeAddress } from '../lib/ai';
import { updateLead } from '../lib/db';

export type MapColorMode = 'stage' | 'roof';
export type MapTypeChoice = 'hybrid' | 'roadmap' | 'satellite';

export interface MapBoundsLiteral {
  north: number;
  south: number;
  east: number;
  west: number;
}

interface GoogleLeadsMapProps {
  leads: Lead[];
  permits?: BuildZoomPermit[];
  showPermits?: boolean;
  selectedLeadId?: string | null;
  selectedPermitId?: string | null;
  hoveredLeadId?: string | null;
  focusRequest?: { lat: number; lng: number; zoom?: number; seq: number } | null;
  colorMode?: MapColorMode;
  onColorModeChange?: (mode: MapColorMode) => void;
  onSelectLead: (lead: Lead) => void;
  onSelectPermit?: (permit: BuildZoomPermit) => void;
  onPromotePermit?: (permit: BuildZoomPermit) => void;
  onTogglePermits?: () => void;
  onLeadGeocoded?: (leadId: string, lat: number, lng: number) => void;
  onBoundsChanged?: (bounds: MapBoundsLiteral) => void;
  heightClassName?: string;
}

export const STAGE_PIN_COLOR: Record<LeadStatus, string> = {
  new: '#10B981',
  contacted: '#38BDF8',
  callback: '#06B6D4',
  appointment: '#F59E0B',
  won: '#6366F1',
  lost: '#64748B',
};

const FLORIDA_CENTER = { lat: 27.9506, lng: -82.4572 };

function getPinColor(lead: Lead, colorMode: MapColorMode): string {
  if (colorMode === 'roof') {
    const cond = lead.property?.roofCondition;
    if (cond && ROOF_CONDITION_META[cond]) {
      return ROOF_CONDITION_META[cond].dotColor;
    }
    return '#64748B';
  }
  return STAGE_PIN_COLOR[lead.status] || '#6366F1';
}

function compactPrice(val?: number): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '';
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${Math.round(val / 1_000)}K`;
  return `$${val}`;
}

function MapCameraController({
  leads,
  permits,
  focusRequest,
  onBoundsChanged,
  fitTrigger,
}: {
  leads: Lead[];
  permits: BuildZoomPermit[];
  focusRequest?: { lat: number; lng: number; zoom?: number; seq: number } | null;
  onBoundsChanged?: (bounds: MapBoundsLiteral) => void;
  fitTrigger: number;
}) {
  const map = useMap();
  const hasAutoFittedRef = useRef(false);
  const onBoundsRef = useRef(onBoundsChanged);
  onBoundsRef.current = onBoundsChanged;

  const mappedCoords = useMemo(() => {
    const leadPts = leads
      .filter((l) => typeof l.lat === 'number' && typeof l.lng === 'number')
      .map((l) => ({ lat: l.lat as number, lng: l.lng as number }));
    const permitPts = permits
      .filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number')
      .map((p) => ({ lat: p.lat as number, lng: p.lng as number }));
    return leadPts.length > 0 ? [...leadPts, ...permitPts] : permitPts;
  }, [leads, permits]);

  const fitAll = useCallback(() => {
    if (!map || mappedCoords.length === 0) return;
    if (mappedCoords.length === 1) {
      map.panTo(mappedCoords[0]);
      map.setZoom(16);
      return;
    }
    let north = -90;
    let south = 90;
    let east = -180;
    let west = 180;
    for (const pt of mappedCoords) {
      if (pt.lat > north) north = pt.lat;
      if (pt.lat < south) south = pt.lat;
      if (pt.lng > east) east = pt.lng;
      if (pt.lng < west) west = pt.lng;
    }
    map.fitBounds({ north, south, east, west }, { top: 72, right: 56, bottom: 56, left: 56 });
  }, [map, mappedCoords]);

  // Auto-fit once when leads or permits first appear
  useEffect(() => {
    if (!map || hasAutoFittedRef.current || mappedCoords.length === 0) return;
    hasAutoFittedRef.current = true;
    fitAll();
  }, [map, mappedCoords, fitAll]);

  // Explicit "Fit all" button trigger
  useEffect(() => {
    if (fitTrigger === 0) return;
    fitAll();
  }, [fitTrigger, fitAll]);

  // Focus specific lead when clicked from sidebar
  useEffect(() => {
    if (!map || !focusRequest) return;
    map.panTo({ lat: focusRequest.lat, lng: focusRequest.lng });
    if (focusRequest.zoom) {
      map.setZoom(focusRequest.zoom);
    }
  }, [map, focusRequest]);

  // Emit viewport bounds when user finishes dragging/zooming
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('idle', () => {
      const b = map.getBounds();
      if (!b || !onBoundsRef.current) return;
      const ne = b.getNorthEast();
      const sw = b.getSouthWest();
      onBoundsRef.current({
        north: ne.lat(),
        south: sw.lat(),
        east: ne.lng(),
        west: sw.lng(),
      });
    });
    return () => listener.remove();
  }, [map]);

  return null;
}

function LocateMeButton() {
  const map = useMap();
  const [locating, setLocating] = useState(false);

  const handleLocate = () => {
    if (!map || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        map.panTo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        map.setZoom(14);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  return (
    <button
      type="button"
      onClick={handleLocate}
      title="Center on my current location"
      className="h-9 px-3 rounded-lg bg-[#0D1320]/90 hover:bg-[#111827] border border-white/[0.12] text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 shadow-lg backdrop-blur transition-colors"
    >
      <Crosshair size={14} className={locating ? 'animate-spin text-indigo-400' : 'text-sky-400'} />
      <span className="hidden sm:inline">My location</span>
    </button>
  );
}

function MapsStatusBanner() {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="absolute inset-x-4 top-16 z-20 rounded-xl bg-rose-950/90 border border-rose-500/40 px-4 py-3 text-xs text-rose-100 shadow-lg backdrop-blur">
        Unable to load Google Maps tiles. Verify that your Google Maps API key is active and has the Maps JavaScript API enabled.
      </div>
    );
  }
  return null;
}

export function GoogleLeadsMap({
  leads,
  permits = [],
  showPermits = true,
  selectedLeadId,
  selectedPermitId,
  hoveredLeadId,
  focusRequest,
  colorMode = 'stage',
  onColorModeChange,
  onSelectLead,
  onSelectPermit,
  onPromotePermit,
  onTogglePermits,
  onLeadGeocoded,
  onBoundsChanged,
  heightClassName = 'h-[58vh] min-h-[420px]',
}: GoogleLeadsMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [mapType, setMapType] = useState<MapTypeChoice>('hybrid');
  const [fitTrigger, setFitTrigger] = useState(0);
  const [previewLeadId, setPreviewLeadId] = useState<string | null>(null);
  const [previewPermitId, setPreviewPermitId] = useState<string | null>(null);
  const [geocodingCount, setGeocodingCount] = useState(0);

  // Sync sidebar permit selection to open its map InfoWindow
  useEffect(() => {
    if (selectedPermitId) {
      setPreviewPermitId(selectedPermitId);
      setPreviewLeadId(null);
    }
  }, [selectedPermitId]);

  // Track attempted lead IDs in a ref to prevent any repeated geocode requests across re-renders
  const attemptedGeocodeRef = useRef<Record<string, boolean>>({});
  const onLeadGeocodedRef = useRef(onLeadGeocoded);
  onLeadGeocodedRef.current = onLeadGeocoded;

  // Compute primitive key of un-geocoded leads (at most 5 queued at once)
  const pendingGeocodeKey = leads
    .filter(
      (l) =>
        l.address &&
        (typeof l.lat !== 'number' || typeof l.lng !== 'number') &&
        !attemptedGeocodeRef.current[l.id]
    )
    .slice(0, 5)
    .map((l) => `${l.id}:${l.address}`)
    .join('|');

  useEffect(() => {
    if (!pendingGeocodeKey) return;
    const entries = pendingGeocodeKey.split('|').map((item) => {
      const idx = item.indexOf(':');
      return { id: item.slice(0, idx), address: item.slice(idx + 1) };
    });
    for (const e of entries) {
      attemptedGeocodeRef.current[e.id] = true;
    }

    let cancelled = false;
    setGeocodingCount(entries.length);
    (async () => {
      for (const e of entries) {
        if (cancelled) break;
        try {
          const coords = await geocodeAddress(e.address);
          if (coords && !cancelled) {
            onLeadGeocodedRef.current?.(e.id, coords.lat, coords.lng);
            void updateLead(e.id, { lat: coords.lat, lng: coords.lng }).catch(() => {});
          }
        } catch {
          // Skip unresolvable address without retrying in a loop
        }
      }
      if (!cancelled) setGeocodingCount(0);
    })();
    return () => {
      cancelled = true;
    };
  }, [pendingGeocodeKey]);

  const mappedLeads = useMemo(
    () => leads.filter((l) => typeof l.lat === 'number' && typeof l.lng === 'number'),
    [leads]
  );

  const mappedPermits = useMemo(
    () =>
      showPermits
        ? permits.filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number')
        : [],
    [permits, showPermits]
  );

  const previewLead = useMemo(
    () => mappedLeads.find((l) => l.id === previewLeadId) || null,
    [mappedLeads, previewLeadId]
  );

  const previewPermit = useMemo(
    () => mappedPermits.find((p) => p.id === previewPermitId) || null,
    [mappedPermits, previewPermitId]
  );

  if (!apiKey) {
    return (
      <div
        className={`${heightClassName} w-full rounded-xl bg-[#0D1320] border border-white/[0.08] flex items-center justify-center p-6 text-center`}
      >
        <div className="max-w-md space-y-2">
          <h3 className="font-display text-lg font-bold text-white">Google Maps key required</h3>
          <p className="text-xs text-slate-400">
            Configure <code className="font-mono text-indigo-300">VITE_GOOGLE_MAPS_API_KEY</code>{' '}
            to render the interactive Google Maps territory view.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClassName} overflow-hidden bg-[#0B0F17]`}>
      <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="US">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={FLORIDA_CENTER}
          defaultZoom={9}
          mapTypeId={mapType}
          gestureHandling="greedy"
          streetViewControl
          fullscreenControl={false}
          mapTypeControl={false}
          zoomControl
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
          onClick={() => {
            setPreviewLeadId(null);
            setPreviewPermitId(null);
          }}
        >
          <MapCameraController
            leads={mappedLeads}
            permits={mappedPermits}
            focusRequest={focusRequest}
            onBoundsChanged={onBoundsChanged}
            fitTrigger={fitTrigger}
          />

          {mappedLeads.map((lead) => {
            const color = getPinColor(lead, colorMode);
            const isSelected = lead.id === selectedLeadId;
            const isHovered = lead.id === hoveredLeadId;
            const emphasized = isSelected || isHovered;
            const priceLabel = compactPrice(lead.property?.marketValueNow);

            return (
              <AdvancedMarker
                key={lead.id}
                position={{ lat: lead.lat as number, lng: lead.lng as number }}
                zIndex={isSelected ? 60 : isHovered ? 40 : 10}
                title={`${lead.name}${lead.property?.propertyName ? ` — ${lead.property.propertyName}` : ''}`}
                onClick={() => {
                  setPreviewPermitId(null);
                  setPreviewLeadId(lead.id);
                  onSelectLead(lead);
                }}
              >
                <div
                  className={`group flex flex-col items-center cursor-pointer transition-transform duration-150 ${
                    emphasized ? 'scale-115' : 'hover:scale-110'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 shadow-xl text-[11px] font-bold whitespace-nowrap transition-all ${
                      emphasized
                        ? 'bg-[#0B0F17] text-white border-white ring-4 ring-indigo-500/40'
                        : 'bg-[#0D1320]/95 text-white border-white/90'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-white shadow-inner"
                      style={{ backgroundColor: color }}
                    >
                      <Home size={11} strokeWidth={2.5} />
                    </span>
                    <span className="font-mono tabular-nums tracking-tight">
                      {priceLabel || lead.name.split(' ')[0]}
                    </span>
                  </div>
                  <div
                    className="w-2.5 h-2.5 -mt-1.5 rotate-45 border-r-2 border-b-2 border-white/90 bg-[#0D1320]"
                  />
                </div>
              </AdvancedMarker>
            );
          })}

          {mappedPermits.map((permit) => {
            const meta = PERMIT_STATUS_META[permit.status] || PERMIT_STATUS_META.issued;
            const isSelected = permit.id === selectedPermitId || permit.id === previewPermitId;
            const label =
              permit.jobValue > 0
                ? formatCompactCurrency(permit.jobValue)
                : `'${permit.issueDate.slice(2, 4)}`;

            return (
              <AdvancedMarker
                key={permit.id}
                position={{ lat: permit.lat as number, lng: permit.lng as number }}
                zIndex={isSelected ? 55 : 8}
                title={`Permit ${permit.permitNumber} — ${permit.address}`}
                onClick={() => {
                  setPreviewLeadId(null);
                  setPreviewPermitId(permit.id);
                  onSelectPermit?.(permit);
                }}
              >
                <div
                  className={`group flex flex-col items-center cursor-pointer transition-transform duration-150 ${
                    isSelected ? 'scale-115' : 'hover:scale-110'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border shadow-lg text-[10px] font-bold whitespace-nowrap transition-all ${
                      isSelected
                        ? 'bg-[#0B0F17] text-white border-[#8BF000] ring-3 ring-[#8BF000]/35'
                        : 'bg-[#0D1320]/95 text-slate-100 border-amber-300/75'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded flex items-center justify-center shrink-0 text-slate-950"
                      style={{ backgroundColor: meta.pinColor }}
                    >
                      <FileCheck2 size={10} strokeWidth={2.5} />
                    </span>
                    <span className="font-mono tabular-nums tracking-tight">{label}</span>
                  </div>
                  <div className="w-2 h-2 -mt-1 rotate-45 border-r border-b border-amber-300/75 bg-[#0D1320]" />
                </div>
              </AdvancedMarker>
            );
          })}

          {previewLead &&
            typeof previewLead.lat === 'number' &&
            typeof previewLead.lng === 'number' && (
              <InfoWindow
                position={{ lat: previewLead.lat, lng: previewLead.lng }}
                pixelOffset={[0, -44]}
                onCloseClick={() => setPreviewLeadId(null)}
              >
                <div className="min-w-[230px] max-w-[270px] text-slate-900 p-0.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900 leading-tight">
                        {previewLead.name}
                      </div>
                      {previewLead.property?.propertyName && (
                        <div className="text-[11px] font-medium text-indigo-700">
                          {previewLead.property.propertyName}
                        </div>
                      )}
                    </div>
                    {previewLead.property?.marketValueNow && (
                      <span className="font-mono text-xs font-bold text-emerald-700 shrink-0">
                        {fmtCurrency(previewLead.property.marketValueNow)}
                      </span>
                    )}
                  </div>
                  {previewLead.address && (
                    <div className="text-[11px] text-slate-600 leading-snug">
                      {previewLead.address}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700 pt-1 border-t border-slate-200">
                    {previewLead.property?.roofCondition && (
                      <span>
                        Roof:{' '}
                        <strong>
                          {ROOF_CONDITION_META[previewLead.property.roofCondition].label.split(' (')[0]}
                        </strong>
                      </span>
                    )}
                    {previewLead.property?.roofAgeYears !== undefined && (
                      <span>Age: {previewLead.property.roofAgeYears}y</span>
                    )}
                    {previewLead.property?.purchasePrice && (
                      <span>Bought: {fmtCurrency(previewLead.property.purchasePrice)}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectLead(previewLead)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold"
                    >
                      Full Property Menu
                      <ArrowUpRight size={12} />
                    </button>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                        previewLead.address || `${previewLead.lat},${previewLead.lng}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-indigo-700"
                    >
                      <Navigation size={11} />
                      Directions
                    </a>
                  </div>
                </div>
              </InfoWindow>
            )}

          {previewPermit &&
            typeof previewPermit.lat === 'number' &&
            typeof previewPermit.lng === 'number' && (
              <InfoWindow
                position={{ lat: previewPermit.lat, lng: previewPermit.lng }}
                pixelOffset={[0, -38]}
                onCloseClick={() => setPreviewPermitId(null)}
              >
                <div className="min-w-[245px] max-w-[290px] text-slate-900 p-0.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-slate-900 leading-tight truncate">
                        {previewPermit.permitType}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        #{previewPermit.permitNumber} · {previewPermit.trade}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-700 shrink-0">
                      {formatCompactCurrency(previewPermit.jobValue)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                      {PERMIT_STATUS_META[previewPermit.status].label}
                    </span>
                    <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-medium border border-amber-200">
                      {previewPermit.source === 'buildzoom_sample'
                        ? 'Reference Sample'
                        : 'Imported CSV'}
                    </span>
                    {typeof previewPermit.buildzoomScore === 'number' && (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-lime-100 text-lime-900 text-[10px] font-semibold">
                        BZ {previewPermit.buildzoomScore}
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-700 leading-snug">
                    {previewPermit.address}
                  </div>
                  <div className="text-[11px] text-slate-600 leading-snug">
                    {previewPermit.description}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-600 pt-1 border-t border-slate-200">
                    <span>Issued: {previewPermit.issueDate}</span>
                    {typeof previewPermit.roofAgeEstimate === 'number' && (
                      <span>
                        Est. Age: <strong>{previewPermit.roofAgeEstimate}y</strong>
                      </span>
                    )}
                    <span className="truncate">
                      {previewPermit.contractorName}
                      {previewPermit.contractorLicense ? ` (${previewPermit.contractorLicense})` : ''}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5">
                    {onPromotePermit && (
                      <button
                        type="button"
                        onClick={() => onPromotePermit(previewPermit)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-[#8BF000] text-[11px] font-semibold"
                      >
                        <UserPlus size={12} />
                        Convert to Lead
                      </button>
                    )}
                    <a
                      href={buildBuildZoomLookupUrl(
                        previewPermit.address,
                        previewPermit.permitNumber
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900"
                    >
                      BuildZoom
                      <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
              </InfoWindow>
            )}
        </GoogleMap>

        <MapsStatusBanner />

        {/* Top Floating Controls (Google Maps Style) */}
        <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          {/* Map Type Switcher */}
          <div className="pointer-events-auto inline-flex items-center p-1 rounded-lg bg-[#0D1320]/90 border border-white/[0.12] shadow-lg backdrop-blur">
            {(
              [
                ['hybrid', 'Hybrid'],
                ['satellite', 'Satellite'],
                ['roadmap', 'Map'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMapType(id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  mapType === id
                    ? 'bg-indigo-500 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Right Controls: Pin Color Mode, Fit All, Locate */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {onColorModeChange && (
              <div className="inline-flex items-center p-1 rounded-lg bg-[#0D1320]/90 border border-white/[0.12] shadow-lg backdrop-blur">
                <span className="px-2 text-[11px] text-slate-400 inline-flex items-center gap-1">
                  <Layers size={12} />
                  Pins:
                </span>
                <button
                  type="button"
                  onClick={() => onColorModeChange('stage')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    colorMode === 'stage' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Stage
                </button>
                <button
                  type="button"
                  onClick={() => onColorModeChange('roof')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    colorMode === 'roof' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Roof Health
                </button>
              </div>
            )}

            {onTogglePermits && (
              <button
                type="button"
                onClick={onTogglePermits}
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shadow-lg backdrop-blur transition-colors ${
                  showPermits
                    ? 'bg-[#8BF000]/15 border-[#8BF000]/60 text-[#8BF000]'
                    : 'bg-[#0D1320]/90 border-white/[0.12] text-slate-300 hover:text-white'
                }`}
              >
                <FileCheck2 size={13} />
                <span className="hidden sm:inline">Permits ({permits.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setFitTrigger((n) => n + 1)}
              className="h-9 px-3 rounded-lg bg-[#0D1320]/90 hover:bg-[#111827] border border-white/[0.12] text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 shadow-lg backdrop-blur transition-colors"
            >
              <Maximize2 size={13} className="text-indigo-400" />
              <span className="hidden sm:inline">
                Fit all ({mappedLeads.length + mappedPermits.length})
              </span>
            </button>

            <LocateMeButton />
          </div>
        </div>

        {/* Bottom Legend Strip */}
        <div className="absolute bottom-3 left-3 z-10 pointer-events-auto hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#0D1320]/90 border border-white/[0.12] text-[11px] text-slate-300 shadow-lg backdrop-blur">
          {colorMode === 'stage'
            ? (['appointment', 'new', 'callback', 'contacted', 'won'] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: STAGE_PIN_COLOR[k] }}
                  />
                  <span>{LEAD_STATUS_META[k].label}</span>
                </span>
              ))
            : (['needs_replacement', 'storm_damage', 'aging', 'fair', 'excellent'] as const).map(
                (k) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: ROOF_CONDITION_META[k].dotColor }}
                    />
                    <span>{ROOF_CONDITION_META[k].label.split(' (')[0]}</span>
                  </span>
                )
              )}
          {showPermits && (
            <span className="inline-flex items-center gap-1.5 pl-2 border-l border-white/15 text-amber-200">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" />
              <span>BuildZoom Permits</span>
            </span>
          )}
          {geocodingCount > 0 && (
            <span className="text-indigo-300 font-medium pl-1 border-l border-white/10">
              Pinning {geocodingCount} address{geocodingCount > 1 ? 'es' : ''}…
            </span>
          )}
        </div>
      </APIProvider>
    </div>
  );
}
