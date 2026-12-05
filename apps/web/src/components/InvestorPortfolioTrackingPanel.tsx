'use client';

import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  TrendingUp,
  FileText,
  Download,
  Printer,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../lib/api';

function fmtUsd(val: number | string | null | undefined): string {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return '$0.00';
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(raw: any): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function InvestorPortfolioTrackingPanel() {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [downloadingCsv, setDownloadingCsv] = useState(false);

  const loadTracking = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/investments/investor-tracking');
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setData(d);
        if (Array.isArray(d.startups) && d.startups.length > 0) {
          const initOpen: Record<string, boolean> = {};
          d.startups.forEach((s: any, idx: number) => {
            if (idx < 2) initOpen[s.listing.id] = true;
          });
          setExpandedIds((prev) => (Object.keys(prev).length > 0 ? prev : initOpen));
        }
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load investor performance & reports right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTracking();
  }, []);

  const handleDownloadCsv = async () => {
    setDownloadingCsv(true);
    try {
      const res = await api.get('/investments/investor-tracking/statement.csv', {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `avora-investor-statement-${data?.investor?.accountNumber || 'portfolio'}-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      // ignore download errors
    } finally {
      setDownloadingCsv(false);
    }
  };

  const handlePrintPdfStatement = () => {
    if (!data) return;
    const summary = data.summary || {};
    const inv = data.investor || {};
    const startupsList: any[] = data.startups || [];

    const startupSectionsHtml = startupsList
      .map((s) => {
        const investmentsRows = (s.investments || [])
          .map(
            (item: any) => `
              <tr>
                <td><code>${escapeHtml(item.investmentCode)}</code></td>
                <td>${escapeHtml(item.investmentDate ? item.investmentDate.slice(0, 10) : '')}</td>
                <td>${escapeHtml(item.investmentStructure || item.instrument)}</td>
                <td>${item.ownershipPct !== null ? `${escapeHtml(item.ownershipPct)}%` : 'Per Terms'}</td>
                <td>${fmtUsd(item.netInvestedAmount)}</td>
                <td>${fmtUsd(item.agreedValuation)}</td>
                <td>${fmtUsd(item.currentValuation)}</td>
                <td>${item.unrealizedValuationChangeUsd >= 0 ? '+' : ''}${fmtUsd(item.unrealizedValuationChangeUsd)}</td>
                <td>${item.realizedProfitLossUsd >= 0 ? '+' : ''}${fmtUsd(item.realizedProfitLossUsd)}</td>
                <td>${escapeHtml(item.status)}</td>
              </tr>
            `
          )
          .join('');

        const latestFin = (s.financialReports || [])[0];
        const latestProg = (s.progressUpdates || [])[0];

        return `
          <div class="card">
            <h3>${escapeHtml(s.listing.companyName)} (${escapeHtml(s.listing.stage)} · ${escapeHtml(s.listing.industry)})</h3>
            <p class="meta">Invested: <strong>${fmtUsd(s.investorTotals.totalInvestedUsd)}</strong> | Current Est. Value: <strong>${fmtUsd(s.investorTotals.currentEstimatedValueUsd)}</strong> | Unrealized Change: <strong>${s.investorTotals.unrealizedChangeUsd >= 0 ? '+' : ''}${fmtUsd(s.investorTotals.unrealizedChangeUsd)}</strong> | Realized P/L: <strong>${s.investorTotals.realizedProfitLossUsd >= 0 ? '+' : ''}${fmtUsd(s.investorTotals.realizedProfitLossUsd)}</strong></p>
            <table>
              <thead>
                <tr>
                  <th>Code</th><th>Date</th><th>Structure</th><th>Ownership</th><th>Invested</th><th>Agreed Val</th><th>Current Est.</th><th>Unrealized Δ</th><th>Realized P/L</th><th>Status</th>
                </tr>
              </thead>
              <tbody>${investmentsRows}</tbody>
            </table>
            ${
              latestFin
                ? `<p class="notice"><strong>Latest Financial Report (${escapeHtml(latestFin.periodLabel)}):</strong> Business Valuation ${fmtUsd(latestFin.currentBusinessValuation)} | Revenue ${fmtUsd(latestFin.revenueGenerated)} | Expenses ${fmtUsd(latestFin.operatingExpenses)} | Startup Operating P/L ${latestFin.netOperatingProfitLoss >= 0 ? '+' : ''}${fmtUsd(latestFin.netOperatingProfitLoss)} <em>(Note: startup operating loss is separate from realized investor P/L)</em>.</p>`
                : ''
            }
            ${
              latestProg
                ? `<p class="notice"><strong>Latest Progress Update (${escapeHtml(latestProg.category)}):</strong> ${escapeHtml(latestProg.title)} — ${escapeHtml(latestProg.summary)}</p>`
                : ''
            }
          </div>
        `;
      })
      .join('');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Avora Bank Investor Statement — ${escapeHtml(inv.name || inv.email)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 28px; line-height: 1.5; }
    h1 { margin: 0; font-size: 22px; }
    .sub { color: #475569; font-size: 12px; margin-bottom: 18px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 22px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; }
    .kpi span { display: block; font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi strong { font-size: 16px; }
    .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin-bottom: 16px; page-break-inside: avoid; }
    .card h3 { margin: 0 0 6px; font-size: 15px; }
    .meta { font-size: 12px; color: #334155; margin: 0 0 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 10px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .notice { font-size: 11px; background: #f8fafc; border-left: 3px solid #0284c7; padding: 8px 10px; margin: 6px 0; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <h1>Avora Bank • Official Investor Portfolio &amp; Performance Statement</h1>
  <div class="sub">
    Investor: <strong>${escapeHtml(inv.name)}</strong> (${escapeHtml(inv.email)} · ${escapeHtml(inv.accountNumber)}) • Generated ${escapeHtml(new Date().toLocaleString())}
  </div>
  <div class="kpis">
    <div class="kpi"><span>Total Invested</span><strong>${fmtUsd(summary.totalInvestedUsd)}</strong></div>
    <div class="kpi"><span>Current Est. Valuation</span><strong>${fmtUsd(summary.currentEstimatedValuationUsd)}</strong></div>
    <div class="kpi"><span>Unrealized Valuation Change</span><strong>${Number(summary.totalUnrealizedChangeUsd || 0) >= 0 ? '+' : ''}${fmtUsd(summary.totalUnrealizedChangeUsd)}</strong></div>
    <div class="kpi"><span>Realized Investor Profit / Loss</span><strong>${Number(summary.totalRealizedProfitLossUsd || 0) >= 0 ? '+' : ''}${fmtUsd(summary.totalRealizedProfitLossUsd)}</strong></div>
  </div>
  ${startupSectionsHtml}
  <p class="notice"><strong>Accounting Disclosure:</strong> This statement covers strictly the authenticated investor&apos;s own startup holdings. Startup operating profit or loss reflects company operations and is never automatically treated as realized investment loss.</p>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=1024,height=780');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
    }
  };

  if (loading) {
    return (
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
        <span>Loading Investor Relations reports, milestones &amp; startup P/L statements...</span>
      </div>
    );
  }

  if (error || !data) {
    return null;
  }

  const startups: any[] = data.startups || [];
  if (startups.length === 0) {
    return null;
  }

  const summary = data.summary || {};

  return (
    <div className="space-y-5 p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-50 via-white to-amber-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/20 border border-slate-200 dark:border-slate-800 shadow-sm">
      {/* Header & Statement Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Investor Relations Portal — Startup Progress, P/L &amp; Statements
            </h4>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Dedicated investor-scoped view showing your startup-wise breakdown, milestone progress, company financial performance, and downloadable statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingCsv}
            onClick={handleDownloadCsv}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloadingCsv ? 'Exporting...' : 'Download CSV Statement'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdfStatement}
            className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF Statement</span>
          </button>
          <button
            type="button"
            onClick={loadTracking}
            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Refresh investor reports"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Strict Separation KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Invested Capital</span>
          <span className="text-base font-black font-mono text-slate-900 dark:text-white">
            {fmtUsd(summary.totalInvestedUsd)}
          </span>
          <span className="text-[10px] text-slate-500 block">{summary.startupsCount} startup(s)</span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Current Est. Valuation</span>
          <span className="text-base font-black font-mono text-indigo-600 dark:text-indigo-400">
            {fmtUsd(summary.currentEstimatedValuationUsd)}
          </span>
          <span className="text-[10px] text-slate-500 block">Mark-to-market estimate</span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950 border border-indigo-500/30">
          <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block">
            Unrealized Valuation Δ
          </span>
          <span className="text-base font-black font-mono text-indigo-600 dark:text-indigo-300">
            {Number(summary.totalUnrealizedChangeUsd || 0) >= 0 ? '+' : ''}
            {fmtUsd(summary.totalUnrealizedChangeUsd)}
          </span>
          <span className="text-[10px] text-slate-500 block">
            {Number(summary.totalUnrealizedChangePct || 0).toFixed(2)}% paper change
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950 border border-emerald-500/30">
          <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block">
            Realized Profit / Loss
          </span>
          <span className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
            {Number(summary.totalRealizedProfitLossUsd || 0) >= 0 ? '+' : ''}
            {fmtUsd(summary.totalRealizedProfitLossUsd)}
          </span>
          <span className="text-[10px] text-slate-500 block">Settled payouts only</span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 col-span-2 lg:col-span-1">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Milestones &amp; Reports</span>
          <span className="text-base font-black font-mono text-slate-900 dark:text-white">
            {summary.publishedReportsCount ?? 0} Reports
          </span>
          <span className="text-[10px] text-slate-500 block">
            {summary.achievedMilestonesCount ?? 0} achieved · {summary.upcomingMilestonesCount ?? 0} upcoming
          </span>
        </div>
      </div>

      {/* Startup-Wise Expandable Breakdown */}
      <div className="space-y-4">
        {startups.map((s) => {
          const isOpen = Boolean(expandedIds[s.listing.id]);
          const latestFin = (s.financialReports || [])[0] || null;
          return (
            <div
              key={s.listing.id}
              className="rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setExpandedIds((prev) => ({ ...prev, [s.listing.id]: !isOpen }))
                }
                className="w-full p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-500" />
                    <span className="font-black text-sm text-slate-900 dark:text-white">
                      {s.listing.companyName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {s.listing.stage} · {s.listing.industry}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-3 font-mono">
                    <span>Invested: <strong className="text-slate-800 dark:text-slate-200">{fmtUsd(s.investorTotals.totalInvestedUsd)}</strong></span>
                    <span>Current Value: <strong className="text-indigo-600 dark:text-indigo-400">{fmtUsd(s.investorTotals.currentEstimatedValueUsd)}</strong></span>
                    <span>
                      Realized P/L:{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {s.investorTotals.realizedProfitLossUsd >= 0 ? '+' : ''}
                        {fmtUsd(s.investorTotals.realizedProfitLossUsd)}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-bold text-slate-500 shrink-0">
                  <span>
                    {(s.progressUpdates || []).length} Progress · {(s.financialReports || []).length} Financial
                  </span>
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </button>

              {isOpen && (
                <div className="p-4 pt-0 space-y-4 border-t border-slate-100 dark:border-slate-800">
                  {/* Individual Investment Terms */}
                  <div className="pt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 pr-3">Reference</th>
                          <th className="py-2 pr-3">Date &amp; Structure</th>
                          <th className="py-2 pr-3">Equity / Agreed Val</th>
                          <th className="py-2 pr-3">Invested → Current Est.</th>
                          <th className="py-2 pr-3">Unrealized vs Realized P/L</th>
                          <th className="py-2 text-right">Status &amp; Docs</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {(s.investments || []).map((inv: any) => (
                          <tr key={inv.id}>
                            <td className="py-2.5 pr-3 font-mono font-bold text-amber-600 dark:text-amber-400">
                              {inv.investmentCode}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-semibold text-slate-800 dark:text-slate-200">
                                {inv.investmentStructure || inv.instrument}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {new Date(inv.investmentDate).toLocaleDateString()}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono">
                              <div>{inv.ownershipPct !== null ? `${inv.ownershipPct}% Equity` : 'SAFE / Per Cap'}</div>
                              <div className="text-[10px] text-slate-400">
                                Agreed: {inv.agreedValuation ? fmtUsd(inv.agreedValuation) : '—'}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono">
                              <div>{fmtUsd(inv.netInvestedAmount)} &rarr; <strong className="text-indigo-600 dark:text-indigo-400">{fmtUsd(inv.currentValuation)}</strong></div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11px]">
                              <div className="text-indigo-600 dark:text-indigo-300">
                                Unrealized: {inv.unrealizedValuationChangeUsd >= 0 ? '+' : ''}
                                {fmtUsd(inv.unrealizedValuationChangeUsd)}
                              </div>
                              <div className="text-emerald-600 dark:text-emerald-400 font-bold">
                                Realized P/L: {inv.realizedProfitLossUsd >= 0 ? '+' : ''}
                                {fmtUsd(inv.realizedProfitLossUsd)}
                              </div>
                            </td>
                            <td className="py-2.5 text-right space-y-1">
                              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                {inv.status}
                              </span>
                              {inv.agreementUrl && (
                                <div>
                                  <a
                                    href={resolveMediaUrl(inv.agreementUrl)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                                  >
                                    <FileText className="w-3 h-3" /> {inv.agreementTitle || 'Agreement'}
                                  </a>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Startup Financial Performance Report */}
                  {latestFin && (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white">
                          <BarChart3 className="w-4 h-4 text-amber-500" />
                          <span>Financial Performance Report — {latestFin.periodLabel} ({latestFin.periodType})</span>
                        </div>
                        {latestFin.reportDocumentUrl && (
                          <a
                            href={resolveMediaUrl(latestFin.reportDocumentUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 hover:underline"
                          >
                            <Download className="w-3 h-3" /> {latestFin.reportDocumentTitle || 'Download Report'}
                          </a>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="text-[10px] font-sans text-slate-400 block">Business Valuation</span>
                          <strong>{fmtUsd(latestFin.currentBusinessValuation)}</strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="text-[10px] font-sans text-slate-400 block">Revenue Generated</span>
                          <strong className="text-emerald-600 dark:text-emerald-400">{fmtUsd(latestFin.revenueGenerated)}</strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="text-[10px] font-sans text-slate-400 block">Operating Expenses</span>
                          <strong>{fmtUsd(latestFin.operatingExpenses)}</strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="text-[10px] font-sans text-slate-400 block">Startup Operating P/L</span>
                          <strong className={latestFin.netOperatingProfitLoss >= 0 ? 'text-emerald-600' : 'text-amber-600'}>
                            {latestFin.netOperatingProfitLoss >= 0 ? '+' : ''}
                            {fmtUsd(latestFin.netOperatingProfitLoss)}
                          </strong>
                        </div>
                        <div className="p-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="text-[10px] font-sans text-slate-400 block">Capital Utilized</span>
                          <strong>{latestFin.capitalUtilizationPct}%</strong>
                        </div>
                      </div>

                      {latestFin.performanceSummary && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{latestFin.performanceSummary}</p>
                      )}
                      <div className="flex items-start gap-1.5 text-[10px] text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 rounded-xl p-2">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{latestFin.accountingNotice}</span>
                      </div>
                    </div>
                  )}

                  {/* Progress Updates & Milestones */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h5 className="text-xs font-black uppercase text-slate-500 flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-sky-500" /> Latest Progress Reports &amp; Announcements
                      </h5>
                      {(s.progressUpdates || []).length === 0 ? (
                        <p className="text-[11px] text-slate-400">No published progress updates yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {(s.progressUpdates || []).slice(0, 4).map((pu: any) => (
                            <div
                              key={pu.id}
                              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300 text-[10px] font-bold">
                                  {pu.category.replace(/_/g, ' ')} {pu.reportPeriod ? `· ${pu.reportPeriod}` : ''}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {new Date(pu.publishedAt || pu.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                              <div className="font-bold text-slate-900 dark:text-white">{pu.title}</div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-400">{pu.summary}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h5 className="text-xs font-black uppercase text-slate-500 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Milestones &amp; Supporting Documents
                      </h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-1">
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase block">
                            Achieved ({(s.milestonesAchieved || []).length})
                          </span>
                          {(s.milestonesAchieved || []).length === 0 ? (
                            <span className="text-[11px] text-slate-400">Pending initial update</span>
                          ) : (
                            <ul className="space-y-1 text-[11px]">
                              {(s.milestonesAchieved || []).map((m: any, idx: number) => (
                                <li key={idx} className="flex items-start gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                                  <span>{m.title}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 space-y-1">
                          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase block">
                            Upcoming ({(s.milestonesPending || []).length})
                          </span>
                          {(s.milestonesPending || []).length === 0 ? (
                            <span className="text-[11px] text-slate-400">No pending milestones listed</span>
                          ) : (
                            <ul className="space-y-1 text-[11px]">
                              {(s.milestonesPending || []).map((m: any, idx: number) => (
                                <li key={idx} className="flex items-start gap-1">
                                  <Clock className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
                                  <span>{m.title}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>

                      {Array.isArray(s.documents) && s.documents.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.documents.map((doc: any, idx: number) => (
                            <a
                              key={idx}
                              href={resolveMediaUrl(doc.url)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" /> {doc.title}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
