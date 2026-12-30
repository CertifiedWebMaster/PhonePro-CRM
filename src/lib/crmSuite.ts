import type { Estimate, Job, Lead } from '../types';

export interface PipelineStageDef {
  step: number;
  id: string;
  label: string;
  shortLabel: string;
  phase: 'Acquisition' | 'Inspection & Filing' | 'Adjuster & Approval' | 'Production & Payout';
  color: string;
  targetDays: number;
}

export const SEVENTEEN_STAGES: PipelineStageDef[] = [
  // Phase 1: Acquisition (1-4)
  { step: 1, id: 'new_lead', label: 'New Lead Captured', shortLabel: 'New Lead', phase: 'Acquisition', color: '#38BDF8', targetDays: 1 },
  { step: 2, id: 'contact_attempted', label: 'Contact Attempted', shortLabel: 'Contacted', phase: 'Acquisition', color: '#38BDF8', targetDays: 1 },
  { step: 3, id: 'qualified', label: 'Homeowner Qualified', shortLabel: 'Qualified', phase: 'Acquisition', color: '#0EA5E9', targetDays: 2 },
  { step: 4, id: 'appt_booked', label: 'Inspection Scheduled', shortLabel: 'Insp. Booked', phase: 'Acquisition', color: '#0284C7', targetDays: 2 },

  // Phase 2: Inspection & Filing (5-9)
  { step: 5, id: 'inspection_complete', label: 'Roof Inspection Complete', shortLabel: 'Inspected', phase: 'Inspection & Filing', color: '#22C55E', targetDays: 2 },
  { step: 6, id: 'photo_report', label: 'Photo & Damage Report', shortLabel: 'Photo Report', phase: 'Inspection & Filing', color: '#16A34A', targetDays: 1 },
  { step: 7, id: 'contingency_signed', label: 'Contingency Signed', shortLabel: 'Contingency', phase: 'Inspection & Filing', color: '#15803D', targetDays: 2 },
  { step: 8, id: 'claim_filed', label: 'Insurance Claim Filed', shortLabel: 'Claim Filed', phase: 'Inspection & Filing', color: '#10B981', targetDays: 1 },
  { step: 9, id: 'claim_number_issued', label: 'Claim # Issued', shortLabel: 'Claim # Issued', phase: 'Inspection & Filing', color: '#059669', targetDays: 3 },

  // Phase 3: Adjuster & Approval (10-13)
  { step: 10, id: 'adjuster_meeting', label: 'Adjuster Meeting Set', shortLabel: 'Adjuster Set', phase: 'Adjuster & Approval', color: '#F59E0B', targetDays: 4 },
  { step: 11, id: 'adjuster_met', label: 'Adjuster Walk Complete', shortLabel: 'Adjuster Met', phase: 'Adjuster & Approval', color: '#D97706', targetDays: 2 },
  { step: 12, id: 'supplement_review', label: 'Scope & Supplement Review', shortLabel: 'Supplement', phase: 'Adjuster & Approval', color: '#A855F7', targetDays: 7 },
  { step: 13, id: 'claim_approved', label: 'Claim Approved', shortLabel: 'Approved', phase: 'Adjuster & Approval', color: '#9333EA', targetDays: 5 },

  // Phase 4: Production & Payout (14-17)
  { step: 14, id: 'contract_deposit', label: 'Contract & Deductible / Deposit', shortLabel: 'Deposit In', phase: 'Production & Payout', color: '#8BF000', targetDays: 3 },
  { step: 15, id: 'materials_ordered', label: 'Permit & Materials Ordered', shortLabel: 'Materials', phase: 'Production & Payout', color: '#7AD100', targetDays: 5 },
  { step: 16, id: 'install_in_progress', label: 'Installation & Final QC', shortLabel: 'Installation', phase: 'Production & Payout', color: '#65B300', targetDays: 4 },
  { step: 17, id: 'paid_closed', label: 'Invoiced, Paid & Closed', shortLabel: 'Paid & Closed', phase: 'Production & Payout', color: '#10B981', targetDays: 5 },
];

export const PIPELINE_PHASES: PipelineStageDef['phase'][] = [
  'Acquisition',
  'Inspection & Filing',
  'Adjuster & Approval',
  'Production & Payout',
];

export interface TrackerRecord {
  id: string;
  code: string;
  name: string;
  phone: string;
  address: string;
  county: string;
  carrier: string;
  stageStep: number;
  repName: string;
  estValue: number;
  roofCondition: string;
  updatedLabel: string;
  isLive: boolean;
  leadId?: string;
}

export const SHOWCASE_TRACKER_RECORDS: TrackerRecord[] = [
  { id: 'trk_1', code: '#10482', name: 'John Smith', phone: '(772) 555-0148', address: '7807 Santana Ave, Fort Pierce, FL', county: 'St. Lucie', carrier: 'State Farm', stageStep: 10, repName: 'Alex Martinez', estValue: 24800, roofCondition: 'Storm Damage', updatedLabel: '2h ago', isLive: false },
  { id: 'trk_2', code: '#10485', name: 'Maria Gonzalez', phone: '(772) 555-0192', address: '4321 Palm Dr, Vero Beach, FL', county: 'Indian River', carrier: 'Citizens', stageStep: 8, repName: 'Sarah Johnson', estValue: 19600, roofCondition: 'Wind Lift', updatedLabel: '3h ago', isLive: false },
  { id: 'trk_3', code: '#10491', name: 'Robert & Linda Callahan', phone: '(813) 555-0142', address: '4120 W Bay to Bay Blvd, Tampa, FL', county: 'Hillsborough', carrier: 'Allstate', stageStep: 13, repName: 'Alex Martinez', estValue: 31200, roofCondition: 'Storm Damage', updatedLabel: '5h ago', isLive: false },
  { id: 'trk_4', code: '#10494', name: 'Kenneth Hargrove', phone: '(727) 555-0136', address: '1540 Snell Isle Blvd NE, St. Pete, FL', county: 'Pinellas', carrier: 'Citizens', stageStep: 15, repName: 'Mike Davis', estValue: 48500, roofCondition: 'Needs Re-Roof', updatedLabel: '1d ago', isLive: false },
  { id: 'trk_5', code: '#10497', name: 'Patricia Henderson', phone: '(407) 555-0164', address: '925 E Marks St, Orlando, FL', county: 'Orange', carrier: 'Progressive', stageStep: 4, repName: 'Jessica Wilson', estValue: 22400, roofCondition: 'Aging Shingle', updatedLabel: '1d ago', isLive: false },
  { id: 'trk_6', code: '#10501', name: 'Denise Morales', phone: '(813) 555-0178', address: '2814 N Boulevard, Tampa, FL', county: 'Hillsborough', carrier: 'Universal', stageStep: 6, repName: 'Sarah Johnson', estValue: 17400, roofCondition: 'Worn Tabs', updatedLabel: '1d ago', isLive: false },
  { id: 'trk_7', code: '#10504', name: 'David & Carla Reyes', phone: '(561) 555-0117', address: '11820 Palm Beach Blvd, West Palm, FL', county: 'Palm Beach', carrier: 'State Farm', stageStep: 14, repName: 'Alex Martinez', estValue: 34900, roofCondition: 'Hail Bruising', updatedLabel: '2d ago', isLive: false },
  { id: 'trk_8', code: '#10508', name: 'Gregory Brooks', phone: '(321) 555-0169', address: '604 Brevard Ave, Cocoa, FL', county: 'Brevard', carrier: 'Allstate', stageStep: 12, repName: 'Mike Davis', estValue: 26300, roofCondition: 'Storm Damage', updatedLabel: '2d ago', isLive: false },
  { id: 'trk_9', code: '#10511', name: 'Angela & Tom Navarro', phone: '(772) 555-0124', address: '980 Pine Tree Ln, Stuart, FL', county: 'Martin', carrier: 'State Farm', stageStep: 17, repName: 'Alex Martinez', estValue: 28700, roofCondition: 'Replaced', updatedLabel: '3d ago', isLive: false },
  { id: 'trk_10', code: '#10516', name: 'Steven Park', phone: '(561) 555-0183', address: '3420 Ocean Breeze Dr, Boca Raton, FL', county: 'Palm Beach', carrier: 'Progressive', stageStep: 11, repName: 'Sarah Johnson', estValue: 39400, roofCondition: 'Tile Cracked', updatedLabel: '3d ago', isLive: false },
  { id: 'trk_11', code: '#10519', name: 'Natalie Ortiz', phone: '(321) 555-0155', address: '2290 Harbor Way, Melbourne, FL', county: 'Brevard', carrier: 'Universal', stageStep: 2, repName: 'Jessica Wilson', estValue: 18900, roofCondition: 'Aging 15 yrs', updatedLabel: '4h ago', isLive: false },
  { id: 'trk_12', code: '#10523', name: 'Brandon Kessler', phone: '(772) 555-0174', address: '6208 Sunrise Ct, Port St. Lucie, FL', county: 'St. Lucie', carrier: 'State Farm', stageStep: 9, repName: 'Mike Davis', estValue: 23100, roofCondition: 'Wind Damage', updatedLabel: '6h ago', isLive: false },
  { id: 'trk_13', code: '#10528', name: 'Melissa Grant', phone: '(561) 555-0133', address: '814 Royal Palm Way, Jupiter, FL', county: 'Palm Beach', carrier: 'Citizens', stageStep: 16, repName: 'Sarah Johnson', estValue: 41200, roofCondition: 'Install Active', updatedLabel: '5h ago', isLive: false },
  { id: 'trk_14', code: '#10531', name: 'Trevor Hayes', phone: '(305) 555-0190', address: '1902 Coral Way, Miami, FL', county: 'Miami-Dade', carrier: 'Allstate', stageStep: 5, repName: 'Jessica Wilson', estValue: 36500, roofCondition: 'Missing Ridge', updatedLabel: '8h ago', isLive: false },
  { id: 'trk_15', code: '#10535', name: 'Hannah Cho', phone: '(407) 555-0129', address: '4815 Lake Eola Ter, Orlando, FL', county: 'Orange', carrier: 'State Farm', stageStep: 1, repName: 'Alex Martinez', estValue: 21800, roofCondition: 'Uninspected', updatedLabel: '1h ago', isLive: false },
  { id: 'trk_16', code: '#10540', name: 'Carlos Mendoza', phone: '(561) 555-0161', address: '712 Flamingo Dr, Delray Beach, FL', county: 'Palm Beach', carrier: 'Progressive', stageStep: 7, repName: 'Mike Davis', estValue: 29400, roofCondition: 'Shingle Lift', updatedLabel: '12h ago', isLive: false },
  { id: 'trk_17', code: '#10544', name: 'Lauren Whitaker', phone: '(772) 555-0144', address: '311 Indian River Dr, Jensen Beach, FL', county: 'Martin', carrier: 'Universal', stageStep: 3, repName: 'Jessica Wilson', estValue: 20500, roofCondition: 'Inspection Due', updatedLabel: '9h ago', isLive: false },
];

export interface CarrierDirectoryItem {
  id: string;
  name: string;
  color: string;
  claimsFiled: number;
  approved: number;
  pending: number;
  denied: number;
  approvalRate: number;
  avgPayout: number;
  avgDaysToDecision: number;
  supplementSuccessPct: number;
  directLine: string;
  claimsPortal: string;
  note: string;
}

export const SHOWCASE_CARRIER_DIRECTORY: CarrierDirectoryItem[] = [
  {
    id: 'car_state_farm',
    name: 'State Farm',
    color: '#EF4444',
    claimsFiled: 48,
    approved: 40,
    pending: 5,
    denied: 3,
    approvalRate: 83,
    avgPayout: 17850,
    avgDaysToDecision: 11,
    supplementSuccessPct: 76,
    directLine: '1-800-732-5246',
    claimsPortal: 'statefarm.com/claims',
    note: 'Fast photo desk approvals when ridge & slope test squares are labeled.',
  },
  {
    id: 'car_allstate',
    name: 'Allstate',
    color: '#38BDF8',
    claimsFiled: 36,
    approved: 27,
    pending: 6,
    denied: 3,
    approvalRate: 75,
    avgPayout: 16200,
    avgDaysToDecision: 14,
    supplementSuccessPct: 68,
    directLine: '1-800-255-7828',
    claimsPortal: 'allstate.com/claims',
    note: 'Requires NOAA wind verification PDF attached at supplement review.',
  },
  {
    id: 'car_citizens',
    name: 'Citizens Property',
    color: '#22C55E',
    claimsFiled: 31,
    approved: 22,
    pending: 6,
    denied: 3,
    approvalRate: 71,
    avgPayout: 16900,
    avgDaysToDecision: 18,
    supplementSuccessPct: 61,
    directLine: '1-866-411-2742',
    claimsPortal: 'citizensfla.com',
    note: 'Strict 25% repair rule documentation; include county permit history.',
  },
  {
    id: 'car_progressive',
    name: 'Progressive',
    color: '#3B82F6',
    claimsFiled: 25,
    approved: 19,
    pending: 4,
    denied: 2,
    approvalRate: 76,
    avgPayout: 15100,
    avgDaysToDecision: 13,
    supplementSuccessPct: 70,
    directLine: '1-800-776-4737',
    claimsPortal: 'progressive.com/claims',
    note: 'Strong responsiveness on code upgrade items (drip edge & ice/water).',
  },
  {
    id: 'car_universal',
    name: 'Universal Property',
    color: '#A855F7',
    claimsFiled: 18,
    approved: 12,
    pending: 4,
    denied: 2,
    approvalRate: 67,
    avgPayout: 14400,
    avgDaysToDecision: 21,
    supplementSuccessPct: 58,
    directLine: '1-800-470-0599',
    claimsPortal: 'universalproperty.com',
    note: 'Escalate desk adjuster packets after 14 days with full shingle ITEL report.',
  },
  {
    id: 'car_tower_hill',
    name: 'Tower Hill Insurance',
    color: '#F59E0B',
    claimsFiled: 14,
    approved: 11,
    pending: 2,
    denied: 1,
    approvalRate: 79,
    avgPayout: 18200,
    avgDaysToDecision: 12,
    supplementSuccessPct: 74,
    directLine: '1-800-342-3407',
    claimsPortal: 'thig.com/claims',
    note: 'Responsive to ladder-assist joint inspections along coastal zip codes.',
  },
];

export interface FloridaCountyStat {
  id: string;
  name: string;
  region: string;
  signups: number;
  approved: number;
  revenue: number;
  stormScore: number; // 1-100
  avgRoofAge: number;
  cx: number;
  cy: number;
  radius: number;
}

export const FLORIDA_COUNTY_STATS: FloridaCountyStat[] = [
  { id: 'palm_beach', name: 'Palm Beach', region: 'Southeast', signups: 62, approved: 24, revenue: 392000, stormScore: 91, avgRoofAge: 14, cx: 196, cy: 194, radius: 19 },
  { id: 'brevard', name: 'Brevard', region: 'Space Coast', signups: 51, approved: 19, revenue: 308000, stormScore: 86, avgRoofAge: 13, cx: 179, cy: 126, radius: 16 },
  { id: 'st_lucie', name: 'St. Lucie', region: 'Treasure Coast', signups: 46, approved: 18, revenue: 284000, stormScore: 94, avgRoofAge: 15, cx: 192, cy: 160, radius: 16 },
  { id: 'martin', name: 'Martin', region: 'Treasure Coast', signups: 38, approved: 15, revenue: 242000, stormScore: 88, avgRoofAge: 14, cx: 196, cy: 176, radius: 14 },
  { id: 'hillsborough', name: 'Hillsborough', region: 'Tampa Bay', signups: 42, approved: 16, revenue: 266000, stormScore: 84, avgRoofAge: 15, cx: 130, cy: 146, radius: 15 },
  { id: 'pinellas', name: 'Pinellas', region: 'Tampa Bay', signups: 29, approved: 11, revenue: 214000, stormScore: 82, avgRoofAge: 16, cx: 116, cy: 148, radius: 12 },
  { id: 'orange', name: 'Orange', region: 'Central FL', signups: 34, approved: 12, revenue: 198000, stormScore: 76, avgRoofAge: 12, cx: 154, cy: 122, radius: 13 },
  { id: 'miami_dade', name: 'Miami-Dade', region: 'South FL', signups: 27, approved: 9, revenue: 238000, stormScore: 79, avgRoofAge: 13, cx: 193, cy: 234, radius: 14 },
  { id: 'duval', name: 'Duval', region: 'Northeast', signups: 19, approved: 7, revenue: 132000, stormScore: 68, avgRoofAge: 12, cx: 156, cy: 52, radius: 11 },
  { id: 'lee', name: 'Lee', region: 'Southwest', signups: 24, approved: 10, revenue: 196000, stormScore: 92, avgRoofAge: 15, cx: 144, cy: 206, radius: 13 },
];

const OVERRIDE_KEY = 'autodialer_pipeline17_overrides_v1';

export function readStageOverrides(): Record<string, number> {
  try {
    const raw = localStorage.getItem(OVERRIDE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function writeStageOverride(recordId: string, stageStep: number): void {
  try {
    const next = { ...readStageOverrides(), [recordId]: Math.max(1, Math.min(17, stageStep)) };
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
}

export function deriveStageFromLead(lead: Lead, estimates: Estimate[], jobs: Job[]): number {
  const hasJob = jobs.find((j) => j.leadId === lead.id);
  if (hasJob) {
    if (hasJob.paymentStatus === 'paid' || hasJob.stage === 'invoiced') return 17;
    if (hasJob.stage === 'completed' || hasJob.stage === 'inspection') return 16;
    if (hasJob.stage === 'in_progress') return 15;
    return 14;
  }
  const hasEst = estimates.find((e) => e.leadId === lead.id);
  if (hasEst) {
    if (hasEst.status === 'signed') return 14;
    if (hasEst.status === 'viewed') return 12;
    if (hasEst.status === 'sent') return 9;
    return 7;
  }
  if (lead.status === 'won') return 13;
  if (lead.status === 'appointment' || lead.appointmentAt) return 4;
  if (lead.status === 'callback' || lead.callbackAt) return 3;
  if (lead.status === 'contacted') return 2;
  return 1;
}

export function mapLeadsToTrackerRecords(
  leads: Lead[],
  estimates: Estimate[],
  jobs: Job[],
  overrides: Record<string, number>
): TrackerRecord[] {
  return leads.map((l, idx) => {
    const inferred = deriveStageFromLead(l, estimates, jobs);
    const step = overrides[l.id] || inferred;
    const carrier = l.property?.insuranceCarrier || 'Direct';
    const county = l.property?.county || l.address.split(',')[1]?.trim() || 'Florida';
    return {
      id: l.id,
      code: `#${10400 + idx}`,
      name: l.name || 'Homeowner',
      phone: l.phone || '—',
      address: l.address || 'Address pending',
      county: county.replace(/\s+County$/i, ''),
      carrier,
      stageStep: Math.max(1, Math.min(17, step)),
      repName: l.agentName || 'Assigned Rep',
      estValue: l.property?.estimatedReroofCost || 18500,
      roofCondition: l.property?.roofCondition?.replace('_', ' ') || 'Uninspected',
      updatedLabel: l.updatedAt
        ? new Date(l.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : 'Today',
      isLive: true,
      leadId: l.id,
    };
  });
}

export function downloadCsvFile(fileName: string, headers: string[], rows: Array<Array<string | number>>): void {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
