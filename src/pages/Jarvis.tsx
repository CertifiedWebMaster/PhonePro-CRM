import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Send,
  Loader2,
  ArrowUpRight,
  RefreshCw,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import {
  fetchCalls,
  fetchEstimates,
  fetchJobs,
  fetchLeads,
  fetchLists,
  fetchTeamUsers,
} from '../lib/db';
import { askJarvis, type JarvisResponse } from '../lib/ai';
import { focusElement } from '../lib/scrollFocus';
import { PageHeader } from '../components/PageHeader';
import {
  fmtCurrency,
  type CallLog,
  type DialList,
  type Estimate,
  type Job,
  type Lead,
  type UserProfile,
} from '../types';

interface JarvisMessage {
  id: string;
  role: 'user' | 'jarvis';
  text: string;
  response?: JarvisResponse;
  timestamp: string;
}

const QUICK_PROMPTS = [
  "Show me all leads that haven't been called yet",
  'Which reps booked the most appointments?',
  "Give me today's callbacks and scheduled follow-ups",
  "Show me estimates that haven't closed yet",
  'Which deals are most likely to close this week?',
  'Summarize total pipeline value, revenue, and rep commissions owed',
];

export function Jarvis() {
  const { profile } = useAuth();
  const { trade } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const consumedPromptRef = useRef<string | null>(null);

  const [loadingCtx, setLoadingCtx] = useState(true);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [lists, setLists] = useState<DialList[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [team, setTeam] = useState<UserProfile[]>([]);

  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<JarvisMessage[]>([]);

  const loadWorkspaceData = async () => {
    if (!profile) return;
    setLoadingCtx(true);
    try {
      const [ls, cs, dl, est, jb, tm] = await Promise.all([
        fetchLeads(profile).catch(() => []),
        fetchCalls(profile).catch(() => []),
        fetchLists(profile).catch(() => []),
        fetchEstimates(profile).catch(() => []),
        fetchJobs(profile).catch(() => []),
        profile.role === 'admin' ? fetchTeamUsers().catch(() => []) : Promise.resolve([]),
      ]);
      setLeads(ls);
      setCalls(cs);
      setLists(dl);
      setEstimates(est);
      setJobs(jb);
      setTeam(tm);
    } finally {
      setLoadingCtx(false);
    }
  };

  useEffect(() => {
    void loadWorkspaceData();
  }, [profile]);

  const workspaceSnapshot = useMemo(() => {
    const calledContactIds = new Set(calls.map((c) => c.contactId));
    const uncalledLeads = leads
      .filter((l) => !calledContactIds.has(l.contactId))
      .slice(0, 15)
      .map((l) => ({ name: l.name, phone: l.phone, status: l.status, address: l.address, agent: l.agentName }));

    const repStats: Record<string, { calls: number; appointments: number; revenue: number }> = {};
    calls.forEach((c) => {
      const k = c.agentName || 'Unassigned';
      if (!repStats[k]) repStats[k] = { calls: 0, appointments: 0, revenue: 0 };
      repStats[k].calls += 1;
      if (c.outcome === 'appointment') repStats[k].appointments += 1;
    });
    jobs.forEach((j) => {
      const k = j.assignedToName || j.createdByName || 'Unassigned';
      if (!repStats[k]) repStats[k] = { calls: 0, appointments: 0, revenue: 0 };
      repStats[k].revenue += j.jobValue;
    });

    return {
      activeTrade: trade.name,
      totals: {
        leadsCount: leads.length,
        callsCount: calls.length,
        dialListsCount: lists.length,
        pendingQueueContacts: lists.reduce((s, l) => s + l.pendingCount, 0),
        estimatesCount: estimates.length,
        openEstimatesTotal: estimates
          .filter((e) => e.status === 'draft' || e.status === 'sent' || e.status === 'viewed')
          .reduce((s, e) => s + e.total, 0),
        jobsCount: jobs.length,
        jobsRevenue: jobs.reduce((s, j) => s + j.jobValue, 0),
        commissionsOwed: jobs
          .filter((j) => j.paymentStatus !== 'paid')
          .reduce((s, j) => s + j.commissionAmount, 0),
        teamCount: team.length,
      },
      uncalledLeads,
      callbacks: leads
        .filter((l) => l.status === 'callback' || Boolean(l.callbackAt))
        .slice(0, 15)
        .map((l) => ({ name: l.name, phone: l.phone, callbackAt: l.callbackAt, notes: l.notes.slice(0, 120) })),
      appointments: leads
        .filter((l) => l.status === 'appointment' || Boolean(l.appointmentAt))
        .slice(0, 15)
        .map((l) => ({ name: l.name, appointmentAt: l.appointmentAt, address: l.address, agent: l.agentName })),
      openEstimates: estimates
        .filter((e) => e.status !== 'signed' && e.status !== 'declined')
        .slice(0, 15)
        .map((e) => ({ title: e.title, customer: e.leadName, total: e.total, status: e.status })),
      activeJobs: jobs.slice(0, 15).map((j) => ({
        title: j.title,
        customer: j.customerName,
        stage: j.stage,
        value: j.jobValue,
        commission: j.commissionAmount,
        paymentStatus: j.paymentStatus,
      })),
      repLeaderboard: repStats,
    };
  }, [leads, calls, lists, estimates, jobs, team, trade.name]);

  const handleAsk = async (promptText?: string) => {
    const q = (promptText ?? input).trim();
    if (!q || asking) return;
    setInput('');
    const userMsg: JarvisMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setAsking(true);
    try {
      const res = await askJarvis({
        question: q,
        tradeName: trade.name,
        context: workspaceSnapshot,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `j_${Date.now()}`,
          role: 'jarvis',
          text: res.answer,
          response: res,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Jarvis request failed.');
    } finally {
      setAsking(false);
    }
  };

  useEffect(() => {
    const state = location.state as { initialPrompt?: string } | null;
    const prompt = state?.initialPrompt?.trim();
    if (prompt && !loadingCtx && consumedPromptRef.current !== prompt) {
      consumedPromptRef.current = prompt;
      void handleAsk(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, loadingCtx]);

  useEffect(() => {
    if (messages.length === 0) return;
    const latest = messages[messages.length - 1];
    focusElement(`jarvis-msg-${latest.id}`, { block: 'end', highlight: latest.role === 'jarvis', delayMs: 60 });
  }, [messages]);

  return (
    <div>
      <PageHeader
        title="Total Business Center"
        subtitle={`AI Jarvis live workspace intelligence for ${trade.name} — ask about leads, callbacks, rep performance, open estimates, and revenue.`}
        actions={
          <button
            type="button"
            onClick={() => void loadWorkspaceData()}
            disabled={loadingCtx}
            className="btn-secondary text-xs"
          >
            <RefreshCw size={14} className={loadingCtx ? 'animate-spin' : ''} />
            Sync Live Data
          </button>
        }
      />

      {/* Live Context Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          { label: 'Indexed Leads', val: String(leads.length) },
          { label: 'Calls Analyzed', val: String(calls.length) },
          { label: 'Open Estimates', val: fmtCurrency(workspaceSnapshot.totals.openEstimatesTotal) },
          { label: 'Active Jobs Value', val: fmtCurrency(workspaceSnapshot.totals.jobsRevenue) },
        ].map((stat) => (
          <div
            key={stat.label}
            className="surface-panel px-4 py-3 flex items-center justify-between gap-2"
          >
            <div>
              <div className="text-[11px] text-[var(--text-secondary)]">{stat.label}</div>
              <div className="font-display text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                {loadingCtx ? '—' : stat.val}
              </div>
            </div>
            <Database size={16} className="text-[#8BF000] shrink-0" />
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Quick Commands */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="surface-panel p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-[#8BF000]" />
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Executive Quick Commands
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Tap any prompt to query your live Firestore workspace immediately.
            </p>
            <div className="space-y-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={asking}
                  onClick={() => void handleAsk(q)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] hover:border-[#8BF000] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors flex items-center justify-between gap-2"
                >
                  <span>{q}</span>
                  <ArrowUpRight size={14} className="text-[#8BF000] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right: Interactive Jarvis Console */}
        <section className="lg:col-span-8 surface-panel flex flex-col min-h-[540px] max-h-[680px]">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-xl bg-[#8BF000] text-[#070A05] flex items-center justify-center">
                <Sparkles size={16} />
              </span>
              <div>
                <div className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Jarvis · Live Operations AI
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Grounded on live leads, calls, estimates, jobs &amp; team metrics
                </div>
              </div>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Clear chat
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-[#8BF000]/15 text-[#8BF000] flex items-center justify-center">
                  <Sparkles size={22} />
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Ask Jarvis anything about your {trade.shortName} business
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md">
                  Jarvis inspects your real leads, outbound calls, open estimates, jobs, and team
                  activity to give concrete answers and one-click next actions.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  id={`jarvis-msg-${msg.id}`}
                  className={`flex flex-col rounded-2xl ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#8BF000] text-[#070A05] font-semibold'
                        : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] space-y-3'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {msg.response && msg.response.highlights.length > 0 && (
                      <ul className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                        {msg.response.highlights.map((h, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                            <CheckCircle2 size={13} className="text-[#8BF000] mt-0.5 shrink-0" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {msg.response && msg.response.recommendedActions.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.response.recommendedActions.map((act, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => navigate(act.route || '/')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#8BF000]/15 border border-[#8BF000]/40 text-[#8BF000] hover:bg-[#8BF000] hover:text-[#070A05] text-xs font-bold transition-colors"
                          >
                            <span>{act.label}</span>
                            <ArrowUpRight size={13} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] mt-1 px-1">
                    {msg.role === 'user' ? 'You' : 'Jarvis'} · {msg.timestamp}
                  </span>
                </div>
              ))
            )}

            {asking && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] px-2">
                <Loader2 size={14} className="animate-spin text-[#8BF000]" />
                <span>Jarvis is analyzing live workspace data…</span>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk();
            }}
            className="p-4 border-t border-[var(--border-subtle)] flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Jarvis (e.g. Show me estimates that haven't closed...)"
              className="field-input flex-1"
            />
            <button type="submit" disabled={asking || !input.trim()} className="btn-primary !px-5">
              {asking ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              <span>Ask</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
