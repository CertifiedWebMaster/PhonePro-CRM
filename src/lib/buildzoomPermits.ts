export type BuildZoomPermitStatus = 'issued' | 'finaled' | 'open' | 'expired';

export type BuildZoomPermitSource = 'buildzoom_sample' | 'buildzoom_csv';

export interface BuildZoomPermit {
  id: string;
  permitNumber: string;
  address: string;
  city: string;
  county: string;
  zip: string;
  lat: number | null;
  lng: number | null;
  permitType: string;
  trade: 'Roofing' | 'Solar' | 'HVAC' | 'Electrical' | 'General';
  status: BuildZoomPermitStatus;
  issueDate: string; // YYYY-MM-DD
  finalDate?: string;
  jobValue: number;
  description: string;
  contractorName: string;
  contractorLicense?: string;
  roofMaterial?: string;
  roofAgeEstimate?: number;
  ownerHint?: string;
  buildzoomScore?: number;
  source: BuildZoomPermitSource;
}

export const PERMIT_STATUS_META: Record<
  BuildZoomPermitStatus,
  { label: string; pinColor: string; badgeCls: string }
> = {
  finaled: {
    label: 'Finaled',
    pinColor: '#10B981',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  issued: {
    label: 'Issued',
    pinColor: '#38BDF8',
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  open: {
    label: 'Open / Active',
    pinColor: '#F59E0B',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  expired: {
    label: 'Expired',
    pinColor: '#F43F5E',
    badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

const STORAGE_KEY = 'fra_buildzoom_permits_v1';

/**
 * Generates a direct lookup URL for checking an address on BuildZoom without dead slugs.
 */
export function buildBuildZoomLookupUrl(address: string, permitNumber?: string): string {
  const query = ['site:buildzoom.com', address, permitNumber || ''].filter(Boolean).join(' ');
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

export function estimateYearsSince(dateStr?: string): number | undefined {
  if (!dateStr) return undefined;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return undefined;
  const years = (Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  return Math.max(0, Math.round(years));
}

export function formatCompactCurrency(val?: number): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return 'N/A';
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `$${Math.round(val / 1_000)}K`;
  return `$${val}`;
}

/**
 * Reference BuildZoom-format Florida building permit records across high-volume roofing & solar markets.
 * Clearly labeled as reference sample data (`source: 'buildzoom_sample'`) until replaced or expanded
 * via BuildZoom / county permit CSV imports.
 */
export const SAMPLE_BUILDZOOM_PERMITS: BuildZoomPermit[] = [
  {
    id: 'bz_fl_01',
    permitNumber: 'BLD-2011-048921',
    address: '3214 W San Carlos St, Tampa, FL 33629',
    city: 'Tampa',
    county: 'Hillsborough County',
    zip: '33629',
    lat: 27.9211,
    lng: -82.4944,
    permitType: 'Re-Roof Shingle',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2011-04-18',
    finalDate: '2011-05-06',
    jobValue: 14800,
    description: 'Tear-off existing 3-tab shingle roof and install 30-yr architectural shingle system (28 SQ).',
    contractorName: 'Gulfstream Roofing Inc.',
    contractorLicense: 'CCC1329481',
    roofMaterial: 'Architectural Asphalt Shingle',
    roofAgeEstimate: 15,
    ownerHint: 'Palma Ceia Residence',
    buildzoomScore: 93,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_02',
    permitNumber: 'BLD-2012-109382',
    address: '1542 Bayshore Dr, Clearwater, FL 33755',
    city: 'Clearwater',
    county: 'Pinellas County',
    zip: '33755',
    lat: 27.9826,
    lng: -82.7964,
    permitType: 'Tile Re-Roof',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2012-08-09',
    finalDate: '2012-09-21',
    jobValue: 26400,
    description: 'Remove worn concrete tile, replace underlayment, and reset/install new barrel tile (34 SQ).',
    contractorName: 'Suncoast Tile & Shingle LLC',
    contractorLicense: 'CCC1330118',
    roofMaterial: 'Concrete S-Tile',
    roofAgeEstimate: 14,
    ownerHint: 'Harbor Oaks Home',
    buildzoomScore: 91,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_03',
    permitNumber: 'PRM-2009-071445',
    address: '2118 4th St N, St. Petersburg, FL 33704',
    city: 'St. Petersburg',
    county: 'Pinellas County',
    zip: '33704',
    lat: 27.7924,
    lng: -82.6389,
    permitType: 'Re-Roof Shingle',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2009-11-03',
    finalDate: '2009-11-24',
    jobValue: 11250,
    description: 'Full tear-off and installation of Owens Corning architectural shingles with secondary water barrier.',
    contractorName: 'Pinellas Coastal Builders',
    contractorLicense: 'CCC1327092',
    roofMaterial: 'Architectural Asphalt Shingle',
    roofAgeEstimate: 17,
    ownerHint: 'Old Northeast Bungalow',
    buildzoomScore: 88,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_04',
    permitNumber: 'RFG-2025-882410',
    address: '1405 E Robinson St, Orlando, FL 32801',
    city: 'Orlando',
    county: 'Orange County',
    zip: '32801',
    lat: 28.5461,
    lng: -81.3627,
    permitType: 'Standing Seam Metal',
    trade: 'Roofing',
    status: 'issued',
    issueDate: '2025-10-14',
    jobValue: 38500,
    description: 'Convert aged shingle roof to 24-gauge Kynar standing seam metal roof with hurricane clip upgrades.',
    contractorName: 'Central FL Metal Systems',
    contractorLicense: 'CCC1333920',
    roofMaterial: 'Standing Seam Metal',
    roofAgeEstimate: 1,
    ownerHint: 'Lake Eola Heights Home',
    buildzoomScore: 96,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_05',
    permitNumber: 'BLD-2013-029514',
    address: '6842 Lakeview Dr, Orlando, FL 32819',
    city: 'Orlando',
    county: 'Orange County',
    zip: '32819',
    lat: 28.4586,
    lng: -81.4712,
    permitType: 'Re-Roof Shingle',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2013-03-22',
    finalDate: '2013-04-08',
    jobValue: 16900,
    description: 'Replace 20-year dimensional shingle roof, 4 sheets rotten decking, new ridge vent system.',
    contractorName: 'Orlando Premier Roofing',
    contractorLicense: 'CCC1331044',
    roofMaterial: 'Architectural Asphalt Shingle',
    roofAgeEstimate: 13,
    ownerHint: 'Dr. Phillips Residence',
    buildzoomScore: 90,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_06',
    permitNumber: 'EXP-2023-411907',
    address: '1824 Siesta Dr, Sarasota, FL 34239',
    city: 'Sarasota',
    county: 'Sarasota County',
    zip: '34239',
    lat: 27.3119,
    lng: -82.5326,
    permitType: 'Roof Replacement',
    trade: 'Roofing',
    status: 'expired',
    issueDate: '2023-06-11',
    jobValue: 29400,
    description: 'Storm-related tile roof replacement permit expired before final inspection—follow-up opportunity.',
    contractorName: 'Bay Area Storm Restore',
    contractorLicense: 'CCC1332215',
    roofMaterial: 'Clay / Concrete Tile',
    roofAgeEstimate: 16,
    ownerHint: 'Southgate Property',
    buildzoomScore: 78,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_07',
    permitNumber: 'BLD-2010-558120',
    address: '4510 Osprey Ave, Sarasota, FL 34231',
    city: 'Sarasota',
    county: 'Sarasota County',
    zip: '34231',
    lat: 27.2842,
    lng: -82.5231,
    permitType: 'Re-Roof Shingle',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2010-07-15',
    finalDate: '2010-08-01',
    jobValue: 13900,
    description: 'Tear-off and re-roof with GAF Timberline HDZ equivalent, peel & stick valley flashing.',
    contractorName: 'West Coast Roofing Co.',
    contractorLicense: 'CCC1328301',
    roofMaterial: 'Architectural Asphalt Shingle',
    roofAgeEstimate: 16,
    ownerHint: 'Osprey Corridor Home',
    buildzoomScore: 89,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_08',
    permitNumber: 'PR-2026-009218',
    address: '940 Gulf Shore Blvd N, Naples, FL 34102',
    city: 'Naples',
    county: 'Collier County',
    zip: '34102',
    lat: 26.1583,
    lng: -81.8074,
    permitType: 'Flat / Tile Hybrid',
    trade: 'Roofing',
    status: 'open',
    issueDate: '2026-02-04',
    jobValue: 64200,
    description: 'High-wind coastal concrete tile installation with modified bitumen flat rear deck.',
    contractorName: 'Naples Elite Roof Group',
    contractorLicense: 'CCC1335802',
    roofMaterial: 'Concrete Tile + Mod-Bit',
    roofAgeEstimate: 0,
    ownerHint: 'Old Naples Coastal',
    buildzoomScore: 98,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_09',
    permitNumber: 'BLD-2011-773014',
    address: '13280 McGregor Blvd, Fort Myers, FL 33919',
    city: 'Fort Myers',
    county: 'Lee County',
    zip: '33919',
    lat: 26.5519,
    lng: -81.9087,
    permitType: 'Re-Roof Tile',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2011-10-05',
    finalDate: '2011-11-19',
    jobValue: 23700,
    description: 'Remove damaged tile roof, install self-adhered membrane, install flat profile concrete tile.',
    contractorName: 'Caloosahatchee Roofing LLC',
    contractorLicense: 'CCC1329014',
    roofMaterial: 'Flat Concrete Tile',
    roofAgeEstimate: 15,
    ownerHint: 'McGregor Corridor Home',
    buildzoomScore: 92,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_10',
    permitNumber: 'SOL-2025-330184',
    address: '2912 Flagler Dr, West Palm Beach, FL 33407',
    city: 'West Palm Beach',
    county: 'Palm Beach County',
    zip: '33407',
    lat: 26.7385,
    lng: -80.0488,
    permitType: 'Roof-Mount Solar PV',
    trade: 'Solar',
    status: 'issued',
    issueDate: '2025-11-28',
    jobValue: 41500,
    description: 'Install 11.6 kW roof-mounted solar array with battery backup wall and structural engineering stamp.',
    contractorName: 'Atlantic Sun & Energy',
    contractorLicense: 'CVC570198',
    roofMaterial: 'Concrete Tile',
    roofAgeEstimate: 6,
    ownerHint: 'Northwood Shores Home',
    buildzoomScore: 95,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_11',
    permitNumber: 'PR-2012-662901',
    address: '718 Hibiscus St, West Palm Beach, FL 33401',
    city: 'West Palm Beach',
    county: 'Palm Beach County',
    zip: '33401',
    lat: 26.7069,
    lng: -80.0596,
    permitType: 'Flat Roof TPO',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2012-02-14',
    finalDate: '2012-03-09',
    jobValue: 22100,
    description: 'Mechanically attached 60-mil TPO membrane on low-slope residential annex and main roof.',
    contractorName: 'Palm Beach Commercial & Res',
    contractorLicense: 'CCC1328890',
    roofMaterial: 'TPO Membrane',
    roofAgeEstimate: 14,
    ownerHint: 'Flamingo Park Home',
    buildzoomScore: 90,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_12',
    permitNumber: 'BLD-2010-910422',
    address: '2145 NE 2nd Ave, Boca Raton, FL 33431',
    city: 'Boca Raton',
    county: 'Palm Beach County',
    zip: '33431',
    lat: 26.3709,
    lng: -80.0819,
    permitType: 'Tile Re-Roof',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2010-05-03',
    finalDate: '2010-06-18',
    jobValue: 31800,
    description: 'HVHZ compliant Boral concrete roof tile replacement with foam adhesive fastening.',
    contractorName: 'Boca Coastal Roofing',
    contractorLicense: 'CCC1327612',
    roofMaterial: 'Concrete Tile (HVHZ)',
    roofAgeEstimate: 16,
    ownerHint: 'East Boca Residence',
    buildzoomScore: 94,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_13',
    permitNumber: 'HVZ-2025-118054',
    address: '1620 E Las Olas Blvd, Fort Lauderdale, FL 33301',
    city: 'Fort Lauderdale',
    county: 'Broward County',
    zip: '33301',
    lat: 26.1197,
    lng: -80.1251,
    permitType: 'HVHZ Metal Roof',
    trade: 'Roofing',
    status: 'open',
    issueDate: '2025-12-09',
    jobValue: 52900,
    description: 'Miami-Dade NOA aluminum standing seam system for coastal corrosion resistance.',
    contractorName: 'Broward Shield Roofing',
    contractorLicense: 'CCC1334471',
    roofMaterial: 'Aluminum Standing Seam',
    roofAgeEstimate: 1,
    ownerHint: 'Colee Hammock Property',
    buildzoomScore: 97,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_14',
    permitNumber: 'EXP-2024-205817',
    address: '4321 Palm Dr, Vero Beach, FL 32963',
    city: 'Vero Beach',
    county: 'Indian River County',
    zip: '32963',
    lat: 27.6693,
    lng: -80.3694,
    permitType: 'Re-Roof Shingle',
    trade: 'Roofing',
    status: 'expired',
    issueDate: '2024-01-19',
    jobValue: 18400,
    description: 'Permit opened for hurricane wind mitigation & re-roof; expired after 180 days with no final.',
    contractorName: 'Treasure Coast Roof Pros',
    contractorLicense: 'CCC1332944',
    roofMaterial: 'Architectural Asphalt Shingle',
    roofAgeEstimate: 14,
    ownerHint: 'Barrier Island Home',
    buildzoomScore: 81,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_15',
    permitNumber: 'BLD-2009-394112',
    address: '6208 Sunrise Ct, Port St. Lucie, FL 34952',
    city: 'Port St. Lucie',
    county: 'St. Lucie County',
    zip: '34952',
    lat: 27.2741,
    lng: -80.3125,
    permitType: 'Re-Roof Shingle',
    trade: 'Roofing',
    status: 'finaled',
    issueDate: '2009-04-27',
    finalDate: '2009-05-15',
    jobValue: 9850,
    description: 'Complete tear-off of 1995 roof and installation of dimensional shingles with aluminum drip edge.',
    contractorName: 'St. Lucie Valley Roofing',
    contractorLicense: 'CCC1326509',
    roofMaterial: 'Dimensional Shingle',
    roofAgeEstimate: 17,
    ownerHint: 'Bayshore Heights Home',
    buildzoomScore: 86,
    source: 'buildzoom_sample',
  },
  {
    id: 'bz_fl_16',
    permitNumber: 'SOL-2026-004192',
    address: '1014 S Fletcher Ave, Fernandina Beach, FL 32034',
    city: 'Fernandina Beach',
    county: 'Nassau County',
    zip: '32034',
    lat: 30.6594,
    lng: -81.4391,
    permitType: 'Re-Roof + Solar Ready',
    trade: 'Solar',
    status: 'issued',
    issueDate: '2026-01-22',
    jobValue: 44800,
    description: 'New standing seam roof prep paired with 9.8 kW flush-mount solar array conduit rough-in.',
    contractorName: 'First Coast Roof & Solar',
    contractorLicense: 'CCC1335190',
    roofMaterial: 'Standing Seam Metal',
    roofAgeEstimate: 0,
    ownerHint: 'Amelia Island Residence',
    buildzoomScore: 95,
    source: 'buildzoom_sample',
  },
];

function pickField(row: Record<string, unknown>, candidates: string[]): string {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const target = cand.toLowerCase();
    for (const [k, v] of entries) {
      if (k.toLowerCase().replace(/[^a-z0-9]/g, '') === target.replace(/[^a-z0-9]/g, '')) {
        const s = String(v ?? '').trim();
        if (s) return s;
      }
    }
  }
  return '';
}

function normalizePermitStatus(raw: string): BuildZoomPermitStatus {
  const s = raw.toLowerCase();
  if (s.includes('final') || s.includes('closed') || s.includes('complete')) return 'finaled';
  if (s.includes('expir') || s.includes('void') || s.includes('cancel')) return 'expired';
  if (s.includes('open') || s.includes('active') || s.includes('review') || s.includes('pending')) {
    return 'open';
  }
  return 'issued';
}

function inferTrade(rawType: string, desc: string): BuildZoomPermit['trade'] {
  const blob = `${rawType} ${desc}`.toLowerCase();
  if (blob.includes('solar') || blob.includes('pv') || blob.includes('photovoltaic')) return 'Solar';
  if (blob.includes('hvac') || blob.includes('a/c') || blob.includes('mechanical')) return 'HVAC';
  if (blob.includes('electr') || blob.includes('panel') || blob.includes('generator')) return 'Electrical';
  if (blob.includes('roof') || blob.includes('shingle') || blob.includes('tile') || blob.includes('tpo')) {
    return 'Roofing';
  }
  return 'General';
}

function parseNumberVal(raw: string): number {
  const n = Number(String(raw || '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Parses BuildZoom or county building permit CSV rows into normalized map pins.
 */
export function parseBuildZoomCsv(rows: Array<Record<string, unknown>>): BuildZoomPermit[] {
  const out: BuildZoomPermit[] = [];
  const nowId = Date.now().toString(36);

  rows.forEach((row, idx) => {
    const fullAddr = pickField(row, [
      'address',
      'fulladdress',
      'propertyaddress',
      'siteaddress',
      'location',
    ]);
    const street = pickField(row, ['street', 'streetaddress', 'addr1']);
    const city = pickField(row, ['city', 'municipality']) || 'Florida';
    const state = pickField(row, ['state', 'st']) || 'FL';
    const zip = pickField(row, ['zip', 'zipcode', 'postal', 'postalcode']);
    const county = pickField(row, ['county', 'jurisdiction']) || '';

    const address =
      fullAddr || [street, city, `${state} ${zip}`.trim()].filter(Boolean).join(', ');
    if (!address || address.length < 5) return;

    const permitNumber =
      pickField(row, ['permitnumber', 'permitno', 'permitid', 'permit', 'recordid']) ||
      `CSV-${idx + 1}`;
    const permitType =
      pickField(row, ['permittype', 'type', 'category', 'worktype']) || 'Building Permit';
    const description =
      pickField(row, ['description', 'workdescription', 'scope', 'notes']) || permitType;
    const statusRaw = pickField(row, ['status', 'permitstatus', 'state']);
    const issueDate =
      pickField(row, ['issuedate', 'issued', 'applieddate', 'date', 'filedate']) ||
      new Date().toISOString().slice(0, 10);
    const finalDate = pickField(row, ['finaldate', 'completeddate', 'closeddate']) || undefined;
    const jobValue = parseNumberVal(
      pickField(row, ['jobvalue', 'valuation', 'value', 'cost', 'estimatedcost', 'amount'])
    );
    const contractorName =
      pickField(row, ['contractor', 'contractorname', 'company', 'businessname']) ||
      'Unlisted Contractor';
    const contractorLicense =
      pickField(row, ['license', 'contractorlicense', 'licenseno', 'licensenumber']) || undefined;
    const ownerHint = pickField(row, ['owner', 'ownername', 'applicant']) || undefined;

    const latRaw = Number(pickField(row, ['lat', 'latitude']));
    const lngRaw = Number(pickField(row, ['lng', 'lon', 'long', 'longitude']));
    const lat = Number.isFinite(latRaw) && Math.abs(latRaw) > 1 ? latRaw : null;
    const lng = Number.isFinite(lngRaw) && Math.abs(lngRaw) > 1 ? lngRaw : null;

    const trade = inferTrade(permitType, description);
    const status = normalizePermitStatus(statusRaw);
    const age = estimateYearsSince(issueDate);

    out.push({
      id: `bz_csv_${nowId}_${idx}`,
      permitNumber,
      address,
      city,
      county,
      zip,
      lat,
      lng,
      permitType,
      trade,
      status,
      issueDate: issueDate.slice(0, 10),
      finalDate: finalDate ? finalDate.slice(0, 10) : undefined,
      jobValue,
      description,
      contractorName,
      contractorLicense,
      roofAgeEstimate: age,
      ownerHint,
      source: 'buildzoom_csv',
    });
  });

  return out;
}

export function loadStoredImportedPermits(): BuildZoomPermit[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BuildZoomPermit[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredImportedPermits(permits: BuildZoomPermit[]): void {
  try {
    const importedOnly = permits.filter((p) => p.source === 'buildzoom_csv');
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(importedOnly));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredImportedPermits(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
