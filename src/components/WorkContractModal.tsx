import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSignature,
  PenTool,
  Printer,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { fmtCurrency, fmtShortDate, type EstimateLineItem } from '../types';

export interface WorkContractData {
  contractNumber: string;
  companyName: string;
  contractorName: string;
  tradeLabel: string;
  licenseLabel: string;
  customerName: string;
  customerAddress: string;
  customerPhone?: string;
  customerEmail?: string;
  title: string;
  lineItems: EstimateLineItem[];
  subtotal: number;
  taxRate: number;
  total: number;
  depositAmount: number;
  depositPaid?: boolean;
  startDate?: string;
  estimatedTimeline: string;
  warrantyTerms: string;
  notes: string;
  createdAt?: string;
  signedBy?: string;
  signedAt?: string;
}

interface WorkContractModalProps {
  contract: WorkContractData;
  onClose: () => void;
  onRequestSign?: () => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPlainTextContract(c: WorkContractData, issueDate: string, taxAmount: number, balanceDue: number): string {
  const lines: string[] = [
    '====================================================================',
    `WORK CONTRACT & SERVICE AGREEMENT — ${c.contractNumber}`,
    '====================================================================',
    '',
    `DATE ISSUED:        ${issueDate}`,
    `TRADE CATEGORY:     ${c.tradeLabel} (${c.licenseLabel})`,
    `CONTRACTOR:         ${c.companyName}`,
    `REPRESENTATIVE:     ${c.contractorName}`,
    '',
    'CLIENT / PROPERTY INFORMATION',
    '--------------------------------------------------------------------',
    `Customer Name:      ${c.customerName || '____________________________'}`,
    `Property Address:   ${c.customerAddress || '____________________________'}`,
    `Phone:              ${c.customerPhone || '____________________________'}`,
    `Email:              ${c.customerEmail || '____________________________'}`,
    `Project Title:      ${c.title}`,
    `Target Start Date:  ${c.startDate ? fmtShortDate(c.startDate) : 'To be scheduled upon signing'}`,
    `Est. Timeline:      ${c.estimatedTimeline}`,
    '',
    'SCOPE OF WORK & ITEMIZED PRICING',
    '--------------------------------------------------------------------',
  ];

  c.lineItems.forEach((item, idx) => {
    const lineTotal = item.qty * item.unitPrice;
    lines.push(
      `${idx + 1}. ${item.description}  (${item.qty} ${item.unit || 'Unit'} @ ${fmtCurrency(item.unitPrice)})  =  ${fmtCurrency(lineTotal)}`
    );
  });

  lines.push(
    '--------------------------------------------------------------------',
    `Subtotal:                           ${fmtCurrency(c.subtotal)}`,
    `Sales Tax (${c.taxRate}%):                   ${fmtCurrency(taxAmount)}`,
    `TOTAL CONTRACT PRICE:               ${fmtCurrency(c.total)}`,
    '',
    'PAYMENT SCHEDULE',
    '--------------------------------------------------------------------',
    `Deposit Due Upon Signing:           ${fmtCurrency(c.depositAmount)}${c.depositPaid ? ' (PAID)' : ' (DUE AT SIGNING)'}`,
    `Balance Due Upon Completion:        ${fmtCurrency(balanceDue)}`,
    '',
    'PROJECT NOTES & SPECIAL CONDITIONS',
    '--------------------------------------------------------------------',
    c.notes || 'Standard professional trade execution, daily cleanup, and code-compliant installation.',
    '',
    'WARRANTY & STANDARD TERMS',
    '--------------------------------------------------------------------',
    `1. WARRANTY: ${c.warrantyTerms}`,
    '2. PERMITS & INSPECTIONS: Unless excluded above, Contractor will coordinate required municipal permits and inspections. Customer agrees to provide reasonable property access and utilities.',
    '3. CHANGE ORDERS: Any alteration or deviation from the scope above involving extra costs will be executed only upon written Change Order signed by both parties.',
    '4. INSURANCE & SAFETY: Contractor maintains active general liability and applicable workers compensation insurance and follows all OSHA safety guidelines.',
    '5. RIGHT TO CANCEL (3 BUSINESS DAYS): Customer may cancel this Home Improvement Agreement without penalty prior to midnight of the third business day after the date signed, by written notice to Contractor.',
    '6. ENTIRE AGREEMENT: This document constitutes the entire agreement between Contractor and Customer and supersedes all prior verbal discussions or preliminary estimates.',
    '',
    'SIGNATURES',
    '--------------------------------------------------------------------',
    `Contractor Signature: ${c.contractorName} (${c.companyName})   Date: ${issueDate}`,
    c.signedBy
      ? `Customer Signature:   /s/ ${c.signedBy} (E-SIGNED)   Date: ${fmtShortDate(c.signedAt)}`
      : 'Customer Signature:   _________________________________   Date: _____________',
    '===================================================================='
  );

  return lines.join('\n');
}

function buildPrintableHtml(c: WorkContractData, issueDate: string, taxAmount: number, balanceDue: number): string {
  const rowsHtml = c.lineItems
    .map((item, idx) => {
      const lineTotal = item.qty * item.unitPrice;
      return `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:12px;">${idx + 1}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;font-size:12px;">${escapeHtml(item.description)}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;color:#334155;font-size:12px;">${item.qty} ${escapeHtml(item.unit || '')}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;color:#334155;font-size:12px;">${escapeHtml(fmtCurrency(item.unitPrice))}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:#0f172a;font-size:12px;">${escapeHtml(fmtCurrency(lineTotal))}</td>
        </tr>
      `;
    })
    .join('');

  const sigCustomerHtml = c.signedBy
    ? `<div style="font-family:Georgia,serif;font-style:italic;font-size:20px;color:#0f172a;padding-bottom:6px;border-bottom:1.5px solid #0f172a;">/s/ ${escapeHtml(c.signedBy)}</div>
       <div style="font-size:11px;color:#15803d;font-weight:600;margin-top:4px;">Electronically Signed · ${escapeHtml(fmtShortDate(c.signedAt))}</div>`
    : `<div style="height:34px;border-bottom:1.5px solid #0f172a;"></div>
       <div style="font-size:11px;color:#64748b;margin-top:4px;">Customer Legal Signature &amp; Date</div>`;

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(c.contractNumber)} — ${escapeHtml(c.title)}</title>
  <style>
    @page { margin: 0.6in; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; line-height: 1.45; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
    .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 14px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 18px; }
    .lbl { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; padding: 8px; border-bottom: 2px solid #0f172a; background: #f1f5f9; }
    .terms li { font-size: 11px; color: #334155; margin-bottom: 6px; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#475569;">${escapeHtml(c.tradeLabel)} Work Contract</div>
      <h1 style="margin:4px 0 2px;font-size:22px;">${escapeHtml(c.companyName)}</h1>
      <div style="font-size:12px;color:#475569;">${escapeHtml(c.licenseLabel)}</div>
    </div>
    <div style="text-align:right;font-size:12px;">
      <div><strong>Contract #:</strong> ${escapeHtml(c.contractNumber)}</div>
      <div><strong>Date Issued:</strong> ${escapeHtml(issueDate)}</div>
      <div><strong>Representative:</strong> ${escapeHtml(c.contractorName)}</div>
    </div>
  </div>

  <div class="grid2">
    <div class="box">
      <div class="lbl">Customer &amp; Property</div>
      <div style="font-weight:700;font-size:14px;">${escapeHtml(c.customerName || 'Client Name')}</div>
      <div style="font-size:12px;color:#334155;margin-top:2px;">${escapeHtml(c.customerAddress || 'Property Address on File')}</div>
      ${c.customerPhone ? `<div style="font-size:12px;color:#334155;">Phone: ${escapeHtml(c.customerPhone)}</div>` : ''}
      ${c.customerEmail ? `<div style="font-size:12px;color:#334155;">Email: ${escapeHtml(c.customerEmail)}</div>` : ''}
    </div>
    <div class="box">
      <div class="lbl">Project Schedule</div>
      <div style="font-weight:700;font-size:14px;">${escapeHtml(c.title)}</div>
      <div style="font-size:12px;color:#334155;margin-top:2px;">Target Start: ${escapeHtml(c.startDate ? fmtShortDate(c.startDate) : 'To be scheduled upon signing')}</div>
      <div style="font-size:12px;color:#334155;">Est. Duration: ${escapeHtml(c.estimatedTimeline)}</div>
    </div>
  </div>

  <div class="lbl">Scope of Work &amp; Itemized Contract Pricing</div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;">#</th>
        <th>Description</th>
        <th style="text-align:right;width:85px;">Qty / Unit</th>
        <th style="text-align:right;width:95px;">Unit Price</th>
        <th style="text-align:right;width:105px;">Line Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div style="display:flex;justify-content:flex-end;margin-top:14px;margin-bottom:18px;">
    <div style="width:290px;font-size:12px;">
      <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Subtotal</span><span>${escapeHtml(fmtCurrency(c.subtotal))}</span></div>
      <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Tax (${c.taxRate}%)</span><span>${escapeHtml(fmtCurrency(taxAmount))}</span></div>
      <div style="display:flex;justify-content:space-between;padding:8px 0;margin-top:4px;border-top:2px solid #0f172a;font-size:15px;font-weight:800;"><span>Total Contract Price</span><span>${escapeHtml(fmtCurrency(c.total))}</span></div>
      <div style="display:flex;justify-content:space-between;padding:4px 0;color:#334155;"><span>Deposit Due at Signing${c.depositPaid ? ' (Paid)' : ''}</span><span><strong>${escapeHtml(fmtCurrency(c.depositAmount))}</strong></span></div>
      <div style="display:flex;justify-content:space-between;padding:4px 0;color:#334155;"><span>Balance Upon Completion</span><span><strong>${escapeHtml(fmtCurrency(balanceDue))}</strong></span></div>
    </div>
  </div>

  <div class="box" style="margin-bottom:14px;">
    <div class="lbl">Project Notes &amp; Warranty</div>
    <div style="font-size:12px;color:#1e293b;margin-bottom:6px;">${escapeHtml(c.notes || 'Standard professional trade execution, daily cleanup, and code-compliant installation.')}</div>
    <div style="font-size:12px;color:#0f172a;"><strong>Warranty Coverage:</strong> ${escapeHtml(c.warrantyTerms)}</div>
  </div>

  <div class="lbl">Terms &amp; Conditions</div>
  <ol class="terms" style="padding-left:18px;margin-top:4px;margin-bottom:26px;">
    <li><strong>Permits &amp; Access:</strong> Contractor handles required permits and inspections unless explicitly excluded. Customer agrees to provide reasonable property access and utilities during work hours.</li>
    <li><strong>Change Orders:</strong> Any modification adding or removing labor or materials requires a written Change Order signed by both parties prior to execution.</li>
    <li><strong>Insurance &amp; Compliance:</strong> Contractor maintains general liability and applicable workers&apos; compensation insurance and adheres to state and local building codes.</li>
    <li><strong>Notice of Right to Cancel:</strong> Customer may cancel this agreement without penalty before midnight of the third business day following execution by delivering written notice to Contractor.</li>
    <li><strong>Entire Agreement:</strong> This agreement supersedes all prior oral estimates or representations and binds both parties upon signature below.</li>
  </ol>

  <div class="grid2" style="margin-top:26px;">
    <div>
      <div style="font-family:Georgia,serif;font-style:italic;font-size:20px;color:#0f172a;padding-bottom:6px;border-bottom:1.5px solid #0f172a;">${escapeHtml(c.contractorName)}</div>
      <div style="font-size:11px;color:#64748b;margin-top:4px;">Authorized Representative · ${escapeHtml(c.companyName)} · ${escapeHtml(issueDate)}</div>
    </div>
    <div>
      ${sigCustomerHtml}
    </div>
  </div>
</body>
</html>`;
}

export function WorkContractModal({ contract, onClose, onRequestSign }: WorkContractModalProps) {
  const [copied, setCopied] = useState(false);

  const issueDate = fmtShortDate(contract.createdAt || new Date().toISOString());
  const taxAmount = Math.round(((contract.subtotal * contract.taxRate) / 100) * 100) / 100;
  const balanceDue = Math.max(0, Math.round((contract.total - contract.depositAmount) * 100) / 100);

  const plainText = useMemo(
    () => buildPlainTextContract(contract, issueDate, taxAmount, balanceDue),
    [balanceDue, contract, issueDate, taxAmount]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      toast.success('Work contract copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy contract text in this browser.');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([plainText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = contract.customerName.trim().replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'client';
    a.download = `${contract.contractNumber.toLowerCase()}-${safeName}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('Downloaded work contract file.');
  };

  const handlePrint = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      toast.error('Unable to open print preview.');
      return;
    }

    doc.open();
    doc.write(buildPrintableHtml(contract, issueDate, taxAmount, balanceDue));
    doc.close();

    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => iframe.remove(), 1200);
    }, 250);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="surface-panel w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-[var(--border-strong)]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#8BF000]/15 text-[#8BF000] flex items-center justify-center shrink-0">
              <FileSignature size={18} />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-base text-[var(--text-primary)] truncate">
                Generated Work Contract · {contract.contractNumber}
              </div>
              <div className="text-xs text-[var(--text-secondary)] truncate">
                {contract.tradeLabel} Agreement for {contract.customerName || 'New Customer'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void handleCopy()} className="btn-secondary text-xs !py-1.5">
              {copied ? <Check size={13} className="text-[#8BF000]" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={handleDownload} className="btn-secondary text-xs !py-1.5">
              <Download size={13} />
              Download
            </button>
            <button type="button" onClick={handlePrint} className="btn-primary text-xs !py-1.5">
              <Printer size={13} />
              Print / PDF
            </button>
            {onRequestSign && !contract.signedBy && (
              <button type="button" onClick={onRequestSign} className="btn-secondary text-xs !py-1.5 border-[#8BF000]/45 text-[#8BF000]">
                <PenTool size={13} />
                E-Sign
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Close contract preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Printable Document Preview */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-[#0B0F14]/40 flex-1">
          <div className="mx-auto max-w-3xl rounded-xl bg-white text-slate-900 shadow-2xl p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  {contract.tradeLabel} Work Contract &amp; Service Agreement
                </div>
                <h2 className="font-display text-2xl font-extrabold text-slate-950 mt-0.5">
                  {contract.companyName}
                </h2>
                <div className="text-xs text-slate-600">{contract.licenseLabel}</div>
              </div>
              <div className="text-left sm:text-right text-xs text-slate-700 space-y-0.5">
                <div>
                  <span className="font-bold text-slate-900">Contract #:</span>{' '}
                  <span className="font-mono">{contract.contractNumber}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-900">Issued:</span> {issueDate}
                </div>
                <div>
                  <span className="font-bold text-slate-900">Rep:</span> {contract.contractorName}
                </div>
              </div>
            </div>

            {/* Client & Schedule Cards */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Client &amp; Property Details
                </div>
                <div className="text-sm font-bold text-slate-950">
                  {contract.customerName || 'Client Name Pending'}
                </div>
                <div className="text-xs text-slate-700">
                  {contract.customerAddress || 'Property address pending entry'}
                </div>
                {contract.customerPhone && (
                  <div className="text-xs text-slate-600">Phone: {contract.customerPhone}</div>
                )}
                {contract.customerEmail && (
                  <div className="text-xs text-slate-600">Email: {contract.customerEmail}</div>
                )}
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Project Schedule &amp; Scope
                </div>
                <div className="text-sm font-bold text-slate-950">{contract.title}</div>
                <div className="text-xs text-slate-700">
                  Target Start:{' '}
                  {contract.startDate ? fmtShortDate(contract.startDate) : 'Scheduled upon signing'}
                </div>
                <div className="text-xs text-slate-700">
                  Est. Completion: {contract.estimatedTimeline}
                </div>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Itemized Scope of Work &amp; Contract Pricing
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="text-left py-2.5 px-3 w-8">#</th>
                      <th className="text-left py-2.5 px-3">Description</th>
                      <th className="text-right py-2.5 px-3 whitespace-nowrap">Qty</th>
                      <th className="text-right py-2.5 px-3 whitespace-nowrap">Unit Price</th>
                      <th className="text-right py-2.5 px-3 whitespace-nowrap">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contract.lineItems.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3 text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{item.description}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap font-mono">
                          {item.qty} {item.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap font-mono">
                          {fmtCurrency(item.unitPrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-950 whitespace-nowrap font-mono">
                          {fmtCurrency(item.qty * item.unitPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Totals & Payment Schedule */}
            <div className="grid sm:grid-cols-2 gap-4 items-start">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Payment Schedule
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700">
                    Deposit Due on Signing {contract.depositPaid ? '(Paid)' : ''}
                  </span>
                  <span className="font-mono font-bold text-slate-950">
                    {fmtCurrency(contract.depositAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700">Balance Due Upon Completion</span>
                  <span className="font-mono font-bold text-slate-950">
                    {fmtCurrency(balanceDue)}
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-slate-950 text-white p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>Subtotal</span>
                  <span className="font-mono">{fmtCurrency(contract.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Tax ({contract.taxRate}%)</span>
                  <span className="font-mono">{fmtCurrency(taxAmount)}</span>
                </div>
                <div className="flex justify-between pt-2 mt-1 border-t border-slate-700 text-base font-extrabold">
                  <span>Total Price</span>
                  <span className="font-mono text-[#8BF000]">{fmtCurrency(contract.total)}</span>
                </div>
              </div>
            </div>

            {/* Notes & Warranty */}
            <div className="rounded-lg border border-slate-200 p-4 space-y-2 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Special Conditions &amp; Warranty Coverage
              </div>
              <p className="text-slate-700 leading-relaxed">
                {contract.notes ||
                  'Includes materials, certified trade labor, job-site protection, debris cleanup, and standard code-compliant installation.'}
              </p>
              <p className="text-slate-900 font-semibold">
                Warranty: {contract.warrantyTerms}
              </p>
            </div>

            {/* Legal Clauses */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Standard Terms &amp; Conditions
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-[11px] text-slate-600 leading-relaxed">
                <li>
                  <strong className="text-slate-800">Permits &amp; Access:</strong> Contractor files
                  required permits and coordinates inspections unless noted otherwise. Client
                  provides reasonable property access and utilities.
                </li>
                <li>
                  <strong className="text-slate-800">Change Orders:</strong> Scope changes adding or
                  removing labor or materials require a written Change Order signed by both parties.
                </li>
                <li>
                  <strong className="text-slate-800">Insurance &amp; Safety:</strong> Contractor
                  maintains active general liability and applicable workers&apos; compensation
                  insurance and complies with OSHA and local building codes.
                </li>
                <li>
                  <strong className="text-slate-800">3-Day Right to Cancel:</strong> Customer may
                  cancel this agreement without penalty before midnight of the third business day
                  after signing by submitting written notice to Contractor.
                </li>
                <li>
                  <strong className="text-slate-800">Entire Agreement:</strong> This document
                  supersedes prior verbal discussions and preliminary quotes upon signature below.
                </li>
              </ol>
            </div>

            {/* Signatures */}
            <div className="grid sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
              <div>
                <div className="font-serif italic text-xl text-slate-900 border-b border-slate-900 pb-1">
                  {contract.contractorName}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Authorized Rep · {contract.companyName} · {issueDate}
                </div>
              </div>
              <div>
                {contract.signedBy ? (
                  <>
                    <div className="font-serif italic text-xl text-slate-900 border-b border-slate-900 pb-1 flex items-center justify-between gap-2">
                      <span>/s/ {contract.signedBy}</span>
                      <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-1">
                      Electronically Signed on {fmtShortDate(contract.signedAt)}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="h-[33px] border-b border-slate-900" />
                    <div className="text-[11px] text-slate-500 mt-1">
                      Customer Signature &amp; Date (pending approval)
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
