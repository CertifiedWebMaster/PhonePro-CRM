import type { TradeId } from './lib/trades';
export type { TradeId };

export type UserRole = 'admin' | 'agent';

export type ContactStatus = 'pending' | 'in_progress' | 'callback' | 'completed';

export type CallStatus =
  | 'dialing'
  | 'ringing'
  | 'in_progress'
  | 'completed'
  | 'no_answer'
  | 'busy'
  | 'skipped';

export type OutcomeKey =
  | 'interested'
  | 'appointment'
  | 'not_interested'
  | 'voicemail'
  | 'no_answer'
  | 'busy'
  | 'wrong_number'
  | 'callback'
  | 'do_not_call';

export type LeadStatus = 'new' | 'contacted' | 'callback' | 'appointment' | 'won' | 'lost';

export type AiProviderStyle = 'gemini_conversational' | 'gemini_concise';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  photoUrl?: string;
  role: UserRole;
  suspended: boolean;
  commissionRate?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type AgentAvailabilityStatus =
  | 'available'
  | 'ringing'
  | 'on_call'
  | 'wrap_up'
  | 'break'
  | 'offline';

export interface AgentPresence {
  uid: string;
  name: string;
  role: UserRole;
  status: AgentAvailabilityStatus;
  activeCallId: string;
  activeContactName: string;
  activePhone: string;
  activeListName: string;
  activeLineCount: number;
  dialMode: '' | 'predictive' | 'progressive' | 'preview';
  updatedAt?: string;
}

export const AGENT_STATUS_META: Record<
  AgentAvailabilityStatus,
  { label: string; textCls: string; bgCls: string; dotColor: string }
> = {
  available: {
    label: 'Available',
    textCls: 'text-emerald-500',
    bgCls: 'bg-emerald-500/12 border-emerald-500/35',
    dotColor: '#10B981',
  },
  ringing: {
    label: 'Ringing',
    textCls: 'text-amber-500',
    bgCls: 'bg-amber-500/12 border-amber-500/35',
    dotColor: '#F59E0B',
  },
  on_call: {
    label: 'On Call',
    textCls: 'text-[#8BF000]',
    bgCls: 'bg-[#8BF000]/12 border-[#8BF000]/40',
    dotColor: '#8BF000',
  },
  wrap_up: {
    label: 'Wrap-Up',
    textCls: 'text-sky-500',
    bgCls: 'bg-sky-500/12 border-sky-500/35',
    dotColor: '#0EA5E9',
  },
  break: {
    label: 'On Break',
    textCls: 'text-orange-500',
    bgCls: 'bg-orange-500/12 border-orange-500/35',
    dotColor: '#F97316',
  },
  offline: {
    label: 'Offline',
    textCls: 'text-[var(--text-muted)]',
    bgCls: 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]',
    dotColor: '#64748B',
  },
};

export interface DialList {
  id: string;
  name: string;
  fileName: string;
  createdBy: string;
  createdByName: string;
  assignedTo: string[];
  totalCount: number;
  pendingCount: number;
  inProgressCount: number;
  callbackCount: number;
  completedCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export type RoofCondition =
  | 'excellent'
  | 'good'
  | 'fair'
  | 'aging'
  | 'worn'
  | 'storm_damage'
  | 'needs_replacement';

export interface PropertySaleRecord {
  date: string;
  price: number;
  seller: string;
  buyer: string;
  deedType: string;
}

export interface PropertyDetails {
  // Identity & Location
  propertyName?: string;
  parcelId?: string;
  county?: string;
  subdivision?: string;
  propertyType?: string;
  zoning?: string;

  // Valuation & Purchase History
  assessedValue?: number;
  marketValueNow?: number;
  purchaseDate?: string;
  purchasedFrom?: string;
  purchasePrice?: number;
  estimatedEquity?: number;
  mortgageBalance?: number;
  mortgageLender?: string;
  annualTaxes?: number;
  homesteadExempt?: boolean;
  saleHistory?: PropertySaleRecord[];

  // Roof & Re-Roof Intelligence
  roofCondition?: RoofCondition;
  roofMaterial?: string;
  roofAgeYears?: number;
  lastReroofDate?: string;
  lastReroofPermit?: string;
  roofSqft?: number;
  roofSquares?: number;
  roofPitch?: string;
  estimatedReroofCost?: number;
  stormExposure?: string;
  hailWindHistory?: string;
  visibleRoofNotes?: string;

  // Building & Lot Specifications
  yearBuilt?: number;
  livingSqft?: number;
  lotSizeSqft?: number;
  bedrooms?: number;
  bathrooms?: number;
  stories?: number;
  constructionType?: string;
  garage?: string;
  pool?: boolean;
  solarPanels?: boolean;
  floodZone?: string;
  hoaName?: string;
  hoaFeeMonthly?: number;

  // Insurance & Owner Profile
  insuranceCarrier?: string;
  insuranceRenewalMonth?: string;
  ownerOccupied?: boolean;
  lengthOfOwnershipYears?: number;
  secondaryPhone?: string;
}

export const ROOF_CONDITION_META: Record<
  RoofCondition,
  { label: string; textCls: string; bgCls: string; dotColor: string }
> = {
  excellent: {
    label: 'Excellent (0–4 yrs)',
    textCls: 'text-emerald-400',
    bgCls: 'bg-emerald-500/15 border-emerald-500/35',
    dotColor: '#10B981',
  },
  good: {
    label: 'Good (5–8 yrs)',
    textCls: 'text-teal-400',
    bgCls: 'bg-teal-500/15 border-teal-500/35',
    dotColor: '#14B8A6',
  },
  fair: {
    label: 'Fair (8–12 yrs)',
    textCls: 'text-sky-400',
    bgCls: 'bg-sky-500/15 border-sky-500/35',
    dotColor: '#38BDF8',
  },
  aging: {
    label: 'Aging (12–16 yrs)',
    textCls: 'text-amber-400',
    bgCls: 'bg-amber-500/15 border-amber-500/35',
    dotColor: '#F59E0B',
  },
  worn: {
    label: 'Worn / Granule Loss',
    textCls: 'text-orange-400',
    bgCls: 'bg-orange-500/15 border-orange-500/35',
    dotColor: '#F97316',
  },
  storm_damage: {
    label: 'Storm / Wind Damage',
    textCls: 'text-rose-400',
    bgCls: 'bg-rose-500/15 border-rose-500/40',
    dotColor: '#F43F5E',
  },
  needs_replacement: {
    label: 'Needs Re-Roof Now',
    textCls: 'text-red-400',
    bgCls: 'bg-red-500/15 border-red-500/45',
    dotColor: '#EF4444',
  },
};

export interface Contact {
  id: string;
  listId: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  property?: PropertyDetails;
  status: ContactStatus;
  outcome: string;
  notes: string;
  callbackAt: string;
  appointmentAt: string;
  attempts: number;
  claimedBy: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CallLog {
  id: string;
  listId: string;
  listName: string;
  contactId: string;
  contactName: string;
  to: string;
  from: string;
  agentId: string;
  agentName: string;
  status: CallStatus;
  duration: number;
  outcome: string;
  notes: string;
  callbackAt: string;
  appointmentAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Lead {
  id: string;
  contactId: string;
  listId: string;
  listName: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  property?: PropertyDetails;
  status: LeadStatus;
  outcome: string;
  notes: string;
  callbackAt: string;
  appointmentAt: string;
  agentId: string;
  agentName: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Attachment {
  id: string;
  contactId: string;
  fileName: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  uploadedBy: string;
  uploadedByName: string;
  createdAt?: string;
}

export interface ComplianceSettings {
  callingHoursStart: string;
  callingHoursEnd: string;
  enforceDnc: boolean;
  requireRecordingConsent: boolean;
  smsOptOutFooter: boolean;
}

export interface WorkspaceSetting {
  aiProvider: AiProviderStyle;
  defaultCallerId: string;
  callerIds: string[];
  tradeId?: TradeId;
  companyName?: string;
  compliance?: ComplianceSettings;
  updatedBy: string;
  updatedAt?: string;
}

export type EstimateStatus = 'draft' | 'sent' | 'viewed' | 'signed' | 'declined';

export interface EstimateLineItem {
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface Estimate {
  id: string;
  leadId: string;
  leadName: string;
  address: string;
  tradeId: TradeId;
  title: string;
  lineItems: EstimateLineItem[];
  subtotal: number;
  taxRate: number;
  total: number;
  depositAmount: number;
  depositPaid: boolean;
  status: EstimateStatus;
  signedBy: string;
  signedAt: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt?: string;
  updatedAt?: string;
}

export type JobStage = 'scheduled' | 'in_progress' | 'inspection' | 'completed' | 'invoiced';
export type JobPaymentStatus = 'unpaid' | 'deposit_paid' | 'paid';

export interface Job {
  id: string;
  leadId: string;
  estimateId: string;
  customerName: string;
  address: string;
  tradeId: TradeId;
  title: string;
  stage: JobStage;
  scheduledDate: string;
  assignedToName: string;
  crewNotes: string;
  jobValue: number;
  commissionRate: number;
  commissionAmount: number;
  paymentStatus: JobPaymentStatus;
  progressPct: number;
  createdBy: string;
  createdByName: string;
  createdAt?: string;
  updatedAt?: string;
}

export const ESTIMATE_STATUS_META: Record<
  EstimateStatus,
  { label: string; textCls: string; dotColor: string }
> = {
  draft: { label: 'Draft', textCls: 'text-slate-400', dotColor: '#94A3B8' },
  sent: { label: 'Sent', textCls: 'text-sky-400', dotColor: '#38BDF8' },
  viewed: { label: 'Viewed', textCls: 'text-amber-400', dotColor: '#F59E0B' },
  signed: { label: 'Signed', textCls: 'text-[#8BF000]', dotColor: '#8BF000' },
  declined: { label: 'Declined', textCls: 'text-rose-400', dotColor: '#F43F5E' },
};

export const JOB_STAGE_META: Record<
  JobStage,
  { label: string; textCls: string; dotColor: string }
> = {
  scheduled: { label: 'Scheduled', textCls: 'text-sky-400', dotColor: '#38BDF8' },
  in_progress: { label: 'In Progress', textCls: 'text-amber-400', dotColor: '#F59E0B' },
  inspection: { label: 'Inspection / QC', textCls: 'text-teal-400', dotColor: '#2DD4BF' },
  completed: { label: 'Completed', textCls: 'text-[#8BF000]', dotColor: '#8BF000' },
  invoiced: { label: 'Invoiced & Paid', textCls: 'text-emerald-400', dotColor: '#10B981' },
};

export type SmsAudienceFilter = 'all' | 'pending' | 'callback' | 'no_answer' | 'leads_only';
export type SmsDeliveryMode = 'twilio_live' | 'simulated';
export type SmsMessageStatus = 'queued' | 'sent' | 'simulated' | 'failed' | 'skipped_dnc';
export type SmsTemplateCategory =
  | 'storm_alert'
  | 'follow_up'
  | 'appointment_reminder'
  | 're_engagement';

export interface SmsCampaign {
  id: string;
  name: string;
  listId: string;
  listName: string;
  audienceFilter: SmsAudienceFilter;
  fromNumber: string;
  messageTemplate: string;
  deliveryMode: SmsDeliveryMode;
  status: 'sending' | 'completed';
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  skippedDncCount: number;
  createdBy: string;
  createdByName: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SmsMessage {
  id: string;
  campaignId: string;
  contactId: string;
  contactName: string;
  to: string;
  body: string;
  status: SmsMessageStatus;
  providerSid: string;
  errorMessage: string;
  createdBy: string;
  createdAt?: string;
}

export interface SmsTemplate {
  id: string;
  name: string;
  category: SmsTemplateCategory;
  body: string;
  createdBy: string;
  createdByName: string;
  createdAt?: string;
  updatedAt?: string;
}

export const SMS_AUDIENCE_LABELS: Record<SmsAudienceFilter, string> = {
  all: 'All eligible contacts',
  pending: 'Pending (not yet called)',
  no_answer: 'No answer & voicemail',
  callback: 'Callbacks scheduled',
  leads_only: 'Active leads pipeline',
};

export const SMS_CATEGORY_LABELS: Record<SmsTemplateCategory, string> = {
  storm_alert: 'Storm alert',
  follow_up: 'Missed call follow-up',
  appointment_reminder: 'Inspection reminder',
  re_engagement: 'Re-engagement',
};

export interface DispositionDraft {
  outcome: OutcomeKey | '';
  notes: string;
  callbackAt: string;
  appointmentAt: string;
}

export interface QualificationChecks {
  roof: boolean;
  insurance: boolean;
  both: boolean;
  sole: boolean;
  datetime: boolean;
  verified: boolean;
}

export const EMPTY_CHECKS: QualificationChecks = {
  roof: false,
  insurance: false,
  both: false,
  sole: false,
  datetime: false,
  verified: false,
};

export const EMPTY_DISPO: DispositionDraft = {
  outcome: '',
  notes: '',
  callbackAt: '',
  appointmentAt: '',
};

export const QUALIFICATION_ITEMS: Array<[keyof QualificationChecks, string]> = [
  ['roof', 'Roof confirmed to be 8+ years old'],
  ['insurance', 'Active homeowners insurance confirmed'],
  ['both', 'Both homeowners will be present, if applicable'],
  ['sole', 'Otherwise, sole decision-maker will be present'],
  ['datetime', 'Appointment date and time confirmed'],
  ['verified', "Homeowner's name, address, and phone number verified"],
];

export function isLeadQualified(c: QualificationChecks): boolean {
  return Boolean(c.roof && c.insurance && (c.both || c.sole));
}

export interface OutcomeMeta {
  key: OutcomeKey;
  label: string;
  textCls: string;
  activeCls: string;
}

export const OUTCOMES: OutcomeMeta[] = [
  {
    key: 'interested',
    label: 'Interested',
    textCls: 'text-emerald-400',
    activeCls: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/45',
  },
  {
    key: 'appointment',
    label: 'Appointment set',
    textCls: 'text-amber-400',
    activeCls: 'bg-amber-500/15 text-amber-200 border-amber-500/45',
  },
  {
    key: 'callback',
    label: 'Callback',
    textCls: 'text-sky-400',
    activeCls: 'bg-sky-500/15 text-sky-200 border-sky-500/45',
  },
  {
    key: 'voicemail',
    label: 'Voicemail',
    textCls: 'text-indigo-300',
    activeCls: 'bg-indigo-500/15 text-indigo-200 border-indigo-500/45',
  },
  {
    key: 'no_answer',
    label: 'No answer',
    textCls: 'text-amber-300',
    activeCls: 'bg-amber-500/10 text-amber-200 border-amber-400/35',
  },
  {
    key: 'busy',
    label: 'Busy',
    textCls: 'text-yellow-300',
    activeCls: 'bg-yellow-500/15 text-yellow-200 border-yellow-500/40',
  },
  {
    key: 'not_interested',
    label: 'Not interested',
    textCls: 'text-rose-400',
    activeCls: 'bg-rose-500/15 text-rose-200 border-rose-500/45',
  },
  {
    key: 'wrong_number',
    label: 'Wrong number',
    textCls: 'text-slate-400',
    activeCls: 'bg-slate-500/20 text-slate-200 border-slate-500/40',
  },
  {
    key: 'do_not_call',
    label: 'Do not call',
    textCls: 'text-red-400',
    activeCls: 'bg-red-500/20 text-red-200 border-red-500/50',
  },
];

export const LEAD_STATUS_META: Record<LeadStatus, { label: string; textCls: string }> = {
  new: { label: 'New', textCls: 'text-emerald-400' },
  contacted: { label: 'Contacted', textCls: 'text-sky-400' },
  callback: { label: 'Call back', textCls: 'text-cyan-400' },
  appointment: { label: 'Appointment set', textCls: 'text-amber-400' },
  won: { label: 'Won', textCls: 'text-indigo-300' },
  lost: { label: 'Lost', textCls: 'text-slate-400' },
};

export const CONTACT_STATUS_META: Record<ContactStatus, { label: string; textCls: string }> = {
  pending: { label: 'Pending', textCls: 'text-slate-300' },
  in_progress: { label: 'In progress', textCls: 'text-emerald-400' },
  callback: { label: 'Callback', textCls: 'text-sky-400' },
  completed: { label: 'Completed', textCls: 'text-slate-400' },
};

export function fmtDur(seconds = 0): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function toLocalInput(iso?: string): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localNowString(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())} (${d.toLocaleDateString([], { weekday: 'long' })})`;
}

export function fmtCurrency(amount?: number | null): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function fmtShortDate(iso?: string): string {
  if (!iso) return '—';
  // Parse YYYY-MM-DD safely without UTC day shift
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export type ScrapedCountyId = 'miami-dade' | 'orlando' | 'volusia' | 'seminole';

export interface ScrapedPermitRecord {
  id: string;
  countyId: ScrapedCountyId;
  countyName: string;
  permitNumber: string;
  issuedDate: string;
  propertyAddress: string;
  city: string;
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
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}


