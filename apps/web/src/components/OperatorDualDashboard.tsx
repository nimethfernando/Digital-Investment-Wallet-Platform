'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { api, extractErrorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { exportToCsv } from '../lib/exportUtils';
import {
  Building2,
  Globe,
  MapPin,
  Banknote,
  Sliders,
  QrCode,
  Download,
  RefreshCw,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  ArrowDownLeft,
  ShieldCheck,
  Edit3,
  Power,
  X,
  Save,
  TrendingUp,
} from 'lucide-react';

interface OperatorDualDashboardProps {
  mode?: 'BOTH' | 'OTC_ONLY' | 'P2P_ONLY';
  onOpenCounterTerminal?: () => void;
  onOpenManageOtcDesk?: () => void;
  onOpenCounterOrder?: (order: any) => void;
}

export default function OperatorDualDashboard({
  mode = 'BOTH',
  onOpenCounterTerminal,
  onOpenManageOtcDesk,
  onOpenCounterOrder,
}: OperatorDualDashboardProps) {
  const { user, updateAvailability } = useAuth();
  const [activeSection, setActiveSection] = useState<'OTC' | 'P2P'>(
    mode === 'P2P_ONLY' ? 'P2P' : 'OTC'
  );

  // OTC Dashboard State (Section 4A)
  const [otcData, setOtcData] = useState<any | null>(null);
  const [otcLoading, setOtcLoading] = useState(false);
  const [otcToggling, setOtcToggling] = useState(false);
  const [otcViewTab, setOtcViewTab] = useState<'INCOMING' | 'HISTORY'>('INCOMING');

  // Quick OTC Limits & Location Editor State
  const [editOtcLimitsOpen, setEditOtcLimitsOpen] = useState(false);
  const [editOtcCity, setEditOtcCity] = useState('');
  const [editOtcAddress, setEditOtcAddress] = useState('');
  const [editOtcMinTx, setEditOtcMinTx] = useState('');
  const [editOtcMaxTx, setEditOtcMaxTx] = useState('');
  const [editOtcIncomingCap, setEditOtcIncomingCap] = useState('');
  const [editOtcDailyLimit, setEditOtcDailyLimit] = useState('');
  const [editOtcInrLiq, setEditOtcInrLiq] = useState('');
  const [editOtcBuyPrice, setEditOtcBuyPrice] = useState('');
  const [editOtcSellPrice, setEditOtcSellPrice] = useState('');
  const [savingOtcQuick, setSavingOtcQuick] = useState(false);

  // P2P Dashboard State (Section 4B)
  const [p2pData, setP2pData] = useState<any | null>(null);
  const [p2pLoading, setP2pLoading] = useState(false);
  const [p2pToggling, setP2pToggling] = useState(false);
  const [p2pViewTab, setP2pViewTab] = useState<'OFFERS' | 'PENDING' | 'COMPLETED' | 'HISTORY'>('OFFERS');

  // Quick P2P Offer Editor Modal State
  const [editingOffer, setEditingOffer] = useState<any | null>(null);
  const [offerPriceInput, setOfferPriceInput] = useState('');
  const [offerAvailInput, setOfferAvailInput] = useState('');
  const [offerMinUsdtInput, setOfferMinUsdtInput] = useState('');
  const [offerMaxUsdtInput, setOfferMaxUsdtInput] = useState('');
  const [savingOffer, setSavingOffer] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchOtcDashboard = useCallback(async () => {
    if (!user || mode === 'P2P_ONLY') return;
    setOtcLoading(true);
    try {
      const res = await api.get('/otc/operator-dashboard');
      if (res.data?.success && res.data?.data) {
        setOtcData(res.data.data);
      }
    } catch {
      // ignore if user has no OTC desk
    } finally {
      setOtcLoading(false);
    }
  }, [user, mode]);

  const fetchP2pDashboard = useCallback(async () => {
    if (!user || mode === 'OTC_ONLY') return;
    setP2pLoading(true);
    try {
      const res = await api.get('/p2p/operator-dashboard');
      if (res.data?.success && res.data?.data) {
        setP2pData(res.data.data);
      }
    } catch {
      // ignore
    } finally {
      setP2pLoading(false);
    }
  }, [user, mode]);

  useEffect(() => {
    fetchOtcDashboard();
    fetchP2pDashboard();
  }, [fetchOtcDashboard, fetchP2pDashboard]);

  // Keep Section A (OTC Counter) & Section B (P2P Online/Offline) 100% synced with top banners & Navbar pills
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOtcSync = () => {
      fetchOtcDashboard();
    };
    const onP2pSync = () => {
      fetchP2pDashboard();
    };
    window.addEventListener('avora-otc-desk-updated', onOtcSync);
    window.addEventListener('avora-availability-updated', onP2pSync);
    return () => {
      window.removeEventListener('avora-otc-desk-updated', onOtcSync);
      window.removeEventListener('avora-availability-updated', onP2pSync);
    };
  }, [fetchOtcDashboard, fetchP2pDashboard]);

  // Independent OTC Counter Open/Closed Toggle (NEVER touches P2P Online/Offline!)
  const handleToggleOtcCounter = async () => {
    if (!otcData?.desk) return;
    setOtcToggling(true);
    setFeedback(null);
    try {
      const nextOpen = otcData.counterStatus !== 'OPEN';
      const res = await api.patch('/otc/my-desk', { isOnline: nextOpen });
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: `OTC Counter is now ${nextOpen ? 'OPEN' : 'CLOSED'} (your P2P Marketplace status was not changed).`,
        });
        await fetchOtcDashboard();
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('avora_otc_sync_ts', String(Date.now()));
          } catch {}
          window.dispatchEvent(new Event('avora-otc-desk-updated'));
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: extractErrorMessage(err, 'Failed to toggle OTC Counter status.') });
    } finally {
      setOtcToggling(false);
    }
  };

  // Independent P2P Online/Offline Toggle (NEVER opens or closes OTC Counter!)
  const handleToggleP2pStatus = async () => {
    if (!p2pData) return;
    setP2pToggling(true);
    setFeedback(null);
    try {
      const nextOnline = p2pData.p2pOnlineStatus !== 'ONLINE';
      await updateAvailability(nextOnline);
      setFeedback({
        type: 'success',
        text: `P2P Marketplace status is now ${nextOnline ? 'ONLINE' : 'OFFLINE'} (your OTC Counter status was not changed).`,
      });
      await fetchP2pDashboard();
    } catch (err: any) {
      setFeedback({ type: 'error', text: extractErrorMessage(err, 'Failed to toggle P2P status.') });
    } finally {
      setP2pToggling(false);
    }
  };

  const openQuickOtcEditor = () => {
    if (!otcData?.desk) return;
    const d = otcData.desk;
    const primary = otcData.primaryFiat || 'INR';
    setEditOtcCity(d.city || '');
    setEditOtcAddress(d.locationAddress || '');
    setEditOtcMinTx(d.otcLimits?.minTransactionUsdt ? String(d.otcLimits.minTransactionUsdt) : '');
    setEditOtcMaxTx(d.otcLimits?.maxTransactionUsdt ? String(d.otcLimits.maxTransactionUsdt) : '');
    setEditOtcIncomingCap(d.otcLimits?.incomingUsdtCapacity ? String(d.otcLimits.incomingUsdtCapacity) : '');
    setEditOtcDailyLimit(d.otcLimits?.dailyUsdtLimit ? String(d.otcLimits.dailyUsdtLimit) : '');
    setEditOtcInrLiq(d.fiatLiquidity?.[primary] ? String(d.fiatLiquidity[primary]) : '');
    setEditOtcBuyPrice(d.customRates?.[primary]?.sellRate ? String(d.customRates[primary].sellRate) : '');
    setEditOtcSellPrice(d.customRates?.[primary]?.buyRate ? String(d.customRates[primary].buyRate) : '');
    setEditOtcLimitsOpen(true);
  };

  const handleSaveQuickOtc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otcData?.desk) return;
    setSavingOtcQuick(true);
    setFeedback(null);
    try {
      const primary = otcData.primaryFiat || 'INR';
      const existingLiquidity = { ...(otcData.desk.fiatLiquidity || {}) };
      if (editOtcInrLiq.trim() && Number(editOtcInrLiq) > 0) {
        existingLiquidity[primary] = Number(editOtcInrLiq);
      } else {
        delete existingLiquidity[primary];
      }

      const existingRates = { ...(otcData.desk.customRates || {}) };
      const buyP = Number(editOtcBuyPrice);
      const sellP = Number(editOtcSellPrice);
      if ((Number.isFinite(buyP) && buyP > 0) || (Number.isFinite(sellP) && sellP > 0)) {
        existingRates[primary] = {
          ...(Number.isFinite(sellP) && sellP > 0 ? { buyRate: sellP } : {}),
          ...(Number.isFinite(buyP) && buyP > 0 ? { sellRate: buyP } : {}),
        };
      }

      const res = await api.patch('/otc/my-desk', {
        city: editOtcCity.trim() || undefined,
        locationAddress: editOtcAddress.trim() || undefined,
        fiatLiquidity: existingLiquidity,
        customRates: existingRates,
        otcLimits: {
          minTransactionUsdt: editOtcMinTx.trim() ? Number(editOtcMinTx) : null,
          maxTransactionUsdt: editOtcMaxTx.trim() ? Number(editOtcMaxTx) : null,
          incomingUsdtCapacity: editOtcIncomingCap.trim() ? Number(editOtcIncomingCap) : null,
          dailyUsdtLimit: editOtcDailyLimit.trim() ? Number(editOtcDailyLimit) : null,
        },
      });
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: 'OTC Counter location, pricing, INR liquidity & limits updated (P2P limits untouched).',
        });
        setEditOtcLimitsOpen(false);
        await fetchOtcDashboard();
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('avora_otc_sync_ts', String(Date.now()));
          } catch {}
          window.dispatchEvent(new Event('avora-otc-desk-updated'));
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: extractErrorMessage(err, 'Failed to save OTC Counter controls.') });
    } finally {
      setSavingOtcQuick(false);
    }
  };

  const handleToggleOfferStatus = async (offer: any) => {
    setFeedback(null);
    try {
      const nextStatus = offer.status === 'OPEN' ? 'PAUSED' : 'OPEN';
      const res = await api.patch(`/p2p/offers/${offer.id}`, { status: nextStatus });
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: `P2P Offer ${offer.offerCode} is now ${nextStatus} (OTC Counter limits untouched).`,
        });
        await fetchP2pDashboard();
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: extractErrorMessage(err, 'Failed to update P2P offer status.') });
    }
  };

  const openOfferEditor = (offer: any) => {
    setEditingOffer(offer);
    setOfferPriceInput(String(offer.price || ''));
    setOfferAvailInput(String(offer.availableAmount || ''));
    setOfferMinUsdtInput(String(offer.minUsdt || ''));
    setOfferMaxUsdtInput(String(offer.maxUsdt || ''));
  };

  const handleSaveOfferEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOffer) return;
    setSavingOffer(true);
    setFeedback(null);
    try {
      const res = await api.patch(`/p2p/offers/${editingOffer.id}`, {
        price: offerPriceInput.trim() ? Number(offerPriceInput) : undefined,
        availableAmount: offerAvailInput.trim() ? Number(offerAvailInput) : undefined,
        minUsdtLimit: offerMinUsdtInput.trim() ? Number(offerMinUsdtInput) : undefined,
        maxUsdtLimit: offerMaxUsdtInput.trim() ? Number(offerMaxUsdtInput) : undefined,
      });
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: `P2P Offer ${editingOffer.offerCode} updated (OTC Counter settings untouched).`,
        });
        setEditingOffer(null);
        await fetchP2pDashboard();
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: extractErrorMessage(err, 'Failed to update P2P offer.') });
    } finally {
      setSavingOffer(false);
    }
  };

  const handleExportOtcCsv = () => {
    const rows = otcData?.otcHistory || [];
    if (rows.length === 0) return;
    exportToCsv(
      `avora-otc-report-${new Date().toISOString().slice(0, 10)}`,
      rows.map((r: any) => ({
        transactionId: r.transactionId,
        channel: r.channel,
        direction: r.direction,
        settlementMode: r.settlementMode,
        customer: r.customerName,
        usdtAmount: r.cryptoAmount,
        fiatAmount: r.fiatAmount,
        fiatCurrency: r.fiatCurrency,
        rate: r.rate,
        paymentMethod: r.paymentMethod,
        txHash: r.txHash || '',
        status: r.status,
        createdAt: r.createdAt,
      })),
      [
        { key: 'transactionId', label: 'Transaction ID' },
        { key: 'channel', label: 'Channel' },
        { key: 'direction', label: 'Direction' },
        { key: 'settlementMode', label: 'Settlement Mode' },
        { key: 'customer', label: 'Customer' },
        { key: 'usdtAmount', label: 'USDT Amount' },
        { key: 'fiatAmount', label: 'Fiat Amount' },
        { key: 'fiatCurrency', label: 'Fiat Currency' },
        { key: 'rate', label: 'Rate' },
        { key: 'paymentMethod', label: 'Payment Method' },
        { key: 'txHash', label: 'Blockchain TX' },
        { key: 'status', label: 'Status' },
        { key: 'createdAt', label: 'Timestamp' },
      ]
    );
  };

  const handleExportP2pCsv = () => {
    const rows = p2pData?.p2pHistory || [];
    if (rows.length === 0) return;
    exportToCsv(
      `avora-p2p-report-${new Date().toISOString().slice(0, 10)}`,
      rows.map((r: any) => ({
        transactionId: r.transactionId,
        role: r.role,
        side: r.side,
        counterparty: r.counterpartyName,
        cryptoAmount: r.cryptoAmount,
        cryptoCurrency: r.cryptoCurrency,
        fiatAmount: r.fiatAmount,
        fiatCurrency: r.fiatCurrency,
        price: r.price,
        paymentMethod: r.paymentMethod,
        status: r.status,
        createdAt: r.createdAt,
      })),
      [
        { key: 'transactionId', label: 'P2P Order ID' },
        { key: 'role', label: 'Role' },
        { key: 'side', label: 'Side' },
        { key: 'counterparty', label: 'Counterparty' },
        { key: 'cryptoAmount', label: 'Crypto Amount' },
        { key: 'cryptoCurrency', label: 'Asset' },
        { key: 'fiatAmount', label: 'Fiat Amount' },
        { key: 'fiatCurrency', label: 'Fiat' },
        { key: 'price', label: 'Price' },
        { key: 'paymentMethod', label: 'Payment Method' },
        { key: 'status', label: 'Status' },
        { key: 'createdAt', label: 'Timestamp' },
      ]
    );
  };

  if (!user) return null;

  const showOtc = mode === 'OTC_ONLY' || (mode === 'BOTH' && activeSection === 'OTC');
  const showP2p = mode === 'P2P_ONLY' || (mode === 'BOTH' && activeSection === 'P2P');
  const primaryOtcFiat = otcData?.primaryFiat || 'INR';

  return (
    <div className="space-y-4">
      {/* Mode Switcher when displaying Dual Operator Hub */}
      {mode === 'BOTH' && (
        <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <span>Independent Operator Hub — OTC Counter &amp; P2P Marketplace</span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Two isolated business lines under one account: separate liquidity, pricing, limits, availability, and reports.
            </p>
          </div>
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveSection('OTC')}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                activeSection === 'OTC'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>A. OTC Dashboard (Counter)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('P2P')}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                activeSection === 'P2P'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>B. P2P Dashboard (Nationwide)</span>
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border border-rose-500/40 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 opacity-75 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION A — INDEPENDENT OTC DASHBOARD (CITY-BASED PHYSICAL COUNTER)   */}
      {/* ===================================================================== */}
      {showOtc && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900/95 border border-emerald-500/35 text-white space-y-5 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase tracking-wider border border-emerald-500/30">
                  Section A • City-Based OTC Counter
                </span>
                {otcData?.hasDesk && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                      otcData.counterStatus === 'OPEN'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    Counter: {otcData.counterStatus}
                  </span>
                )}
                <span className="text-[10px] font-mono text-slate-400">
                  Independent of P2P Limits &amp; Inventory • OTC Escrow + On-Chain BEP-20
                </span>
              </div>
              <h3 className="text-lg font-black text-white mt-1 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-400" />
                <span>{otcData?.desk?.deskName || 'OTC Counter Dashboard'}</span>
              </h3>
              {otcData?.desk && (
                <p className="text-xs text-slate-300 flex items-center gap-1.5 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    {otcData.desk.city}, {otcData.desk.country} — {otcData.desk.locationAddress}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fetchOtcDashboard}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Refresh OTC Dashboard"
              >
                <RefreshCw className={`w-4 h-4 ${otcLoading ? 'animate-spin' : ''}`} />
              </button>
              {otcData?.hasDesk && otcData.desk?.status === 'ACTIVE' && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleOtcCounter}
                    disabled={otcToggling}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer disabled:opacity-50 ${
                      otcData.counterStatus === 'OPEN'
                        ? 'bg-slate-950 hover:bg-slate-800 text-emerald-300 border-emerald-500/40'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>
                      {otcToggling
                        ? 'Updating...'
                        : otcData.counterStatus === 'OPEN'
                        ? 'Close OTC Counter'
                        : 'Open OTC Counter'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenManageOtcDesk || openQuickOtcEditor}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Edit OTC Limits &amp; Liquidity</span>
                  </button>
                  {onOpenCounterTerminal ? (
                    <button
                      type="button"
                      onClick={onOpenCounterTerminal}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Counter Terminal</span>
                    </button>
                  ) : (
                    <Link
                      href="/exchange"
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Open OTC Counter</span>
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          {otcLoading && !otcData ? (
            <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Loading OTC Counter Dashboard...</span>
            </div>
          ) : !otcData?.hasDesk ? (
            <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-3">
              <p className="text-sm font-bold text-white">No Physical OTC Counter Registered Yet</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Register your city-based OTC Counter to manage independent INR/fiat liquidity, incoming USDT deposits (even with $0 USDT balance), and customizable OTC limits.
              </p>
              <Link
                href="/exchange"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black"
              >
                <Building2 className="w-4 h-4" />
                <span>Apply for OTC Counter on Exchange Page</span>
              </Link>
            </div>
          ) : (
            <>
              {/* 6-Card OTC KPI Grid (Section 4A) */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">OTC Buying Price</div>
                  <div className="font-mono font-black text-base text-emerald-400 mt-0.5">
                    {otcData.pricing ? `${Number(otcData.pricing.otcBuyingPrice).toFixed(2)} ${primaryOtcFiat}` : 'Auto'}
                  </div>
                  <div className="text-[10px] text-slate-500">You pay for 1 USDT</div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">OTC Selling Price</div>
                  <div className="font-mono font-black text-base text-sky-400 mt-0.5">
                    {otcData.pricing ? `${Number(otcData.pricing.otcSellingPrice).toFixed(2)} ${primaryOtcFiat}` : 'Auto'}
                  </div>
                  <div className="text-[10px] text-slate-500">Customer pays / USDT</div>
                </div>

                <div className="p-3 rounded-2xl bg-sky-950/35 border border-sky-500/30">
                  <div className="text-[10px] text-sky-300 uppercase font-bold flex items-center gap-1">
                    <Banknote className="w-3 h-3" />
                    <span>{primaryOtcFiat} Liquidity</span>
                  </div>
                  <div className="font-mono font-black text-base text-white mt-0.5">
                    {otcData.fiatLiquidity?.[primaryOtcFiat]
                      ? `${Number(otcData.fiatLiquidity[primaryOtcFiat]).toLocaleString()} ${primaryOtcFiat}`
                      : 'Not Set'}
                  </div>
                  <div className="text-[10px] text-sky-300/80">Works at $0 USDT</div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">OTC Per-Tx Limits</div>
                  <div className="font-mono font-black text-sm text-white mt-0.5">
                    {otcData.otcLimits?.minTransactionUsdt
                      ? `${Number(otcData.otcLimits.minTransactionUsdt).toLocaleString()}`
                      : '10'}{' '}
                    –{' '}
                    {otcData.otcLimits?.maxTransactionUsdt
                      ? `${Number(otcData.otcLimits.maxTransactionUsdt).toLocaleString()}`
                      : 'Unlimited'}{' '}
                    USDT
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Incoming Cap:{' '}
                    {otcData.otcLimits?.incomingUsdtCapacity
                      ? `${Number(otcData.otcLimits.incomingUsdtCapacity).toLocaleString()} USDT`
                      : 'Flexible'}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-950/35 border border-emerald-500/30">
                  <div className="text-[10px] text-emerald-300 uppercase font-bold">Daily OTC Volume</div>
                  <div className="font-mono font-black text-base text-emerald-300 mt-0.5">
                    {Number(otcData.dailyStats?.dailyVolumeUsdt || 0).toLocaleString()} USDT
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {otcData.dailyStats?.dailyOrderCount || 0} tx today
                    {otcData.otcLimits?.dailyUsdtLimit
                      ? ` / ${Number(otcData.otcLimits.dailyUsdtLimit).toLocaleString()}`
                      : ''}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Incoming USDT</div>
                  <div className="font-mono font-black text-base text-amber-300 mt-0.5">
                    {(otcData.incomingUsdtTransactions || []).length}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Wallet USDT: {otcData.walletSnapshot?.availableUsdt || '0.00'}
                  </div>
                </div>
              </div>

              {/* Quick Inline Edit Controls Trigger + Tabs + CSV Export */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setOtcViewTab('INCOMING')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      otcViewTab === 'INCOMING' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Incoming USDT Transactions ({(otcData.incomingUsdtTransactions || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtcViewTab('HISTORY')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      otcViewTab === 'HISTORY' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    OTC-Only Transaction Report ({(otcData.otcHistory || []).length})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openQuickOtcEditor}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Quick Edit Limits / City / INR</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportOtcCsv}
                    disabled={(otcData.otcHistory || []).length === 0}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-600 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export OTC CSV</span>
                  </button>
                </div>
              </div>

              {/* OTC Tables */}
              {otcViewTab === 'INCOMING' ? (
                <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/90 text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5">Unique ID</th>
                        <th className="px-3.5 py-2.5">Customer</th>
                        <th className="px-3.5 py-2.5">Rail</th>
                        <th className="px-3.5 py-2.5">Incoming USDT</th>
                        <th className="px-3.5 py-2.5">Fiat Payout</th>
                        <th className="px-3.5 py-2.5">Blockchain / Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {(otcData.incomingUsdtTransactions || []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                            No incoming OTC USDT transactions yet. Use Counter Terminal to accept USDT against your INR liquidity (even at $0 USDT balance).
                          </td>
                        </tr>
                      ) : (
                        (otcData.incomingUsdtTransactions || []).slice(0, 12).map((tx: any) => (
                          <tr key={tx.id} className="hover:bg-slate-900/50">
                            <td className="px-3.5 py-2.5 font-mono font-bold text-white">
                              <button
                                type="button"
                                onClick={() => {
                                  const matched = (otcData.counterOrders || []).find((c: any) => c.id === tx.id);
                                  if (matched && onOpenCounterOrder) onOpenCounterOrder(matched);
                                }}
                                className="hover:text-emerald-400 cursor-pointer"
                              >
                                {tx.transactionId}
                              </button>
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-200">{tx.customerName}</td>
                            <td className="px-3.5 py-2.5 font-mono text-[11px] text-sky-300">
                              {tx.source === 'ONCHAIN_BEP20' ? 'BEP-20 On-Chain' : 'Avora Escrow'}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono font-black text-emerald-400">
                              +{tx.usdtAmount} USDT
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-300">
                              {Number(tx.fiatAmount).toLocaleString()} {tx.fiatCurrency} ({tx.fiatPaymentMethod})
                            </td>
                            <td className="px-3.5 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-black ${
                                    tx.status === 'COMPLETED'
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : tx.status === 'USDT_ESCROWED' || tx.status === 'USDT_CONFIRMED'
                                      ? 'bg-teal-500/20 text-teal-300'
                                      : tx.status === 'FIAT_PAID_AWAITING_RELEASE'
                                      ? 'bg-sky-500/20 text-sky-300'
                                      : tx.status === 'CANCELLED'
                                      ? 'bg-rose-500/20 text-rose-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                  }`}
                                >
                                  {String(tx.status).replace(/_/g, ' ')}
                                </span>
                                {tx.explorerUrl && (
                                  <a
                                    href={tx.explorerUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-sky-400 hover:underline inline-flex items-center gap-0.5 text-[10px]"
                                  >
                                    <span>BSC ({tx.confirmations})</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/90 text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5">OTC ID</th>
                        <th className="px-3.5 py-2.5">Type</th>
                        <th className="px-3.5 py-2.5">Customer</th>
                        <th className="px-3.5 py-2.5">USDT</th>
                        <th className="px-3.5 py-2.5">Fiat Total</th>
                        <th className="px-3.5 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {(otcData.otcHistory || []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                            No OTC history records yet.
                          </td>
                        </tr>
                      ) : (
                        (otcData.otcHistory || []).slice(0, 15).map((h: any) => (
                          <tr key={h.id} className="hover:bg-slate-900/50">
                            <td className="px-3.5 py-2.5 font-mono font-bold text-white">
                              <button
                                type="button"
                                onClick={() => {
                                  const matched = (otcData.counterOrders || []).find((c: any) => c.id === h.id);
                                  if (matched && onOpenCounterOrder) onOpenCounterOrder(matched);
                                }}
                                className="hover:text-emerald-400 cursor-pointer"
                              >
                                {h.transactionId}
                              </button>
                            </td>
                            <td className="px-3.5 py-2.5 text-[11px] text-slate-300">
                              {h.direction === 'DESK_BUYS_USDT' ? 'Counter Buy USDT' : 'Counter Sell USDT'}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-200">{h.customerName}</td>
                            <td className="px-3.5 py-2.5 font-mono font-bold text-emerald-400">{h.cryptoAmount} USDT</td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-300">
                              {Number(h.fiatAmount).toLocaleString()} {h.fiatCurrency}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[10px] font-bold">
                              <span
                                className={`px-2 py-0.5 rounded ${
                                  h.status === 'COMPLETED'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : h.status === 'USDT_ESCROWED' || h.status === 'USDT_CONFIRMED'
                                    ? 'bg-teal-500/20 text-teal-300'
                                    : h.status === 'FIAT_PAID_AWAITING_RELEASE'
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : h.status === 'CANCELLED'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {String(h.status).replace(/_/g, ' ')}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION B — INDEPENDENT P2P DASHBOARD (NATIONWIDE MARKETPLACE)        */}
      {/* ===================================================================== */}
      {showP2p && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-900/95 border border-indigo-500/35 text-white space-y-5 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase tracking-wider border border-indigo-500/30">
                  Section B • Nationwide P2P Digital Marketplace
                </span>
                {p2pData && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                      p2pData.p2pOnlineStatus === 'ONLINE'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    P2P: {p2pData.p2pOnlineStatus}
                  </span>
                )}
                <span className="text-[10px] font-mono text-slate-400">
                  Inventory-Enforced • Independent of OTC Counter
                </span>
              </div>
              <h3 className="text-lg font-black text-white mt-1 flex items-center gap-2">
                <Globe className="w-5 h-5 text-indigo-400" />
                <span>P2P Operator Dashboard</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Remote nationwide offers (Mumbai, Delhi, Bangalore, etc.) strictly capped by your P2P inventory &amp; min/max limits.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fetchP2pDashboard}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Refresh P2P Dashboard"
              >
                <RefreshCw className={`w-4 h-4 ${p2pLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleToggleP2pStatus}
                disabled={p2pToggling}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer disabled:opacity-50 ${
                  p2pData?.p2pOnlineStatus === 'ONLINE'
                    ? 'bg-slate-950 hover:bg-slate-800 text-emerald-300 border-emerald-500/40'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>
                  {p2pToggling
                    ? 'Updating...'
                    : p2pData?.p2pOnlineStatus === 'ONLINE'
                    ? 'Set P2P Offline'
                    : 'Set P2P Online'}
                </span>
              </button>
              <Link
                href="/p2p?tab=member"
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Manage / Post P2P Offers</span>
              </Link>
            </div>
          </div>

          {p2pLoading && !p2pData ? (
            <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Loading P2P Operator Dashboard...</span>
            </div>
          ) : p2pData ? (
            <>
              {/* 6-Card P2P KPI Grid (Section 4B) */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-500/30">
                  <div className="text-[10px] text-indigo-300 uppercase font-bold">P2P USDT Inventory</div>
                  <div className="font-mono font-black text-base text-white mt-0.5">
                    {p2pData.inventory?.activeSellOfferInventoryUsdt || '0.00'} USDT
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Wallet: {p2pData.inventory?.walletAvailableUsdt || '0.00'} • Locked: {p2pData.inventory?.walletEscrowLockedUsdt || '0.00'}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">P2P Buying Price</div>
                  <div className="font-mono font-black text-base text-emerald-400 mt-0.5">
                    {p2pData.pricing?.p2pBuyingPrice
                      ? `${p2pData.pricing.p2pBuyingPrice} ${p2pData.pricing.fiatCurrency}`
                      : '—'}
                  </div>
                  <div className="text-[10px] text-slate-500">Active BUY offer</div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">P2P Selling Price</div>
                  <div className="font-mono font-black text-base text-sky-400 mt-0.5">
                    {p2pData.pricing?.p2pSellingPrice
                      ? `${p2pData.pricing.p2pSellingPrice} ${p2pData.pricing.fiatCurrency}`
                      : '—'}
                  </div>
                  <div className="text-[10px] text-slate-500">Active SELL offer</div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Min / Max Limits</div>
                  <div className="font-mono font-black text-sm text-white mt-0.5">
                    {p2pData.limitsSummary?.minUsdt && p2pData.limitsSummary?.maxUsdt
                      ? `${p2pData.limitsSummary.minUsdt} – ${p2pData.limitsSummary.maxUsdt} USDT`
                      : 'No Open Offers'}
                  </div>
                  <div className="text-[10px] text-slate-500">Capped by inventory</div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Payment Methods</div>
                  <div className="font-bold text-[11px] text-indigo-200 mt-0.5 truncate">
                    {(p2pData.paymentMethods || []).length > 0
                      ? p2pData.paymentMethods.join(', ')
                      : 'Bank Transfer / UPI'}
                  </div>
                  <div className="text-[10px] text-slate-500">Nationwide digital rails</div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">P2P Orders</div>
                  <div className="font-mono font-black text-base text-amber-300 mt-0.5">
                    {(p2pData.pendingOrders || []).length} Pending / {(p2pData.completedOrders || []).length} Done
                  </div>
                  <div className="text-[10px] text-slate-500">Today: {p2pData.dailyVolumeUsdt || '0.00'} USDT</div>
                </div>
              </div>

              {/* Sub-tabs & Export P2P CSV */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setP2pViewTab('OFFERS')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      p2pViewTab === 'OFFERS' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Active Offers ({(p2pData.activeOffers || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setP2pViewTab('PENDING')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      p2pViewTab === 'PENDING' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Pending Orders ({(p2pData.pendingOrders || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setP2pViewTab('COMPLETED')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      p2pViewTab === 'COMPLETED' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Completed ({(p2pData.completedOrders || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setP2pViewTab('HISTORY')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                      p2pViewTab === 'HISTORY' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    P2P-Only Report ({(p2pData.p2pHistory || []).length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportP2pCsv}
                  disabled={(p2pData.p2pHistory || []).length === 0}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export P2P CSV</span>
                </button>
              </div>

              {/* P2P Active Offers Table */}
              {p2pViewTab === 'OFFERS' && (
                <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/90 text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5">Offer</th>
                        <th className="px-3.5 py-2.5">Price</th>
                        <th className="px-3.5 py-2.5">Available Inventory</th>
                        <th className="px-3.5 py-2.5">Min – Max (USDT)</th>
                        <th className="px-3.5 py-2.5">Payment Methods</th>
                        <th className="px-3.5 py-2.5">Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {(p2pData.activeOffers || []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                            No P2P offers posted yet. Visit P2P Marketplace to publish nationwide USDT Buy/Sell offers.
                          </td>
                        </tr>
                      ) : (
                        (p2pData.activeOffers || []).map((o: any) => (
                          <tr key={o.id} className="hover:bg-slate-900/50">
                            <td className="px-3.5 py-2.5 font-mono font-bold text-white">
                              <div>{o.offerCode}</div>
                              <span
                                className={`text-[10px] font-black ${
                                  o.side === 'SELL' ? 'text-sky-400' : 'text-emerald-400'
                                }`}
                              >
                                {o.side} {o.cryptoCurrency}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 font-mono font-bold text-white">
                              {o.price} {o.fiatCurrency}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono font-black text-indigo-300">
                              {o.availableAmount} / {o.totalAmount} {o.cryptoCurrency}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-300">
                              {o.minUsdt} – {o.effectiveMaxUsdt} USDT
                            </td>
                            <td className="px-3.5 py-2.5 text-[11px] text-slate-300">
                              {(o.paymentMethods || []).join(', ')}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openOfferEditor(o)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-white font-bold text-[10px] cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleOfferStatus(o)}
                                  className={`px-2.5 py-1 rounded-lg font-bold text-[10px] cursor-pointer ${
                                    o.status === 'OPEN'
                                      ? 'bg-emerald-500/20 text-emerald-300 hover:bg-amber-600 hover:text-white'
                                      : 'bg-amber-500/20 text-amber-300 hover:bg-emerald-600 hover:text-white'
                                  }`}
                                >
                                  {o.status === 'OPEN' ? 'Active (Pause)' : 'Paused (Enable)'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* P2P Orders / History Table */}
              {p2pViewTab !== 'OFFERS' && (
                <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/90 text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5">P2P Order ID</th>
                        <th className="px-3.5 py-2.5">Role</th>
                        <th className="px-3.5 py-2.5">Counterparty</th>
                        <th className="px-3.5 py-2.5">USDT</th>
                        <th className="px-3.5 py-2.5">Fiat</th>
                        <th className="px-3.5 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {(() => {
                        const rows =
                          p2pViewTab === 'PENDING'
                            ? p2pData.pendingOrders || []
                            : p2pViewTab === 'COMPLETED'
                            ? p2pData.completedOrders || []
                            : p2pData.p2pHistory || [];
                        if (rows.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                                No P2P orders in this view.
                              </td>
                            </tr>
                          );
                        }
                        return rows.slice(0, 15).map((ord: any) => (
                          <tr key={ord.id} className="hover:bg-slate-900/50">
                            <td className="px-3.5 py-2.5 font-mono font-bold text-white">
                              <Link href={`/p2p?orderId=${ord.id}`} className="hover:text-indigo-400">
                                {ord.transactionId}
                              </Link>
                            </td>
                            <td className="px-3.5 py-2.5 text-[11px] font-bold text-indigo-300">{ord.role}</td>
                            <td className="px-3.5 py-2.5 text-slate-200">{ord.counterpartyName}</td>
                            <td className="px-3.5 py-2.5 font-mono font-bold text-emerald-400">
                              {ord.cryptoAmount} {ord.cryptoCurrency}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-300">
                              {Number(ord.fiatAmount).toLocaleString()} {ord.fiatCurrency} ({ord.paymentMethod})
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[10px] font-bold text-amber-300">
                              {ord.status}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* QUICK OTC LIMITS / LOCATION / INR LIQUIDITY MODAL */}
      {editOtcLimitsOpen && otcData?.desk && (
        <div
          onClick={() => setEditOtcLimitsOpen(false)}
          className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-slate-900 border border-emerald-500/40 p-4 sm:p-6 text-white shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-black text-base text-emerald-300">
                  OTC Counter Limits, Location &amp; {primaryOtcFiat} Liquidity
                </h3>
                <p className="text-[11px] text-slate-400">
                  100% isolated from P2P — updating these never affects your P2P offers or limits.
                </p>
              </div>
              <button type="button" onClick={() => setEditOtcLimitsOpen(false)} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickOtc} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Operating City</label>
                  <input
                    type="text"
                    value={editOtcCity}
                    onChange={(e) => setEditOtcCity(e.target.value)}
                    placeholder="e.g. Jaipur, Colombo"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">
                    Available {primaryOtcFiat} Liquidity
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editOtcInrLiq}
                    onChange={(e) => setEditOtcInrLiq(e.target.value)}
                    placeholder="e.g. 2500000"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300">Counter Service Address</label>
                <input
                  type="text"
                  value={editOtcAddress}
                  onChange={(e) => setEditOtcAddress(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-emerald-300">
                    OTC Buying Price ({primaryOtcFiat}/USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editOtcBuyPrice}
                    onChange={(e) => setEditOtcBuyPrice(e.target.value)}
                    placeholder="Leave blank for Auto"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-sky-300">
                    OTC Selling Price ({primaryOtcFiat}/USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editOtcSellPrice}
                    onChange={(e) => setEditOtcSellPrice(e.target.value)}
                    placeholder="Leave blank for Auto"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Min OTC Tx (USDT)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editOtcMinTx}
                    onChange={(e) => setEditOtcMinTx(e.target.value)}
                    placeholder="e.g. 50"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Max OTC Tx (USDT)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editOtcMaxTx}
                    onChange={(e) => setEditOtcMaxTx(e.target.value)}
                    placeholder="e.g. 25000"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Incoming USDT Capacity</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editOtcIncomingCap}
                    onChange={(e) => setEditOtcIncomingCap(e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Daily OTC Volume Limit (USDT)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editOtcDailyLimit}
                    onChange={(e) => setEditOtcDailyLimit(e.target.value)}
                    placeholder="e.g. 100000"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingOtcQuick}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {savingOtcQuick ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save Independent OTC Counter Controls</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* QUICK P2P OFFER INVENTORY & LIMIT EDITOR MODAL */}
      {editingOffer && (
        <div
          onClick={() => setEditingOffer(null)}
          className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-slate-900 border border-indigo-500/40 p-4 sm:p-6 text-white shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-black text-base text-indigo-300">
                  Edit P2P Offer {editingOffer.offerCode} ({editingOffer.side})
                </h3>
                <p className="text-[11px] text-slate-400">
                  Strictly P2P inventory &amp; limits — never changes your OTC Counter limits.
                </p>
              </div>
              <button type="button" onClick={() => setEditingOffer(null)} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOfferEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300">
                    Price ({editingOffer.fiatCurrency}/USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={offerPriceInput}
                    onChange={(e) => setOfferPriceInput(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">
                    Available USDT Inventory
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={offerAvailInput}
                    onChange={(e) => setOfferAvailInput(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Min Tx (USDT)</label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={offerMinUsdtInput}
                    onChange={(e) => setOfferMinUsdtInput(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Max Tx (USDT)</label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={offerMaxUsdtInput}
                    onChange={(e) => setOfferMaxUsdtInput(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingOffer}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {savingOffer ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save P2P Offer Inventory &amp; Limits</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
