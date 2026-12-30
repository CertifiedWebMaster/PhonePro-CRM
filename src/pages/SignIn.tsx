import { useState } from 'react';
import { Zap, Loader2, PhoneCall, MapPin, Sparkles, Briefcase } from 'lucide-react';
import { toast } from 'sonner';
import { signInWithGoogle } from '../lib/firebase';

import heroImg from '../assets/images/auth_hero_workspace_1798168449549.jpg';

export function SignIn() {
  const [busy, setBusy] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [authError, setAuthError] = useState('');

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('popup-closed-by-user')) return '';
    if (raw.includes('popup-blocked')) {
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    }
    if (raw.includes('unauthorized-domain')) {
      return 'This domain is not yet authorized in Firebase Auth. Contact your workspace administrator.';
    }
    if (raw.includes('network-request-failed')) {
      return 'Network error while reaching Google Sign-In. Check your connection and retry.';
    }
    if (raw.includes('account-exists-with-different-credential')) {
      return 'An account already exists with this email under a different sign-in provider.';
    }
    return raw || 'Unable to sign in with Google.';
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = formatAuthError(err);
      if (msg) {
        setAuthError(msg);
        toast.error(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060708] text-slate-100 grid lg:grid-cols-2">
      {/* Left Editorial Hero */}
      <aside className="hidden lg:flex relative overflow-hidden bg-[#090B0D] border-r border-white/[0.07]">
        {!imgFailed && (
          <img
            src={heroImg}
            alt="Renova Restoration & Roofing command center"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#060708] via-[#060708]/75 to-[#060708]/25" />
        <div className="relative mt-auto p-12 xl:p-14 max-w-xl space-y-6">
          <div className="inline-flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#8BF000] text-[#070A05] flex items-center justify-center">
              <Zap size={18} strokeWidth={2.5} />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight text-white">
              Reno<span className="text-[#8BF000]">va</span> · Restoration &amp; Roofing
            </span>
          </div>
          <h1 className="font-display text-4xl xl:text-5xl font-extrabold tracking-tight text-white leading-[1.06]">
            Restore fast.
            <br />
            <span className="text-[#8BF000]">Protect every roof.</span>
          </h1>
          <p className="text-slate-300 text-base leading-relaxed max-w-md">
            Multi-line power dialer, nightly county re-roof permit scraper, live territory map,
            roofing &amp; interior/water mitigation estimates, work contracts, and field operations
            built for Renova Restoration &amp; Roofing.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { icon: PhoneCall, label: 'Multi-Line Power Dialer' },
              { icon: MapPin, label: 'Live Territory Maps' },
              { icon: Briefcase, label: 'Estimates & Field Jobs' },
              { icon: Sparkles, label: 'AI Jarvis Intelligence' },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-slate-200"
              >
                <Icon size={15} className="text-[#8BF000] shrink-0" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Sign-In Panel */}
      <main className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#8BF000] text-[#070A05] flex items-center justify-center">
              <Zap size={18} strokeWidth={2.5} />
            </span>
            <span className="font-display text-2xl font-extrabold text-white">
              Reno<span className="text-[#8BF000]">va</span> · Restoration &amp; Roofing
            </span>
          </div>

          <div className="rounded-2xl bg-[#101215] border border-white/[0.08] p-7 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8BF000]">
                Renova Restoration &amp; Roofing
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Sign in to workspace</h2>
              <p className="text-sm text-slate-400">
                Use your Google account to access your power dialer, county permit scraper, live
                territory map, estimates, and operations center.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-300 leading-relaxed"
              >
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-full bg-[#8BF000] hover:bg-[#9DFF14] text-[#070A05] font-bold text-sm transition-colors disabled:opacity-60"
            >
              {busy ? (
                <Loader2 size={17} className="animate-spin text-[#070A05]" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#070A05"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#070A05"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#070A05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#070A05"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>{busy ? 'Signing in…' : 'Continue with Google'}</span>
            </button>

            <div className="pt-4 border-t border-white/[0.07] text-xs text-slate-400 space-y-2">
              <p className="text-slate-300 font-medium">
                Verified Google session · Role-based CRM &amp; Dialer access
              </p>
              <p>
                Roofing · Water Mitigation · Interior Restoration · Solar · HVAC · Plumbing ·
                Electrical · Windows &amp; Doors · Painting
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
