import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { NewContactInput } from './db';
import type { Contact } from '../types';

export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const SPREADSHEET_ACCEPT =
  '.csv,.tsv,.txt,.xlsx,.xls,.xlsm,.ods,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

export interface ParsedSheet {
  name: string;
  headers: string[];
  rows: Array<Record<string, string>>;
}

export interface ParsedSpreadsheet {
  fileName: string;
  fileType: 'excel' | 'csv';
  sheets: ParsedSheet[];
}

export type ColumnMappingKey =
  | 'name'
  | 'firstName'
  | 'lastName'
  | 'phone'
  | 'phoneAlt'
  | 'email'
  | 'address'
  | 'city'
  | 'state'
  | 'zip'
  | 'county'
  | 'notes'
  | 'lat'
  | 'lng';

export type ColumnMapping = Record<ColumnMappingKey, string>;

export const MAPPING_FIELDS: Array<{
  key: ColumnMappingKey;
  label: string;
  required?: boolean;
  hint?: string;
}> = [
  { key: 'phone', label: 'Phone', required: true, hint: 'Primary number to dial' },
  { key: 'phoneAlt', label: 'Alt Phone', hint: 'Fallback if Phone is blank' },
  { key: 'name', label: 'Full Name', hint: 'Overrides First + Last if set' },
  { key: 'firstName', label: 'First Name' },
  { key: 'lastName', label: 'Last Name' },
  { key: 'email', label: 'Email' },
  { key: 'address', label: 'Street Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'zip', label: 'Zip Code' },
  { key: 'county', label: 'County' },
  { key: 'notes', label: 'Notes / Scope' },
  { key: 'lat', label: 'Latitude' },
  { key: 'lng', label: 'Longitude' },
];

const HEADER_ALIASES: Record<ColumnMappingKey, string[]> = {
  phone: [
    'phone',
    'phonenumber',
    'primaryphone',
    'mobile',
    'mobilenumber',
    'cell',
    'cellphone',
    'telephone',
    'tel',
    'phone1',
    'homephone',
    'contactphone',
    'ownerphone',
    'number',
    'dialnumber',
    'directphone',
    'wireless',
  ],
  phoneAlt: [
    'altphone',
    'alternatephone',
    'phone2',
    'secondaryphone',
    'workphone',
    'otherphone',
    'backupphone',
    'mobile2',
    'cell2',
  ],
  name: [
    'name',
    'fullname',
    'homeowner',
    'homeownername',
    'owner',
    'ownername',
    'contact',
    'contactname',
    'customer',
    'customername',
    'leadname',
    'client',
    'clientname',
    'propertyowner',
  ],
  firstName: ['firstname', 'first', 'fname', 'givenname', 'ownerfirst'],
  lastName: ['lastname', 'last', 'lname', 'surname', 'familyname', 'ownerlast'],
  email: ['email', 'emailaddress', 'mail', 'owneremail', 'contactemail', 'primaryemail'],
  address: [
    'address',
    'propertyaddress',
    'street',
    'streetaddress',
    'serviceaddress',
    'siteaddress',
    'mailingaddress',
    'address1',
    'location',
  ],
  city: ['city', 'town', 'municipality', 'propertycity'],
  state: ['state', 'st', 'province', 'propertystate'],
  zip: ['zip', 'zipcode', 'postal', 'postalcode', 'propertyzip'],
  county: ['county', 'parish', 'region', 'territory'],
  notes: [
    'notes',
    'note',
    'comments',
    'comment',
    'description',
    'scope',
    'damage',
    'issue',
    'reason',
    'roofage',
    'trade',
    'details',
    'leadsource',
  ],
  lat: ['lat', 'latitude'],
  lng: ['lng', 'lon', 'long', 'longitude'],
};

function normHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function cleanCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u0000/g, '')
    .trim();
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

export function suggestListNameFromFile(fileName: string): string {
  return fileName
    .replace(/\.(xlsx|xls|xlsm|ods|csv|tsv|txt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function detectFileType(fileName: string): 'excel' | 'csv' {
  return /\.(xlsx|xls|xlsm|ods)$/i.test(fileName) ? 'excel' : 'csv';
}

function normalizeSheetRows(rawRows: Array<Record<string, unknown>>): ParsedSheet | null {
  const headerSet = new Set<string>();
  const rows: Array<Record<string, string>> = [];

  for (const raw of rawRows) {
    if (!raw || typeof raw !== 'object') continue;
    const normalized: Record<string, string> = {};
    let hasValue = false;

    for (const [k, v] of Object.entries(raw)) {
      const key = k.trim();
      if (!key || /^__parsed_extra$/i.test(key)) continue;
      const str = cleanCell(v);
      normalized[key] = str;
      headerSet.add(key);
      if (str.length > 0) hasValue = true;
    }

    if (hasValue) rows.push(normalized);
  }

  const headers = Array.from(headerSet);
  if (headers.length === 0) return null;

  return { name: 'Sheet1', headers, rows };
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('File is too large. Please upload an Excel or CSV file under 10 MB.');
  }

  const fileType = detectFileType(file.name);

  if (fileType === 'csv') {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(file, {
        header: true,
        skipEmptyLines: 'greedy',
        transformHeader: (h) => h.replace(/^\uFEFF/, '').trim(),
        complete: (results) => {
          const sheet = normalizeSheetRows(results.data || []);
          if (!sheet || sheet.rows.length === 0) {
            reject(new Error('No data rows found in this CSV file.'));
            return;
          }
          resolve({
            fileName: file.name,
            fileType: 'csv',
            sheets: [{ ...sheet, name: 'CSV' }],
          });
        },
        error: (err) => reject(new Error(err.message || 'Could not parse CSV file.')),
      });
    });
  }

  // Excel (.xlsx, .xls, .xlsm, .ods)
  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', raw: false, cellDates: true });
  } catch {
    throw new Error('Could not read Excel workbook. Make sure the file is not password-protected or corrupted.');
  }

  const sheets: ParsedSheet[] = [];
  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: '',
      raw: false,
    });
    const normalized = normalizeSheetRows(rawRows);
    if (normalized && normalized.rows.length > 0) {
      sheets.push({ ...normalized, name: sheetName });
    }
  }

  if (sheets.length === 0) {
    throw new Error('No populated worksheets found in this Excel file.');
  }

  return {
    fileName: file.name,
    fileType: 'excel',
    sheets,
  };
}

export function autoMapColumns(headers: string[]): ColumnMapping {
  const empty: ColumnMapping = {
    name: '',
    firstName: '',
    lastName: '',
    phone: '',
    phoneAlt: '',
    email: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    county: '',
    notes: '',
    lat: '',
    lng: '',
  };

  const usedHeaders = new Set<string>();
  const normalizedPairs = headers.map((h) => ({ raw: h, norm: normHeader(h) }));

  // Pass 1: exact normalized alias match
  for (const field of MAPPING_FIELDS) {
    const aliases = HEADER_ALIASES[field.key];
    for (const alias of aliases) {
      const hit = normalizedPairs.find((p) => !usedHeaders.has(p.raw) && p.norm === alias);
      if (hit) {
        empty[field.key] = hit.raw;
        usedHeaders.add(hit.raw);
        break;
      }
    }
  }

  // Pass 2: fuzzy substring fallback for key fields not yet mapped
  for (const field of MAPPING_FIELDS) {
    if (empty[field.key]) continue;
    const aliases = HEADER_ALIASES[field.key];
    const hit = normalizedPairs.find(
      (p) =>
        !usedHeaders.has(p.raw) &&
        aliases.some((alias) => alias.length >= 4 && p.norm.includes(alias))
    );
    if (hit) {
      empty[field.key] = hit.raw;
      usedHeaders.add(hit.raw);
    }
  }

  return empty;
}

export interface MappedContactsResult {
  contacts: NewContactInput[];
  totalRows: number;
  skippedNoPhone: number;
  duplicatesSkipped: number;
  truncated: number;
}

export function buildContactsFromSheet(
  rows: Array<Record<string, string>>,
  mapping: ColumnMapping,
  options?: { deduplicate?: boolean; maxRows?: number }
): MappedContactsResult {
  const deduplicate = options?.deduplicate !== false;
  const maxRows = options?.maxRows ?? MAX_IMPORT_ROWS;

  const seenPhones = new Set<string>();
  const contacts: NewContactInput[] = [];
  let skippedNoPhone = 0;
  let duplicatesSkipped = 0;

  for (const row of rows) {
    const primaryPhone = mapping.phone ? row[mapping.phone] || '' : '';
    const altPhone = mapping.phoneAlt ? row[mapping.phoneAlt] || '' : '';
    const phone = primaryPhone.trim() || altPhone.trim();
    const digits = normalizePhoneDigits(phone);

    if (digits.length < 7 && phone.replace(/\D/g, '').length < 3) {
      skippedNoPhone += 1;
      continue;
    }

    if (deduplicate && digits.length >= 7) {
      if (seenPhones.has(digits)) {
        duplicatesSkipped += 1;
        continue;
      }
      seenPhones.add(digits);
    }

    const explicitName = mapping.name ? (row[mapping.name] || '').trim() : '';
    const first = mapping.firstName ? (row[mapping.firstName] || '').trim() : '';
    const last = mapping.lastName ? (row[mapping.lastName] || '').trim() : '';
    const name = (explicitName || [first, last].filter(Boolean).join(' ') || 'Homeowner').slice(
      0,
      160
    );

    const email = (mapping.email ? row[mapping.email] || '' : '').trim().slice(0, 200);
    const street = (mapping.address ? row[mapping.address] || '' : '').trim();
    const city = (mapping.city ? row[mapping.city] || '' : '').trim();
    const state = (mapping.state ? row[mapping.state] || '' : '').trim();
    const zip = (mapping.zip ? row[mapping.zip] || '' : '').trim();
    const address = [street, city, [state, zip].filter(Boolean).join(' ')]
      .filter(Boolean)
      .join(', ')
      .slice(0, 300);

    const rawNotes = (mapping.notes ? row[mapping.notes] || '' : '').trim();
    const county = (mapping.county ? row[mapping.county] || '' : '').trim();
    const noteParts = [
      county ? `County: ${county}` : '',
      primaryPhone.trim() && altPhone.trim() && altPhone.trim() !== primaryPhone.trim()
        ? `Alt phone: ${altPhone.trim()}`
        : '',
      rawNotes,
    ].filter(Boolean);
    const notes = noteParts.join(' · ').slice(0, 3000);

    const rawLat = mapping.lat ? Number(row[mapping.lat]) : NaN;
    const rawLng = mapping.lng ? Number(row[mapping.lng]) : NaN;
    const hasCoords =
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      Math.abs(rawLat) <= 90 &&
      Math.abs(rawLng) <= 180 &&
      !(rawLat === 0 && rawLng === 0);

    contacts.push({
      name,
      phone: phone.slice(0, 40),
      email,
      address,
      notes,
      ...(hasCoords ? { lat: rawLat, lng: rawLng } : {}),
    });
  }

  const truncated = Math.max(0, contacts.length - maxRows);
  return {
    contacts: contacts.slice(0, maxRows),
    totalRows: rows.length,
    skippedNoPhone,
    duplicatesSkipped,
    truncated,
  };
}

const TEMPLATE_ROWS = [
  {
    Name: 'Sarah Jenkins',
    Phone: '(407) 555-0148',
    'Alt Phone': '(407) 555-0199',
    Email: 'sarah.jenkins@example.com',
    Address: '1420 Magnolia Ave',
    City: 'Orlando',
    State: 'FL',
    Zip: '32804',
    County: 'Orange',
    Notes: 'Roof leak near chimney — request interior inspection',
  },
  {
    Name: 'David Morales',
    Phone: '(386) 555-0182',
    'Alt Phone': '',
    Email: 'dmorales@example.com',
    Address: '815 Ocean Shore Blvd',
    City: 'Daytona Beach',
    State: 'FL',
    Zip: '32118',
    County: 'Volusia',
    Notes: 'Water mitigation follow-up after heavy rain',
  },
  {
    Name: 'Rachel Nguyen',
    Phone: '(407) 555-0133',
    'Alt Phone': '',
    Email: 'rachel.n@example.com',
    Address: '2940 Lake Mary Blvd',
    City: 'Lake Mary',
    State: 'FL',
    Zip: '32746',
    County: 'Seminole',
    Notes: 'Flooding in ground-floor bonus room',
  },
];

export function downloadCallingListTemplate(format: 'xlsx' | 'csv'): void {
  if (format === 'csv') {
    const csv = Papa.unparse(TEMPLATE_ROWS);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'renova-calling-list-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return;
  }

  const ws = XLSX.utils.json_to_sheet(TEMPLATE_ROWS);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 26 },
    { wch: 24 },
    { wch: 15 },
    { wch: 8 },
    { wch: 10 },
    { wch: 12 },
    { wch: 40 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Calling List');
  XLSX.writeFile(wb, 'renova-calling-list-template.xlsx');
}

export function exportContactsToExcel(listName: string, contacts: Contact[]): void {
  const rows = contacts.map((c) => ({
    Name: c.name,
    Phone: c.phone,
    Email: c.email,
    Address: c.address,
    Status: c.status,
    Outcome: c.outcome,
    Attempts: c.attempts,
    Callback: c.callbackAt,
    Appointment: c.appointmentAt,
    Notes: c.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Calling List');
  const safeName = listName.replace(/[^\w-]+/g, '-') || 'calling-list';
  XLSX.writeFile(wb, `${safeName}.xlsx`);
}
