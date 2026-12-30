import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Send,
  Sparkles,
  BookmarkPlus,
  Trash2,
  Loader2,
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import {
  deleteSmsCampaign,
  deleteSmsTemplate,
  fetchCampaignMessages,
  fetchLeads,
  fetchListContacts,
  fetchLists,
  fetchSmsCampaigns,
  fetchSmsTemplates,
  fetchWorkspaceSettings,
  recordSmsCampaign,
  saveSmsTemplate,
} from '../lib/db';
import { draftMarketingSms, fetchTwilioStatus, sendSmsBatch } from '../lib/ai';
import {
  fmtDate,
  SMS_AUDIENCE_LABELS,
  SMS_CATEGORY_LABELS,
  type Contact,
  type DialList,
  type Lead,
  type SmsAudienceFilter,
  type SmsCampaign,
  type SmsMessage,
  type SmsTemplate,
  type SmsTemplateCategory,
} from '../types';
import { PageHeader } from '../components/PageHeader';

interface RecipientCandidate {
  id: string;
  name: string;
  phone: string;
  address: string;
  isDnc: boolean;
}

const STARTER_TEMPLATES: Array<{
  name: string;
  category: SmsTemplateCategory;
  body: string;
}> = [
  {
    name: 'Storm & Roof Restoration Alert',
    category: 'storm_alert',
    body: 'Hi {{first_name}}, this is {{rep_name}} with Renova Restoration & Roofing. Our estimators are near {{address}} tomorrow offering complimentary roof, attic & interior leak inspections for homes 8+ yrs old. Would you like a 15-min slot? Reply STOP to opt out.',
  },
  {
    name: 'Missed Call Follow-Up',
    category: 'follow_up',
    body: 'Hi {{first_name}}, {{rep_name}} from Renova Restoration & Roofing here — just tried calling about complimentary storm-damage roof & water mitigation checks in your neighborhood this week. Text back a good time! Reply STOP to opt out.',
  },
  {
    name: 'Inspection Day Reminder',
    category: 'appointment_reminder',
    body: 'Hi {{first_name}}, confirming our complimentary roof & restoration inspection at {{address}} with Renova Restoration & Roofing. Please reply YES to confirm or let us know if you need to adjust the time. Reply STOP to opt out.',
  },
];

const MERGE_TAGS: Array<{ label: string; token: string }> = [
  { label: 'First name', token: '{{first_name}}' },
  { label: 'Full name', token: '{{name}}' },
  { label: 'Address', token: '{{address}}' },
  { label: 'Rep name', token: '{{rep_name}}' },
];

function renderMergedText(
  template: string,
  recipient: { name: string; address: string },
  repName: string,
  ensureOptOut: boolean
): string {
  const fullName = recipient.name?.trim() || 'there';
  const firstName = fullName.split(/\s+/)[0] || 'there';
  const shortAddress = recipient.address?.split(',')[0]?.trim() || 'your property';
  const repFirst = repName?.trim().split(/\s+/)[0] || 'our team';

  let text = template
    .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
    .replace(/\{\{\s*name\s*\}\}/gi, fullName)
    .replace(/\{\{\s*address\s*\}\}/gi, shortAddress)
    .replace(/\{\{\s*rep_name\s*\}\}/gi, repFirst)
    .trim();

  if (ensureOptOut && text && !/\bstop\b/i.test(text)) {
    text = `${text} Reply STOP to opt out.`;
  }
  return text;
}

function calcSegments(len: number): number {
  if (len <= 0) return 0;
  if (len <= 160) return 1;
  return Math.ceil(len / 153);
}

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function exportDeliveryCsv(campaign: SmsCampaign, messages: SmsMessage[]) {
  const head = ['Recipient', 'Phone', 'Status', 'Provider SID', 'Message', 'Error'];
  const rows = messages.map((m) => [
    m.contactName,
    m.to,
    m.status,
    m.providerSid,
    m.body,
    m.errorMessage,
  ]);
  const blob = new Blob([[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sms-${campaign.name.replace(/[^\w-]+/g, '-').toLowerCase()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function Campaigns() {
  const { profile } = useAuth();
  const [lists, setLists] = useState<DialList[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<SmsCampaign[]>([]);
  const [templates, setTemplates] = useState<SmsTemplate[]>([]);
  const [callerIds, setCallerIds] = useState<string[]>(['+1 (813) 555-0194']);
  const [fromNumber, setFromNumber] = useState('+1 (813) 555-0194');
  const [twilioLive, setTwilioLive] = useState(false);

  // Audience & composer state
  const [sourceType, setSourceType] = useState<'list' | 'leads'>('list');
  const [selectedListId, setSelectedListId] = useState('');
  const [audienceFilter, setAudienceFilter] = useState<SmsAudienceFilter>('all');
  const [listContacts, setListContacts] = useState<Contact[]>([]);
  const [loadingAudience, setLoadingAudience] = useState(false);

  const [campaignName, setCampaignName] = useState('');
  const [messageTemplate, setMessageTemplate] = useState(STARTER_TEMPLATES[0].body);
  const [ensureOptOut, setEnsureOptOut] = useState(true);
  const [sending, setSending] = useState(false);

  // AI copywriter state
  const [aiGoal, setAiGoal] = useState('');
  const [aiCategory, setAiCategory] = useState<SmsTemplateCategory>('storm_alert');
  const [draftingAi, setDraftingAi] = useState(false);

  // Save template state
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateTitle, setTemplateTitle] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);

  // Delivery log drawer state
  const [inspectCampaign, setInspectCampaign] = useState<SmsCampaign | null>(null);
  const [inspectMessages, setInspectMessages] = useState<SmsMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingInit, setLoadingInit] = useState(true);

  const loadWorkspace = useCallback(async () => {
    if (!profile) return;
    setLoadingInit(true);
    try {
      const [fetchedLists, fetchedLeads, fetchedCampaigns, fetchedTemplates, settings, tw] =
        await Promise.all([
          fetchLists(profile),
          fetchLeads(profile),
          fetchSmsCampaigns(profile),
          fetchSmsTemplates(profile),
          fetchWorkspaceSettings(),
          fetchTwilioStatus().catch(() => null),
        ]);
      setLists(fetchedLists);
      setLeads(fetchedLeads);
      setCampaigns(fetchedCampaigns);
      setTemplates(fetchedTemplates);
      setSelectedListId((prev) =>
        prev && fetchedLists.some((l) => l.id === prev) ? prev : fetchedLists[0]?.id || ''
      );
      if (settings.callerIds.length > 0) {
        setCallerIds(settings.callerIds);
        setFromNumber((prev) =>
          settings.callerIds.includes(prev) ? prev : settings.defaultCallerId || settings.callerIds[0]
        );
      }
      setTwilioLive(Boolean(tw?.checks?.accountSid && tw?.checks?.authToken));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load SMS campaigns.');
    } finally {
      setLoadingInit(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Fetch contacts whenever selected dialing list changes
  useEffect(() => {
    if (sourceType !== 'list' || !selectedListId) {
      setListContacts([]);
      return;
    }
    setLoadingAudience(true);
    fetchListContacts(selectedListId)
      .then(setListContacts)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Unable to load list contacts.'))
      .finally(() => setLoadingAudience(false));
  }, [sourceType, selectedListId]);

  const audienceCandidates = useMemo((): RecipientCandidate[] => {
    if (sourceType === 'leads') {
      return leads.map((l) => ({
        id: l.contactId || l.id,
        name: l.name,
        phone: l.phone,
        address: l.address,
        isDnc: l.outcome === 'do_not_call',
      }));
    }

    const filtered = listContacts.filter((c) => {
      if (audienceFilter === 'pending') return c.status === 'pending';
      if (audienceFilter === 'callback') return c.status === 'callback';
      if (audienceFilter === 'no_answer') {
        return c.outcome === 'no_answer' || c.outcome === 'voicemail' || c.outcome === 'busy';
      }
      return true;
    });

    return filtered.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      address: c.address,
      isDnc: c.outcome === 'do_not_call',
    }));
  }, [sourceType, leads, listContacts, audienceFilter]);

  const eligibleRecipients = useMemo(
    () => audienceCandidates.filter((r) => !r.isDnc && r.phone.trim().length >= 3),
    [audienceCandidates]
  );

  const dncCount = useMemo(
    () => audienceCandidates.filter((r) => r.isDnc).length,
    [audienceCandidates]
  );

  const sampleRecipient = eligibleRecipients[0] || {
    id: 'preview',
    name: 'Robert Callahan',
    phone: '+1 (813) 555-0142',
    address: '4120 W Bay to Bay Blvd, Tampa, FL 33629',
    isDnc: false,
  };

  const previewBody = useMemo(
    () => renderMergedText(messageTemplate, sampleRecipient, profile?.name || 'Sam', ensureOptOut),
    [messageTemplate, sampleRecipient, profile?.name, ensureOptOut]
  );

  const segmentsPerMsg = calcSegments(previewBody.length);
  const totalEstimatedSegments = segmentsPerMsg * eligibleRecipients.length;

  // Aggregate KPIs
  const kpis = useMemo(() => {
    const totalSent = campaigns.reduce((acc, c) => acc + c.sentCount, 0);
    const totalAttempted = campaigns.reduce((acc, c) => acc + c.totalRecipients, 0);
    const totalDnc = campaigns.reduce((acc, c) => acc + c.skippedDncCount, 0);
    const deliveryRate = totalAttempted > 0 ? Math.round((totalSent / totalAttempted) * 100) : 100;
    return {
      campaigns: campaigns.length,
      totalSent,
      deliveryRate: totalAttempted > 0 ? `${deliveryRate}%` : '—',
      totalDnc,
    };
  }, [campaigns]);

  const handleInsertTag = (token: string) => {
    setMessageTemplate((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
  };

  const handleDraftWithAi = async () => {
    if (!aiGoal.trim()) {
      toast.error('Describe the offer or angle you want Gemini to write.');
      return;
    }
    setDraftingAi(true);
    try {
      const res = await draftMarketingSms({
        goal: aiGoal.trim(),
        category: aiCategory,
        includeOptOut: ensureOptOut,
      });
      if (res.campaignName && !campaignName.trim()) {
        setCampaignName(res.campaignName);
      }
      if (res.message) {
        setMessageTemplate(res.message);
      }
      toast.success('AI drafted marketing SMS copy.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to draft SMS copy.');
    } finally {
      setDraftingAi(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!profile) return;
    if (!templateTitle.trim() || !messageTemplate.trim()) {
      toast.error('Enter a template name and message body.');
      return;
    }
    setSavingTemplate(true);
    try {
      const created = await saveSmsTemplate(profile, {
        name: templateTitle.trim(),
        category: aiCategory,
        body: messageTemplate.trim(),
      });
      setTemplates((prev) => [created, ...prev]);
      setTemplateTitle('');
      setShowSaveTemplate(false);
      toast.success(`Saved template "${created.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await deleteSmsTemplate(id);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      toast.success('Template removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete template.');
    }
  };

  const handleSendCampaign = async () => {
    if (!profile) return;
    if (eligibleRecipients.length === 0) {
      toast.error('No eligible recipients in the selected audience.');
      return;
    }
    if (!messageTemplate.trim()) {
      toast.error('Write a message before sending.');
      return;
    }

    const activeListObj = lists.find((l) => l.id === selectedListId);
    const effectiveListName =
      sourceType === 'leads' ? 'Active Leads Pipeline' : activeListObj?.name || 'Dialing List';
    const effectiveFilter: SmsAudienceFilter = sourceType === 'leads' ? 'leads_only' : audienceFilter;
    const effectiveName =
      campaignName.trim() || `${effectiveListName} · ${new Date().toLocaleDateString()}`;

    setSending(true);
    try {
      const prepared = eligibleRecipients.slice(0, 250).map((r) => ({
        contactId: r.id,
        name: r.name,
        phone: r.phone,
        body: renderMergedText(messageTemplate, r, profile.name, ensureOptOut),
      }));

      const batchRes = await sendSmsBatch(fromNumber, prepared);

      const messageRecords = prepared.map((p, idx) => {
        const res = batchRes.results[idx];
        return {
          contactId: p.contactId,
          contactName: p.name,
          to: p.phone,
          body: p.body,
          status: res?.status || ('simulated' as const),
          providerSid: res?.providerSid || '',
          errorMessage: res?.errorMessage || '',
        };
      });

      const saved = await recordSmsCampaign({
        user: profile,
        name: effectiveName,
        listId: sourceType === 'leads' ? '' : selectedListId,
        listName: effectiveListName,
        audienceFilter: effectiveFilter,
        fromNumber,
        messageTemplate,
        deliveryMode: batchRes.mode,
        skippedDncCount: dncCount,
        messages: messageRecords,
      });

      setCampaigns((prev) => [saved, ...prev]);
      setCampaignName('');
      toast.success(
        batchRes.mode === 'twilio_live'
          ? `Sent ${saved.sentCount} live SMS messages via Twilio.`
          : `Simulated ${saved.sentCount} marketing texts (${saved.failedCount} failed).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send mass text campaign.');
    } finally {
      setSending(false);
    }
  };

  const handleOpenDeliveryLog = async (campaign: SmsCampaign) => {
    setInspectCampaign(campaign);
    setInspectMessages([]);
    setLoadingMessages(true);
    try {
      const msgs = await fetchCampaignMessages(campaign.id);
      setInspectMessages(msgs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load message log.');
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleDeleteCampaign = async (campaign: SmsCampaign) => {
    try {
      await deleteSmsCampaign(campaign.id);
      setCampaigns((prev) => prev.filter((c) => c.id !== campaign.id));
      if (inspectCampaign?.id === campaign.id) {
        setInspectCampaign(null);
      }
      toast.success(`Deleted campaign "${campaign.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete campaign.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mass Text Marketing"
        subtitle="Send personalized SMS broadcasts to your dialing lists or leads pipeline with automatic Do-Not-Call protection."
        actions={
          <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
            {twilioLive ? (
              <span className="text-emerald-400">Twilio SMS Live</span>
            ) : (
              <span className="text-amber-300">Simulator mode · Add Twilio secrets for live SMS</span>
            )}
          </span>
        }
      />

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-slate-400">Campaigns sent</div>
          <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
            {kpis.campaigns}
          </div>
        </div>
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-slate-400">Messages dispatched</div>
          <div className="mt-1 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {kpis.totalSent}
          </div>
        </div>
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-slate-400">Delivery rate</div>
          <div className="mt-1 font-display text-3xl font-bold text-indigo-300 tabular-nums">
            {kpis.deliveryRate}
          </div>
        </div>
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-slate-400">DNC contacts protected</div>
          <div className="mt-1 font-display text-3xl font-bold text-amber-400 tabular-nums">
            {kpis.totalDnc}
          </div>
        </div>
      </div>

      {/* Main 12-column Broadcast Studio */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 columns: Composer */}
        <section className="lg:col-span-7 surface-panel p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Compose broadcast</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pick an audience segment, personalize with merge tags, and dispatch in one batch.
              </p>
            </div>
          </div>

          {/* Campaign Name + From Number */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="field-label" htmlFor="sms-campaign-name">
                Campaign name
              </label>
              <input
                id="sms-campaign-name"
                type="text"
                className="field-input"
                placeholder="e.g. Tampa Hail Belt Follow-Up"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="field-label" htmlFor="sms-from-number">
                Sending number
              </label>
              <select
                id="sms-from-number"
                className="field-input font-mono text-xs"
                value={fromNumber}
                onChange={(e) => setFromNumber(e.target.value)}
              >
                {callerIds.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Audience Source + Segment Filter */}
          <div className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="field-label">Target audience</span>
              <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setSourceType('list')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    sourceType === 'list'
                      ? 'bg-indigo-500/20 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Dialing list
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType('leads')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    sourceType === 'leads'
                      ? 'bg-indigo-500/20 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Active leads ({leads.length})
                </button>
              </div>
            </div>

            {sourceType === 'list' && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="field-label" htmlFor="sms-list-select">
                    Contact list
                  </label>
                  <select
                    id="sms-list-select"
                    className="field-input"
                    disabled={loadingInit}
                    value={selectedListId}
                    onChange={(e) => setSelectedListId(e.target.value)}
                  >
                    {lists.length === 0 && <option value="">No dialing lists available</option>}
                    {lists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.totalCount})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="field-label" htmlFor="sms-segment-filter">
                    Audience segment
                  </label>
                  <select
                    id="sms-segment-filter"
                    className="field-input"
                    value={audienceFilter}
                    onChange={(e) => setAudienceFilter(e.target.value as SmsAudienceFilter)}
                  >
                    <option value="all">{SMS_AUDIENCE_LABELS.all}</option>
                    <option value="pending">{SMS_AUDIENCE_LABELS.pending}</option>
                    <option value="no_answer">{SMS_AUDIENCE_LABELS.no_answer}</option>
                    <option value="callback">{SMS_AUDIENCE_LABELS.callback}</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium tabular-nums">
                <ShieldCheck size={14} />
                {loadingAudience
                  ? 'Calculating audience…'
                  : `${eligibleRecipients.length} eligible recipient${
                      eligibleRecipients.length === 1 ? '' : 's'
                    }`}
              </span>
              {dncCount > 0 && (
                <span className="text-amber-300 tabular-nums">
                  · {dncCount} Do-Not-Call automatically excluded
                </span>
              )}
            </div>
          </div>

          {/* Gemini AI Copywriter */}
          <div className="p-4 rounded-xl bg-[#0B0F17] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                <Sparkles size={14} />
                AI SMS copywriter
              </span>
              <select
                aria-label="Campaign category"
                className="bg-[#111827] border border-white/[0.1] rounded-md px-2 py-1 text-xs text-slate-200"
                value={aiCategory}
                onChange={(e) => setAiCategory(e.target.value as SmsTemplateCategory)}
              >
                {Object.entries(SMS_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                className="field-input flex-1 min-w-[200px] !py-1.5 text-xs"
                placeholder="e.g. Offer free 15-min hail roof check in Clearwater before Friday"
                value={aiGoal}
                onChange={(e) => setAiGoal(e.target.value)}
              />
              <button
                type="button"
                disabled={draftingAi || !aiGoal.trim()}
                onClick={handleDraftWithAi}
                className="btn-secondary !py-1.5 !px-3 text-xs"
              >
                {draftingAi ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                Draft with AI
              </button>
            </div>
          </div>

          {/* Message Body + Merge Tags */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="field-label" htmlFor="sms-body">
                Message copy
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {MERGE_TAGS.map((tag) => (
                  <button
                    key={tag.token}
                    type="button"
                    onClick={() => handleInsertTag(tag.token)}
                    className="px-2 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                  >
                    + {tag.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="sms-body"
              rows={5}
              maxLength={960}
              className="field-input resize-y leading-relaxed"
              placeholder="Write your personalized SMS message..."
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ensureOptOut}
                  onChange={(e) => setEnsureOptOut(e.target.checked)}
                  className="accent-indigo-500 h-3.5 w-3.5"
                />
                <span>Include opt-out footer (“Reply STOP to opt out.”)</span>
              </label>
              <span className="font-mono text-slate-400 tabular-nums">
                {previewBody.length} chars · {segmentsPerMsg} segment
                {segmentsPerMsg === 1 ? '' : 's'}
                {eligibleRecipients.length > 0 ? ` · ${totalEstimatedSegments} total` : ''}
              </span>
            </div>
          </div>

          {/* Save Template inline bar */}
          {showSaveTemplate && (
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#0B0F17] border border-white/[0.08]">
              <input
                type="text"
                className="field-input flex-1 min-w-[180px] !py-1.5 text-xs"
                placeholder="Template name (e.g. Post-Storm Follow-Up)"
                value={templateTitle}
                onChange={(e) => setTemplateTitle(e.target.value)}
              />
              <button
                type="button"
                disabled={savingTemplate}
                onClick={handleSaveTemplate}
                className="btn-primary !py-1.5 !px-3 text-xs"
              >
                {savingTemplate ? <Loader2 size={13} className="animate-spin" /> : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setShowSaveTemplate(false)}
                className="btn-secondary !py-1.5 !px-3 text-xs"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Footer Submit Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={() => setShowSaveTemplate((v) => !v)}
              className="btn-secondary text-xs"
            >
              <BookmarkPlus size={14} />
              Save as template
            </button>

            <button
              type="button"
              disabled={sending || eligibleRecipients.length === 0 || !messageTemplate.trim()}
              onClick={handleSendCampaign}
              className="btn-emerald"
            >
              {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {sending
                ? 'Dispatching texts…'
                : `Send to ${eligibleRecipients.length} recipient${
                    eligibleRecipients.length === 1 ? '' : 's'
                  }`}
            </button>
          </div>
        </section>

        {/* Right 5 columns: Live SMS Preview & Templates */}
        <div className="lg:col-span-5 space-y-6">
          {/* Live Device Preview */}
          <section className="surface-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">Live message preview</h3>
              <span className="text-xs text-slate-400 truncate max-w-[180px]">
                {sampleRecipient.name}
              </span>
            </div>

            <div className="rounded-xl bg-[#0B0F17] border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono pb-2.5 border-b border-white/[0.06]">
                <span>To: {sampleRecipient.phone}</span>
                <span>From: {fromNumber}</span>
              </div>
              <div className="ml-auto max-w-[92%] rounded-2xl rounded-br-sm bg-indigo-600/90 text-white px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                {previewBody || 'Your personalized message preview appears here…'}
              </div>
              <div className="text-right text-[11px] text-slate-500">
                {twilioLive ? 'Twilio SMS' : 'Simulated SMS'} · Now
              </div>
            </div>
          </section>

          {/* Saved & Starter Templates */}
          <section className="surface-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Marketing templates</h3>
              <span className="text-xs text-slate-400 tabular-nums">
                {templates.length + STARTER_TEMPLATES.length} ready
              </span>
            </div>

            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-3.5 rounded-xl bg-[#0B0F17] border border-white/[0.08] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{tpl.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {SMS_CATEGORY_LABELS[tpl.category]} · Saved
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setMessageTemplate(tpl.body);
                          if (!campaignName.trim()) setCampaignName(tpl.name);
                          toast.success(`Loaded "${tpl.name}".`);
                        }}
                        className="btn-secondary !py-1 !px-2.5 text-[11px]"
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="p-1 text-slate-500 hover:text-rose-400"
                        title="Delete template"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2">{tpl.body}</p>
                </div>
              ))}

              {STARTER_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.name}
                  className="p-3.5 rounded-xl bg-[#0B0F17] border border-white/[0.07] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{tpl.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {SMS_CATEGORY_LABELS[tpl.category]} · Starter
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMessageTemplate(tpl.body);
                        if (!campaignName.trim()) setCampaignName(tpl.name);
                        toast.success(`Loaded "${tpl.name}".`);
                      }}
                      className="btn-secondary !py-1 !px-2.5 text-[11px] shrink-0"
                    >
                      Use
                    </button>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2">{tpl.body}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Sent Campaigns History Table */}
      <section className="surface-panel overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText size={16} className="text-indigo-400" />
            <h2 className="font-display text-lg font-bold text-white">Sent campaigns</h2>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">{campaigns.length} total</span>
        </div>

        {loadingInit ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-10 rounded bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No mass text campaigns sent yet. Compose your first broadcast above to track delivery
            logs here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] text-xs font-medium text-slate-400">
                  <th className="py-3 px-4">Campaign</th>
                  <th className="py-3 px-4">Audience</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4 text-right">Sent</th>
                  <th className="py-3 px-4 text-right">Failed</th>
                  <th className="py-3 px-4 text-right">DNC skipped</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {campaigns.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => void handleOpenDeliveryLog(c)}
                    className="hover:bg-white/[0.025] cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white">{c.name}</div>
                      <div className="text-xs text-slate-400 truncate max-w-xs mt-0.5">
                        {c.messageTemplate}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-300">
                      <div>{c.listName}</div>
                      <div className="text-slate-500">{SMS_AUDIENCE_LABELS[c.audienceFilter]}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {c.deliveryMode === 'twilio_live' ? (
                        <span className="text-emerald-400 font-medium">Twilio Live</span>
                      ) : (
                        <span className="text-amber-300 font-medium">Simulated</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-emerald-400 tabular-nums">
                      {c.sentCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-rose-400 tabular-nums">
                      {c.failedCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-400 tabular-nums">
                      {c.skippedDncCount}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-400 tabular-nums whitespace-nowrap">
                      {fmtDate(c.createdAt)}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => void handleDeleteCampaign(c)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                        title="Delete campaign"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Per-Recipient Delivery Log Drawer */}
      {inspectCampaign && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]">
          <div className="relative w-full max-w-2xl bg-[#111827] border-l border-white/[0.09] h-full overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.07]">
              <div className="min-w-0">
                <div className="text-xs text-slate-400">
                  {inspectCampaign.listName} · From {inspectCampaign.fromNumber} ·{' '}
                  {fmtDate(inspectCampaign.createdAt)}
                </div>
                <h2 className="font-display text-2xl font-bold text-white mt-1 truncate">
                  {inspectCampaign.name}
                </h2>
                <div className="mt-1.5 text-xs text-slate-300 tabular-nums">
                  {inspectCampaign.sentCount} dispatched · {inspectCampaign.failedCount} failed ·{' '}
                  {inspectCampaign.skippedDncCount} DNC skipped
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={inspectMessages.length === 0}
                  onClick={() => exportDeliveryCsv(inspectCampaign, inspectMessages)}
                  className="btn-secondary !py-1.5 !px-3 text-xs"
                >
                  <Download size={13} />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => setInspectCampaign(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                  aria-label="Close delivery log"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {loadingMessages ? (
              <div className="space-y-3 py-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-white/[0.04] animate-pulse" />
                ))}
              </div>
            ) : inspectMessages.length === 0 ? (
              <p className="text-sm text-slate-400">No recipient logs recorded for this campaign.</p>
            ) : (
              <ul className="space-y-3">
                {inspectMessages.map((m) => (
                  <li
                    key={m.id}
                    className="p-4 rounded-xl bg-[#0B0F17] border border-white/[0.07] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">
                          {m.contactName || 'Homeowner'}
                        </span>
                        <span className="font-mono text-slate-400">{m.to}</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          m.status === 'failed'
                            ? 'text-rose-400'
                            : m.status === 'simulated'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                        }`}
                      >
                        {m.status === 'failed' ? (
                          <AlertCircle size={13} />
                        ) : (
                          <CheckCircle2 size={13} />
                        )}
                        {m.status === 'queued'
                          ? 'Queued (Twilio)'
                          : m.status === 'simulated'
                            ? 'Simulated'
                            : m.status === 'failed'
                              ? 'Failed'
                              : m.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {m.body}
                    </p>
                    {m.errorMessage && (
                      <p className="text-xs text-rose-300">{m.errorMessage}</p>
                    )}
                    {m.providerSid && (
                      <div className="text-[11px] font-mono text-slate-500">
                        Ref: {m.providerSid}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
