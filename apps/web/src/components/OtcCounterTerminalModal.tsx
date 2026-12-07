'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { api, extractErrorMessage } from '../lib/api';
import {
  X,
  QrCode,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Wallet,
  Banknote,
  Link2,
  Ban,
  MessageSquare,
  Sparkles,
  MapPin,
  Navigation,
  Lock,
} from 'lucide-react';

export interface OtcCounterOrder {
  id: string;
  orderCode: string;
  deskId: string;
  operatorId: string;
  customerId: string | null;
  customerName: string;
  customerContact: string | null;
  direction: 'DESK_BUYS_USDT' | 'DESK_SELLS_USDT';
  settlementMode:
    | 'AVORA_ESCROW'
    | 'ONCHAIN_BEP20_IN'
    | 'ONCHAIN_CUSTODY_TO_AVORA'
    | 'ONCHAIN_DIRECT_BEP20';
  cryptoAmount: string;
  operatorFee?: string;
  platformFee?: string;
  totalFee?: string;
  netCryptoAmount?: string;
  fiatAmount: string;
  fiatCurrency: string;
  quotedRate: string;
  fiatPaymentMethod: string;
  fiatPaymentRef: string | null;
  fiatPaidAt: string | null;
  customerWalletAddress: string | null;
  linkedTradeId: string | null;
  linkedDepositId: string | null;
  blockchainTxHash: string | null;
  blockchainExplorerUrl: string | null;
  blockchainStatus: string | null;
  blockchainConfirmations: number;
  escrowStatus?: string;
  commissionCollected?: boolean;
  commissionCollectedAt?: string | null;
  customerConfirmedAt?: string | null;
  locationUnlocked?: boolean;
  status: string;
  notes: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  createdAt: string;
  desk?: any;
  operator?: any;
  customer?: any;
  linkedTrade?: any;
  depositSession?: {
    id: string;
    depositCode: string;
    destinationAddress: string;
    expectedAmount: string;
    detectedAmount: string | null;
    trackingStatus: string;
    confirmations: number;
    requiredConfirmations: number;
    txHash: string | null;
    explorerUrl: string | null;
    remainingSeconds: number;
    expiresAt: string | null;
    eip681Uri: string;
    trustWalletDeepLink: string;
  } | null;
  counterAcceptUrl?: string;
  qrPayload?: string;
  qrLabel?: string;
  qrCodeDataUrl?: string | null;
}

interface OtcCounterTerminalModalProps {
  open: boolean;
  onClose: () => void;
  user: any;
  myDesk: any;
  initialOrder: OtcCounterOrder | null;
  initialDirection?: 'DESK_BUYS_USDT' | 'DESK_SELLS_USDT';
  initialFiatCurrency?: string;
  initialAmount?: string;
  prefillCustomerIdentifier?: string;
  prefillCustomerName?: string;
  prefillInquiryId?: string;
  baseRates: Record<string, number>;
  availableUsdt: number;
  onOrderUpdated: (order: OtcCounterOrder) => void;
  onOpenLinkedTrade: (trade: any) => void;
  onBalancesChanged: () => void;
}

const MODE_LABELS: Record<OtcCounterOrder['settlementMode'], string> = {
  AVORA_ESCROW: 'Avora Wallet Escrow (Reserve USDT + Auto Commission)',
  ONCHAIN_BEP20_IN: 'On-Chain BEP-20 QR → Auto-Credits Desk Avora USDT',
  ONCHAIN_CUSTODY_TO_AVORA: 'On-Chain Custody Deposit → Auto-Credits Customer Avora USDT',
  ONCHAIN_DIRECT_BEP20: 'Direct On-Chain BEP-20 → Customer External 0x Wallet',
};

export default function OtcCounterTerminalModal({
  open,
  onClose,
  user,
  myDesk,
  initialOrder,
  initialDirection = 'DESK_BUYS_USDT',
  initialFiatCurrency,
  initialAmount,
  prefillCustomerIdentifier,
  prefillCustomerName,
  prefillInquiryId,
  baseRates,
  availableUsdt,
  onOrderUpdated,
  onOpenLinkedTrade,
  onBalancesChanged,
}: OtcCounterTerminalModalProps) {
  const [activeOrder, setActiveOrder] = useState<OtcCounterOrder | null>(initialOrder);

  // Creation form state (Desk Operator — Avora Escrow Reservation + Commission, OR Walk-In On-Chain BEP-20)
  const [direction, setDirection] = useState<'DESK_BUYS_USDT' | 'DESK_SELLS_USDT'>(initialDirection);
  const [settlementMode, setSettlementMode] = useState<OtcCounterOrder['settlementMode']>('AVORA_ESCROW');
  const [cryptoAmount, setCryptoAmount] = useState<string>(initialAmount || '1000');
  const [fiatCurrency, setFiatCurrency] = useState<string>(initialFiatCurrency || 'INR');
  const [customRate, setCustomRate] = useState<string>('');
  const [fiatPaymentMethod, setFiatPaymentMethod] = useState<string>('Physical Cash');
  const [customerIdentifier, setCustomerIdentifier] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerContact, setCustomerContact] = useState<string>('');
  const [customerWalletAddress, setCustomerWalletAddress] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // Action states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [txHashInput, setTxHashInput] = useState('');
  const [verifyingTx, setVerifyingTx] = useState(false);
  const [fiatRefInput, setFiatRefInput] = useState('');
  const [markingFiat, setMarkingFiat] = useState(false);
  const [completingOrder, setCompletingOrder] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Sync props when modal opens
  useEffect(() => {
    if (!open) return;
    setError(null);
    setSuccessMsg(null);
    setTxHashInput('');
    setFiatRefInput('');
    setActiveOrder(initialOrder);
    if (!initialOrder && myDesk) {
      setDirection(initialDirection);
      setSettlementMode('AVORA_ESCROW');
      const supported = (myDesk.supportedCurrencies || []).filter((c: string) => c !== 'USDT');
      const resolvedFiat =
        (initialFiatCurrency && supported.includes(initialFiatCurrency) ? initialFiatCurrency : supported[0]) ||
        'INR';
      setFiatCurrency(resolvedFiat);
      if (initialAmount && parseFloat(initialAmount) > 0) {
        setCryptoAmount(initialAmount);
      }
      const methods: string[] = Array.isArray(myDesk.settlementMethods) ? myDesk.settlementMethods : [];
      setFiatPaymentMethod(methods[0] || 'Physical Cash');
      setCustomRate('');
      setCustomerIdentifier(prefillCustomerIdentifier || '');
      setCustomerName(prefillCustomerName || '');
      setCustomerContact('');
      setCustomerWalletAddress('');
      setNotes('');
    }
  }, [
    open,
    initialOrder?.id,
    myDesk?.id,
    initialDirection,
    initialFiatCurrency,
    initialAmount,
    prefillCustomerIdentifier,
    prefillCustomerName,
  ]);

  // Keep settlementMode strictly within Avora-controlled, commission-enforced rails (no direct wallet bypass!)
  useEffect(() => {
    if (direction === 'DESK_BUYS_USDT') {
      if (settlementMode !== 'AVORA_ESCROW' && settlementMode !== 'ONCHAIN_BEP20_IN') {
        setSettlementMode('AVORA_ESCROW');
      }
    } else {
      if (settlementMode !== 'AVORA_ESCROW' && settlementMode !== 'ONCHAIN_CUSTODY_TO_AVORA') {
        setSettlementMode(availableUsdt <= 0 ? 'ONCHAIN_CUSTODY_TO_AVORA' : 'AVORA_ESCROW');
      }
    }
  }, [direction, settlementMode, availableUsdt]);

  // Live 4-second polling while an active Counter Order is open
  useEffect(() => {
    if (!open || !activeOrder?.id) return;
    if (activeOrder.status === 'COMPLETED' || activeOrder.status === 'CANCELLED') return;
    let cancelled = false;
    let prevStatus = activeOrder.status;
    let prevChain = activeOrder.blockchainStatus;

    const poll = async () => {
      try {
        const res = await api.get(`/otc/counter-orders/${activeOrder.id}`);
        if (!cancelled && res.data?.success && res.data?.data) {
          const fresh: OtcCounterOrder = res.data.data;
          setActiveOrder(fresh);
          onOrderUpdated(fresh);
          if (
            fresh.status !== prevStatus ||
            (fresh.blockchainStatus !== prevChain && fresh.blockchainStatus === 'CONFIRMED')
          ) {
            prevStatus = fresh.status;
            prevChain = fresh.blockchainStatus;
            if (
              fresh.status === 'COMPLETED' ||
              fresh.status === 'USDT_CONFIRMED' ||
              fresh.status === 'CANCELLED' ||
              fresh.blockchainStatus === 'CONFIRMED'
            ) {
              onBalancesChanged();
            }
          }
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    const timer = setInterval(poll, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, activeOrder?.id, activeOrder?.status]);

  const previewRate = useMemo(() => {
    const manual = parseFloat(customRate);
    if (Number.isFinite(manual) && manual > 0) return manual;
    const market = baseRates[fiatCurrency] || 1;
    const cr = myDesk?.customRates?.[fiatCurrency];
    const isCustomerBuying = direction === 'DESK_SELLS_USDT';
    if (isCustomerBuying && cr?.buyRate) return Number(cr.buyRate);
    if (!isCustomerBuying && cr?.sellRate) return Number(cr.sellRate);
    const marginPct = isCustomerBuying
      ? Number(myDesk?.buyRateMarginPct || 0)
      : Number(myDesk?.sellRateMarginPct || 0);
    return isCustomerBuying ? market * (1 + marginPct / 100) : market * (1 - marginPct / 100);
  }, [customRate, baseRates, fiatCurrency, myDesk, direction]);

  const previewFiatTotal = useMemo(() => {
    const amt = parseFloat(cryptoAmount || '0') || 0;
    return amt * previewRate;
  }, [cryptoAmount, previewRate]);

  if (!open) return null;

  const isOperatorOnOrder = Boolean(user && activeOrder && user.id === activeOrder.operatorId);
  const isCustomerOnOrder = Boolean(
    user &&
      activeOrder &&
      user.id !== activeOrder.operatorId &&
      (!activeOrder.customerId || activeOrder.customerId === user.id)
  );

  const copyText = (key: string, text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.post('/otc/counter-orders', {
        direction,
        settlementMode,
        cryptoAmount: parseFloat(cryptoAmount),
        fiatCurrency,
        customRate: customRate.trim() ? parseFloat(customRate) : undefined,
        fiatPaymentMethod,
        customerIdentifier: customerIdentifier.trim() || undefined,
        customerName: customerName.trim() || undefined,
        customerContact: customerContact.trim() || undefined,
        customerWalletAddress: customerWalletAddress.trim() || undefined,
        inquiryId: prefillInquiryId || undefined,
        notes: notes.trim() || undefined,
      });
      if (res.data?.success && res.data?.data) {
        const created: OtcCounterOrder = res.data.data;
        setActiveOrder(created);
        onOrderUpdated(created);
        setSuccessMsg(
          `On-Chain Counter Order ${created.orderCode} created! Show the live BEP-20 QR to your walk-in customer (and it was automatically shared in chat if linked).`
        );
      }
    } catch (err: any) {
      setError(extractErrorMessage(err, 'Failed to create OTC Counter Order.'));
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptOrder = async () => {
    if (!activeOrder) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.post(`/otc/counter-orders/${activeOrder.orderCode}/accept`);
      if (res.data?.success && res.data?.data) {
        const nextOrder: OtcCounterOrder = res.data.data.order;
        const linkedTrade = res.data.data.trade;
        setActiveOrder(nextOrder);
        onOrderUpdated(nextOrder);
        onBalancesChanged();
        if (linkedTrade) {
          setSuccessMsg(`Escrow trade ${linkedTrade.tradeCode} started! Opening live trade room...`);
          setTimeout(() => {
            onClose();
            onOpenLinkedTrade(linkedTrade);
          }, 450);
        } else {
          setSuccessMsg(res.data.message || 'Counter Order claimed! On-chain QR is now active.');
        }
      }
    } catch (err: any) {
      setError(extractErrorMessage(err, 'Unable to confirm this Counter Order.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !txHashInput.trim()) return;
    setVerifyingTx(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.post(`/otc/counter-orders/${activeOrder.id}/verify-tx`, {
        txHash: txHashInput.trim(),
      });
      if (res.data?.success && res.data?.data) {
        const fresh: OtcCounterOrder = res.data.data;
        setActiveOrder(fresh);
        onOrderUpdated(fresh);
        setTxHashInput('');
        setSuccessMsg(res.data.message || 'On-chain BSC transaction verified!');
        onBalancesChanged();
      }
    } catch (err: any) {
      setError(extractErrorMessage(err, 'Could not verify transaction on BNB Smart Chain.'));
    } finally {
      setVerifyingTx(false);
    }
  };

  const handleMarkFiatPaid = async () => {
    if (!activeOrder) return;
    setMarkingFiat(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.post(`/otc/counter-orders/${activeOrder.id}/mark-fiat-paid`, {
        paymentRef: fiatRefInput.trim() || undefined,
      });
      if (res.data?.success && res.data?.data) {
        const fresh: OtcCounterOrder = res.data.data;
        setActiveOrder(fresh);
        onOrderUpdated(fresh);
        setFiatRefInput('');
        setSuccessMsg(
          fresh.status === 'COMPLETED'
            ? 'Fiat settled & OTC commissions automatically collected! Order COMPLETED.'
            : 'Fiat settlement recorded on OTC Order.'
        );
        if (fresh.status === 'COMPLETED') onBalancesChanged();
      }
    } catch (err: any) {
      setError(extractErrorMessage(err, 'Failed to record fiat handover.'));
    } finally {
      setMarkingFiat(false);
    }
  };

  const handleCompleteEscrowSettlement = async () => {
    if (!activeOrder) return;
    if (
      !window.confirm(
        `Confirm fiat settlement received and complete OTC Order ${activeOrder.orderCode}? Avora Bank will deduct OTC platform & broker commissions and release the net USDT immediately.`
      )
    ) {
      return;
    }
    setCompletingOrder(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.post(`/otc/counter-orders/${activeOrder.id}/complete`);
      if (res.data?.success && res.data?.data) {
        const fresh: OtcCounterOrder = res.data.data;
        setActiveOrder(fresh);
        onOrderUpdated(fresh);
        onBalancesChanged();
        setSuccessMsg(
          `OTC Order ${fresh.orderCode} COMPLETED! Commission automatically collected and net USDT credited.`
        );
      }
    } catch (err: any) {
      setError(extractErrorMessage(err, 'Failed to complete OTC settlement.'));
    } finally {
      setCompletingOrder(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!activeOrder) return;
    if (!window.confirm(`Cancel Counter Order ${activeOrder.orderCode}?`)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.post(`/otc/counter-orders/${activeOrder.id}/cancel`, {
        reason: 'Cancelled at counter',
      });
      if (res.data?.success && res.data?.data) {
        const fresh: OtcCounterOrder = res.data.data;
        setActiveOrder(fresh);
        onOrderUpdated(fresh);
        onBalancesChanged();
      }
    } catch (err: any) {
      setError(extractErrorMessage(err, 'Failed to cancel Counter Order.'));
    } finally {
      setLoading(false);
    }
  };

  const deskFiatCurrencies: string[] = Array.from(
    new Set([
      ...((myDesk?.supportedCurrencies || []).filter((c: string) => c !== 'USDT') as string[]),
      'INR',
      'USD',
    ])
  );
  const deskMethods: string[] = Array.from(
    new Set([
      ...((myDesk?.settlementMethods || []) as string[]),
      'Physical Cash',
      'UPI',
      'Bank Transfer',
      'IMPS / RTGS',
    ])
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] overflow-y-auto overscroll-contain bg-slate-950/80 backdrop-blur-sm p-3 sm:p-6 flex items-start sm:items-center justify-center animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[92dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-950/90 via-slate-900 to-slate-950 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black truncate">
                {activeOrder
                  ? `OTC Counter Order ${activeOrder.orderCode}`
                  : `OTC Counter Terminal — ${myDesk?.deskName || 'My Desk'}`}
              </h3>
              <p className="text-[11px] text-emerald-200/80 truncate">
                {activeOrder
                  ? `${activeOrder.desk?.deskName || 'OTC Desk'} • Walk-In On-Chain BEP-20 Counter Settlement`
                  : 'Walk-In On-Chain BEP-20 Counter Terminal — QR + Blockchain Verification + Fiat Confirmation (Zero P2P Limits)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close counter terminal"
            className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-4">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-200 flex items-start gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {!activeOrder ? (
            /* ================================================================= */
            /* OPERATOR CREATE COUNTER ORDER FORM                                */
            /* ================================================================= */
            <form onSubmit={handleCreateOrder} className="space-y-4 text-xs">
              {/* Direction Toggle */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  1. Counter Transaction Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDirection('DESK_BUYS_USDT')}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      direction === 'DESK_BUYS_USDT'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-lg'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-500/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-xs">Counter Buys USDT</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          direction === 'DESK_BUYS_USDT'
                            ? 'bg-white/20 text-white'
                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        $0 Desk USDT OK
                      </span>
                    </div>
                    <p
                      className={`text-[11px] mt-1 leading-snug ${
                        direction === 'DESK_BUYS_USDT' ? 'text-emerald-50' : 'text-slate-500'
                      }`}
                    >
                      Customer transfers USDT to you → You pay {fiatCurrency} via Cash, UPI, or Bank. Credited to your USDT wallet.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDirection('DESK_SELLS_USDT')}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      direction === 'DESK_SELLS_USDT'
                        ? 'bg-sky-600 text-white border-sky-500 shadow-lg'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-sky-500/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-xs">Counter Sells USDT</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          direction === 'DESK_SELLS_USDT'
                            ? 'bg-white/20 text-white'
                            : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                        }`}
                      >
                        On-Chain BEP-20
                      </span>
                    </div>
                    <p
                      className={`text-[11px] mt-1 leading-snug ${
                        direction === 'DESK_SELLS_USDT' ? 'text-sky-50' : 'text-slate-500'
                      }`}
                    >
                      Customer pays you {fiatCurrency} → You send BEP-20 USDT on-chain &amp; verify on BSC (works with $0 Avora USDT).
                    </p>
                  </button>
                </div>
              </div>

              {/* Settlement Rail Selector (Avora Escrow Reservation + Commission, OR On-Chain BEP-20 QR) */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  2. USDT Settlement Rail
                </label>

                {direction === 'DESK_BUYS_USDT' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSettlementMode('AVORA_ESCROW')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        settlementMode === 'AVORA_ESCROW'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-100'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>Avora Wallet Escrow (Reserve + Comm)</span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Reserves customer&apos;s Avora USDT → You pay {fiatCurrency} → Transfers to you with automatic commission deduction ($0 Desk USDT OK).
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettlementMode('ONCHAIN_BEP20_IN')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        settlementMode === 'ONCHAIN_BEP20_IN'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-100'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <QrCode className="w-4 h-4 text-emerald-500" />
                        <span>On-Chain BEP-20 QR (External Wallet)</span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Walk-in customer transfers USDT on BSC from Binance/Trust Wallet → Auto-credits your Avora USDT after confirmation.
                      </p>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => setSettlementMode('AVORA_ESCROW')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        settlementMode === 'AVORA_ESCROW'
                          ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-900 dark:text-sky-100'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-sky-500" />
                          <span>Avora Wallet Escrow (Reserve + Auto Commission)</span>
                        </span>
                        <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          Your Avora USDT: {availableUsdt.toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Reserves USDT from your Avora wallet → Customer pays {fiatCurrency} → Releases to customer with automatic commission split.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettlementMode('ONCHAIN_CUSTODY_TO_AVORA')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        settlementMode === 'ONCHAIN_CUSTODY_TO_AVORA'
                          ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-900 dark:text-sky-100'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold flex items-center gap-1.5">
                          <QrCode className="w-4 h-4 text-sky-500" />
                          <span>Order-Specific Avora Custody BEP-20 QR (Escrow + Auto Comm)</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-black">
                          $0 Avora USDT OK
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Send BEP-20 USDT from your external wallet to Avora&apos;s order-specific custody QR → locks in Avora OTC Escrow → deducts OTC commission &amp; credits customer on fiat confirmation.
                      </p>
                    </button>
                  </div>
                )}
              </div>

              {/* Amount, Currency, Rate, Method */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    USDT Amount <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    placeholder="e.g. 2000"
                    value={cryptoAmount}
                    onChange={(e) => setCryptoAmount(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl font-mono font-bold text-sm border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[500, 1000, 2000, 5000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setCryptoAmount(String(v))}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        ${v.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Fiat Currency &amp; Payout Method
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 mt-1">
                    <select
                      value={fiatCurrency}
                      onChange={(e) => setFiatCurrency(e.target.value)}
                      className="sm:col-span-2 px-2.5 py-2.5 rounded-xl font-mono font-bold text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                    >
                      {deskFiatCurrencies.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={fiatPaymentMethod}
                      onChange={(e) => setFiatPaymentMethod(e.target.value)}
                      className="sm:col-span-3 px-2.5 py-2.5 rounded-xl font-bold text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                    >
                      {deskMethods.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  {myDesk?.fiatLiquidity?.[fiatCurrency] ? (
                    <div className="mt-1 text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                      Declared {fiatCurrency} Counter Liquidity:{' '}
                      {Number(myDesk.fiatLiquidity[fiatCurrency]).toLocaleString()} {fiatCurrency}
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Rate Override + Live Fiat Total */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    Counter Rate Override (1 USDT = {fiatCurrency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder={`Desk Auto: ${previewRate.toFixed(4)}`}
                    value={customRate}
                    onChange={(e) => setCustomRate(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl font-mono text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                  />
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                  <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    {direction === 'DESK_BUYS_USDT'
                      ? `Fiat You Pay Customer (${fiatPaymentMethod})`
                      : `Fiat Customer Pays You (${fiatPaymentMethod})`}
                  </div>
                  <div className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {previewFiatTotal.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {fiatCurrency}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    @ 1 USDT = {previewRate.toFixed(4)} {fiatCurrency}
                  </div>
                </div>
              </div>

              {/* Registered Avora Customer Details (Required so every OTC order originates & confirms inside Avora) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Customer Avora Email or @Handle <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. demo@avorabank.com or @nimit"
                    value={customerIdentifier}
                    onChange={(e) => setCustomerIdentifier(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Required — customer must confirm this order inside Avora to unlock counter location &amp; custody QR.
                  </p>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Customer Reference Name <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Nimit"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Counter Notes / Payout Reference <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPI ID, Cash receipt #, or counter desk note"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl font-black text-xs bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Counter Order &amp; QR...</span>
                  </>
                ) : (
                  <>
                    <QrCode className="w-4 h-4" />
                    <span>Create Counter Order &amp; Generate Live QR</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            /* ================================================================= */
            /* ACTIVE COUNTER ORDER / QR & SETTLEMENT VIEW                       */
            /* ================================================================= */
            <div className="space-y-4 text-xs">
              {/* Top Summary Banner */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-black text-sm text-slate-900 dark:text-white">
                      {activeOrder.orderCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('code', activeOrder.orderCode)}
                      className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'code' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === 'code' ? 'Copied' : 'Copy Code'}</span>
                    </button>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full font-mono font-black text-[10px] ${
                      activeOrder.status === 'COMPLETED'
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                        : activeOrder.status === 'USDT_CONFIRMED'
                        ? 'bg-teal-500/20 text-teal-600 dark:text-teal-300'
                        : activeOrder.status === 'CANCELLED' || activeOrder.status === 'EXPIRED'
                        ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {activeOrder.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">USDT Amount</span>
                    <span className="font-mono font-black text-sm text-emerald-600 dark:text-emerald-400">
                      {activeOrder.cryptoAmount} USDT
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Fiat Total</span>
                    <span className="font-mono font-black text-sm text-slate-900 dark:text-white">
                      {Number(activeOrder.fiatAmount).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      {activeOrder.fiatCurrency}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Counter Rate</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {activeOrder.quotedRate} {activeOrder.fiatCurrency}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Fiat Rail</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {activeOrder.fiatPaymentMethod}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>
                    <strong>Mode:</strong> {MODE_LABELS[activeOrder.settlementMode] || activeOrder.settlementMode}
                  </span>
                  <span>
                    <strong>Customer:</strong> {activeOrder.customerName}
                  </span>
                </div>

                {/* Transparent OTC Commission & Net Settlement Strip */}
                {(activeOrder.operatorFee || activeOrder.platformFee) && (
                  <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] font-mono flex flex-wrap items-center justify-between gap-2 text-slate-200">
                    <span>
                      Broker Comm:{' '}
                      <strong className="text-emerald-400">
                        {Number(activeOrder.operatorFee || 0).toFixed(2)} USDT
                      </strong>{' '}
                      • Avora Platform Fee:{' '}
                      <strong className="text-sky-300">
                        {Number(activeOrder.platformFee || 0).toFixed(2)} USDT
                      </strong>{' '}
                      • Net Credited:{' '}
                      <strong className="text-white">
                        {Number(activeOrder.netCryptoAmount || activeOrder.cryptoAmount).toFixed(2)} USDT
                      </strong>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                        activeOrder.commissionCollected || activeOrder.status === 'COMPLETED'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {activeOrder.commissionCollected || activeOrder.status === 'COMPLETED'
                        ? 'Commission Collected ✓'
                        : 'Collected on Settlement'}
                    </span>
                  </div>
                )}

                {/* Gated Physical Counter Location (Unlocked ONLY after Customer Confirms OTC Order) */}
                {activeOrder.desk && (
                  activeOrder.locationUnlocked ? (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-500/30 text-[11px] space-y-1">
                      <div className="flex items-start gap-1.5 text-emerald-900 dark:text-emerald-200 font-semibold">
                        <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>
                          Counter Unlocked: {activeOrder.desk.locationAddress}
                          {activeOrder.desk.landmark ? ` (Landmark: ${activeOrder.desk.landmark})` : ''}
                        </span>
                      </div>
                      {activeOrder.desk.googleMapsUrl && (
                        <div className="pl-5">
                          <a
                            href={activeOrder.desk.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>Open Verified Counter Pin in Google Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>
                        Exact counter address &amp; Google Maps pin unlock immediately once customer confirms this OTC order inside Avora.
                      </span>
                    </div>
                  )
                )}

                {/* 2-Step Walk-In On-Chain Settlement Checklist (shown for On-Chain BEP-20 modes) */}
                {activeOrder.settlementMode !== 'AVORA_ESCROW' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div
                      className={`p-2.5 rounded-xl border flex items-center gap-2 text-[11px] ${
                        activeOrder.blockchainStatus === 'CONFIRMED'
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {activeOrder.blockchainStatus === 'CONFIRMED' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold">
                          {activeOrder.direction === 'DESK_BUYS_USDT'
                            ? '1. Incoming BEP-20 USDT'
                            : '2. On-Chain BEP-20 Delivery'}
                        </div>
                        <div className="text-[10px] opacity-85 truncate">
                          {activeOrder.blockchainStatus === 'CONFIRMED'
                            ? `Confirmed on BSC (${activeOrder.blockchainConfirmations} confs)`
                            : activeOrder.depositSession?.trackingStatus
                            ? `${activeOrder.depositSession.trackingStatus} (${activeOrder.depositSession.confirmations}/${activeOrder.depositSession.requiredConfirmations})`
                            : activeOrder.blockchainStatus || 'Awaiting on-chain transfer'}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`p-2.5 rounded-xl border flex items-center gap-2 text-[11px] ${
                        activeOrder.fiatPaidAt
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {activeOrder.fiatPaidAt ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Banknote className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold">
                          {activeOrder.direction === 'DESK_BUYS_USDT'
                            ? `2. Fiat Paid (${activeOrder.fiatPaymentMethod})`
                            : `1. Fiat Received (${activeOrder.fiatPaymentMethod})`}
                        </div>
                        <div className="text-[10px] opacity-85 truncate">
                          {activeOrder.fiatPaidAt
                            ? activeOrder.fiatPaymentRef || 'Confirmed at counter'
                            : 'Pending operator confirmation'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Direction Explanation */}
              <div
                className={`p-3 rounded-2xl border text-[11px] leading-relaxed ${
                  activeOrder.direction === 'DESK_BUYS_USDT'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
                }`}
              >
                {activeOrder.direction === 'DESK_BUYS_USDT' ? (
                  <span>
                    <strong>Counter Buys USDT → Pays {activeOrder.fiatCurrency}:</strong>{' '}
                    {activeOrder.settlementMode === 'ONCHAIN_BEP20_IN'
                      ? `Customer sends ${activeOrder.depositSession?.expectedAmount || activeOrder.cryptoAmount} USDT (BEP-20) to the wallet QR below. Once confirmed on BNB Smart Chain, it automatically credits ${activeOrder.desk?.deskName || 'the Desk'}'s Avora USDT balance while the Desk pays ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency} via ${activeOrder.fiatPaymentMethod}.`
                      : `Customer confirms this Counter Order to lock ${activeOrder.cryptoAmount} USDT from their Avora wallet in escrow → ${activeOrder.desk?.deskName || 'Desk'} pays ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency} via ${activeOrder.fiatPaymentMethod} → Customer releases USDT to Desk. Zero Desk USDT balance required.`}
                  </span>
                ) : (
                  <span>
                    <strong>Counter Sells USDT ← Receives {activeOrder.fiatCurrency}:</strong>{' '}
                    {activeOrder.settlementMode === 'ONCHAIN_CUSTODY_TO_AVORA'
                      ? `Customer pays ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency} (${activeOrder.fiatPaymentMethod}) → Desk sends ${activeOrder.depositSession?.expectedAmount || activeOrder.cryptoAmount} USDT (BEP-20) to the custody QR below → automatically credits Customer's Avora USDT wallet upon BSC confirmation.`
                      : activeOrder.settlementMode === 'ONCHAIN_DIRECT_BEP20'
                      ? `Customer pays ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency} (${activeOrder.fiatPaymentMethod}) → Desk sends ${activeOrder.cryptoAmount} USDT (BEP-20) directly to ${activeOrder.customerWalletAddress} and submits the BSC TX hash for cryptographic verification.`
                      : `Customer confirms this Counter Order → Desk's ${activeOrder.cryptoAmount} Avora USDT is locked in escrow → Customer pays ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency} → Desk releases USDT to Customer.`}
                  </span>
                )}
              </div>

              {/* Scannable QR Card (shown while order is active & not finished) */}
              {activeOrder.status !== 'COMPLETED' &&
                activeOrder.status !== 'CANCELLED' &&
                activeOrder.qrCodeDataUrl && (
                  <div className="p-4 rounded-2xl bg-slate-950 text-white border border-emerald-500/30 flex flex-col sm:flex-row items-center gap-5">
                    <div className="p-2.5 rounded-2xl bg-white shrink-0 shadow-lg">
                      <img
                        src={activeOrder.qrCodeDataUrl}
                        alt={`QR Code for ${activeOrder.orderCode}`}
                        className="w-40 h-40 object-contain"
                      />
                    </div>
                    <div className="space-y-2.5 flex-1 min-w-0 w-full">
                      <div className="text-xs font-black text-emerald-400 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>{activeOrder.qrLabel}</span>
                      </div>

                      {activeOrder.depositSession && (
                        <div className="p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/30 space-y-1">
                          <div className="text-[10px] text-emerald-300 font-bold uppercase">
                            Exact BEP-20 Amount to Transfer (BNB Smart Chain)
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-black text-base text-white">
                              {activeOrder.depositSession.expectedAmount} USDT
                            </span>
                            <button
                              type="button"
                              onClick={() => copyText('amt', activeOrder.depositSession!.expectedAmount)}
                              className="px-2 py-1 rounded bg-emerald-600 text-[10px] font-bold cursor-pointer"
                            >
                              {copiedKey === 'amt' ? 'Copied!' : 'Copy Amount'}
                            </button>
                          </div>
                          <div className="text-[10px] text-slate-300 flex items-center gap-2">
                            <Clock className="w-3 h-3 text-amber-400" />
                            <span>
                              Live BSC Status:{' '}
                              <strong className="text-amber-300">
                                {activeOrder.depositSession.trackingStatus}
                              </strong>{' '}
                              ({activeOrder.depositSession.confirmations}/
                              {activeOrder.depositSession.requiredConfirmations} confs)
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="text-[10px] text-slate-400 uppercase font-bold">
                          {activeOrder.depositSession
                            ? 'Designated BSC BEP-20 Wallet Address'
                            : activeOrder.settlementMode === 'ONCHAIN_DIRECT_BEP20'
                            ? 'Customer External BEP-20 Wallet Address'
                            : 'Customer Counter Link (Share or Scan)'}
                        </div>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-[11px] text-sky-300 truncate">
                            {activeOrder.qrPayload}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText('payload', activeOrder.qrPayload || '')}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-white text-[10px] font-bold shrink-0 cursor-pointer flex items-center gap-1"
                          >
                            {copiedKey === 'payload' ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedKey === 'payload' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

              {/* Blockchain Verified Proof Banner */}
              {activeOrder.blockchainTxHash && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        BNB Smart Chain TX ({activeOrder.blockchainStatus || 'DETECTED'} •{' '}
                        {activeOrder.blockchainConfirmations} confirmations)
                      </span>
                    </span>
                    {activeOrder.blockchainExplorerUrl && (
                      <a
                        href={activeOrder.blockchainExplorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        <span>View on BscScan</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                    {activeOrder.blockchainTxHash}
                  </div>
                </div>
              )}

              {/* CUSTOMER ACTION: Confirm OTC Order (Activates Avora Escrow OR Order-Specific BEP-20 Custody QR & Unlocks Counter Pin) */}
              {isCustomerOnOrder &&
                activeOrder.status === 'AWAITING_CUSTOMER' &&
                (activeOrder.settlementMode === 'AVORA_ESCROW' ||
                  activeOrder.settlementMode === 'ONCHAIN_BEP20_IN' ||
                  activeOrder.settlementMode === 'ONCHAIN_CUSTODY_TO_AVORA') && (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                    <div className="font-bold text-emerald-800 dark:text-emerald-200">
                      {activeOrder.settlementMode === 'AVORA_ESCROW'
                        ? 'Confirm OTC Order to Reserve USDT in Escrow & Unlock Counter Address'
                        : 'Confirm OTC Order to Activate Order-Specific Avora BEP-20 Escrow QR & Unlock Counter Address'}
                    </div>
                    <button
                      type="button"
                      onClick={handleAcceptOrder}
                      disabled={loading}
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowRightLeft className="w-4 h-4" />
                      )}
                      <span>
                        {activeOrder.settlementMode === 'AVORA_ESCROW'
                          ? activeOrder.direction === 'DESK_BUYS_USDT'
                            ? `Confirm & Reserve ${activeOrder.cryptoAmount} USDT in Avora Escrow (Receive ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency})`
                            : `Confirm OTC Order & Start Avora Escrow (${activeOrder.cryptoAmount} USDT)`
                          : `Confirm OTC Order & Generate Order-Specific Avora BEP-20 QR (${activeOrder.cryptoAmount} USDT)`}
                      </span>
                    </button>
                  </div>
                )}

              {/* COMPLETE ESCROWED ON-CHAIN OTC ORDER (DEDUCTS COMMISSION ATOMICALLY & RELEASES NET USDT) */}
              {activeOrder.settlementMode !== 'AVORA_ESCROW' &&
                !activeOrder.linkedTrade &&
                activeOrder.status !== 'COMPLETED' &&
                activeOrder.status !== 'CANCELLED' &&
                activeOrder.escrowStatus === 'ESCROWED' &&
                activeOrder.fiatPaidAt &&
                ((activeOrder.direction === 'DESK_BUYS_USDT' && isCustomerOnOrder) ||
                  (activeOrder.direction === 'DESK_SELLS_USDT' && isOperatorOnOrder) ||
                  user?.role === 'ADMIN') && (
                  <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 space-y-2.5">
                    <div className="font-black text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>
                        Fiat Settled &amp; On-Chain USDT Locked in Avora Escrow — Ready to Complete
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Clicking below verifies receipt of {activeOrder.fiatAmount} {activeOrder.fiatCurrency} ({activeOrder.fiatPaymentMethod}), automatically collects OTC commissions ({Number(activeOrder.platformFee || 0).toFixed(2)} Avora + {Number(activeOrder.operatorFee || 0).toFixed(2)} Broker), and credits net USDT to the recipient.
                    </p>
                    <button
                      type="button"
                      onClick={handleCompleteEscrowSettlement}
                      disabled={completingOrder}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-black text-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {completingOrder ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      <span>
                        {completingOrder
                          ? 'Collecting Commission & Releasing Escrow...'
                          : 'Confirm Fiat Received & Complete OTC Settlement'}
                      </span>
                    </button>
                  </div>
                )}

              {/* LINKED AVORA ESCROW TRADE BUTTON */}
              {activeOrder.linkedTrade && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLinkedTrade(activeOrder.linkedTrade);
                  }}
                  className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>
                    Open Live Escrow Trade Room ({activeOrder.linkedTrade.tradeCode} —{' '}
                    {activeOrder.linkedTrade.status})
                  </span>
                </button>
              )}

              {/* ON-CHAIN BSC TX HASH INSTANT VERIFICATION */}
              {activeOrder.status !== 'COMPLETED' &&
                activeOrder.status !== 'CANCELLED' &&
                activeOrder.blockchainStatus !== 'CONFIRMED' &&
                (activeOrder.linkedDepositId || activeOrder.settlementMode === 'ONCHAIN_DIRECT_BEP20') && (
                  <form
                    onSubmit={handleVerifyTx}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <label className="font-bold text-slate-700 dark:text-slate-200 block">
                      {activeOrder.settlementMode === 'ONCHAIN_DIRECT_BEP20'
                        ? 'Submit BSC BEP-20 Delivery TX Hash to Verify & Complete'
                        : 'Instant Blockchain Verification (Optional — Auto-Scans Every 10s)'}
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Paste 0x... BSC TX hash or BscScan URL"
                        value={txHashInput}
                        onChange={(e) => setTxHashInput(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl font-mono text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                      />
                      <button
                        type="submit"
                        disabled={verifyingTx || !txHashInput.trim()}
                        className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shrink-0 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {verifyingTx ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        )}
                        <span>{verifyingTx ? 'Verifying on BSC...' : 'Verify on BSC'}</span>
                      </button>
                    </div>
                  </form>
                )}

              {/* OPERATOR FIAT HANDOVER CONFIRMATION */}
              {isOperatorOnOrder &&
                activeOrder.status !== 'COMPLETED' &&
                activeOrder.status !== 'CANCELLED' &&
                !activeOrder.fiatPaidAt && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-800 space-y-2">
                    <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                      <Banknote className="w-4 h-4" />
                      <span>
                        {activeOrder.direction === 'DESK_BUYS_USDT'
                          ? `Confirm ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency} Paid to Customer (${activeOrder.fiatPaymentMethod})`
                          : `Record ${activeOrder.fiatAmount} ${activeOrder.fiatCurrency} Received from Customer (${activeOrder.fiatPaymentMethod})`}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Optional UPI UTR / Bank Ref / Cash Receipt #"
                        value={fiatRefInput}
                        onChange={(e) => setFiatRefInput(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl text-xs border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleMarkFiatPaid}
                        disabled={markingFiat}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        {markingFiat ? 'Recording...' : 'Confirm Fiat Settled'}
                      </button>
                    </div>
                  </div>
                )}

              {activeOrder.fiatPaidAt && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Fiat settlement recorded ({activeOrder.fiatPaymentMethod}
                    {activeOrder.fiatPaymentRef ? ` — Ref: ${activeOrder.fiatPaymentRef}` : ''}).
                  </span>
                </div>
              )}

              {/* Bottom Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {isOperatorOnOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveOrder(null);
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer"
                  >
                    + New Counter Order
                  </button>
                )}

                {activeOrder.status !== 'COMPLETED' &&
                  activeOrder.status !== 'USDT_CONFIRMED' &&
                  activeOrder.status !== 'USDT_ESCROWED' &&
                  activeOrder.status !== 'FIAT_PAID_AWAITING_RELEASE' &&
                  activeOrder.escrowStatus !== 'ESCROWED' &&
                  activeOrder.blockchainStatus !== 'CONFIRMED' &&
                  activeOrder.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={handleCancelOrder}
                      disabled={loading}
                      className="ml-auto px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-600 dark:text-rose-300 hover:text-white border border-rose-500/30 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Cancel Counter Order</span>
                    </button>
                  )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
