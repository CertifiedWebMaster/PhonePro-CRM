import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Phone,
  Sparkles,
  Plus,
  Trash2,
  Loader2,
  Wrench,
  ShieldCheck,
  Building2,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { DEFAULT_COMPLIANCE, useWorkspace } from '../lib/workspace';
import { ALL_TRADES, type TradeId } from '../lib/trades';
import { fetchWorkspaceSettings, saveWorkspaceSettings } from '../lib/db';
import { fetchTwilioStatus, type TwilioStatusResponse } from '../lib/ai';
import { twilioVoiceClient } from '../lib/twilioVoice';
import type { AiProviderStyle, ComplianceSettings, WorkspaceSetting } from '../types';
import { PageHeader } from '../components/PageHeader';
import { CallerVerify } from '../components/CallerVerify';

const AI_OPTIONS: Array<{
  key: AiProviderStyle;
  label: string;
  description: string;
}> = [
  {
    key: 'gemini_conversational',
    label: 'Gemini · Conversational coach',
    description:
      'Natural, warm homeowner talking points, detailed note cleanup, and contextual outcome matching.',
  },
  {
    key: 'gemini_concise',
    label: 'Gemini · Rapid-scan cold call',
    description:
      'Ultra-short bullet talking points (<14 words) tuned for high-velocity multi-line power dialing.',
  },
];

export function Settings() {
  const { profile } = useAuth();
  const { setLocalSettings } = useWorkspace();
  const [settings, setSettings] = useState<WorkspaceSetting | null>(null);
  const [twilio, setTwilio] = useState<TwilioStatusResponse | null>(null);
  const [companyName, setCompanyName] = useState('Renova Restoration & Roofing');
  const [newNumber, setNewNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    if (profile?.role !== 'admin') return;
    Promise.all([fetchWorkspaceSettings(), fetchTwilioStatus()])
      .then(([ws, tw]) => {
        setSettings(ws);
        setCompanyName(
          ws.companyName &&
          ws.companyName !== 'AutoDialer Pro Services' &&
          ws.companyName !== 'Florida Roof Advisors'
            ? ws.companyName
            : 'Renova Restoration & Roofing'
        );
        setTwilio(tw);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Unable to load settings.'));
  }, [profile?.role]);

  if (profile?.role !== 'admin') {
    return (
      <div className="surface-panel p-8 text-center text-sm text-[var(--text-secondary)]">
        Administrator permissions are required to update workspace settings.
      </div>
    );
  }

  const persist = async (next: {
    aiProvider: AiProviderStyle;
    defaultCallerId: string;
    callerIds: string[];
    tradeId?: TradeId;
    companyName?: string;
    compliance?: ComplianceSettings;
  }) => {
    if (!profile) return;
    setSaving(true);
    try {
      const saved = await saveWorkspaceSettings(profile, {
        ...next,
        tradeId: next.tradeId || settings?.tradeId || 'roofing_solar',
        companyName: next.companyName ?? companyName,
        compliance: next.compliance || settings?.compliance || DEFAULT_COMPLIANCE,
      });
      setSettings(saved);
      setLocalSettings(saved);
      toast.success('Workspace settings saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCallerId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const cleaned = newNumber.trim();
    if (cleaned.length < 7) {
      toast.error('Enter a valid phone number (e.g. +1 (813) 555-0199).');
      return;
    }
    const nextIds = Array.from(new Set([...settings.callerIds, cleaned]));
    await persist({
      ...settings,
      defaultCallerId: settings.defaultCallerId || cleaned,
      callerIds: nextIds,
    });
    setNewNumber('');
  };

  const handleRemoveCallerId = async (num: string) => {
    if (!settings) return;
    const nextIds = settings.callerIds.filter((c) => c !== num);
    const nextDefault =
      settings.defaultCallerId === num ? nextIds[0] || '' : settings.defaultCallerId;
    await persist({
      ...settings,
      defaultCallerId: nextDefault,
      callerIds: nextIds,
    });
  };

  const compliance = settings?.compliance || DEFAULT_COMPLIANCE;

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Trade Setup & Compliance"
        subtitle="Switch your business trade module, configure company branding, caller IDs, compliance guardrails, and AI voice coaching."
      />

      {/* Core Trades Business Module Switcher */}
      <section className="surface-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Wrench size={18} className="text-[#8BF000]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Business Trade Module ({ALL_TRADES.length} Core Trades)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Automatically adapts call scripts, qualification questions, estimate templates, job
                checklists, and dashboard KPIs.
              </p>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ALL_TRADES.map((t) => {
            const active =
              (ALL_TRADES.some((item) => item.id === settings?.tradeId)
                ? settings?.tradeId
                : 'roofing_solar') === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={saving || !settings}
                onClick={() => settings && void persist({ ...settings, tradeId: t.id })}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'bg-[#8BF000] text-[#070A05] border-[#8BF000]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[#8BF000]/50 text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold truncate">{t.name}</span>
                  <span
                    className={`text-[10px] font-mono font-bold ${
                      active ? 'text-[#070A05]' : 'text-[#8BF000]'
                    }`}
                  >
                    {t.defaultCommissionRate}%
                  </span>
                </div>
                <p
                  className={`text-[11px] mt-1 line-clamp-2 ${
                    active ? 'text-[#070A05]/80' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {t.tagline}
                </p>
              </button>
            );
          })}
        </div>

        {/* Company Brand Name */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (settings) void persist({ ...settings, companyName });
          }}
          className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[240px]">
            <label className="field-label flex items-center gap-1.5">
              <Building2 size={13} className="text-[#8BF000]" />
              Company Name (used in scripts, SMS &amp; voicemail drops)
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="field-input"
            />
          </div>
          <button type="submit" disabled={saving || !settings} className="btn-primary text-xs">
            Save Brand Name
          </button>
        </form>
      </section>

      {/* Compliance & Calling Controls */}
      <section className="surface-panel p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck size={18} className="text-[#8BF000]" />
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Compliance &amp; Outbound Controls
          </h2>
        </div>

        {settings && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Calling Hours Start</label>
                <input
                  type="time"
                  value={compliance.callingHoursStart}
                  onChange={(e) =>
                    void persist({
                      ...settings,
                      compliance: { ...compliance, callingHoursStart: e.target.value },
                    })
                  }
                  className="field-input font-mono"
                />
              </div>
              <div>
                <label className="field-label">Calling Hours End</label>
                <input
                  type="time"
                  value={compliance.callingHoursEnd}
                  onChange={(e) =>
                    void persist({
                      ...settings,
                      compliance: { ...compliance, callingHoursEnd: e.target.value },
                    })
                  }
                  className="field-input font-mono"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                ['enforceDnc', 'Enforce Do-Not-Call (DNC) automatic suppression'] as const,
                ['requireRecordingConsent', 'Show call recording disclosure reminder on connect'] as const,
                ['smsOptOutFooter', 'Require "Reply STOP to opt out" on Mass SMS blasts'] as const,
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] cursor-pointer text-xs text-[var(--text-primary)]"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(compliance[key])}
                    onChange={(e) =>
                      void persist({
                        ...settings,
                        compliance: { ...compliance, [key]: e.target.checked },
                      })
                    }
                    className="accent-[#8BF000] h-4 w-4"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Outbound Caller IDs */}
        <section className="surface-panel p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Outbound Caller IDs
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Numbers available to reps in the Multi-Line Power Dialer &amp; Mass Text sender.
            </p>
          </div>

          <form onSubmit={handleAddCallerId} className="flex flex-wrap gap-2">
            <input
              type="tel"
              className="field-input flex-1 min-w-[180px] font-mono text-xs"
              placeholder="+1 (813) 555-0199"
              value={newNumber}
              onChange={(e) => setNewNumber(e.target.value)}
            />
            <button type="submit" disabled={saving} className="btn-primary text-xs">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Add
            </button>
          </form>

          {settings && (
            <ul className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl overflow-hidden bg-[var(--bg-elevated)]">
              {settings.callerIds.map((num) => {
                const isDefault = settings.defaultCallerId === num;
                return (
                  <li
                    key={num}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[var(--text-primary)] tabular-nums text-xs">
                        {num}
                      </span>
                      {isDefault && (
                        <span className="text-[11px] text-[#8BF000] font-bold">Default</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {!isDefault && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void persist({ ...settings, defaultCallerId: num })}
                          className="btn-secondary !py-1 !px-2.5 text-xs"
                        >
                          Set default
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={saving || settings.callerIds.length <= 1}
                        onClick={() => void handleRemoveCallerId(num)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
                        title="Remove number"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Voice Engine Status (PhonePro-Working Engine) */}
        <section className="surface-panel p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Phone size={17} className="text-[#8BF000]" />
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Voice Calling Engine
              </h2>
            </div>
            <span
              className={`text-xs font-bold ${
                twilio?.connected
                  ? 'text-[#8BF000]'
                  : twilio?.hasCredentials
                    ? 'text-amber-400'
                    : 'text-[var(--text-secondary)]'
              }`}
            >
              {twilio?.connected
                ? 'Twilio Live · Connected'
                : twilio?.hasCredentials
                  ? 'Setup Needed'
                  : 'Browser Softphone'}
            </span>
          </div>

          {twilio?.credDiagnostics &&
            (!twilio.credDiagnostics.sid_valid_format ||
              !twilio.credDiagnostics.token_valid_format) && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
                <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                <span>
                  {twilio.credDiagnostics.is_api_key
                    ? "TWILIO_ACCOUNT_SID starts with 'SK' (an API key). Replace it with your 34-character 'AC' Account SID from Twilio Console."
                    : twilio.credDiagnostics.likely_swapped
                      ? 'TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN look swapped. Swap them in Secrets and reconnect.'
                      : 'Check your TWILIO_ACCOUNT_SID (34 chars starting with AC) and TWILIO_AUTH_TOKEN (32 hex chars) in Secrets.'}
                </span>
              </div>
            )}

          {twilio && (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {[
                ['Twilio Account SID', twilio.checks.accountSid],
                ['Twilio Auth Token', twilio.checks.authToken],
                ['Auto-Provisioned API Key', twilio.checks.apiKey],
                ['Auto-Configured TwiML Voice App', twilio.checks.twimlApp],
                ['Default Twilio Caller ID', twilio.checks.callerId],
              ].map(([label, ok]) => (
                <div key={String(label)} className="flex items-center justify-between py-2.5 text-xs">
                  <span className="flex items-center gap-2 text-[var(--text-primary)]">
                    {ok ? (
                      <CheckCircle2 size={14} className="text-[#8BF000]" />
                    ) : (
                      <Circle size={14} className="text-[var(--text-muted)]" />
                    )}
                    {label}
                  </span>
                  <span className={ok ? 'text-[#8BF000] font-semibold' : 'text-[var(--text-muted)]'}>
                    {ok ? 'Ready' : 'Auto / Optional'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {twilio?.hasCredentials && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[260px]">
                Webhook: <span className="font-mono">{twilio.voiceWebhookUrl || '/api/twilio/voice'}</span>
              </div>
              <button
                type="button"
                disabled={reconnecting}
                onClick={() => {
                  setReconnecting(true);
                  void twilioVoiceClient
                    .setupTwilio()
                    .then(async () => {
                      const fresh = await fetchTwilioStatus();
                      setTwilio(fresh);
                      toast.success('Twilio browser calling is connected and webhook synced.');
                    })
                    .catch((err) => {
                      toast.error(
                        err instanceof Error ? err.message : 'Unable to connect Twilio.'
                      );
                    })
                    .finally(() => setReconnecting(false));
                }}
                className="btn-primary !py-1.5 !px-3 text-xs"
              >
                {reconnecting ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCw size={13} />
                )}
                {twilio.connected ? 'Reconnect Twilio' : 'Connect Twilio'}
              </button>
            </div>
          )}

          {twilio?.hasCredentials && (
            <CallerVerify
              onRefresh={(verifiedNum) => {
                void twilioVoiceClient.fetchCallerIds(true).then((res) => {
                  if (settings && res.numbers.length > 0) {
                    const merged = Array.from(
                      new Set([...settings.callerIds, ...res.numbers.map((n) => n.number)])
                    );
                    void persist({
                      ...settings,
                      callerIds: merged,
                      defaultCallerId: verifiedNum || settings.defaultCallerId,
                    });
                  }
                });
              }}
            />
          )}
        </section>
      </div>

      {/* AI Assistant Settings */}
      <section className="surface-panel p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles size={17} className="text-[#8BF000]" />
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            AI Call Assistant Style
          </h2>
        </div>

        {settings && (
          <div className="grid sm:grid-cols-2 gap-3">
            {AI_OPTIONS.map((opt) => {
              const active = settings.aiProvider === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={saving}
                  onClick={() => void persist({ ...settings, aiProvider: opt.key })}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#8BF000] bg-[#8BF000]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#8BF000]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--text-primary)]">
                      {opt.label}
                    </span>
                    {active && <span className="text-xs text-[#8BF000] font-bold">Active</span>}
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
