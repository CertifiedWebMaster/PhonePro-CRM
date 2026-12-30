import { useEffect, useState } from 'react';
import {
  X,
  Trash2,
  Save,
  Loader2,
  Phone,
  Mail,
  Home,
  DollarSign,
  ShieldAlert,
  FileText,
  Navigation,
  ExternalLink,
  CalendarClock,
  Layers,
  Building2,
  Landmark,
  CloudLightning,
  CheckCircle2,
  MapPin,
  Edit3,
  MessageSquareText,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  fmtCurrency,
  fmtDate,
  fmtShortDate,
  LEAD_STATUS_META,
  ROOF_CONDITION_META,
  toLocalInput,
  type Lead,
  type LeadStatus,
  type PropertyDetails,
  type RoofCondition,
  type UserProfile,
} from '../types';
import { deleteLead, updateLead } from '../lib/db';
import { MiniMap } from './MiniMap';
import { Attachments } from './Attachments';
import { CalendarButtons } from './CalendarButtons';

interface LeadDrawerProps {
  lead: Lead | null;
  teamUsers: UserProfile[];
  isAdmin: boolean;
  onClose: () => void;
  onUpdated: (updated: Lead) => void;
  onDeleted: (leadId: string) => void;
}

type DrawerTab = 'property' | 'roof' | 'edit' | 'media';

const STATUS_KEYS: LeadStatus[] = ['new', 'contacted', 'callback', 'appointment', 'won', 'lost'];
const ROOF_CONDITION_KEYS: RoofCondition[] = [
  'needs_replacement',
  'storm_damage',
  'worn',
  'aging',
  'fair',
  'good',
  'excellent',
];

function numOrUndef(val: string): number | undefined {
  const cleaned = val.replace(/[$,\s]/g, '').trim();
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

function DetailRow({
  label,
  value,
  mono = false,
  accent,
}: {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  accent?: string;
}) {
  const display =
    value === undefined || value === null || value === '' ? '—' : String(value);
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-white/[0.05] last:border-0 text-xs">
      <span className="text-slate-400 shrink-0">{label}</span>
      <span
        className={`text-right break-words ${mono ? 'font-mono tabular-nums' : ''} ${
          accent || (display === '—' ? 'text-slate-600' : 'text-slate-100 font-medium')
        }`}
      >
        {display}
      </span>
    </div>
  );
}

export function LeadDrawer({
  lead,
  teamUsers,
  isAdmin,
  onClose,
  onUpdated,
  onDeleted,
}: LeadDrawerProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<DrawerTab>('property');

  // CRM fields
  const [status, setStatus] = useState<LeadStatus>('new');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [appointmentAt, setAppointmentAt] = useState('');
  const [callbackAt, setCallbackAt] = useState('');
  const [agentId, setAgentId] = useState('');

  // Editable property dossier strings
  const [propertyName, setPropertyName] = useState('');
  const [subdivision, setSubdivision] = useState('');
  const [county, setCounty] = useState('');
  const [parcelId, setParcelId] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [assessedValue, setAssessedValue] = useState('');
  const [marketValueNow, setMarketValueNow] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [purchasedFrom, setPurchasedFrom] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [estimatedEquity, setEstimatedEquity] = useState('');
  const [mortgageBalance, setMortgageBalance] = useState('');
  const [mortgageLender, setMortgageLender] = useState('');
  const [annualTaxes, setAnnualTaxes] = useState('');
  const [roofCondition, setRoofCondition] = useState<RoofCondition | ''>('');
  const [roofMaterial, setRoofMaterial] = useState('');
  const [roofAgeYears, setRoofAgeYears] = useState('');
  const [lastReroofDate, setLastReroofDate] = useState('');
  const [lastReroofPermit, setLastReroofPermit] = useState('');
  const [roofSquares, setRoofSquares] = useState('');
  const [roofPitch, setRoofPitch] = useState('');
  const [estimatedReroofCost, setEstimatedReroofCost] = useState('');
  const [stormExposure, setStormExposure] = useState('');
  const [visibleRoofNotes, setVisibleRoofNotes] = useState('');
  const [yearBuilt, setYearBuilt] = useState('');
  const [livingSqft, setLivingSqft] = useState('');
  const [lotSizeSqft, setLotSizeSqft] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [bathrooms, setBathrooms] = useState('');
  const [stories, setStories] = useState('');
  const [constructionType, setConstructionType] = useState('');
  const [insuranceCarrier, setInsuranceCarrier] = useState('');
  const [insuranceRenewalMonth, setInsuranceRenewalMonth] = useState('');
  const [floodZone, setFloodZone] = useState('');
  const [hoaName, setHoaName] = useState('');
  const [hoaFeeMonthly, setHoaFeeMonthly] = useState('');

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setActiveTab('property');
    setStatus(lead.status);
    setName(lead.name || '');
    setPhone(lead.phone || '');
    setEmail(lead.email || '');
    setAddress(lead.address || '');
    setNotes(lead.notes || '');
    setAppointmentAt(toLocalInput(lead.appointmentAt));
    setCallbackAt(toLocalInput(lead.callbackAt));
    setAgentId(lead.agentId);

    const p = lead.property || {};
    setPropertyName(p.propertyName || '');
    setSubdivision(p.subdivision || '');
    setCounty(p.county || '');
    setParcelId(p.parcelId || '');
    setPropertyType(p.propertyType || '');
    setAssessedValue(p.assessedValue !== undefined ? String(p.assessedValue) : '');
    setMarketValueNow(p.marketValueNow !== undefined ? String(p.marketValueNow) : '');
    setPurchaseDate(p.purchaseDate || '');
    setPurchasedFrom(p.purchasedFrom || '');
    setPurchasePrice(p.purchasePrice !== undefined ? String(p.purchasePrice) : '');
    setEstimatedEquity(p.estimatedEquity !== undefined ? String(p.estimatedEquity) : '');
    setMortgageBalance(p.mortgageBalance !== undefined ? String(p.mortgageBalance) : '');
    setMortgageLender(p.mortgageLender || '');
    setAnnualTaxes(p.annualTaxes !== undefined ? String(p.annualTaxes) : '');
    setRoofCondition(p.roofCondition || '');
    setRoofMaterial(p.roofMaterial || '');
    setRoofAgeYears(p.roofAgeYears !== undefined ? String(p.roofAgeYears) : '');
    setLastReroofDate(p.lastReroofDate || '');
    setLastReroofPermit(p.lastReroofPermit || '');
    setRoofSquares(p.roofSquares !== undefined ? String(p.roofSquares) : '');
    setRoofPitch(p.roofPitch || '');
    setEstimatedReroofCost(
      p.estimatedReroofCost !== undefined ? String(p.estimatedReroofCost) : ''
    );
    setStormExposure(p.stormExposure || '');
    setVisibleRoofNotes(p.visibleRoofNotes || '');
    setYearBuilt(p.yearBuilt !== undefined ? String(p.yearBuilt) : '');
    setLivingSqft(p.livingSqft !== undefined ? String(p.livingSqft) : '');
    setLotSizeSqft(p.lotSizeSqft !== undefined ? String(p.lotSizeSqft) : '');
    setBedrooms(p.bedrooms !== undefined ? String(p.bedrooms) : '');
    setBathrooms(p.bathrooms !== undefined ? String(p.bathrooms) : '');
    setStories(p.stories !== undefined ? String(p.stories) : '');
    setConstructionType(p.constructionType || '');
    setInsuranceCarrier(p.insuranceCarrier || '');
    setInsuranceRenewalMonth(p.insuranceRenewalMonth || '');
    setFloodZone(p.floodZone || '');
    setHoaName(p.hoaName || '');
    setHoaFeeMonthly(p.hoaFeeMonthly !== undefined ? String(p.hoaFeeMonthly) : '');
  }, [lead]);

  if (!lead) return null;

  const prop = lead.property || {};
  const gainDollars =
    typeof prop.marketValueNow === 'number' && typeof prop.purchasePrice === 'number'
      ? prop.marketValueNow - prop.purchasePrice
      : null;
  const gainPct =
    gainDollars !== null && prop.purchasePrice && prop.purchasePrice > 0
      ? Math.round((gainDollars / prop.purchasePrice) * 100)
      : null;
  const roofMeta = prop.roofCondition ? ROOF_CONDITION_META[prop.roofCondition] : null;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    lead.address || (lead.lat && lead.lng ? `${lead.lat},${lead.lng}` : '')
  )}`;
  const streetViewUrl =
    typeof lead.lat === 'number' && typeof lead.lng === 'number'
      ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lead.lat},${lead.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lead.address || '')}`;

  const handleSave = async () => {
    setSaving(true);
    try {
      const assignedUser = teamUsers.find((u) => u.uid === agentId);
      const nextProperty: PropertyDetails = {
        ...prop,
        propertyName: propertyName.trim() || undefined,
        subdivision: subdivision.trim() || undefined,
        county: county.trim() || undefined,
        parcelId: parcelId.trim() || undefined,
        propertyType: propertyType.trim() || undefined,
        assessedValue: numOrUndef(assessedValue),
        marketValueNow: numOrUndef(marketValueNow),
        purchaseDate: purchaseDate.trim() || undefined,
        purchasedFrom: purchasedFrom.trim() || undefined,
        purchasePrice: numOrUndef(purchasePrice),
        estimatedEquity: numOrUndef(estimatedEquity),
        mortgageBalance: numOrUndef(mortgageBalance),
        mortgageLender: mortgageLender.trim() || undefined,
        annualTaxes: numOrUndef(annualTaxes),
        roofCondition: (roofCondition || undefined) as RoofCondition | undefined,
        roofMaterial: roofMaterial.trim() || undefined,
        roofAgeYears: numOrUndef(roofAgeYears),
        lastReroofDate: lastReroofDate.trim() || undefined,
        lastReroofPermit: lastReroofPermit.trim() || undefined,
        roofSquares: numOrUndef(roofSquares),
        roofPitch: roofPitch.trim() || undefined,
        estimatedReroofCost: numOrUndef(estimatedReroofCost),
        stormExposure: stormExposure.trim() || undefined,
        visibleRoofNotes: visibleRoofNotes.trim() || undefined,
        yearBuilt: numOrUndef(yearBuilt),
        livingSqft: numOrUndef(livingSqft),
        lotSizeSqft: numOrUndef(lotSizeSqft),
        bedrooms: numOrUndef(bedrooms),
        bathrooms: numOrUndef(bathrooms),
        stories: numOrUndef(stories),
        constructionType: constructionType.trim() || undefined,
        insuranceCarrier: insuranceCarrier.trim() || undefined,
        insuranceRenewalMonth: insuranceRenewalMonth.trim() || undefined,
        floodZone: floodZone.trim() || undefined,
        hoaName: hoaName.trim() || undefined,
        hoaFeeMonthly: numOrUndef(hoaFeeMonthly),
      };

      const patch = {
        status,
        name: name.trim() || lead.name,
        phone: phone.trim() || lead.phone,
        email: email.trim(),
        address: address.trim(),
        notes,
        appointmentAt,
        callbackAt,
        property: nextProperty,
        ...(isAdmin && assignedUser
          ? { agentId: assignedUser.uid, agentName: assignedUser.name }
          : {}),
      };
      await updateLead(lead.id, patch);
      onUpdated({
        ...lead,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
      toast.success('Property dossier & lead updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save lead.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStage = async (nextStatus: LeadStatus) => {
    setStatus(nextStatus);
    try {
      await updateLead(lead.id, { status: nextStatus });
      onUpdated({ ...lead, status: nextStatus, updatedAt: new Date().toISOString() });
      toast.success(`Stage set to ${LEAD_STATUS_META[nextStatus].label}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update stage.');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteLead(lead.id);
      onDeleted(lead.id);
      onClose();
      toast.success('Lead removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete lead.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-[#0F172A] border-l border-white/[0.1] h-full flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Property Header */}
        <div className="px-6 pt-5 pb-4 bg-[#111827] border-b border-white/[0.08] space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="font-semibold text-indigo-300">
                  {prop.propertyName || lead.listName}
                </span>
                {prop.subdivision && <span>· {prop.subdivision}</span>}
                {prop.county && <span>· {prop.county}</span>}
              </div>
              <h2 className="font-display text-2xl font-bold text-white mt-0.5 truncate">
                {lead.name || lead.phone}
              </h2>
              {lead.address && (
                <div className="flex items-center gap-1.5 text-xs text-slate-300 mt-1">
                  <MapPin size={13} className="text-rose-400 shrink-0" />
                  <span className="truncate">{lead.address}</span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
              aria-label="Close lead details"
            >
              <X size={18} />
            </button>
          </div>

          {/* Quick Contact & Map Action Bar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/25 text-xs font-medium transition-colors"
            >
              <Phone size={13} />
              <span className="font-mono tabular-nums">{lead.phone}</span>
            </a>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/campaigns');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 hover:bg-indigo-500/25 text-xs font-medium transition-colors"
            >
              <MessageSquareText size={13} />
              SMS Blast
            </button>
            {lead.address && (
              <>
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1] text-slate-200 hover:bg-white/[0.1] text-xs font-medium transition-colors"
                >
                  <Navigation size={13} className="text-sky-400" />
                  Directions
                </a>
                <a
                  href={streetViewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1] text-slate-200 hover:bg-white/[0.1] text-xs font-medium transition-colors"
                >
                  <ExternalLink size={13} className="text-amber-300" />
                  Street View
                </a>
              </>
            )}
            {lead.email && (
              <a
                href={`mailto:${lead.email}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white text-xs transition-colors"
              >
                <Mail size={13} />
                <span className="truncate max-w-[160px]">{lead.email}</span>
              </a>
            )}
          </div>

          {/* 4-Metric Property Valuation & Roof Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div className="rounded-xl bg-[#0B0F17] border border-white/[0.07] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Market Value Now
              </div>
              <div className="font-mono text-sm font-bold text-white tabular-nums mt-0.5">
                {fmtCurrency(prop.marketValueNow)}
              </div>
              {gainPct !== null && (
                <div className="text-[10px] font-mono text-emerald-400 tabular-nums">
                  +{fmtCurrency(gainDollars)} ({gainPct > 0 ? `+${gainPct}%` : `${gainPct}%`})
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#0B0F17] border border-white/[0.07] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Purchase Price
              </div>
              <div className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
                {fmtCurrency(prop.purchasePrice)}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {prop.purchaseDate ? fmtShortDate(prop.purchaseDate) : 'Date unknown'}
              </div>
            </div>

            <div className="rounded-xl bg-[#0B0F17] border border-white/[0.07] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Re-Roof Condition
              </div>
              <div
                className={`text-xs font-semibold mt-0.5 truncate ${
                  roofMeta ? roofMeta.textCls : 'text-slate-300'
                }`}
              >
                {roofMeta ? roofMeta.label.split(' (')[0] : 'Uninspected'}
              </div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                {prop.roofAgeYears !== undefined ? `${prop.roofAgeYears} yrs old` : 'Age N/A'}
                {prop.estimatedReroofCost ? ` · ${fmtCurrency(prop.estimatedReroofCost)}` : ''}
              </div>
            </div>

            <div className="rounded-xl bg-[#0B0F17] border border-white/[0.07] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Est. Equity
              </div>
              <div className="font-mono text-sm font-bold text-indigo-300 tabular-nums mt-0.5">
                {fmtCurrency(prop.estimatedEquity)}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                Assessed {fmtCurrency(prop.assessedValue)}
              </div>
            </div>
          </div>

          {/* Pipeline Stage Quick Selector */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {STATUS_KEYS.map((k) => {
              const active = status === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => void handleQuickStage(k)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-indigo-500/25 border-indigo-400/60 text-white'
                      : 'bg-[#0B0F17] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  {LEAD_STATUS_META[k].label}
                </button>
              );
            })}
          </div>

          {/* Tab Bar */}
          <div className="flex items-center gap-1 pt-1 border-t border-white/[0.06]">
            {(
              [
                ['property', 'Property & Sale History', Home],
                ['roof', 'Re-Roof & Storm Intel', ShieldAlert],
                ['edit', 'Edit Dossier & CRM', Edit3],
                ['media', 'Aerial & Files', Layers],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === id
                    ? 'bg-indigo-500/20 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                }`}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {activeTab === 'property' && (
            <>
              {/* Appointment / Callback Banner if scheduled */}
              {(lead.appointmentAt || lead.callbackAt) && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                      <CalendarClock size={14} />
                      {lead.appointmentAt
                        ? `Inspection: ${fmtDate(lead.appointmentAt)}`
                        : `Callback: ${fmtDate(lead.callbackAt)}`}
                    </span>
                    <span className="text-slate-400">Rep: {lead.agentName}</span>
                  </div>
                  {lead.appointmentAt && <CalendarButtons lead={lead} />}
                </div>
              )}

              {/* Ownership, Purchase & Valuation Card */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-white pb-2 border-b border-white/[0.07]">
                  <DollarSign size={14} className="text-emerald-400" />
                  <span>Valuation, Purchase & Equity</span>
                </div>
                <DetailRow label="Property Name" value={prop.propertyName} />
                <DetailRow label="Current Market Value" value={fmtCurrency(prop.marketValueNow)} mono accent="text-emerald-300 font-semibold" />
                <DetailRow label="County Assessed Value" value={fmtCurrency(prop.assessedValue)} mono />
                <DetailRow label="Date Purchased" value={fmtShortDate(prop.purchaseDate)} />
                <DetailRow label="Purchased From (Seller)" value={prop.purchasedFrom} accent="text-indigo-200 font-medium" />
                <DetailRow label="Purchase Price" value={fmtCurrency(prop.purchasePrice)} mono />
                <DetailRow
                  label="Appreciation Since Purchase"
                  value={
                    gainDollars !== null
                      ? `${gainDollars >= 0 ? '+' : ''}${fmtCurrency(gainDollars)} (${gainPct !== null ? `${gainPct >= 0 ? '+' : ''}${gainPct}%` : '—'})`
                      : null
                  }
                  mono
                  accent="text-emerald-400 font-semibold"
                />
                <DetailRow label="Estimated Equity" value={fmtCurrency(prop.estimatedEquity)} mono accent="text-indigo-300 font-semibold" />
                <DetailRow label="Est. Mortgage Balance" value={fmtCurrency(prop.mortgageBalance)} mono />
                <DetailRow label="Mortgage Lender" value={prop.mortgageLender} />
                <DetailRow label="Annual Property Taxes" value={fmtCurrency(prop.annualTaxes)} mono />
                <DetailRow
                  label="Homestead Exemption"
                  value={
                    prop.homesteadExempt === undefined
                      ? null
                      : prop.homesteadExempt
                      ? 'Yes (FL Homestead Active)'
                      : 'No'
                  }
                />
                <DetailRow
                  label="Length of Ownership"
                  value={
                    prop.lengthOfOwnershipYears !== undefined
                      ? `${prop.lengthOfOwnershipYears} years`
                      : null
                  }
                />
              </section>

              {/* Deed & Sale History Timeline */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-white pb-2 border-b border-white/[0.07]">
                  <Landmark size={14} className="text-indigo-400" />
                  <span>Deed & Ownership Transfer History</span>
                </div>
                {prop.saleHistory && prop.saleHistory.length > 0 ? (
                  <div className="space-y-2.5">
                    {prop.saleHistory.map((sale, idx) => (
                      <div
                        key={`${sale.date}-${idx}`}
                        className="rounded-lg bg-[#0B0F17] border border-white/[0.06] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            {fmtShortDate(sale.date)}
                          </span>
                          <span className="font-mono font-bold text-emerald-300 tabular-nums">
                            {fmtCurrency(sale.price)}
                          </span>
                        </div>
                        <div className="text-slate-300">
                          <span className="text-slate-500">From:</span> {sale.seller}
                        </div>
                        <div className="text-slate-300">
                          <span className="text-slate-500">To:</span> {sale.buyer}
                        </div>
                        <div className="text-[11px] text-slate-500">{sale.deedType}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    {prop.purchasedFrom || prop.purchaseDate
                      ? `Purchased ${fmtShortDate(prop.purchaseDate)} from ${prop.purchasedFrom || 'prior owner'} for ${fmtCurrency(prop.purchasePrice)}.`
                      : 'No prior deed transfers recorded yet. Click "Edit Dossier & CRM" to add sale details.'}
                  </div>
                )}
              </section>

              {/* Building, Lot & Parcel Specifications */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-white pb-2 border-b border-white/[0.07]">
                  <Building2 size={14} className="text-sky-400" />
                  <span>Building, Lot & Parcel Record</span>
                </div>
                <DetailRow label="Parcel / APN ID" value={prop.parcelId} mono />
                <DetailRow label="County" value={prop.county} />
                <DetailRow label="Subdivision / Neighborhood" value={prop.subdivision} />
                <DetailRow label="Property Type" value={prop.propertyType} />
                <DetailRow label="Zoning" value={prop.zoning} />
                <DetailRow label="Year Built" value={prop.yearBuilt} mono />
                <DetailRow
                  label="Living Area"
                  value={prop.livingSqft ? `${prop.livingSqft.toLocaleString()} sq ft` : null}
                  mono
                />
                <DetailRow
                  label="Lot Size"
                  value={prop.lotSizeSqft ? `${prop.lotSizeSqft.toLocaleString()} sq ft` : null}
                  mono
                />
                <DetailRow
                  label="Layout"
                  value={
                    prop.bedrooms || prop.bathrooms
                      ? `${prop.bedrooms ?? '—'} Bed · ${prop.bathrooms ?? '—'} Bath · ${prop.stories ?? 1} Story`
                      : null
                  }
                />
                <DetailRow label="Construction" value={prop.constructionType} />
                <DetailRow label="Garage / Parking" value={prop.garage} />
                <DetailRow
                  label="Pool / Solar"
                  value={
                    prop.pool !== undefined || prop.solarPanels !== undefined
                      ? `Pool: ${prop.pool ? 'Yes' : 'No'} · Solar Panels: ${prop.solarPanels ? 'Yes' : 'No'}`
                      : null
                  }
                />
                <DetailRow label="FEMA Flood Zone" value={prop.floodZone} />
                <DetailRow
                  label="HOA"
                  value={
                    prop.hoaName
                      ? `${prop.hoaName}${prop.hoaFeeMonthly ? ` (${fmtCurrency(prop.hoaFeeMonthly)}/mo)` : ''}`
                      : null
                  }
                />
              </section>

              {/* Insurance & Homeowner Profile */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-white pb-2 border-b border-white/[0.07]">
                  <CheckCircle2 size={14} className="text-amber-400" />
                  <span>Insurance & Homeowner Profile</span>
                </div>
                <DetailRow label="Homeowners Insurance Carrier" value={prop.insuranceCarrier} accent="text-amber-200 font-medium" />
                <DetailRow label="Policy Renewal Window" value={prop.insuranceRenewalMonth} />
                <DetailRow
                  label="Owner Occupied"
                  value={prop.ownerOccupied === undefined ? null : prop.ownerOccupied ? 'Yes (Primary Residence)' : 'Absentee / Rental'}
                />
                <DetailRow label="Primary Phone" value={lead.phone} mono />
                <DetailRow label="Secondary Phone" value={prop.secondaryPhone} mono />
                <DetailRow label="Email" value={lead.email} />
                <DetailRow label="Source List" value={lead.listName} />
                <DetailRow label="Assigned Rep" value={lead.agentName} />
                <DetailRow label="Added to CRM" value={fmtDate(lead.createdAt)} />
              </section>

              {/* CRM Notes preview */}
              {lead.notes && (
                <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <FileText size={14} className="text-slate-400" />
                    <span>Rep Call & Field Notes</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {lead.notes}
                  </p>
                </section>
              )}
            </>
          )}

          {activeTab === 'roof' && (
            <>
              {/* Roof Condition Hero Banner */}
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  roofMeta ? roofMeta.bgCls : 'bg-[#111827] border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-slate-300/80">
                      Re-Roof Assessment
                    </div>
                    <div
                      className={`font-display text-xl font-bold mt-0.5 ${
                        roofMeta ? roofMeta.textCls : 'text-white'
                      }`}
                    >
                      {roofMeta ? roofMeta.label : 'Inspection Pending'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-300/80">Est. Re-Roof Ticket</div>
                    <div className="font-mono text-lg font-bold text-white tabular-nums">
                      {fmtCurrency(prop.estimatedReroofCost)}
                    </div>
                  </div>
                </div>
                {prop.visibleRoofNotes && (
                  <p className="text-xs text-slate-100/90 leading-relaxed pt-1 border-t border-white/10">
                    {prop.visibleRoofNotes}
                  </p>
                )}
              </div>

              {/* Roof Specs & Permit History */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-white pb-2 border-b border-white/[0.07]">
                  <Home size={14} className="text-indigo-400" />
                  <span>Roof Architecture & Permit History</span>
                </div>
                <DetailRow label="Roof Material" value={prop.roofMaterial} />
                <DetailRow
                  label="Current Roof Age"
                  value={prop.roofAgeYears !== undefined ? `${prop.roofAgeYears} years` : null}
                  mono
                  accent={
                    (prop.roofAgeYears || 0) >= 12
                      ? 'text-amber-300 font-semibold'
                      : 'text-slate-100'
                  }
                />
                <DetailRow label="Last Re-Roof Date" value={fmtShortDate(prop.lastReroofDate)} />
                <DetailRow label="Last Re-Roof Permit #" value={prop.lastReroofPermit} mono />
                <DetailRow
                  label="Roof Footprint Area"
                  value={prop.roofSqft ? `${prop.roofSqft.toLocaleString()} sq ft` : null}
                  mono
                />
                <DetailRow
                  label="Roofing Squares"
                  value={prop.roofSquares ? `${prop.roofSquares} squares` : null}
                  mono
                />
                <DetailRow label="Pitch & Geometry" value={prop.roofPitch} />
                <DetailRow label="Est. Replacement Value" value={fmtCurrency(prop.estimatedReroofCost)} mono accent="text-emerald-300 font-semibold" />
              </section>

              {/* Storm & Insurance Risk */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-white pb-2 border-b border-white/[0.07]">
                  <CloudLightning size={14} className="text-rose-400" />
                  <span>Storm, Hail & Underwriting Exposure</span>
                </div>
                <DetailRow label="Storm Exposure" value={prop.stormExposure} accent="text-rose-200" />
                <DetailRow label="Hail & Wind History" value={prop.hailWindHistory} />
                <DetailRow label="Insurance Carrier" value={prop.insuranceCarrier} />
                <DetailRow label="Renewal Window" value={prop.insuranceRenewalMonth} />
                <DetailRow label="FEMA Flood Zone" value={prop.floodZone} />
              </section>
            </>
          )}

          {activeTab === 'edit' && (
            <div className="space-y-5">
              {/* Contact & Scheduling */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white">Homeowner & Scheduling</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-name">Homeowner Name</label>
                    <input id="edit-name" className="field-input" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-phone">Phone</label>
                    <input id="edit-phone" className="field-input font-mono" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-email">Email</label>
                    <input id="edit-email" className="field-input" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-prop-name">Property Name</label>
                    <input id="edit-prop-name" className="field-input" placeholder="e.g. Bayshore Estates Residence" value={propertyName} onChange={(e) => setPropertyName(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="field-label" htmlFor="edit-address">Street Address</label>
                  <input id="edit-address" className="field-input" value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="drawer-appt">Appointment date & time</label>
                    <input id="drawer-appt" type="datetime-local" className="field-input" value={appointmentAt} onChange={(e) => setAppointmentAt(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="drawer-cb">Callback date & time</label>
                    <input id="drawer-cb" type="datetime-local" className="field-input" value={callbackAt} onChange={(e) => setCallbackAt(e.target.value)} />
                  </div>
                </div>
                {isAdmin && teamUsers.length > 0 && (
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="drawer-agent">Assigned rep</label>
                    <select id="drawer-agent" className="field-input" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                      {teamUsers.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </section>

              {/* Valuation & Purchase History */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white">Valuation & Purchase History</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-market">Market Value Now ($)</label>
                    <input id="edit-market" className="field-input font-mono" placeholder="785000" value={marketValueNow} onChange={(e) => setMarketValueNow(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-assessed">Assessed Property Value ($)</label>
                    <input id="edit-assessed" className="field-input font-mono" placeholder="642000" value={assessedValue} onChange={(e) => setAssessedValue(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-pdate">Purchase Date</label>
                    <input id="edit-pdate" type="date" className="field-input" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-pprice">Purchase Price ($)</label>
                    <input id="edit-pprice" className="field-input font-mono" placeholder="398000" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="field-label" htmlFor="edit-seller">Bought From (Previous Owner / Seller)</label>
                    <input id="edit-seller" className="field-input" placeholder="e.g. Bayshore Coastal Holdings LLC" value={purchasedFrom} onChange={(e) => setPurchasedFrom(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-equity">Estimated Equity ($)</label>
                    <input id="edit-equity" className="field-input font-mono" value={estimatedEquity} onChange={(e) => setEstimatedEquity(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-lender">Mortgage Lender</label>
                    <input id="edit-lender" className="field-input" value={mortgageLender} onChange={(e) => setMortgageLender(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-mbal">Est. Mortgage Balance ($)</label>
                    <input id="edit-mbal" className="field-input font-mono" value={mortgageBalance} onChange={(e) => setMortgageBalance(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-taxes">Annual Property Taxes ($)</label>
                    <input id="edit-taxes" className="field-input font-mono" value={annualTaxes} onChange={(e) => setAnnualTaxes(e.target.value)} />
                  </div>
                </div>
              </section>

              {/* Roof & Re-Roof Fields */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white">Roof & Re-Roof Condition</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rcond">Re-Roof Condition</label>
                    <select
                      id="edit-rcond"
                      className="field-input"
                      value={roofCondition}
                      onChange={(e) => setRoofCondition(e.target.value as RoofCondition | '')}
                    >
                      <option value="">Select condition…</option>
                      {ROOF_CONDITION_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {ROOF_CONDITION_META[k].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rmat">Roof Material</label>
                    <input id="edit-rmat" className="field-input" placeholder="Architectural Shingle, Clay Tile, Metal…" value={roofMaterial} onChange={(e) => setRoofMaterial(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rage">Roof Age (Years)</label>
                    <input id="edit-rage" className="field-input font-mono" value={roofAgeYears} onChange={(e) => setRoofAgeYears(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rcost">Est. Re-Roof Cost ($)</label>
                    <input id="edit-rcost" className="field-input font-mono" value={estimatedReroofCost} onChange={(e) => setEstimatedReroofCost(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rdate">Last Re-Roof Date</label>
                    <input id="edit-rdate" type="date" className="field-input" value={lastReroofDate} onChange={(e) => setLastReroofDate(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rperm">Last Re-Roof Permit #</label>
                    <input id="edit-rperm" className="field-input font-mono" value={lastReroofPermit} onChange={(e) => setLastReroofPermit(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rsq">Roofing Squares</label>
                    <input id="edit-rsq" className="field-input font-mono" value={roofSquares} onChange={(e) => setRoofSquares(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-rpitch">Roof Pitch</label>
                    <input id="edit-rpitch" className="field-input" placeholder="6/12 Hip" value={roofPitch} onChange={(e) => setRoofPitch(e.target.value)} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="field-label" htmlFor="edit-storm">Storm / Wind Exposure</label>
                    <input id="edit-storm" className="field-input" value={stormExposure} onChange={(e) => setStormExposure(e.target.value)} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="field-label" htmlFor="edit-rnotes">Visible Roof Condition Notes</label>
                    <textarea id="edit-rnotes" rows={2} className="field-input resize-y" value={visibleRoofNotes} onChange={(e) => setVisibleRoofNotes(e.target.value)} />
                  </div>
                </div>
              </section>

              {/* Building & Insurance Fields */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white">Parcel, Building & Insurance</h3>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-yr">Year Built</label>
                    <input id="edit-yr" className="field-input font-mono" value={yearBuilt} onChange={(e) => setYearBuilt(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-sqft">Living Sq Ft</label>
                    <input id="edit-sqft" className="field-input font-mono" value={livingSqft} onChange={(e) => setLivingSqft(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-lot">Lot Sq Ft</label>
                    <input id="edit-lot" className="field-input font-mono" value={lotSizeSqft} onChange={(e) => setLotSizeSqft(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-bed">Beds</label>
                    <input id="edit-bed" className="field-input font-mono" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-bath">Baths</label>
                    <input id="edit-bath" className="field-input font-mono" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-stories">Stories</label>
                    <input id="edit-stories" className="field-input font-mono" value={stories} onChange={(e) => setStories(e.target.value)} />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-sub">Subdivision</label>
                    <input id="edit-sub" className="field-input" value={subdivision} onChange={(e) => setSubdivision(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-county">County</label>
                    <input id="edit-county" className="field-input" value={county} onChange={(e) => setCounty(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-apn">Parcel / APN ID</label>
                    <input id="edit-apn" className="field-input font-mono" value={parcelId} onChange={(e) => setParcelId(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-ptype">Property Type</label>
                    <input id="edit-ptype" className="field-input" value={propertyType} onChange={(e) => setPropertyType(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-const">Construction</label>
                    <input id="edit-const" className="field-input" value={constructionType} onChange={(e) => setConstructionType(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-flood">Flood Zone</label>
                    <input id="edit-flood" className="field-input" value={floodZone} onChange={(e) => setFloodZone(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-ins">Insurance Carrier</label>
                    <input id="edit-ins" className="field-input" value={insuranceCarrier} onChange={(e) => setInsuranceCarrier(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-insren">Policy Renewal Month</label>
                    <input id="edit-insren" className="field-input" value={insuranceRenewalMonth} onChange={(e) => setInsuranceRenewalMonth(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-hoa">HOA Name</label>
                    <input id="edit-hoa" className="field-input" value={hoaName} onChange={(e) => setHoaName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="field-label" htmlFor="edit-hoafee">HOA Monthly ($)</label>
                    <input id="edit-hoafee" className="field-input font-mono" value={hoaFeeMonthly} onChange={(e) => setHoaFeeMonthly(e.target.value)} />
                  </div>
                </div>
              </section>

              {/* Notes */}
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4 space-y-2">
                <label className="field-label" htmlFor="drawer-notes">
                  CRM Call & Field Notes
                </label>
                <textarea
                  id="drawer-notes"
                  rows={4}
                  className="field-input resize-y"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </section>
            </div>
          )}

          {activeTab === 'media' && (
            <div className="space-y-5">
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4">
                <MiniMap address={lead.address} height="h-64" />
              </section>
              <section className="rounded-xl bg-[#111827] border border-white/[0.08] p-4">
                <Attachments contactId={lead.contactId} />
              </section>
            </div>
          )}
        </div>

        {/* Sticky Footer Bar */}
        <div className="px-6 py-3.5 bg-[#111827] border-t border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="btn-danger text-xs"
          >
            {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            Delete lead
          </button>
          <div className="flex items-center gap-2">
            {activeTab !== 'edit' && (
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className="btn-secondary text-xs"
              >
                <Edit3 size={13} />
                Edit details
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="btn-primary text-xs"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
