import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, ErrorBoundary, useAuth } from './lib/auth';
import { signOutUser } from './lib/firebase';
import { ThemeProvider, useTheme } from './lib/theme';
import { WorkspaceProvider } from './lib/workspace';
import { Layout } from './components/Layout';
import { SignIn } from './pages/SignIn';
import { Dashboard } from './pages/Dashboard';
import { Analytics } from './pages/Analytics';
import { CustomerTracker } from './pages/CustomerTracker';
import { Pipeline17 } from './pages/Pipeline17';
import { InsuranceCarriers } from './pages/InsuranceCarriers';
import { SalesLeaderboard } from './pages/SalesLeaderboard';
import { ConversionFunnel } from './pages/ConversionFunnel';
import { FloridaHeatMap } from './pages/FloridaHeatMap';
import { AutomatedAlerts } from './pages/AutomatedAlerts';
import { Dialer } from './pages/Dialer';
import { LiveOps } from './pages/LiveOps';
import { LiveMap } from './pages/LiveMap';
import { PermitScraper } from './pages/PermitScraper';
import { Lists } from './pages/Lists';
import { ListDetail } from './pages/ListDetail';
import { Calls } from './pages/Calls';
import { Leads } from './pages/Leads';
import { Campaigns } from './pages/Campaigns';
import { Calendar } from './pages/Calendar';
import { Estimates } from './pages/Estimates';
import { Jobs } from './pages/Jobs';
import { Jarvis } from './pages/Jarvis';
import { Reports } from './pages/Reports';
import { Integrations } from './pages/Integrations';
import { Team } from './pages/Team';
import { Settings } from './pages/Settings';

function AppRoutes() {
  const { firebaseUser, profile, authReady, error } = useAuth();
  const location = useLocation();
  const rawFrom = (location.state as { from?: string } | null)?.from || '/';
  const returnTo =
    rawFrom.startsWith('/sign-in') || rawFrom.startsWith('/sign-up') ? '/' : rawFrom;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center text-sm text-[var(--text-secondary)]">
        Loading workspace…
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="surface-panel max-w-lg w-full p-6 space-y-4">
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Sign-in error
          </h1>
          <p className="text-xs text-rose-400 break-words leading-relaxed">{error}</p>
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="btn-primary text-xs"
            >
              Sign out &amp; retry
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-secondary text-xs"
            >
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    const requestedPath = `${location.pathname}${location.search}`;
    const isAuthRoute =
      location.pathname.startsWith('/sign-in') || location.pathname.startsWith('/sign-up');
    return (
      <Routes>
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/sign-in/*" element={<SignIn />} />
        <Route path="/sign-up" element={<SignIn />} />
        <Route path="/sign-up/*" element={<SignIn />} />
        <Route
          path="*"
          element={
            <Navigate
              to="/sign-in"
              replace
              state={{ from: !isAuthRoute ? requestedPath : '/' }}
            />
          }
        />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/sign-in" element={<Navigate to={returnTo} replace />} />
      <Route path="/sign-in/*" element={<Navigate to={returnTo} replace />} />
      <Route path="/sign-up" element={<Navigate to={returnTo} replace />} />
      <Route path="/sign-up/*" element={<Navigate to={returnTo} replace />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="customer-tracker" element={<CustomerTracker />} />
        <Route path="pipeline-17" element={<Pipeline17 />} />
        <Route path="carriers" element={<InsuranceCarriers />} />
        <Route path="leaderboard" element={<SalesLeaderboard />} />
        <Route path="funnel" element={<ConversionFunnel />} />
        <Route path="heat-map" element={<FloridaHeatMap />} />
        <Route path="alerts" element={<AutomatedAlerts />} />
        <Route path="dialer" element={<Dialer />} />
        <Route path="power-dialer" element={<Navigate to="/dialer" replace />} />
        <Route path="queue" element={<Navigate to="/dialer" replace />} />
        <Route path="live-ops" element={<LiveOps />} />
        <Route path="map" element={<LiveMap />} />
        <Route path="permit-scraper" element={<PermitScraper />} />
        <Route path="lists" element={<Lists />} />
        <Route path="lists/:id" element={<ListDetail />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="calls" element={<Calls />} />
        <Route path="call-history" element={<Navigate to="/calls" replace />} />
        <Route path="leads" element={<Leads />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="estimates" element={<Estimates />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="jarvis" element={<Jarvis />} />
        <Route path="reports" element={<Reports />} />
        <Route path="integrations" element={<Integrations />} />
        <Route path="team" element={<Team />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function AppToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      toastOptions={{
        style:
          theme === 'dark'
            ? {
                background: '#101215',
                border: '1px solid rgba(139,240,0,0.28)',
                color: '#f5f7f4',
              }
            : {
                background: '#ffffff',
                border: '1px solid rgba(15,23,18,0.14)',
                color: '#0b1109',
              },
      }}
    />
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <WorkspaceProvider>
              {mapsQuotaExceeded && (
                <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
                  <span>
                    Google Maps Platform quota reached. If you are the app owner, visit{' '}
                    <a
                      href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-semibold text-amber-950 hover:text-amber-800"
                    >
                      maps developer site
                    </a>{' '}
                    for instructions to update your account.
                  </span>
                </div>
              )}
              <AppRoutes />
              <AppToaster />
            </WorkspaceProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
