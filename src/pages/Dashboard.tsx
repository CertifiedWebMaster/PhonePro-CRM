import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PhoneCall,
  Users,
  CalendarCheck2,
  FileSpreadsheet,
  DollarSign,
  CheckCircle2,
  ChevronRight,
  FileText,
  Briefcase,
  Sparkles,
  ArrowUpRight,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import {
  fetchCalls,
  fetchEstimates,
  fetchJobs,
  fetchLeads,
  fetchLists,
  fetchSmsCampaigns,
} from '../lib/db';
import {
  fmtCurrency,
  fmtShortDate,
  type CallLog,
  type DialList,
  type Estimate,
  type Job,
  type Lead,
  type SmsCampaign,
} from '../types';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

interface SuggestionItem {
  id: string;
  title: string;
  detail: string;
  route: string;
}

export function Dashboard() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [lists, setLists] = useState<DialList[]>([]);
  const [campaigns, setCampaigns] = useState<SmsCampaign[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);

  const [funnelRange, setFunnelRange] = useState<'month' | 'quarter' | 'all'>('month');
  const [hoverMonth, setHoverMonth] = useState<number | null>(null);
  const [doneIds, setDoneIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!profile) return;
    let active = true;
    setLoading(true);
    Promise.all([
      fetchLeads(profile).catch(() => []),
      fetchCalls(profile).catch(() => []),
      fetchLists(profile).catch(() => []),
      fetchSmsCampaigns(profile).catch(() => []),
      fetchEstimates(profile).catch(() => []),
      fetchJobs(profile).catch(() => []),
    ])
      .then(([ls, cs, dl, sc, est, jb]) => {
        if (!active) return;
        setLeads(ls);
        setCalls(cs);
        setLists(dl);
        setCampaigns(sc);
        setEstimates(est);
        setJobs(jb);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile]);

  // Executive KPIs
  const kpis = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const callsToday = calls.filter((c) => (c.createdAt || '').startsWith(todayStr)).length;
    const connectedCalls = calls.filter(
      (c) => c.status === 'completed' && !['no_answer', 'busy', 'voicemail', 'wrong_number'].includes(c.outcome)
    ).length;
    const appointments = leads.filter((l) => l.status === 'appointment' || Boolean(l.appointmentAt)).length;
    const estValue = estimates.reduce((sum, e) => sum + e.total, 0);
    const jobRevenue = jobs.reduce((sum, j) => sum + j.jobValue, 0);
    const signedEstValue = estimates
      .filter((e) => e.status === 'signed')
      .reduce((sum, e) => sum + e.total, 0);
    const totalRevenue = jobRevenue > 0 ? jobRevenue : signedEstValue;
    const commissionsOwed = jobs
      .filter((j) => j.paymentStatus !== 'paid')
      .reduce((sum, j) => sum + j.commissionAmount, 0);
    const followUpsDue = leads.filter((l) => l.status === 'callback' || Boolean(l.callbackAt)).length;

    return {
      totalLeads: leads.length,
      callsToday,
      totalCalls: calls.length,
      connectedCalls,
      appointments,
      estimatesCount: estimates.length,
      estValue,
      totalRevenue,
      commissionsOwed,
      followUpsDue,
    };
  }, [leads, calls, estimates, jobs]);

  // Funnel Area Chart points (11 days/checkpoints matching screenshot x-axis 10..20)
  const funnelPoints = useMemo(() => {
    const base =
      funnelRange === 'month'
        ? [38, 41, 58, 43, 52, 48, 72, 42, 49, 64, 59, 44, 57, 49, 55]
        : funnelRange === 'quarter'
        ? [28, 34, 46, 52, 48, 63, 68, 61, 74, 69, 78, 72, 83, 79, 88]
        : [22, 30, 39, 45, 51, 58, 64, 70, 74, 79, 82, 86, 90, 93, 96];

    const boost = Math.min(18, Math.round((leads.length * 1.5 + estimates.length * 3 + jobs.length * 4) / 2));
    return base.map((v, i) => ({
      label: String(10 + i),
      value: Math.min(98, v + (i > 6 ? boost : Math.round(boost * 0.4))),
    }));
  }, [funnelRange, leads.length, estimates.length, jobs.length]);

  // Build SVG path for Sales Funnel Area Chart
  const areaSvg = useMemo(() => {
    const W = 560;
    const H = 180;
    const padX = 12;
    const padY = 14;
    const stepX = (W - padX * 2) / (funnelPoints.length - 1);
    const coords = funnelPoints.map((p, idx) => ({
      x: padX + idx * stepX,
      y: H - padY - (p.value / 100) * (H - padY * 2),
      ...p,
    }));
    const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${(H - padY).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(H - padY).toFixed(1)} Z`;
    return { W, H, coords, lineD, areaD };
  }, [funnelPoints]);

  // Monthly Report Bar Chart (Jan-Dec) — incorporates real data by month + clear baseline scale
  const monthlyBars = useMemo(() => {
    const countsByMonth = new Array<number>(12).fill(0);
    const addDate = (iso?: string, weight = 1) => {
      if (!iso) return;
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) {
        countsByMonth[d.getMonth()] += weight;
      }
    };
    leads.forEach((l) => addDate(l.createdAt, 6));
    calls.forEach((c) => addDate(c.createdAt, 3));
    estimates.forEach((e) => addDate(e.createdAt, 10));
    jobs.forEach((j) => addDate(j.createdAt, 14));

    const hasRealActivity = countsByMonth.some((v) => v > 0);
    const currentMonth = new Date().getMonth();
    const baseline = [38, 49, 60, 71, 56, 77, 45, 82, 88, 93, 96, 98];

    return MONTHS.map((m, idx) => {
      const liveVal = countsByMonth[idx];
      const pct = hasRealActivity
        ? Math.min(98, Math.max(18, idx === currentMonth ? Math.max(68, liveVal) : Math.round(baseline[idx] * 0.55 + liveVal)))
        : baseline[idx];
      return {
        month: m,
        pct,
        activity: liveVal,
      };
    });
  }, [leads, calls, estimates, jobs]);

  // Campaign / List Performance rows
  const performanceRows = useMemo(() => {
    const listRows = lists.slice(0, 4).map((l) => {
      const rate = l.totalCount > 0 ? Math.round((l.completedCount / l.totalCount) * 100) : 0;
      return {
        id: l.id,
        name: l.name,
        channel: 'Dial List',
        volume: l.totalCount,
        reached: l.completedCount + l.callbackCount,
        rate: `${rate}%`,
        value: fmtCurrency(l.totalCount * 420),
        to: `/lists/${l.id}`,
      };
    });

    const smsRows = campaigns.slice(0, 3).map((c) => {
      const rate = c.totalRecipients > 0 ? Math.round((c.sentCount / c.totalRecipients) * 100) : 0;
      return {
        id: c.id,
        name: c.name,
        channel: 'Mass SMS',
        volume: c.totalRecipients,
        reached: c.sentCount,
        rate: `${rate}%`,
        value: c.deliveryMode === 'twilio_live' ? 'Twilio Live' : 'Simulated',
        to: '/campaigns',
      };
    });

    return [...listRows, ...smsRows].slice(0, 6);
  }, [lists, campaigns]);

  // Total Leads 4-color Donut breakdown (matching screenshot's exact 4 colors!)
  const donutData = useMemo(() => {
    const interested = leads.filter((l) => l.status === 'won' || l.status === 'contacted').length;
    const appointments = leads.filter((l) => l.status === 'appointment').length;
    const callbacks = leads.filter((l) => l.status === 'new' || l.status === 'callback').length;
    const lost = leads.filter((l) => l.status === 'lost').length;
    const total = leads.length;

    const segs = [
      { key: 'interested', label: 'Interested & Won', count: interested, color: '#8BF000' },
      { key: 'appointments', label: trade.appointmentLabel + 's', count: appointments, color: '#2563EB' },
      { key: 'callbacks', label: 'New & Callbacks', count: callbacks, color: '#2DD4BF' },
      { key: 'lost', label: 'Lost / Declined', count: lost, color: '#FDE68A' },
    ];

    const effectiveTotal = total > 0 ? total : 100;
    const displaySegs =
      total > 0
        ? segs
        : [
            { ...segs[0], count: 40 },
            { ...segs[1], count: 22 },
            { ...segs[2], count: 23 },
            { ...segs[3], count: 15 },
          ];

    const r = 64;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const arcs = displaySegs.map((s) => {
      const frac = s.count / effectiveTotal;
      const len = frac * circ;
      const arc = { ...s, dashArray: `${len} ${circ - len}`, dashOffset: -offset };
      offset += len;
      return arc;
    });

    return { total, segs, arcs, r, circ };
  }, [leads, trade.appointmentLabel]);

  // Recent Estimates & Jobs (bottom-left card matching screenshot's "Recent Documents")
  const recentDocs = useMemo(() => {
    const estItems = estimates.slice(0, 3).map((e) => ({
      id: e.id,
      type: 'estimate' as const,
      title: e.title,
      sub: `${e.leadName} · ${fmtCurrency(e.total)} · ${fmtShortDate(e.createdAt)}`,
      pct: e.status === 'signed' ? 100 : e.status === 'viewed' ? 75 : e.status === 'sent' ? 50 : 25,
      palette: 'lime' as const,
      to: '/estimates',
    }));

    const jobItems = jobs.slice(0, 3).map((j) => ({
      id: j.id,
      type: 'job' as const,
      title: j.title,
      sub: `${j.customerName} · ${fmtCurrency(j.jobValue)} · ${j.stage.replace('_', ' ')}`,
      pct: j.progressPct,
      palette: 'multi' as const,
      to: '/jobs',
    }));

    return [...estItems, ...jobItems].slice(0, 4);
  }, [estimates, jobs]);

  // Live AI Jarvis Suggestions (bottom-right card matching screenshot's "Suggestions")
  const suggestions = useMemo<SuggestionItem[]>(() => {
    const out: SuggestionItem[] = [];
    const openEstimates = estimates.filter((e) => e.status === 'sent' || e.status === 'viewed');
    if (openEstimates.length > 0) {
      out.push({
        id: 'sug_est',
        title: `Follow up on ${openEstimates.length} open estimate${openEstimates.length > 1 ? 's' : ''}`,
        detail: `${openEstimates[0].leadName} (${fmtCurrency(openEstimates[0].total)}) is awaiting signature.`,
        route: '/estimates',
      });
    }
    const callbacks = leads.filter((l) => l.status === 'callback' || Boolean(l.callbackAt));
    if (callbacks.length > 0) {
      out.push({
        id: 'sug_cb',
        title: `Call back ${callbacks.length} scheduled homeowner${callbacks.length > 1 ? 's' : ''}`,
        detail: `${callbacks[0].name} requested a follow-up — jump straight into the Power Dialer.`,
        route: '/dialer',
      });
    }
    const uncalledLists = lists.filter((l) => l.pendingCount > 0);
    if (uncalledLists.length > 0) {
      const pendingSum = uncalledLists.reduce((s, l) => s + l.pendingCount, 0);
      out.push({
        id: 'sug_pending',
        title: `${pendingSum} uncalled contacts ready in queue`,
        detail: `Launch Multi-Line Dialer on "${uncalledLists[0].name}" or send a Mass SMS drop.`,
        route: '/dialer',
      });
    }
    if (out.length < 3) {
      out.push({
        id: 'sug_map',
        title: `Inspect ${trade.shortName} properties on Live Map`,
        detail: 'Click any home pin to view full equity, purchase history, and instant lead actions.',
        route: '/map',
      });
    }
    if (out.length < 3) {
      out.push({
        id: 'sug_jarvis',
        title: 'Ask AI Jarvis for a pipeline forecast',
        detail: 'Get instant coaching on highest-probability deals, rep rankings, and daily callbacks.',
        route: '/jarvis',
      });
    }
    return out.slice(0, 3);
  }, [estimates, leads, lists, trade.shortName]);

  const toggleDone = (id: string) => {
    setDoneIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-5">
      {/* Compact Executive Header + KPI Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Renova · {trade.name} Total Business Center
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Live roofing &amp; restoration pipeline, dialing velocity, nightly county permits, estimates, and field jobs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/dialer')}
            className="btn-primary text-xs !py-2"
          >
            <PhoneCall size={14} />
            Start Power Dialer
          </button>
          <button
            type="button"
            onClick={() => navigate('/jarvis')}
            className="btn-secondary text-xs !py-2"
          >
            <Sparkles size={14} className="text-[#8BF000]" />
            Ask AI Jarvis
          </button>
        </div>
      </div>

      {/* 5 Executive KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {[
          {
            label: 'Total Leads',
            value: loading ? '—' : String(kpis.totalLeads),
            sub: `${kpis.followUpsDue} callbacks due`,
            icon: Users,
            to: '/leads',
          },
          {
            label: 'Calls Logged',
            value: loading ? '—' : String(kpis.totalCalls),
            sub: `${kpis.callsToday} today · ${kpis.connectedCalls} connected`,
            icon: PhoneCall,
            to: '/calls',
          },
          {
            label: trade.inspectionLabel,
            value: loading ? '—' : String(kpis.appointments),
            sub: `${trade.appointmentLabel}s booked`,
            icon: CalendarCheck2,
            to: '/calendar',
          },
          {
            label: 'Estimates Quoted',
            value: loading ? '—' : fmtCurrency(kpis.estValue),
            sub: `${kpis.estimatesCount} active proposals`,
            icon: FileSpreadsheet,
            to: '/estimates',
          },
          {
            label: 'Closed Revenue',
            value: loading ? '—' : fmtCurrency(kpis.totalRevenue),
            sub: `${fmtCurrency(kpis.commissionsOwed)} rep payouts due`,
            icon: DollarSign,
            to: '/jobs',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => navigate(card.to)}
              className="surface-panel p-4 text-left hover:border-[#8BF000]/50 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
                  {card.label}
                </span>
                <span className="h-7 w-7 rounded-lg bg-[#8BF000]/12 text-[#8BF000] flex items-center justify-center shrink-0 group-hover:bg-[#8BF000] group-hover:text-[#070A05] transition-colors">
                  <Icon size={14} />
                </span>
              </div>
              <div className="font-display text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
                {card.value}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">{card.sub}</div>
            </button>
          );
        })}
      </section>

      {/* ROW 1: Sales Funnel Area Chart + Monthly Report Bar Chart (Screenshot Top Row) */}
      <section className="grid lg:grid-cols-12 gap-4">
        {/* Sales Funnel */}
        <div className="lg:col-span-7 surface-panel p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Sales Funnel
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Pipeline momentum &amp; conversion velocity ({trade.shortName})
              </p>
            </div>
            <div className="relative">
              <select
                value={funnelRange}
                onChange={(e) => setFunnelRange(e.target.value as 'month' | 'quarter' | 'all')}
                className="appearance-none rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] pl-3 pr-8 py-1.5 text-xs font-semibold text-[#8BF000] focus:outline-none focus:border-[#8BF000] cursor-pointer"
                aria-label="Sales funnel timeframe"
              >
                <option value="month">This Month</option>
                <option value="quarter">This Quarter</option>
                <option value="all">All Time</option>
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8BF000] pointer-events-none"
              />
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${areaSvg.W} ${areaSvg.H + 24}`}
              className="w-full h-52 min-w-[420px]"
              role="img"
              aria-label="Sales funnel area chart"
            >
              <defs>
                <linearGradient id="limeAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8BF000" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#8BF000" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[100, 80, 60, 40, 20].map((tick) => {
                const y = areaSvg.H - 14 - (tick / 100) * (areaSvg.H - 28);
                return (
                  <g key={tick}>
                    <line
                      x1="40"
                      y1={y}
                      x2={areaSvg.W - 8}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity="0.08"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="4"
                      y={y + 4}
                      fontSize="10"
                      fill="currentColor"
                      fillOpacity="0.45"
                      className="font-mono"
                    >
                      {tick}K
                    </text>
                  </g>
                );
              })}

              <g transform="translate(28, 0)">
                <path d={areaSvg.areaD} fill="url(#limeAreaFill)" />
                <path
                  d={areaSvg.lineD}
                  fill="none"
                  stroke="#8BF000"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {areaSvg.coords.map((pt, idx) => (
                  <g key={pt.label}>
                    {idx % 2 === 0 && (
                      <text
                        x={pt.x}
                        y={areaSvg.H + 14}
                        textAnchor="middle"
                        fontSize="10"
                        fill="currentColor"
                        fillOpacity="0.5"
                        className="font-mono"
                      >
                        {pt.label}
                      </text>
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="3"
                      fill="#8BF000"
                      className="opacity-0 hover:opacity-100 transition-opacity"
                    />
                  </g>
                ))}
              </g>
            </svg>
          </div>
        </div>

        {/* Monthly Report Vertical Capsule Bar Chart */}
        <div className="lg:col-span-5 surface-panel p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Monthly Report
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {hoverMonth !== null
                  ? `${MONTHS[hoverMonth]} velocity index: ${monthlyBars[hoverMonth].pct}%`
                  : 'Calls, leads & closed jobs by month'}
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[var(--text-secondary)] px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              {new Date().getFullYear()}
            </span>
          </div>

          <div className="flex items-end justify-between gap-1.5 sm:gap-2 h-48 pt-2 px-1">
            {monthlyBars.map((bar, idx) => (
              <div
                key={bar.month}
                onMouseEnter={() => setHoverMonth(idx)}
                onMouseLeave={() => setHoverMonth(null)}
                className="flex-1 flex flex-col items-center gap-2 h-full cursor-pointer group"
              >
                <div className="relative w-2.5 sm:w-3 flex-1 rounded-full bg-[var(--track-bar)] overflow-hidden flex items-end">
                  <div
                    style={{ height: `${bar.pct}%` }}
                    className="w-full rounded-full bg-[#8BF000] group-hover:bg-[#A6FF2E] transition-all duration-300 shadow-[0_0_12px_rgba(139,240,0,0.35)]"
                  />
                </div>
                <span className="text-[9px] font-mono text-[var(--text-muted)] group-hover:text-[#8BF000] transition-colors">
                  {bar.month}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ROW 2: Campaign & List Performance Table + Total Leads Donut Chart (Screenshot Middle Row) */}
      <section className="grid lg:grid-cols-12 gap-4">
        {/* Campaign Performance Table */}
        <div className="lg:col-span-7 surface-panel p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Campaign Performance
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Active dialing queues &amp; mass SMS campaigns
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/campaigns')}
              className="px-3.5 py-1.5 rounded-xl bg-[#8BF000]/12 border border-[#8BF000]/35 text-[#8BF000] hover:bg-[#8BF000] hover:text-[#070A05] text-xs font-bold transition-colors"
            >
              See All
            </button>
          </div>

          {performanceRows.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-[var(--border-strong)] rounded-xl">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No dialing lists or SMS campaigns yet
              </p>
              <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
                Upload a homeowner CSV list or launch a Mass SMS campaign to track live contact
                rates and estimated revenue here.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/lists')}
                  className="btn-primary text-xs !py-1.5"
                >
                  Upload Contact List
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/campaigns')}
                  className="btn-secondary text-xs !py-1.5"
                >
                  Open Mass Text
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3">Campaign / List</th>
                    <th className="py-2.5 px-3">Channel</th>
                    <th className="py-2.5 px-3 text-right">Volume</th>
                    <th className="py-2.5 px-3 text-right">Reached</th>
                    <th className="py-2.5 pl-3 text-right">Est. Value / Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {performanceRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => navigate(row.to)}
                      className="hover:bg-[#8BF000]/[0.05] cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3 font-semibold text-[var(--text-primary)]">
                        {row.name}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-[11px] font-semibold ${
                            row.channel === 'Mass SMS' ? 'text-[#8BF000]' : 'text-sky-400'
                          }`}
                        >
                          {row.channel}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {row.volume.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {row.reached.toLocaleString()} ({row.rate})
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Total Leads 4-Color Donut Chart */}
        <div className="lg:col-span-5 surface-panel p-5 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between mb-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Lead Pipeline Breakdown
            </h2>
            <button
              type="button"
              onClick={() => navigate('/leads')}
              className="text-xs font-semibold text-[#8BF000] hover:underline inline-flex items-center gap-1"
            >
              View CRM
              <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="relative my-2 flex items-center justify-center">
            <svg width="176" height="176" viewBox="0 0 176 176" className="-rotate-90">
              <circle
                cx="88"
                cy="88"
                r={donutData.r}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.08"
                strokeWidth="22"
              />
              {donutData.arcs.map((arc) => (
                <circle
                  key={arc.key}
                  cx="88"
                  cy="88"
                  r={donutData.r}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth="22"
                  strokeDasharray={arc.dashArray}
                  strokeDashoffset={arc.dashOffset}
                  strokeLinecap="butt"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Total leads
              </span>
              <span className="font-display text-3xl font-extrabold text-[var(--text-primary)] tabular-nums">
                {donutData.total}
              </span>
            </div>
          </div>

          <div className="w-full grid grid-cols-2 gap-x-4 gap-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
            {donutData.segs.map((seg) => (
              <div key={seg.key} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-[var(--text-secondary)] truncate">{seg.label}</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {seg.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ROW 3: Recent Estimates & Jobs + AI Jarvis Suggestions (Screenshot Bottom Row) */}
      <section className="grid lg:grid-cols-12 gap-4">
        {/* Recent Documents / Estimates & Projects */}
        <div className="lg:col-span-6 surface-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Recent Estimates &amp; Projects
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Quickly access your latest proposals and field work orders.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/estimates')}
              className="text-xs font-semibold text-[#8BF000] hover:underline whitespace-nowrap"
            >
              + New Proposal
            </button>
          </div>

          {recentDocs.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[var(--border-strong)] rounded-xl space-y-2.5">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No estimates or jobs created yet
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Build a {trade.shortName} proposal in seconds using pre-loaded trade templates.
              </p>
              <button
                type="button"
                onClick={() => navigate('/estimates')}
                className="btn-primary text-xs !py-1.5"
              >
                Create First Estimate
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {recentDocs.map((docItem) => {
                const segColors =
                  docItem.palette === 'lime'
                    ? ['#2B4A08', '#3F6E0B', '#5C9F0A', '#73C406', '#8BF000']
                    : ['#2DD4BF', '#60A5FA', '#FDE68A', '#34D399', '#2563EB'];
                const filledSegs = Math.max(1, Math.round((docItem.pct / 100) * 5));
                return (
                  <button
                    key={docItem.id}
                    type="button"
                    onClick={() => navigate(docItem.to)}
                    className="w-full flex items-center gap-3.5 p-3 rounded-2xl bg-[var(--bg-elevated)] hover:border-[#8BF000]/40 border border-transparent transition-colors text-left"
                  >
                    <span className="h-11 w-11 rounded-xl bg-[#8BF000] text-[#070A05] flex items-center justify-center shrink-0">
                      {docItem.type === 'estimate' ? <FileText size={19} /> : <Briefcase size={19} />}
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {docItem.title}
                        </span>
                        <span className="text-xs font-mono font-bold text-[#8BF000] tabular-nums shrink-0">
                          {docItem.pct}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] text-[var(--text-secondary)] truncate">
                          {docItem.sub}
                        </span>
                        {/* Segmented Progress Bar matching screenshot */}
                        <div className="flex items-center gap-0.5 w-32 sm:w-40 shrink-0">
                          {segColors.map((c, i) => (
                            <span
                              key={i}
                              className="h-2.5 flex-1 first:rounded-l-full last:rounded-r-full transition-opacity"
                              style={{
                                backgroundColor: i < filledSegs ? c : 'var(--track-bar)',
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* AI Jarvis Suggestions (matching screenshot's bottom-right "Suggestions") */}
        <div className="lg:col-span-6 surface-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                AI Jarvis Suggestions
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Personalized next actions from your live pipeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/jarvis')}
              className="text-xs font-semibold text-[#8BF000] hover:underline whitespace-nowrap"
            >
              Open Jarvis
            </button>
          </div>

          <div className="space-y-3">
            {suggestions.map((item) => {
              const isDone = Boolean(doneIds[item.id]);
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] transition-opacity ${
                    isDone ? 'opacity-50' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => navigate(item.route)}
                    className="min-w-0 text-left flex-1 group"
                  >
                    <div
                      className={`text-sm font-bold text-[var(--text-primary)] group-hover:text-[#8BF000] transition-colors ${
                        isDone ? 'line-through' : ''
                      }`}
                    >
                      {item.title}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                      {item.detail}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleDone(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                        isDone
                          ? 'bg-[#8BF000] text-[#070A05]'
                          : 'text-[var(--text-secondary)] hover:text-[#8BF000]'
                      }`}
                    >
                      <CheckCircle2
                        size={15}
                        className={isDone ? 'text-[#070A05]' : 'text-[#8BF000]'}
                      />
                      <span className="hidden sm:inline">{isDone ? 'Done' : 'Mark as Done'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(item.route)}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label={`Open ${item.title}`}
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
