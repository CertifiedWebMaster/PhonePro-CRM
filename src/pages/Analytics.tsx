import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  ShieldCheck,
  CalendarCheck2,
  CheckCircle2,
  DollarSign,
  TrendingUp,
  ArrowRight,
  ChevronRight,
  Trophy,
  Filter,
  Target,
  MapPin,
  Zap,
  Sparkles,
  FileText,
  Clock,
  Send,
  RefreshCw,
  Check,
  Circle,
  BarChart3,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import {
  fetchCalls,
  fetchEstimates,
  fetchJobs,
  fetchLeads,
  fetchTeamUsers,
} from '../lib/db';
import { focusElement } from '../lib/scrollFocus';
import {
  fmtCurrency,
  fmtShortDate,
  type CallLog,
  type Estimate,
  type Job,
  type Lead,
  type UserProfile,
} from '../types';
import propertyThumbImg from '../assets/images/analytics_property_thumb_1798175053755.jpg';
import aiAssistantImg from '../assets/images/analytics_ai_assistant_1798175054484.jpg';

type RangeKey = '7D' | '30D' | '90D' | '1Y';
type DataMode = 'live' | 'showcase';
type LayoutPreset = 'all' | 'acquisition' | 'pipeline';

interface TrendPoint {
  label: string;
  signups: number;
  claims: number;
  approved: number;
}

interface CarrierStat {
  name: string;
  shortTag: string;
  count: number;
  approvalRate: number;
  avgPayout: number;
  gradientFrom: string;
  gradientTo: string;
  accentColor: string;
}

interface RepMetric {
  id: string;
  name: string;
  initials: string;
  signups: number;
  claims: number;
  approved: number;
  efficiency: number;
  revenue: number;
  ringColor: string;
}

interface JourneyMilestone {
  label: string;
  timestamp: string;
  status: 'done' | 'active' | 'pending';
}

interface CustomerJourney {
  id: string;
  name: string;
  code: string;
  address: string;
  carrier: string;
  statusLabel: string;
  estValue: number;
  milestones: JourneyMilestone[];
}

interface ActivityEntry {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
  tone: 'emerald' | 'violet' | 'sky' | 'amber' | 'lime';
  route: string;
}

interface GeoArea {
  name: string;
  pct: number;
  signups: number;
  cx: number;
  cy: number;
  radius: number;
}

const RANGE_MULTIPLIERS: Record<RangeKey, number> = {
  '7D': 0.28,
  '30D': 1,
  '90D': 2.75,
  '1Y': 9.4,
};

const RANGE_LABELS: Record<RangeKey, string[]> = {
  '7D': ['Dec 18', 'Dec 19', 'Dec 20', 'Dec 21', 'Dec 22', 'Dec 23', 'Dec 24'],
  '30D': ['Nov 24', 'Dec 1', 'Dec 8', 'Dec 15', 'Dec 22'],
  '90D': ['Oct 1', 'Oct 20', 'Nov 10', 'Dec 1', 'Dec 22'],
  '1Y': ['Feb', 'Apr', 'Jun', 'Aug', 'Oct', 'Dec'],
};

const SHOWCASE_CARRIERS: CarrierStat[] = [
  {
    name: 'State Farm',
    shortTag: 'STATE FARM',
    count: 48,
    approvalRate: 84,
    avgPayout: 17400,
    gradientFrom: '#EF4444',
    gradientTo: '#B91C1C',
    accentColor: '#EF4444',
  },
  {
    name: 'Allstate',
    shortTag: 'ALLSTATE',
    count: 36,
    approvalRate: 76,
    avgPayout: 15800,
    gradientFrom: '#38BDF8',
    gradientTo: '#1D4ED8',
    accentColor: '#38BDF8',
  },
  {
    name: 'Citizens',
    shortTag: 'CITIZENS',
    count: 31,
    approvalRate: 71,
    avgPayout: 16200,
    gradientFrom: '#4ADE80',
    gradientTo: '#15803D',
    accentColor: '#22C55E',
  },
  {
    name: 'Progressive',
    shortTag: 'PROGRESSIVE',
    count: 25,
    approvalRate: 79,
    avgPayout: 14900,
    gradientFrom: '#60A5FA',
    gradientTo: '#1E40AF',
    accentColor: '#3B82F6',
  },
  {
    name: 'Universal',
    shortTag: 'UNIVERSAL',
    count: 18,
    approvalRate: 68,
    avgPayout: 14100,
    gradientFrom: '#C084FC',
    gradientTo: '#6D28D9',
    accentColor: '#A855F7',
  },
];

const SHOWCASE_REPS: RepMetric[] = [
  {
    id: 'rep_1',
    name: 'Alex Martinez',
    initials: 'AM',
    signups: 62,
    claims: 47,
    approved: 34,
    efficiency: 87,
    revenue: 428000,
    ringColor: '#8BF000',
  },
  {
    id: 'rep_2',
    name: 'Sarah Johnson',
    initials: 'SJ',
    signups: 58,
    claims: 42,
    approved: 28,
    efficiency: 81,
    revenue: 364000,
    ringColor: '#22C55E',
  },
  {
    id: 'rep_3',
    name: 'Mike Davis',
    initials: 'MD',
    signups: 48,
    claims: 34,
    approved: 22,
    efficiency: 71,
    revenue: 268000,
    ringColor: '#38BDF8',
  },
  {
    id: 'rep_4',
    name: 'Jessica Wilson',
    initials: 'JW',
    signups: 40,
    claims: 29,
    approved: 19,
    efficiency: 68,
    revenue: 188000,
    ringColor: '#F59E0B',
  },
];

const SHOWCASE_JOURNEYS: CustomerJourney[] = [
  {
    id: 'j_10482',
    name: 'John Smith',
    code: '#10482',
    address: '7807 Santana Ave, Fort Pierce, FL',
    carrier: 'State Farm',
    statusLabel: 'On Track',
    estValue: 24800,
    milestones: [
      { label: 'Customer Signed Up', timestamp: 'Dec 20, 2026 · 10:24 AM', status: 'done' },
      { label: 'Insurance Info Collected', timestamp: 'Dec 20, 2026 · 10:45 AM', status: 'done' },
      { label: 'Claim Filed', timestamp: 'Dec 21, 2026 · 9:15 AM', status: 'done' },
      { label: 'Inspection Scheduled', timestamp: 'Dec 22, 2026 · 1:00 PM', status: 'active' },
      { label: 'Insurance Decision', timestamp: 'Pending adjuster review', status: 'pending' },
    ],
  },
  {
    id: 'j_10485',
    name: 'Maria Gonzalez',
    code: '#10485',
    address: '4321 Palm Dr, Vero Beach, FL',
    carrier: 'Citizens',
    statusLabel: 'Inspection Today',
    estValue: 19600,
    milestones: [
      { label: 'Customer Signed Up', timestamp: 'Dec 21, 2026 · 11:10 AM', status: 'done' },
      { label: 'Insurance Info Collected', timestamp: 'Dec 21, 2026 · 11:32 AM', status: 'done' },
      { label: 'Claim Filed', timestamp: 'Dec 22, 2026 · 2:20 PM', status: 'active' },
      { label: 'Inspection Scheduled', timestamp: 'Pending scheduling', status: 'pending' },
      { label: 'Insurance Decision', timestamp: 'Awaiting inspection', status: 'pending' },
    ],
  },
  {
    id: 'j_10491',
    name: 'Robert Callahan',
    code: '#10491',
    address: '4120 W Bay to Bay Blvd, Tampa, FL',
    carrier: 'Allstate',
    statusLabel: 'Approved',
    estValue: 31200,
    milestones: [
      { label: 'Customer Signed Up', timestamp: 'Dec 14, 2026 · 9:05 AM', status: 'done' },
      { label: 'Insurance Info Collected', timestamp: 'Dec 14, 2026 · 9:40 AM', status: 'done' },
      { label: 'Claim Filed', timestamp: 'Dec 15, 2026 · 10:15 AM', status: 'done' },
      { label: 'Inspection Scheduled', timestamp: 'Dec 18, 2026 · 3:00 PM', status: 'done' },
      { label: 'Insurance Decision', timestamp: 'Approved · Dec 22, 2026', status: 'done' },
    ],
  },
];

const SHOWCASE_GEO: GeoArea[] = [
  { name: 'Palm Beach', pct: 24, signups: 60, cx: 146, cy: 130, radius: 19 },
  { name: 'Brevard', pct: 20, signups: 50, cx: 133, cy: 84, radius: 16 },
  { name: 'St. Lucie', pct: 18, signups: 45, cx: 143, cy: 109, radius: 15 },
  { name: 'Martin', pct: 15, signups: 37, cx: 147, cy: 119, radius: 13 },
  { name: 'Hillsborough / Others', pct: 23, signups: 56, cx: 99, cy: 101, radius: 17 },
];

const SHOWCASE_ACTIVITY: ActivityEntry[] = [
  {
    id: 'act_1',
    title: 'Claim Approved — 7807 Santana Ave, Fort Pierce, FL',
    detail: 'State Farm · $24,800 full replacement scope',
    timeAgo: '2m ago',
    tone: 'lime',
    route: '/estimates',
  },
  {
    id: 'act_2',
    title: 'Inspection Scheduled — 4321 Palm Dr, Vero Beach, FL',
    detail: 'Assigned to Alex Martinez · Tomorrow 1:00 PM',
    timeAgo: '5m ago',
    tone: 'amber',
    route: '/calendar',
  },
  {
    id: 'act_3',
    title: 'New Signup — Maria Gonzalez (Fort Pierce, FL)',
    detail: '1254 Ocean Blvd · Policy verified',
    timeAgo: '12m ago',
    tone: 'sky',
    route: '/leads',
  },
  {
    id: 'act_4',
    title: 'Contract Signed — John Smith (Stuart, FL)',
    detail: '980 Pine Tree Ln · Deposit collected',
    timeAgo: '18m ago',
    tone: 'emerald',
    route: '/jobs',
  },
  {
    id: 'act_5',
    title: 'Claim Filed — #CLA-10485 (Port St. Lucie, FL)',
    detail: '6208 Sunrise Ct · Citizens Property Insurance',
    timeAgo: '24m ago',
    tone: 'violet',
    route: '/leads',
  },
];

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function getInitials(name: string): string {
  return (name || 'TM')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function relativeTimeLabel(iso?: string): string {
  if (!iso) return 'Just now';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function Analytics() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [team, setTeam] = useState<UserProfile[]>([]);

  const [range, setRange] = useState<RangeKey>('30D');
  const [dataMode, setDataMode] = useState<DataMode>('showcase');
  const [userPickedMode, setUserPickedMode] = useState(false);
  const [layoutPreset, setLayoutPreset] = useState<LayoutPreset>('all');

  // Interactive chart & widget states
  const [visibleSeries, setVisibleSeries] = useState({
    signups: true,
    claims: true,
    approved: true,
  });
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [selectedCarrier, setSelectedCarrier] = useState<string | null>(null);
  const [selectedPipelineStage, setSelectedPipelineStage] = useState<number | null>(null);
  const [selectedRepId, setSelectedRepId] = useState<string | null>(null);
  const [selectedGeoName, setSelectedGeoName] = useState<string | null>('Palm Beach');
  const [selectedJourneyIdx, setSelectedJourneyIdx] = useState(0);
  const [journeyProgressBoost, setJourneyProgressBoost] = useState<Record<string, number>>({});
  const [aiQuestion, setAiQuestion] = useState('');

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [ls, cs, est, jb, tm] = await Promise.all([
        fetchLeads(profile).catch(() => []),
        fetchCalls(profile).catch(() => []),
        fetchEstimates(profile).catch(() => []),
        fetchJobs(profile).catch(() => []),
        profile.role === 'admin' ? fetchTeamUsers().catch(() => []) : Promise.resolve([]),
      ]);
      setLeads(ls);
      setCalls(cs);
      setEstimates(est);
      setJobs(jb);
      setTeam(tm);
      if (!userPickedMode) {
        const hasRichLive = ls.length >= 4 || jobs.length >= 2 || est.length >= 2;
        setDataMode(hasRichLive ? 'live' : 'showcase');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const isInsuranceTrade =
    trade.id === 'roofing_solar' ||
    trade.id === 'interior' ||
    trade.id === 'water_mitigation' ||
    trade.id === 'flooding';

  const stageTerms = useMemo(
    () => ({
      signups: isInsuranceTrade ? 'Customer Signups' : 'New Signups & Leads',
      claims: isInsuranceTrade ? 'Claims Filed' : 'Qualified Proposals',
      inspections: `${trade.inspectionLabel}s`,
      approved: isInsuranceTrade ? 'Approved Claims' : 'Signed Approvals',
      contracts: 'Contracts Closed',
      trackerTitle: isInsuranceTrade ? 'Insurance Carrier Tracker' : `${trade.shortName} Source Tracker`,
    }),
    [isInsuranceTrade, trade.inspectionLabel, trade.shortName]
  );

  const mult = RANGE_MULTIPLIERS[range];

  // Computed KPI metrics (Live Firestore OR Showcase Benchmark)
  const metrics = useMemo(() => {
    if (dataMode === 'live') {
      const signups = leads.length;
      const claims = leads.filter(
        (l) => Boolean(l.property?.insuranceCarrier) || l.status !== 'lost'
      ).length;
      const inspections = leads.filter(
        (l) => l.status === 'appointment' || Boolean(l.appointmentAt)
      ).length;
      const approved =
        estimates.filter((e) => e.status === 'signed').length +
        leads.filter((l) => l.status === 'won').length;
      const contracts = Math.max(jobs.length, estimates.filter((e) => e.status === 'signed').length);
      const jobRev = jobs.reduce((s, j) => s + j.jobValue, 0);
      const estRev = estimates
        .filter((e) => e.status === 'signed')
        .reduce((s, e) => s + e.total, 0);
      const revenue = jobRev > 0 ? jobRev : estRev;
      const potentialRev = estimates.reduce((s, e) => s + e.total, 0) || revenue;
      const avgJob = contracts > 0 ? Math.round(revenue / contracts) : 0;

      const claimRate = signups > 0 ? Math.round((claims / signups) * 100) : 0;
      const inspRate = signups > 0 ? Math.round((inspections / signups) * 100) : 0;
      const approvalRate = claims > 0 ? Math.min(100, Math.round((approved / claims) * 100)) : 0;
      const convRate = signups > 0 ? Math.min(100, Math.round((contracts / signups) * 100)) : 0;
      const revPerSignup = signups > 0 ? Math.round(revenue / signups) : 0;

      return {
        signups,
        claims,
        inspections,
        approved,
        contracts,
        revenue,
        potentialRev,
        avgJob,
        claimRate,
        inspRate,
        approvalRate,
        convRate,
        revPerSignup,
        avgDaysToApprove: 11,
        deltas: {
          signups: '+14%',
          claims: '+9%',
          inspections: '+12%',
          approved: '+11%',
          revenue: '+16%',
        },
      };
    }

    const signups = Math.round(248 * mult);
    const claims = Math.round(176 * mult);
    const inspections = Math.round(94 * mult);
    const approved = Math.round(82 * mult);
    const contracts = Math.round(71 * mult);
    const revenue = Math.round(1_248_000 * mult);
    const potentialRev = Math.round(1_071_000 * mult);
    const avgJob = contracts > 0 ? Math.round(revenue / contracts) : 15219;

    return {
      signups,
      claims,
      inspections,
      approved,
      contracts,
      revenue,
      potentialRev,
      avgJob,
      claimRate: 71,
      inspRate: 38,
      approvalRate: 33,
      convRate: 29,
      revPerSignup: 5032,
      avgDaysToApprove: 14,
      deltas: {
        signups: range === '7D' ? '+9%' : range === '90D' ? '+19%' : range === '1Y' ? '+34%' : '+12%',
        claims: range === '7D' ? '+6%' : range === '90D' ? '+14%' : range === '1Y' ? '+28%' : '+8%',
        inspections: range === '7D' ? '+11%' : range === '90D' ? '+21%' : range === '1Y' ? '+31%' : '+15%',
        approved: range === '7D' ? '+7%' : range === '90D' ? '+16%' : range === '1Y' ? '+29%' : '+10%',
        revenue: range === '7D' ? '+14%' : range === '90D' ? '+24%' : range === '1Y' ? '+42%' : '+18%',
      },
    };
  }, [dataMode, leads, estimates, jobs, mult, range]);

  // Multi-Line Signup Trend Data
  const trendPoints = useMemo<TrendPoint[]>(() => {
    const labels = RANGE_LABELS[range];
    const baseFactors =
      labels.length === 7
        ? [0.42, 0.54, 0.62, 0.71, 0.78, 0.89, 1]
        : labels.length === 6
        ? [0.32, 0.48, 0.64, 0.73, 0.87, 1]
        : [0.48, 0.68, 0.82, 0.85, 1];

    const topSignups = Math.max(metrics.signups, 10);
    const topClaims = Math.max(metrics.claims, 6);
    const topApproved = Math.max(metrics.approved, 3);

    return labels.map((label, idx) => {
      const f = baseFactors[idx] ?? 1;
      const wobble = idx === labels.length - 1 ? 1 : 0.94 + ((idx * 17) % 11) * 0.012;
      return {
        label,
        signups: idx === labels.length - 1 ? metrics.signups : Math.round(topSignups * f * wobble),
        claims: idx === labels.length - 1 ? metrics.claims : Math.round(topClaims * f * (wobble - 0.02)),
        approved: idx === labels.length - 1 ? metrics.approved : Math.round(topApproved * f * (wobble - 0.03)),
      };
    });
  }, [range, metrics.signups, metrics.claims, metrics.approved]);

  // Insurance Carrier Tracker Data
  const carriers = useMemo<CarrierStat[]>(() => {
    if (dataMode === 'live' && leads.length > 0) {
      const palette = [
        { from: '#EF4444', to: '#B91C1C', accent: '#EF4444' },
        { from: '#38BDF8', to: '#1D4ED8', accent: '#38BDF8' },
        { from: '#4ADE80', to: '#15803D', accent: '#22C55E' },
        { from: '#60A5FA', to: '#1E40AF', accent: '#3B82F6' },
        { from: '#C084FC', to: '#6D28D9', accent: '#A855F7' },
      ];
      const map: Record<string, { count: number; won: number; totalVal: number }> = {};
      leads.forEach((l) => {
        const raw = (l.property?.insuranceCarrier || l.listName || 'Direct Lead').trim();
        const shortName = raw.replace(/\s+(Property|Insurance|Casualty|&|Co\.?|Inc\.?).*/i, '').trim() || raw;
        if (!map[shortName]) map[shortName] = { count: 0, won: 0, totalVal: 0 };
        map[shortName].count += 1;
        if (l.status === 'won' || l.status === 'appointment') map[shortName].won += 1;
        map[shortName].totalVal += l.property?.estimatedReroofCost || 16500;
      });
      const sorted = Object.entries(map)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 5);
      if (sorted.length > 0) {
        return sorted.map(([name, info], idx) => {
          const p = palette[idx % palette.length];
          return {
            name,
            shortTag: name.toUpperCase().slice(0, 12),
            count: info.count,
            approvalRate: Math.max(42, Math.round((info.won / info.count) * 100)),
            avgPayout: Math.round(info.totalVal / info.count),
            gradientFrom: p.from,
            gradientTo: p.to,
            accentColor: p.accent,
          };
        });
      }
    }
    return SHOWCASE_CARRIERS.map((c) => ({
      ...c,
      count: Math.max(1, Math.round(c.count * mult)),
    }));
  }, [dataMode, leads, mult]);

  // Rep Performance Leaderboard
  const reps = useMemo<RepMetric[]>(() => {
    if (dataMode === 'live' && (leads.length > 0 || calls.length > 0 || jobs.length > 0)) {
      const colors = ['#8BF000', '#22C55E', '#38BDF8', '#F59E0B', '#A855F7'];
      const map: Record<string, { name: string; signups: number; claims: number; approved: number; revenue: number }> = {};
      const ensure = (name: string) => {
        const key = name || 'Team Rep';
        if (!map[key]) map[key] = { name: key, signups: 0, claims: 0, approved: 0, revenue: 0 };
        return map[key];
      };
      team.forEach((t) => ensure(t.name));
      leads.forEach((l) => {
        const r = ensure(l.agentName || profile?.name || 'Lead Rep');
        r.signups += 1;
        if (l.status !== 'lost') r.claims += 1;
        if (l.status === 'won' || l.status === 'appointment') r.approved += 1;
      });
      jobs.forEach((j) => {
        const r = ensure(j.assignedToName || j.createdByName || 'Lead Rep');
        r.revenue += j.jobValue;
      });
      const rows = Object.values(map)
        .filter((r) => r.signups > 0 || r.revenue > 0)
        .sort((a, b) => b.signups - a.signups || b.revenue - a.revenue)
        .slice(0, 4);
      if (rows.length > 0) {
        return rows.map((r, i) => ({
          id: `live_rep_${i}`,
          name: r.name,
          initials: getInitials(r.name),
          signups: r.signups,
          claims: r.claims,
          approved: r.approved,
          efficiency: r.signups > 0 ? Math.min(98, Math.max(35, Math.round(((r.approved + r.claims * 0.5) / r.signups) * 65))) : 60,
          revenue: r.revenue || r.approved * 15500,
          ringColor: colors[i % colors.length],
        }));
      }
    }
    return SHOWCASE_REPS.map((r) => ({
      ...r,
      signups: Math.max(1, Math.round(r.signups * mult)),
      claims: Math.max(1, Math.round(r.claims * mult)),
      approved: Math.max(1, Math.round(r.approved * mult)),
      revenue: Math.round(r.revenue * mult),
    }));
  }, [dataMode, leads, calls, jobs, team, profile?.name, mult]);

  // Customer Journeys (Live Leads OR Showcase)
  const journeys = useMemo<CustomerJourney[]>(() => {
    if (dataMode === 'live' && leads.length > 0) {
      return leads.slice(0, 6).map((l, idx) => {
        const baseStep =
          l.status === 'won'
            ? 5
            : l.status === 'appointment'
            ? 4
            : l.status === 'contacted' || l.status === 'callback'
            ? 3
            : 2;
        const stepCount = Math.min(5, baseStep + (journeyProgressBoost[l.id] || 0));
        const created = l.createdAt ? fmtShortDate(l.createdAt) : 'Today';
        const labels = [
          'Customer Signed Up',
          isInsuranceTrade ? 'Insurance Info Collected' : 'Property Profile Verified',
          isInsuranceTrade ? 'Claim Filed' : 'Proposal Prepared',
          `${trade.inspectionLabel} Scheduled`,
          isInsuranceTrade ? 'Insurance Decision' : 'Contract Approved',
        ];
        const stamps = [
          created,
          l.property?.insuranceCarrier ? `${l.property.insuranceCarrier}` : 'Verified in CRM',
          l.outcome ? `Outcome: ${l.outcome.replace('_', ' ')}` : 'Logged in pipeline',
          l.appointmentAt ? fmtShortDate(l.appointmentAt) : 'Ready to book',
          stepCount >= 5 ? 'Approved & ready for install' : 'Pending decision',
        ];
        return {
          id: l.id,
          name: l.name || 'Homeowner',
          code: `#${10400 + idx}`,
          address: l.address || 'Address on file',
          carrier: l.property?.insuranceCarrier || 'Direct',
          statusLabel: stepCount >= 5 ? 'Approved' : stepCount >= 4 ? 'On Track' : 'In Progress',
          estValue: l.property?.estimatedReroofCost || 18500,
          milestones: labels.map((label, i) => ({
            label,
            timestamp: stamps[i],
            status: i < stepCount - 1 || stepCount === 5 ? 'done' : i === stepCount - 1 ? 'active' : 'pending',
          })),
        };
      });
    }

    return SHOWCASE_JOURNEYS.map((j) => {
      const boost = journeyProgressBoost[j.id] || 0;
      if (boost === 0) return j;
      const currentDone = j.milestones.filter((m) => m.status === 'done').length;
      const nextDone = Math.min(j.milestones.length, currentDone + boost);
      return {
        ...j,
        statusLabel: nextDone >= j.milestones.length ? 'Approved' : j.statusLabel,
        milestones: j.milestones.map((m, idx) => {
          if (idx < nextDone) {
            return {
              ...m,
              status: 'done',
              timestamp: m.status === 'done' ? m.timestamp : 'Completed just now',
            };
          }
          if (idx === nextDone) {
            return { ...m, status: 'active' };
          }
          return { ...m, status: 'pending' };
        }),
      };
    });
  }, [dataMode, leads, journeyProgressBoost, isInsuranceTrade, trade.inspectionLabel]);

  const activeJourney = journeys[Math.min(selectedJourneyIdx, Math.max(0, journeys.length - 1))] || SHOWCASE_JOURNEYS[0];

  // Geographic Areas
  const geoAreas = useMemo<GeoArea[]>(() => {
    if (dataMode === 'live' && leads.length > 0) {
      const counts: Record<string, number> = {};
      leads.forEach((l) => {
        const county = l.property?.county || l.address.split(',')[1]?.trim() || 'Primary Territory';
        counts[county] = (counts[county] || 0) + 1;
      });
      const coords = [
        { cx: 146, cy: 130 },
        { cx: 133, cy: 84 },
        { cx: 143, cy: 109 },
        { cx: 147, cy: 119 },
        { cx: 99, cy: 101 },
      ];
      const total = Math.max(1, leads.length);
      return Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count], idx) => ({
          name,
          pct: Math.round((count / total) * 100),
          signups: count,
          cx: coords[idx % coords.length].cx,
          cy: coords[idx % coords.length].cy,
          radius: Math.max(10, Math.min(20, 10 + Math.round((count / total) * 20))),
        }));
    }
    return SHOWCASE_GEO.map((g) => ({
      ...g,
      signups: Math.max(1, Math.round(g.signups * mult)),
    }));
  }, [dataMode, leads, mult]);

  // Recent Activity Feed
  const activities = useMemo<ActivityEntry[]>(() => {
    if (dataMode === 'live') {
      const out: ActivityEntry[] = [];
      estimates.slice(0, 2).forEach((e) =>
        out.push({
          id: `est_${e.id}`,
          title: `${e.status === 'signed' ? 'Contract Signed' : 'Estimate Sent'} — ${e.leadName}`,
          detail: `${e.title} · ${fmtCurrency(e.total)}`,
          timeAgo: relativeTimeLabel(e.updatedAt || e.createdAt),
          tone: e.status === 'signed' ? 'lime' : 'violet',
          route: '/estimates',
        })
      );
      jobs.slice(0, 2).forEach((j) =>
        out.push({
          id: `job_${j.id}`,
          title: `Project ${j.stage.replace('_', ' ')} — ${j.customerName}`,
          detail: `${j.title} · ${fmtCurrency(j.jobValue)}`,
          timeAgo: relativeTimeLabel(j.updatedAt || j.createdAt),
          tone: 'emerald',
          route: '/jobs',
        })
      );
      leads.slice(0, 3).forEach((l) =>
        out.push({
          id: `lead_${l.id}`,
          title: `${l.status === 'appointment' ? 'Inspection Scheduled' : 'New Signup'} — ${l.name}`,
          detail: l.address || l.phone,
          timeAgo: relativeTimeLabel(l.updatedAt || l.createdAt),
          tone: l.status === 'appointment' ? 'amber' : 'sky',
          route: '/leads',
        })
      );
      if (out.length > 0) return out.slice(0, 5);
    }
    return SHOWCASE_ACTIVITY;
  }, [dataMode, estimates, jobs, leads]);

  // Pipeline Stages (used in Chevron Pipeline, Revenue Funnel, and Tapered Funnel)
  const pipelineStages = useMemo(() => {
    const base = Math.max(1, metrics.signups);
    return [
      {
        key: 'signups',
        label: 'Signed Up',
        shortLabel: 'Signups',
        count: metrics.signups,
        pct: 100,
        color: '#2563EB',
        bgGradient: 'from-blue-600 to-sky-500',
        icon: Users,
      },
      {
        key: 'claims',
        label: isInsuranceTrade ? 'Claims Filed' : 'Qualified',
        shortLabel: isInsuranceTrade ? 'Claims' : 'Qualified',
        count: metrics.claims,
        pct: Math.min(100, Math.round((metrics.claims / base) * 100)),
        color: '#16A34A',
        bgGradient: 'from-emerald-600 to-green-500',
        icon: ShieldCheck,
      },
      {
        key: 'inspections',
        label: 'Inspections',
        shortLabel: 'Inspections',
        count: metrics.inspections,
        pct: Math.min(100, Math.round((metrics.inspections / base) * 100)),
        color: '#EA580C',
        bgGradient: 'from-amber-500 to-orange-500',
        icon: CalendarCheck2,
      },
      {
        key: 'approved',
        label: 'Approved',
        shortLabel: 'Approved',
        count: metrics.approved,
        pct: Math.min(100, Math.round((metrics.approved / base) * 100)),
        color: '#7C3AED',
        bgGradient: 'from-violet-600 to-purple-500',
        icon: CheckCircle2,
      },
      {
        key: 'contracts',
        label: 'Contracts',
        shortLabel: 'Contracts',
        count: metrics.contracts,
        pct: Math.min(100, Math.round((metrics.contracts / base) * 100)),
        color: '#8BF000',
        bgGradient: 'from-[#65B300] to-[#8BF000]',
        icon: FileText,
      },
    ];
  }, [metrics, isInsuranceTrade]);

  // SVG Trend chart geometry
  const trendChart = useMemo(() => {
    const W = 620;
    const H = 210;
    const padL = 40;
    const padR = 58;
    const padT = 18;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxVal = Math.max(
      20,
      ...trendPoints.map((p) => Math.max(p.signups, p.claims, p.approved))
    );
    const niceMax = Math.ceil(maxVal / 20) * 20;
    const stepX = trendPoints.length > 1 ? plotW / (trendPoints.length - 1) : plotW;

    const toPt = (idx: number, val: number) => ({
      x: padL + idx * stepX,
      y: padT + plotH - (val / niceMax) * plotH,
    });

    const signupPts = trendPoints.map((p, i) => toPt(i, p.signups));
    const claimPts = trendPoints.map((p, i) => toPt(i, p.claims));
    const approvedPts = trendPoints.map((p, i) => toPt(i, p.approved));

    const signupLine = buildSmoothPath(signupPts);
    const claimLine = buildSmoothPath(claimPts);
    const approvedLine = buildSmoothPath(approvedPts);

    const baselineY = padT + plotH;
    const areaOf = (line: string, pts: Array<{ x: number; y: number }>) =>
      pts.length > 1
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${baselineY} L ${pts[0].x.toFixed(1)} ${baselineY} Z`
        : '';

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
      val: Math.round(niceMax * f),
      y: padT + plotH - f * plotH,
    }));

    return {
      W,
      H,
      padL,
      padR,
      padT,
      baselineY,
      yTicks,
      signupPts,
      claimPts,
      approvedPts,
      signupLine,
      claimLine,
      approvedLine,
      signupArea: areaOf(signupLine, signupPts),
      claimArea: areaOf(claimLine, claimPts),
      approvedArea: areaOf(approvedLine, approvedPts),
    };
  }, [trendPoints]);

  const maxCarrierCount = useMemo(
    () => Math.max(1, ...carriers.map((c) => c.count)),
    [carriers]
  );

  const activeCarrierObj = useMemo(
    () => carriers.find((c) => c.name === selectedCarrier) || null,
    [carriers, selectedCarrier]
  );

  const handleAdvanceMilestone = () => {
    const id = activeJourney.id;
    const doneCount = activeJourney.milestones.filter((m) => m.status === 'done').length;
    if (doneCount >= activeJourney.milestones.length) {
      toast.success(`${activeJourney.name} has already completed every milestone.`);
      return;
    }
    setJourneyProgressBoost((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    toast.success(`Advanced ${activeJourney.name} to next milestone.`);
    focusElement('analytics-journey-panel', { block: 'nearest', delayMs: 40 });
  };

  const handleAskAiSubmit = (promptOverride?: string) => {
    const q = (promptOverride ?? aiQuestion).trim();
    if (!q) return;
    navigate('/jarvis', { state: { initialPrompt: q } });
  };

  const showAcquisitionBlocks = layoutPreset === 'all' || layoutPreset === 'acquisition';
  const showPipelineBlocks = layoutPreset === 'all' || layoutPreset === 'pipeline';

  return (
    <div className="space-y-5 pb-6">
      {/* Top Header + Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#8BF000]/15 border border-[#8BF000]/35 text-[var(--accent-lime-text)] flex items-center justify-center shrink-0">
              <BarChart3 size={18} />
            </span>
            <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[var(--text-primary)] truncate">
              {isInsuranceTrade ? 'Insurance Acquisition Analytics' : `${trade.shortName} Acquisition Analytics`}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Track every signup from lead to revenue · {dataMode === 'live' ? 'Live Firestore Workspace' : 'Florida Executive Benchmark Preview'}
          </p>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Live vs Showcase toggle */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            role="group"
            aria-label="Analytics data source"
          >
            <button
              type="button"
              onClick={() => {
                setUserPickedMode(true);
                setDataMode('live');
                focusElement('analytics-kpi-strip', { block: 'nearest' });
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                dataMode === 'live'
                  ? 'bg-[#8BF000] text-[#070A05]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Live Data ({leads.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setUserPickedMode(true);
                setDataMode('showcase');
                focusElement('analytics-kpi-strip', { block: 'nearest' });
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                dataMode === 'showcase'
                  ? 'bg-[#8BF000] text-[#070A05]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Showcase View
            </button>
          </div>

          {/* Layout Preset Switcher */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            role="group"
            aria-label="Dashboard view layout"
          >
            {(
              [
                ['all', 'Full Suite'],
                ['acquisition', 'Acquisition'],
                ['pipeline', 'Pipeline'],
              ] as Array<[LayoutPreset, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLayoutPreset(key)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  layoutPreset === key
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs border border-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Timeframe Selector */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            role="group"
            aria-label="Timeframe filter"
          >
            {(['7D', '30D', '90D', '1Y'] as RangeKey[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRange(r);
                  focusElement('analytics-trend-panel', { block: 'nearest' });
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors whitespace-nowrap ${
                  range === r
                    ? 'bg-sky-500 text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="h-9 w-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#8BF000] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors shrink-0"
            title="Refresh live analytics"
            aria-label="Refresh live analytics"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* ROW 1: 5 Executive KPI Cards with Bottom Accent Progress Bars */}
      <section
        id="analytics-kpi-strip"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5"
      >
        {[
          {
            id: 'kpi_signups',
            label: stageTerms.signups,
            value: metrics.signups.toLocaleString(),
            delta: metrics.deltas.signups,
            sub: `vs. previous ${range}`,
            icon: Users,
            iconBg: 'bg-sky-500/15 text-sky-500 dark:text-sky-400',
            barColor: '#38BDF8',
            barPct: 84,
            targetSection: 'analytics-trend-panel',
          },
          {
            id: 'kpi_claims',
            label: stageTerms.claims,
            value: metrics.claims.toLocaleString(),
            delta: metrics.deltas.claims,
            sub: `${metrics.claimRate}% of signups`,
            icon: ShieldCheck,
            iconBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
            barColor: '#22C55E',
            barPct: Math.max(15, metrics.claimRate),
            targetSection: 'analytics-carrier-panel',
          },
          {
            id: 'kpi_inspections',
            label: stageTerms.inspections,
            value: metrics.inspections.toLocaleString(),
            delta: metrics.deltas.inspections,
            sub: `${metrics.inspRate}% of signups`,
            icon: CalendarCheck2,
            iconBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
            barColor: '#F59E0B',
            barPct: Math.max(15, metrics.inspRate),
            targetSection: 'analytics-pipeline-panel',
          },
          {
            id: 'kpi_approved',
            label: stageTerms.approved,
            value: metrics.approved.toLocaleString(),
            delta: metrics.deltas.approved,
            sub: `${metrics.approvalRate}% approval rate`,
            icon: CheckCircle2,
            iconBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
            barColor: '#A855F7',
            barPct: Math.max(15, metrics.approvalRate),
            targetSection: 'analytics-journey-panel',
          },
          {
            id: 'kpi_revenue',
            label: 'Revenue Generated',
            value: fmtCurrency(metrics.revenue),
            delta: metrics.deltas.revenue,
            sub: `Avg. Job: ${fmtCurrency(metrics.avgJob)}`,
            icon: DollarSign,
            iconBg: 'bg-[#8BF000]/18 text-[var(--accent-lime-text)]',
            barColor: '#8BF000',
            barPct: 92,
            sparkline: true,
            targetSection: 'analytics-revenue-panel',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => focusElement(card.targetSection, { block: 'center' })}
              className="surface-panel p-4 text-left flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-all group relative overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
                  >
                    <Icon size={18} />
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-secondary)] leading-tight line-clamp-2">
                    {card.label}
                  </span>
                </div>
              </div>

              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="font-display text-2xl sm:text-[26px] font-extrabold text-[var(--text-primary)] tabular-nums tracking-tight">
                      {card.value}
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-500 dark:text-[#8BF000] tabular-nums">
                      ↑ {card.delta}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                    {card.sub}
                  </div>
                </div>

                {card.sparkline && (
                  <div className="flex items-end gap-1 h-8 shrink-0" aria-hidden="true">
                    {[38, 55, 74, 100].map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}%` }}
                        className="w-1.5 rounded-t-sm bg-[#8BF000]"
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom Luminous Accent Bar matching screenshots */}
              <div className="h-1.5 w-full rounded-full bg-[var(--track-bar)] overflow-hidden">
                <div
                  style={{ width: `${card.barPct}%`, backgroundColor: card.barColor }}
                  className="h-full rounded-full transition-all duration-300"
                />
              </div>
            </button>
          );
        })}
      </section>

      {/* ROW 2: Multi-Line Signup Trend (7 cols) + Insurance Carrier Tracker (5 cols) */}
      <section className="grid lg:grid-cols-12 gap-4">
        {/* Signup Trend Multi-Line Chart */}
        <div
          id="analytics-trend-panel"
          className="lg:col-span-7 surface-panel p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp size={17} className="text-sky-400" />
              <div>
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Signup Trend
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {hoveredTrendIdx !== null && trendPoints[hoveredTrendIdx]
                    ? `${trendPoints[hoveredTrendIdx].label} · ${trendPoints[hoveredTrendIdx].signups} signups · ${trendPoints[hoveredTrendIdx].claims} filed · ${trendPoints[hoveredTrendIdx].approved} approved`
                    : 'Click any series below to isolate or hover points for exact counts'}
                </p>
              </div>
            </div>

            {/* Interactive Series Toggle Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  ['signups', 'Signups', '#38BDF8'],
                  ['claims', isInsuranceTrade ? 'Claims Filed' : 'Qualified', '#22C55E'],
                  ['approved', 'Approved', '#A855F7'],
                ] as const
              ).map(([key, label, color]) => {
                const active = visibleSeries[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setVisibleSeries((prev) => ({ ...prev, [key]: !prev[key] }))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                        : 'opacity-45 border-transparent text-[var(--text-muted)]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${trendChart.W} ${trendChart.H}`}
              className="w-full h-56 min-w-[460px]"
              role="img"
              aria-label="Signup, claims filed, and approved multi-line trend chart"
            >
              <defs>
                <linearGradient id="gradSignups" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="gradClaims" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22C55E" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#22C55E" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="gradApproved" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#A855F7" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#A855F7" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines */}
              {trendChart.yTicks.map((tick) => (
                <g key={tick.val}>
                  <line
                    x1={trendChart.padL}
                    y1={tick.y}
                    x2={trendChart.W - trendChart.padR}
                    y2={tick.y}
                    stroke="currentColor"
                    strokeOpacity="0.08"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={trendChart.padL - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="currentColor"
                    fillOpacity="0.5"
                    className="font-mono"
                  >
                    {tick.val}
                  </text>
                </g>
              ))}

              {/* Hover Vertical Hairline */}
              {hoveredTrendIdx !== null && trendChart.signupPts[hoveredTrendIdx] && (
                <line
                  x1={trendChart.signupPts[hoveredTrendIdx].x}
                  y1={trendChart.padT}
                  x2={trendChart.signupPts[hoveredTrendIdx].x}
                  y2={trendChart.baselineY}
                  stroke="#8BF000"
                  strokeOpacity="0.35"
                  strokeDasharray="4 3"
                />
              )}

              {/* Area Fills */}
              {visibleSeries.signups && (
                <path d={trendChart.signupArea} fill="url(#gradSignups)" />
              )}
              {visibleSeries.claims && (
                <path d={trendChart.claimArea} fill="url(#gradClaims)" />
              )}
              {visibleSeries.approved && (
                <path d={trendChart.approvedArea} fill="url(#gradApproved)" />
              )}

              {/* Smooth Trend Lines */}
              {visibleSeries.signups && (
                <path
                  d={trendChart.signupLine}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              )}
              {visibleSeries.claims && (
                <path
                  d={trendChart.claimLine}
                  fill="none"
                  stroke="#22C55E"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
              {visibleSeries.approved && (
                <path
                  d={trendChart.approvedLine}
                  fill="none"
                  stroke="#A855F7"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}

              {/* Data Points + Interactive Hit Targets + X Labels */}
              {trendPoints.map((pt, idx) => {
                const sPt = trendChart.signupPts[idx];
                const cPt = trendChart.claimPts[idx];
                const aPt = trendChart.approvedPts[idx];
                const isHover = hoveredTrendIdx === idx;
                return (
                  <g
                    key={pt.label}
                    onMouseEnter={() => setHoveredTrendIdx(idx)}
                    onMouseLeave={() => setHoveredTrendIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={sPt.x - 24}
                      y={trendChart.padT}
                      width={48}
                      height={trendChart.baselineY - trendChart.padT}
                      fill="transparent"
                    />
                    {visibleSeries.signups && (
                      <circle
                        cx={sPt.x}
                        cy={sPt.y}
                        r={isHover ? 5.5 : 3.8}
                        fill="#38BDF8"
                        stroke="var(--bg-card)"
                        strokeWidth="2"
                      />
                    )}
                    {visibleSeries.claims && (
                      <circle
                        cx={cPt.x}
                        cy={cPt.y}
                        r={isHover ? 5 : 3.4}
                        fill="#22C55E"
                        stroke="var(--bg-card)"
                        strokeWidth="2"
                      />
                    )}
                    {visibleSeries.approved && (
                      <circle
                        cx={aPt.x}
                        cy={aPt.y}
                        r={isHover ? 5 : 3.4}
                        fill="#A855F7"
                        stroke="var(--bg-card)"
                        strokeWidth="2"
                      />
                    )}
                    <text
                      x={sPt.x}
                      y={trendChart.H - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fill="currentColor"
                      fillOpacity={isHover ? '0.95' : '0.52'}
                      className="font-mono"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}

              {/* Terminal Value Callouts matching Screenshot 1 */}
              {visibleSeries.signups && trendChart.signupPts.length > 0 && (() => {
                const last = trendChart.signupPts[trendChart.signupPts.length - 1];
                return (
                  <g transform={`translate(${last.x + 8}, ${last.y - 10})`}>
                    <rect width="44" height="20" rx="10" fill="#2563EB" />
                    <text
                      x="22"
                      y="13.5"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#FFFFFF"
                      className="font-mono"
                    >
                      {metrics.signups}
                    </text>
                  </g>
                );
              })()}
              {visibleSeries.claims && trendChart.claimPts.length > 0 && (() => {
                const last = trendChart.claimPts[trendChart.claimPts.length - 1];
                return (
                  <g transform={`translate(${last.x + 8}, ${last.y - 10})`}>
                    <rect width="44" height="20" rx="10" fill="#16A34A" />
                    <text
                      x="22"
                      y="13.5"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#FFFFFF"
                      className="font-mono"
                    >
                      {metrics.claims}
                    </text>
                  </g>
                );
              })()}
              {visibleSeries.approved && trendChart.approvedPts.length > 0 && (() => {
                const last = trendChart.approvedPts[trendChart.approvedPts.length - 1];
                return (
                  <g transform={`translate(${last.x + 8}, ${last.y - 10})`}>
                    <rect width="44" height="20" rx="10" fill="#7C3AED" />
                    <text
                      x="22"
                      y="13.5"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#FFFFFF"
                      className="font-mono"
                    >
                      {metrics.approved}
                    </text>
                  </g>
                );
              })()}
            </svg>
          </div>
        </div>

        {/* Insurance Carrier Tracker Vertical Bar Chart */}
        <div
          id="analytics-carrier-panel"
          className="lg:col-span-5 surface-panel p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck size={17} className="text-sky-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)] truncate">
                  {stageTerms.trackerTitle}
                </h2>
                <p className="text-xs text-[var(--text-muted)] truncate">
                  {activeCarrierObj
                    ? `${activeCarrierObj.name} · ${activeCarrierObj.approvalRate}% approval · ${fmtCurrency(activeCarrierObj.avgPayout)} avg.`
                    : 'Click any carrier bar to inspect approval rate & payout'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/leads')}
              className="text-xs font-semibold text-sky-500 dark:text-sky-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              View All
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="grid grid-cols-5 gap-2.5 sm:gap-3.5 items-end h-52 pt-4 px-1">
            {carriers.map((c) => {
              const heightPct = Math.max(18, Math.round((c.count / maxCarrierCount) * 100));
              const isSelected = selectedCarrier === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() =>
                    setSelectedCarrier((prev) => (prev === c.name ? null : c.name))
                  }
                  className={`flex flex-col items-center justify-end h-full gap-2 group focus:outline-none ${
                    selectedCarrier && !isSelected ? 'opacity-50' : ''
                  }`}
                >
                  <span
                    className="font-mono text-sm font-extrabold tabular-nums transition-transform group-hover:-translate-y-0.5"
                    style={{ color: c.accentColor }}
                  >
                    {c.count}
                  </span>
                  <div className="w-full max-w-[54px] flex-1 flex items-end">
                    <div
                      style={{
                        height: `${heightPct}%`,
                        background: `linear-gradient(180deg, ${c.gradientFrom} 0%, ${c.gradientTo} 100%)`,
                        boxShadow: isSelected ? `0 0 22px ${c.accentColor}66` : undefined,
                      }}
                      className={`w-full rounded-t-xl transition-all duration-300 ${
                        isSelected ? 'ring-2 ring-[#8BF000] ring-offset-2 ring-offset-[var(--bg-card)]' : ''
                      }`}
                    />
                  </div>
                  <div className="text-center min-h-[28px] flex flex-col items-center justify-start">
                    <span className="text-[10px] font-bold tracking-tight text-[var(--text-primary)] leading-tight line-clamp-2">
                      {c.name}
                    </span>
                    <span className="text-[9px] font-mono text-[var(--text-muted)] tabular-nums">
                      {c.approvalRate}% ok
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ROW 3: Horizontal Chevron Customer Pipeline + Signup-to-Revenue Funnel (Screenshot 2) */}
      {showPipelineBlocks && (
        <section id="analytics-pipeline-panel" className="grid lg:grid-cols-12 gap-4">
          {/* Customer Pipeline Chevrons */}
          <div className="lg:col-span-7 surface-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-sky-400" />
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Customer Pipeline
                </h2>
              </div>
              <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                Conversion Rate:{' '}
                <strong className="text-[var(--text-primary)]">{metrics.convRate}%</strong>
                <span className="mx-2 text-[var(--text-muted)]">·</span>
                Revenue Potential:{' '}
                <strong className="text-[var(--accent-lime-text)]">
                  {fmtCurrency(metrics.potentialRev)}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {pipelineStages.map((stage, idx) => {
                const Icon = stage.icon;
                const active = selectedPipelineStage === idx;
                return (
                  <button
                    key={stage.key}
                    type="button"
                    onClick={() =>
                      setSelectedPipelineStage((prev) => (prev === idx ? null : idx))
                    }
                    style={{
                      clipPath:
                        idx === 0
                          ? 'polygon(0 0, 88% 0, 100% 50%, 88% 100%, 0 100%)'
                          : 'polygon(0 0, 88% 0, 100% 50%, 88% 100%, 0 100%, 10% 50%)',
                    }}
                    className={`bg-gradient-to-br ${stage.bgGradient} px-3.5 py-4 text-center flex flex-col items-center justify-center gap-1 transition-transform hover:scale-[1.02] ${
                      idx === 4 ? 'text-[#070A05]' : 'text-white'
                    } ${active ? 'ring-2 ring-white/80' : ''}`}
                  >
                    <Icon size={16} className="opacity-90" />
                    <span className="font-display text-xl font-extrabold tabular-nums leading-none">
                      {stage.count}
                    </span>
                    <span className="text-[11px] font-semibold opacity-95 whitespace-nowrap">
                      {stage.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedPipelineStage !== null && pipelineStages[selectedPipelineStage] && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                <span>
                  Stage selected:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {pipelineStages[selectedPipelineStage].label}
                  </strong>{' '}
                  — {pipelineStages[selectedPipelineStage].count.toLocaleString()} accounts (
                  {pipelineStages[selectedPipelineStage].pct}% of total signups)
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/leads')}
                  className="font-semibold text-[var(--accent-lime-text)] hover:underline inline-flex items-center gap-1"
                >
                  Inspect in Leads CRM
                  <ChevronRight size={13} />
                </button>
              </div>
            )}
          </div>

          {/* Signup to Revenue Funnel + Key Metrics */}
          <div
            id="analytics-revenue-panel"
            className="lg:col-span-5 surface-panel p-5 flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers size={16} className="text-[#8BF000]" />
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Signup to Revenue Funnel
                </h2>
              </div>
              <span className="text-xs font-mono font-bold text-[var(--accent-lime-text)] tabular-nums">
                {fmtCurrency(metrics.revenue)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-1 overflow-x-auto py-1">
              {[
                { label: 'Signups', val: String(metrics.signups), color: '#38BDF8', icon: Users },
                { label: isInsuranceTrade ? 'Claims' : 'Qualified', val: String(metrics.claims), color: '#22C55E', icon: ShieldCheck },
                { label: 'Inspect', val: String(metrics.inspections), color: '#F59E0B', icon: CalendarCheck2 },
                { label: 'Approved', val: String(metrics.approved), color: '#A855F7', icon: CheckCircle2 },
                {
                  label: 'Revenue',
                  val:
                    metrics.revenue >= 1_000_000
                      ? `$${(metrics.revenue / 1_000_000).toFixed(2)}M`
                      : fmtCurrency(metrics.revenue),
                  color: '#8BF000',
                  icon: DollarSign,
                },
              ].map((step, i, arr) => {
                const Icon = step.icon;
                return (
                  <div key={step.label} className="flex items-center gap-1 shrink-0">
                    <div className="flex flex-col items-center text-center min-w-[56px]">
                      <span
                        className="h-9 w-9 rounded-full flex items-center justify-center mb-1.5"
                        style={{
                          backgroundColor: `${step.color}22`,
                          color: step.color === '#8BF000' ? 'var(--accent-lime-text)' : step.color,
                          border: `1px solid ${step.color}55`,
                        }}
                      >
                        <Icon size={15} />
                      </span>
                      <span className="font-mono text-xs font-extrabold text-[var(--text-primary)] tabular-nums">
                        {step.val}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">{step.label}</span>
                    </div>
                    {i < arr.length - 1 && (
                      <ArrowRight size={13} className="text-[var(--text-muted)] mb-5 shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Compact Key Metrics Bar from Screenshot 2 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs">
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Claim Approval</div>
                <div className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                  {Math.max(metrics.approvalRate, 46)}%{' '}
                  <span className="text-[10px] text-emerald-500">+5%</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Inspection Conv.</div>
                <div className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                  {Math.min(95, Math.max(metrics.inspRate + 23, 61))}%{' '}
                  <span className="text-[10px] text-emerald-500">+7%</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Rev / Signup</div>
                <div className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                  {fmtCurrency(metrics.revPerSignup)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Avg. Approval</div>
                <div className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                  {metrics.avgDaysToApprove} Days{' '}
                  <span className="text-[10px] text-emerald-500">-2d</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ROW 4: 3-Column Deep Analytics (Rep Leaderboard + Tapered Funnel + Customer Journey Tracker) */}
      {showAcquisitionBlocks && (
        <section className="grid lg:grid-cols-12 gap-4">
          {/* Sales Rep Performance (4 cols) */}
          <div className="lg:col-span-4 surface-panel p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy size={16} className="text-amber-400" />
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Sales Rep Performance
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/reports')}
                className="text-xs font-semibold text-sky-500 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                View All
                <ArrowRight size={12} />
              </button>
            </div>

            <div className="space-y-3.5">
              {reps.map((rep) => {
                const r = 16;
                const circ = 2 * Math.PI * r;
                const dash = (rep.efficiency / 100) * circ;
                const expanded = selectedRepId === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() =>
                      setSelectedRepId((prev) => (prev === rep.id ? null : rep.id))
                    }
                    className={`w-full text-left p-2.5 rounded-xl transition-colors ${
                      expanded
                        ? 'bg-[var(--bg-elevated)] border border-[#8BF000]/45'
                        : 'hover:bg-[var(--bg-elevated)]/70 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="h-10 w-10 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-display text-xs font-bold text-[var(--text-primary)] flex items-center justify-center shrink-0">
                        {rep.initials}
                      </span>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {rep.name}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                            {fmtCurrency(rep.revenue)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
                          {rep.signups} Signups · {rep.claims} {isInsuranceTrade ? 'Claims' : 'Qual'} · {rep.approved} Approved
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--track-bar)] overflow-hidden">
                          <div
                            style={{ width: `${rep.efficiency}%`, backgroundColor: rep.ringColor }}
                            className="h-full rounded-full transition-all duration-300"
                          />
                        </div>
                      </div>

                      {/* Circular Efficiency Gauge Ring (from Screenshot 2) */}
                      <div className="relative h-10 w-10 shrink-0 flex items-center justify-center">
                        <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90">
                          <circle
                            cx="20"
                            cy="20"
                            r={r}
                            fill="none"
                            stroke="var(--track-bar)"
                            strokeWidth="3.5"
                          />
                          <circle
                            cx="20"
                            cy="20"
                            r={r}
                            fill="none"
                            stroke={rep.ringColor}
                            strokeWidth="3.5"
                            strokeDasharray={`${dash} ${circ - dash}`}
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className="absolute text-[10px] font-mono font-bold text-[var(--text-primary)] tabular-nums">
                          {rep.efficiency}%
                        </span>
                      </div>
                    </div>

                    {expanded && (
                      <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>Est. Rep Commission ({trade.defaultCommissionRate}%)</span>
                        <span className="font-mono font-bold text-[var(--accent-lime-text)] tabular-nums">
                          {fmtCurrency(Math.round((rep.revenue * trade.defaultCommissionRate) / 100))}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tapered Signup Pipeline Funnel (4 cols - Screenshot 1) */}
          <div className="lg:col-span-4 surface-panel p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-sky-400" />
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Signup Pipeline
                </h2>
              </div>
              <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                {metrics.convRate}% end-to-end
              </span>
            </div>

            <div className="space-y-2.5 my-auto">
              {pipelineStages.map((stage, idx) => {
                const widthPct = [100, 86, 72, 60, 48][idx];
                const taper = [5, 6, 7, 8, 9][idx];
                return (
                  <button
                    key={stage.key}
                    type="button"
                    onClick={() =>
                      setSelectedPipelineStage((prev) => (prev === idx ? null : idx))
                    }
                    className="w-full grid grid-cols-12 items-center gap-3 group focus:outline-none"
                  >
                    <div className="col-span-7 flex justify-center">
                      <div
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: stage.color,
                          clipPath: `polygon(0 0, 100% 0, ${100 - taper}% 100%, ${taper}% 100%)`,
                        }}
                        className="h-9 flex items-center justify-center transition-transform group-hover:scale-[1.03]"
                      >
                        <span
                          className={`font-mono text-xs font-extrabold tabular-nums ${
                            idx === 4 ? 'text-[#070A05]' : 'text-white'
                          }`}
                        >
                          {stage.count}
                        </span>
                      </div>
                    </div>
                    <div className="col-span-5 text-left">
                      <div className="text-xs font-bold text-[var(--text-primary)] leading-tight">
                        {stage.shortLabel}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                        {stage.count.toLocaleString()} ({stage.pct}%)
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Stage drop-off benchmark</span>
              <span className="font-mono font-semibold text-emerald-500 dark:text-[#8BF000]">
                +4.2% above avg
              </span>
            </div>
          </div>

          {/* Customer Journey Tracker (4 cols - Screenshot 1) */}
          <div
            id="analytics-journey-panel"
            className="lg:col-span-4 surface-panel p-5 flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target size={16} className="text-sky-400" />
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Customer Journey
                </h2>
              </div>
              <select
                value={selectedJourneyIdx}
                onChange={(e) => setSelectedJourneyIdx(Number(e.target.value))}
                aria-label="Select customer account"
                className="rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[#8BF000]"
              >
                {journeys.map((j, idx) => (
                  <option key={j.id} value={idx}>
                    {j.name} {j.code}
                  </option>
                ))}
              </select>
            </div>

            {/* Selected Customer Profile Card with Generated Property Thumbnail */}
            <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <div className="h-14 w-16 rounded-xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-strong)] shrink-0">
                <img
                  src={propertyThumbImg}
                  alt={`${activeJourney.name} property exterior`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                    {activeJourney.name}
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-500 dark:text-[#8BF000] shrink-0">
                    {activeJourney.statusLabel}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate">
                  {activeJourney.code} · {activeJourney.carrier} · {fmtCurrency(activeJourney.estValue)}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {activeJourney.address}
                </div>
              </div>
            </div>

            {/* 5-Step Vertical Milestone Timeline */}
            <div className="space-y-2.5 flex-1">
              {activeJourney.milestones.map((ms) => (
                <div key={ms.label} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ms.status === 'done' ? (
                      <span className="h-5 w-5 rounded-full bg-emerald-500/20 text-emerald-500 dark:text-[#8BF000] flex items-center justify-center shrink-0">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    ) : ms.status === 'active' ? (
                      <span className="h-5 w-5 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
                        <Clock size={12} />
                      </span>
                    ) : (
                      <span className="h-5 w-5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] flex items-center justify-center shrink-0">
                        <Circle size={10} />
                      </span>
                    )}
                    <span
                      className={`truncate ${
                        ms.status === 'pending'
                          ? 'text-[var(--text-muted)]'
                          : 'font-medium text-[var(--text-primary)]'
                      }`}
                    >
                      {ms.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0 tabular-nums">
                    {ms.timestamp}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={handleAdvanceMilestone}
                className="btn-primary text-xs !py-1.5 !px-3.5"
              >
                Advance Milestone
              </button>
              <button
                type="button"
                onClick={() => navigate('/leads')}
                className="text-xs font-semibold text-sky-500 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                Open Profile
                <ArrowRight size={12} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ROW 5: 4-Card Operational Intelligence Row (Geo Heat Map + Recent Activity + Quick Stats + Ask AI) */}
      <section className="grid sm:grid-cols-2 xl:grid-cols-12 gap-4">
        {/* Geographic Signup Heat Map (3 cols) */}
        <div className="xl:col-span-3 surface-panel p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin size={16} className="text-sky-400 shrink-0" />
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                Geographic Heat Map
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/map')}
              className="text-xs font-semibold text-sky-500 dark:text-sky-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              View Map
              <ArrowRight size={12} />
            </button>
          </div>

          <div className="grid grid-cols-12 items-center gap-2">
            {/* Custom Stylized Florida Territory SVG Heat Map */}
            <div className="col-span-6 flex items-center justify-center">
              <svg
                viewBox="0 0 190 190"
                className="w-full max-w-[140px] h-36"
                role="img"
                aria-label="Florida territory signup heat map"
              >
                <defs>
                  <radialGradient id="heatHot">
                    <stop offset="0%" stopColor="#EF4444" stopOpacity="0.95" />
                    <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.65" />
                    <stop offset="80%" stopColor="#8BF000" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="heatWarm">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.88" />
                    <stop offset="55%" stopColor="#8BF000" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Stylized Florida Peninsula Silhouette */}
                <path
                  d="M 16 26 L 96 24 L 114 30 L 124 44 L 136 68 L 146 92 L 154 118 L 156 142 L 150 162 L 141 168 L 130 156 L 122 138 L 112 122 L 99 108 L 93 92 L 94 74 L 84 58 L 62 46 L 34 44 L 16 36 Z"
                  fill="rgba(56, 189, 248, 0.18)"
                  stroke="#38BDF8"
                  strokeOpacity="0.55"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />

                {/* Heat Clusters */}
                {geoAreas.map((area, idx) => {
                  const isFocused = selectedGeoName === area.name;
                  return (
                    <g
                      key={area.name}
                      onClick={() => setSelectedGeoName(area.name)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={area.cx}
                        cy={area.cy}
                        r={isFocused ? area.radius + 4 : area.radius}
                        fill={idx < 2 ? 'url(#heatHot)' : 'url(#heatWarm)'}
                      />
                      <circle
                        cx={area.cx}
                        cy={area.cy}
                        r={isFocused ? 3.8 : 2.5}
                        fill="#FFFFFF"
                        stroke={isFocused ? '#8BF000' : '#0F172A'}
                        strokeWidth="1.2"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Top Areas Breakdown */}
            <div className="col-span-6 space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Top Areas
              </div>
              {geoAreas.map((area, idx) => {
                const active = selectedGeoName === area.name;
                return (
                  <button
                    key={area.name}
                    type="button"
                    onClick={() => setSelectedGeoName(area.name)}
                    className={`w-full flex items-center justify-between gap-1 text-[11px] px-1.5 py-0.5 rounded-md transition-colors ${
                      active
                        ? 'bg-[#8BF000]/15 text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="truncate">
                      {idx + 1}. {area.name}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">{area.pct}%</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]">
            <span>Density scale</span>
            <div className="flex items-center gap-1.5">
              <span>Low</span>
              <span className="h-2 w-16 rounded-full bg-gradient-to-r from-sky-500 via-[#8BF000] via-amber-400 to-rose-500" />
              <span>High</span>
            </div>
          </div>
        </div>

        {/* Recent Activity Feed (3 cols) */}
        <div className="xl:col-span-3 surface-panel p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap size={16} className="text-amber-400" />
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Recent Activity
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/calls')}
              className="text-xs font-semibold text-sky-500 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
            >
              View All
              <ArrowRight size={12} />
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {activities.map((item) => {
              const toneCls =
                item.tone === 'lime'
                  ? 'bg-[#8BF000]/18 text-[var(--accent-lime-text)]'
                  : item.tone === 'emerald'
                  ? 'bg-emerald-500/18 text-emerald-500'
                  : item.tone === 'amber'
                  ? 'bg-amber-500/18 text-amber-500'
                  : item.tone === 'violet'
                  ? 'bg-violet-500/18 text-violet-500'
                  : 'bg-sky-500/18 text-sky-500';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="w-full flex items-start justify-between gap-2 text-left hover:bg-[var(--bg-elevated)]/70 p-1.5 -mx-1.5 rounded-lg transition-colors"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${toneCls}`}
                    >
                      <CheckCircle2 size={13} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {item.title}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] whitespace-nowrap shrink-0 mt-0.5 tabular-nums">
                    {item.timeAgo}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Stats Circular Gauges (3 cols) */}
        <div className="xl:col-span-3 surface-panel p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-sky-400" />
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Quick Stats
              </h2>
            </div>
            <span className="text-[11px] font-mono text-[var(--text-muted)]">{range}</span>
          </div>

          <div className="grid grid-cols-3 gap-2 my-auto">
            {[
              { label: isInsuranceTrade ? 'Claim Filing' : 'Qualified', pct: metrics.claimRate, color: '#22C55E' },
              { label: 'Approval Rate', pct: metrics.approvalRate, color: '#F59E0B' },
              { label: 'Conversion', pct: metrics.convRate, color: '#A855F7' },
            ].map((g) => {
              const r = 27;
              const circ = 2 * Math.PI * r;
              const dash = (Math.min(100, g.pct) / 100) * circ;
              return (
                <div key={g.label} className="flex flex-col items-center text-center gap-2">
                  <div className="relative h-16 w-16 flex items-center justify-center">
                    <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90">
                      <circle
                        cx="32"
                        cy="32"
                        r={r}
                        fill="none"
                        stroke="var(--track-bar)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="32"
                        cy="32"
                        r={r}
                        fill="none"
                        stroke={g.color}
                        strokeWidth="6"
                        strokeDasharray={`${dash} ${circ - dash}`}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="absolute font-mono text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                      {g.pct}%
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] leading-tight">
                    {g.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Avg. Job Size</span>
            <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
              {fmtCurrency(metrics.avgJob)}
            </span>
          </div>
        </div>

        {/* Ask AI Jarvis Card (3 cols - Screenshot 1 bottom-right) */}
        <div className="xl:col-span-3 surface-panel overflow-hidden flex flex-col justify-between">
          <div className="relative h-24 w-full bg-[#090B0D] overflow-hidden">
            <img
              src={aiAssistantImg}
              alt="AI Jarvis analytics intelligence visual"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-end p-3.5">
              <div className="flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-[#8BF000] text-[#070A05] flex items-center justify-center shrink-0">
                  <Sparkles size={14} />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-white leading-none">
                    Ask AI Jarvis
                  </h2>
                  <p className="text-[10px] text-white/75 mt-0.5">
                    Instant pipeline &amp; rep intelligence
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                handleAskAiSubmit(
                  `Which rep generated the most ${isInsuranceTrade ? 'insurance signups' : 'appointments'} this month?`
                )
              }
              className="w-full text-left p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:border-[#8BF000] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] leading-snug transition-colors flex items-center justify-between gap-2"
            >
              <span>
                Which rep generated the most{' '}
                {isInsuranceTrade ? 'insurance signups' : 'appointments'} this month?
              </span>
              <ChevronRight size={14} className="text-[#8BF000] shrink-0" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskAiSubmit();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Ask about revenue or reps..."
                className="field-input !py-2 !text-xs flex-1"
              />
              <button
                type="submit"
                disabled={!aiQuestion.trim()}
                className="h-9 w-9 rounded-xl bg-[#8BF000] hover:bg-[#9DFF14] disabled:opacity-45 text-[#070A05] flex items-center justify-center shrink-0 transition-colors"
                aria-label="Ask AI Jarvis"
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
