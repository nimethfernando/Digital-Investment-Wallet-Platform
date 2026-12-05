'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  TrendingUp,
  FileText,
  DollarSign,
  Plus,
  Edit,
  Trash2,
  Download,
  RefreshCw,
  Search,
  Send,
  History,
  CheckCircle2,
  Clock,
  AlertCircle,
  Upload,
  Loader2,
  X,
  ExternalLink,
  ShieldCheck,
  Users,
  BarChart3,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../../../lib/api';

interface AdminInvestorManagementTabProps {
  users?: any[];
  onRefresh?: () => void;
  onFeedback: (feedback: { text: string; type: 'success' | 'error' } | null) => void;
}

const CATEGORY_OPTIONS = [
  { value: 'BUSINESS_DEV', label: 'Business Development' },
  { value: 'PRODUCT', label: 'Product & Engineering' },
  { value: 'REVENUE', label: 'Revenue & Traction' },
  { value: 'PARTNERSHIP', label: 'Partnerships & Expansion' },
  { value: 'OPERATIONS', label: 'Operational Update' },
  { value: 'MILESTONE', label: 'Milestone Achievement' },
  { value: 'ANNOUNCEMENT', label: 'Important Announcement' },
];

const STRUCTURE_OPTIONS = [
  'SAFE (Post-Money Valuation Cap)',
  'SAFE (Pre-Money)',
  'Direct Preferred Equity',
  'Common Equity',
  'Convertible Note',
  'Revenue Share Agreement',
  'Venture Debt / Mezzanine',
  'Special Purpose Vehicle (SPV)',
];

const STATUS_OPTIONS = [
  'CLEARED_FUNDS',
  'ACTIVE',
  'DOCUMENT_SIGNED',
  'EXITED',
  'CANCELLED',
];

function fmtUsd(val: number | string | null | undefined): string {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return '$0.00';
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function parseMilestonesText(raw: string): Array<{ title: string; date?: string }> {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((s) => s.trim());
      return parts.length >= 2 && parts[1]
        ? { title: parts[0], date: parts[1] }
        : { title: parts[0] };
    });
}

function formatMilestonesText(arr: any[] | undefined | null): string {
  if (!Array.isArray(arr) || arr.length === 0) return '';
  return arr
    .map((m) => (m?.date || m?.targetDate ? `${m.title} | ${m.date || m.targetDate}` : m?.title || ''))
    .filter(Boolean)
    .join('\n');
}

export default function AdminInvestorManagementTab({
  users = [],
  onRefresh,
  onFeedback,
}: AdminInvestorManagementTabProps) {
  const [subTab, setSubTab] = useState<'RECORDS' | 'PROGRESS' | 'FINANCIALS' | 'STARTUPS' | 'HISTORY'>('RECORDS');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  const [startupFilter, setStartupFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Upload helper state
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Record Create / Edit Modal
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<any | null>(null);
  const [savingRecord, setSavingRecord] = useState(false);
  const [recordForm, setRecordForm] = useState({
    listingId: '',
    investorUserId: '',
    investorEmail: '',
    totalInvestmentAmount: '5000',
    allocationFeePct: '0',
    investmentDate: new Date().toISOString().slice(0, 10),
    instrument: 'SAFE',
    investmentStructure: 'SAFE (Post-Money Valuation Cap)',
    ownershipPct: '',
    ownershipDetails: '',
    agreedValuation: '',
    currentValuation: '',
    realizedProfitLoss: '0',
    realizedProceeds: '0',
    status: 'ACTIVE',
    agreementUrl: '',
    agreementTitle: 'Subscription & Investment Agreement',
    supportingDocsJson: '[]' as string,
    notes: '',
    notifyInvestor: true,
  });

  // Progress Modal
  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [editingProgress, setEditingProgress] = useState<any | null>(null);
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressForm, setProgressForm] = useState({
    listingId: '',
    category: 'BUSINESS_DEV',
    title: '',
    summary: '',
    details: '',
    reportPeriod: `Q${Math.ceil((new Date().getMonth() + 1) / 3)} ${new Date().getFullYear()}`,
    achievedText: '',
    pendingText: '',
    attachmentTitle: '',
    attachmentUrl: '',
    publish: true,
  });

  // Financial Report Modal
  const [financialModalOpen, setFinancialModalOpen] = useState(false);
  const [editingFinancial, setEditingFinancial] = useState<any | null>(null);
  const [savingFinancial, setSavingFinancial] = useState(false);
  const [financialForm, setFinancialForm] = useState({
    listingId: '',
    periodLabel: `Q${Math.ceil((new Date().getMonth() + 1) / 3)} ${new Date().getFullYear()}`,
    periodType: 'QUARTERLY',
    totalCapitalInvested: '0',
    currentBusinessValuation: '0',
    revenueGenerated: '0',
    operatingExpenses: '0',
    additionalFundingReceived: '0',
    capitalUtilizationPct: '0',
    capitalUtilizationNotes: '',
    performanceSummary: '',
    reportDocumentTitle: '',
    reportDocumentUrl: '',
    syncUnrealizedValuation: true,
    publish: true,
  });

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/investor-management/overview');
      if (res.data?.success) {
        setOverview(res.data.data);
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to load Investor Management overview.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const startups: any[] = overview?.startups || [];
  const records: any[] = overview?.records || [];
  const progressUpdates: any[] = overview?.progressUpdates || [];
  const financialReports: any[] = overview?.financialReports || [];
  const changeHistory: any[] = overview?.changeHistory || [];
  const summary = overview?.summary || {};

  const uploadDocFile = async (
    file: File,
    fieldKey: string,
    onUrl: (url: string, fileName: string) => void
  ) => {
    setUploadingField(fieldKey);
    try {
      const fd = new FormData();
      fd.append('proof', file);
      const res = await api.post('/upload/document', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success && res.data?.url) {
        onUrl(res.data.url, file.name);
        onFeedback({ type: 'success', text: `Uploaded "${file.name}".` });
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to upload document.',
      });
    } finally {
      setUploadingField(null);
    }
  };

  const openCreateRecordModal = (preselectedListingId?: string) => {
    const defaultListing = startups.find((s) => s.id === preselectedListingId) || startups[0];
    setEditingRecord(null);
    setRecordForm({
      listingId: defaultListing?.id || '',
      investorUserId: '',
      investorEmail: '',
      totalInvestmentAmount: '5000',
      allocationFeePct: '0',
      investmentDate: new Date().toISOString().slice(0, 10),
      instrument: defaultListing?.instrument || 'SAFE',
      investmentStructure: 'SAFE (Post-Money Valuation Cap)',
      ownershipPct: '',
      ownershipDetails: '',
      agreedValuation: defaultListing?.valuation ? String(defaultListing.valuation) : '',
      currentValuation: '5000',
      realizedProfitLoss: '0',
      realizedProceeds: '0',
      status: 'ACTIVE',
      agreementUrl: '',
      agreementTitle: 'Subscription & Investment Agreement',
      supportingDocsJson: '[]',
      notes: '',
      notifyInvestor: true,
    });
    setRecordModalOpen(true);
  };

  const openEditRecordModal = (rec: any) => {
    setEditingRecord(rec);
    setRecordForm({
      listingId: rec.listingId || '',
      investorUserId: rec.investorUserId || '',
      investorEmail: rec.investor?.email || '',
      totalInvestmentAmount: String(rec.netInvestedAmount ?? 0),
      allocationFeePct: String(rec.allocationFeePct ?? 0),
      investmentDate: rec.investmentDate ? rec.investmentDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      instrument: rec.instrument || 'SAFE',
      investmentStructure: rec.investmentStructure || rec.instrument || 'SAFE',
      ownershipPct: rec.ownershipPct !== null && rec.ownershipPct !== undefined ? String(rec.ownershipPct) : '',
      ownershipDetails: rec.ownershipDetails || '',
      agreedValuation: rec.agreedValuation !== null && rec.agreedValuation !== undefined ? String(rec.agreedValuation) : '',
      currentValuation: String(rec.currentValuation ?? rec.netInvestedAmount ?? 0),
      realizedProfitLoss: String(rec.realizedProfitLossUsd ?? 0),
      realizedProceeds: String(rec.realizedProceedsUsd ?? 0),
      status: rec.status || 'ACTIVE',
      agreementUrl: rec.agreementUrl || '',
      agreementTitle: rec.agreementTitle || 'Subscription & Investment Agreement',
      supportingDocsJson: JSON.stringify(rec.supportingDocuments || []),
      notes: rec.notes || '',
      notifyInvestor: false,
    });
    setRecordModalOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRecord(true);
    try {
      let docs: any[] = [];
      try {
        docs = JSON.parse(recordForm.supportingDocsJson || '[]');
      } catch {
        docs = [];
      }

      const payload: any = {
        listingId: recordForm.listingId,
        totalInvestmentAmount: parseFloat(recordForm.totalInvestmentAmount) || 0,
        allocationFeePct: parseFloat(recordForm.allocationFeePct) || 0,
        investmentDate: recordForm.investmentDate,
        instrument: recordForm.instrument,
        investmentStructure: recordForm.investmentStructure,
        ownershipPct: recordForm.ownershipPct.trim() ? parseFloat(recordForm.ownershipPct) : null,
        ownershipDetails: recordForm.ownershipDetails.trim() || null,
        agreedValuation: recordForm.agreedValuation.trim() ? parseFloat(recordForm.agreedValuation) : null,
        currentValuation: recordForm.currentValuation.trim() ? parseFloat(recordForm.currentValuation) : null,
        realizedProfitLoss: recordForm.realizedProfitLoss.trim() ? parseFloat(recordForm.realizedProfitLoss) : 0,
        realizedProceeds: recordForm.realizedProceeds.trim() ? parseFloat(recordForm.realizedProceeds) : 0,
        status: recordForm.status,
        agreementUrl: recordForm.agreementUrl.trim() || null,
        agreementTitle: recordForm.agreementTitle.trim() || null,
        supportingDocuments: Array.isArray(docs) ? docs : [],
        notes: recordForm.notes.trim() || null,
        notifyInvestor: recordForm.notifyInvestor,
      };

      if (editingRecord) {
        const res = await api.put(`/admin/investor-management/records/${editingRecord.id}`, payload);
        if (res.data?.success) {
          onFeedback({ type: 'success', text: `Updated investment record ${editingRecord.investmentCode}.` });
          setRecordModalOpen(false);
          await loadOverview();
          onRefresh?.();
        }
      } else {
        if (recordForm.investorUserId) payload.investorUserId = recordForm.investorUserId;
        if (recordForm.investorEmail.trim()) payload.investorEmail = recordForm.investorEmail.trim();
        const res = await api.post('/admin/investor-management/records', payload);
        if (res.data?.success) {
          onFeedback({ type: 'success', text: `Created investment record ${res.data.data?.investmentCode || ''}.` });
          setRecordModalOpen(false);
          await loadOverview();
          onRefresh?.();
        }
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save investment record.',
      });
    } finally {
      setSavingRecord(false);
    }
  };

  const openCreateProgressModal = (preselectedListingId?: string) => {
    const lid = preselectedListingId || (startupFilter !== 'ALL' ? startupFilter : startups[0]?.id || '');
    setEditingProgress(null);
    setProgressForm({
      listingId: lid,
      category: 'BUSINESS_DEV',
      title: '',
      summary: '',
      details: '',
      reportPeriod: `Q${Math.ceil((new Date().getMonth() + 1) / 3)} ${new Date().getFullYear()}`,
      achievedText: '',
      pendingText: '',
      attachmentTitle: '',
      attachmentUrl: '',
      publish: true,
    });
    setProgressModalOpen(true);
  };

  const openEditProgressModal = (p: any) => {
    setEditingProgress(p);
    const firstAtt = Array.isArray(p.attachments) && p.attachments.length > 0 ? p.attachments[0] : null;
    setProgressForm({
      listingId: p.listingId,
      category: p.category || 'BUSINESS_DEV',
      title: p.title || '',
      summary: p.summary || '',
      details: p.details || '',
      reportPeriod: p.reportPeriod || '',
      achievedText: formatMilestonesText(p.milestonesAchieved),
      pendingText: formatMilestonesText(p.milestonesPending),
      attachmentTitle: firstAtt?.title || '',
      attachmentUrl: firstAtt?.url || '',
      publish: Boolean(p.isPublished),
    });
    setProgressModalOpen(true);
  };

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressForm.listingId) {
      onFeedback({ type: 'error', text: 'Please select a startup.' });
      return;
    }
    setSavingProgress(true);
    try {
      const attachments = progressForm.attachmentUrl.trim()
        ? [{ title: progressForm.attachmentTitle.trim() || 'Progress Report Attachment', url: progressForm.attachmentUrl.trim() }]
        : [];
      const payload = {
        listingId: progressForm.listingId,
        category: progressForm.category,
        title: progressForm.title,
        summary: progressForm.summary,
        details: progressForm.details,
        reportPeriod: progressForm.reportPeriod,
        milestonesAchieved: parseMilestonesText(progressForm.achievedText),
        milestonesPending: parseMilestonesText(progressForm.pendingText),
        attachments,
        publish: progressForm.publish,
      };
      const res = editingProgress
        ? await api.put(`/admin/investor-management/progress/${editingProgress.id}`, payload)
        : await api.post(`/admin/investor-management/startups/${progressForm.listingId}/progress`, payload);
      if (res.data?.success) {
        onFeedback({ type: 'success', text: res.data.message || 'Startup progress update saved.' });
        setProgressModalOpen(false);
        await loadOverview();
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save progress update.',
      });
    } finally {
      setSavingProgress(false);
    }
  };

  const openCreateFinancialModal = (preselectedListingId?: string) => {
    const target = startups.find((s) => s.id === preselectedListingId) || startups.find((s) => s.id === startupFilter) || startups[0];
    setEditingFinancial(null);
    setFinancialForm({
      listingId: target?.id || '',
      periodLabel: `Q${Math.ceil((new Date().getMonth() + 1) / 3)} ${new Date().getFullYear()}`,
      periodType: 'QUARTERLY',
      totalCapitalInvested: String(target?.totalInvestedUsd ?? target?.verifiedFundsRaised ?? 0),
      currentBusinessValuation: String(target?.valuation ?? 0),
      revenueGenerated: '0',
      operatingExpenses: '0',
      additionalFundingReceived: '0',
      capitalUtilizationPct: '0',
      capitalUtilizationNotes: '',
      performanceSummary: '',
      reportDocumentTitle: '',
      reportDocumentUrl: '',
      syncUnrealizedValuation: true,
      publish: true,
    });
    setFinancialModalOpen(true);
  };

  const openEditFinancialModal = (fr: any) => {
    setEditingFinancial(fr);
    setFinancialForm({
      listingId: fr.listingId,
      periodLabel: fr.periodLabel || '',
      periodType: fr.periodType || 'QUARTERLY',
      totalCapitalInvested: String(fr.totalCapitalInvested ?? 0),
      currentBusinessValuation: String(fr.currentBusinessValuation ?? 0),
      revenueGenerated: String(fr.revenueGenerated ?? 0),
      operatingExpenses: String(fr.operatingExpenses ?? 0),
      additionalFundingReceived: String(fr.additionalFundingReceived ?? 0),
      capitalUtilizationPct: String(fr.capitalUtilizationPct ?? 0),
      capitalUtilizationNotes: fr.capitalUtilizationNotes || '',
      performanceSummary: fr.performanceSummary || '',
      reportDocumentTitle: fr.reportDocumentTitle || '',
      reportDocumentUrl: fr.reportDocumentUrl || '',
      syncUnrealizedValuation: Boolean(fr.syncUnrealizedValuation),
      publish: Boolean(fr.isPublished),
    });
    setFinancialModalOpen(true);
  };

  const handleSaveFinancial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!financialForm.listingId) {
      onFeedback({ type: 'error', text: 'Please select a startup.' });
      return;
    }
    setSavingFinancial(true);
    try {
      const payload = {
        listingId: financialForm.listingId,
        periodLabel: financialForm.periodLabel,
        periodType: financialForm.periodType,
        totalCapitalInvested: parseFloat(financialForm.totalCapitalInvested) || 0,
        currentBusinessValuation: parseFloat(financialForm.currentBusinessValuation) || 0,
        revenueGenerated: parseFloat(financialForm.revenueGenerated) || 0,
        operatingExpenses: parseFloat(financialForm.operatingExpenses) || 0,
        additionalFundingReceived: parseFloat(financialForm.additionalFundingReceived) || 0,
        capitalUtilizationPct: parseFloat(financialForm.capitalUtilizationPct) || 0,
        capitalUtilizationNotes: financialForm.capitalUtilizationNotes,
        performanceSummary: financialForm.performanceSummary,
        reportDocumentTitle: financialForm.reportDocumentTitle.trim() || null,
        reportDocumentUrl: financialForm.reportDocumentUrl.trim() || null,
        syncUnrealizedValuation: financialForm.syncUnrealizedValuation,
        publish: financialForm.publish,
      };
      const res = editingFinancial
        ? await api.put(`/admin/investor-management/financials/${editingFinancial.id}`, payload)
        : await api.post(`/admin/investor-management/startups/${financialForm.listingId}/financials`, payload);
      if (res.data?.success) {
        onFeedback({ type: 'success', text: res.data.message || 'Financial report saved.' });
        setFinancialModalOpen(false);
        await loadOverview();
        onRefresh?.();
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save financial report.',
      });
    } finally {
      setSavingFinancial(false);
    }
  };

  const handleDownloadAdminCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (startupFilter !== 'ALL') params.set('listingId', startupFilter);
      const res = await api.get(`/admin/investor-management/export.csv?${params.toString()}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `avora-investor-management-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      onFeedback({ type: 'error', text: 'Failed to export investor portfolio CSV.' });
    }
  };

  const q = search.trim().toLowerCase();

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (startupFilter !== 'ALL' && r.listingId !== startupFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.investmentCode} ${r.companyName} ${r.investor?.name} ${r.investor?.email} ${r.investor?.accountNumber} ${r.investmentStructure}`
        .toLowerCase()
        .includes(q);
    });
  }, [records, startupFilter, statusFilter, q]);

  const filteredProgress = useMemo(() => {
    return progressUpdates.filter((p) => {
      if (startupFilter !== 'ALL' && p.listingId !== startupFilter) return false;
      if (!q) return true;
      return `${p.title} ${p.summary} ${p.companyName} ${p.category} ${p.reportPeriod}`
        .toLowerCase()
        .includes(q);
    });
  }, [progressUpdates, startupFilter, q]);

  const filteredFinancials = useMemo(() => {
    return financialReports.filter((f) => {
      if (startupFilter !== 'ALL' && f.listingId !== startupFilter) return false;
      if (!q) return true;
      return `${f.periodLabel} ${f.periodType} ${f.companyName} ${f.performanceSummary}`
        .toLowerCase()
        .includes(q);
    });
  }, [financialReports, startupFilter, q]);

  const previewOperatingNet =
    (parseFloat(financialForm.revenueGenerated) || 0) -
    (parseFloat(financialForm.operatingExpenses) || 0);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg sm:text-xl font-black text-white">
              Investor Management &amp; Startup Investment Tracking
            </h2>
          </div>
          <p className="text-xs text-slate-400 max-w-3xl">
            Manage linked investor commitments, startup progress updates &amp; milestones, company P/L &amp; valuation reports (keeping startup operating P/L strictly separate from realized investor P/L), investor notifications, and audit history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateRecordModal()}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-600/20"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add / Assign Investment</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateProgressModal()}
            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Post Startup Progress</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateFinancialModal()}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Record P/L &amp; Valuation</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadAdminCsv}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={loadOverview}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-400" /> Active Investors / Startups
          </div>
          <div className="text-xl font-black font-mono text-white">
            {summary.totalInvestors ?? 0}{' '}
            <span className="text-xs font-normal text-slate-400">
              across {summary.fundedStartupsCount ?? 0}/{summary.totalStartups ?? 0} startups
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            {summary.totalInvestmentRecords ?? 0} active investment record(s)
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-sky-400" /> Total Capital Invested
          </div>
          <div className="text-xl font-black font-mono text-white">
            {fmtUsd(summary.totalCapitalInvestedUsd)}
          </div>
          <div className="text-[11px] text-slate-500">Net allocated principal</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-indigo-400" /> Current Est. Valuation
          </div>
          <div className="text-xl font-black font-mono text-indigo-300">
            {fmtUsd(summary.totalCurrentEstimatedValueUsd)}
          </div>
          <div className="text-[11px] text-slate-400">
            Unrealized:{' '}
            <span
              className={
                Number(summary.totalUnrealizedValuationChangeUsd || 0) >= 0
                  ? 'text-emerald-400 font-bold'
                  : 'text-rose-400 font-bold'
              }
            >
              {Number(summary.totalUnrealizedValuationChangeUsd || 0) >= 0 ? '+' : ''}
              {fmtUsd(summary.totalUnrealizedValuationChangeUsd)}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/30 space-y-1">
          <div className="text-[10px] font-bold uppercase text-emerald-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Realized Investor P/L
          </div>
          <div className="text-xl font-black font-mono text-emerald-300">
            {Number(summary.totalRealizedProfitLossUsd || 0) >= 0 ? '+' : ''}
            {fmtUsd(summary.totalRealizedProfitLossUsd)}
          </div>
          <div className="text-[10px] text-slate-400">
            Strictly separated from unrealized &amp; operating loss
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-amber-400" /> Published Reports
          </div>
          <div className="text-xl font-black font-mono text-white">
            {(summary.publishedProgressUpdates ?? 0) + (summary.publishedFinancialReports ?? 0)}
          </div>
          <div className="text-[11px] text-slate-500">
            {summary.publishedProgressUpdates ?? 0} progress · {summary.publishedFinancialReports ?? 0} financial
          </div>
        </div>
      </div>

      {/* Sub-Navigation & Global Filter Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-2xl text-xs font-bold">
          {[
            { id: 'RECORDS', label: `Investor Records (${filteredRecords.length})`, icon: Briefcase },
            { id: 'PROGRESS', label: `Startup Progress (${filteredProgress.length})`, icon: TrendingUp },
            { id: 'FINANCIALS', label: `P/L & Valuations (${filteredFinancials.length})`, icon: BarChart3 },
            { id: 'STARTUPS', label: `Startup Portfolios (${startups.length})`, icon: Building2 },
            { id: 'HISTORY', label: `Change History (${changeHistory.length})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as any)}
                className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all ${
                  subTab === t.id
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search investor, email, startup, code..."
              className="pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500 w-56"
            />
          </div>

          <select
            value={startupFilter}
            onChange={(e) => setStartupFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 outline-none cursor-pointer"
          >
            <option value="ALL">All Startups ({startups.length})</option>
            {startups.map((s) => (
              <option key={s.id} value={s.id}>
                {s.companyName} ({s.investorCount} inv)
              </option>
            ))}
          </select>

          {subTab === 'RECORDS' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 outline-none cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="p-16 text-center text-slate-400 bg-slate-900/50 border border-slate-800 rounded-3xl">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400 mb-2" />
          <p className="text-xs">Loading Investor Management &amp; Startup Tracking data...</p>
        </div>
      ) : subTab === 'RECORDS' ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Investor &amp; Code</th>
                  <th className="py-3.5 px-4">Startup &amp; Structure</th>
                  <th className="py-3.5 px-4">Invested &amp; Valuation</th>
                  <th className="py-3.5 px-4">Unrealized vs Realized P/L</th>
                  <th className="py-3.5 px-4">Docs &amp; Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No investment records match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/40 transition-colors align-top">
                      <td className="py-3.5 px-4 space-y-1">
                        <div className="font-mono font-bold text-amber-400">{r.investmentCode}</div>
                        <div className="font-bold text-white">{r.investor?.name}</div>
                        <div className="text-[11px] text-slate-400">{r.investor?.email}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {r.investor?.accountNumber} · {new Date(r.investmentDate).toLocaleDateString()}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 space-y-1">
                        <div className="font-bold text-emerald-300">{r.companyName}</div>
                        <div className="text-[11px] text-slate-300">{r.investmentStructure}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Equity: {r.ownershipPct !== null ? `${r.ownershipPct}%` : 'Per SAFE/Note'}
                          {r.ownershipDetails ? ` · ${r.ownershipDetails}` : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 space-y-1 font-mono">
                        <div className="font-bold text-white">Invested: {fmtUsd(r.netInvestedAmount)}</div>
                        <div className="text-[11px] text-slate-400">
                          Agreed Val: {r.agreedValuation ? fmtUsd(r.agreedValuation) : '—'}
                        </div>
                        <div className="text-[11px] text-indigo-300 font-bold">
                          Current Est.: {fmtUsd(r.currentValuation)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 space-y-1.5 font-mono">
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-sans">Unrealized Valuation Δ:</span>
                          <span
                            className={`font-bold ${
                              r.unrealizedValuationChangeUsd >= 0 ? 'text-indigo-300' : 'text-amber-300'
                            }`}
                          >
                            {r.unrealizedValuationChangeUsd >= 0 ? '+' : ''}
                            {fmtUsd(r.unrealizedValuationChangeUsd)} ({r.unrealizedReturnPct}%)
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-sans">Realized Investor P/L:</span>
                          <span
                            className={`font-bold ${
                              r.realizedProfitLossUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {r.realizedProfitLossUsd >= 0 ? '+' : ''}
                            {fmtUsd(r.realizedProfitLossUsd)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 space-y-1.5">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {r.status}
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {r.agreementUrl && (
                            <a
                              href={resolveMediaUrl(r.agreementUrl)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-[10px] text-sky-300 hover:underline"
                            >
                              <FileText className="w-3 h-3" /> Agreement
                            </a>
                          )}
                          {Array.isArray(r.supportingDocuments) &&
                            r.supportingDocuments.map((d: any, idx: number) => (
                              <a
                                key={idx}
                                href={resolveMediaUrl(d.url)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300 hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" /> {d.title}
                              </a>
                            ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditRecordModal(r)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Edit className="w-3 h-3" />
                          <span>Edit Record</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'PROGRESS' ? (
        <div className="space-y-4">
          {filteredProgress.length === 0 ? (
            <div className="p-14 text-center bg-slate-900 border border-slate-800 rounded-3xl space-y-3">
              <TrendingUp className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">No startup progress updates recorded yet.</p>
              <button
                type="button"
                onClick={() => openCreateProgressModal()}
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer"
              >
                + Post First Startup Progress Update
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredProgress.map((p) => (
                <div
                  key={p.id}
                  className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          {p.category.replace(/_/g, ' ')}
                        </span>
                        {p.reportPeriod && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-300">
                            {p.reportPeriod}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.isPublished
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {p.isPublished ? 'Published to Investors' : 'Draft'}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-emerald-400">{p.companyName}</div>
                      <h4 className="text-base font-black text-white">{p.title}</h4>
                      <p className="text-xs text-slate-300 mt-1">{p.summary}</p>
                      {p.details && <p className="text-[11px] text-slate-400 mt-1.5 whitespace-pre-line">{p.details}</p>}
                    </div>

                    {(p.milestonesAchieved?.length > 0 || p.milestonesPending?.length > 0) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {p.milestonesAchieved?.length > 0 && (
                          <div className="p-2.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/20 space-y-1">
                            <div className="text-[10px] font-bold text-emerald-400 uppercase">Achieved Milestones</div>
                            <ul className="space-y-1 text-[11px] text-slate-200">
                              {p.milestonesAchieved.map((m: any, idx: number) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                                  <span>
                                    {m.title}
                                    {m.date ? <span className="text-slate-400"> ({m.date})</span> : null}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {p.milestonesPending?.length > 0 && (
                          <div className="p-2.5 rounded-2xl bg-amber-950/20 border border-amber-500/20 space-y-1">
                            <div className="text-[10px] font-bold text-amber-300 uppercase">Upcoming Milestones</div>
                            <ul className="space-y-1 text-[11px] text-slate-200">
                              {p.milestonesPending.map((m: any, idx: number) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <Clock className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                                  <span>
                                    {m.title}
                                    {m.targetDate || m.date ? (
                                      <span className="text-slate-400"> ({m.targetDate || m.date})</span>
                                    ) : null}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {Array.isArray(p.attachments) && p.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {p.attachments.map((att: any, idx: number) => (
                          <a
                            key={idx}
                            href={resolveMediaUrl(att.url)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-[11px] text-sky-300 hover:underline"
                          >
                            <FileText className="w-3 h-3" /> {att.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                    {!p.isPublished && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await api.post(`/admin/investor-management/progress/${p.id}/publish`);
                            if (res.data?.success) {
                              onFeedback({ type: 'success', text: res.data.message });
                              loadOverview();
                            }
                          } catch (err: any) {
                            onFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to publish.' });
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" /> Publish &amp; Notify Investors
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditProgressModal(p)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Delete progress update "${p.title}"?`)) return;
                        try {
                          await api.delete(`/admin/investor-management/progress/${p.id}`);
                          onFeedback({ type: 'success', text: 'Progress update deleted.' });
                          loadOverview();
                        } catch (err: any) {
                          onFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to delete.' });
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-950/40 hover:bg-rose-600 text-rose-300 hover:text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : subTab === 'FINANCIALS' ? (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-sky-950/30 border border-sky-500/30 flex items-start gap-2.5 text-xs text-sky-200">
            <AlertCircle className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-sky-300">Institutional Accounting Rule Enforced:</strong> Recording a startup operating loss
              (<span className="font-mono">Revenue &lt; Operating Expenses</span>) tracks company operations only and{' '}
              <strong>never automatically books a realized investment loss</strong> on investor commitments. Realized vs Unrealized P/L remain strictly separated.
            </div>
          </div>

          {filteredFinancials.length === 0 ? (
            <div className="p-14 text-center bg-slate-900 border border-slate-800 rounded-3xl space-y-3">
              <BarChart3 className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">No startup financial performance reports recorded yet.</p>
              <button
                type="button"
                onClick={() => openCreateFinancialModal()}
                className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                + Record First P/L &amp; Valuation Report
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFinancials.map((fr) => (
                <div key={fr.id} className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-emerald-400">{fr.companyName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-white">
                        {fr.periodLabel} ({fr.periodType})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          fr.isPublished
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {fr.isPublished ? 'Published to Investors' : 'Draft'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {fr.reportDocumentUrl && (
                        <a
                          href={resolveMediaUrl(fr.reportDocumentUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-xl bg-slate-800 text-sky-300 text-[11px] font-bold inline-flex items-center gap-1 hover:underline"
                        >
                          <FileText className="w-3 h-3" /> {fr.reportDocumentTitle || 'Report PDF'}
                        </a>
                      )}
                      {!fr.isPublished && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.post(`/admin/investor-management/financials/${fr.id}/publish`);
                              if (res.data?.success) {
                                onFeedback({ type: 'success', text: res.data.message });
                                loadOverview();
                              }
                            } catch (err: any) {
                              onFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to publish.' });
                            }
                          }}
                          className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" /> Publish &amp; Notify
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditFinancialModal(fr)}
                        className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono">
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] font-sans text-slate-500 block">Capital Invested</span>
                      <span className="font-bold text-white">{fmtUsd(fr.totalCapitalInvested)}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] font-sans text-slate-500 block">Business Valuation</span>
                      <span className="font-bold text-indigo-300">{fmtUsd(fr.currentBusinessValuation)}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] font-sans text-slate-500 block">Revenue</span>
                      <span className="font-bold text-emerald-300">{fmtUsd(fr.revenueGenerated)}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] font-sans text-slate-500 block">Operating Expenses</span>
                      <span className="font-bold text-slate-200">{fmtUsd(fr.operatingExpenses)}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] font-sans text-slate-500 block">Startup Operating P/L</span>
                      <span
                        className={`font-bold ${
                          fr.netOperatingProfitLoss >= 0 ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {fr.netOperatingProfitLoss >= 0 ? '+' : ''}
                        {fmtUsd(fr.netOperatingProfitLoss)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] font-sans text-slate-500 block">Capital Utilized</span>
                      <span className="font-bold text-sky-300">{fr.capitalUtilizationPct}%</span>
                    </div>
                  </div>

                  {(fr.performanceSummary || fr.capitalUtilizationNotes) && (
                    <div className="text-[11px] text-slate-300 space-y-1">
                      {fr.performanceSummary && <p>{fr.performanceSummary}</p>}
                      {fr.capitalUtilizationNotes && (
                        <p className="text-slate-400">
                          <strong>Capital Utilization:</strong> {fr.capitalUtilizationNotes}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : subTab === 'STARTUPS' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {startups.map((s) => (
            <div key={s.id} className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-black text-white">{s.companyName}</h4>
                  <p className="text-[11px] text-slate-400">
                    {s.industry} · {s.stage} · {s.instrument} · Valuation {fmtUsd(s.valuation)}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {s.investorCount} Investor(s)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] font-sans text-slate-500 block">Total Invested</span>
                  <span className="font-bold text-white">{fmtUsd(s.totalInvestedUsd)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] font-sans text-slate-500 block">Est. Holdings</span>
                  <span className="font-bold text-indigo-300">{fmtUsd(s.totalCurrentValuationUsd)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] font-sans text-slate-500 block">Unrealized Δ</span>
                  <span className="font-bold text-sky-300">{fmtUsd(s.totalUnrealizedChangeUsd)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] font-sans text-slate-500 block">Realized P/L</span>
                  <span className="font-bold text-emerald-400">{fmtUsd(s.totalRealizedProfitLossUsd)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px]">
                <span className="text-slate-400">
                  {s.publishedProgressCount} Progress · {s.publishedFinancialReportsCount} Financial Report(s)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => openCreateRecordModal(s.id)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white font-bold cursor-pointer"
                  >
                    + Assign Investor
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateProgressModal(s.id)}
                    className="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600 text-sky-300 hover:text-white font-bold cursor-pointer"
                  >
                    + Progress
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateFinancialModal(s.id)}
                    className="px-2.5 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white font-bold cursor-pointer"
                  >
                    + P/L Report
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* CHANGE HISTORY */
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Action &amp; Type</th>
                  <th className="py-3 px-4">Startup</th>
                  <th className="py-3 px-4">Summary</th>
                  <th className="py-3 px-4">Admin Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {changeHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No audit history entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  changeHistory.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {new Date(h.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-800 font-mono text-[10px] font-bold text-emerald-300">
                          {h.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-white">{h.companyName || '—'}</td>
                      <td className="py-3 px-4 text-slate-300">{h.summary}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-400">{h.actorEmail || 'Admin'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: CREATE / EDIT INVESTMENT RECORD */}
      {recordModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white">
                {editingRecord
                  ? `Edit Investment Record • ${editingRecord.investmentCode}`
                  : 'Add / Assign Investor Investment Record'}
              </h3>
              <button
                type="button"
                onClick={() => setRecordModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRecord} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Startup / Business Project</label>
                  <select
                    required
                    value={recordForm.listingId}
                    onChange={(e) => setRecordForm({ ...recordForm, listingId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    <option value="">Select startup...</option>
                    {startups.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName} ({s.stage})
                      </option>
                    ))}
                  </select>
                </div>

                {!editingRecord ? (
                  <div>
                    <label className="block text-slate-400 font-bold mb-1">Investor Account</label>
                    {users.length > 0 ? (
                      <select
                        value={recordForm.investorUserId}
                        onChange={(e) => setRecordForm({ ...recordForm, investorUserId: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                      >
                        <option value="">Select user or enter email below...</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.firstName || ''} {u.lastName || ''} ({u.email})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="email"
                        required
                        value={recordForm.investorEmail}
                        onChange={(e) => setRecordForm({ ...recordForm, investorEmail: e.target.value })}
                        placeholder="investor@example.com"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                      />
                    )}
                    {users.length > 0 && !recordForm.investorUserId && (
                      <input
                        type="email"
                        value={recordForm.investorEmail}
                        onChange={(e) => setRecordForm({ ...recordForm, investorEmail: e.target.value })}
                        placeholder="Or enter registered investor email..."
                        className="w-full mt-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                      />
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-400 font-bold mb-1">Investor</label>
                    <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
                      {editingRecord.investor?.name} ({editingRecord.investor?.email})
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Total Investment Amount (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={recordForm.totalInvestmentAmount}
                    onChange={(e) => setRecordForm({ ...recordForm, totalInvestmentAmount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Investment Date</label>
                  <input
                    type="date"
                    required
                    value={recordForm.investmentDate}
                    onChange={(e) => setRecordForm({ ...recordForm, investmentDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Investment Structure</label>
                  <select
                    value={recordForm.investmentStructure}
                    onChange={(e) => setRecordForm({ ...recordForm, investmentStructure: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    {STRUCTURE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Equity / Ownership %</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={recordForm.ownershipPct}
                    onChange={(e) => setRecordForm({ ...recordForm, ownershipPct: e.target.value })}
                    placeholder="Auto-calc from valuation if blank"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Agreed Entry Valuation (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={recordForm.agreedValuation}
                    onChange={(e) => setRecordForm({ ...recordForm, agreedValuation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Current Estimated Value (USD — Unrealized)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={recordForm.currentValuation}
                    onChange={(e) => setRecordForm({ ...recordForm, currentValuation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-indigo-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Realized Profit / Loss (USD — Explicit Only)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={recordForm.realizedProfitLoss}
                    onChange={(e) => setRecordForm({ ...recordForm, realizedProfitLoss: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-emerald-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Investment Status</label>
                  <select
                    value={recordForm.status}
                    onChange={(e) => setRecordForm({ ...recordForm, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Ownership / Rights Details</label>
                <input
                  type="text"
                  value={recordForm.ownershipDetails}
                  onChange={(e) => setRecordForm({ ...recordForm, ownershipDetails: e.target.value })}
                  placeholder="e.g. Series Seed Preferred Shares, Pro-rata rights included"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Investment Agreement Title &amp; File/URL</label>
                  <input
                    type="text"
                    value={recordForm.agreementTitle}
                    onChange={(e) => setRecordForm({ ...recordForm, agreementTitle: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white mb-1.5"
                  />
                  <input
                    type="text"
                    value={recordForm.agreementUrl}
                    onChange={(e) => setRecordForm({ ...recordForm, agreementUrl: e.target.value })}
                    placeholder="/uploads/... or https://..."
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-center cursor-pointer inline-flex items-center justify-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingField === 'agreement' ? 'Uploading...' : 'Upload Agreement PDF'}</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          uploadDocFile(file, 'agreement', (url, name) =>
                            setRecordForm((prev) => ({
                              ...prev,
                              agreementUrl: url,
                              agreementTitle: prev.agreementTitle || name,
                            }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Admin Notes</label>
                <textarea
                  rows={2}
                  value={recordForm.notes}
                  onChange={(e) => setRecordForm({ ...recordForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordForm.notifyInvestor}
                  onChange={(e) => setRecordForm({ ...recordForm, notifyInvestor: e.target.checked })}
                />
                <span>Send in-app &amp; email notification to this investor</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setRecordModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRecord}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {savingRecord ? 'Saving...' : editingRecord ? 'Save Record Changes' : 'Create Investment Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PROGRESS & MILESTONE UPDATE */}
      {progressModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white">
                {editingProgress ? 'Edit Startup Progress Update' : 'Post Startup Progress & Milestone Update'}
              </h3>
              <button
                type="button"
                onClick={() => setProgressModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProgress} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Startup</label>
                  <select
                    required
                    value={progressForm.listingId}
                    onChange={(e) => setProgressForm({ ...progressForm, listingId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    <option value="">Select startup...</option>
                    {startups.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Update Category</label>
                  <select
                    value={progressForm.category}
                    onChange={(e) => setProgressForm({ ...progressForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Reporting Period</label>
                  <input
                    type="text"
                    value={progressForm.reportPeriod}
                    onChange={(e) => setProgressForm({ ...progressForm, reportPeriod: e.target.value })}
                    placeholder="e.g. Q4 2026"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Headline / Update Title</label>
                <input
                  type="text"
                  required
                  value={progressForm.title}
                  onChange={(e) => setProgressForm({ ...progressForm, title: e.target.value })}
                  placeholder="e.g. Launched Enterprise v2 & Signed 3 Strategic Banking Partners"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Executive Summary</label>
                <textarea
                  rows={2}
                  required
                  value={progressForm.summary}
                  onChange={(e) => setProgressForm({ ...progressForm, summary: e.target.value })}
                  placeholder="Concise update on business development, product milestones, partnerships, or operations..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Detailed Commentary (Optional)</label>
                <textarea
                  rows={3}
                  value={progressForm.details}
                  onChange={(e) => setProgressForm({ ...progressForm, details: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-emerald-400 font-bold mb-1">
                    Achieved Milestones (one per line: Title | Date)
                  </label>
                  <textarea
                    rows={3}
                    value={progressForm.achievedText}
                    onChange={(e) => setProgressForm({ ...progressForm, achievedText: e.target.value })}
                    placeholder={'Closed UAE Central Clearing Pilot | 2026-11-28\nISO-27001 Certification | 2026-12-01'}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-amber-300 font-bold mb-1">
                    Pending / Upcoming Milestones (one per line: Title | Target Date)
                  </label>
                  <textarea
                    rows={3}
                    value={progressForm.pendingText}
                    onChange={(e) => setProgressForm({ ...progressForm, pendingText: e.target.value })}
                    placeholder={'Launch Merchant API v3 | Q1 2027\nExpand to Singapore Corridor | Q2 2027'}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Attachment / Supporting Deck</label>
                  <input
                    type="text"
                    value={progressForm.attachmentTitle}
                    onChange={(e) => setProgressForm({ ...progressForm, attachmentTitle: e.target.value })}
                    placeholder="Document title (e.g. Q4 Investor Deck)"
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white mb-1.5"
                  />
                  <input
                    type="text"
                    value={progressForm.attachmentUrl}
                    onChange={(e) => setProgressForm({ ...progressForm, attachmentUrl: e.target.value })}
                    placeholder="/uploads/..."
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-center cursor-pointer inline-flex items-center justify-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingField === 'progressDoc' ? 'Uploading...' : 'Upload Attachment'}</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          uploadDocFile(file, 'progressDoc', (url, name) =>
                            setProgressForm((prev) => ({
                              ...prev,
                              attachmentUrl: url,
                              attachmentTitle: prev.attachmentTitle || name,
                            }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 text-emerald-300 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={progressForm.publish}
                  onChange={(e) => setProgressForm({ ...progressForm, publish: e.target.checked })}
                />
                <span>Publish immediately &amp; notify linked investors of this startup</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setProgressModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProgress}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {savingProgress ? 'Saving...' : progressForm.publish ? 'Publish & Notify Investors' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: FINANCIAL PERFORMANCE & P/L REPORT */}
      {financialModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white">
                {editingFinancial ? 'Edit Startup Financial Report' : 'Record Startup Financial Performance, P/L & Valuation'}
              </h3>
              <button
                type="button"
                onClick={() => setFinancialModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFinancial} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Startup</label>
                  <select
                    required
                    value={financialForm.listingId}
                    onChange={(e) => setFinancialForm({ ...financialForm, listingId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    <option value="">Select startup...</option>
                    {startups.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Period Label</label>
                  <input
                    type="text"
                    required
                    value={financialForm.periodLabel}
                    onChange={(e) => setFinancialForm({ ...financialForm, periodLabel: e.target.value })}
                    placeholder="e.g. Q4 2026 or Dec 2026"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Report Frequency</label>
                  <select
                    value={financialForm.periodType}
                    onChange={(e) => setFinancialForm({ ...financialForm, periodType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    <option value="MONTHLY">Monthly</option>
                    <option value="QUARTERLY">Quarterly</option>
                    <option value="ANNUAL">Annual</option>
                    <option value="AD_HOC">Ad-Hoc Valuation</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Total Capital Invested (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={financialForm.totalCapitalInvested}
                    onChange={(e) => setFinancialForm({ ...financialForm, totalCapitalInvested: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Current Business Valuation (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={financialForm.currentBusinessValuation}
                    onChange={(e) => setFinancialForm({ ...financialForm, currentBusinessValuation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-indigo-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Additional Funding Received (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={financialForm.additionalFundingReceived}
                    onChange={(e) => setFinancialForm({ ...financialForm, additionalFundingReceived: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Revenue Generated (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={financialForm.revenueGenerated}
                    onChange={(e) => setFinancialForm({ ...financialForm, revenueGenerated: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-emerald-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Operating Expenses (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={financialForm.operatingExpenses}
                    onChange={(e) => setFinancialForm({ ...financialForm, operatingExpenses: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Capital Utilization (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={financialForm.capitalUtilizationPct}
                    onChange={(e) => setFinancialForm({ ...financialForm, capitalUtilizationPct: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">
                  Calculated Startup Operating Net P/L (Company Operations Only):
                </span>
                <span
                  className={`font-mono font-black text-sm ${
                    previewOperatingNet >= 0 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {previewOperatingNet >= 0 ? '+' : ''}
                  {fmtUsd(previewOperatingNet)}
                </span>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Capital Utilization Breakdown</label>
                <input
                  type="text"
                  value={financialForm.capitalUtilizationNotes}
                  onChange={(e) => setFinancialForm({ ...financialForm, capitalUtilizationNotes: e.target.value })}
                  placeholder="e.g. 45% R&D, 35% GTM & Partnerships, 20% Reserve"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Performance Commentary</label>
                <textarea
                  rows={2}
                  value={financialForm.performanceSummary}
                  onChange={(e) => setFinancialForm({ ...financialForm, performanceSummary: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Upload Quarterly / Monthly PDF Report</label>
                  <input
                    type="text"
                    value={financialForm.reportDocumentTitle}
                    onChange={(e) => setFinancialForm({ ...financialForm, reportDocumentTitle: e.target.value })}
                    placeholder="Report title"
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white mb-1.5"
                  />
                  <input
                    type="text"
                    value={financialForm.reportDocumentUrl}
                    onChange={(e) => setFinancialForm({ ...financialForm, reportDocumentUrl: e.target.value })}
                    placeholder="/uploads/..."
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-center cursor-pointer inline-flex items-center justify-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingField === 'finDoc' ? 'Uploading...' : 'Upload Financial Report'}</span>
                    <input
                      type="file"
                      accept=".pdf,.xlsx,.xls,.csv,.png,.jpg"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          uploadDocFile(file, 'finDoc', (url, name) =>
                            setFinancialForm((prev) => ({
                              ...prev,
                              reportDocumentUrl: url,
                              reportDocumentTitle: prev.reportDocumentTitle || name,
                            }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 text-indigo-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={financialForm.syncUnrealizedValuation}
                  onChange={(e) => setFinancialForm({ ...financialForm, syncUnrealizedValuation: e.target.checked })}
                />
                <span>
                  Update Unrealized Valuations proportionally for linked investors (Realized P/L remains untouched)
                </span>
              </label>

              <label className="flex items-center gap-2 text-emerald-300 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={financialForm.publish}
                  onChange={(e) => setFinancialForm({ ...financialForm, publish: e.target.checked })}
                />
                <span>Publish report &amp; notify linked investors of this startup</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setFinancialModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFinancial}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {savingFinancial ? 'Saving...' : financialForm.publish ? 'Publish & Notify Investors' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
