import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type CountySourceId = 'miami-dade' | 'orlando' | 'volusia' | 'seminole';
export type ScraperTrigger = 'scheduled_midnight' | 'manual' | 'startup';

export interface ScrapedPermit {
  id: string;
  countyId: CountySourceId;
  countyName: string;
  permitNumber: string;
  issuedDate: string; // YYYY-MM-DD
  daysAgo: number;
  propertyAddress: string;
  city: string;
  state: 'FL';
  ownerName: string;
  estimatedValue: number;
  description: string;
  permitType: string;
  contractorName: string;
  contractorLicense: string;
  contractorPhone: string;
  parcelOrFolio: string;
  propertyClass: string;
  status: string;
  lat: number | null;
  lng: number | null;
  sourceUrl: string;
  scrapedAt: string;
}

export interface ScraperCountyResult {
  countyId: CountySourceId;
  countyName: string;
  fetchedCount: number;
  inWindowCount: number;
  error?: string;
}

export interface ScraperRunRecord {
  id: string;
  trigger: ScraperTrigger;
  startedAt: string;
  completedAt: string;
  lookbackDays: number;
  cutoffDate: string;
  totalUniquePermits: number;
  newPermitsAdded: number;
  countyResults: ScraperCountyResult[];
}

export interface ScraperConfig {
  autoRunEnabled: boolean;
  lookbackDays: number;
  counties: CountySourceId[];
  timezone: 'America/New_York';
  scheduleLabel: string;
}

export interface ScraperStatus {
  config: ScraperConfig;
  isRunning: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastRun: ScraperRunRecord | null;
  cachedPermitCount: number;
  recentRuns: ScraperRunRecord[];
  sources: Array<{
    id: CountySourceId;
    name: string;
    portalUrl: string;
    coverage: string;
  }>;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
  };
}

const VALID_COUNTIES: readonly CountySourceId[] = [
  'miami-dade',
  'orlando',
  'volusia',
  'seminole',
];
const MIAMI_DADE_API_URL =
  'https://services.arcgis.com/8Pc9XBTAsYuxx9Ny/arcgis/rest/services/miamidade_permit_data/FeatureServer/0/query';
const ORLANDO_API_URL = 'https://data.cityoforlando.net/resource/ryhf-m453.json';
const VOLUSIA_API_URL =
  'https://maps5.vcgov.org/arcgis/rest/services/CurrentProjects/MapServer/1/query';
const SEMINOLE_API_URL =
  'https://utility.arcgis.com/usrsvcs/servers/f74a977e7ef9400d83ba9c107df23da6/rest/services/Building/DailyBuildingInspections/MapServer/0/query';

const COUNTY_META: Record<
  CountySourceId,
  { name: string; portalUrl: string; coverage: string }
> = {
  'miami-dade': {
    name: 'Miami-Dade County',
    portalUrl: 'https://gis-mdc.opendata.arcgis.com/',
    coverage: 'Miami-Dade County public roofing permit records (ArcGIS Open Data)',
  },
  orlando: {
    name: 'Orange County / Orlando',
    portalUrl: 'https://data.cityoforlando.net/',
    coverage: 'Orlando / Orange County roofing permits (Socrata Open Data + Fast Track portal link)',
  },
  volusia: {
    name: 'Volusia County',
    portalUrl: 'https://connectlivepermits.org/',
    coverage: 'Volusia County GRM / AMANDA live open re-roof permits with parcel geometry (ArcGIS)',
  },
  seminole: {
    name: 'Seminole County',
    portalUrl: 'https://aca-prod.accela.com/SEMINOLECO/Cap/CapHome.aspx?module=Building',
    coverage: 'Seminole County live daily roofing building inspections (ArcGIS, updates weekdays) + Accela OneStop portal',
  },
};

const MAX_RUN_HISTORY = 20;
const AUTH_CACHE_TTL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 18 * 1000;

let firebaseApiKeyCache: string | null = null;
const verifiedTokenCache = new Map<
  string,
  { uid: string; email: string; expiresAt: number }
>();

let config: ScraperConfig = {
  autoRunEnabled: true,
  lookbackDays: 7,
  counties: ['miami-dade', 'orlando', 'volusia', 'seminole'],
  timezone: 'America/New_York',
  scheduleLabel: 'Every night at 12:00 AM ET',
};

let isRunning = false;
let permitsById = new Map<string, ScrapedPermit>();
let recentRuns: ScraperRunRecord[] = [];
let nextRunAt: string | null = null;
let midnightTimer: ReturnType<typeof setTimeout> | null = null;
let startupTimer: ReturnType<typeof setTimeout> | null = null;
let schedulerStarted = false;

function readFirebaseApiKey(): string {
  if (firebaseApiKeyCache) return firebaseApiKeyCache;
  const candidatePaths = [
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const p of candidatePaths) {
    try {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf8');
        const parsed = JSON.parse(raw) as { apiKey?: unknown };
        if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
          firebaseApiKeyCache = parsed.apiKey.trim();
          return firebaseApiKeyCache;
        }
      }
    } catch {
      // try next candidate
    }
  }
  throw new Error('Firebase configuration apiKey could not be loaded on server.');
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ detail: 'Authentication required. Please sign in.' });
      return;
    }
    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length > 4096) {
      res.status(401).json({ detail: 'Invalid authentication token.' });
      return;
    }

    const tokenHash = hashToken(idToken);
    const cached = verifiedTokenCache.get(tokenHash);
    const now = Date.now();
    if (cached && cached.expiresAt > now) {
      (req as AuthenticatedRequest).authUser = {
        uid: cached.uid,
        email: cached.email,
      };
      next();
      return;
    }

    const apiKey = readFirebaseApiKey();
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ detail: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    const data = (await lookupRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }>;
    };

    const user = data.users?.[0];
    if (!user || !user.localId || !user.email || user.disabled || user.emailVerified !== true) {
      res.status(403).json({ detail: 'A verified active account is required to access permit records.' });
      return;
    }

    // Keep cache bounded
    if (verifiedTokenCache.size > 200) {
      for (const [k, v] of verifiedTokenCache.entries()) {
        if (v.expiresAt <= now) verifiedTokenCache.delete(k);
      }
    }
    verifiedTokenCache.set(tokenHash, {
      uid: user.localId,
      email: user.email,
      expiresAt: now + AUTH_CACHE_TTL_MS,
    });

    (req as AuthenticatedRequest).authUser = {
      uid: user.localId,
      email: user.email,
    };
    next();
  } catch (err) {
    console.error('Permit scraper auth verification error:', err instanceof Error ? err.message : err);
    res.status(503).json({ detail: 'Unable to verify authentication right now.' });
  }
}

function getEasternDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => {
    const val = parts.find((p) => p.type === type)?.value || '0';
    return Number(val);
  };
  const hourRaw = pick('hour');
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: pick('minute'),
    second: pick('second'),
  };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getCutoffDateYmd(lookbackDays: number, now: Date = new Date()): string {
  const safeDays = clampLookbackDays(lookbackDays);
  const et = getEasternDateParts(now);
  const anchorUtc = new Date(Date.UTC(et.year, et.month - 1, et.day));
  anchorUtc.setUTCDate(anchorUtc.getUTCDate() - safeDays);
  return formatYmd(
    anchorUtc.getUTCFullYear(),
    anchorUtc.getUTCMonth() + 1,
    anchorUtc.getUTCDate()
  );
}

function computeDaysAgo(dateYmd: string, now: Date = new Date()): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd);
  if (!m) return 0;
  const et = getEasternDateParts(now);
  const todayUtc = Date.UTC(et.year, et.month - 1, et.day);
  const permitUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const diff = Math.round((todayUtc - permitUtc) / (24 * 60 * 60 * 1000));
  return Math.max(0, diff);
}

function msUntilNextMidnightEastern(now: Date = new Date()): {
  delayMs: number;
  nextIso: string;
} {
  // Compute current Eastern wall clock vs UTC to handle EST/EDT shifts accurately.
  const et = getEasternDateParts(now);
  const nextDayUtc = new Date(Date.UTC(et.year, et.month - 1, et.day + 1, 5, 0, 0)); // tentative UTC guess (~00:00 EST)
  let candidate = nextDayUtc;

  // Iteratively adjust candidate so its America/New_York wall clock is exactly 00:00:00 on the next date.
  const targetYear = nextDayUtc.getUTCFullYear();
  const targetMonth = nextDayUtc.getUTCMonth() + 1;
  const targetDay = nextDayUtc.getUTCDate();
  const targetUtcAsWall = Date.UTC(targetYear, targetMonth - 1, targetDay, 0, 0, 0);

  for (let i = 0; i < 3; i++) {
    const p = getEasternDateParts(candidate);
    const candWall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diffMs = targetUtcAsWall - candWall;
    if (diffMs === 0) break;
    candidate = new Date(candidate.getTime() + diffMs);
  }

  let delayMs = candidate.getTime() - now.getTime();
  if (delayMs < 5000) {
    delayMs = 24 * 60 * 60 * 1000;
    candidate = new Date(now.getTime() + delayMs);
  }
  return { delayMs, nextIso: candidate.toISOString() };
}

export function clampLookbackDays(raw: unknown): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return 7;
  return Math.max(1, Math.min(30, n));
}

export function sanitizeCounties(raw: unknown): CountySourceId[] {
  if (!Array.isArray(raw)) return [...VALID_COUNTIES];
  const filtered = Array.from(
    new Set(
      raw.filter((v): v is CountySourceId => typeof v === 'string' && VALID_COUNTIES.includes(v as CountySourceId))
    )
  );
  return filtered.length > 0 ? filtered : [...VALID_COUNTIES];
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string' && typeof val !== 'number') return '';
  return String(val).replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function parseMoney(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
  if (typeof val === 'string') {
    const num = Number(val.replace(/[^0-9.-]/g, ''));
    if (Number.isFinite(num) && num >= 0) return Math.round(num);
  }
  return 0;
}

function normalizeDateYmd(val: unknown): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  if (typeof val === 'string') {
    const s = val.trim();
    const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(s);
    if (isoMatch) return isoMatch[1];
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  }
  return '';
}

function buildPermitId(countyId: CountySourceId, permitNumber: string): string {
  const safeNum = permitNumber.toUpperCase().replace(/[^A-Z0-9_-]/g, '_').slice(0, 90);
  return `${countyId}__${safeNum || 'UNKNOWN'}`;
}

async function fetchMiamiDadePermits(cutoffDate: string, nowIso: string): Promise<{
  permits: ScrapedPermit[];
  fetchedCount: number;
}> {
  // Strictly validated YYYY-MM-DD date string embedded into Esri SQL DATE literal
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)) {
    throw new Error('Invalid cutoff date format.');
  }

  const params = new URLSearchParams({
    where: `(PermitType='ROOF' OR UPPER(DetailDescriptionComments) LIKE '%ROOF%') AND PermitIssuedDate IS NOT NULL AND PermitIssuedDate >= DATE '${cutoffDate}'`,
    outFields: [
      'PermitNumber',
      'PermitIssuedDate',
      'PermitType',
      'PropertyAddress',
      'City',
      'OwnerName',
      'EstimatedValue',
      'ContractorName',
      'ContractorNumber',
      'ContractorPhone',
      'DetailDescriptionComments',
      'FolioNumber',
      'ResidentialCommercial',
    ].join(','),
    orderByFields: 'PermitIssuedDate DESC',
    resultRecordCount: '100',
    f: 'json',
  });

  const url = `${MIAMI_DADE_API_URL}?${params.toString()}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Miami-Dade Open Data returned HTTP ${res.status}`);
  }
  const payload = (await res.json()) as {
    features?: Array<{ attributes?: Record<string, unknown> }>;
    error?: { message?: string };
  };
  if (payload.error?.message) {
    throw new Error(`Miami-Dade Open Data error: ${payload.error.message}`);
  }

  const features = Array.isArray(payload.features) ? payload.features : [];
  const permits: ScrapedPermit[] = [];

  for (const f of features) {
    const a = f.attributes || {};
    const permitNumber = cleanText(a.PermitNumber, 64);
    const issuedDate = normalizeDateYmd(a.PermitIssuedDate);
    if (!permitNumber || !issuedDate || issuedDate < cutoffDate) continue;

    const addrRaw = cleanText(a.PropertyAddress, 200);
    const cityRaw = cleanText(a.City, 80) || 'Miami';
    const fullAddress =
      addrRaw && !addrRaw.toUpperCase().includes(cityRaw.toUpperCase())
        ? `${addrRaw}, ${cityRaw}, FL`
        : addrRaw || `${cityRaw}, FL`;

    const desc = cleanText(a.DetailDescriptionComments, 260) || 'Re-Roof Permit';
    const pType = cleanText(a.PermitType, 40) || 'ROOF';
    const rawClass = cleanText(a.ResidentialCommercial, 40);
    const propertyClass =
      rawClass.toUpperCase() === 'R'
        ? 'Residential'
        : rawClass.toUpperCase() === 'C'
          ? 'Commercial'
          : rawClass || 'Residential';

    permits.push({
      id: buildPermitId('miami-dade', permitNumber),
      countyId: 'miami-dade',
      countyName: COUNTY_META['miami-dade'].name,
      permitNumber,
      issuedDate,
      daysAgo: computeDaysAgo(issuedDate),
      propertyAddress: fullAddress.slice(0, 240),
      city: cityRaw,
      state: 'FL',
      ownerName: cleanText(a.OwnerName, 140) || 'Owner on County Record',
      estimatedValue: parseMoney(a.EstimatedValue),
      description: desc,
      permitType: pType,
      contractorName: cleanText(a.ContractorName, 140),
      contractorLicense: cleanText(a.ContractorNumber, 50),
      contractorPhone: cleanText(a.ContractorPhone, 40),
      parcelOrFolio: cleanText(a.FolioNumber, 60),
      propertyClass,
      status: 'Issued',
      lat: null,
      lng: null,
      sourceUrl: COUNTY_META['miami-dade'].portalUrl,
      scrapedAt: nowIso,
    });
  }

  return { permits, fetchedCount: features.length };
}

async function fetchOrlandoPermits(cutoffDate: string, nowIso: string): Promise<{
  permits: ScrapedPermit[];
  fetchedCount: number;
}> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)) {
    throw new Error('Invalid cutoff date format.');
  }

  const params = new URLSearchParams({
    $where: `issue_permit_date IS NOT NULL AND issue_permit_date >= '${cutoffDate}T00:00:00.000' AND (upper(project_name) like '%ROOF%' OR upper(worktype) like '%ROOF%')`,
    $order: 'issue_permit_date DESC',
    $limit: '100',
  });

  const url = `${ORLANDO_API_URL}?${params.toString()}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Orlando Open Data returned HTTP ${res.status}`);
  }
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(rows)) {
    throw new Error('Orlando Open Data returned an unexpected response.');
  }

  const permits: ScrapedPermit[] = [];

  for (const r of rows) {
    const permitNumber = cleanText(r.permit_number, 64);
    const issuedDate = normalizeDateYmd(r.issue_permit_date);
    if (!permitNumber || !issuedDate || issuedDate < cutoffDate) continue;

    const addrRaw = cleanText(r.permit_address, 200);
    const fullAddress =
      addrRaw && !addrRaw.toUpperCase().includes('ORLANDO')
        ? `${addrRaw}, Orlando, FL`
        : addrRaw || 'Orlando, FL';

    let lat: number | null = null;
    let lng: number | null = null;
    const geo = r.geocoded_column as { coordinates?: unknown } | undefined;
    if (geo && Array.isArray(geo.coordinates) && geo.coordinates.length >= 2) {
      const cLng = Number(geo.coordinates[0]);
      const cLat = Number(geo.coordinates[1]);
      if (Number.isFinite(cLat) && Number.isFinite(cLng) && cLat >= 24 && cLat <= 32 && cLng >= -88 && cLng <= -79) {
        lat = Number(cLat.toFixed(6));
        lng = Number(cLng.toFixed(6));
      }
    }

    const worktype = cleanText(r.worktype, 60) || 'Roof';
    const projectName = cleanText(r.project_name, 260) || `${worktype} Permit`;

    permits.push({
      id: buildPermitId('orlando', permitNumber),
      countyId: 'orlando',
      countyName: COUNTY_META.orlando.name,
      permitNumber,
      issuedDate,
      daysAgo: computeDaysAgo(issuedDate),
      propertyAddress: fullAddress.slice(0, 240),
      city: 'Orlando',
      state: 'FL',
      ownerName: cleanText(r.property_owner_name, 140) || 'Owner on County Record',
      estimatedValue: parseMoney(r.estimated_cost),
      description: projectName,
      permitType: worktype,
      contractorName: cleanText(r.contractor_name, 140),
      contractorLicense: cleanText(r.contractor, 50),
      contractorPhone: '',
      parcelOrFolio: cleanText(r.parcel_number, 60),
      propertyClass: cleanText(r.application_type, 60) || 'Residential / Building',
      status: cleanText(r.application_status, 50) || 'Issued',
      lat,
      lng,
      sourceUrl: COUNTY_META.orlando.portalUrl,
      scrapedAt: nowIso,
    });
  }

  return { permits, fetchedCount: rows.length };
}

function toTitleCase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function extractVolusiaCity(address: string): string {
  const parts = address.split(',');
  if (parts.length < 2) return 'Volusia';
  const afterComma = parts[parts.length - 1].replace(/\b\d{5}(?:-\d{4})?\b/g, '').trim();
  return afterComma ? toTitleCase(afterComma) : 'Volusia';
}

function extractArcgisCentroid(geometry: unknown): { lat: number | null; lng: number | null } {
  if (!geometry || typeof geometry !== 'object') return { lat: null, lng: null };
  const g = geometry as { x?: unknown; y?: unknown; rings?: unknown };
  if (typeof g.x === 'number' && typeof g.y === 'number') {
    if (g.y >= 24 && g.y <= 32 && g.x >= -88 && g.x <= -79) {
      return { lat: Number(g.y.toFixed(6)), lng: Number(g.x.toFixed(6)) };
    }
  }
  if (Array.isArray(g.rings) && Array.isArray(g.rings[0])) {
    const ring = g.rings[0] as unknown[];
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (const pt of ring) {
      if (Array.isArray(pt) && pt.length >= 2) {
        const x = Number(pt[0]);
        const y = Number(pt[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          sumX += x;
          sumY += y;
          count++;
        }
      }
    }
    if (count > 0) {
      const avgLng = sumX / count;
      const avgLat = sumY / count;
      if (avgLat >= 24 && avgLat <= 32 && avgLng >= -88 && avgLng <= -79) {
        return { lat: Number(avgLat.toFixed(6)), lng: Number(avgLng.toFixed(6)) };
      }
    }
  }
  return { lat: null, lng: null };
}

async function fetchVolusiaPermits(cutoffDate: string, nowIso: string): Promise<{
  permits: ScrapedPermit[];
  fetchedCount: number;
}> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)) {
    throw new Error('Invalid cutoff date format.');
  }

  const params = new URLSearchParams({
    where: `(UPPER(FOLDERTYPE) LIKE '%ROOF%' OR UPPER(FOLDERDESCRIPTION) LIKE '%ROOF%') AND INDATE IS NOT NULL AND INDATE >= DATE '${cutoffDate}'`,
    outFields: [
      'REFERENCEFILE',
      'INDATE',
      'FOLDERNAME',
      'FOLDERTYPE',
      'STATUSDESC',
      'PID',
      'FOLDERDESCRIPTION',
      'FOLDERLINK',
      'folderdesc',
    ].join(','),
    outSR: '4326',
    orderByFields: 'INDATE DESC',
    resultRecordCount: '100',
    f: 'json',
  });

  const res = await fetch(`${VOLUSIA_API_URL}?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Volusia County ArcGIS returned HTTP ${res.status}`);
  }
  const payload = (await res.json()) as {
    features?: Array<{ attributes?: Record<string, unknown>; geometry?: unknown }>;
    error?: { message?: string };
  };
  if (payload.error?.message) {
    throw new Error(`Volusia County ArcGIS error: ${payload.error.message}`);
  }

  const features = Array.isArray(payload.features) ? payload.features : [];
  const permits: ScrapedPermit[] = [];

  for (const f of features) {
    const a = f.attributes || {};
    const permitNumber = cleanText(a.REFERENCEFILE, 64);
    const issuedDate = normalizeDateYmd(a.INDATE);
    if (!permitNumber || !issuedDate || issuedDate < cutoffDate) continue;

    const rawAddr = cleanText(a.FOLDERNAME, 220);
    const city = extractVolusiaCity(rawAddr);
    const fullAddress = rawAddr
      ? /\bFL\b/i.test(rawAddr)
        ? rawAddr
        : `${rawAddr}, FL`
      : `${city}, FL`;

    const desc = cleanText(a.FOLDERDESCRIPTION, 260) || cleanText(a.folderdesc, 120) || 'Re-Roof Permit';
    const rawLink = typeof a.FOLDERLINK === 'string' ? a.FOLDERLINK.trim() : '';
    const sourceUrl =
      rawLink.startsWith('https://') && rawLink.length <= 240
        ? rawLink
        : COUNTY_META.volusia.portalUrl;
    const { lat, lng } = extractArcgisCentroid(f.geometry);

    permits.push({
      id: buildPermitId('volusia', permitNumber),
      countyId: 'volusia',
      countyName: COUNTY_META.volusia.name,
      permitNumber,
      issuedDate,
      daysAgo: computeDaysAgo(issuedDate),
      propertyAddress: fullAddress.slice(0, 240),
      city: city.slice(0, 80),
      state: 'FL',
      ownerName: 'Owner on County Record',
      estimatedValue: 0,
      description: desc,
      permitType: cleanText(a.FOLDERTYPE, 60) || 'ROOF',
      contractorName: '',
      contractorLicense: '',
      contractorPhone: '',
      parcelOrFolio: cleanText(a.PID, 60),
      propertyClass: cleanText(a.folderdesc, 60) || 'Re-Roof Permit',
      status: cleanText(a.STATUSDESC, 50) || 'Open',
      lat,
      lng,
      sourceUrl,
      scrapedAt: nowIso,
    });
  }

  return { permits, fetchedCount: features.length };
}

async function fetchSeminolePermits(cutoffDate: string, nowIso: string): Promise<{
  permits: ScrapedPermit[];
  fetchedCount: number;
}> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)) {
    throw new Error('Invalid cutoff date format.');
  }

  const params = new URLSearchParams({
    where: `UPPER(PermitType) LIKE '%ROOF%' OR UPPER(InspectionDescription) LIKE '%ROOF%' OR UPPER(InspectionType) LIKE '%ROOF%'`,
    outFields: [
      'ApplicationYear',
      'PermitNo',
      'PermitType',
      'InspectionType',
      'InspectionDescription',
      'ResultStatus',
      'InspectionDate',
      'Address',
    ].join(','),
    outSR: '4326',
    orderByFields: 'InspectionDate DESC',
    resultRecordCount: '100',
    f: 'json',
  });

  const res = await fetch(`${SEMINOLE_API_URL}?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Seminole County ArcGIS returned HTTP ${res.status}`);
  }
  const payload = (await res.json()) as {
    features?: Array<{ attributes?: Record<string, unknown>; geometry?: unknown }>;
    error?: { message?: string };
  };
  if (payload.error?.message) {
    throw new Error(`Seminole County ArcGIS error: ${payload.error.message}`);
  }

  const features = Array.isArray(payload.features) ? payload.features : [];
  const permits: ScrapedPermit[] = [];

  for (const f of features) {
    const a = f.attributes || {};
    const yr = cleanText(a.ApplicationYear, 8);
    const num = cleanText(a.PermitNo, 40);
    const permitNumber = yr && num ? `${yr}-${num}` : num;
    const issuedDate = normalizeDateYmd(a.InspectionDate);
    if (!permitNumber || !issuedDate || issuedDate < cutoffDate) continue;

    const addrRaw = cleanText(a.Address, 200);
    const fullAddress = addrRaw
      ? /\bFL\b/i.test(addrRaw)
        ? addrRaw
        : `${addrRaw}, Seminole County, FL`
      : 'Seminole County, FL';

    const { lat, lng } = extractArcgisCentroid(f.geometry);
    const desc =
      cleanText(a.InspectionDescription, 260) ||
      cleanText(a.InspectionType, 120) ||
      'Roofing Inspection / Permit';

    permits.push({
      id: buildPermitId('seminole', permitNumber),
      countyId: 'seminole',
      countyName: COUNTY_META.seminole.name,
      permitNumber: permitNumber.slice(0, 64),
      issuedDate,
      daysAgo: computeDaysAgo(issuedDate),
      propertyAddress: fullAddress.slice(0, 240),
      city: 'Seminole County',
      state: 'FL',
      ownerName: 'Owner on County Record',
      estimatedValue: 0,
      description: desc,
      permitType: cleanText(a.PermitType, 60) || 'ROOF',
      contractorName: '',
      contractorLicense: '',
      contractorPhone: '',
      parcelOrFolio: '',
      propertyClass: 'Building Inspection',
      status: cleanText(a.ResultStatus, 50) || 'Scheduled',
      lat,
      lng,
      sourceUrl: COUNTY_META.seminole.portalUrl,
      scrapedAt: nowIso,
    });
  }

  return { permits, fetchedCount: features.length };
}

export async function runPermitScrape(options?: {
  trigger?: ScraperTrigger;
  lookbackDays?: number;
  counties?: CountySourceId[];
}): Promise<ScraperRunRecord> {
  if (isRunning) {
    throw new Error('A county permit scrape is already running. Please wait a moment.');
  }

  isRunning = true;
  const startedAt = new Date().toISOString();
  const trigger: ScraperTrigger = options?.trigger || 'manual';
  const lookbackDays = clampLookbackDays(options?.lookbackDays ?? config.lookbackDays);
  const counties = sanitizeCounties(options?.counties ?? config.counties);
  const cutoffDate = getCutoffDateYmd(lookbackDays);
  const countyResults: ScraperCountyResult[] = [];
  const gathered: ScrapedPermit[] = [];

  try {
    await Promise.all(
      counties.map(async (countyId) => {
        try {
          const result =
            countyId === 'miami-dade'
              ? await fetchMiamiDadePermits(cutoffDate, startedAt)
              : countyId === 'orlando'
                ? await fetchOrlandoPermits(cutoffDate, startedAt)
                : countyId === 'volusia'
                  ? await fetchVolusiaPermits(cutoffDate, startedAt)
                  : await fetchSeminolePermits(cutoffDate, startedAt);
          gathered.push(...result.permits);
          countyResults.push({
            countyId,
            countyName: COUNTY_META[countyId].name,
            fetchedCount: result.fetchedCount,
            inWindowCount: result.permits.length,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to reach county data portal.';
          countyResults.push({
            countyId,
            countyName: COUNTY_META[countyId].name,
            fetchedCount: 0,
            inWindowCount: 0,
            error: msg,
          });
        }
      })
    );

    // Deduplicate against newly fetched batch and refresh cache (pruning permits older than 30 days)
    const maxRetentionCutoff = getCutoffDateYmd(30);
    const nextMap = new Map<string, ScrapedPermit>();
    for (const [id, p] of permitsById.entries()) {
      if (p.issuedDate >= maxRetentionCutoff) {
        nextMap.set(id, { ...p, daysAgo: computeDaysAgo(p.issuedDate) });
      }
    }

    let newPermitsAdded = 0;
    for (const p of gathered) {
      if (!nextMap.has(p.id)) newPermitsAdded++;
      nextMap.set(p.id, p);
    }
    permitsById = nextMap;

    const completedAt = new Date().toISOString();
    const record: ScraperRunRecord = {
      id: `run_${Date.now()}`,
      trigger,
      startedAt,
      completedAt,
      lookbackDays,
      cutoffDate,
      totalUniquePermits: gathered.length,
      newPermitsAdded,
      countyResults: countyResults.sort((a, b) => a.countyName.localeCompare(b.countyName)),
    };

    recentRuns = [record, ...recentRuns].slice(0, MAX_RUN_HISTORY);
    return record;
  } finally {
    isRunning = false;
  }
}

export function getRecentScrapedPermits(options?: {
  days?: number;
  county?: CountySourceId | 'all';
}): {
  cutoffDate: string;
  lookbackDays: number;
  permits: ScrapedPermit[];
} {
  const lookbackDays = clampLookbackDays(options?.days ?? config.lookbackDays);
  const cutoffDate = getCutoffDateYmd(lookbackDays);
  const countyFilter =
    options?.county && options.county !== 'all' && VALID_COUNTIES.includes(options.county)
      ? options.county
      : null;

  const list = Array.from(permitsById.values())
    .filter((p) => p.issuedDate >= cutoffDate && (!countyFilter || p.countyId === countyFilter))
    .map((p) => ({ ...p, daysAgo: computeDaysAgo(p.issuedDate) }))
    .sort((a, b) => {
      if (b.issuedDate !== a.issuedDate) return b.issuedDate.localeCompare(a.issuedDate);
      return b.estimatedValue - a.estimatedValue;
    });

  return { cutoffDate, lookbackDays, permits: list };
}

export function updateScraperConfig(patch: {
  autoRunEnabled?: boolean;
  lookbackDays?: number;
  counties?: CountySourceId[];
}): ScraperConfig {
  if (typeof patch.autoRunEnabled === 'boolean') {
    config = { ...config, autoRunEnabled: patch.autoRunEnabled };
  }
  if (patch.lookbackDays !== undefined) {
    config = { ...config, lookbackDays: clampLookbackDays(patch.lookbackDays) };
  }
  if (patch.counties !== undefined) {
    config = { ...config, counties: sanitizeCounties(patch.counties) };
  }
  rescheduleMidnightTimer();
  return { ...config };
}

export function getScraperStatus(): ScraperStatus {
  const lastRun = recentRuns[0] || null;
  const sevenDayCutoff = getCutoffDateYmd(config.lookbackDays);
  const cachedPermitCount = Array.from(permitsById.values()).filter(
    (p) => p.issuedDate >= sevenDayCutoff
  ).length;
  return {
    config: { ...config },
    isRunning,
    nextRunAt: config.autoRunEnabled ? nextRunAt : null,
    lastRunAt: lastRun?.completedAt || null,
    lastRun,
    cachedPermitCount,
    recentRuns: recentRuns.slice(0, 10),
    sources: VALID_COUNTIES.map((id) => ({
      id,
      name: COUNTY_META[id].name,
      portalUrl: COUNTY_META[id].portalUrl,
      coverage: COUNTY_META[id].coverage,
    })),
  };
}

function rescheduleMidnightTimer(): void {
  if (midnightTimer) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }
  if (!config.autoRunEnabled) {
    nextRunAt = null;
    return;
  }
  const { delayMs, nextIso } = msUntilNextMidnightEastern();
  nextRunAt = nextIso;
  midnightTimer = setTimeout(() => {
    void (async () => {
      try {
        console.log(
          `[PermitScraper] Running scheduled midnight ET county re-roof scrape (past ${config.lookbackDays} days)...`
        );
        const run = await runPermitScrape({
          trigger: 'scheduled_midnight',
          lookbackDays: config.lookbackDays,
          counties: config.counties,
        });
        console.log(
          `[PermitScraper] Midnight scrape complete: ${run.totalUniquePermits} permits (${run.newPermitsAdded} new).`
        );
      } catch (err) {
        console.error(
          '[PermitScraper] Midnight scrape failed:',
          err instanceof Error ? err.message : err
        );
      } finally {
        rescheduleMidnightTimer();
      }
    })();
  }, delayMs);
  if (typeof midnightTimer.unref === 'function') midnightTimer.unref();
}

export function startPermitScraperScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  rescheduleMidnightTimer();
  console.log(
    `[PermitScraper] Scheduler armed for 12:00 AM ET (next run: ${nextRunAt || 'paused'}).`
  );

  // Non-blocking startup warm-up so users see live 7-day county permits immediately
  startupTimer = setTimeout(() => {
    void (async () => {
      try {
        const run = await runPermitScrape({
          trigger: 'startup',
          lookbackDays: config.lookbackDays,
          counties: config.counties,
        });
        console.log(
          `[PermitScraper] Initial 7-day warm-up fetched ${run.totalUniquePermits} live Florida re-roof permits.`
        );
      } catch (err) {
        console.error(
          '[PermitScraper] Startup warm-up error:',
          err instanceof Error ? err.message : err
        );
      }
    })();
  }, 2500);
  if (typeof startupTimer.unref === 'function') startupTimer.unref();
}
