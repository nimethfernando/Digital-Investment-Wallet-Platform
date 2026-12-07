'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Power,
  ShieldAlert,
  ShieldCheck,
  Search,
  RefreshCw,
  Lock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Globe,
  Coins,
  Cpu,
  ArrowLeftRight,
  CreditCard,
  Clock,
  Plus,
  X,
  Loader2,
  FileText,
  Wrench,
  Layers,
  GitBranch,
  Activity,
  ChevronDown,
  ChevronRight,
  Siren,
  Download,
} from 'lucide-react';
import { api, extractErrorMessage } from '../../../lib/api';
import PaginationControls, { usePagination } from '../../../components/PaginationControls';

interface AdminFeatureControlTabProps {
  data: any | null;
  loading: boolean;
  admin2FaCode?: string;
  onRefresh: () => void;
  onFeedback: (feedback: { text: string; type: 'success' | 'error' } | null) => void;
}

type FeatureStatus = 'ENABLED' | 'DISABLED' | 'MAINTENANCE' | 'RESTRICTED' | 'TEMPORARILY_SUSPENDED';
type PendingTxPolicy = 'ALLOW_COMPLETION' | 'BLOCK_ALL' | 'ADMIN_ONLY';
type CategoryFilter =
  | 'ALL'
  | 'CORE_MODULES'
  | 'SUB_FEATURES'
  | 'PAYMENT_GATEWAYS'
  | 'CURRENCIES'
  | 'BLOCKCHAIN_NETWORKS'
  | 'TRADING_PAIRS'
  | 'REGIONAL_CONTROLS'
  | 'AUDIT_LOG';

const STATUS_META: Record<FeatureStatus, { label: string; badgeClass: string }> = {
  ENABLED: {
    label: 'ENABLED',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  },
  DISABLED: {
    label: 'DISABLED',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  MAINTENANCE: {
    label: 'MAINTENANCE',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  RESTRICTED: {
    label: 'RESTRICTED',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  TEMPORARILY_SUSPENDED: {
    label: 'TEMP SUSPENDED',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
  },
};

const CATEGORY_META: Record<string, { label: string; badgeClass: string; icon: any }> = {
  CORE_MODULES: {
    label: 'Core Platform Module',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    icon: Power,
  },
  SUB_FEATURES: {
    label: 'Sub-Feature Control',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    icon: GitBranch,
  },
  PAYMENT_GATEWAYS: {
    label: 'Payment Gateway / Rail',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    icon: CreditCard,
  },
  CURRENCIES: {
    label: 'Currency / Asset',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    icon: Coins,
  },
  BLOCKCHAIN_NETWORKS: {
    label: 'Blockchain Network',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    icon: Cpu,
  },
  TRADING_PAIRS: {
    label: 'Trading / Swap Pair',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    icon: ArrowLeftRight,
  },
  REGIONAL_CONTROLS: {
    label: 'Regional & Jurisdiction',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    icon: Globe,
  },
};

const QUICK_DISABLE_REASONS = [
  'Security incident containment & investigation',
  'Scheduled maintenance & infrastructure upgrade',
  'Liquidity & market volatility protection',
  'Payment gateway / blockchain node maintenance',
  'Regulatory or compliance policy review',
];

const QUICK_ENABLE_REASONS = [
  'Pre-flight health & ledger checks passed — restoring normal operations',
  'Maintenance window completed & verified',
  'Security investigation cleared — safe restoration approved',
];

const EMERGENCY_GROUP_ORDER = [
  'DEPOSITS',
  'WITHDRAWALS',
  'P2P',
  'OTC',
  'TRADING',
  'PAYMENTS',
  'INVESTMENTS',
  'ALL_FINANCIAL',
];

export default function AdminFeatureControlTab({
  data,
  loading,
  admin2FaCode,
  onRefresh,
  onFeedback,
}: AdminFeatureControlTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('CORE_MODULES');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ENABLED' | 'OFFLINE' | 'SCHEDULED' | 'SENSITIVE'>('ALL');
  const [search, setSearch] = useState('');
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({
    OTC_DESK: true,
    P2P_TRADING: true,
    INSTANT_SWAP: false,
    INVESTMENT_PRODUCTS: false,
  });

  // Audit Log filters
  const [historySearch, setHistorySearch] = useState('');
  const [historySourceFilter, setHistorySourceFilter] = useState<'ALL' | 'MANUAL' | 'SCHEDULED' | 'AUTO_RESTORE' | 'EMERGENCY_KILL_SWITCH'>('ALL');

  // Feature Status / Schedule / Safe Restore Modal
  const [configModal, setConfigModal] = useState<{ feature: any } | null>(null);
  const [targetStatus, setTargetStatus] = useState<FeatureStatus>('DISABLED');
  const [reasonInput, setReasonInput] = useState('');
  const [internalNoteInput, setInternalNoteInput] = useState('');
  const [incidentRefInput, setIncidentRefInput] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<string>('');
  const [scheduledStartAt, setScheduledStartAt] = useState<string>('');
  const [scheduledEndAt, setScheduledEndAt] = useState<string>('');
  const [autoEnable, setAutoEnable] = useState(false);
  const [pendingTxPolicy, setPendingTxPolicy] = useState<PendingTxPolicy>('ALLOW_COMPLETION');
  const [confirmedSensitive, setConfirmedSensitive] = useState(false);
  const [local2FaCode, setLocal2FaCode] = useState(admin2FaCode || '');
  const [submittingToggle, setSubmittingToggle] = useState(false);

  // Safe Restoration Pre-Check State
  const [precheckLoading, setPrecheckLoading] = useState(false);
  const [precheckResult, setPrecheckResult] = useState<any | null>(null);

  // Emergency Platform-Wide Kill Switch Modal
  const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);
  const [emergencyTargetActive, setEmergencyTargetActive] = useState(true);
  const [selectedEmergencyGroups, setSelectedEmergencyGroups] = useState<string[]>([
    'DEPOSITS',
    'WITHDRAWALS',
    'P2P',
    'OTC',
    'TRADING',
  ]);
  const [emergencyReason, setEmergencyReason] = useState('');
  const [emergencyNote, setEmergencyNote] = useState('');
  const [emergencyIncidentRef, setEmergencyIncidentRef] = useState('');
  const [emergencyDuration, setEmergencyDuration] = useState('');
  const [emergencyPolicy, setEmergencyPolicy] = useState<PendingTxPolicy>('ALLOW_COMPLETION');
  const [emergencyConfirmed, setEmergencyConfirmed] = useState(false);
  const [submittingEmergency, setSubmittingEmergency] = useState(false);

  // Register Dynamic Custom Feature Modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customKey, setCustomKey] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [customCategory, setCustomCategory] = useState<string>('CORE_MODULES');
  const [customParentKey, setCustomParentKey] = useState('');
  const [customRoutes, setCustomRoutes] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customStatus, setCustomStatus] = useState<FeatureStatus>('ENABLED');
  const [customReason, setCustomReason] = useState('Registered new dynamic platform module');

  useEffect(() => {
    if (admin2FaCode && !local2FaCode) {
      setLocal2FaCode(admin2FaCode);
    }
  }, [admin2FaCode, local2FaCode]);

  const features: any[] = Array.isArray(data?.features) ? data.features : [];
  const history: any[] = Array.isArray(data?.history) ? data.history : [];
  const emergency = data?.emergency || { active: false, affectedGroups: [], reason: null };
  const emergencyGroups = data?.emergencyGroups || {};
  const summary = data?.summary || {
    totalFeatures: features.length,
    enabledCount: features.filter((f) => f.effectiveEnabled).length,
    disabledCount: features.filter((f) => !f.effectiveEnabled).length,
    maintenanceCount: 0,
    restrictedCount: 0,
    suspendedCount: 0,
    scheduledCount: 0,
    emergencyActive: Boolean(emergency.active),
  };

  // Children lookup for hierarchical tree view
  const childrenByParent = useMemo(() => {
    const map: Record<string, any[]> = {};
    for (const f of features) {
      if (f.parentKey) {
        if (!map[f.parentKey]) map[f.parentKey] = [];
        map[f.parentKey].push(f);
      }
    }
    return map;
  }, [features]);

  const parentCandidates = useMemo(
    () => features.filter((f) => f.category === 'CORE_MODULES' || f.category === 'PAYMENT_GATEWAYS'),
    [features]
  );

  const filteredFeatures = useMemo(() => {
    const q = search.trim().toLowerCase();
    return features.filter((f) => {
      if (categoryFilter !== 'ALL' && categoryFilter !== 'AUDIT_LOG' && f.category !== categoryFilter) {
        return false;
      }
      if (statusFilter === 'ENABLED' && !f.effectiveEnabled) return false;
      if (statusFilter === 'OFFLINE' && f.effectiveEnabled) return false;
      if (statusFilter === 'SCHEDULED' && !f.scheduledEndAt && !f.scheduledStartAt) return false;
      if (statusFilter === 'SENSITIVE' && !f.isSensitive) return false;
      if (q) {
        const hay = `${f.key} ${f.label} ${f.description} ${f.parentKey || ''} ${f.reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [features, categoryFilter, statusFilter, search]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((h) => {
      if (historySourceFilter !== 'ALL' && h.source !== historySourceFilter) return false;
      if (q) {
        const hay = `${h.featureKey} ${h.featureLabel} ${h.adminName} ${h.adminEmail} ${h.reason} ${h.incidentRef || ''} ${h.ipAddress || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, historySearch, historySourceFilter]);

  const featuresPagination = usePagination(filteredFeatures, 20);
  const historyPagination = usePagination(filteredHistory, 25);

  const notifyGlobalFeatureUpdate = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('avora-feature-flags-updated'));
    }
  };

  const runPrecheck = async (featureKey: string) => {
    setPrecheckLoading(true);
    setPrecheckResult(null);
    try {
      const res = await api.get(`/admin/feature-controls/${encodeURIComponent(featureKey)}/precheck`);
      if (res.data?.success) {
        setPrecheckResult(res.data.data);
      }
    } catch {
      setPrecheckResult(null);
    } finally {
      setPrecheckLoading(false);
    }
  };

  const openConfigModal = (feature: any, initialTarget?: FeatureStatus) => {
    const nextStatus: FeatureStatus =
      initialTarget || (feature.effectiveEnabled ? 'DISABLED' : 'ENABLED');
    setConfigModal({ feature });
    setTargetStatus(nextStatus);
    setReasonInput(
      nextStatus === 'ENABLED'
        ? QUICK_ENABLE_REASONS[0]
        : feature.reason || ''
    );
    setInternalNoteInput(feature.internalNote || '');
    setIncidentRefInput(feature.incidentRef || '');
    setDurationMinutes('');
    setScheduledStartAt('');
    setScheduledEndAt('');
    setAutoEnable(false);
    setPendingTxPolicy(feature.pendingTxPolicy || 'ALLOW_COMPLETION');
    setConfirmedSensitive(false);
    setPrecheckResult(null);

    if (nextStatus === 'ENABLED' && !feature.effectiveEnabled) {
      runPrecheck(feature.key);
    }
  };

  const handleTargetStatusChange = (next: FeatureStatus) => {
    setTargetStatus(next);
    if (next === 'ENABLED' && configModal?.feature && !configModal.feature.effectiveEnabled) {
      runPrecheck(configModal.feature.key);
    } else {
      setPrecheckResult(null);
    }
  };

  const handleSubmitFeatureChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configModal?.feature) return;
    if (reasonInput.trim().length < 3) {
      onFeedback({ text: 'Please provide a clear reason (min 3 characters) for the Audit Log.', type: 'error' });
      return;
    }
    if (configModal.feature.isSensitive && !confirmedSensitive) {
      onFeedback({ text: 'Please check the confirmation box for this sensitive control.', type: 'error' });
      return;
    }

    setSubmittingToggle(true);
    try {
      const headers = local2FaCode.trim() ? { 'x-admin-2fa': local2FaCode.trim() } : {};
      const res = await api.post(
        '/admin/feature-controls/toggle',
        {
          featureKey: configModal.feature.key,
          status: targetStatus,
          enabled: targetStatus === 'ENABLED',
          reason: reasonInput.trim(),
          internalNote: internalNoteInput.trim() || null,
          incidentRef: incidentRefInput.trim() || null,
          durationMinutes: durationMinutes ? Number(durationMinutes) : null,
          scheduledStartAt: scheduledStartAt || null,
          scheduledEndAt: scheduledEndAt || null,
          autoEnable: Boolean(autoEnable || durationMinutes),
          pendingTxPolicy,
          confirmedSensitive: true,
        },
        { headers }
      );
      onFeedback({ text: res.data?.message || 'Feature status updated.', type: 'success' });
      setConfigModal(null);
      notifyGlobalFeatureUpdate();
      onRefresh();
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to update feature control.'), type: 'error' });
    } finally {
      setSubmittingToggle(false);
    }
  };

  const handleSubmitEmergencySwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emergencyReason.trim().length < 3) {
      onFeedback({ text: 'Provide a clear reason for Emergency Kill Switch action.', type: 'error' });
      return;
    }
    if (emergencyTargetActive && selectedEmergencyGroups.length === 0) {
      onFeedback({ text: 'Select at least one operational group to suspend.', type: 'error' });
      return;
    }
    if (!emergencyConfirmed) {
      onFeedback({ text: 'Explicit confirmation is required for Emergency Platform Control.', type: 'error' });
      return;
    }

    setSubmittingEmergency(true);
    try {
      const headers = local2FaCode.trim() ? { 'x-admin-2fa': local2FaCode.trim() } : {};
      const res = await api.post(
        '/admin/feature-controls/emergency',
        {
          active: emergencyTargetActive,
          affectedGroups: emergencyTargetActive ? selectedEmergencyGroups : [],
          reason: emergencyReason.trim(),
          internalNote: emergencyNote.trim() || null,
          incidentRef: emergencyIncidentRef.trim() || null,
          durationMinutes: emergencyDuration ? Number(emergencyDuration) : null,
          pendingTxPolicy: emergencyPolicy,
          confirmedSensitive: true,
        },
        { headers }
      );
      onFeedback({ text: res.data?.message || 'Emergency Kill Switch updated.', type: 'success' });
      setEmergencyModalOpen(false);
      notifyGlobalFeatureUpdate();
      onRefresh();
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to update Emergency Kill Switch.'), type: 'error' });
    } finally {
      setSubmittingEmergency(false);
    }
  };

  const handleRegisterDynamicFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = customKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!cleanKey || !customLabel.trim()) {
      onFeedback({ text: 'Feature Key and Display Label are required.', type: 'error' });
      return;
    }
    setSubmittingToggle(true);
    try {
      const headers = local2FaCode.trim() ? { 'x-admin-2fa': local2FaCode.trim() } : {};
      const parsedRoutes = customRoutes
        .split(',')
        .map((r) => r.trim())
        .filter((r) => r.startsWith('/'));
      const res = await api.post(
        '/admin/feature-controls/toggle',
        {
          featureKey: cleanKey,
          status: customStatus,
          enabled: customStatus === 'ENABLED',
          reason: customReason.trim() || 'Registered dynamic platform feature',
          confirmedSensitive: true,
          customMeta: {
            label: customLabel.trim(),
            category: customCategory,
            parentKey: customParentKey || null,
            routes: parsedRoutes,
            description: customDescription.trim() || 'Dynamically registered platform module.',
            isSensitive: true,
          },
        },
        { headers }
      );
      onFeedback({ text: res.data?.message || `Registered ${cleanKey}.`, type: 'success' });
      setCustomModalOpen(false);
      setCustomKey('');
      setCustomLabel('');
      setCustomParentKey('');
      setCustomRoutes('');
      setCustomDescription('');
      notifyGlobalFeatureUpdate();
      onRefresh();
    } catch (err: any) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to register dynamic feature.'), type: 'error' });
    } finally {
      setSubmittingToggle(false);
    }
  };

  const handleExportAuditCsv = () => {
    const headers = [
      'Timestamp',
      'Audit ID',
      'Admin Name',
      'Admin Email',
      'IP Address',
      'Feature Key',
      'Feature Label',
      'Previous Status',
      'New Status',
      'Source',
      'Incident Ref',
      'Reason',
      'Scheduled End',
      'Auto Enable',
    ];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredHistory.map((h) => [
      h.timestamp,
      h.id,
      h.adminName,
      h.adminEmail,
      h.ipAddress || '',
      h.featureKey,
      h.featureLabel,
      h.previousStatus,
      h.newStatus,
      h.source,
      h.incidentRef || '',
      h.reason,
      h.scheduledEndAt || '',
      h.autoEnable ? 'YES' : 'NO',
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `avora-feature-control-audit-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* 1. MASTER HEADER & EMERGENCY KILL SWITCH COMMAND BAR */}
      <div
        className={`p-6 rounded-3xl border shadow-xl transition-all ${
          emergency.active
            ? 'bg-gradient-to-r from-rose-950 via-rose-950/90 to-slate-950 border-rose-500/60'
            : 'bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border-slate-800'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {emergency.active ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider font-mono animate-pulse">
                  <Siren className="w-3.5 h-3.5" />
                  EMERGENCY KILL SWITCH ACTIVE
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase tracking-wider font-mono">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Master Control Layer • Normal Operations
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-slate-300 text-[10px] font-mono font-bold">
                Dynamic Hierarchy + Backend Enforcement + Immutable Audit
              </span>
            </div>
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <Power className="w-5 h-5 text-rose-400" />
              <span>Master Feature Control Center &amp; Emergency Kill Switch</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl">
              Single centralized control plane governing OTC, P2P, Trading, Deposits, Withdrawals, Payment Rails (UPI/Card/Crypto), FD, Startup Investments, Dealflow, Wallet Services, and dynamic future modules. Disabling any parent module immediately hides frontend UI, blocks direct URLs, enforces backend API guards, and logs immutable audit trails.
            </p>
            {emergency.active && (
              <div className="pt-1 text-xs text-rose-200 space-y-0.5">
                <div>
                  <strong>Suspended Groups:</strong>{' '}
                  <span className="font-mono">{(emergency.affectedGroups || []).join(', ')}</span>
                </div>
                {emergency.reason && (
                  <div>
                    <strong>Incident Reason:</strong> {emergency.reason}
                    {emergency.incidentRef ? ` (Ref: ${emergency.incidentRef})` : ''}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEmergencyTargetActive(!emergency.active);
                setSelectedEmergencyGroups(
                  emergency.active && emergency.affectedGroups?.length
                    ? emergency.affectedGroups
                    : ['DEPOSITS', 'WITHDRAWALS', 'P2P', 'OTC', 'TRADING']
                );
                setEmergencyReason(
                  emergency.active
                    ? 'Security incident resolved and verified — deactivating Emergency Kill Switch'
                    : ''
                );
                setEmergencyNote('');
                setEmergencyIncidentRef(emergency.incidentRef || '');
                setEmergencyDuration('');
                setEmergencyPolicy(emergency.pendingTxPolicy || 'ALLOW_COMPLETION');
                setEmergencyConfirmed(false);
                setEmergencyModalOpen(true);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer transition-all shadow-lg ${
                emergency.active
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
                  : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
              }`}
            >
              <Siren className="w-4 h-4" />
              <span>{emergency.active ? 'Deactivate Emergency Mode' : 'Emergency Kill Switch'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomModalOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register Module</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. LIVE KPI SUMMARY STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Total Switches</p>
          <p className="text-2xl font-black text-white font-mono mt-1">{summary.totalFeatures}</p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 font-mono">Enabled</p>
          <p className="text-2xl font-black text-emerald-300 font-mono mt-1">{summary.enabledCount}</p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400 font-mono">Offline / Paused</p>
          <p className="text-2xl font-black text-rose-300 font-mono mt-1">{summary.disabledCount}</p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400 font-mono">Maintenance</p>
          <p className="text-2xl font-black text-amber-300 font-mono mt-1">{summary.maintenanceCount ?? 0}</p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400 font-mono">Scheduled</p>
          <p className="text-2xl font-black text-sky-300 font-mono mt-1">{summary.scheduledCount ?? 0}</p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 font-mono">Audit Entries</p>
          <p className="text-2xl font-black text-indigo-300 font-mono mt-1">{history.length}</p>
        </div>
      </div>

      {/* 3. CATEGORY NAVIGATION PILLS */}
      <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-slate-900 border border-slate-800">
        {(
          [
            { id: 'CORE_MODULES', label: 'Core Modules & Hierarchy', icon: Layers },
            { id: 'SUB_FEATURES', label: 'Sub-Features', icon: GitBranch },
            { id: 'PAYMENT_GATEWAYS', label: 'Payment Rails (UPI/Card/Crypto)', icon: CreditCard },
            { id: 'CURRENCIES', label: 'Currencies', icon: Coins },
            { id: 'BLOCKCHAIN_NETWORKS', label: 'Networks', icon: Cpu },
            { id: 'TRADING_PAIRS', label: 'Trading Pairs', icon: ArrowLeftRight },
            { id: 'REGIONAL_CONTROLS', label: 'Regional Controls', icon: Globe },
            { id: 'ALL', label: 'All Switches', icon: Power },
            { id: 'AUDIT_LOG', label: `Immutable Audit Log (${history.length})`, icon: FileText },
          ] as Array<{ id: CategoryFilter; label: string; icon: any }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = categoryFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 4A. FEATURE CONTROLS GRID / HIERARCHICAL LIST */}
      {categoryFilter !== 'AUDIT_LOG' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search feature key, module name, parent key, or reason..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'ENABLED', label: 'Enabled' },
                  { id: 'OFFLINE', label: 'Offline / Suspended' },
                  { id: 'SCHEDULED', label: 'Scheduled' },
                  { id: 'SENSITIVE', label: 'Sensitive (2FA)' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                    statusFilter === st.id
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {featuresPagination.pagedItems.length === 0 ? (
              <div className="p-10 rounded-3xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
                No feature switches match your filters.
              </div>
            ) : (
              featuresPagination.pagedItems.map((feat) => {
                const effStatus: FeatureStatus = feat.effectiveStatus || (feat.enabled ? 'ENABLED' : 'DISABLED');
                const meta = STATUS_META[effStatus] || STATUS_META.DISABLED;
                const catMeta = CATEGORY_META[feat.category] || CATEGORY_META.CORE_MODULES;
                const childItems = childrenByParent[feat.key] || [];
                const isExpanded = Boolean(expandedParents[feat.key]);

                return (
                  <div
                    key={feat.key}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                      feat.effectiveEnabled
                        ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                        : 'bg-rose-950/20 border-rose-500/35'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-black font-mono uppercase ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-sky-300 font-bold">
                            {feat.key}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${catMeta.badgeClass}`}
                          >
                            {catMeta.label}
                          </span>
                          {feat.isSensitive && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px] font-black uppercase">
                              <Lock className="w-2.5 h-2.5" />
                              Sensitive / 2FA
                            </span>
                          )}
                          {feat.parentKey && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-mono">
                              <GitBranch className="w-3 h-3 text-sky-400" />
                              Parent: {feat.parentKey}
                            </span>
                          )}
                          {feat.inheritedFromParent && (
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/40 text-[10px] font-bold">
                              Auto-Disabled via {feat.inheritedFromParent}
                            </span>
                          )}
                          {feat.blockedByEmergency && (
                            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase">
                              Emergency Suspended
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-black text-white">{feat.label}</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">{feat.description}</p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-400">
                          {feat.reason && (
                            <span className="text-amber-300">
                              <strong>Reason:</strong> {feat.reason}
                            </span>
                          )}
                          {feat.scheduledEndAt && (
                            <span className="inline-flex items-center gap-1 text-sky-300 font-mono">
                              <Clock className="w-3 h-3" />
                              {feat.autoEnable ? 'Auto-enables' : 'Ends'}: {new Date(feat.scheduledEndAt).toLocaleString()}
                            </span>
                          )}
                          {feat.pendingTxPolicy && (
                            <span className="font-mono text-[10px] text-slate-500">
                              Pending TX Policy: <strong className="text-slate-300">{feat.pendingTxPolicy}</strong>
                            </span>
                          )}
                          {feat.updatedAt && (
                            <span className="text-[10px] text-slate-500">
                              Updated {new Date(feat.updatedAt).toLocaleString()}
                              {feat.updatedByAdminName ? ` by ${feat.updatedByAdminName}` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {childItems.length > 0 && categoryFilter !== 'SUB_FEATURES' && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedParents((prev) => ({ ...prev, [feat.key]: !prev[feat.key] }))
                            }
                            className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                            <span>{childItems.length} Sub-Features</span>
                          </button>
                        )}

                        {feat.effectiveEnabled ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openConfigModal(feat, 'MAINTENANCE')}
                              className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              <span>Maintenance</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openConfigModal(feat, 'DISABLED')}
                              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>Disable</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openConfigModal(feat, feat.status)}
                              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                            >
                              Schedule / Status
                            </button>
                            <button
                              type="button"
                              onClick={() => openConfigModal(feat, 'ENABLED')}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Safe Restore</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Expanded Hierarchical Child Sub-Features */}
                    {isExpanded && childItems.length > 0 && categoryFilter !== 'SUB_FEATURES' && (
                      <div className="mt-4 pt-3 border-t border-slate-800 pl-4 space-y-2">
                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 font-mono flex items-center gap-1.5">
                          <GitBranch className="w-3 h-3 text-sky-400" />
                          <span>Dependent Sub-Features under {feat.label}</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {childItems.map((child) => {
                            const cStatus: FeatureStatus =
                              child.effectiveStatus || (child.enabled ? 'ENABLED' : 'DISABLED');
                            const cMeta = STATUS_META[cStatus] || STATUS_META.DISABLED;
                            return (
                              <div
                                key={child.key}
                                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                                  child.effectiveEnabled
                                    ? 'bg-slate-950/80 border-slate-800'
                                    : 'bg-rose-950/25 border-rose-500/35'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`px-1.5 py-0.5 rounded border text-[9px] font-black font-mono uppercase ${cMeta.badgeClass}`}
                                    >
                                      {cMeta.label}
                                    </span>
                                    <span className="font-mono text-[10px] text-sky-300">{child.key}</span>
                                  </div>
                                  <p className="text-xs font-bold text-white truncate mt-1">{child.label}</p>
                                  <p className="text-[10px] text-slate-400 truncate">{child.description}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openConfigModal(child, child.effectiveEnabled ? 'DISABLED' : 'ENABLED')
                                  }
                                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black shrink-0 cursor-pointer ${
                                    child.effectiveEnabled
                                      ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/35'
                                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                  }`}
                                >
                                  {child.effectiveEnabled ? 'Control' : 'Restore'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <PaginationControls
            pagination={featuresPagination}
            pageSizeOptions={[15, 20, 50]}
            itemLabel="feature controls"
            theme="dark"
          />
        </div>
      ) : (
        /* 4B. IMMUTABLE FEATURE CONTROL AUDIT LOG */
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search admin, feature, reason, IP address, or incident ref..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500"
                />
              </div>
              <select
                value={historySourceFilter}
                onChange={(e) => setHistorySourceFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200"
              >
                <option value="ALL">All Sources</option>
                <option value="MANUAL">Manual Admin Action</option>
                <option value="SCHEDULED">Scheduled Window</option>
                <option value="AUTO_RESTORE">Auto-Restore</option>
                <option value="EMERGENCY_KILL_SWITCH">Emergency Kill Switch</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportAuditCsv}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export Immutable Audit CSV</span>
            </button>
          </div>

          <div className="rounded-3xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950/80 border-b border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400 font-mono">
                    <th className="py-3.5 px-4">Timestamp</th>
                    <th className="py-3.5 px-4">Admin &amp; IP</th>
                    <th className="py-3.5 px-4">Feature</th>
                    <th className="py-3.5 px-4">Transition</th>
                    <th className="py-3.5 px-4">Source / Incident</th>
                    <th className="py-3.5 px-4">Reason &amp; Schedule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {historyPagination.pagedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No feature control audit entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    historyPagination.pagedItems.map((h: any) => (
                      <tr key={h.id} className="hover:bg-slate-800/40 align-top">
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-300">
                          {new Date(h.timestamp).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{h.adminName}</div>
                          <div className="text-[10px] text-slate-400">{h.adminEmail}</div>
                          {h.ipAddress && (
                            <div className="text-[10px] font-mono text-slate-500">IP: {h.ipAddress}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{h.featureLabel}</div>
                          <div className="font-mono text-[10px] text-sky-300">{h.featureKey}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px]">
                          <span className="text-slate-400">{h.previousStatus}</span>
                          <span className="mx-1.5 text-slate-600">→</span>
                          <span
                            className={`px-1.5 py-0.5 rounded font-black ${
                              h.newStatus === 'ENABLED'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {h.newStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[10px] font-bold">
                            {h.source}
                          </span>
                          {h.incidentRef && (
                            <div className="mt-1 font-mono text-[10px] text-amber-300">Ref: {h.incidentRef}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <p className="text-slate-200">{h.reason}</p>
                          {h.internalNote && (
                            <p className="text-[10px] text-slate-400 mt-0.5">Note: {h.internalNote}</p>
                          )}
                          {h.scheduledEndAt && (
                            <p className="text-[10px] font-mono text-sky-300 mt-0.5">
                              Scheduled End: {new Date(h.scheduledEndAt).toLocaleString()} (Auto-Enable:{' '}
                              {h.autoEnable ? 'Yes' : 'No'})
                            </p>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="p-4 border-t border-slate-800 bg-slate-950/60">
              <PaginationControls
                pagination={historyPagination}
                pageSizeOptions={[25, 50, 100]}
                itemLabel="audit records"
                theme="dark"
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. FEATURE STATUS / SCHEDULING / SAFE RESTORATION MODAL */}
      {configModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfigModal(null)}
        >
          <form
            onSubmit={handleSubmitFeatureChange}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-400 font-mono">
                  Master Feature Control • {configModal.feature.key}
                </p>
                <h3 className="text-lg font-black text-white mt-0.5">{configModal.feature.label}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{configModal.feature.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfigModal(null)}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target Master Status Selector */}
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-300 font-mono">
                Target Master Status
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(['ENABLED', 'DISABLED', 'MAINTENANCE', 'RESTRICTED', 'TEMPORARILY_SUSPENDED'] as FeatureStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleTargetStatusChange(st)}
                      className={`px-2.5 py-2 rounded-xl border text-[10px] font-black font-mono uppercase cursor-pointer transition-all ${
                        targetStatus === st
                          ? STATUS_META[st].badgeClass + ' ring-2 ring-white/25'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {STATUS_META[st].label}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Safe Restoration Pre-Flight Health & Readiness Validation */}
            {targetStatus === 'ENABLED' && !configModal.feature.effectiveEnabled && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-black text-emerald-300">
                    <Activity className="w-4 h-4" />
                    <span>Safe Restoration Pre-Flight Validation</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => runPrecheck(configModal.feature.key)}
                    className="text-[11px] font-bold text-sky-400 hover:underline cursor-pointer"
                  >
                    Re-run Checks
                  </button>
                </div>

                {precheckLoading ? (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                    <span>Validating DB health, ledger balance consistency, pending queues, KYC &amp; rails...</span>
                  </div>
                ) : precheckResult ? (
                  <div className="space-y-2">
                    {precheckResult.checks.map((chk: any) => (
                      <div
                        key={chk.id}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                      >
                        {chk.status === 'PASS' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : chk.status === 'WARN' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-bold text-white">{chk.label}</div>
                          <div className="text-[11px] text-slate-400">{chk.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            )}

            {/* Temporary Disable / Scheduled Enable Options */}
            {targetStatus !== 'ENABLED' && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-400 font-mono flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Temporary Disable / Scheduled Auto-Enable &amp; Pending TX Policy</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: 'Manual Reactivation', mins: '' },
                    { label: '30 min', mins: '30' },
                    { label: '1 hour', mins: '60' },
                    { label: '2 hours', mins: '120' },
                    { label: '6 hours', mins: '360' },
                    { label: '24 hours', mins: '1440' },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setDurationMinutes(opt.mins);
                        setAutoEnable(Boolean(opt.mins));
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                        durationMinutes === opt.mins
                          ? 'bg-sky-600 text-white border-sky-500'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                      Scheduled Start (Optional — blank = Immediately)
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduledStartAt}
                      onChange={(e) => setScheduledStartAt(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                      Scheduled End Time (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduledEndAt}
                      onChange={(e) => {
                        setScheduledEndAt(e.target.value);
                        if (e.target.value) setAutoEnable(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoEnable}
                      onChange={(e) => setAutoEnable(e.target.checked)}
                      className="rounded border-slate-600"
                    />
                    <span>Auto-enable feature when end time is reached</span>
                  </label>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                      Existing Pending Transactions Policy
                    </label>
                    <select
                      value={pendingTxPolicy}
                      onChange={(e) => setPendingTxPolicy(e.target.value as PendingTxPolicy)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                    >
                      <option value="ALLOW_COMPLETION">Allow existing pending orders/escrows to finish</option>
                      <option value="ADMIN_ONLY">Freeze user actions (Admin settlement only)</option>
                      <option value="BLOCK_ALL">Hard Freeze (Block all in-flight settlements)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Reason, Internal Note, Incident Ref */}
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-300 font-mono block mb-1.5">
                  Mandatory Reason (Recorded in Immutable Audit Log) *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(targetStatus === 'ENABLED' ? QUICK_ENABLE_REASONS : QUICK_DISABLE_REASONS).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setReasonInput(r)}
                      className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 cursor-pointer"
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  required
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="Enter clear operational, compliance, or security reason..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 block mb-1">
                    Internal Admin Note (Private — never shown to clients)
                  </label>
                  <input
                    type="text"
                    value={internalNoteInput}
                    onChange={(e) => setInternalNoteInput(e.target.value)}
                    placeholder="Optional internal note..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 block mb-1">
                    Incident / Ticket Reference ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={incidentRefInput}
                    onChange={(e) => setIncidentRefInput(e.target.value)}
                    placeholder="e.g. INC-2026-1129"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="text-[10px] font-bold text-amber-300 block mb-1">
                    Admin 2FA Code (Required if 2FA enabled on your account)
                  </label>
                  <input
                    type="text"
                    value={local2FaCode}
                    onChange={(e) => setLocal2FaCode(e.target.value)}
                    placeholder="6-digit TOTP code"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-amber-500/40 text-xs text-white font-mono"
                  />
                </div>

                {configModal.feature.isSensitive && (
                  <label className="flex items-start gap-2 text-xs text-rose-200 cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={confirmedSensitive}
                      onChange={(e) => setConfirmedSensitive(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>I confirm this sensitive control change and authorize immediate enforcement.</span>
                  </label>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setConfigModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingToggle}
                className={`px-5 py-2 rounded-xl text-white text-xs font-black flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                  targetStatus === 'ENABLED'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {submittingToggle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Apply Status: {STATUS_META[targetStatus].label}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. EMERGENCY PLATFORM-WIDE KILL SWITCH MODAL */}
      {emergencyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEmergencyModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitEmergencySwitch}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-950 border border-rose-500/50 shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-rose-400 text-[11px] font-black uppercase tracking-wider font-mono">
                  <Siren className="w-4 h-4" />
                  <span>Emergency Platform-Wide Control</span>
                </div>
                <h3 className="text-lg font-black text-white mt-1">
                  {emergencyTargetActive
                    ? 'Activate Selective Emergency Suspension'
                    : 'Deactivate Emergency Kill Switch & Restore Normal Operations'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {emergencyTargetActive
                    ? 'Public website, login, status info, existing balances, and support remain intact while selected transaction-generating modules are immediately suspended.'
                    : 'Removes the emergency override and returns platform modules to their configured Master Feature Control states.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmergencyModalOpen(false)}
                className="p-2 rounded-xl bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {emergencyTargetActive && (
              <div className="space-y-2.5">
                <label className="text-[11px] font-black uppercase tracking-wider text-rose-300 font-mono">
                  Select Operational Module Groups to Suspend Immediately
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EMERGENCY_GROUP_ORDER.map((gKey) => {
                    const gDef = emergencyGroups[gKey] || { label: gKey, description: '' };
                    const checked = selectedEmergencyGroups.includes(gKey);
                    return (
                      <label
                        key={gKey}
                        className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 transition-all ${
                          checked
                            ? 'bg-rose-950/40 border-rose-500/60 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedEmergencyGroups((prev) =>
                              prev.includes(gKey) ? prev.filter((x) => x !== gKey) : [...prev, gKey]
                            )
                          }
                          className="mt-1"
                        />
                        <div className="text-xs">
                          <div className="font-black">{gDef.label}</div>
                          <div className="text-[10px] text-slate-400">{gDef.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">
                  Incident Reference ID
                </label>
                <input
                  type="text"
                  value={emergencyIncidentRef}
                  onChange={(e) => setEmergencyIncidentRef(e.target.value)}
                  placeholder="e.g. SEC-INC-2026-01"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              {emergencyTargetActive && (
                <div>
                  <label className="text-[10px] font-bold text-slate-400 block mb-1">
                    Auto-Deactivate After (Minutes — Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={emergencyDuration}
                    onChange={(e) => setEmergencyDuration(e.target.value)}
                    placeholder="Blank = Manual reactivation"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                  />
                </div>
              )}
            </div>

            {emergencyTargetActive && (
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">
                  Pending Transactions Handling Policy During Emergency
                </label>
                <select
                  value={emergencyPolicy}
                  onChange={(e) => setEmergencyPolicy(e.target.value as PendingTxPolicy)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  <option value="ALLOW_COMPLETION">Allow existing pending escrows/orders to complete safely</option>
                  <option value="ADMIN_ONLY">Freeze user actions — Admin-only resolution</option>
                  <option value="BLOCK_ALL">Full Containment Freeze — Block all settlements</option>
                </select>
              </div>
            )}

            <div>
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-300 font-mono block mb-1">
                Mandatory Audit Reason *
              </label>
              <textarea
                rows={2}
                required
                value={emergencyReason}
                onChange={(e) => setEmergencyReason(e.target.value)}
                placeholder="Describe security incident, infrastructure issue, or restoration confirmation..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="text-[10px] font-bold text-amber-300 block mb-1">
                  Admin 2FA Step-Up Code
                </label>
                <input
                  type="text"
                  value={local2FaCode}
                  onChange={(e) => setLocal2FaCode(e.target.value)}
                  placeholder="6-digit TOTP code"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-amber-500/40 text-xs text-white font-mono"
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-rose-200 cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={emergencyConfirmed}
                  onChange={(e) => setEmergencyConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I authorize this Emergency Platform Control action (non-destructive; all user data &amp; audit logs preserved).
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEmergencyModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingEmergency}
                className={`px-5 py-2.5 rounded-xl text-white text-xs font-black flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                  emergencyTargetActive
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {submittingEmergency && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {emergencyTargetActive ? 'ACTIVATE EMERGENCY KILL SWITCH' : 'DEACTIVATE EMERGENCY MODE'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 7. REGISTER DYNAMIC FUTURE MODULE MODAL */}
      {customModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCustomModalOpen(false)}
        >
          <form
            onSubmit={handleRegisterDynamicFeature}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-black text-white">Register Dynamic Platform Feature</h3>
                <p className="text-xs text-slate-400">
                  Add any new module or sub-feature dynamically without hard-coded switches.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Feature Key *</label>
                <input
                  type="text"
                  required
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value)}
                  placeholder="e.g. STAKING_VAULTS"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Display Label *</label>
                <input
                  type="text"
                  required
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="e.g. Crypto Staking Vaults"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Category</label>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  <option value="CORE_MODULES">Core Platform Module</option>
                  <option value="SUB_FEATURES">Sub-Feature Control</option>
                  <option value="PAYMENT_GATEWAYS">Payment Gateway / Rail</option>
                  <option value="CURRENCIES">Currency / Asset</option>
                  <option value="BLOCKCHAIN_NETWORKS">Blockchain Network</option>
                  <option value="TRADING_PAIRS">Trading Pair</option>
                  <option value="REGIONAL_CONTROLS">Regional Control</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Parent Module (Optional)</label>
                <select
                  value={customParentKey}
                  onChange={(e) => setCustomParentKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  <option value="">None (Top-Level Module)</option>
                  {parentCandidates.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label} ({p.key})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">
                  Frontend Routes (Optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={customRoutes}
                  onChange={(e) => setCustomRoutes(e.target.value)}
                  placeholder="/staking, /vaults"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Initial Status</label>
                <select
                  value={customStatus}
                  onChange={(e) => setCustomStatus(e.target.value as FeatureStatus)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  <option value="ENABLED">ENABLED</option>
                  <option value="DISABLED">DISABLED</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="RESTRICTED">RESTRICTED</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">Description</label>
              <textarea
                rows={2}
                value={customDescription}
                onChange={(e) => setCustomDescription(e.target.value)}
                placeholder="Describe what this module controls..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">Audit Reason</label>
              <input
                type="text"
                required
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingToggle}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                Register Module
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
