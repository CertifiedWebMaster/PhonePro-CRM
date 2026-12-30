import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Activity,
  PhoneOutgoing,
  Radio,
  ListChecks,
  History,
  UserCheck,
  MessageSquareText,
  MapPin,
  CalendarDays,
  FileSpreadsheet,
  Briefcase,
  Sparkles,
  Users,
  BarChart3,
  Plug,
  Settings,
  LogOut,
  ShieldAlert,
  Search,
  Upload,
  Plus,
  Sun,
  Moon,
  ChevronDown,
  Menu,
  X,
  Zap,
  GitBranch,
  Building2,
  Trophy,
  Filter,
  Map,
  Bell,
  FileDown,
  CalendarClock,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { upsertAgentPresence } from '../lib/db';
import { signOutUser } from '../lib/firebase';
import { useTheme } from '../lib/theme';
import { useWorkspace } from '../lib/workspace';
import { ALL_TRADES, type TradeId } from '../lib/trades';
import { toast } from 'sonner';

interface NavEntry {
  to: string;
  label: string;
  icon: typeof LayoutGrid;
  end?: boolean;
  adminOnly?: boolean;
  badge?: string;
}

const TRACKER_ITEMS: NavEntry[] = [
  { to: '/', label: 'Executive Dashboard', icon: LayoutGrid, end: true },
  { to: '/customer-tracker', label: 'Customer Tracker', icon: Users },
  { to: '/pipeline-17', label: '17-Stage Pipeline', icon: GitBranch },
  { to: '/carriers', label: 'Insurance Carriers', icon: Building2 },
  { to: '/leaderboard', label: 'Sales Leaderboard', icon: Trophy },
  { to: '/funnel', label: 'Conversion Funnel', icon: Filter },
  { to: '/heat-map', label: 'Florida Heat Map', icon: Map },
  { to: '/alerts', label: 'Automated Alerts', icon: Bell },
  { to: '/jarvis', label: 'AI BI Assistant', icon: Sparkles },
  { to: '/reports', label: 'Reports & Exports', icon: FileDown },
];

const NAV_ITEMS: NavEntry[] = [
  { to: '/analytics', label: 'Analytics', icon: Activity },
  { to: '/dialer', label: 'Power Dialer', icon: PhoneOutgoing },
  { to: '/live-ops', label: 'Live Operations', icon: Radio },
  { to: '/leads', label: 'Leads & CRM', icon: UserCheck },
  { to: '/map', label: 'Live Map', icon: MapPin },
  { to: '/permit-scraper', label: 'Permit Scraper', icon: CalendarClock, badge: '12AM' },
  { to: '/lists', label: 'Contact Lists', icon: ListChecks },
  { to: '/campaigns', label: 'Mass Text', icon: MessageSquareText },
  { to: '/calls', label: 'Call History', icon: History },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/estimates', label: 'Estimates', icon: FileSpreadsheet },
  { to: '/jobs', label: 'Projects & Jobs', icon: Briefcase },
  { to: '/integrations', label: 'Integrations', icon: Plug },
  { to: '/team', label: 'Team & Payouts', icon: Users, adminOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings, adminOnly: true },
];

export function Layout() {
  const { profile } = useAuth();
  const { theme, setTheme } = useTheme();
  const { trade, updateTrade } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);

  const isFullBleed = location.pathname === '/map';

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => !item.adminOnly || profile?.role === 'admin'),
    [profile?.role]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const routes = [...TRACKER_ITEMS, ...visibleNav].filter((n) => n.label.toLowerCase().includes(q));
    const trades = ALL_TRADES.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 3);
    return [
      ...routes.map((r) => ({ type: 'page' as const, label: r.label, sub: 'Navigate to module', to: r.to })),
      ...trades.map((t) => ({
        type: 'trade' as const,
        label: `Switch trade: ${t.name}`,
        sub: t.tagline,
        tradeId: t.id,
      })),
    ].slice(0, 6);
  }, [searchQuery, visibleNav]);

  if (!profile) return null;

  if (profile.suspended) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="surface-panel max-w-md w-full p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-rose-400">
            <ShieldAlert size={20} />
            <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">Account suspended</h1>
          </div>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Your workspace access has been paused by an administrator. Contact your team admin to
            restore access.
          </p>
          <button type="button" className="btn-secondary w-full" onClick={() => void signOutUser()}>
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const handleSignOut = async () => {
    try {
      await upsertAgentPresence(profile, { status: 'offline' }).catch(() => undefined);
      await signOutUser();
    } catch {
      toast.error('Unable to sign out.');
    }
  };

  const handleSelectTrade = async (id: TradeId) => {
    setTradeOpen(false);
    await updateTrade(id);
    const picked = ALL_TRADES.find((t) => t.id === id);
    toast.success(`Switched workspace module to ${picked?.name || id}`);
  };

  const initials = (profile.name || profile.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const SidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Wordmark */}
      <div className="px-5 h-16 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
        <NavLink
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="inline-flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight whitespace-nowrap"
        >
          <span className="h-8 w-8 rounded-xl bg-[#8BF000] text-[#070A05] flex items-center justify-center shrink-0">
            <Zap size={17} strokeWidth={2.5} />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[var(--text-primary)]">
              Reno<span className="text-[#8BF000]">va</span>
            </span>
            <span className="text-[10px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
              Restoration &amp; Roofing
            </span>
          </span>
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-3 space-y-2 overflow-y-auto" aria-label="Primary navigation">
        {/* Renova Restoration & Roofing Command Group */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setTrackerOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-bold tracking-wide text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <span>Renova Command</span>
            <ChevronDown
              size={13}
              className={`transition-transform ${trackerOpen ? 'rotate-0' : '-rotate-90'}`}
            />
          </button>
          {trackerOpen && (
            <div className="space-y-0.5">
              {TRACKER_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3.5 py-2 rounded-xl text-[13px] transition-all whitespace-nowrap ${
                        isActive
                          ? 'bg-[#8BF000] text-[#070A05] font-bold shadow-[0_0_20px_rgba(139,240,0,0.16)]'
                          : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:bg-white/[0.04]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon size={15} className="shrink-0" strokeWidth={isActive ? 2.4 : 2} />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          )}
        </div>

        {/* Core Dialer & Operations Modules */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-0.5">
          <div className="px-3 py-1 text-[11px] font-bold tracking-wide text-[var(--text-muted)]">
            Operations Suite
          </div>
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl text-[13px] transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-[#8BF000] text-[#070A05] font-bold shadow-[0_0_20px_rgba(139,240,0,0.16)]'
                      : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:bg-white/[0.04]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon size={15} className="shrink-0" strokeWidth={isActive ? 2.4 : 2} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                          isActive
                            ? 'bg-[#070A05]/15 text-[#070A05]'
                            : 'bg-[#8BF000]/15 text-[#8BF000]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Bottom: Light/Dark Switch + Active Trade Card */}
      <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-3 shrink-0">
        {/* Screenshot-matched Light / Dark segmented toggle */}
        <div
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
          role="group"
          aria-label="Color mode"
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              theme === 'light'
                ? 'bg-[#8BF000] text-[#070A05]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sun size={13} />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              theme === 'dark'
                ? 'bg-[#8BF000] text-[#070A05]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Moon size={13} />
            Dark
          </button>
        </div>

        {/* Active Trade Module Card (echoing screenshot's bottom Plan card) */}
        <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#8BF000] shrink-0" />
            <span className="text-xs font-bold text-[var(--text-primary)] truncate">
              {trade.name}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed line-clamp-2">
            {trade.tagline}
          </p>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              navigate(profile.role === 'admin' ? '/settings' : '/jarvis');
            }}
            className="w-full py-2 rounded-xl bg-[#8BF000] hover:bg-[#9DFF14] text-[#070A05] text-xs font-bold transition-colors"
          >
            {profile.role === 'admin' ? 'All-Trades Setup' : 'Open AI Jarvis'}
          </button>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-rose-500/50 hover:text-rose-400 text-xs font-semibold text-[var(--text-secondary)] transition-colors"
        >
          <LogOut size={14} />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:pl-64">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] z-30">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] h-full z-10">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Top Utility Bar (Screenshot-inspired search + trade picker + Upload + Lime CTA + Avatar) */}
      <header className="sticky top-0 z-20 h-16 bg-[var(--bg-sidebar)]/95 backdrop-blur border-b border-[var(--border-subtle)] px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0 max-w-md">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] shrink-0"
            aria-label="Open navigation"
          >
            <Menu size={18} />
          </button>

          {/* Search box */}
          <div className="relative flex-1 min-w-0">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search modules, trades, tools..."
              className="w-full h-10 pl-10 pr-4 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#8BF000]"
            />
            {searchOpen && searchMatches.length > 0 && (
              <div className="absolute left-0 right-0 top-12 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-strong)] shadow-2xl overflow-hidden z-40">
                {searchMatches.map((m, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onMouseDown={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                      if (m.type === 'page') {
                        navigate(m.to);
                      } else {
                        void handleSelectTrade(m.tradeId);
                      }
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#8BF000]/10 transition-colors flex flex-col border-b last:border-b-0 border-[var(--border-subtle)]"
                  >
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{m.label}</span>
                    <span className="text-[11px] text-[var(--text-secondary)] truncate">{m.sub}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right utility actions matching screenshot */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Active Trade Switcher */}
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setTradeOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] hover:border-[#8BF000] text-xs font-semibold text-[var(--text-primary)] transition-colors whitespace-nowrap"
            >
              <span className="h-2 w-2 rounded-full bg-[#8BF000]" />
              <span>{trade.shortName}</span>
              <ChevronDown size={13} className="text-[var(--text-secondary)]" />
            </button>
            {tradeOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setTradeOpen(false)} />
                <div className="absolute right-0 top-11 w-64 max-h-80 overflow-y-auto rounded-2xl bg-[var(--bg-card)] border border-[var(--border-strong)] shadow-2xl p-1.5 z-40">
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                    Switch Business Trade ({ALL_TRADES.length})
                  </div>
                  {ALL_TRADES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void handleSelectTrade(t.id)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex items-center justify-between ${
                        t.id === trade.id
                          ? 'bg-[#8BF000] text-[#070A05] font-bold'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <span>{t.name}</span>
                      <span className="text-[10px] opacity-75">{t.defaultCommissionRate}%</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/lists')}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] hover:border-[#8BF000] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            <Upload size={13} />
            Upload List
          </button>

          <button
            type="button"
            onClick={() => navigate('/estimates')}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#8BF000] hover:bg-[#9DFF14] text-[#070A05] text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Plus size={14} strokeWidth={2.5} />
            <span className="hidden sm:inline">New Estimate</span>
            <span className="sm:hidden">Estimate</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/jarvis')}
            title="AI Jarvis Assistant"
            className="h-9 w-9 rounded-full bg-[#8BF000]/15 border border-[#8BF000]/40 text-[#8BF000] hover:bg-[#8BF000] hover:text-[#070A05] flex items-center justify-center transition-colors shrink-0"
          >
            <Sparkles size={15} />
          </button>

          {/* Profile chip + Sign out */}
          <div className="flex items-center gap-2 pl-2 ml-1 border-l border-[var(--border-subtle)]">
            <div className="h-9 w-9 rounded-full bg-[#8BF000] text-[#070A05] font-display font-bold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="hidden xl:block min-w-0 max-w-[120px]">
              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {profile.name}
              </div>
              <div className="text-[10px] text-[var(--text-secondary)] capitalize truncate">
                {profile.role}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="p-2 rounded-full text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              aria-label="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main
        className={
          isFullBleed
            ? 'w-full h-[calc(100vh-4rem)]'
            : 'max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-7 py-6'
        }
      >
        <Outlet />
      </main>
    </div>
  );
}
