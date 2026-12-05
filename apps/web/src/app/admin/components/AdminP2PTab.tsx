'use client';

import React, { useState, useEffect } from 'react';
import { useScrollToTopOnChange } from '../../../lib/scrollUtils';
import {
  TrendingUp,
  Search,
  RefreshCw,
  AlertTriangle,
  Clock,
  Loader2,
  X,
  ExternalLink,
  Scale,
  Snowflake,
  MessageSquare,
  FileCheck,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  CheckCircle2,
  FileText,
  Zap,
  XCircle,
  Coins,
  DollarSign,
  Lock,
  Globe,
  Plus,
  Trash2,
  Save,
  Check,
  Upload,
  Send,
  Sparkles,
  Paperclip,
} from 'lucide-react';
import { api, extractErrorMessage, resolveMediaUrl } from '../../../lib/api';
import PaginationControls, { usePagination } from '../../../components/PaginationControls';
import CredibilityBadge from '../../../components/CredibilityBadge';
import AdminCredibilityModal from '../../../components/admin/AdminCredibilityModal';
import AdminPlatformRiskLimitsCard from '../../../components/admin/AdminPlatformRiskLimitsCard';
import ListingDateFilterAndExport from '../../../components/ListingDateFilterAndExport';
import { useDateRangeFilter } from '../../../lib/useDateRangeFilter';
import { exportToCsv, exportToJson, printReportTable } from '../../../lib/exportUtils';

interface P2PTabProps {
  orders: any[];
  ordersLoading: boolean;
  admin2FaCode?: string;
  onRefresh: () => void;
  onFeedback: (feedback: { text: string; type: 'success' | 'error' } | null) => void;
  onOpenAssignMerchant?: () => void;
}

const FIAT_SYMBOLS: Record<string, string> = {
  INR: '₹',
  EUR: '€',
  GEL: '₾',
  GBP: '£',
  AED: 'AED ',
  LKR: 'Rs ',
  USD: '$',
};

function formatFiatAmount(amount: string | number, currency?: string): string {
  const cur = (currency || 'USD').toUpperCase();
  const val = parseFloat(String(amount || '0')) || 0;
  const formatted = val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sym = FIAT_SYMBOLS[cur];
  if (sym) {
    return sym.endsWith(' ') ? `${formatted} ${cur}` : `${sym}${formatted} ${cur}`;
  }
  return `${formatted} ${cur}`;
}

function formatCryptoDisplay(amount: string | number, cryptoCurrency?: string): string {
  const cur = (cryptoCurrency || 'USDT').toUpperCase();
  const num = parseFloat(String(amount || '0')) || 0;
  const maxDecimals = cur === 'USDT' || cur === 'USDC' ? 4 : 6;
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: maxDecimals });
}

function isPdfAttachment(url?: string | null): boolean {
  return Boolean(url && url.toLowerCase().split('?')[0].endsWith('.pdf'));
}

function formatCountdownMs(deadlineIso?: string | null, nowMs?: number): { label: string; isOverdue: boolean } | null {
  if (!deadlineIso) return null;
  const diff = new Date(deadlineIso).getTime() - (nowMs || Date.now());
  if (diff <= 0) {
    const overMins = Math.floor(Math.abs(diff) / 60000);
    return { label: `SLA Overdue by ${overMins}m`, isOverdue: true };
  }
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return {
    label: hrs > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m remaining` : `${mins}m ${String(secs).padStart(2, '0')}s remaining`,
    isOverdue: false,
  };
}

export default function AdminP2PTab({
  orders,
  ordersLoading,
  admin2FaCode,
  onRefresh,
  onFeedback,
  onOpenAssignMerchant,
}: P2PTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Dispute / Intervention Modal
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [resolution, setResolution] = useState<'RELEASE_TO_BUYER' | 'REFUND_TO_SELLER'>('RELEASE_TO_BUYER');
  const [resolveReason, setResolveReason] = useState('');
  const [modal2FaCode, setModal2FaCode] = useState('');
  const [resolving, setResolving] = useState(false);
  const [freezingId, setFreezingId] = useState<string | null>(null);
  const [fulfillingId, setFulfillingId] = useState<string | null>(null);
  const [priorityInrOnly, setPriorityInrOnly] = useState(false);

  // Proof / Document Preview Modal
  const [proofModalUrl, setProofModalUrl] = useState<string | null>(null);
  const [proofModalRawUrl, setProofModalRawUrl] = useState<string | null>(null);
  const [proofModalTitle, setProofModalTitle] = useState<string>('Uploaded Payment Proof Receipt');
  const [proofModalApp, setProofModalApp] = useState<any | null>(null);
  const [proofModalDocIdx, setProofModalDocIdx] = useState<number | null>(null);
  const [proofModalOrder, setProofModalOrder] = useState<any | null>(null);
  const [proofLoadError, setProofLoadError] = useState<boolean>(false);
  const [uploadingReplacement, setUploadingReplacement] = useState<boolean>(false);
  const [requestingReupload, setRequestingReupload] = useState<boolean>(false);
  const [credibilityModalUser, setCredibilityModalUser] = useState<any | null>(null);
  const [reuploadPromptOpen, setReuploadPromptOpen] = useState<boolean>(false);
  const [reuploadReason, setReuploadReason] = useState<string>('');
  const replacementInputRef = React.useRef<HTMLInputElement>(null);

  // Admin Live P2P Order Chat Modal (Direct 2-way messaging with Buyer & Seller for UPI/Bank/Payment details)
  const [chatModalOrder, setChatModalOrder] = useState<any | null>(null);
  const [chatModalMeta, setChatModalMeta] = useState<any | null>(null);
  const [chatModalMessages, setChatModalMessages] = useState<any[]>([]);
  const [chatModalLoading, setChatModalLoading] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatUploading, setChatUploading] = useState(false);
  const [chatTargetParty, setChatTargetParty] = useState<'ALL' | 'BUYER' | 'SELLER'>('ALL');
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = React.useRef<HTMLDivElement>(null);
  const chatFileInputRef = React.useRef<HTMLInputElement>(null);
  const lastAdminChatMsgCountRef = React.useRef<number>(0);

  const fetchAdminOrderChat = async (orderId: string, showSpinner = false) => {
    try {
      if (showSpinner) setChatModalLoading(true);
      const res = await api.get(`/admin/p2p/orders/${orderId}/messages`);
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setChatModalMeta(d);
        setChatModalMessages(Array.isArray(d.messages) ? d.messages : []);
      }
    } catch (err: any) {
      if (showSpinner) {
        setChatError(extractErrorMessage(err, 'Failed to load P2P order chat.'));
      }
    } finally {
      if (showSpinner) setChatModalLoading(false);
    }
  };

  const handleOpenAdminOrderChat = (order: any) => {
    setChatError(null);
    setChatInput('');
    setChatModalOrder(order);
    setChatModalMeta(null);
    setChatModalMessages(Array.isArray(order.messages) ? order.messages : []);
    lastAdminChatMsgCountRef.current = 0;

    // Default target cleanly to the non-treasury human party on Priority Desk orders
    const buyerIsTreasury = String(order.buyer?.email || '').toLowerCase() === 'treasury@avorabank.com';
    const sellerIsTreasury = String(order.seller?.email || '').toLowerCase() === 'treasury@avorabank.com';
    if (buyerIsTreasury && !sellerIsTreasury) {
      setChatTargetParty('SELLER');
    } else if (sellerIsTreasury && !buyerIsTreasury) {
      setChatTargetParty('BUYER');
    } else {
      setChatTargetParty('ALL');
    }

    fetchAdminOrderChat(order.id, true);
  };

  useEffect(() => {
    if (!chatModalOrder?.id) return;
    const poll = setInterval(() => {
      fetchAdminOrderChat(chatModalOrder.id, false);
    }, 4000);
    return () => clearInterval(poll);
  }, [chatModalOrder?.id]);

  useEffect(() => {
    if (chatModalMessages.length > lastAdminChatMsgCountRef.current) {
      lastAdminChatMsgCountRef.current = chatModalMessages.length;
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    }
  }, [chatModalMessages]);

  const handleSendAdminChatMessage = async (e?: React.FormEvent, presetText?: string) => {
    if (e) e.preventDefault();
    if (!chatModalOrder) return;
    const textToSend = (presetText !== undefined ? presetText : chatInput).trim();
    if (!textToSend) return;

    setChatSending(true);
    setChatError(null);
    try {
      const res = await api.post(`/admin/p2p/orders/${chatModalOrder.id}/messages`, {
        message: textToSend,
        targetParty: chatTargetParty,
      });
      if (res.data?.success && res.data?.data) {
        setChatModalMessages((prev) => [...prev, res.data.data]);
        if (presetText === undefined) setChatInput('');
        onRefresh();
      }
    } catch (err: any) {
      setChatError(extractErrorMessage(err, 'Failed to send message.'));
    } finally {
      setChatSending(false);
    }
  };

  const handleUploadAdminChatAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !chatModalOrder) return;
    setChatUploading(true);
    setChatError(null);
    try {
      const fd = new FormData();
      fd.append('proof', file);
      const upRes = await api.post('/upload/document', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (upRes.data?.url) {
        const msgRes = await api.post(`/admin/p2p/orders/${chatModalOrder.id}/messages`, {
          message: `Uploaded payment / settlement receipt (${file.name})`,
          attachmentUrl: upRes.data.url,
          targetParty: chatTargetParty,
        });
        if (msgRes.data?.success && msgRes.data?.data) {
          setChatModalMessages((prev) => [...prev, msgRes.data.data]);
          onRefresh();
        }
      }
    } catch (err: any) {
      setChatError(extractErrorMessage(err, 'Failed to upload attachment.'));
    } finally {
      setChatUploading(false);
      if (chatFileInputRef.current) chatFileInputRef.current.value = '';
    }
  };

  const openDocumentPreview = (
    rawUrl: string,
    title = 'Uploaded Payment Proof Receipt',
    app?: any,
    docIdx?: number,
    order?: any
  ) => {
    const resolved = resolveMediaUrl(rawUrl);
    if (!resolved) return;
    setProofLoadError(false);
    setProofModalTitle(title);
    setProofModalUrl(resolved);
    setProofModalRawUrl(rawUrl);
    setProofModalApp(app || null);
    setProofModalDocIdx(docIdx !== undefined ? docIdx : null);
    setProofModalOrder(order || null);
    setReuploadPromptOpen(false);
    setReuploadReason('');
  };

  const handleUploadReplacement = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !proofModalApp) return;
    setUploadingReplacement(true);
    try {
      const fd = new FormData();
      fd.append('proof', file);
      const uploadRes = await api.post('/upload/document', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (uploadRes.data?.success && uploadRes.data?.url) {
        const newUrl = uploadRes.data.url;
        await api.patch(`/admin/p2p/applications/${proofModalApp.id}/documents`, {
          addUrl: newUrl,
          removeUrl: proofModalRawUrl || undefined,
        });

        // Update local state
        setApplications((prev) =>
          prev.map((a) => {
            if (a.id === proofModalApp.id) {
              const prevDocs = Array.isArray(a.documentUrls) ? a.documentUrls : [];
              const updated = prevDocs.map((u: string) => (u === proofModalRawUrl ? newUrl : u));
              if (!updated.includes(newUrl)) updated.push(newUrl);
              return { ...a, documentUrls: updated };
            }
            return a;
          })
        );
        if (reviewingApp && reviewingApp.id === proofModalApp.id) {
          const prevDocs = Array.isArray(reviewingApp.documentUrls) ? reviewingApp.documentUrls : [];
          const updated = prevDocs.map((u: string) => (u === proofModalRawUrl ? newUrl : u));
          if (!updated.includes(newUrl)) updated.push(newUrl);
          setReviewingApp({ ...reviewingApp, documentUrls: updated });
        }

        setProofModalRawUrl(newUrl);
        setProofModalUrl(resolveMediaUrl(newUrl));
        setProofLoadError(false);
        onFeedback({
          type: 'success',
          text: `Replacement document uploaded and permanently attached to application #${proofModalApp.applicationCode}!`,
        });
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to upload replacement document.'),
      });
    } finally {
      setUploadingReplacement(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRequestReupload = async () => {
    if (!proofModalApp) return;
    setRequestingReupload(true);
    try {
      await api.post(`/admin/p2p/applications/${proofModalApp.id}/request-reupload`, {
        reason: reuploadReason.trim() || 'Please re-upload clear supporting documentation or ID proof.',
      });
      setApplications((prev) =>
        prev.map((a) => (a.id === proofModalApp.id ? { ...a, status: 'REJECTED', reviewNotes: reuploadReason } : a))
      );
      if (reviewingApp && reviewingApp.id === proofModalApp.id) {
        setReviewingApp({ ...reviewingApp, status: 'REJECTED', reviewNotes: reuploadReason });
      }
      setProofModalUrl(null);
      setReuploadPromptOpen(false);
      onFeedback({
        type: 'success',
        text: `Requested re-upload from ${proofModalApp.user?.email || 'user'}. The applicant can now submit fresh documents.`,
      });
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to request document re-upload.'),
      });
    } finally {
      setRequestingReupload(false);
    }
  };

  const handleDirectUploadToApp = async (appId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('proof', file);
      const uploadRes = await api.post('/upload/document', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (uploadRes.data?.success && uploadRes.data?.url) {
        const newUrl = uploadRes.data.url;
        await api.patch(`/admin/p2p/applications/${appId}/documents`, {
          addUrl: newUrl,
        });
        setApplications((prev) =>
          prev.map((a) => {
            if (a.id === appId) {
              const prevDocs = Array.isArray(a.documentUrls) ? a.documentUrls : [];
              return { ...a, documentUrls: [...prevDocs, newUrl] };
            }
            return a;
          })
        );
        onFeedback({
          type: 'success',
          text: `Verified document uploaded and attached to application!`,
        });
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to upload document.'),
      });
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // P2P Onboarding Applications Compliance Queue
  const [p2pSubTab, setP2pSubTab] = useState<'orders' | 'applications' | 'corridors' | 'priority-desk'>('orders');
  useScrollToTopOnChange(p2pSubTab);
  const [priorityDesks, setPriorityDesks] = useState<any[]>([]);
  const [priorityTreasuryWallet, setPriorityTreasuryWallet] = useState<{ availableBalance: number; lockedPrincipal: number }>({
    availableBalance: 0,
    lockedPrincipal: 0,
  });
  const [priorityDeskLoading, setPriorityDeskLoading] = useState(false);
  const [priorityDeskSaving, setPriorityDeskSaving] = useState(false);
  const [selectedDeskCurrency, setSelectedDeskCurrency] = useState<string>('INR');
  const [deskBanner, setDeskBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deskForm, setDeskForm] = useState({
    enabled: true,
    pricingMode: 'MANUAL' as 'MANUAL' | 'AUTO_SPOT',
    buyPrice: '95.00',
    sellPrice: '92.50',
    buyAvailableUsdt: '1000',
    sellAvailableUsdt: '1000',
    minOrderUsdt: '50',
    maxOrderUsdt: '1000',
    paymentMethods: [] as string[],
    buyTerms: '',
    sellTerms: '',
  });
  const [applications, setApplications] = useState<any[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appStatusFilter, setAppStatusFilter] = useState('ALL');
  const [appSearch, setAppSearch] = useState('');
  const [reviewingApp, setReviewingApp] = useState<any | null>(null);
  const [appDecision, setAppDecision] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [appReviewNotes, setAppReviewNotes] = useState('');
  const [approveKycToo, setApproveKycToo] = useState(true);
  const [modalApp2FaCode, setModalApp2FaCode] = useState('');
  const [submittingAppReview, setSubmittingAppReview] = useState(false);

  // Market Corridors & Payment Rails State
  const [corridors, setCorridors] = useState<Array<{
    id: string;
    countryCode: string;
    countryName: string;
    flag: string;
    primaryCurrency: string;
    supportedCurrencies: string[];
    allowedPaymentMethods: string[];
    crossBorderAllowed: boolean;
    crossBorderCurrencies: string[];
    priorityDeskEnabled: boolean;
    enabled: boolean;
  }>>([]);
  const [corridorsLoading, setCorridorsLoading] = useState(false);
  const [corridorsSaving, setCorridorsSaving] = useState(false);
  const [newCurrencyInputs, setNewCurrencyInputs] = useState<Record<string, string>>({});
  const [newRailInputs, setNewRailInputs] = useState<Record<string, string>>({});
  const [showAddCorridorModal, setShowAddCorridorModal] = useState(false);
  const [addCorridorForm, setAddCorridorForm] = useState({
    id: '',
    countryCode: '',
    countryName: '',
    flag: '🌐',
    primaryCurrency: '',
    supportedCurrencies: '',
    allowedPaymentMethods: '',
    crossBorderAllowed: true,
    priorityDeskEnabled: false,
    enabled: true,
  });

  const fetchCorridors = async () => {
    setCorridorsLoading(true);
    try {
      const res = await api.get('/admin/p2p/corridors');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setCorridors(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load P2P corridors:', err);
    } finally {
      setCorridorsLoading(false);
    }
  };

  const handleSaveCorridors = async (updatedList = corridors) => {
    setCorridorsSaving(true);
    try {
      const res = await api.post('/admin/p2p/corridors', { corridors: updatedList });
      if (res.data?.success) {
        onFeedback({
          type: 'success',
          text: res.data.message || 'P2P Corridors and Payment Rails updated successfully.',
        });
        if (Array.isArray(res.data.data)) {
          setCorridors(res.data.data);
        }
      }
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to save P2P corridors configuration.'),
      });
    } finally {
      setCorridorsSaving(false);
    }
  };

  const handleToggleCorridorEnabled = (id: string) => {
    const next = corridors.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c));
    setCorridors(next);
  };

  const handleTogglePriorityDesk = (id: string) => {
    const next = corridors.map((c) => (c.id === id ? { ...c, priorityDeskEnabled: !c.priorityDeskEnabled } : c));
    setCorridors(next);
  };

  const handleToggleCrossBorder = (id: string) => {
    const next = corridors.map((c) => (c.id === id ? { ...c, crossBorderAllowed: !c.crossBorderAllowed } : c));
    setCorridors(next);
  };

  const handleAddCurrency = (id: string) => {
    const val = (newCurrencyInputs[id] || '').trim().toUpperCase();
    if (!val) return;
    const next = corridors.map((c) => {
      if (c.id === id) {
        const nextCurrencies = Array.from(new Set([...c.supportedCurrencies, val]));
        return { ...c, supportedCurrencies: nextCurrencies };
      }
      return c;
    });
    setCorridors(next);
    setNewCurrencyInputs((prev) => ({ ...prev, [id]: '' }));
  };

  const handleRemoveCurrency = (id: string, cur: string) => {
    const next = corridors.map((c) => {
      if (c.id === id) {
        if (cur === c.primaryCurrency) return c; // Cannot remove primary
        return { ...c, supportedCurrencies: c.supportedCurrencies.filter((item) => item !== cur) };
      }
      return c;
    });
    setCorridors(next);
  };

  const handleAddRail = (id: string) => {
    const val = (newRailInputs[id] || '').trim();
    if (!val) return;
    const next = corridors.map((c) => {
      if (c.id === id) {
        const nextRails = Array.from(new Set([...c.allowedPaymentMethods, val]));
        return { ...c, allowedPaymentMethods: nextRails };
      }
      return c;
    });
    setCorridors(next);
    setNewRailInputs((prev) => ({ ...prev, [id]: '' }));
  };

  const handleRemoveRail = (id: string, rail: string) => {
    const next = corridors.map((c) => {
      if (c.id === id) {
        return { ...c, allowedPaymentMethods: c.allowedPaymentMethods.filter((item) => item !== rail) };
      }
      return c;
    });
    setCorridors(next);
  };

  const handleCreateCorridor = () => {
    const countryCode = addCorridorForm.countryCode.trim().toUpperCase();
    const primary = addCorridorForm.primaryCurrency.trim().toUpperCase();
    if (!countryCode || !primary) {
      onFeedback({ type: 'error', text: 'Country code and primary currency are required.' });
      return;
    }
    const supCurs = Array.from(new Set([
      primary,
      ...addCorridorForm.supportedCurrencies.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
    ]));
    const rails = Array.from(new Set(
      addCorridorForm.allowedPaymentMethods.split(',').map((s) => s.trim()).filter(Boolean)
    ));

    const newCor: any = {
      id: addCorridorForm.id.trim() || countryCode.toLowerCase(),
      countryCode,
      countryName: addCorridorForm.countryName.trim() || countryCode,
      flag: addCorridorForm.flag.trim() || '🌐',
      primaryCurrency: primary,
      supportedCurrencies: supCurs,
      allowedPaymentMethods: rails.length > 0 ? rails : ['Bank Transfer'],
      crossBorderAllowed: addCorridorForm.crossBorderAllowed,
      crossBorderCurrencies: supCurs.filter((c) => c !== primary),
      priorityDeskEnabled: addCorridorForm.priorityDeskEnabled,
      enabled: addCorridorForm.enabled,
    };

    const next = [...corridors, newCor];
    setCorridors(next);
    setShowAddCorridorModal(false);
    setAddCorridorForm({
      id: '',
      countryCode: '',
      countryName: '',
      flag: '🌐',
      primaryCurrency: '',
      supportedCurrencies: '',
      allowedPaymentMethods: '',
      crossBorderAllowed: true,
      priorityDeskEnabled: false,
      enabled: true,
    });
    handleSaveCorridors(next);
  };

  const fetchApplications = async () => {
    setAppsLoading(true);
    try {
      const res = await api.get('/admin/p2p/applications?status=ALL');
      if (res.data?.success) {
        const list = Array.isArray(res.data.data) ? res.data.data : [];
        setApplications(list);
      }
    } catch (err) {
      console.error('Failed to load P2P onboarding applications:', err);
    } finally {
      setAppsLoading(false);
    }
  };

  const hydrateDeskForm = (desk: any) => {
    if (!desk) return;
    setDeskForm({
      enabled: Boolean(desk.enabled),
      pricingMode: desk.pricingMode === 'AUTO_SPOT' ? 'AUTO_SPOT' : 'MANUAL',
      buyPrice: String(desk.buyPrice ?? ''),
      sellPrice: String(desk.sellPrice ?? ''),
      buyAvailableUsdt: String(desk.buyAvailableUsdt ?? ''),
      sellAvailableUsdt: String(desk.sellAvailableUsdt ?? ''),
      minOrderUsdt: String(desk.minOrderUsdt ?? ''),
      maxOrderUsdt: String(desk.maxOrderUsdt ?? ''),
      paymentMethods: Array.isArray(desk.paymentMethods) ? desk.paymentMethods : [],
      buyTerms: desk.buyTerms || '',
      sellTerms: desk.sellTerms || '',
    });
  };

  const fetchPriorityDeskConfig = async (preferredCurrency?: string) => {
    setPriorityDeskLoading(true);
    try {
      const res = await api.get('/admin/p2p/priority-desk');
      if (res.data?.success && res.data?.data) {
        const list = Array.isArray(res.data.data.desks) ? res.data.data.desks : [];
        setPriorityDesks(list);
        if (res.data.data.treasuryUsdtWallet) {
          setPriorityTreasuryWallet(res.data.data.treasuryUsdtWallet);
        }
        const targetCur =
          preferredCurrency ||
          selectedDeskCurrency ||
          list.find((d: any) => d.corridorEnabled && d.priorityDeskEnabled)?.fiatCurrency ||
          list[0]?.fiatCurrency ||
          'INR';
        const match = list.find((d: any) => d.fiatCurrency === targetCur) || list[0];
        if (match) {
          setSelectedDeskCurrency(match.fiatCurrency);
          hydrateDeskForm(match);
        }
      }
    } catch (err) {
      console.error('Failed to load Priority P2P Desk config:', err);
    } finally {
      setPriorityDeskLoading(false);
    }
  };

  const handleSelectDeskCurrency = (fiatCur: string) => {
    setSelectedDeskCurrency(fiatCur);
    setDeskBanner(null);
    const match = priorityDesks.find((d) => d.fiatCurrency === fiatCur);
    if (match) hydrateDeskForm(match);
  };

  const handleSavePriorityDesk = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeskBanner(null);

    const buyPriceNum = parseFloat(deskForm.buyPrice);
    const sellPriceNum = parseFloat(deskForm.sellPrice);
    const buyAvailNum = parseFloat(deskForm.buyAvailableUsdt);
    const sellAvailNum = parseFloat(deskForm.sellAvailableUsdt);
    const minUsdtNum = parseFloat(deskForm.minOrderUsdt);
    const maxUsdtNum = parseFloat(deskForm.maxOrderUsdt);

    if (deskForm.pricingMode === 'MANUAL') {
      if (!Number.isFinite(buyPriceNum) || buyPriceNum <= 0) {
        setDeskBanner({ type: 'error', text: 'USDT Buy Price must be greater than 0.' });
        return;
      }
      if (!Number.isFinite(sellPriceNum) || sellPriceNum <= 0) {
        setDeskBanner({ type: 'error', text: 'USDT Sell Price must be greater than 0.' });
        return;
      }
    }
    if (!Number.isFinite(buyAvailNum) || buyAvailNum < 0 || !Number.isFinite(sellAvailNum) || sellAvailNum < 0) {
      setDeskBanner({ type: 'error', text: 'Available Buy & Sell liquidity balances must be 0 or greater.' });
      return;
    }
    if (!Number.isFinite(minUsdtNum) || minUsdtNum <= 0) {
      setDeskBanner({ type: 'error', text: 'Minimum Order (USDT) must be greater than 0.' });
      return;
    }
    if (!Number.isFinite(maxUsdtNum) || maxUsdtNum < minUsdtNum) {
      setDeskBanner({ type: 'error', text: 'Maximum Order (USDT) must be greater than or equal to Minimum Order.' });
      return;
    }
    const highestAvail = Math.max(buyAvailNum, sellAvailNum);
    if (highestAvail > 0 && maxUsdtNum > highestAvail) {
      setDeskBanner({
        type: 'error',
        text: `Maximum Order (${maxUsdtNum} USDT) cannot exceed your available liquidity (${highestAvail} USDT).`,
      });
      return;
    }

    setPriorityDeskSaving(true);
    try {
      const res = await api.post('/admin/p2p/priority-desk', {
        fiatCurrency: selectedDeskCurrency,
        enabled: deskForm.enabled,
        pricingMode: deskForm.pricingMode,
        buyPrice: buyPriceNum,
        sellPrice: sellPriceNum,
        buyAvailableUsdt: buyAvailNum,
        sellAvailableUsdt: sellAvailNum,
        minOrderUsdt: minUsdtNum,
        maxOrderUsdt: maxUsdtNum,
        paymentMethods: deskForm.paymentMethods,
        buyTerms: deskForm.buyTerms,
        sellTerms: deskForm.sellTerms,
      });
      if (res.data?.success) {
        const msg =
          res.data.message ||
          `Avora Priority P2P Desk (${selectedDeskCurrency}) updated and synced live.`;
        setDeskBanner({ type: 'success', text: msg });
        onFeedback({ type: 'success', text: msg });
        if (res.data.data?.desks) {
          setPriorityDesks(res.data.data.desks);
          if (res.data.data.treasuryUsdtWallet) {
            setPriorityTreasuryWallet(res.data.data.treasuryUsdtWallet);
          }
          const refreshed = res.data.data.desks.find((d: any) => d.fiatCurrency === selectedDeskCurrency);
          if (refreshed) hydrateDeskForm(refreshed);
        }
      }
    } catch (err: any) {
      const errMsg = extractErrorMessage(err, 'Failed to save Priority P2P Desk configuration.');
      setDeskBanner({ type: 'error', text: errMsg });
      onFeedback({ type: 'error', text: errMsg });
    } finally {
      setPriorityDeskSaving(false);
    }
  };

  useEffect(() => {
    fetchApplications();
    fetchCorridors();
    fetchPriorityDeskConfig('INR');
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const handleOpenReviewModal = (app: any, defaultDecision: 'APPROVE' | 'REJECT' = 'APPROVE') => {
    setReviewingApp(app);
    setAppDecision(defaultDecision);
    setAppReviewNotes(
      defaultDecision === 'APPROVE'
        ? 'Verified Source of Funds explanation and supporting documentation satisfy AML/P2P compliance requirements.'
        : ''
    );
    setApproveKycToo(true);
    setModalApp2FaCode(admin2FaCode || '');
  };

  const handleSubmitAppReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingApp) return;
    if (appReviewNotes.trim().length < 5) {
      onFeedback({ text: 'Compliance review notes (min 5 characters) are required.', type: 'error' });
      return;
    }

    setSubmittingAppReview(true);
    try {
      const effective2Fa = (modalApp2FaCode || admin2FaCode || '').trim();
      const res = await api.post(
        `/admin/p2p/applications/${reviewingApp.id}/review`,
        {
          decision: appDecision,
          reviewNotes: appReviewNotes.trim(),
          approveKyc: appDecision === 'APPROVE' ? approveKycToo : false,
        },
        {
          headers: effective2Fa ? { 'x-admin-2fa': effective2Fa } : {},
        }
      );
      if (res.data?.success) {
        onFeedback({ text: res.data.message || 'P2P application reviewed successfully.', type: 'success' });
        setReviewingApp(null);
        await fetchApplications();
        onRefresh();
      }
    } catch (err: any) {
      onFeedback({
        text: extractErrorMessage(err, 'Failed to review P2P verification application.'),
        type: 'error',
      });
    } finally {
      setSubmittingAppReview(false);
    }
  };

  const handleOpenDisputeModal = (order: any) => {
    setSelectedOrder(order);
    setResolution('RELEASE_TO_BUYER');
    setResolveReason('');
    setModal2FaCode(admin2FaCode || '');
    setResolveModalOpen(true);
  };

  const handleFreezeToggle = async (order: any) => {
    const shouldFreeze = !order.isFrozen;
    const reason = shouldFreeze
      ? prompt(`Freeze P2P Order #${order.orderCode}?\nEnter compliance hold reason:`, 'Suspicious payment verification') ?? ''
      : '';
    if (shouldFreeze && !reason.trim()) return;
    if (!shouldFreeze && !confirm(`Unfreeze P2P Order #${order.orderCode}?`)) return;

    setFreezingId(order.id);
    try {
      const res = await api.post(`/admin/p2p/orders/${order.id}/freeze`, {
        freeze: shouldFreeze,
        reason: reason.trim() || undefined,
      });
      if (res.data?.success) {
        onFeedback({ text: res.data.message, type: 'success' });
        onRefresh();
      }
    } catch (err: any) {
      onFeedback({ text: err.response?.data?.message || 'Failed to update order freeze status', type: 'error' });
    } finally {
      setFreezingId(null);
    }
  };

  const handleExecuteResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    if (!resolveReason.trim()) {
      onFeedback({ text: 'Please enter a justification for the dispute ruling', type: 'error' });
      return;
    }

    setResolving(true);
    try {
      const effective2Fa = (modal2FaCode || admin2FaCode || '').trim();
      const res = await api.post(
        `/admin/p2p/orders/${selectedOrder.id}/resolve`,
        {
          resolution,
          reason: resolveReason.trim(),
        },
        {
          headers: effective2Fa ? { 'x-admin-2fa': effective2Fa } : {},
        }
      );

      if (res.data?.success) {
        onFeedback({ text: res.data.message || 'P2P Dispute resolved successfully', type: 'success' });
        setResolveModalOpen(false);
        onRefresh();
      }
    } catch (err: any) {
      onFeedback({ text: err.response?.data?.message || 'Failed to resolve P2P dispute', type: 'error' });
    } finally {
      setResolving(false);
    }
  };

  const handleFulfillPriorityOrder = async (order: any) => {
    if (
      !window.confirm(
        `Are you sure you want to fulfill AVORA Priority P2P order ${order.orderCode} (INR)?\n\nThis will release ${order.cryptoAmount} ${order.cryptoCurrency || 'USDT'} from escrow directly to the buyer.`
      )
    ) {
      return;
    }
    setFulfillingId(order.id);
    try {
      const res = await api.post(`/admin/p2p/orders/${order.id}/fulfill`, {
        releaseNote: 'Domestic INR payment verified & fulfilled via Admin Dashboard.',
      });
      if (res.data?.success) {
        onFeedback({
          text: res.data.message || `Order ${order.orderCode} fulfilled! Escrow released to buyer.`,
          type: 'success',
        });
        onRefresh();
      }
    } catch (err: any) {
      onFeedback({
        text: extractErrorMessage(err, 'Failed to fulfill Priority P2P order.'),
        type: 'error',
      });
    } finally {
      setFulfillingId(null);
    }
  };

  const [cancellingAdminId, setCancellingAdminId] = useState<string | null>(null);

  const handleAdminCancelOrder = async (order: any) => {
    const cryptoCur = (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase();
    const reason = prompt(
      `Cancel P2P Order #${order.orderCode}?\n\nThis will immediately release ${order.cryptoAmount} ${cryptoCur} from escrow and return it to ${order.seller?.email || 'the seller'}'s available wallet balance.\n\nEnter reason for cancellation:`,
      'Stalled trade / trader inactive'
    );
    if (!reason || !reason.trim()) return;

    setCancellingAdminId(order.id);
    try {
      const res = await api.post(`/admin/p2p/orders/${order.id}/cancel`, {
        reason: reason.trim(),
      });
      if (res.data?.success) {
        onFeedback({
          text: res.data.message || `Order ${order.orderCode} cancelled and ${order.cryptoAmount} ${cryptoCur} refunded to seller.`,
          type: 'success',
        });
        onRefresh();
      }
    } catch (err: any) {
      onFeedback({
        text: extractErrorMessage(err, 'Failed to cancel P2P order.'),
        type: 'error',
      });
    } finally {
      setCancellingAdminId(null);
    }
  };

  const p2pMetrics = React.useMemo(() => {
    let completedVolumeUsdt = 0;
    let platformFeeTotalUsdt = 0;
    let activeEscrowLockedUsdt = 0;
    let completedCount = 0;
    let disputedCount = 0;

    for (const o of orders) {
      const amt = parseFloat(String(o.cryptoAmount || '0')) || 0;
      const fee = parseFloat(String(o.platformFeeAmount || '0')) || 0;
      if (o.status === 'COMPLETED') {
        completedVolumeUsdt += amt;
        platformFeeTotalUsdt += fee;
        completedCount++;
      } else if (['PENDING', 'ACCEPTED', 'PENDING_PAYMENT', 'PAYMENT_SENT', 'DISPUTED'].includes(o.status)) {
        activeEscrowLockedUsdt += amt;
        if (o.status === 'DISPUTED') disputedCount++;
      }
    }

    return {
      completedVolumeUsdt,
      platformFeeTotalUsdt,
      activeEscrowLockedUsdt,
      completedCount,
      disputedCount,
      totalOrders: orders.length,
    };
  }, [orders]);

  const activeFinalStatuses = ['COMPLETED', 'CANCELLED', 'DECLINED', 'EXPIRED'];
  const priorityInrOrdersCount = orders.filter((o) => {
    const fiatCur = (o.fiatCurrency || o.offer?.fiatCurrency || 'USD').toUpperCase();
    return fiatCur === 'INR' && !activeFinalStatuses.includes(o.status);
  }).length;

  const orderDateFilter = useDateRangeFilter(orders, (o) => o.createdAt);
  const appDateFilter = useDateRangeFilter(applications, (a) => a.createdAt);

  const filteredOrders = orderDateFilter.filteredItems.filter((o) => {
    const fiatCur = (o.fiatCurrency || o.offer?.fiatCurrency || 'USD').toUpperCase();
    if (priorityInrOnly && fiatCur !== 'INR') return false;

    const q = search.toLowerCase().trim();
    const matchSearch =
      !q ||
      o.orderCode?.toLowerCase().includes(q) ||
      o.buyer?.email?.toLowerCase().includes(q) ||
      o.seller?.email?.toLowerCase().includes(q) ||
      o.paymentReference?.toLowerCase().includes(q);

    const matchStatus = !statusFilter || o.status === statusFilter;
    return matchSearch && matchStatus;
  });
  const pendingAppsCount = applications.filter((a) => a.status === 'PENDING').length;

  const filteredApps = appDateFilter.filteredItems.filter((a) => {
    const q = appSearch.toLowerCase().trim();
    const matchSearch =
      !q ||
      a.applicationCode?.toLowerCase().includes(q) ||
      a.sourceOfFunds?.toLowerCase().includes(q) ||
      a.user?.email?.toLowerCase().includes(q) ||
      `${a.user?.firstName || ''} ${a.user?.lastName || ''}`.toLowerCase().includes(q);
    const matchStatus = appStatusFilter === 'ALL' || a.status === appStatusFilter;
    return matchSearch && matchStatus;
  });

  const ordersPagination = usePagination(filteredOrders, 50);
  const appsPagination = usePagination(filteredApps, 50);

  const handleExportOrdersCsv = () => {
    exportToCsv(
      `p2p_escrow_orders_${orderDateFilter.startDate || 'all'}_to_${orderDateFilter.endDate || 'now'}`,
      filteredOrders,
      [
        { label: 'Order Code', key: 'orderCode' },
        { label: 'Date & Time', format: (o) => new Date(o.createdAt).toISOString() },
        { label: 'Status', key: 'status' },
        { label: 'Buyer', format: (o) => o.buyer?.email || '' },
        { label: 'Buyer Tier', format: (o) => o.buyer?.credibilityLevel || 'BRONZE' },
        { label: 'Seller', format: (o) => o.seller?.email || '' },
        { label: 'Seller Tier', format: (o) => o.seller?.credibilityLevel || 'BRONZE' },
        { label: 'Crypto Amount', format: (o) => `${o.cryptoAmount} ${o.cryptoCurrency || 'USDT'}` },
        { label: 'Fiat Amount', format: (o) => `${o.fiatAmount} ${o.fiatCurrency || 'USD'}` },
        { label: 'Price Rate', format: (o) => `${o.price} ${o.fiatCurrency}` },
        { label: 'Payment Rail', format: (o) => o.selectedPaymentMethod || '—' },
        { label: 'Payment Reference', key: 'paymentReference' },
      ]
    );
  };

  const handleExportOrdersJson = () => {
    exportToJson(
      `p2p_escrow_orders_${orderDateFilter.startDate || 'all'}_to_${orderDateFilter.endDate || 'now'}`,
      filteredOrders
    );
  };

  const handlePrintOrdersPdf = () => {
    printReportTable({
      title: 'P2P Escrow Settlement Orders Ledger',
      subtitle: 'Audited Institutional Digital Settlement & Dispute Records',
      dateRangeText: orderDateFilter.dateRangeText,
      columns: [
        { label: 'Order Code', key: 'orderCode' },
        { label: 'Date & Time', format: (o) => new Date(o.createdAt).toLocaleString() },
        { label: 'Buyer', format: (o) => `${o.buyer?.firstName || o.buyer?.email} (${o.buyer?.credibilityLevel || 'BRONZE'})` },
        { label: 'Seller', format: (o) => `${o.seller?.firstName || o.seller?.email} (${o.seller?.credibilityLevel || 'BRONZE'})` },
        { label: 'Escrow Crypto', format: (o) => `${o.cryptoAmount} ${o.cryptoCurrency || 'USDT'}` },
        { label: 'Fiat Settlement', format: (o) => `${o.fiatAmount} ${o.fiatCurrency || 'USD'}` },
        { label: 'Status', key: 'status' },
        { label: 'Rail', format: (o) => o.selectedPaymentMethod || '—' },
      ],
      rows: filteredOrders,
    });
  };

  const handleExportAppsCsv = () => {
    exportToCsv(
      `p2p_merchant_applications_${appDateFilter.startDate || 'all'}_to_${appDateFilter.endDate || 'now'}`,
      filteredApps,
      [
        { label: 'Application Code', key: 'applicationCode' },
        { label: 'Date Submitted', format: (a) => new Date(a.createdAt).toISOString() },
        { label: 'Applicant Email', format: (a) => a.user?.email || '' },
        { label: 'Applicant Name', format: (a) => `${a.user?.firstName || ''} ${a.user?.lastName || ''}`.trim() },
        { label: 'Source of Funds', key: 'sourceOfFunds' },
        { label: 'Status', key: 'status' },
        { label: 'Security Deposit', format: (a) => `$${a.securityDepositAmount || '0'} USD` },
      ]
    );
  };

  return (
    <div className="space-y-6">
      {/* Sub-Tab Switcher: Escrow Orders vs P2P Trader Verification Applications */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-2xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => setP2pSubTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              p2pSubTab === 'orders'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Escrow Orders &amp; Disputes ({orders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setP2pSubTab('applications')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              p2pSubTab === 'applications'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>P2P Onboarding &amp; SOF Queue</span>
            {pendingAppsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {pendingAppsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setP2pSubTab('corridors')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              p2pSubTab === 'corridors'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Country Corridors &amp; Rails ({corridors.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setP2pSubTab('priority-desk');
              fetchPriorityDeskConfig(selectedDeskCurrency);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              p2pSubTab === 'priority-desk'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Priority Desk Pricing &amp; Liquidity</span>
          </button>
        </div>

        {onOpenAssignMerchant && (
          <button
            type="button"
            onClick={onOpenAssignMerchant}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer shrink-0"
            title="Directly activate P2P Merchant status for a user by email address"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>+ Activate P2P Desk by Email</span>
          </button>
        )}
      </div>

      {/* Independent Platform-Wide P2P Risk Limits (strictly isolated from OTC) */}
      <AdminPlatformRiskLimitsCard
        channel="P2P"
        admin2FaCode={admin2FaCode}
        onFeedback={onFeedback}
      />

      {p2pSubTab === 'orders' ? (
        <>
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/60 p-5 rounded-3xl border border-slate-800">
        <div>
          <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-amber-400" />
            <span>P2P Merchant Orders &amp; Escrow Desk ({orders.length})</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Oversee P2P trades, review receipts and chat logs, freeze suspicious orders, and adjudicate 180-min SLA disputes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search order, email, or ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 outline-none focus:border-amber-500"
          >
            <option value="">All Orders</option>
            <option value="DISPUTED">DISPUTED ONLY</option>
            <option value="FROZEN">FROZEN / HELD</option>
            <option value="PAYMENT_SENT">PAYMENT SENT</option>
            <option value="PENDING_PAYMENT">PAYMENT PENDING</option>
            <option value="PENDING">PENDING ACCEPTANCE</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="DECLINED">DECLINED</option>
            <option value="EXPIRED">EXPIRED</option>
          </select>

          <button
            type="button"
            onClick={() => setPriorityInrOnly((prev) => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer border ${
              priorityInrOnly
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/50'
            }`}
            title="Filter AVORA Priority P2P orders (INR Domestic Rails only)"
          >
            <Zap className={`w-3.5 h-3.5 ${priorityInrOnly ? 'fill-current' : 'text-amber-400'}`} />
            <span>⚡ Priority INR ({priorityInrOrdersCount})</span>
          </button>

          <button
            onClick={onRefresh}
            className="px-3.5 py-2 bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-amber-500/30"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* P2P Platform Earnings & Commission Summary Bar (All Clickable Filters) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'COMPLETED' ? '' : 'COMPLETED'))}
          className={`p-4 rounded-2xl bg-slate-900 border text-left shadow-md transition-all cursor-pointer group ${
            statusFilter === 'COMPLETED' ? 'border-emerald-500/60 bg-emerald-950/15' : 'border-slate-800 hover:border-emerald-500/40'
          }`}
        >
          <div className="text-[10px] font-extrabold uppercase font-mono text-slate-400 flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              <span>P2P Escrow Turnover</span>
            </span>
            <span className="text-[10px] text-emerald-400 group-hover:underline">Filter →</span>
          </div>
          <div className="text-xl font-black text-white font-mono mt-1">
            ${p2pMetrics.completedVolumeUsdt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {p2pMetrics.completedCount} completed trade(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'COMPLETED' ? '' : 'COMPLETED'))}
          className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-left shadow-md transition-all cursor-pointer group"
        >
          <div className="text-[10px] font-extrabold uppercase font-mono text-emerald-400 flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              <span>Platform P2P Revenue</span>
            </span>
            <span className="text-[10px] text-emerald-400 group-hover:underline">View →</span>
          </div>
          <div className="text-xl font-black text-emerald-400 font-mono mt-1">
            ${p2pMetrics.platformFeeTotalUsdt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            Platform escrow fees collected
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'PAYMENT_SENT' ? '' : 'PAYMENT_SENT'))}
          className={`p-4 rounded-2xl bg-slate-900 border text-left shadow-md transition-all cursor-pointer group ${
            statusFilter === 'PAYMENT_SENT' ? 'border-amber-500/60 bg-amber-950/15' : 'border-slate-800 hover:border-amber-500/40'
          }`}
        >
          <div className="text-[10px] font-extrabold uppercase font-mono text-amber-400 flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>Active Escrow Locked</span>
            </span>
            <span className="text-[10px] text-amber-400 group-hover:underline">Filter →</span>
          </div>
          <div className="text-xl font-black text-amber-300 font-mono mt-1">
            ${p2pMetrics.activeEscrowLockedUsdt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            Across ongoing trade orders
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'DISPUTED' ? '' : 'DISPUTED'))}
          className={`p-4 rounded-2xl bg-slate-900 border text-left shadow-md transition-all cursor-pointer group ${
            statusFilter === 'DISPUTED' ? 'border-rose-500/60 bg-rose-950/20' : 'border-slate-800 hover:border-rose-500/40'
          }`}
        >
          <div className="text-[10px] font-extrabold uppercase font-mono text-rose-400 flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-rose-400" />
              <span>Disputes &amp; Compliance</span>
            </span>
            <span className="text-[10px] text-rose-400 group-hover:underline">Filter →</span>
          </div>
          <div className="text-xl font-black text-white font-mono mt-1">
            {p2pMetrics.disputedCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {p2pMetrics.disputedCount > 0 ? 'Requires arbitration review' : 'No open dispute claims'}
          </div>
        </button>
      </div>

      {/* Date Filter & Export Toolbar for P2P Orders */}
      <ListingDateFilterAndExport
        startDate={orderDateFilter.startDate}
        endDate={orderDateFilter.endDate}
        onStartDateChange={orderDateFilter.setStartDate}
        onEndDateChange={orderDateFilter.setEndDate}
        activePreset={orderDateFilter.activePreset}
        onPresetSelect={orderDateFilter.setPreset}
        onClear={orderDateFilter.clearFilter}
        isFiltered={orderDateFilter.isFiltered}
        totalFilteredCount={filteredOrders.length}
        totalOriginalCount={orders.length}
        onExportCsv={handleExportOrdersCsv}
        onExportJson={handleExportOrdersJson}
        onPrintPdf={handlePrintOrdersPdf}
        itemLabel="escrow orders"
      />

      {/* Orders Table */}
      {ordersLoading ? (
        <div className="p-16 text-center text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-amber-500 mb-2" />
          <p className="text-xs">Loading P2P escrow orders...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-16 text-center text-slate-500 bg-slate-900/50 border border-slate-800 rounded-3xl">
          <TrendingUp className="w-10 h-10 mx-auto text-slate-600 mb-2" />
          <p className="text-sm font-semibold text-slate-400">No P2P trades matching your filter</p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Order Code</th>
                  <th className="py-3.5 px-4">Buyer (Recipient)</th>
                  <th className="py-3.5 px-4">Seller (Maker)</th>
                  <th className="py-3.5 px-4">Escrow / Fiat Total</th>
                  <th className="py-3.5 px-4">Status, SLA &amp; Proof</th>
                  <th className="py-3.5 px-4 text-right">Compliance Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {ordersPagination.pagedItems.map((o) => {
                  const fiatCur = (o.fiatCurrency || o.offer?.fiatCurrency || 'USD').toUpperCase();
                  const cryptoCur = (o.cryptoCurrency || o.offer?.cryptoCurrency || 'USDT').toUpperCase();
                  const sla = o.status === 'DISPUTED' ? formatCountdownMs(o.disputeDeadlineAt, nowMs) : null;
                  const canIntervene = !activeFinalStatuses.includes(o.status);

                  return (
                    <tr key={o.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-white text-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{o.orderCode}</span>
                          {fiatCur === 'INR' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[9px] font-sans font-bold border border-emerald-500/30">
                              <Zap className="w-2.5 h-2.5 fill-emerald-400" />
                              Priority INR
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-sans mt-0.5">
                          {new Date(o.createdAt).toLocaleString()}
                        </div>
                        {o.selectedPaymentMethod && (
                          <div className="text-[10px] text-slate-400 font-sans">Rail: {o.selectedPaymentMethod}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-white">
                            {o.buyer?.firstName ? `${o.buyer.firstName} ${o.buyer.lastName || ''}`.trim() : o.buyer?.displayName || o.buyer?.email}
                          </span>
                          <CredibilityBadge
                            level={o.buyer?.credibilityLevel || 'BRONZE'}
                            size="xs"
                            onClick={() => setCredibilityModalUser(o.buyer)}
                            showTooltip
                          />
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1 flex-wrap mt-0.5">
                          <span>{o.buyer?.email}</span>
                          {o.buyer?.customMemberSince && (
                            <span className="text-slate-500">• {o.buyer.customMemberSince}</span>
                          )}
                        </div>
                        {o.buyer?.p2pBlocked && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[9px] font-bold">
                            P2P BANNED
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-white">
                            {o.seller?.firstName ? `${o.seller.firstName} ${o.seller.lastName || ''}`.trim() : o.seller?.displayName || o.seller?.email}
                          </span>
                          <CredibilityBadge
                            level={o.seller?.credibilityLevel || 'BRONZE'}
                            size="xs"
                            onClick={() => setCredibilityModalUser(o.seller)}
                            showTooltip
                          />
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1 flex-wrap mt-0.5">
                          <span>{o.seller?.email}</span>
                          {o.seller?.customMemberSince && (
                            <span className="text-slate-500">• {o.seller.customMemberSince}</span>
                          )}
                        </div>
                        {o.seller?.p2pBlocked && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[9px] font-bold">
                            P2P BANNED
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-mono font-bold text-white text-xs">
                          {formatCryptoDisplay(o.cryptoAmount, cryptoCur)} {cryptoCur}
                        </div>
                        <div className="text-[11px] text-emerald-400 font-mono font-semibold">
                          {formatFiatAmount(o.fiatAmount, fiatCur)}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          @ {parseFloat(o.price).toFixed(2)} {fiatCur}/{cryptoCur}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            o.status === 'COMPLETED'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : o.status === 'DISPUTED' || o.status === 'FROZEN' || o.isFrozen
                              ? 'bg-rose-500/20 text-rose-400 animate-pulse'
                              : o.status === 'PAYMENT_SENT'
                              ? 'bg-amber-500/20 text-amber-300'
                              : o.status === 'EXPIRED' || o.status === 'DECLINED'
                              ? 'bg-slate-800 text-amber-400'
                              : 'bg-slate-800 text-slate-300'
                          }`}>
                            {o.isFrozen ? 'FROZEN' : o.status}
                          </span>
                          {sla && (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              sla.isOverdue ? 'bg-rose-600 text-white' : 'bg-amber-500/15 text-amber-300'
                            }`}>
                              {sla.label}
                            </span>
                          )}
                        </div>
                        {o.paymentReference && (
                          <div className="text-[10px] text-slate-400 font-mono">Ref: {o.paymentReference}</div>
                        )}
                        {o.paymentProofUrl && (
                          <div>
                            <button
                              onClick={() => openDocumentPreview(o.paymentProofUrl, `Payment Proof Receipt — ${o.orderCode}`, null, undefined, o)}
                              className="text-[11px] text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>View Proof Receipt</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        {canIntervene ? (
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleOpenAdminOrderChat(o)}
                              className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-all shadow-md shadow-sky-900/40 cursor-pointer flex items-center gap-1"
                              title="Open live Admin chat with Buyer & Seller to collect UPI / Bank / Payment details"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Chat ({o.messages?.length || 0})</span>
                            </button>
                            {fiatCur === 'INR' && (
                              <button
                                onClick={() => handleFulfillPriorityOrder(o)}
                                disabled={fulfillingId === o.id}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md shadow-emerald-900/40 cursor-pointer flex items-center gap-1 disabled:opacity-50"
                                title="Instantly fulfill and release escrow for this INR Priority trade"
                              >
                                <Zap className="w-3.5 h-3.5 fill-white" />
                                <span>{fulfillingId === o.id ? 'Releasing...' : '⚡ Fulfill'}</span>
                              </button>
                            )}
                            <a
                              href={`/p2p?tab=orders&orderId=${o.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold transition-all border border-slate-700 flex items-center gap-1"
                              title="Open in Client P2P Trade Room"
                            >
                              <span>Client View</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              onClick={() => handleFreezeToggle(o)}
                              disabled={freezingId === o.id}
                              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer flex items-center gap-1 ${
                                o.isFrozen
                                  ? 'bg-sky-500/20 hover:bg-sky-600 text-sky-300 hover:text-white border-sky-500/30'
                                  : 'bg-slate-800 hover:bg-sky-600/30 text-slate-300 hover:text-sky-300 border-slate-700'
                              }`}
                              title={o.isFrozen ? 'Lift Freeze Hold' : 'Freeze Suspicious Trade'}
                            >
                              <Snowflake className="w-3.5 h-3.5" />
                              <span>{o.isFrozen ? 'Unfreeze' : 'Freeze'}</span>
                            </button>
                            <button
                              onClick={() => handleAdminCancelOrder(o)}
                              disabled={cancellingAdminId === o.id}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white text-xs font-bold transition-all border border-rose-500/30 cursor-pointer flex items-center gap-1 disabled:opacity-50"
                              title="Cancel order and immediately refund locked crypto escrow back to user"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{cancellingAdminId === o.id ? 'Refunding...' : 'Cancel & Refund'}</span>
                            </button>
                            <button
                              onClick={() => handleOpenDisputeModal(o)}
                              className="px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white text-xs font-bold transition-all border border-amber-500/30 cursor-pointer flex items-center gap-1"
                            >
                              <Scale className="w-3.5 h-3.5" />
                              <span>Review &amp; Rule</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleOpenAdminOrderChat(o)}
                              className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-600 text-sky-300 hover:text-white text-xs font-bold border border-sky-500/30 transition-all cursor-pointer inline-flex items-center gap-1"
                              title="View or message Buyer/Seller in order chat"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>Chat ({o.messages?.length || 0})</span>
                            </button>
                            <a
                              href={`/p2p?tab=orders&orderId=${o.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-slate-400 hover:text-white underline flex items-center gap-1"
                            >
                              <span>Client View</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              onClick={() => handleOpenDisputeModal(o)}
                              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                            >
                              View Audit
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <PaginationControls
              currentPage={ordersPagination.page}
              totalItems={filteredOrders.length}
              pageSize={ordersPagination.pageSize}
              onPageChange={ordersPagination.setPage}
              onPageSizeChange={ordersPagination.setPageSize}
              itemLabel="P2P orders"
              theme="dark"
            />
          </div>
        </div>
      )}
        </>
      ) : p2pSubTab === 'applications' ? (
        <div className="space-y-5">
          {/* Onboarding Queue Header & Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/60 p-5 rounded-3xl border border-slate-800">
            <div>
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-emerald-400" />
                <span>P2P Trader &amp; Merchant Onboarding Verification ({applications.length})</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Verify Source of Funds (SOF), KYC documentation, trading background &amp; AML evidence before enabling P2P access.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search email, code, SOF..."
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                />
              </div>
              <select
                value={appStatusFilter}
                onChange={(e) => setAppStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 outline-none focus:border-emerald-500"
              >
                <option value="ALL">All Applications</option>
                <option value="PENDING">PENDING REVIEW</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
              <button
                type="button"
                onClick={fetchApplications}
                className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-emerald-500/30"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${appsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Date Filter & Export Toolbar for P2P Applications */}
          <ListingDateFilterAndExport
            startDate={appDateFilter.startDate}
            endDate={appDateFilter.endDate}
            onStartDateChange={appDateFilter.setStartDate}
            onEndDateChange={appDateFilter.setEndDate}
            activePreset={appDateFilter.activePreset}
            onPresetSelect={appDateFilter.setPreset}
            onClear={appDateFilter.clearFilter}
            isFiltered={appDateFilter.isFiltered}
            totalFilteredCount={filteredApps.length}
            totalOriginalCount={applications.length}
            onExportCsv={handleExportAppsCsv}
            itemLabel="onboarding applications"
          />

          {appsLoading ? (
            <div className="p-16 text-center text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-emerald-500 mb-2" />
              <p className="text-xs">Loading P2P verification applications...</p>
            </div>
          ) : filteredApps.length === 0 ? (
            <div className="p-16 text-center text-slate-500 bg-slate-900/50 border border-slate-800 rounded-3xl">
              <UserCheck className="w-10 h-10 mx-auto text-slate-600 mb-2" />
              <p className="text-sm font-semibold text-slate-400">No P2P onboarding applications matching your filter</p>
            </div>
          ) : (
            <div className="space-y-3">
              {appsPagination.pagedItems.map((app) => (
                <div
                  key={app.id}
                  className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-extrabold text-emerald-400">{app.applicationCode}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            app.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : app.status === 'REJECTED'
                              ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {app.status}
                        </span>
                        <span className="text-slate-400">
                          {new Date(app.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white">
                        {`${app.user?.firstName || ''} ${app.user?.lastName || ''}`.trim() || app.user?.email}{' '}
                        <span className="text-slate-400 font-normal">({app.user?.email})</span>
                        {app.user?.country && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
                            {app.user.country}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {app.status === 'PENDING' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenReviewModal(app, 'APPROVE')}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve P2P Access</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenReviewModal(app, 'REJECT')}
                            className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      ) : (
                        <div className="text-[11px] text-slate-400 text-right">
                          <div>Reviewed by {app.reviewedByEmail || 'Admin'}</div>
                          {app.reviewNotes && <div className="italic text-slate-300 max-w-sm truncate">{app.reviewNotes}</div>}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold">Source of Funds</div>
                      <div className="font-bold text-white mt-0.5">{app.sourceOfFunds}</div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{app.sourceOfFundsDetails}</p>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold">Experience &amp; Volume</div>
                      <div className="font-semibold text-white mt-0.5">{app.tradingExperience}</div>
                      <div className="text-emerald-400 font-mono font-bold mt-1">{app.expectedMonthlyVolume}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold">Supporting Evidence ({(app.documentUrls || []).length})</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        {(app.documentUrls || []).map((url: string, idx: number) => (
                          <button
                            key={url + idx}
                            type="button"
                            onClick={() =>
                              openDocumentPreview(url, `P2P Verification Document #${idx + 1} — ${app.applicationCode}`, app, idx)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-400 text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Doc #{idx + 1}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </button>
                        ))}
                        <label
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-400 text-[11px] font-semibold cursor-pointer transition-colors"
                          title="Attach an additional verified document or screenshot"
                        >
                          <Upload className="w-3 h-3" />
                          <span>+ Add Doc</span>
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*,application/pdf"
                            onChange={(e) => handleDirectUploadToApp(app.id, e)}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <PaginationControls
                currentPage={appsPagination.page}
                totalItems={filteredApps.length}
                pageSize={appsPagination.pageSize}
                onPageChange={appsPagination.setPage}
                onPageSizeChange={appsPagination.setPageSize}
                itemLabel="applications"
                theme="dark"
              />
            </div>
          )}
        </div>
      ) : p2pSubTab === 'priority-desk' ? (
        (() => {
          const activeDesk =
            priorityDesks.find((d) => d.fiatCurrency === selectedDeskCurrency) || priorityDesks[0] || null;
          const activeCorridorObj = corridors.find(
            (c) => c.primaryCurrency.toUpperCase() === selectedDeskCurrency.toUpperCase()
          );
          const availableRails = Array.from(
            new Set([
              ...(activeCorridorObj?.allowedPaymentMethods || []),
              ...(activeDesk?.paymentMethods || []),
              ...deskForm.paymentMethods,
            ])
          );

          const parsedBuyPrice = parseFloat(deskForm.buyPrice) || 0;
          const parsedSellPrice = parseFloat(deskForm.sellPrice) || 0;
          const parsedBuyAvail = parseFloat(deskForm.buyAvailableUsdt) || 0;
          const parsedSellAvail = parseFloat(deskForm.sellAvailableUsdt) || 0;
          const parsedMinUsdt = parseFloat(deskForm.minOrderUsdt) || 0;
          const parsedMaxUsdt = parseFloat(deskForm.maxOrderUsdt) || 0;
          const effBuyMax = Math.max(0, Math.min(parsedMaxUsdt, parsedBuyAvail));
          const effSellMax = Math.max(0, Math.min(parsedMaxUsdt, parsedSellAvail));
          const spreadFiat = parsedBuyPrice - parsedSellPrice;
          const spreadPct = parsedSellPrice > 0 ? (spreadFiat / parsedSellPrice) * 100 : 0;

          const inlineValidationError =
            deskForm.pricingMode === 'MANUAL' && (parsedBuyPrice <= 0 || parsedSellPrice <= 0)
              ? 'Buy Price and Sell Price must both be greater than 0.'
              : parsedMinUsdt <= 0
              ? 'Minimum Order (USDT) must be greater than 0.'
              : parsedMaxUsdt < parsedMinUsdt
              ? `Maximum Order (${parsedMaxUsdt} USDT) cannot be lower than Minimum Order (${parsedMinUsdt} USDT).`
              : parsedBuyAvail > 0 && parsedBuyAvail < parsedMinUsdt
              ? `Buy Available Liquidity (${parsedBuyAvail} USDT) is below Minimum Order (${parsedMinUsdt} USDT).`
              : parsedSellAvail > 0 && parsedSellAvail < parsedMinUsdt
              ? `Sell Capacity (${parsedSellAvail} USDT) is below Minimum Order (${parsedMinUsdt} USDT).`
              : Math.max(parsedBuyAvail, parsedSellAvail) > 0 &&
                parsedMaxUsdt > Math.max(parsedBuyAvail, parsedSellAvail)
              ? `Maximum Order (${parsedMaxUsdt} USDT) exceeds configured available balance (${Math.max(parsedBuyAvail, parsedSellAvail)} USDT).`
              : null;

          return (
            <div className="space-y-6">
              {/* Top Header */}
              <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                    <Zap className="w-5 h-5 text-emerald-400" />
                    <span>Avora Priority P2P Desk — Manual Pricing, Liquidity &amp; Order Range</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Set exact manual USDT Buy &amp; Sell prices, cap available USDT balance/liquidity, and enforce
                    minimum/maximum order limits. All limits are strictly validated on both frontend and backend with atomic
                    liquidity deduction on every order.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Treasury Backing Wallet</div>
                    <div className="font-mono font-extrabold text-emerald-400">
                      {priorityTreasuryWallet.availableBalance.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      USDT
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchPriorityDeskConfig(selectedDeskCurrency)}
                    disabled={priorityDeskLoading}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${priorityDeskLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh Live</span>
                  </button>
                </div>
              </div>

              {/* Corridor Selector Strip */}
              <div className="flex flex-wrap items-center gap-2">
                {priorityDesks.map((d) => {
                  const isSelected = d.fiatCurrency === selectedDeskCurrency;
                  return (
                    <button
                      key={d.fiatCurrency}
                      type="button"
                      onClick={() => handleSelectDeskCurrency(d.fiatCurrency)}
                      className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold border transition-all cursor-pointer flex items-center gap-2 ${
                        isSelected
                          ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-600/20'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <span>{d.flag}</span>
                      <span>
                        {d.countryName} ({d.fiatCurrency})
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-mono uppercase ${
                          d.corridorEnabled && d.priorityDeskEnabled && d.enabled
                            ? 'bg-emerald-400/20 text-emerald-200'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {d.corridorEnabled && d.priorityDeskEnabled && d.enabled ? 'LIVE' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {deskBanner && (
                <div
                  className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
                    deskBanner.type === 'success'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {deskBanner.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span>{deskBanner.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeskBanner(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {priorityDeskLoading && !activeDesk ? (
                <div className="p-12 text-center text-slate-400 bg-slate-900 rounded-3xl border border-slate-800">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400 mb-2" />
                  <p className="text-xs font-bold">Loading Avora Priority Desk pricing &amp; liquidity...</p>
                </div>
              ) : activeDesk ? (
                <form onSubmit={handleSavePriorityDesk} className="space-y-5">
                  {(!activeDesk.corridorEnabled || !activeDesk.priorityDeskEnabled) && (
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>
                          Corridor <strong>{activeDesk.countryName} ({activeDesk.fiatCurrency})</strong> currently has{' '}
                          {!activeDesk.corridorEnabled ? 'Country Corridor paused' : 'Avora Priority P2P Desk unchecked'}.
                          Enable it in <strong>Country Corridors &amp; Rails</strong> to publish live to customers.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setP2pSubTab('corridors')}
                        className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold shrink-0 cursor-pointer"
                      >
                        Open Corridors
                      </button>
                    </div>
                  )}

                  {/* Status + Pricing Mode Header Card */}
                  <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Priority Desk Operational Status ({activeDesk.fiatCurrency})
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setDeskForm((f) => ({ ...f, enabled: true }))}
                          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                            deskForm.enabled
                              ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          ✓ Active &amp; Accepting Orders
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeskForm((f) => ({ ...f, enabled: false }))}
                          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                            !deskForm.enabled
                              ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          ⏸ Paused / Offline
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <span>Pricing Control Mode</span>
                        <span className="font-mono text-sky-400 normal-case">
                          Ref Spot: 1 USDT ≈ {activeDesk.spotRate} {activeDesk.fiatCurrency}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setDeskForm((f) => ({ ...f, pricingMode: 'MANUAL' }))}
                          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                            deskForm.pricingMode === 'MANUAL'
                              ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          Manual Fixed Prices (Admin Override)
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeskForm((f) => ({ ...f, pricingMode: 'AUTO_SPOT' }))}
                          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                            deskForm.pricingMode === 'AUTO_SPOT'
                              ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          Auto Market Spot (±0.4%)
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Row 1: Manual Buy/Sell Prices + Available Balance/Liquidity */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    {/* USDT Buy & Sell Prices */}
                    <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <DollarSign className="w-4 h-4 text-emerald-400" />
                          <h4 className="font-extrabold text-sm text-white">
                            Manual USDT Buy &amp; Sell Prices ({activeDesk.fiatCurrency})
                          </h4>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono text-emerald-300">
                          Spread: {spreadFiat >= 0 ? '+' : ''}
                          {spreadFiat.toFixed(2)} {activeDesk.fiatCurrency} ({spreadPct.toFixed(2)}%)
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-emerald-300">
                            USDT Buying Price (Customer Buys USDT) *
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              disabled={deskForm.pricingMode === 'AUTO_SPOT'}
                              value={deskForm.buyPrice}
                              onChange={(e) => setDeskForm((f) => ({ ...f, buyPrice: e.target.value }))}
                              className="w-full px-3.5 py-2.5 pr-16 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-base font-black outline-none focus:border-emerald-500 disabled:opacity-50"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                              {activeDesk.fiatCurrency}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400">
                            Offer <span className="font-mono text-slate-300">{activeDesk.buyOfferCode}</span> • Rate paid by
                            customer to buy 1 USDT.
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-rose-300">
                            USDT Selling Price (Customer Sells USDT) *
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              disabled={deskForm.pricingMode === 'AUTO_SPOT'}
                              value={deskForm.sellPrice}
                              onChange={(e) => setDeskForm((f) => ({ ...f, sellPrice: e.target.value }))}
                              className="w-full px-3.5 py-2.5 pr-16 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-base font-black outline-none focus:border-rose-500 disabled:opacity-50"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                              {activeDesk.fiatCurrency}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400">
                            Offer <span className="font-mono text-slate-300">{activeDesk.sellOfferCode}</span> • Rate paid by
                            desk when customer sells 1 USDT.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Available Liquidity / Balance Controls */}
                    <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <Coins className="w-4 h-4 text-amber-400" />
                          <h4 className="font-extrabold text-sm text-white">
                            Available Balance &amp; Liquidity Limit (USDT)
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDeskForm((f) => ({ ...f, sellAvailableUsdt: f.buyAvailableUsdt }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer"
                        >
                          Sync Sell = Buy
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-slate-200">
                            Available USDT Liquidity (Buy Desk) *
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              required
                              value={deskForm.buyAvailableUsdt}
                              onChange={(e) => setDeskForm((f) => ({ ...f, buyAvailableUsdt: e.target.value }))}
                              className="w-full px-3.5 py-2.5 pr-16 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-base font-black outline-none focus:border-emerald-500"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                              USDT
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                            <span>
                              Live DB: <strong className="text-emerald-400">{activeDesk.buyAvailableUsdt} USDT</strong>
                            </span>
                            <span>
                              Escrow: <strong className="text-amber-300">{activeDesk.buyLockedEscrowUsdt} USDT</strong> ({activeDesk.activeBuyOrderCount})
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-slate-200">
                            Available USDT Capacity (Sell Desk) *
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              required
                              value={deskForm.sellAvailableUsdt}
                              onChange={(e) => setDeskForm((f) => ({ ...f, sellAvailableUsdt: e.target.value }))}
                              className="w-full px-3.5 py-2.5 pr-16 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-base font-black outline-none focus:border-amber-500"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                              USDT
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                            <span>
                              Live DB: <strong className="text-emerald-400">{activeDesk.sellAvailableUsdt} USDT</strong>
                            </span>
                            <span>
                              Escrow: <strong className="text-amber-300">{activeDesk.sellLockedEscrowUsdt} USDT</strong> ({activeDesk.activeSellOrderCount})
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Min Order, Max Order & Overall Transaction Range Preview */}
                  <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                      <div className="flex items-center gap-2">
                        <Scale className="w-4 h-4 text-sky-400" />
                        <h4 className="font-extrabold text-sm text-white">
                          Order Limits &amp; Overall Transaction Range (Backend Enforced)
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const cap = Math.max(parsedBuyAvail, parsedSellAvail);
                          if (cap > 0) setDeskForm((f) => ({ ...f, maxOrderUsdt: String(cap) }));
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-[11px] font-bold cursor-pointer"
                      >
                        Set Max Order = Available Balance ({Math.max(parsedBuyAvail, parsedSellAvail).toLocaleString()} USDT)
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-200">Minimum Order (USDT) *</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            required
                            value={deskForm.minOrderUsdt}
                            onChange={(e) => setDeskForm((f) => ({ ...f, minOrderUsdt: e.target.value }))}
                            className="w-full px-3.5 py-2.5 pr-16 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-base font-black outline-none focus:border-sky-500"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                            USDT
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Orders below this USDT amount are rejected by the API (e.g. 50 USDT).
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-200">Maximum Order (USDT) *</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            required
                            value={deskForm.maxOrderUsdt}
                            onChange={(e) => setDeskForm((f) => ({ ...f, maxOrderUsdt: e.target.value }))}
                            className="w-full px-3.5 py-2.5 pr-16 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-base font-black outline-none focus:border-sky-500"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                            USDT
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Cannot exceed Available Balance. Dynamically capped as live liquidity decreases.
                        </p>
                      </div>

                      {/* Live Transaction Range Preview */}
                      <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                        <div className="text-[10px] font-black uppercase tracking-wider text-sky-400">
                          Live Customer Transaction Range
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Buy USDT Range:</span>
                          <span className="font-mono font-bold text-emerald-400">
                            {parsedMinUsdt.toLocaleString()} – {effBuyMax.toLocaleString()} USDT
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">Buy Fiat Equiv:</span>
                          <span className="font-mono text-slate-200">
                            {formatFiatAmount(parsedMinUsdt * parsedBuyPrice, activeDesk.fiatCurrency)} –{' '}
                            {formatFiatAmount(effBuyMax * parsedBuyPrice, activeDesk.fiatCurrency)}
                          </span>
                        </div>
                        <div className="border-t border-slate-800/80 pt-1.5 flex items-center justify-between">
                          <span className="text-slate-400">Sell USDT Range:</span>
                          <span className="font-mono font-bold text-rose-400">
                            {parsedMinUsdt.toLocaleString()} – {effSellMax.toLocaleString()} USDT
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">Sell Fiat Equiv:</span>
                          <span className="font-mono text-slate-200">
                            {formatFiatAmount(parsedMinUsdt * parsedSellPrice, activeDesk.fiatCurrency)} –{' '}
                            {formatFiatAmount(effSellMax * parsedSellPrice, activeDesk.fiatCurrency)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {inlineValidationError && (
                      <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{inlineValidationError}</span>
                      </div>
                    )}
                  </div>

                  {/* Row 3: Payment Methods & Desk Terms */}
                  <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-300">
                        Accepted Priority Desk Payment Rails ({deskForm.paymentMethods.length} selected)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {availableRails.map((rail) => {
                          const checked = deskForm.paymentMethods.includes(rail);
                          return (
                            <button
                              key={rail}
                              type="button"
                              onClick={() =>
                                setDeskForm((f) => ({
                                  ...f,
                                  paymentMethods: checked
                                    ? f.paymentMethods.filter((r) => r !== rail)
                                    : [...f.paymentMethods, rail],
                                }))
                              }
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                checked
                                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {checked ? '✓ ' : '+ '}
                              {rail}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="space-y-1">
                        <label className="block font-bold text-slate-300">Buy Desk Terms (Shown to Buyers)</label>
                        <textarea
                          rows={2}
                          value={deskForm.buyTerms}
                          onChange={(e) => setDeskForm((f) => ({ ...f, buyTerms: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500 resize-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block font-bold text-slate-300">Sell Desk Terms (Shown to Sellers)</label>
                        <textarea
                          rows={2}
                          value={deskForm.sellTerms}
                          onChange={(e) => setDeskForm((f) => ({ ...f, sellTerms: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-rose-500 resize-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
                      <div className="text-[11px] text-slate-400">
                        {activeDesk.updatedAt ? (
                          <span>
                            Last saved:{' '}
                            <strong className="text-slate-200">
                              {new Date(activeDesk.updatedAt).toLocaleString()}
                            </strong>
                          </span>
                        ) : (
                          <span>Not manually saved yet — using default spot pricing until saved.</span>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={priorityDeskSaving || Boolean(inlineValidationError)}
                        className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/30 cursor-pointer disabled:opacity-50"
                      >
                        {priorityDeskSaving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        <span>
                          {priorityDeskSaving
                            ? 'Saving & Syncing Live Offers...'
                            : `Save ${activeDesk.fiatCurrency} Priority Desk Settings`}
                        </span>
                      </button>
                    </div>
                  </div>
                </form>
              ) : null}
            </div>
          );
        })()
      ) : (
        <div className="space-y-5">
          {/* Header Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/60 p-5 rounded-3xl border border-slate-800">
            <div>
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-blue-400" />
                <span>P2P Market Corridors &amp; Payment Rails Configuration</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Relationship hierarchy: <strong>Country &rarr; Supported Currencies &rarr; Allowed Payment Rails &rarr; Optional Cross-Border Corridors</strong>.
                Only currencies and payment methods enabled for a country corridor can be traded or selected by users.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddCorridorModal(true)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 border border-slate-700 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-blue-400" />
                <span>Add Country Corridor</span>
              </button>
              <button
                type="button"
                onClick={() => handleSaveCorridors()}
                disabled={corridorsSaving}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-blue-600/30 cursor-pointer disabled:opacity-50"
              >
                {corridorsSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save All Corridors</span>
              </button>
            </div>
          </div>

          {/* Corridors Grid */}
          {corridorsLoading ? (
            <div className="p-12 text-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-400 mb-2" />
              <p className="text-xs font-bold">Loading market corridors...</p>
            </div>
          ) : corridors.length === 0 ? (
            <div className="p-8 text-center text-slate-400 bg-slate-900 rounded-3xl border border-slate-800">
              No corridors configured. Click &quot;Add Country Corridor&quot; to configure your first market.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {corridors.map((c) => (
                <div
                  key={c.id}
                  className={`p-5 rounded-3xl border transition-all space-y-4 ${
                    c.enabled
                      ? 'bg-slate-900/90 border-slate-800 shadow-md'
                      : 'bg-slate-950/60 border-slate-800/60 opacity-60'
                  }`}
                >
                  {/* Top Header: Flag, Name, Code, Status & Priority Desk */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{c.flag}</span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-extrabold text-sm text-white">{c.countryName}</h4>
                          <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-mono text-[10px] font-bold">
                            {c.countryCode}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold border border-emerald-500/30">
                            {c.primaryCurrency}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">Corridor ID: {c.id}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCorridorEnabled(c.id)}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                          c.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        {c.enabled ? '✓ Enabled' : 'Paused / Off'}
                      </button>
                    </div>
                  </div>

                  {/* Priority Desk & Cross Border Toggles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.priorityDeskEnabled}
                          onChange={() => handleTogglePriorityDesk(c.id)}
                          className="rounded border-slate-700 text-blue-600 focus:ring-0"
                        />
                        <div>
                          <span className="font-bold text-slate-200">Avora Priority P2P Desk</span>
                          <p className="text-[10px] text-slate-400">Institutional fulfillment &amp; instant matching</p>
                        </div>
                      </label>
                      {c.priorityDeskEnabled && (
                        <button
                          type="button"
                          onClick={() => {
                            setP2pSubTab('priority-desk');
                            fetchPriorityDeskConfig(c.primaryCurrency);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold text-[11px] flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span>Configure USDT Prices, Liquidity &amp; Limits</span>
                          <span>&rarr;</span>
                        </button>
                      )}
                    </div>

                    <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.crossBorderAllowed}
                        onChange={() => handleToggleCrossBorder(c.id)}
                        className="rounded border-slate-700 text-blue-600 focus:ring-0"
                      />
                      <div>
                        <span className="font-bold text-slate-200">Cross-Border Corridors</span>
                        <p className="text-[10px] text-slate-400">Allow foreign currencies (e.g. USD, EUR)</p>
                      </div>
                    </label>
                  </div>

                  {/* Supported Currencies */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-300">
                        Supported Currencies ({c.supportedCurrencies.length})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Primary: <strong className="text-emerald-400">{c.primaryCurrency}</strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.supportedCurrencies.map((cur) => {
                        const isPrimary = cur === c.primaryCurrency;
                        return (
                          <span
                            key={cur}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                              isPrimary
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                : 'bg-slate-800 text-slate-200 border-slate-700'
                            }`}
                          >
                            <span>{cur}</span>
                            {isPrimary ? (
                              <span className="text-[9px] uppercase tracking-wider text-emerald-400">Primary</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRemoveCurrency(c.id, cur)}
                                className="text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                                title="Remove currency"
                              >
                                &times;
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newCurrencyInputs[c.id] || ''}
                        onChange={(e) => setNewCurrencyInputs({ ...newCurrencyInputs, [c.id]: e.target.value })}
                        placeholder="Add currency (e.g. USD, EUR, GBP)..."
                        className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs outline-none focus:border-blue-500 w-52"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCurrency(c.id)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 cursor-pointer"
                      >
                        + Add Currency
                      </button>
                    </div>
                  </div>

                  {/* Allowed Payment Rails */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-300">
                        Allowed P2P Payment Rails ({c.allowedPaymentMethods.length})
                      </span>
                      <span className="text-[10px] text-slate-400">Multi-select available for merchants</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.allowedPaymentMethods.map((rail) => (
                        <span
                          key={rail}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700"
                        >
                          <span>{rail}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveRail(c.id, rail)}
                            className="text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                            title="Remove rail"
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newRailInputs[c.id] || ''}
                        onChange={(e) => setNewRailInputs({ ...newRailInputs, [c.id]: e.target.value })}
                        placeholder="Add payment rail (e.g. IMPS, UPI, Zelle, SEPA)..."
                        className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-blue-500 flex-1 max-w-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddRail(c.id)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 cursor-pointer"
                      >
                        + Add Rail
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Modal to Add New Country Corridor */}
          {showAddCorridorModal && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl text-white">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <h3 className="text-base font-extrabold flex items-center gap-2">
                    <Globe className="w-4 h-4 text-blue-400" />
                    <span>Add New Country Corridor</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddCorridorModal(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Country Name</label>
                    <input
                      type="text"
                      required
                      value={addCorridorForm.countryName}
                      onChange={(e) => setAddCorridorForm({ ...addCorridorForm, countryName: e.target.value })}
                      placeholder="e.g. Singapore, Japan, Australia"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">Country Code (2 Letters)</label>
                      <input
                        type="text"
                        required
                        maxLength={4}
                        value={addCorridorForm.countryCode}
                        onChange={(e) => setAddCorridorForm({ ...addCorridorForm, countryCode: e.target.value.toUpperCase() })}
                        placeholder="e.g. SG, JP, AU"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">Flag Emoji</label>
                      <input
                        type="text"
                        value={addCorridorForm.flag}
                        onChange={(e) => setAddCorridorForm({ ...addCorridorForm, flag: e.target.value })}
                        placeholder="e.g. 🇸🇬"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-base outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Primary Domestic Currency</label>
                    <input
                      type="text"
                      required
                      value={addCorridorForm.primaryCurrency}
                      onChange={(e) => setAddCorridorForm({ ...addCorridorForm, primaryCurrency: e.target.value.toUpperCase() })}
                      placeholder="e.g. SGD, JPY, AUD"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Secondary / Cross-Border Currencies (Comma Separated)</label>
                    <input
                      type="text"
                      value={addCorridorForm.supportedCurrencies}
                      onChange={(e) => setAddCorridorForm({ ...addCorridorForm, supportedCurrencies: e.target.value })}
                      placeholder="e.g. USD, EUR"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Allowed Payment Rails (Comma Separated)</label>
                    <input
                      type="text"
                      value={addCorridorForm.allowedPaymentMethods}
                      onChange={(e) => setAddCorridorForm({ ...addCorridorForm, allowedPaymentMethods: e.target.value })}
                      placeholder="e.g. PayNow, FAST, Bank Transfer"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addCorridorForm.crossBorderAllowed}
                        onChange={(e) => setAddCorridorForm({ ...addCorridorForm, crossBorderAllowed: e.target.checked })}
                        className="rounded border-slate-700 text-blue-600 focus:ring-0"
                      />
                      <span>Allow Cross-Border Currencies</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addCorridorForm.priorityDeskEnabled}
                        onChange={(e) => setAddCorridorForm({ ...addCorridorForm, priorityDeskEnabled: e.target.checked })}
                        className="rounded border-slate-700 text-blue-600 focus:ring-0"
                      />
                      <span>Enable Avora Priority P2P Desk for this Corridor</span>
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddCorridorModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateCorridor}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                  >
                    Add Corridor
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ADMIN P2P ONBOARDING APPLICATION REVIEW MODAL */}
      {reviewingApp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitAppReview}
            className="bg-slate-950 border border-slate-800 rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl text-white"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-extrabold">Review P2P Verification — {reviewingApp.applicationCode}</h3>
                <p className="text-xs text-slate-400">{reviewingApp.user?.email}</p>
              </div>
              <button type="button" onClick={() => setReviewingApp(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 text-xs">
              <div>
                <span className="text-slate-400 font-bold">Source of Funds: </span>
                <span className="text-white font-semibold">{reviewingApp.sourceOfFunds}</span>
              </div>
              <p className="text-slate-300">{reviewingApp.sourceOfFundsDetails}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {(reviewingApp.documentUrls || []).map((url: string, idx: number) => (
                  <button
                    key={url + idx}
                    type="button"
                    onClick={() =>
                      openDocumentPreview(url, `P2P Verification Document #${idx + 1} — ${reviewingApp.applicationCode}`, reviewingApp, idx)
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 hover:border-amber-400 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Inspect Doc #{idx + 1}</span>
                  </button>
                ))}
                <label
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  title="Upload and attach an additional document to this application"
                >
                  <Upload className="w-3 h-3" />
                  <span>+ Attach Document</span>
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*,application/pdf"
                    onChange={(e) => handleDirectUploadToApp(reviewingApp.id, e)}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                onClick={() => setAppDecision('APPROVE')}
                className={`p-3 rounded-2xl border text-left cursor-pointer ${
                  appDecision === 'APPROVE'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <div className="font-bold text-white">Approve Application</div>
                <div className="text-[10px] mt-0.5">Enables P2P trading &amp; merchant bond lock</div>
              </button>
              <button
                type="button"
                onClick={() => setAppDecision('REJECT')}
                className={`p-3 rounded-2xl border text-left cursor-pointer ${
                  appDecision === 'REJECT'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <div className="font-bold text-white">Reject Application</div>
                <div className="text-[10px] mt-0.5">Keeps P2P disabled until applicant resubmits</div>
              </button>
            </div>

            {appDecision === 'APPROVE' && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={approveKycToo}
                  onChange={(e) => setApproveKycToo(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-500"
                />
                <span>Also approve user&apos;s platform KYC status (`kycStatus = APPROVED`) based on verified documents</span>
              </label>
            )}

            <div className="space-y-1 text-xs">
              <label className="font-bold text-slate-400 uppercase font-mono">
                Compliance Review Notes *
              </label>
              <textarea
                rows={2}
                required
                value={appReviewNotes}
                onChange={(e) => setAppReviewNotes(e.target.value)}
                placeholder="Document SOF/AML verification result..."
                className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white outline-none focus:border-emerald-500 resize-none"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-slate-400 uppercase font-mono">
                Admin 2FA Code (Required if 2FA Enabled)
              </label>
              <input
                type="text"
                maxLength={6}
                placeholder="6-digit OTP"
                value={modalApp2FaCode}
                onChange={(e) => setModalApp2FaCode(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white font-mono outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <button
                type="button"
                onClick={() => setReviewingApp(null)}
                className="py-2.5 rounded-xl border border-slate-800 text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingAppReview}
                className={`py-2.5 rounded-xl font-black text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  appDecision === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {submittingAppReview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{appDecision === 'APPROVE' ? 'Confirm Approval' : 'Confirm Rejection'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DISPUTE & EVIDENCE ADJUDICATION MODAL */}
      {resolveModalOpen && selectedOrder && (() => {
        const fiatCur = (selectedOrder.fiatCurrency || selectedOrder.offer?.fiatCurrency || 'USD').toUpperCase();
        const cryptoCur = (selectedOrder.cryptoCurrency || selectedOrder.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const slaInfo = formatCountdownMs(selectedOrder.disputeDeadlineAt, nowMs);
        const isFinalized = activeFinalStatuses.includes(selectedOrder.status);
        const messages = Array.isArray(selectedOrder.messages) ? selectedOrder.messages : [];

        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleExecuteResolution}
              className="bg-slate-950 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto my-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 sticky top-0 bg-slate-950 z-10">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-black">
                    <Scale className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-white">Adjudicate P2P Escrow Dispute</h3>
                    <p className="text-xs text-slate-400 font-mono">
                      {selectedOrder.orderCode} • {selectedOrder.status}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={() => setResolveModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 180-Min SLA Timer & Freeze Status Banner */}
              {(slaInfo || selectedOrder.isFrozen) && (
                <div className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
                  selectedOrder.isFrozen
                    ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                    : slaInfo?.isOverdue
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}>
                  <div className="flex items-center gap-2 font-bold">
                    {selectedOrder.isFrozen ? <Snowflake className="w-4 h-4 shrink-0" /> : <Clock className="w-4 h-4 shrink-0" />}
                    <span>
                      {selectedOrder.isFrozen
                        ? `FROZEN HOLD: ${selectedOrder.frozenReason || 'Compliance review active'}`
                        : `180-Min Dispute SLA: ${slaInfo?.label}`}
                    </span>
                  </div>
                  {selectedOrder.disputedAt && (
                    <span className="text-[10px] font-mono opacity-80">
                      Opened {new Date(selectedOrder.disputedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              )}

              {/* Order Summary & Timestamps */}
              <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Buyer:</span>
                  <span className="text-white font-bold">{selectedOrder.buyer?.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Seller:</span>
                  <span className="text-white font-bold">{selectedOrder.seller?.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Payment Rail &amp; Ref:</span>
                  <span className="text-slate-200 font-mono">
                    {selectedOrder.selectedPaymentMethod || 'Bank Transfer'}
                    {selectedOrder.paymentReference ? ` • Ref: ${selectedOrder.paymentReference}` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Timeline:</span>
                  <span className="text-[11px] text-slate-300 font-mono">
                    Created {new Date(selectedOrder.createdAt).toLocaleString()}
                    {selectedOrder.paidAt ? ` • Paid ${new Date(selectedOrder.paidAt).toLocaleTimeString()}` : ''}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800 pt-1.5">
                  <span className="text-slate-400">Locked Escrow:</span>
                  <span className="text-amber-400 font-bold font-mono">
                    {formatCryptoDisplay(selectedOrder.cryptoAmount, cryptoCur)} {cryptoCur} ({formatFiatAmount(selectedOrder.fiatAmount, fiatCur)})
                  </span>
                </div>
              </div>

              {/* Dispute Reason */}
              {selectedOrder.disputeReason && (
                <div className="p-3.5 bg-rose-950/25 border border-rose-500/30 rounded-2xl space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 text-rose-300 font-bold uppercase text-[10px] font-mono">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Dispute Reason / Claim</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">{selectedOrder.disputeReason}</p>
                </div>
              )}

              {/* Payment Proof Section */}
              <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-400 uppercase font-mono flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Uploaded Payment Receipt</span>
                  </span>
                  {selectedOrder.paymentProofUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        openDocumentPreview(
                          selectedOrder.paymentProofUrl,
                          `Payment Proof Receipt — ${selectedOrder.orderCode}`,
                          null,
                          undefined,
                          selectedOrder
                        )
                      }
                      className="text-amber-400 hover:underline flex items-center gap-1 cursor-pointer text-[11px]"
                    >
                      <span>Open Fullscreen</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {selectedOrder.paymentProofUrl ? (
                  isPdfAttachment(selectedOrder.paymentProofUrl) ? (
                    <div className="rounded-xl border border-slate-800 bg-black p-3 space-y-2 text-center">
                      <p className="text-xs text-slate-300 font-semibold">PDF Payment Proof Attached</p>
                      <a
                        href={resolveMediaUrl(selectedOrder.paymentProofUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/20 text-amber-300 border border-amber-500/30 font-bold hover:underline"
                      >
                        <span>Open PDF Receipt in Browser</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ) : (
                    <div className="rounded-xl overflow-hidden border border-slate-800 bg-black max-h-48 flex items-center justify-center">
                      <img
                        src={resolveMediaUrl(selectedOrder.paymentProofUrl)}
                        alt="Buyer Payment Proof"
                        className="max-h-48 object-contain"
                      />
                    </div>
                  )
                ) : (
                  <p className="text-slate-500 italic text-[11px]">No separate receipt image attached at payment confirmation (check chat attachments below).</p>
                )}
              </div>

              {/* Full Buyer-Seller Chat Transcript */}
              <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-400 uppercase font-mono flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                    <span>Trade Chat Transcript ({messages.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setResolveModalOpen(false);
                      handleOpenAdminOrderChat(selectedOrder);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Open Live Chat</span>
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {messages.length === 0 ? (
                    <p className="text-slate-500 italic text-[11px]">No chat messages logged on this order.</p>
                  ) : (
                    messages.map((m: any) => {
                      const isSys = m.senderId === 'SYSTEM';
                      const senderLabel = isSys
                        ? 'SYSTEM'
                        : m.senderId === selectedOrder.buyerId
                        ? `Buyer (${selectedOrder.buyer?.firstName || 'Buyer'})`
                        : `Seller (${selectedOrder.seller?.firstName || 'Seller'})`;
                      return (
                        <div key={m.id} className={`p-2 rounded-xl text-[11px] ${
                          isSys ? 'bg-slate-950 text-slate-400 border border-slate-800/80' : 'bg-slate-800/70 text-slate-100'
                        }`}>
                          <div className="flex justify-between text-[10px] font-bold mb-0.5 opacity-80">
                            <span>{senderLabel}</span>
                            <span className="font-mono">{new Date(m.createdAt).toLocaleTimeString()}</span>
                          </div>
                          <p>{m.message}</p>
                          {m.attachmentUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                openDocumentPreview(
                                  m.attachmentUrl,
                                  `Trade Chat Attachment — ${selectedOrder.orderCode}`,
                                  null,
                                  undefined,
                                  selectedOrder
                                )
                              }
                              className="mt-1 text-[10px] text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>View Chat Attachment</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {!isFinalized && (
                <>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Arbitration Decision</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setResolution('RELEASE_TO_BUYER')}
                        className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                          resolution === 'RELEASE_TO_BUYER'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-bold text-xs text-white">Release to Buyer</div>
                        <p className="text-[10px] text-slate-400 mt-0.5">Valid fiat payment proof confirmed</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setResolution('REFUND_TO_SELLER')}
                        className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                          resolution === 'REFUND_TO_SELLER'
                            ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-bold text-xs text-white">Refund / Cancel to Seller</div>
                        <p className="text-[10px] text-slate-400 mt-0.5">Unpaid or unverified claim</p>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                      Mandatory Dispute Ruling Justification <span className="text-rose-400">*</span>
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder="e.g. Verified UTR receipt in chat matching exact bank settlement"
                      value={resolveReason}
                      onChange={(e) => setResolveReason(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-amber-500 resize-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                      Admin 2FA Code (Required if 2FA Enabled on Your Account)
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="6-digit OTP (if enabled)"
                      value={modal2FaCode}
                      onChange={(e) => setModal2FaCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white font-mono text-xs outline-none focus:border-amber-500"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResolveModalOpen(false)}
                  className={`${isFinalized ? 'col-span-2' : ''} w-full py-2.5 rounded-xl border border-slate-800 text-slate-400 hover:text-white text-xs font-bold cursor-pointer`}
                >
                  {isFinalized ? 'Close Audit View' : 'Cancel'}
                </button>
                {!isFinalized && (
                  <button
                    type="submit"
                    disabled={resolving}
                    className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black shadow-lg shadow-amber-600/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {resolving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Execute Ruling</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        );
      })()}

      {/* ADMIN LIVE P2P ORDER CHAT MODAL (Message Buyer & Seller directly for UPI / Bank / Payment Proof) */}
      {chatModalOrder && (() => {
        const meta = chatModalMeta;
        const fiatCur = (meta?.fiatCurrency || chatModalOrder.fiatCurrency || chatModalOrder.offer?.fiatCurrency || 'USD').toUpperCase();
        const cryptoCur = (meta?.cryptoCurrency || chatModalOrder.cryptoCurrency || chatModalOrder.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const buyerName =
          meta?.buyer?.name ||
          `${chatModalOrder.buyer?.firstName || ''} ${chatModalOrder.buyer?.lastName || ''}`.trim() ||
          chatModalOrder.buyer?.email ||
          'Buyer';
        const sellerName =
          meta?.seller?.name ||
          `${chatModalOrder.seller?.firstName || ''} ${chatModalOrder.seller?.lastName || ''}`.trim() ||
          chatModalOrder.seller?.email ||
          'Seller';
        const buyerIsTreasury =
          Boolean(meta?.buyer?.isTreasury) ||
          String(chatModalOrder.buyer?.email || '').toLowerCase() === 'treasury@avorabank.com';
        const sellerIsTreasury =
          Boolean(meta?.seller?.isTreasury) ||
          String(chatModalOrder.seller?.email || '').toLowerCase() === 'treasury@avorabank.com';
        const liveStatus = meta?.status || chatModalOrder.status;
        const canFulfillFromChat =
          fiatCur === 'INR' && !activeFinalStatuses.includes(liveStatus);
        const formattedFiat = formatFiatAmount(meta?.fiatAmount || chatModalOrder.fiatAmount, fiatCur);
        const formattedCrypto = formatCryptoDisplay(meta?.cryptoAmount || chatModalOrder.cryptoAmount, cryptoCur);
        const paymentRail = meta?.selectedPaymentMethod || chatModalOrder.selectedPaymentMethod || 'Bank Transfer';
        const offerPaymentDetails = meta?.offerPaymentDetails || chatModalOrder.offer?.paymentDetails || null;
        const paymentProofUrl = meta?.paymentProofUrl || chatModalOrder.paymentProofUrl || null;

        const quickTemplates = [
          {
            label: 'Ask for UPI / Bank Details',
            text: `Hello, this is Avora Settlement Desk. Please share your ${paymentRail} / UPI ID or Bank Account details (Account Holder Name, Account No., IFSC / Bank Name) here so we can process your ${formattedFiat} payout for order ${chatModalOrder.orderCode}.`,
          },
          {
            label: 'Request Payment Proof / UTR',
            text: `Hello, this is Avora Settlement Desk. Please share your ${paymentRail} payment screenshot and UTR / reference number for ${formattedFiat} so we can verify and release ${formattedCrypto} ${cryptoCur}.`,
          },
          {
            label: 'Confirm Payout Sent',
            text: `Your ${formattedFiat} payout via ${paymentRail} has been initiated to the details shared. Please confirm receipt so we can finalize order ${chatModalOrder.orderCode}.`,
          },
        ];

        return (
          <div
            onClick={() => setChatModalOrder(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-950 border border-slate-800 rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden text-white"
            >
              {/* Sticky Header */}
              <div className="shrink-0 px-5 py-4 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                        Admin P2P Trade Chat
                      </h3>
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-amber-300 font-mono text-[10px] font-bold">
                        {chatModalOrder.orderCode}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                        {liveStatus}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                      {formattedCrypto} {cryptoCur} ({formattedFiat}) • Rail: {paymentRail} • Live syncing every 4s
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChatModalOrder(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Counterparty & Payment Info Banner */}
              <div className="shrink-0 px-5 py-3 bg-slate-900/50 border-b border-slate-800 space-y-2 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center justify-between">
                      <span>Buyer (Recipient of {cryptoCur})</span>
                      {buyerIsTreasury && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[9px]">
                          TREASURY
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-white truncate mt-0.5">{buyerName}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {meta?.buyer?.email || chatModalOrder.buyer?.email}
                      {(meta?.buyer?.phone || chatModalOrder.buyer?.phone) ? ` • ${meta?.buyer?.phone || chatModalOrder.buyer?.phone}` : ''}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center justify-between">
                      <span>Seller (Escrow Maker / {fiatCur} Receiver)</span>
                      {sellerIsTreasury && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[9px]">
                          TREASURY
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-white truncate mt-0.5">{sellerName}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {meta?.seller?.email || chatModalOrder.seller?.email}
                      {(meta?.seller?.phone || chatModalOrder.seller?.phone) ? ` • ${meta?.seller?.phone || chatModalOrder.seller?.phone}` : ''}
                    </div>
                  </div>
                </div>

                {(offerPaymentDetails || paymentProofUrl || meta?.paymentReference || chatModalOrder.paymentReference) && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="space-y-0.5 min-w-0">
                      {offerPaymentDetails && (
                        <div className="text-amber-200">
                          <span className="font-bold">Offer Payment Details:</span> {offerPaymentDetails}
                        </div>
                      )}
                      {(meta?.paymentReference || chatModalOrder.paymentReference) && (
                        <div className="text-slate-300 font-mono text-[10px]">
                          Ref / UTR: {meta?.paymentReference || chatModalOrder.paymentReference}
                        </div>
                      )}
                    </div>
                    {paymentProofUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          openDocumentPreview(
                            paymentProofUrl,
                            `Payment Proof Receipt — ${chatModalOrder.orderCode}`,
                            null,
                            undefined,
                            chatModalOrder
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <FileCheck className="w-3.5 h-3.5" />
                        <span>View Proof</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Recipient Target Selector */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] font-mono uppercase text-slate-400 mr-1">Notify:</span>
                  {(!buyerIsTreasury && !sellerIsTreasury) && (
                    <button
                      type="button"
                      onClick={() => setChatTargetParty('ALL')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                        chatTargetParty === 'ALL'
                          ? 'bg-sky-600 text-white border-sky-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      Both Buyer &amp; Seller
                    </button>
                  )}
                  {!buyerIsTreasury && (
                    <button
                      type="button"
                      onClick={() => setChatTargetParty('BUYER')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                        chatTargetParty === 'BUYER'
                          ? 'bg-sky-600 text-white border-sky-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      Buyer ({buyerName})
                    </button>
                  )}
                  {!sellerIsTreasury && (
                    <button
                      type="button"
                      onClick={() => setChatTargetParty('SELLER')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                        chatTargetParty === 'SELLER'
                          ? 'bg-sky-600 text-white border-sky-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      Seller ({sellerName})
                    </button>
                  )}
                </div>
              </div>

              {/* Live Chat Stream */}
              <div
                ref={chatScrollRef}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3 bg-slate-950"
              >
                {chatModalLoading && chatModalMessages.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-sky-400" />
                    <span>Loading live order chat...</span>
                  </div>
                ) : chatModalMessages.length === 0 ? (
                  <div className="py-10 text-center text-slate-500 text-xs space-y-1">
                    <MessageSquare className="w-7 h-7 mx-auto opacity-40" />
                    <p>No messages yet on this order.</p>
                    <p className="text-[11px] text-slate-400">
                      Use a quick template below or type a message to ask for UPI ID / Bank details.
                    </p>
                  </div>
                ) : (
                  chatModalMessages.map((m: any) => {
                    const isSys = m.isSystem || m.senderId === 'SYSTEM';
                    const isAdminMsg =
                      !isSys &&
                      (m.isAdmin ||
                        m.senderRole === 'ADMIN' ||
                        (m.senderId !== chatModalOrder.buyerId && m.senderId !== chatModalOrder.sellerId));
                    const isBuyerMsg = !isSys && !isAdminMsg && m.senderId === chatModalOrder.buyerId;
                    const label = isSys
                      ? 'Avora Escrow System'
                      : isAdminMsg
                      ? 'Avora Settlement Desk (Admin)'
                      : isBuyerMsg
                      ? `Buyer • ${buyerName}`
                      : `Seller • ${sellerName}`;
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isSys ? 'justify-center' : isAdminMsg ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] p-3 rounded-2xl text-xs leading-relaxed space-y-1.5 ${
                            isSys
                              ? 'bg-slate-900/90 border border-slate-800 text-slate-400 text-[11px] max-w-[92%]'
                              : isAdminMsg
                              ? 'bg-sky-600/90 text-white rounded-br-none shadow-md'
                              : isBuyerMsg
                              ? 'bg-slate-900 border border-emerald-500/30 text-slate-100 rounded-bl-none'
                              : 'bg-slate-900 border border-amber-500/30 text-slate-100 rounded-bl-none'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] font-bold opacity-85">
                            <span>{label}</span>
                            <span className="font-mono">
                              {m.time || (m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap break-words">{m.message}</p>
                          {m.attachmentUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                openDocumentPreview(
                                  m.attachmentUrl,
                                  `Chat Attachment — ${chatModalOrder.orderCode}`,
                                  null,
                                  undefined,
                                  chatModalOrder
                                )
                              }
                              className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/30 border border-white/15 text-amber-300 hover:underline text-[11px] font-bold cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>View Attached Receipt / Image</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Quick Templates + Composer + Footer Actions */}
              <div className="shrink-0 p-4 border-t border-slate-800 bg-slate-900/90 space-y-2.5">
                {chatError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                    {chatError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  {quickTemplates.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      disabled={chatSending}
                      onClick={() => setChatInput(tpl.text)}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-sky-300 border border-sky-500/30 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                      title="Fill message box with template (you can edit before sending)"
                    >
                      + {tpl.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendAdminChatMessage} className="flex items-center gap-2">
                  <input
                    ref={chatFileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleUploadAdminChatAttachment}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => chatFileInputRef.current?.click()}
                    disabled={chatUploading || chatSending}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-sky-500 text-slate-300 hover:text-sky-400 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    title="Attach payment screenshot or PDF receipt"
                  >
                    {chatUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                  </button>
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask for UPI ID / bank details, or confirm INR payout..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || chatSending}
                    className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {chatSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Send</span>
                  </button>
                </form>

                {canFulfillFromChat && (
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80">
                    <span className="text-[11px] text-slate-400">
                      Once {paymentRail} details are confirmed &amp; INR settled:
                    </span>
                    <button
                      type="button"
                      disabled={fulfillingId === chatModalOrder.id}
                      onClick={async () => {
                        await handleFulfillPriorityOrder(chatModalOrder);
                        await fetchAdminOrderChat(chatModalOrder.id, false);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                    >
                      <Zap className="w-3.5 h-3.5 fill-white" />
                      <span>{fulfillingId === chatModalOrder.id ? 'Releasing...' : '⚡ Fulfill & Release Escrow'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* PROOF / DOCUMENT PREVIEW MODAL */}
      {proofModalUrl && (
        <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-3xl w-full max-h-[90dvh] overflow-y-auto overscroll-contain my-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-base font-extrabold text-white truncate flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{proofModalTitle}</span>
                </h3>
                {proofModalOrder && (
                  <p className="text-xs text-slate-400 font-mono">
                    Order: <span className="text-amber-400 font-bold">{proofModalOrder.orderCode}</span>
                    {proofModalOrder.paymentReference && (
                      <span className="ml-2 text-slate-300">Ref: {proofModalOrder.paymentReference}</span>
                    )}
                  </p>
                )}
                {proofModalApp && (
                  <p className="text-xs text-slate-400">
                    Applicant: <span className="text-slate-200 font-bold">{proofModalApp.user?.email || 'N/A'}</span> ({proofModalApp.applicationCode})
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={proofModalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-400 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>Open in New Tab</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setProofModalUrl(null);
                    setProofModalApp(null);
                    setProofModalOrder(null);
                    setProofModalRawUrl(null);
                    setReuploadPromptOpen(false);
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* If Order Context is available, display Verified Settlement Audit Card */}
            {proofModalOrder && (
              <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-black font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{proofModalOrder.status || 'VERIFIED SETTLEMENT'}</span>
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-300">
                      ID: {proofModalOrder.orderCode}
                    </span>
                  </div>
                  {proofModalOrder.paymentReference && (
                    <div className="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-lg">
                      Bank Ref: {proofModalOrder.paymentReference}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Fiat Paid</span>
                    <p className="font-mono font-black text-white text-sm">
                      {parseFloat(proofModalOrder.fiatAmount || '0').toLocaleString()} {proofModalOrder.fiatCurrency || 'LKR'}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Crypto Released</span>
                    <p className="font-mono font-black text-emerald-400 text-sm">
                      {proofModalOrder.cryptoAmount} {proofModalOrder.cryptoAsset || 'USDT'}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Payment Rail</span>
                    <p className="font-bold text-slate-200 truncate">
                      {proofModalOrder.paymentMethod || 'Bank Transfer'}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-400 uppercase font-mono">Timestamp</span>
                    <p className="font-mono text-slate-300 text-[11px]">
                      {proofModalOrder.createdAt ? new Date(proofModalOrder.createdAt).toLocaleString() : 'Verified'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <div>
                    Buyer: <span className="text-white font-semibold">{proofModalOrder.buyer?.firstName || ''} {proofModalOrder.buyer?.lastName || ''} ({proofModalOrder.buyer?.email || 'N/A'})</span>
                  </div>
                  <div>
                    Seller: <span className="text-white font-semibold">{proofModalOrder.seller?.firstName || ''} {proofModalOrder.seller?.lastName || ''} ({proofModalOrder.seller?.email || 'N/A'})</span>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-2xl overflow-hidden border border-slate-800 max-h-[60vh] min-h-[260px] flex items-center justify-center bg-black/60 p-2 relative">
              {isPdfAttachment(proofModalUrl) ? (
                <iframe src={proofModalUrl} title={proofModalTitle} className="w-full h-[55vh] bg-white rounded-xl" />
              ) : proofLoadError ? (
                <div className="p-6 text-center space-y-3 max-w-md">
                  <ShieldCheck className="w-10 h-10 text-emerald-400 mx-auto" />
                  <p className="text-sm font-bold text-white">
                    {proofModalOrder ? 'Institutional Settlement Record' : 'Legacy File Ingestion Record'}
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {proofModalOrder
                      ? 'Transaction reference and settlement hashes are authenticated in Avora Bank Core Ledger. Click below to view the official SVG compliance archive certificate.'
                      : 'This file was ingested into the platform archive. You can upload a replacement verified document below, or request fresh documentation from the applicant.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <a
                      href={proofModalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View Compliance Archive Certificate</span>
                    </a>
                    {proofModalApp && (
                      <button
                        type="button"
                        onClick={() => replacementInputRef.current?.click()}
                        disabled={uploadingReplacement}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
                      >
                        {uploadingReplacement ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        <span>Upload Replacement Document</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <img
                  src={proofModalUrl}
                  alt={proofModalTitle}
                  onError={() => setProofLoadError(true)}
                  className="max-h-[58vh] object-contain rounded-xl shadow-lg"
                />
              )}
            </div>

            {/* Document Management Action Bar (when reviewing an application) */}
            {proofModalApp && (
              <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                <input
                  type="file"
                  ref={replacementInputRef}
                  onChange={handleUploadReplacement}
                  className="hidden"
                  accept="image/*,application/pdf"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => replacementInputRef.current?.click()}
                    disabled={uploadingReplacement}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                    title="Upload and permanently replace this document on the application"
                  >
                    {uploadingReplacement ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadingReplacement ? 'Uploading...' : 'Upload Replacement Doc'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReuploadPromptOpen(!reuploadPromptOpen)}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    title="Notify user to submit fresh documents from their P2P Member dashboard"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Request Re-upload from User</span>
                  </button>
                </div>

                {proofModalApp.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Approve P2P verification for ${proofModalApp.user?.email || 'applicant'} (${proofModalApp.applicationCode})?`)) return;
                      setSubmittingAppReview(true);
                      try {
                        await api.post(`/admin/p2p/applications/${proofModalApp.id}/review`, {
                          decision: 'APPROVE',
                          reviewNotes: 'Verified by Compliance Officer. Supporting verification documentation reviewed.',
                          approveKyc: true,
                        });
                        setApplications((prev) =>
                          prev.map((a) => (a.id === proofModalApp.id ? { ...a, status: 'APPROVED' } : a))
                        );
                        if (reviewingApp && reviewingApp.id === proofModalApp.id) {
                          setReviewingApp({ ...reviewingApp, status: 'APPROVED' });
                        }
                        setProofModalUrl(null);
                        setProofModalApp(null);
                        onFeedback({
                          type: 'success',
                          text: `P2P verification approved for ${proofModalApp.user?.email || 'applicant'}!`,
                        });
                      } catch (err: any) {
                        onFeedback({
                          type: 'error',
                          text: extractErrorMessage(err, 'Failed to approve application.'),
                        });
                      } finally {
                        setSubmittingAppReview(false);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Merchant</span>
                  </button>
                )}
              </div>
            )}

            {/* Re-upload Note Input Drawer */}
            {reuploadPromptOpen && proofModalApp && (
              <div className="p-3.5 rounded-2xl bg-rose-950/30 border border-rose-500/30 space-y-2 text-xs">
                <p className="font-bold text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Request Updated Documentation from {proofModalApp.user?.email}</span>
                </p>
                <input
                  type="text"
                  placeholder="Reason for requesting new document (e.g. Please provide a clear ID photo or recent bank statement)..."
                  value={reuploadReason}
                  onChange={(e) => setReuploadReason(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 outline-none focus:border-rose-400"
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReuploadPromptOpen(false)}
                    className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestReupload}
                    disabled={requestingReupload}
                    className="px-3.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {requestingReupload ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                    <span>Send Re-upload Request</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin Credibility & Trust Profile Manager Modal */}
      <AdminCredibilityModal
        isOpen={Boolean(credibilityModalUser)}
        onClose={() => setCredibilityModalUser(null)}
        user={credibilityModalUser}
        onSuccess={() => onRefresh()}
      />
    </div>
  );
}
