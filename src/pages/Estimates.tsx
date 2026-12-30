import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  FileSpreadsheet,
  FileSignature,
  Trash2,
  CheckCircle2,
  PenTool,
  Briefcase,
  DollarSign,
  Send,
  Loader2,
  X,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import {
  createEstimate,
  createJob,
  deleteEstimate,
  fetchEstimates,
  fetchLeads,
  updateEstimate,
} from '../lib/db';
import {
  ESTIMATE_TRADE_GROUPS,
  ROOFING_BUNDLE_TRADE_KEYS,
  findEstimateTradeGroup,
  inferEstimateTradeKey,
  type EstimateTradeKey,
  type TradeEstimateTemplate,
} from '../lib/estimateTemplates';
import { PageHeader } from '../components/PageHeader';
import { WorkContractModal, type WorkContractData } from '../components/WorkContractModal';
import {
  ESTIMATE_STATUS_META,
  fmtCurrency,
  fmtShortDate,
  type Estimate,
  type EstimateLineItem,
  type EstimateStatus,
  type Lead,
} from '../types';

function makeContractNumber(id?: string): string {
  const year = new Date().getFullYear();
  if (id) return `CTR-${year}-${id.slice(0, 6).toUpperCase()}`;
  return `CTR-${year}-DRAFT`;
}

export function Estimates() {
  const { profile } = useAuth();
  const { trade, settings: wsSettings } = useWorkspace();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [statusFilter, setStatusFilter] = useState<EstimateStatus | 'all'>('all');

  // Top-level trade & template dropdown selectors (4 trades x 3 templates = 12)
  const initialTradeKey = useMemo<EstimateTradeKey>(() => {
    const match = ESTIMATE_TRADE_GROUPS.find((g) => g.firestoreTradeId === trade.id);
    return match ? match.key : 'roofing';
  }, [trade.id]);

  const [catalogTradeKey, setCatalogTradeKey] = useState<EstimateTradeKey>(initialTradeKey);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    () => findEstimateTradeGroup(initialTradeKey).templates[0].id
  );

  // Builder state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderTradeKey, setBuilderTradeKey] = useState<EstimateTradeKey>(initialTradeKey);
  const [builderTemplateId, setBuilderTemplateId] = useState<string>(
    () => findEstimateTradeGroup(initialTradeKey).templates[0].id
  );
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [leadName, setLeadName] = useState('');
  const [address, setAddress] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [title, setTitle] = useState('');
  const [lineItems, setLineItems] = useState<EstimateLineItem[]>([]);
  const [taxRate, setTaxRate] = useState(0);
  const [depositPct, setDepositPct] = useState(30);
  const [startDate, setStartDate] = useState('');
  const [estimatedTimeline, setEstimatedTimeline] = useState('2–3 Business Days');
  const [warrantyTerms, setWarrantyTerms] = useState('5-Year Workmanship Warranty');
  const [notes, setNotes] = useState('');
  const [bundledTemplateIds, setBundledTemplateIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // E-Signature modal state
  const [signingEstimate, setSigningEstimate] = useState<Estimate | null>(null);
  const [signerName, setSignerName] = useState('');
  const [signingBusy, setSigningBusy] = useState(false);

  // Work Contract generator modal state
  const [activeContract, setActiveContract] = useState<WorkContractData | null>(null);
  const [activeContractEstimate, setActiveContractEstimate] = useState<Estimate | null>(null);

  const selectedTradeGroup = useMemo(
    () => findEstimateTradeGroup(catalogTradeKey),
    [catalogTradeKey]
  );
  const builderTradeGroup = useMemo(
    () => findEstimateTradeGroup(builderTradeKey),
    [builderTradeKey]
  );

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [est, ls] = await Promise.all([fetchEstimates(profile), fetchLeads(profile)]);
      setEstimates(est);
      setLeads(ls);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load estimates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [profile]);

  const applyTemplateToBuilder = (tpl: TradeEstimateTemplate) => {
    setBuilderTradeKey(tpl.catalogTrade);
    setBuilderTemplateId(tpl.id);
    setTitle(tpl.title);
    setLineItems(tpl.items.map((item) => ({ ...item })));
    setTaxRate(tpl.defaultTaxRate);
    setDepositPct(tpl.defaultDepositPct);
    setEstimatedTimeline(tpl.estimatedTimeline);
    setWarrantyTerms(tpl.warrantyTerms);
    setNotes(tpl.defaultNotes);
    setBundledTemplateIds([]);
  };

  const bundleGroups = useMemo(
    () =>
      ROOFING_BUNDLE_TRADE_KEYS.map((key) => findEstimateTradeGroup(key)).filter(
        (g) => g.key !== builderTradeKey
      ),
    [builderTradeKey]
  );

  const toggleBundleTemplate = (tpl: TradeEstimateTemplate) => {
    const tagPrefix = `[${tpl.tradeLabel}] `;
    const alreadyAdded = bundledTemplateIds.includes(tpl.id);

    if (alreadyAdded) {
      const taggedDescriptions = new Set(tpl.items.map((it) => `${tagPrefix}${it.description}`));
      setLineItems((prev) => prev.filter((item) => !taggedDescriptions.has(item.description)));
      setBundledTemplateIds((prev) => prev.filter((id) => id !== tpl.id));
      setTitle((prev) => {
        const suffix = ` + ${tpl.tradeLabel}`;
        return prev.includes(suffix) ? prev.replace(suffix, '').slice(0, 180) : prev;
      });
      toast.success(`Removed ${tpl.tradeLabel} scope from this estimate.`);
      return;
    }

    const addedItems: EstimateLineItem[] = tpl.items.map((item) => ({
      ...item,
      description: `${tagPrefix}${item.description}`.slice(0, 160),
    }));

    if (lineItems.length + addedItems.length > 40) {
      toast.error('Estimates support up to 40 line items total. Remove a few lines before bundling.');
      return;
    }

    setLineItems((prev) => [...prev, ...addedItems]);
    setBundledTemplateIds((prev) => [...prev, tpl.id]);
    setTitle((prev) => {
      const suffix = ` + ${tpl.tradeLabel}`;
      if (prev.includes(suffix)) return prev;
      return `${prev}${suffix}`.slice(0, 180);
    });
    setNotes((prev) => {
      const extra = `\n\nBundled ${tpl.tradeLabel} (${tpl.title}): ${tpl.defaultNotes}`;
      if (prev.includes(tpl.title)) return prev;
      return `${prev.trim()}${extra}`.slice(0, 1950);
    });
    setWarrantyTerms((prev) =>
      prev.includes(tpl.warrantyTerms) ? prev : `${prev} | ${tpl.warrantyTerms}`.slice(0, 260)
    );
    setEstimatedTimeline((prev) =>
      prev.includes(tpl.tradeLabel)
        ? prev
        : `${prev} + ${tpl.tradeLabel}: ${tpl.estimatedTimeline}`.slice(0, 160)
    );
    toast.success(`Added ${tpl.title} to this estimate & work contract.`);
  };

  const handleCatalogTradeChange = (nextKey: EstimateTradeKey) => {
    setCatalogTradeKey(nextKey);
    const group = findEstimateTradeGroup(nextKey);
    setSelectedTemplateId(group.templates[0].id);
  };

  const openBuilderWithTemplate = (tradeKey = catalogTradeKey, tplId = selectedTemplateId) => {
    const group = findEstimateTradeGroup(tradeKey);
    const tpl = group.templates.find((t) => t.id === tplId) || group.templates[0];
    setSelectedLeadId('');
    setLeadName('');
    setAddress('');
    setCustomerPhone('');
    setCustomerEmail('');
    setStartDate('');
    applyTemplateToBuilder(tpl);
    setBuilderOpen(true);
  };

  const handleBuilderTradeChange = (nextKey: EstimateTradeKey) => {
    const group = findEstimateTradeGroup(nextKey);
    setCatalogTradeKey(nextKey);
    setSelectedTemplateId(group.templates[0].id);
    applyTemplateToBuilder(group.templates[0]);
  };

  const handleBuilderTemplateChange = (tplId: string) => {
    const tpl = builderTradeGroup.templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setSelectedTemplateId(tpl.id);
    applyTemplateToBuilder(tpl);
  };

  const applyLead = (id: string) => {
    setSelectedLeadId(id);
    const found = leads.find((l) => l.id === id);
    if (found) {
      setLeadName(found.name);
      setAddress(found.address);
      setCustomerPhone(found.phone || '');
      setCustomerEmail(found.email || '');
    }
  };

  const subtotal = useMemo(
    () => lineItems.reduce((s, item) => s + item.qty * item.unitPrice, 0),
    [lineItems]
  );
  const total = Math.round(subtotal * (1 + taxRate / 100) * 100) / 100;
  const depositAmount = Math.round(((total * depositPct) / 100) * 100) / 100;

  const companyName =
    wsSettings.companyName &&
    wsSettings.companyName !== 'AutoDialer Pro Services' &&
    wsSettings.companyName !== 'Florida Roof Advisors'
      ? wsSettings.companyName
      : 'Renova Restoration & Roofing';
  const repName = profile?.name || 'Authorized Representative';

  const openContractFromBuilder = () => {
    if (!title.trim() || lineItems.length === 0) {
      toast.error('Select a template or add at least one line item before generating a contract.');
      return;
    }
    const contractData: WorkContractData = {
      contractNumber: makeContractNumber(),
      companyName,
      contractorName: repName,
      tradeLabel: builderTradeGroup.label,
      licenseLabel: builderTradeGroup.licenseLabel,
      customerName: leadName.trim(),
      customerAddress: address.trim(),
      customerPhone: customerPhone.trim() || undefined,
      customerEmail: customerEmail.trim() || undefined,
      title: title.trim(),
      lineItems,
      subtotal,
      taxRate,
      total,
      depositAmount,
      depositPaid: false,
      startDate: startDate || undefined,
      estimatedTimeline,
      warrantyTerms,
      notes,
      createdAt: new Date().toISOString(),
    };
    setActiveContractEstimate(null);
    setActiveContract(contractData);
  };

  const openContractFromEstimate = (est: Estimate) => {
    const inferredKey = inferEstimateTradeKey(est.tradeId, est.title);
    const group = findEstimateTradeGroup(inferredKey);
    const matchingLead = est.leadId ? leads.find((l) => l.id === est.leadId) : undefined;
    const defaultTpl =
      group.templates.find((t) => est.title.toLowerCase().includes(t.title.slice(0, 14).toLowerCase())) ||
      group.templates[0];

    const contractData: WorkContractData = {
      contractNumber: makeContractNumber(est.id),
      companyName,
      contractorName: est.createdByName || repName,
      tradeLabel: group.label,
      licenseLabel: group.licenseLabel,
      customerName: est.leadName,
      customerAddress: est.address,
      customerPhone: matchingLead?.phone || undefined,
      customerEmail: matchingLead?.email || undefined,
      title: est.title,
      lineItems: est.lineItems,
      subtotal: est.subtotal,
      taxRate: est.taxRate,
      total: est.total,
      depositAmount: est.depositAmount,
      depositPaid: est.depositPaid,
      estimatedTimeline: defaultTpl.estimatedTimeline,
      warrantyTerms: defaultTpl.warrantyTerms,
      notes: est.notes,
      createdAt: est.createdAt,
      signedBy: est.signedBy || undefined,
      signedAt: est.signedAt || undefined,
    };
    setActiveContractEstimate(est);
    setActiveContract(contractData);
  };

  const handleCreate = async (initialStatus: EstimateStatus, openContractAfter = false) => {
    if (!profile) return;
    if (!leadName.trim() || !title.trim() || lineItems.length === 0) {
      toast.error('Enter a customer name, proposal title, and at least one line item.');
      return;
    }
    setSaving(true);
    try {
      const metadataNotes = [
        notes.trim(),
        estimatedTimeline.trim() ? `Estimated Timeline: ${estimatedTimeline.trim()}` : '',
        warrantyTerms.trim() ? `Warranty: ${warrantyTerms.trim()}` : '',
        startDate ? `Target Start: ${fmtShortDate(startDate)}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const created = await createEstimate(profile, {
        leadId: selectedLeadId,
        leadName: leadName.trim(),
        address: address.trim(),
        tradeId: builderTradeGroup.firestoreTradeId,
        title: title.trim().slice(0, 180),
        lineItems: lineItems.slice(0, 40),
        taxRate,
        depositAmount,
        notes: metadataNotes.slice(0, 2000),
        status: initialStatus,
      });
      setEstimates((prev) => [created, ...prev]);
      setBuilderOpen(false);
      toast.success(
        openContractAfter
          ? 'Estimate saved and Work Contract generated.'
          : initialStatus === 'sent'
            ? 'Estimate created & marked Sent.'
            : 'Draft estimate saved.'
      );
      if (openContractAfter) {
        setActiveContractEstimate(created);
        setActiveContract({
          contractNumber: makeContractNumber(created.id),
          companyName,
          contractorName: repName,
          tradeLabel: builderTradeGroup.label,
          licenseLabel: builderTradeGroup.licenseLabel,
          customerName: created.leadName,
          customerAddress: created.address,
          customerPhone: customerPhone.trim() || undefined,
          customerEmail: customerEmail.trim() || undefined,
          title: created.title,
          lineItems: created.lineItems,
          subtotal: created.subtotal,
          taxRate: created.taxRate,
          total: created.total,
          depositAmount: created.depositAmount,
          depositPaid: created.depositPaid,
          startDate: startDate || undefined,
          estimatedTimeline,
          warrantyTerms,
          notes,
          createdAt: created.createdAt,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save estimate.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (est: Estimate, status: EstimateStatus) => {
    try {
      await updateEstimate(est.id, { status });
      setEstimates((prev) => prev.map((e) => (e.id === est.id ? { ...e, status } : e)));
      toast.success(`Estimate marked as ${ESTIMATE_STATUS_META[status].label}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const handleToggleDeposit = async (est: Estimate) => {
    const nextPaid = !est.depositPaid;
    try {
      await updateEstimate(est.id, { depositPaid: nextPaid });
      setEstimates((prev) => prev.map((e) => (e.id === est.id ? { ...e, depositPaid: nextPaid } : e)));
      toast.success(nextPaid ? 'Deposit recorded as paid.' : 'Deposit marked unpaid.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update deposit.');
    }
  };

  const handleConfirmSignature = async () => {
    if (!signingEstimate || !signerName.trim()) {
      toast.error('Enter the customer signature name.');
      return;
    }
    setSigningBusy(true);
    const signedAt = new Date().toISOString();
    try {
      await updateEstimate(signingEstimate.id, {
        status: 'signed',
        signedBy: signerName.trim(),
        signedAt,
      });
      setEstimates((prev) =>
        prev.map((e) =>
          e.id === signingEstimate.id
            ? { ...e, status: 'signed', signedBy: signerName.trim(), signedAt }
            : e
        )
      );
      if (activeContractEstimate?.id === signingEstimate.id) {
        setActiveContract((prev) =>
          prev ? { ...prev, signedBy: signerName.trim(), signedAt } : prev
        );
      }
      toast.success(`Contract e-signed by ${signerName.trim()}!`);
      setSigningEstimate(null);
      setSignerName('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save signature.');
    } finally {
      setSigningBusy(false);
    }
  };

  const handleConvertToJob = async (est: Estimate) => {
    if (!profile) return;
    try {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      await createJob(profile, {
        leadId: est.leadId,
        estimateId: est.id,
        customerName: est.leadName,
        address: est.address,
        tradeId: est.tradeId,
        title: est.title,
        stage: 'scheduled',
        scheduledDate: tomorrow,
        assignedToName: profile.name,
        crewNotes: est.notes,
        jobValue: est.total,
        commissionRate: profile.commissionRate ?? trade.defaultCommissionRate,
        paymentStatus: est.depositPaid ? 'deposit_paid' : 'unpaid',
        progressPct: 20,
      });
      toast.success('Converted to scheduled Field Job!');
      navigate('/jobs');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create job.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteEstimate(id);
      setEstimates((prev) => prev.filter((e) => e.id !== id));
      toast.success('Estimate deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete estimate.');
    }
  };

  const filtered = useMemo(
    () => (statusFilter === 'all' ? estimates : estimates.filter((e) => e.status === statusFilter)),
    [estimates, statusFilter]
  );

  const totals = useMemo(() => {
    const quoted = estimates.reduce((s, e) => s + e.total, 0);
    const signed = estimates.filter((e) => e.status === 'signed').reduce((s, e) => s + e.total, 0);
    const deposits = estimates.filter((e) => e.depositPaid).reduce((s, e) => s + e.depositAmount, 0);
    return { quoted, signed, deposits };
  }, [estimates]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estimates, Templates & Work Contracts"
        subtitle="Select from 4 core trades and 12 ready-made templates — including Interior Restoration, Water Mitigation, and Flooding bundles for Roofing — to auto-generate printable work contracts."
        actions={
          <button
            type="button"
            onClick={() => openBuilderWithTemplate(catalogTradeKey, selectedTemplateId)}
            className="btn-primary"
          >
            <Plus size={15} />
            New {selectedTradeGroup.label} Estimate
          </button>
        }
      />

      {/* KPI Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-panel p-4">
          <div className="text-xs text-[var(--text-secondary)]">Total Quoted Pipeline</div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
            {fmtCurrency(totals.quoted)}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="text-xs text-[var(--text-secondary)]">Signed Contracts</div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-[#8BF000] mt-1">
            {fmtCurrency(totals.signed)}
          </div>
        </div>
        <div className="surface-panel p-4">
          <div className="text-xs text-[var(--text-secondary)]">Deposits Collected</div>
          <div className="font-display text-2xl font-extrabold tabular-nums text-sky-400 mt-1">
            {fmtCurrency(totals.deposits)}
          </div>
        </div>
      </div>

      {/* Trade & Template Library Selector (4 trades x 3 templates each) */}
      <section className="surface-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-[#8BF000]" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Trade Estimate Template Library
            </h2>
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            {ESTIMATE_TRADE_GROUPS.length} trades · 3 templates per trade
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="field-label">Select Trade Category</label>
            <select
              value={catalogTradeKey}
              onChange={(e) => handleCatalogTradeChange(e.target.value as EstimateTradeKey)}
              className="field-input"
              aria-label="Select trade category"
            >
              {ESTIMATE_TRADE_GROUPS.map((group) => (
                <option key={group.key} value={group.key}>
                  {group.label} ({group.templates.length} templates)
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="field-label">Select {selectedTradeGroup.label} Estimate Template</label>
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="field-input"
              aria-label="Select estimate template"
            >
              {selectedTradeGroup.templates.map((tpl) => {
                const tplTotal = tpl.items.reduce((s, item) => s + item.qty * item.unitPrice, 0);
                return (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.title} — {fmtCurrency(tplTotal)}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              onClick={() => openBuilderWithTemplate(catalogTradeKey, selectedTemplateId)}
              className="btn-primary w-full justify-center"
            >
              <FileSignature size={15} />
              Use Template
            </button>
          </div>
        </div>

        {/* Visual cards for the 3 templates of the selected trade */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {selectedTradeGroup.templates.map((tpl) => {
            const tplTotal = tpl.items.reduce((s, item) => s + item.qty * item.unitPrice, 0);
            const active = tpl.id === selectedTemplateId;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedTemplateId(tpl.id);
                  openBuilderWithTemplate(selectedTradeGroup.key, tpl.id);
                }}
                className={`text-left rounded-xl p-3.5 border transition-colors ${
                  active
                    ? 'bg-[#8BF000]/10 border-[#8BF000]/45'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[#8BF000]/35'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                    {tpl.title}
                  </div>
                  <span className="font-mono text-xs font-extrabold text-[#8BF000] shrink-0">
                    {fmtCurrency(tplTotal)}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1.5 line-clamp-2">
                  {tpl.summary}
                </p>
                <div className="text-[10px] font-semibold text-[var(--text-muted)] mt-2">
                  {tpl.items.length} line items · {tpl.defaultDepositPct}% deposit · Generates contract
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'draft', 'sent', 'viewed', 'signed', 'declined'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition-colors ${
                statusFilter === st
                  ? 'bg-[#8BF000] text-[#070A05]'
                  : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Estimate & Contract Builder Panel */}
      {builderOpen && (
        <section className="surface-panel p-6 space-y-5 border-[#8BF000]/45">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Create {builderTradeGroup.label} Estimate &amp; Work Contract
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Customize client details, line items, and schedule below, then generate a signed-ready work contract.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Close builder"
            >
              <X size={18} />
            </button>
          </div>

          {/* Trade & Template Dropdowns inside Builder */}
          <div className="grid sm:grid-cols-2 gap-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3.5">
            <div>
              <label className="field-label">Trade Category</label>
              <select
                value={builderTradeKey}
                onChange={(e) => handleBuilderTradeChange(e.target.value as EstimateTradeKey)}
                className="field-input"
              >
                {ESTIMATE_TRADE_GROUPS.map((group) => (
                  <option key={group.key} value={group.key}>
                    {group.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Starting Template</label>
              <select
                value={builderTemplateId}
                onChange={(e) => handleBuilderTemplateChange(e.target.value)}
                className="field-input"
              >
                {builderTradeGroup.templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bundle Interior Restoration, Water Mitigation, or Flooding with Roofing */}
          {bundleGroups.length > 0 && (
            <div className="rounded-xl bg-[var(--bg-elevated)] border border-[#8BF000]/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#8BF000]">
                    {builderTradeKey === 'roofing'
                      ? 'Bundle Interior, Water Mitigation, or Flooding with Roofing'
                      : 'Optional Restoration Add-On Bundles'}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    Add itemized Interior Restoration, Water Mitigation, and/or Flooding templates directly into this estimate and combined work contract ({lineItems.length}/40 line items used).
                  </p>
                </div>
                {bundledTemplateIds.length > 0 && (
                  <span className="text-[11px] font-bold text-[#8BF000]">
                    {bundledTemplateIds.length} add-on{bundledTemplateIds.length === 1 ? '' : 's'} attached
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                {bundleGroups.map((group) => (
                  <div
                    key={group.key}
                    className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3 space-y-2"
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      {group.label} Add-Ons
                    </div>
                    <div className="space-y-1.5">
                      {group.templates.map((tpl) => {
                        const tplTotal = tpl.items.reduce((s, it) => s + it.qty * it.unitPrice, 0);
                        const added = bundledTemplateIds.includes(tpl.id);
                        return (
                          <div
                            key={tpl.id}
                            className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 border transition-colors ${
                              added
                                ? 'bg-[#8BF000]/10 border-[#8BF000]/45'
                                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                                {tpl.title}
                              </div>
                              <div className="text-[10px] text-[var(--text-secondary)]">
                                {tpl.items.length} items · {fmtCurrency(tplTotal)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleBundleTemplate(tpl)}
                              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                added
                                  ? 'bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'
                                  : 'bg-[#8BF000] text-[#070A05] hover:bg-[#9DFF14]'
                              }`}
                            >
                              {added ? 'Remove' : '+ Add'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Customer & Property Fields */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="field-label">Attach existing lead (optional)</label>
              <select
                value={selectedLeadId}
                onChange={(e) => applyLead(e.target.value)}
                className="field-input"
              >
                <option value="">Manual customer entry</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} — {l.address || l.phone}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Customer name</label>
              <input
                type="text"
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="e.g. Robert & Linda Callahan"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Property address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, City, State ZIP"
                className="field-input"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="field-label">Customer phone (for contract)</label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="(555) 123-4567"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Customer email (for contract)</label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="client@email.com"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Target start date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Proposal / contract title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="field-input"
            />
          </div>

          {/* Line Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="field-label !mb-0">Itemized Scope &amp; Pricing</span>
              <button
                type="button"
                onClick={() =>
                  setLineItems((prev) => [
                    ...prev,
                    { description: '', qty: 1, unit: 'Job', unitPrice: 0 },
                  ])
                }
                className="text-xs font-bold text-[#8BF000] hover:underline"
              >
                + Add Line Item
              </button>
            </div>
            <div className="space-y-2">
              {lineItems.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center bg-[var(--bg-elevated)] p-2.5 rounded-xl border border-[var(--border-subtle)]"
                >
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row))
                      )
                    }
                    placeholder="Line item description"
                    className="col-span-12 sm:col-span-5 field-input text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={item.qty}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, qty: Math.max(1, Number(e.target.value) || 1) } : row))
                      )
                    }
                    className="col-span-3 sm:col-span-2 field-input text-xs font-mono"
                    aria-label="Quantity"
                  />
                  <input
                    type="text"
                    value={item.unit}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                      )
                    }
                    placeholder="Unit"
                    className="col-span-3 sm:col-span-1 field-input text-xs"
                    aria-label="Unit"
                  />
                  <input
                    type="number"
                    min={0}
                    value={item.unitPrice}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, unitPrice: Math.max(0, Number(e.target.value) || 0) } : row
                        )
                      )
                    }
                    className="col-span-4 sm:col-span-3 field-input text-xs font-mono"
                    aria-label="Unit Price"
                  />
                  <button
                    type="button"
                    onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-2 sm:col-span-1 p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-400 flex justify-center"
                    aria-label="Remove item"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="field-label">Tax rate (%)</label>
              <input
                type="number"
                min={0}
                max={25}
                step={0.5}
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
                className="field-input font-mono"
              />
            </div>
            <div>
              <label className="field-label">Deposit required (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={depositPct}
                onChange={(e) => setDepositPct(Number(e.target.value) || 0)}
                className="field-input font-mono"
              />
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Total Proposal</div>
                <div className="font-display text-xl font-extrabold text-[#8BF000] tabular-nums">
                  {fmtCurrency(total)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[var(--text-secondary)]">Deposit</div>
                <div className="font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {fmtCurrency(depositAmount)}
                </div>
              </div>
            </div>
          </div>

          {/* Contract Timeline & Warranty */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Estimated completion timeline</label>
              <input
                type="text"
                value={estimatedTimeline}
                onChange={(e) => setEstimatedTimeline(e.target.value)}
                placeholder="e.g. 2–3 Business Days"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Warranty terms</label>
              <input
                type="text"
                value={warrantyTerms}
                onChange={(e) => setWarrantyTerms(e.target.value)}
                placeholder="e.g. 10-Year Workmanship Warranty"
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Terms &amp; Scope Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="field-input"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={openContractFromBuilder}
              className="btn-secondary border-[#8BF000]/40 text-[#8BF000]"
            >
              <FileSignature size={14} />
              Preview Work Contract
            </button>

            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setBuilderOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCreate('draft', false)}
                className="btn-secondary"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCreate('sent', true)}
                className="btn-primary"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Save &amp; Generate Contract
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Estimates List */}
      {loading ? (
        <div className="surface-panel p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading estimates…
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-panel p-10 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-[#8BF000]/15 text-[#8BF000] flex items-center justify-center mx-auto">
            <FileSpreadsheet size={22} />
          </div>
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
            No estimates yet
          </h3>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Choose any trade and template above to build an itemized proposal, generate a complete
            work contract, capture an e-signature, and convert directly into a field job.
          </p>
          <button
            type="button"
            onClick={() => openBuilderWithTemplate(catalogTradeKey, selectedTemplateId)}
            className="btn-primary"
          >
            <Plus size={15} />
            Create First Estimate
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((est) => {
            const meta = ESTIMATE_STATUS_META[est.status];
            const estTradeLabel = findEstimateTradeGroup(
              inferEstimateTradeKey(est.tradeId, est.title)
            ).label;
            return (
              <article key={est.id} className="surface-panel p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                        {est.title}
                      </h3>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {estTradeLabel}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] ${meta.textCls}`}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.dotColor }}
                        />
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {est.leadName}
                      {est.address ? ` · ${est.address}` : ''} · Created {fmtShortDate(est.createdAt)}
                    </div>
                    {est.signedBy && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8BF000]">
                        <CheckCircle2 size={13} />
                        E-Signed by {est.signedBy} on {fmtShortDate(est.signedAt)}
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-display text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
                      {fmtCurrency(est.total)}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                      Deposit: {fmtCurrency(est.depositAmount)}{' '}
                      <span className={est.depositPaid ? 'text-[#8BF000] font-bold' : 'text-amber-400'}>
                        ({est.depositPaid ? 'Paid' : 'Pending'})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Line item preview */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-3 border-t border-[var(--border-subtle)]">
                  {est.lineItems.slice(0, 6).map((li, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-xs"
                    >
                      <span className="truncate text-[var(--text-secondary)]">
                        {li.qty}× {li.description}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                        {fmtCurrency(li.qty * li.unitPrice)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={est.status}
                      onChange={(e) => void handleStatusChange(est, e.target.value as EstimateStatus)}
                      className="rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                      aria-label="Estimate status"
                    >
                      <option value="draft">Draft</option>
                      <option value="sent">Sent</option>
                      <option value="viewed">Viewed</option>
                      <option value="signed">Signed</option>
                      <option value="declined">Declined</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => openContractFromEstimate(est)}
                      className="btn-secondary text-xs !py-1.5 border-[#8BF000]/40 text-[#8BF000]"
                    >
                      <FileSignature size={13} />
                      Generate Work Contract
                    </button>

                    {est.status !== 'signed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSigningEstimate(est);
                          setSignerName(est.leadName);
                        }}
                        className="btn-secondary text-xs !py-1.5"
                      >
                        <PenTool size={13} className="text-[#8BF000]" />
                        Capture E-Signature
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleToggleDeposit(est)}
                      className="btn-secondary text-xs !py-1.5"
                    >
                      <DollarSign size={13} className="text-[#8BF000]" />
                      {est.depositPaid ? 'Deposit Paid' : 'Mark Deposit Paid'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConvertToJob(est)}
                      className="btn-primary text-xs !py-1.5"
                    >
                      <Briefcase size={13} />
                      Schedule as Field Job
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(est.id)}
                      className="p-2 rounded-full text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10"
                      aria-label="Delete estimate"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Work Contract Modal */}
      {activeContract && (
        <WorkContractModal
          contract={activeContract}
          onClose={() => {
            setActiveContract(null);
            setActiveContractEstimate(null);
          }}
          onRequestSign={
            activeContractEstimate && activeContractEstimate.status !== 'signed'
              ? () => {
                  setSigningEstimate(activeContractEstimate);
                  setSignerName(activeContractEstimate.leadName);
                }
              : undefined
          }
        />
      )}

      {/* E-Signature Modal */}
      {signingEstimate && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="surface-panel max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Digital Contract E-Signature
              </h3>
              <button
                type="button"
                onClick={() => setSigningEstimate(null)}
                className="p-1 text-[var(--text-secondary)]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] p-3.5 text-xs space-y-1">
              <div className="font-bold text-[var(--text-primary)]">{signingEstimate.title}</div>
              <div className="text-[var(--text-secondary)]">
                Total contract value:{' '}
                <span className="font-mono font-bold text-[#8BF000]">
                  {fmtCurrency(signingEstimate.total)}
                </span>
              </div>
            </div>
            <div>
              <label className="field-label">Customer Legal Name / E-Signature</label>
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Type full name to sign"
                className="field-input font-display italic text-base"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSigningEstimate(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={signingBusy}
                onClick={() => void handleConfirmSignature()}
                className="btn-primary"
              >
                {signingBusy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                Sign &amp; Approve
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
