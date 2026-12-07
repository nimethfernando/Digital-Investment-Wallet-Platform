'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useWalletBalance, notifyBalanceUpdated } from '../../context/WalletBalanceContext';
import { AvailableBalanceBanner } from '../../components/AvailableBalanceBanner';
import { api, extractErrorMessage } from '../../lib/api';
import { OutsideSystemDisclaimer } from '../../components/OutsideSystemDisclaimer';
import {
  ArrowRightLeft,
  Building2,
  Clock,
  Landmark,
  ShieldCheck,
  MapPin,
  Sparkles,
  MessageSquare,
  DollarSign,
  AlertCircle,
  X,
  Send,
  Percent,
  Check,
  Lock,
  ExternalLink,
  Navigation,
  Scale,
  CheckCircle2,
  Ban,
  Loader2,
  Sliders,
  Plus,
  RotateCcw,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  QrCode,
  Banknote,
} from 'lucide-react';
import { SearchableCountrySelect } from '../../components/SearchableCountrySelect';
import PaginationControls, { usePagination } from '../../components/PaginationControls';
import OtcCounterTerminalModal, { OtcCounterOrder } from '../../components/OtcCounterTerminalModal';
import OperatorDualDashboard from '../../components/OperatorDualDashboard';

const OTC_SETTLEMENT_PRESETS = [
  'Physical Cash',
  'Bank Transfer',
  'Google Pay (GPay)',
  'Apple Pay',
  'Wise',
  'Revolut',
  'SEPA Instant',
  'PayPal',
  'UPI',
  'Zelle',
];

interface CustomCurrencyRateEntry {
  buyRate?: number | null;
  sellRate?: number | null;
}

interface OtcDeskItem {
  id: string;
  deskCode: string;
  userId?: string;
  deskName: string;
  country: string;
  countryCode: string;
  city: string;
  locationAddress: string;
  locationUnlocked?: boolean;
  landmark?: string | null;
  googleMapsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  supportedCurrencies: string[];
  settlementMethods: string[];
  customRates?: Record<string, CustomCurrencyRateEntry>;
  fiatLiquidity?: Record<string, number>;
  liquidityNote?: string | null;
  otcLimits?: {
    minTransactionUsdt?: number | null;
    maxTransactionUsdt?: number | null;
    dailyUsdtLimit?: number | null;
    incomingUsdtCapacity?: number | null;
  };
  securityDeposit: number | string;
  depositStatus: string;
  isOnline: boolean;
  buyRateMarginPct: number;
  sellRateMarginPct: number;
  totalTrades: number;
  completedTrades: number;
  rating: number;
  status?: string;
  operatorName?: string;
  operatorDisplayName?: string | null;
  adminNotes?: string | null;
  counterStats?: {
    totalCounterOrders: number;
    completedCounterOrders: number;
    activeCounterOrders: number;
    fiatPendingCount: number;
    onChainUsdtReceived: string;
    completedVolumeUsdt: string;
    pendingVolumeUsdt: string;
  };
  commissionStats?: {
    earnedCommissionUsdt: string;
    pendingCommissionUsdt: string;
    platformFeeGeneratedUsdt: string;
    pendingPlatformFeeUsdt: string;
    completedVolumeUsdt: string;
    inProgressVolumeUsdt: string;
  };
  user?: {
    firstName?: string;
    lastName?: string;
    displayName?: string | null;
    email: string;
  };
}

function getDeskGoogleMapsHref(desk: {
  googleMapsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationAddress?: string | null;
  landmark?: string | null;
  city?: string;
  country?: string;
}) {
  if (desk.googleMapsUrl && /^https?:\/\//i.test(desk.googleMapsUrl)) {
    return desk.googleMapsUrl;
  }
  if (
    desk.latitude !== null &&
    desk.latitude !== undefined &&
    desk.longitude !== null &&
    desk.longitude !== undefined
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${desk.latitude},${desk.longitude}`;
  }
  const q = [desk.locationAddress, desk.landmark, desk.city, desk.country]
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || 'Avora Bank')}`;
}

export default function ExchangeDeskPage() {
  const router = useRouter();
  const { user, refreshUser, updateAvailability } = useAuth();

  // Filter States
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [searchCity, setSearchCity] = useState<string>('');
  const [desks, setDesks] = useState<OtcDeskItem[]>([]);
  const [loadingDesks, setLoadingDesks] = useState<boolean>(true);
  const [myTrades, setMyTrades] = useState<any[]>([]);

  // Live Quote Calculator State
  const [calcDirection, setCalcDirection] = useState<'BUY' | 'SELL'>('BUY');
  const [calcFiatCurrency, setCalcFiatCurrency] = useState<
    'USD' | 'EUR' | 'LKR' | 'AED' | 'GEL' | 'INR'
  >('USD');
  const [calcAmount, setCalcAmount] = useState<string>('1000');
  const [quoteTimer, setQuoteTimer] = useState<number>(60);

  // Apply Desk Modal State ($1,000 Security Deposit + Required Google Maps Location + Optional Landmark)
  const [applyModalOpen, setApplyModalOpen] = useState<boolean>(false);
  const [applyDeskName, setApplyDeskName] = useState<string>('');
  const [applyOperatorDisplayName, setApplyOperatorDisplayName] = useState<string>('');
  const [applyCountry, setApplyCountry] = useState<string>('Sri Lanka');
  const [applyCountryCode, setApplyCountryCode] = useState<string>('LK');
  const [applyCity, setApplyCity] = useState<string>('');
  const [applyAddress, setApplyAddress] = useState<string>('');
  const [applyLandmark, setApplyLandmark] = useState<string>('');
  const [applyGoogleMapsUrl, setApplyGoogleMapsUrl] = useState<string>('');
  const [applyCoords, setApplyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState<boolean>(false);
  const [applyCurrencies, setApplyCurrencies] = useState<string>('USDT, USD');
  const [applyMethods, setApplyMethods] = useState<string>('Physical Cash, Bank Transfer');
  const [applyBuyMargin, setApplyBuyMargin] = useState<string>('1.2');
  const [applySellMargin, setApplySellMargin] = useState<string>('1.0');
  const [applyLoading, setApplyLoading] = useState<boolean>(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applySuccess, setApplySuccess] = useState<string | null>(null);
  const [otcDepositUsd, setOtcDepositUsd] = useState<number>(1000);
  const [otcCorridors, setOtcCorridors] = useState<Array<{
    id: string;
    countryCode: string;
    countryName: string;
    flag: string;
    primaryCurrency: string;
    supportedCurrencies: string[];
    allowedPaymentMethods: string[];
    enabled: boolean;
  }>>([]);
  const otcDraftHydratedRef = useRef(false);

  useEffect(() => {
    api
      .get('/otc/corridors')
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.data)) {
          setOtcCorridors(res.data.data.filter((c: any) => c.enabled !== false));
        }
      })
      .catch(() => {});
  }, []);

  const dynamicSettlementPresets = useMemo(() => {
    const matchedCorridor = otcCorridors.find(
      (c) =>
        c.countryCode?.toUpperCase() === applyCountryCode?.toUpperCase() ||
        c.countryName?.toLowerCase() === applyCountry?.toLowerCase()
    );
    const corridorRails = matchedCorridor?.allowedPaymentMethods || [];
    const allCorridorRails = otcCorridors.flatMap((c) => c.allowedPaymentMethods || []);
    return Array.from(new Set([...corridorRails, ...OTC_SETTLEMENT_PRESETS, ...allCorridorRails]));
  }, [otcCorridors, applyCountryCode, applyCountry]);

  const OTC_DESK_DRAFT_KEY = 'avora_otc_desk_draft';

  useEffect(() => {
    try {
      const raw = localStorage.getItem(OTC_DESK_DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (typeof draft.applyDeskName === 'string') setApplyDeskName(draft.applyDeskName);
        if (typeof draft.applyOperatorDisplayName === 'string') setApplyOperatorDisplayName(draft.applyOperatorDisplayName);
        if (typeof draft.applyCountry === 'string' && draft.applyCountry) setApplyCountry(draft.applyCountry);
        if (typeof draft.applyCountryCode === 'string' && draft.applyCountryCode) setApplyCountryCode(draft.applyCountryCode);
        if (typeof draft.applyCity === 'string') setApplyCity(draft.applyCity);
        if (typeof draft.applyAddress === 'string') setApplyAddress(draft.applyAddress);
        if (typeof draft.applyLandmark === 'string') setApplyLandmark(draft.applyLandmark);
        if (typeof draft.applyGoogleMapsUrl === 'string') setApplyGoogleMapsUrl(draft.applyGoogleMapsUrl);
        if (draft.applyCoords && typeof draft.applyCoords.lat === 'number' && typeof draft.applyCoords.lng === 'number') {
          setApplyCoords(draft.applyCoords);
        }
        if (typeof draft.applyCurrencies === 'string' && draft.applyCurrencies) setApplyCurrencies(draft.applyCurrencies);
        if (typeof draft.applyMethods === 'string' && draft.applyMethods) setApplyMethods(draft.applyMethods);
        if (typeof draft.applyBuyMargin === 'string' && draft.applyBuyMargin) setApplyBuyMargin(draft.applyBuyMargin);
        if (typeof draft.applySellMargin === 'string' && draft.applySellMargin) setApplySellMargin(draft.applySellMargin);
      }
    } catch {
      // Ignore malformed draft
    } finally {
      otcDraftHydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!otcDraftHydratedRef.current) return;
    const hasCustomDraft = Boolean(
      applyDeskName.trim() ||
        applyCity.trim() ||
        applyAddress.trim() ||
        applyLandmark.trim() ||
        applyGoogleMapsUrl.trim() ||
        applyCoords ||
        applyCurrencies !== 'USDT, USD' ||
        applyMethods !== 'Physical Cash, Bank Transfer' ||
        applyBuyMargin !== '1.2' ||
        applySellMargin !== '1.0'
    );
    if (!hasCustomDraft) return;
    try {
      localStorage.setItem(
        OTC_DESK_DRAFT_KEY,
        JSON.stringify({
          applyDeskName,
          applyCountry,
          applyCountryCode,
          applyCity,
          applyAddress,
          applyLandmark,
          applyGoogleMapsUrl,
          applyCoords,
          applyCurrencies,
          applyMethods,
          applyBuyMargin,
          applySellMargin,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    applyDeskName,
    applyCountry,
    applyCountryCode,
    applyCity,
    applyAddress,
    applyLandmark,
    applyGoogleMapsUrl,
    applyCoords,
    applyCurrencies,
    applyMethods,
    applyBuyMargin,
    applySellMargin,
  ]);

  useEffect(() => {
    api.get('/cms/settings')
      .then((res) => {
        const dep = parseFloat(res.data?.settings?.otc_security_deposit_usd || '1000');
        if (Number.isFinite(dep) && dep >= 0) setOtcDepositUsd(dep);
      })
      .catch(() => {});
  }, []);

  // My OTC Desk Provider Live Rate Manager State
  const [myDesk, setMyDesk] = useState<OtcDeskItem | null>(null);
  const [manageDeskModalOpen, setManageDeskModalOpen] = useState<boolean>(false);
  const [manageOnline, setManageOnline] = useState<boolean>(true);
  const [manageBuyMargin, setManageBuyMargin] = useState<string>('1.0');
  const [manageSellMargin, setManageSellMargin] = useState<string>('1.0');
  const [manageCurrencies, setManageCurrencies] = useState<string>('USDT, USD');
  const [manageMethodsList, setManageMethodsList] = useState<string[]>(['Physical Cash', 'Bank Transfer']);
  const [manageNewMethodInput, setManageNewMethodInput] = useState<string>('');
  const [manageCustomRates, setManageCustomRates] = useState<Record<string, { buyRate: string; sellRate: string }>>({});
  const [manageFiatLiquidity, setManageFiatLiquidity] = useState<Record<string, string>>({});
  const [manageLiquidityNote, setManageLiquidityNote] = useState<string>('');
  const [manageCity, setManageCity] = useState<string>('');
  const [manageAddress, setManageAddress] = useState<string>('');
  const [manageMinTxUsdt, setManageMinTxUsdt] = useState<string>('');
  const [manageMaxTxUsdt, setManageMaxTxUsdt] = useState<string>('');
  const [manageIncomingCapUsdt, setManageIncomingCapUsdt] = useState<string>('');
  const [manageDailyLimitUsdt, setManageDailyLimitUsdt] = useState<string>('');
  const [manageSaving, setManageSaving] = useState<boolean>(false);
  const [manageError, setManageError] = useState<string | null>(null);
  const [manageSuccess, setManageSuccess] = useState<string | null>(null);

  // Quote & Chat Modal State
  const [chatModalOpen, setChatModalOpen] = useState<boolean>(false);
  const [activeDeskForQuote, setActiveDeskForQuote] = useState<OtcDeskItem | null>(null);
  const [chatTradeType, setChatTradeType] = useState<'BUY_USDT' | 'SELL_USDT'>('SELL_USDT');
  const [chatFundingSource, setChatFundingSource] = useState<'AVORA_WALLET' | 'EXTERNAL_BEP20_QR'>('AVORA_WALLET');
  const [chatFiatPaymentMethod, setChatFiatPaymentMethod] = useState<string>('Physical Cash');
  const [chatCryptoAmount, setChatCryptoAmount] = useState<string>('100');
  const [chatFiatCurrency, setChatFiatCurrency] = useState<string>('USD');
  const [activeQuote, setActiveQuote] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState<boolean>(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [walletBalances, setWalletBalances] = useState<Record<string, number>>({});
  const [pendingWalletBalances, setPendingWalletBalances] = useState<Record<string, number>>({});
  const prevTradeStatusesRef = useRef<Record<string, string>>({});
  const prevUserIdRef = useRef<string | null>(null);
  const { balancesMap: globalBalancesMap, refreshBalances } = useWalletBalance();

  useEffect(() => {
    if (user && Object.keys(globalBalancesMap).length > 0) {
      setWalletBalances(globalBalancesMap);
    }
  }, [user, globalBalancesMap]);

  // Close OTC Desk & Refund Security Deposit State
  const [closeDeskConfirmOpen, setCloseDeskConfirmOpen] = useState<boolean>(false);
  const [closingDesk, setClosingDesk] = useState<boolean>(false);
  const [closeDeskMsg, setCloseDeskMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sync wallet balances for live available checks & limit extension
  const fetchWalletBalances = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.get('/wallet').catch(() => api.get('/wallet/portfolio'));
      const rawBals = res.data?.data?.balances || res.data?.wallet?.balances || res.data?.balances || [];
      if (Array.isArray(rawBals)) {
        const mapped: Record<string, number> = {};
        const pendingMapped: Record<string, number> = {};
        for (const b of rawBals) {
          const cur = String(b.currency || '').toUpperCase();
          if (cur) {
            mapped[cur] = parseFloat(String(b.availableBalance ?? b.available ?? '0')) || 0;
            pendingMapped[cur] = parseFloat(String(b.pendingSettlement ?? b.pending ?? '0')) || 0;
          }
        }
        setWalletBalances(mapped);
        setPendingWalletBalances(pendingMapped);
      }
      refreshBalances(true).catch(() => {});
    } catch {
      // ignore
    }
  }, [user, refreshBalances]);

  useEffect(() => {
    fetchWalletBalances();
  }, [fetchWalletBalances]);

  const handleRefundOtcDesk = async () => {
    if (!user || !myDesk) return;
    setClosingDesk(true);
    setCloseDeskMsg(null);
    try {
      const res = await api.post('/otc/deposit/refund');
      if (res.data?.success) {
        setCloseDeskMsg({
          type: 'success',
          text: res.data.message || 'OTC Desk closed and security deposit refunded to your available balance.',
        });
        setCloseDeskConfirmOpen(false);
        setManageDeskModalOpen(false);
        await Promise.all([
          fetchMyDesk(),
          fetchDesks(),
          fetchWalletBalances(),
          typeof refreshUser === 'function' ? refreshUser() : Promise.resolve(),
        ]);
        notifyBalanceUpdated();
      }
    } catch (err: any) {
      setCloseDeskMsg({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to close OTC Desk and refund deposit. Ensure you have no active trades in progress.'),
      });
    } finally {
      setClosingDesk(false);
    }
  };

  // Active Trade & Chat Room State
  const [activeTrade, setActiveTrade] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState<string>('');
  const [msgLoading, setMsgLoading] = useState<boolean>(false);
  const [releasing, setReleasing] = useState<boolean>(false);
  const [tradeActionLoading, setTradeActionLoading] = useState<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const deepLinkTradeHandledRef = useRef<string | null>(null);

  // Pre-Trade OTC Desk Inquiries (Ask availability / currency before escrow)
  const [otcInquiries, setOtcInquiries] = useState<any[]>([]);
  const [inquiryModalOpen, setInquiryModalOpen] = useState<boolean>(false);
  const [inquiryDesk, setInquiryDesk] = useState<OtcDeskItem | null>(null);
  const [activeInquiry, setActiveInquiry] = useState<any>(null);
  const [inquiryInitialMsg, setInquiryInitialMsg] = useState<string>('');
  const [inquiryReplyInput, setInquiryReplyInput] = useState<string>('');
  const [inquiryLoading, setInquiryLoading] = useState<boolean>(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);
  const deepLinkInquiryHandledRef = useRef<string | null>(null);
  const inquiryMessagesEndRef = useRef<HTMLDivElement | null>(null);

  // Independent Counter-Based OTC Terminal (Walk-In On-Chain BEP-20 Orders & QR Codes)
  const [counterOrders, setCounterOrders] = useState<OtcCounterOrder[]>([]);
  const [counterModalOpen, setCounterModalOpen] = useState<boolean>(false);
  const [activeCounterOrder, setActiveCounterOrder] = useState<OtcCounterOrder | null>(null);
  const [counterPrefill, setCounterPrefill] = useState<{
    customerIdentifier?: string;
    customerName?: string;
    inquiryId?: string;
  } | null>(null);
  const [counterCodeLookup, setCounterCodeLookup] = useState<string>('');
  const [counterLookupLoading, setCounterLookupLoading] = useState<boolean>(false);
  const [counterLookupError, setCounterLookupError] = useState<string | null>(null);
  const deepLinkCounterHandledRef = useRef<string | null>(null);
  const prevCounterStatusesRef = useRef<Record<string, string>>({});

  // Benchmark Rates & Dynamic OTC Commission Structure (Default: 1.5% Broker + 0.5% Platform = 2.0%)
  const [baseRates, setBaseRates] = useState<Record<string, number>>({
    USD: 1.0,
    EUR: 0.909,
    LKR: 332.68,
    AED: 3.6725,
    GEL: 2.593,
    INR: 93.96,
  });
  const [otcCommission, setOtcCommission] = useState<{
    operatorFeePct: number;
    platformFeePct: number;
    totalFeePct: number;
  }>({
    operatorFeePct: 1.5,
    platformFeePct: 0.5,
    totalFeePct: 2.0,
  });
  const [ratesLoading, setRatesLoading] = useState<boolean>(false);
  const [ratesSource, setRatesSource] = useState<string>('Live Market Feed');

  const clearDeepLinkQueryParam = useCallback((paramName: 'inquiryId' | 'tradeId' | 'counterCode') => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has(paramName)) {
      url.searchParams.delete(paramName);
      const nextSearch = url.searchParams.toString();
      window.history.replaceState(null, '', `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
    }
  }, []);

  const closeCounterModal = useCallback(() => {
    setCounterModalOpen(false);
    setCounterPrefill(null);
    deepLinkCounterHandledRef.current = null;
    clearDeepLinkQueryParam('counterCode');
  }, [clearDeepLinkQueryParam]);

  const closeInquiryModal = useCallback(() => {
    setInquiryModalOpen(false);
    deepLinkInquiryHandledRef.current = null;
    clearDeepLinkQueryParam('inquiryId');
  }, [clearDeepLinkQueryParam]);

  const closeChatModal = useCallback(() => {
    setChatModalOpen(false);
    deepLinkTradeHandledRef.current = null;
    clearDeepLinkQueryParam('tradeId');
  }, [clearDeepLinkQueryParam]);

  // Allow Escape dismissal for open modals (background scroll lock is managed globally by GlobalModalScrollLock)
  useEffect(() => {
    const anyModalOpen = applyModalOpen || chatModalOpen || manageDeskModalOpen || inquiryModalOpen;
    if (!anyModalOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (applyModalOpen) setApplyModalOpen(false);
        if (chatModalOpen) closeChatModal();
        if (manageDeskModalOpen) setManageDeskModalOpen(false);
        if (inquiryModalOpen) closeInquiryModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [applyModalOpen, chatModalOpen, manageDeskModalOpen, inquiryModalOpen, closeChatModal, closeInquiryModal]);

  // Computed live Google Maps search query and embed URL for OTC application form
  const resolvedLocationQuery = useMemo(() => {
    if (applyCoords) {
      return `${applyCoords.lat},${applyCoords.lng}`;
    }
    if (!applyAddress.trim() && !applyCity.trim()) {
      return '';
    }
    return [applyAddress.trim(), applyCity.trim(), applyCountry.trim()]
      .filter(Boolean)
      .join(', ');
  }, [applyCoords, applyAddress, applyCity, applyCountry]);

  const effectiveGoogleMapsUrl = useMemo(() => {
    if (applyGoogleMapsUrl.trim() && /^https?:\/\//i.test(applyGoogleMapsUrl.trim())) {
      return applyGoogleMapsUrl.trim();
    }
    if (applyCoords) {
      return `https://www.google.com/maps/search/?api=1&query=${applyCoords.lat},${applyCoords.lng}`;
    }
    if (resolvedLocationQuery) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(resolvedLocationQuery)}`;
    }
    return '';
  }, [applyGoogleMapsUrl, applyCoords, resolvedLocationQuery]);

  const mapEmbedUrl = useMemo(() => {
    if (!resolvedLocationQuery) return '';
    return `https://maps.google.com/maps?q=${encodeURIComponent(resolvedLocationQuery)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  }, [resolvedLocationQuery]);

  const handleUseCurrentLocation = () => {
    setApplyError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setApplyError('GPS geolocation is not supported by your browser. Please paste your Google Maps link below.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setApplyCoords({ lat, lng });
        setApplyGoogleMapsUrl(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
        setLocatingGps(false);
      },
      (err) => {
        setLocatingGps(false);
        setApplyError(
          err.message ||
            'Unable to read GPS location. Please allow location permission or paste your Google Maps link manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Fetch live market rates
  const fetchLiveRates = async () => {
    setRatesLoading(true);
    try {
      const res = await api.get('/otc/rates');
      if (res.data?.success && res.data?.rates) {
        setBaseRates((prev) => ({
          ...prev,
          ...res.data.rates,
        }));
        if (res.data.otcCommission) {
          setOtcCommission({
            operatorFeePct: Number(res.data.otcCommission.operatorFeePct ?? 1.5),
            platformFeePct: Number(res.data.otcCommission.platformFeePct ?? 0.5),
            totalFeePct: Number(res.data.otcCommission.totalFeePct ?? 2.0),
          });
        }
        if (res.data.source) setRatesSource(res.data.source);
        return;
      }
    } catch {
      try {
        const directRes = await fetch('https://open.er-api.com/v6/latest/USD');
        const directData = await directRes.json();
        if (directData?.result === 'success' && directData?.rates) {
          setBaseRates((prev) => ({
            ...prev,
            USD: 1.0,
            EUR: Number((directData.rates.EUR ?? 0.909).toFixed(4)),
            LKR: Number((directData.rates.LKR ?? 332.68).toFixed(2)),
            AED: Number((directData.rates.AED ?? 3.6725).toFixed(4)),
            GEL: Number((directData.rates.GEL ?? 2.593).toFixed(4)),
            INR: Number((directData.rates.INR ?? 93.96).toFixed(2)),
          }));
          setRatesSource('Open Exchange Rates (Live)');
        }
      } catch {
        // Retain fallback rates safely
      }
    } finally {
      setRatesLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveRates();
    const interval = setInterval(fetchLiveRates, 60000);
    return () => clearInterval(interval);
  }, []);

  const marginPct = 1.2;
  const baseRate = baseRates[calcFiatCurrency] || 1.0;
  const effectiveRate =
    calcDirection === 'BUY'
      ? baseRate * (1 + marginPct / 100)
      : baseRate * (1 - marginPct / 100);

  const numericCalcAmount = parseFloat(calcAmount) || 0;
  const operatorCommission = numericCalcAmount * (otcCommission.operatorFeePct / 100);
  const platformCommission = numericCalcAmount * (otcCommission.platformFeePct / 100);
  const totalCommission = numericCalcAmount * (otcCommission.totalFeePct / 100);

  const receiveAmount =
    calcDirection === 'BUY'
      ? (effectiveRate > 0 ? numericCalcAmount / effectiveRate : 0)
      : numericCalcAmount * effectiveRate;

  useEffect(() => {
    const timer = setInterval(() => {
      setQuoteTimer((prev) => (prev > 1 ? prev - 1 : 60));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchDesks = async () => {
    setLoadingDesks(true);
    try {
      const res = await api.get('/otc/desks');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setDesks(res.data.data);
      } else {
        setDesks([]);
      }
    } catch {
      setDesks([]);
    } finally {
      setLoadingDesks(false);
    }
  };

  const fetchMyTrades = async () => {
    if (!user) return;
    try {
      const res = await api.get('/otc/my-trades');
      if (res.data?.success && Array.isArray(res.data.data)) {
        const nextTrades = res.data.data;
        let shouldRefreshBalance = false;
        const prevMap = prevTradeStatusesRef.current;
        const nextMap: Record<string, string> = {};
        for (const tr of nextTrades) {
          nextMap[tr.id] = tr.status;
          const prevStatus = prevMap[tr.id];
          if (
            prevStatus &&
            prevStatus !== tr.status &&
            (tr.status === 'COMPLETED' || tr.status === 'CANCELLED')
          ) {
            shouldRefreshBalance = true;
          }
        }
        prevTradeStatusesRef.current = nextMap;
        setMyTrades(nextTrades);
        if (shouldRefreshBalance) {
          fetchWalletBalances();
          notifyBalanceUpdated();
        }
      }
    } catch {
      // ignore unauthenticated errors
    }
  };

  const fetchMyInquiries = async () => {
    if (!user) return;
    try {
      const res = await api.get('/otc/inquiries');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setOtcInquiries(res.data.data);
      }
    } catch {
      // ignore unauthenticated errors
    }
  };

  const fetchCounterOrders = async () => {
    if (!user) return;
    try {
      const res = await api.get('/otc/counter-orders');
      if (res.data?.success && Array.isArray(res.data.data)) {
        const nextOrders: OtcCounterOrder[] = res.data.data;
        let shouldRefreshBalance = false;
        const prevMap = prevCounterStatusesRef.current;
        const nextMap: Record<string, string> = {};
        for (const o of nextOrders) {
          nextMap[o.id] = o.status;
          const prevStatus = prevMap[o.id];
          if (
            prevStatus &&
            prevStatus !== o.status &&
            (o.status === 'COMPLETED' || o.status === 'USDT_CONFIRMED' || o.status === 'CANCELLED')
          ) {
            shouldRefreshBalance = true;
          }
        }
        prevCounterStatusesRef.current = nextMap;
        setCounterOrders(nextOrders);
        if (shouldRefreshBalance) {
          fetchWalletBalances();
          notifyBalanceUpdated();
        }
      }
    } catch {
      // ignore unauthenticated errors
    }
  };

  const handleLookupCounterCode = async (e?: React.FormEvent, explicitCode?: string) => {
    if (e) e.preventDefault();
    const targetCode = (explicitCode ?? counterCodeLookup).trim();
    if (!targetCode) return;
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(`/exchange?counterCode=${targetCode}`)}`);
      return;
    }
    setCounterLookupLoading(true);
    setCounterLookupError(null);
    try {
      const res = await api.get(`/otc/counter-orders/${encodeURIComponent(targetCode)}`);
      if (res.data?.success && res.data?.data) {
        setActiveCounterOrder(res.data.data);
        setCounterModalOpen(true);
        setCounterCodeLookup('');
      }
    } catch (err: any) {
      setCounterLookupError(extractErrorMessage(err, `Counter Order "${targetCode}" not found.`));
    } finally {
      setCounterLookupLoading(false);
    }
  };

  const fetchMyDesk = async () => {
    if (!user) return;
    try {
      const res = await api.get('/otc/my-desk');
      if (res.data?.success && res.data?.data) {
        setMyDesk(res.data.data);
      } else {
        setMyDesk(null);
      }
    } catch {
      setMyDesk(null);
    }
  };

  const openManageDeskModal = (deskToManage: OtcDeskItem | null = myDesk) => {
    if (!deskToManage) return;
    setManageError(null);
    setManageSuccess(null);
    setManageOnline(Boolean(deskToManage.isOnline));
    setManageBuyMargin(String(deskToManage.buyRateMarginPct ?? 1.0));
    setManageSellMargin(String(deskToManage.sellRateMarginPct ?? 1.0));
    setManageCurrencies((deskToManage.supportedCurrencies || ['USDT', 'USD']).join(', '));
    setManageMethodsList(
      Array.isArray(deskToManage.settlementMethods) && deskToManage.settlementMethods.length > 0
        ? deskToManage.settlementMethods
        : ['Physical Cash', 'Bank Transfer']
    );
    const rateDraft: Record<string, { buyRate: string; sellRate: string }> = {};
    const liqDraft: Record<string, string> = {};
    (deskToManage.supportedCurrencies || ['USD'])
      .filter((c) => c !== 'USDT')
      .forEach((c) => {
        const cr = deskToManage.customRates?.[c] || {};
        rateDraft[c] = {
          buyRate: cr.buyRate ? String(cr.buyRate) : '',
          sellRate: cr.sellRate ? String(cr.sellRate) : '',
        };
        const liqVal = deskToManage.fiatLiquidity?.[c];
        liqDraft[c] = liqVal && liqVal > 0 ? String(liqVal) : '';
      });
    setManageCustomRates(rateDraft);
    setManageFiatLiquidity(liqDraft);
    setManageLiquidityNote(deskToManage.liquidityNote || '');
    setManageCity(deskToManage.city || '');
    setManageAddress(deskToManage.locationAddress || '');
    setManageMinTxUsdt(deskToManage.otcLimits?.minTransactionUsdt ? String(deskToManage.otcLimits.minTransactionUsdt) : '');
    setManageMaxTxUsdt(deskToManage.otcLimits?.maxTransactionUsdt ? String(deskToManage.otcLimits.maxTransactionUsdt) : '');
    setManageIncomingCapUsdt(deskToManage.otcLimits?.incomingUsdtCapacity ? String(deskToManage.otcLimits.incomingUsdtCapacity) : '');
    setManageDailyLimitUsdt(deskToManage.otcLimits?.dailyUsdtLimit ? String(deskToManage.otcLimits.dailyUsdtLimit) : '');
    setManageDeskModalOpen(true);
  };

  // Independent OTC Counter Open/Closed toggle (NEVER alters P2P Online/Offline status)
  const handleToggleOtcCounterOpen = async (nextOpen: boolean) => {
    try {
      const res = await api.patch('/otc/my-desk', { isOnline: nextOpen });
      if (res.data?.success && res.data?.data) {
        const updatedDesk = res.data.data;
        setMyDesk(updatedDesk);
        setDesks((prev) =>
          prev.map((d) =>
            d.id === updatedDesk.id
              ? { ...d, isOnline: Boolean(updatedDesk.isOnline), counterStatus: updatedDesk.isOnline ? 'OPEN' : 'CLOSED' }
              : d
          )
        );
        fetchDesks();
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('avora_otc_sync_ts', String(Date.now()));
          } catch {}
          window.dispatchEvent(new Event('avora-otc-desk-updated'));
        }
      }
    } catch {
      // ignore transient errors
    }
  };

  const handleSaveMyDeskRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setManageSaving(true);
    setManageError(null);
    setManageSuccess(null);
    try {
      const parsedCurrencies = manageCurrencies
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
      const sanitizedRates: Record<string, { buyRate?: number | null; sellRate?: number | null }> = {};
      Object.entries(manageCustomRates).forEach(([cur, pair]) => {
        const b = pair.buyRate ? parseFloat(pair.buyRate) : null;
        const s = pair.sellRate ? parseFloat(pair.sellRate) : null;
        if ((b && Number.isFinite(b) && b > 0) || (s && Number.isFinite(s) && s > 0)) {
          sanitizedRates[cur.toUpperCase()] = {
            ...(b && b > 0 ? { buyRate: b } : {}),
            ...(s && s > 0 ? { sellRate: s } : {}),
          };
        }
      });

      const sanitizedFiatLiquidity: Record<string, number> = {};
      Object.entries(manageFiatLiquidity).forEach(([cur, rawVal]) => {
        const num = parseFloat(rawVal);
        if (Number.isFinite(num) && num > 0) {
          sanitizedFiatLiquidity[cur.toUpperCase()] = num;
        }
      });

      const res = await api.patch('/otc/my-desk', {
        isOnline: manageOnline,
        city: manageCity.trim() || undefined,
        locationAddress: manageAddress.trim() || undefined,
        buyRateMarginPct: parseFloat(manageBuyMargin) || 0,
        sellRateMarginPct: parseFloat(manageSellMargin) || 0,
        supportedCurrencies: parsedCurrencies.length > 0 ? parsedCurrencies : ['USDT', 'USD'],
        settlementMethods: manageMethodsList.length > 0 ? manageMethodsList : ['Bank Transfer'],
        customRates: sanitizedRates,
        fiatLiquidity: sanitizedFiatLiquidity,
        liquidityNote: manageLiquidityNote.trim(),
        otcLimits: {
          minTransactionUsdt: manageMinTxUsdt.trim() ? parseFloat(manageMinTxUsdt) : null,
          maxTransactionUsdt: manageMaxTxUsdt.trim() ? parseFloat(manageMaxTxUsdt) : null,
          incomingUsdtCapacity: manageIncomingCapUsdt.trim() ? parseFloat(manageIncomingCapUsdt) : null,
          dailyUsdtLimit: manageDailyLimitUsdt.trim() ? parseFloat(manageDailyLimitUsdt) : null,
        },
      });

      if (res.data?.success) {
        setMyDesk(res.data.data);
        setManageSuccess('Your OTC Desk rates, fiat liquidity & payment methods have been updated live!');
        fetchDesks();
        refreshUser();
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('avora_otc_sync_ts', String(Date.now()));
          } catch {}
          window.dispatchEvent(new Event('avora-otc-desk-updated'));
        }
      }
    } catch (err: any) {
      setManageError(extractErrorMessage(err, 'Failed to update OTC Desk rates.'));
    } finally {
      setManageSaving(false);
    }
  };

  useEffect(() => {
    fetchDesks();
  }, []);

  useEffect(() => {
    const nextUid = user?.id || null;
    if (prevUserIdRef.current !== null && prevUserIdRef.current !== nextUid) {
      // Account switched (e.g. another tab logged into a different user in the same browser):
      // immediately clear stale trade/quote modal state so UI never mixes two accounts.
      setChatModalOpen(false);
      setActiveTrade(null);
      setActiveQuote(null);
      setMessages([]);
      setCounterModalOpen(false);
      setActiveCounterOrder(null);
      setCounterOrders([]);
      setWalletBalances({});
      setPendingWalletBalances({});
      prevTradeStatusesRef.current = {};
      prevCounterStatusesRef.current = {};
      deepLinkTradeHandledRef.current = null;
      deepLinkInquiryHandledRef.current = null;
      deepLinkCounterHandledRef.current = null;
    }
    prevUserIdRef.current = nextUid;

    if (!user) {
      setMyTrades([]);
      setMyDesk(null);
      setOtcInquiries([]);
      setCounterOrders([]);
      return;
    }
    fetchMyTrades();
    fetchMyDesk();
    fetchMyInquiries();
    fetchCounterOrders();
    fetchWalletBalances();
    const interval = setInterval(() => {
      fetchMyTrades();
      fetchMyInquiries();
      fetchCounterOrders();
    }, 6000);
    return () => clearInterval(interval);
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSync = () => {
      fetchDesks();
      fetchMyDesk();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'avora_otc_sync_ts' || e.key === 'avora_availability_sync_ts') {
        onSync();
      }
    };
    window.addEventListener('avora-availability-updated', onSync);
    window.addEventListener('avora-otc-desk-updated', onSync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('avora-availability-updated', onSync);
      window.removeEventListener('avora-otc-desk-updated', onSync);
      window.removeEventListener('storage', onStorage);
    };
  }, [user]);

  const openDeepLinkTargets = useCallback(
    (searchStr?: string, forceReopen = false) => {
      if (!user || typeof window === 'undefined') return;
      const params = new URLSearchParams(
        typeof searchStr === 'string' ? searchStr : window.location.search
      );
      const targetTradeId = params.get('tradeId');
      if (targetTradeId && (forceReopen || deepLinkTradeHandledRef.current !== targetTradeId)) {
        const matched = myTrades.find((t) => t.id === targetTradeId);
        if (matched) {
          deepLinkTradeHandledRef.current = targetTradeId;
          handleOpenExistingTrade(matched);
        } else {
          api
            .get(`/otc/trades/${targetTradeId}`)
            .then((res) => {
              if (res.data?.success && res.data?.data) {
                deepLinkTradeHandledRef.current = targetTradeId;
                handleOpenExistingTrade(res.data.data);
              }
            })
            .catch(() => {});
        }
      }

      const targetInquiryId = params.get('inquiryId');
      if (targetInquiryId && (forceReopen || deepLinkInquiryHandledRef.current !== targetInquiryId)) {
        const matchedInq = otcInquiries.find((q) => q.id === targetInquiryId);
        if (matchedInq) {
          deepLinkInquiryHandledRef.current = targetInquiryId;
          setActiveInquiry(matchedInq);
          setInquiryDesk(matchedInq.desk || null);
          setInquiryError(null);
          setInquiryModalOpen(true);
        }
        api
          .get(`/otc/inquiries/${targetInquiryId}`)
          .then((res) => {
            if (res.data?.success && res.data?.data) {
              deepLinkInquiryHandledRef.current = targetInquiryId;
              setActiveInquiry(res.data.data);
              setInquiryDesk(res.data.data.desk || null);
              setInquiryError(null);
              setInquiryModalOpen(true);
            }
          })
          .catch(() => {});
      }

      const targetCounterCode = params.get('counterCode');
      if (targetCounterCode && (forceReopen || deepLinkCounterHandledRef.current !== targetCounterCode)) {
        deepLinkCounterHandledRef.current = targetCounterCode;
        api
          .get(`/otc/counter-orders/${encodeURIComponent(targetCounterCode)}`)
          .then((res) => {
            if (res.data?.success && res.data?.data) {
              setActiveCounterOrder(res.data.data);
              setCounterModalOpen(true);
            }
          })
          .catch(() => {});
      }
    },
    [user, myTrades, otcInquiries]
  );

  // Deep-link ?tradeId=... or ?inquiryId=... support when navigating from live notifications
  useEffect(() => {
    openDeepLinkTargets();
  }, [openDeepLinkTargets]);

  // Also allow re-opening the same notification target immediately when already on /exchange
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onNotificationNavigate = (ev: Event) => {
      const actionUrl = (ev as CustomEvent<{ actionUrl?: string }>).detail?.actionUrl || '';
      if (!actionUrl.startsWith('/exchange')) return;
      const qIdx = actionUrl.indexOf('?');
      if (qIdx >= 0) {
        openDeepLinkTargets(actionUrl.slice(qIdx + 1), true);
      }
    };
    window.addEventListener('avora-notification-navigate', onNotificationNavigate);
    return () => window.removeEventListener('avora-notification-navigate', onNotificationNavigate);
  }, [openDeepLinkTargets]);

  // Live 3-second polling for open Inquiry chat modal
  useEffect(() => {
    if (!user || !inquiryModalOpen || !activeInquiry?.id) return;
    let cancelled = false;
    const refreshInquiry = async () => {
      try {
        const res = await api.get(`/otc/inquiries/${activeInquiry.id}`);
        if (!cancelled && res.data?.success && res.data?.data) {
          setActiveInquiry(res.data.data);
        }
      } catch {
        // ignore transient polling error
      }
    };
    const interval = setInterval(refreshInquiry, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user, inquiryModalOpen, activeInquiry?.id]);

  useEffect(() => {
    if (inquiryModalOpen && inquiryMessagesEndRef.current) {
      inquiryMessagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [inquiryModalOpen, activeInquiry?.messages?.length]);

  // Live 3-second chat & escrow status polling while trade room is open
  useEffect(() => {
    if (!user || !chatModalOpen || !activeTrade?.id) return;
    let cancelled = false;
    let lastKnownStatus = activeTrade.status;
    const refreshActiveChat = async () => {
      try {
        const res = await api.get(`/otc/trades/${activeTrade.id}`);
        if (!cancelled && res.data?.success && res.data?.data) {
          const fresh = res.data.data;
          setActiveTrade(fresh);
          setMessages(fresh.messages || []);
          if (fresh.status !== lastKnownStatus) {
            lastKnownStatus = fresh.status;
            if (fresh.status === 'COMPLETED' || fresh.status === 'CANCELLED') {
              fetchWalletBalances();
              notifyBalanceUpdated();
              fetchMyTrades();
            }
          }
        }
      } catch {
        // Ignore transient network hiccups
      }
    };
    const interval = setInterval(refreshActiveChat, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user?.id, chatModalOpen, activeTrade?.id]);

  // Auto-scroll message log when new messages arrive
  useEffect(() => {
    if (chatModalOpen && activeTrade && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [chatModalOpen, activeTrade?.id, messages.length]);

  const filteredDesks = desks.filter((d) => {
    if (
      selectedCountry !== 'ALL' &&
      d.countryCode.toUpperCase() !== selectedCountry.toUpperCase()
    ) {
      return false;
    }
    if (searchCity.trim()) {
      const q = searchCity.toLowerCase();
      const match =
        d.city.toLowerCase().includes(q) ||
        d.locationAddress.toLowerCase().includes(q) ||
        (d.landmark || '').toLowerCase().includes(q) ||
        d.deskName.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  // Handle Apply to Operate OTC Desk ($1,000 Deposit)
  const handleApplyDesk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/login?redirect=/exchange');
      return;
    }

    if (!applyCity.trim()) {
      setApplyError('Please enter the city where your OTC desk operates.');
      return;
    }

    if (applyAddress.trim().length < 5) {
      setApplyError(
        'Please enter a detailed physical street/office settlement address (at least 5 characters).'
      );
      return;
    }

    if (!effectiveGoogleMapsUrl) {
      setApplyError(
        'Please capture your GPS coordinates, enter your full street address, or paste a Google Maps location link.'
      );
      return;
    }

    setApplyLoading(true);
    setApplyError(null);
    setApplySuccess(null);

    try {
      const res = await api.post('/otc/apply', {
        deskName: applyDeskName.trim(),
        operatorDisplayName: !user.displayName && applyOperatorDisplayName.trim()
          ? applyOperatorDisplayName.trim()
          : undefined,
        country: applyCountry.trim(),
        countryCode: applyCountryCode.trim(),
        city: applyCity.trim(),
        locationAddress: applyAddress.trim(),
        landmark: applyLandmark.trim() || undefined,
        googleMapsUrl: effectiveGoogleMapsUrl,
        latitude: applyCoords?.lat ?? undefined,
        longitude: applyCoords?.lng ?? undefined,
        supportedCurrencies: applyCurrencies
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        settlementMethods: applyMethods
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        buyRateMarginPct: parseFloat(applyBuyMargin) || 1.2,
        sellRateMarginPct: parseFloat(applySellMargin) || 1.0,
      });

      if (res.data.success) {
        try {
          localStorage.removeItem(OTC_DESK_DRAFT_KEY);
        } catch {}
        setApplySuccess(
          `Application Submitted (${res.data.data?.deskCode || 'UNDER REVIEW'})! Your OTC Desk has been submitted for Admin Compliance approval with $${otcDepositUsd.toLocaleString()} held safely in escrow. It will go live once approved by Admin.`
        );
        refreshUser();
        fetchDesks();
        fetchMyDesk();
        fetchWalletBalances();
        notifyBalanceUpdated();
        setTimeout(() => {
          setApplyModalOpen(false);
          setApplySuccess(null);
        }, 3000);
      }
    } catch (err: any) {
      setApplyError(
        extractErrorMessage(
          err,
          `Failed to activate OTC Desk. Ensure you have $${otcDepositUsd.toLocaleString()} USD/USDT available balance.`
        )
      );
    } finally {
      setApplyLoading(false);
    }
  };

  // Open Chat & Request Quote Modal (defaults to SELL_USDT so customers converting USDT -> INR never get blocked by Desk USDT balance)
  const handleOpenQuoteModal = (desk: OtcDeskItem) => {
    if (!user) {
      router.push('/login?redirect=/exchange');
      return;
    }
    setActiveDeskForQuote(desk);
    setChatTradeType('SELL_USDT');
    setChatFundingSource('AVORA_WALLET');
    const methods = Array.isArray(desk.settlementMethods) ? desk.settlementMethods : [];
    setChatFiatPaymentMethod(methods[0] || 'Physical Cash');
    if (numericCalcAmount > 0) {
      setChatCryptoAmount(String(numericCalcAmount));
    }
    setChatFiatCurrency(
      desk.supportedCurrencies.includes(calcFiatCurrency)
        ? calcFiatCurrency
        : desk.supportedCurrencies.find((c) => c !== 'USDT') || 'USD'
    );
    setActiveQuote(null);
    setActiveTrade(null);
    setMessages([]);
    setQuoteError(null);
    setChatModalOpen(true);
  };

  // Open Pre-Trade OTC Inquiry Modal ("Ask Availability / Currency" without locking escrow)
  const handleOpenInquiryModal = (desk: OtcDeskItem) => {
    if (!user) {
      router.push('/login?redirect=/exchange');
      return;
    }
    const existing = otcInquiries.find((q) => q.deskId === desk.id && q.status !== 'CLOSED');
    setInquiryDesk(desk);
    setActiveInquiry(existing || null);
    setInquiryInitialMsg('');
    setInquiryReplyInput('');
    setInquiryError(null);
    setInquiryModalOpen(true);
  };

  const handleOpenExistingInquiry = async (inq: any) => {
    setInquiryDesk(inq.desk || null);
    setActiveInquiry(inq);
    setInquiryInitialMsg('');
    setInquiryReplyInput('');
    setInquiryError(null);
    setInquiryModalOpen(true);
    try {
      const res = await api.get(`/otc/inquiries/${inq.id}`);
      if (res.data?.success && res.data?.data) {
        setActiveInquiry(res.data.data);
      }
    } catch {
      // keep loaded state
    }
  };

  const handleCreateInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquiryDesk || !inquiryInitialMsg.trim()) return;
    setInquiryLoading(true);
    setInquiryError(null);
    try {
      const res = await api.post(`/otc/desks/${inquiryDesk.id}/inquire`, {
        message: inquiryInitialMsg.trim(),
      });
      if (res.data?.success && res.data?.data) {
        setActiveInquiry(res.data.data);
        setInquiryInitialMsg('');
        fetchMyInquiries();
      }
    } catch (err: any) {
      setInquiryError(extractErrorMessage(err, 'Failed to send message to OTC desk.'));
    } finally {
      setInquiryLoading(false);
    }
  };

  const handleSendInquiryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInquiry || !inquiryReplyInput.trim()) return;
    const text = inquiryReplyInput.trim();
    setInquiryReplyInput('');
    setInquiryLoading(true);
    setInquiryError(null);
    try {
      const res = await api.post(`/otc/inquiries/${activeInquiry.id}/messages`, {
        message: text,
      });
      if (res.data?.success && res.data?.data) {
        setActiveInquiry((prev: any) =>
          prev ? { ...prev, messages: [...(prev.messages || []), res.data.data] } : prev
        );
        fetchMyInquiries();
      }
    } catch (err: any) {
      setInquiryError(extractErrorMessage(err, 'Failed to send message.'));
      setInquiryReplyInput(text);
    } finally {
      setInquiryLoading(false);
    }
  };

  const handleOpenExistingTrade = async (tradeItem: any) => {
    setActiveDeskForQuote(tradeItem.desk || null);
    setActiveQuote(null);
    setActiveTrade(tradeItem);
    setMessages(tradeItem.messages || []);
    setQuoteError(null);
    setChatModalOpen(true);
    try {
      const res = await api.get(`/otc/trades/${tradeItem.id}`);
      if (res.data?.success && res.data?.data) {
        setActiveTrade(res.data.data);
        setMessages(res.data.data.messages || []);
      }
    } catch {
      // keep loaded state
    }
  };

  // Request Quote from Desk
  const handleRequestQuote = async () => {
    if (!activeDeskForQuote) return;
    if (!user) {
      router.push('/login?redirect=/exchange');
      return;
    }
    setQuoteLoading(true);
    setQuoteError(null);

    try {
      const res = await api.post('/otc/quote', {
        deskId: activeDeskForQuote.id,
        tradeType: chatTradeType,
        cryptoAmount: parseFloat(chatCryptoAmount),
        fiatCurrency: chatFiatCurrency,
      });

      if (res.data.success) {
        setActiveQuote(res.data.data);
      }
    } catch (err: any) {
      setQuoteError(extractErrorMessage(err, 'Failed to fetch live quote from desk operator.'));
    } finally {
      setQuoteLoading(false);
    }
  };

  // Accept Quote and Start Live Escrow Trade (unlocks counter address & Google Maps pin!)
  const handleAcceptQuote = async () => {
    if (!activeQuote) return;
    setQuoteLoading(true);
    setQuoteError(null);

    try {
      const res = await api.post('/otc/trades/accept-quote', { quoteId: activeQuote.id });
      if (res.data.success) {
        const created = res.data.data;
        setActiveTrade(created);
        setMessages([
          {
            id: 'sys-1',
            senderName: 'Avora Security Escrow',
            message: `Trade ${created.tradeCode} started. Escrow locked by Avora Bank. Commission: ${otcCommission.operatorFeePct}% OTC Broker, ${otcCommission.platformFeePct}% Avora Bank. Exact counter address & Google Maps pin are now unlocked above.`,
            createdAt: new Date().toISOString(),
          },
        ]);
        // Fetch hydrated trade so unlocked counter address, landmark & Google Maps pin populate immediately
        api
          .get(`/otc/trades/${created.id}`)
          .then((trRes) => {
            if (trRes.data?.success && trRes.data?.data) {
              setActiveTrade(trRes.data.data);
              if (trRes.data.data.desk) setActiveDeskForQuote(trRes.data.data.desk);
              if (Array.isArray(trRes.data.data.messages)) setMessages(trRes.data.data.messages);
            }
          })
          .catch(() => {});
        fetchMyTrades();
        fetchWalletBalances();
        notifyBalanceUpdated();
      }
    } catch (err: any) {
      setQuoteError(extractErrorMessage(err, 'Failed to initiate escrow trade. Check balance.'));
    } finally {
      setQuoteLoading(false);
    }
  };

  // Customer-Initiated Order-Specific External Wallet BEP-20 OTC Order (Avora Escrow + Auto Commission)
  const handleCreateCustomerOnChainOrder = async () => {
    if (!activeDeskForQuote) return;
    if (!user) {
      router.push('/login?redirect=/exchange');
      return;
    }
    const amt = parseFloat(chatCryptoAmount || '0');
    if (!Number.isFinite(amt) || amt < 10) {
      setQuoteError('Minimum order-specific BEP-20 OTC amount is 10 USDT.');
      return;
    }
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const res = await api.post('/otc/orders/onchain', {
        deskId: activeDeskForQuote.id,
        tradeType: chatTradeType,
        cryptoAmount: amt,
        fiatCurrency: chatFiatCurrency,
        fiatPaymentMethod: chatFiatPaymentMethod,
      });
      if (res.data?.success && res.data?.data) {
        const createdOrder: OtcCounterOrder = res.data.data;
        setCounterOrders((prev) => [createdOrder, ...prev.filter((o) => o.id !== createdOrder.id)]);
        closeChatModal();
        setActiveCounterOrder(createdOrder);
        setCounterModalOpen(true);
      }
    } catch (err: any) {
      setQuoteError(
        extractErrorMessage(err, 'Failed to register Order-Specific Avora BEP-20 OTC Order.')
      );
    } finally {
      setQuoteLoading(false);
    }
  };

  // Send Message in Live Trade Chat
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeTrade) return;

    setMsgLoading(true);
    try {
      const res = await api.post(`/otc/trades/${activeTrade.id}/messages`, {
        message: chatInput.trim(),
      });
      if (res.data.success) {
        setMessages((prev) => [...prev, res.data.data]);
        setChatInput('');
        fetchMyTrades();
      }
    } catch (err: any) {
      setQuoteError(extractErrorMessage(err, 'Failed to send message.'));
    } finally {
      setMsgLoading(false);
    }
  };

  // Seller/Operator or Admin releases escrow to Buyer
  const handleReleaseEscrow = async () => {
    if (!activeTrade) return;
    if (
      !confirm(
        'Confirm receipt of fiat funds and complete this transaction? This will release the escrowed USDT to the buyer and disburse broker commissions.'
      )
    ) {
      return;
    }
    setReleasing(true);
    setQuoteError(null);
    try {
      const res = await api.post(`/otc/trades/${activeTrade.id}/release`);
      if (res.data?.success) {
        setActiveTrade((prev: any) => ({ ...prev, status: 'COMPLETED' }));
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            senderName: 'Avora Security Escrow',
            message:
              `Transaction completed! Escrow released and trade marked COMPLETED. Net crypto delivered to buyer and ${otcCommission.operatorFeePct}% OTC Broker commission distributed.`,
            createdAt: new Date().toISOString(),
          },
        ]);
        fetchMyTrades();
        fetchWalletBalances();
        notifyBalanceUpdated();
      }
    } catch (err: any) {
      setQuoteError(extractErrorMessage(err, 'Failed to release escrow.'));
    } finally {
      setReleasing(false);
    }
  };

  const handleDisputeTrade = async () => {
    if (!activeTrade) return;
    const reason = window.prompt(
      'Enter dispute reason for Avora Compliance review (e.g. "Fiat transfer sent, awaiting release"):'
    );
    if (!reason || !reason.trim()) return;
    setTradeActionLoading(true);
    setQuoteError(null);
    try {
      const res = await api.post(`/otc/trades/${activeTrade.id}/dispute`, {
        reason: reason.trim(),
      });
      if (res.data?.success) {
        setActiveTrade((prev: any) => ({ ...prev, status: 'DISPUTED', disputeReason: reason.trim() }));
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            senderName: 'Avora Security Escrow',
            message: `DISPUTE OPENED: "${reason.trim()}". Escalated to Avora Admin Compliance.`,
            createdAt: new Date().toISOString(),
          },
        ]);
        fetchMyTrades();
      }
    } catch (err: any) {
      setQuoteError(extractErrorMessage(err, 'Failed to open dispute.'));
    } finally {
      setTradeActionLoading(false);
    }
  };

  const handleCancelTrade = async () => {
    if (!activeTrade) return;
    if (!confirm('Cancel this OTC trade and return escrowed USDT back to the seller?')) return;
    setTradeActionLoading(true);
    setQuoteError(null);
    try {
      const res = await api.post(`/otc/trades/${activeTrade.id}/cancel`, {
        reason: 'Cancelled by participant',
      });
      if (res.data?.success) {
        setActiveTrade((prev: any) => ({ ...prev, status: 'CANCELLED' }));
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            senderName: 'Avora Security Escrow',
            message: 'Trade cancelled. Escrowed USDT unlocked back to seller.',
            createdAt: new Date().toISOString(),
          },
        ]);
        fetchMyTrades();
        fetchWalletBalances();
        notifyBalanceUpdated();
      }
    } catch (err: any) {
      setQuoteError(extractErrorMessage(err, 'Failed to cancel trade.'));
    } finally {
      setTradeActionLoading(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!activeTrade) return;
    const fiatDisplay = `${parseFloat(activeTrade.fiatAmount).toFixed(2)} ${activeTrade.fiatCurrency}`;
    const payeeLabel = activeTrade.tradeType === 'SELL_USDT' ? 'the USDT seller' : 'the OTC desk operator';
    if (
      !confirm(
        `Confirm that you have completed payment of ${fiatDisplay} to ${payeeLabel} (via physical counter cash, UPI, or bank transfer)?`
      )
    ) {
      return;
    }
    setTradeActionLoading(true);
    setQuoteError(null);
    try {
      const res = await api.post(`/otc/trades/${activeTrade.id}/mark-paid`);
      if (res.data?.success) {
        setActiveTrade((prev: any) => ({ ...prev, status: 'PAID' }));
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            senderName: 'Avora Security Escrow',
            message: `[PAYMENT COMPLETED]: Buyer marked payment of ${fiatDisplay} as completed. ${activeTrade.tradeType === 'SELL_USDT' ? 'Seller' : 'Desk operator'}, please confirm receipt and complete trade / release escrow.`,
            createdAt: new Date().toISOString(),
          },
        ]);
        fetchMyTrades();
      }
    } catch (err: any) {
      setQuoteError(extractErrorMessage(err, 'Failed to mark payment completed.'));
    } finally {
      setTradeActionLoading(false);
    }
  };

  const isSellerOnActiveTrade = useMemo(() => {
    if (!activeTrade || !user) return false;
    const sellerId =
      activeTrade.tradeType === 'SELL_USDT'
        ? activeTrade.customerId
        : activeTrade.operatorId;
    return user.id === sellerId || user.role === 'ADMIN';
  }, [activeTrade, user]);

  const isBuyerOnActiveTrade = useMemo(() => {
    if (!activeTrade || !user) return false;
    const buyerId =
      activeTrade.tradeType === 'SELL_USDT'
        ? activeTrade.operatorId
        : activeTrade.customerId;
    return user.id === buyerId || user.role === 'ADMIN';
  }, [activeTrade, user]);

  const desksPagination = usePagination(filteredDesks, 50);
  const myTradesPagination = usePagination(myTrades, 50);
  const otcInquiriesPagination = usePagination(otcInquiries, 50);
  const desksScrollRef = useRef<HTMLDivElement>(null);

  const scrollToOtcSection = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {/* Header Banner */}
      <div className="text-center max-w-4xl mx-auto space-y-3">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
          <span>City-Based OTC Counter Network • Independent of P2P Limits &amp; Inventory</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
          Avora <span className="text-emerald-600 dark:text-emerald-400">Physical OTC Counter Desks</span>
        </h1>

        <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base leading-relaxed max-w-3xl mx-auto">
          Exchange USDT for local fiat currencies (INR, LKR, AED, GEL, USD, EUR) at verified city-based OTC counters with Google Maps pins, atomic USDT reservation in escrow, automatic {otcCommission.totalFeePct}% commission split ({otcCommission.operatorFeePct}% OTC Broker + {otcCommission.platformFeePct}% Avora Bank), and completely separate limits from P2P.
        </p>

        {/* How OTC Works */}
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-slate-700 dark:text-slate-200 text-xs flex flex-col sm:flex-row items-start gap-3 text-left max-w-3xl mx-auto shadow-sm">
          <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-500 mt-0.5" />
          <div className="space-y-1">
            <h5 className="font-bold text-slate-900 dark:text-white">How OTC Counter Settlement Works (Independent of P2P)</h5>
            <p className="leading-relaxed text-slate-600 dark:text-slate-300">
              <strong>1. Pick a City Counter</strong> &amp; check INR/fiat liquidity (zero P2P limit restrictions).{' '}
              <strong>2. Reserve USDT in Escrow</strong> — click <em>Start OTC Trade</em> to lock USDT (selling your USDT works even when the desk has $0 USDT).{' '}
              <strong>3. Handover Fiat &amp; Complete</strong> — once Cash / UPI / Bank transfer is confirmed, USDT releases to the buyer with automatic {otcCommission.operatorFeePct}% broker + {otcCommission.platformFeePct}% platform commission deduction. Walk-in external wallets can also use On-Chain BEP-20 QR in the Counter Terminal.
            </p>
          </div>
        </div>

        {/* Action CTAs */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {myDesk && myDesk.status === 'ACTIVE' ? (
            <button
              onClick={() => openManageDeskModal(myDesk)}
              className="px-5 py-3 rounded-2xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center gap-2 transition-all cursor-pointer"
            >
              <Sliders className="w-4 h-4" />
              <span>Manage My OTC Desk &amp; Live Rates ({myDesk.deskCode})</span>
            </button>
          ) : myDesk && myDesk.status === 'UNDER_REVIEW' ? (
            <div className="px-5 py-3 rounded-2xl font-bold text-xs bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 shadow-sm flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>Application Pending Admin Approval ({myDesk.deskCode})</span>
            </div>
          ) : (
            <button
              onClick={() => setApplyModalOpen(true)}
              className="px-5 py-3 rounded-2xl font-bold text-xs bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white shadow-lg flex items-center gap-2 transition-all cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Apply to Operate an OTC Desk (${otcDepositUsd.toLocaleString()} Deposit)</span>
            </button>
          )}

          <Link
            href="/p2p"
            className="px-5 py-3 rounded-2xl font-bold text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 shadow-sm flex items-center gap-2 transition-all"
          >
            <ArrowRightLeft className="w-4 h-4 text-emerald-500" />
            <span>Visit P2P Marketplace ($50 Deposit)</span>
          </Link>

          {user && (
            <Link
              href="/dashboard?tab=operator"
              className="px-4 py-3 rounded-2xl font-bold text-xs border border-indigo-500/35 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-600 hover:text-white shadow-sm flex items-center gap-2 transition-all"
              title="Open Dual Operator Hub with independent OTC Dashboard and P2P Dashboard"
            >
              <Sliders className="w-4 h-4" />
              <span>Operator Hub (OTC &amp; P2P Dashboards)</span>
            </Link>
          )}
        </div>

        {/* Quick Section Jump Bar so all lower sections are immediately discoverable */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
          <button
            type="button"
            onClick={() => scrollToOtcSection('otc-desks-section')}
            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>OTC Desks ({filteredDesks.length})</span>
            <ArrowDown className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => scrollToOtcSection('otc-calculator')}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-500" />
            <span>Rate Calculator</span>
          </button>
          {user && myDesk && (
            <button
              type="button"
              onClick={() => scrollToOtcSection('otc-my-desk')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>My Desk</span>
            </button>
          )}
          {user && myTrades.length > 0 && (
            <button
              type="button"
              onClick={() => scrollToOtcSection('otc-active-trades')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
              <span>Active Trades ({myTrades.length})</span>
            </button>
          )}
          {user && otcInquiries.length > 0 && (
            <button
              type="button"
              onClick={() => scrollToOtcSection('otc-inquiries')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              <span>Inquiries ({otcInquiries.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Available Balance Overview for OTC Traders & Operators */}
      {user && (
        <div className="max-w-4xl mx-auto">
          <AvailableBalanceBanner
            mode="overview"
            currencies={['USDT', 'USD', 'EUR', 'INR', 'AED', 'GEL']}
            label="Your Available OTC Trading Balance (Live)"
          />
        </div>
      )}

      {/* Operator Application / Live Rate & Pricing Control Card */}
      {user && myDesk && (
        <div
          id="otc-my-desk"
          className={`p-5 sm:p-6 rounded-3xl border text-white shadow-xl flex flex-col gap-4 scroll-mt-20 ${
            myDesk.status === 'UNDER_REVIEW'
              ? 'bg-gradient-to-r from-amber-950/90 via-slate-900 to-slate-950 border-amber-500/40'
              : myDesk.status === 'SUSPENDED' || myDesk.status === 'CLOSED'
              ? 'bg-gradient-to-r from-rose-950/90 via-slate-900 to-slate-950 border-rose-500/40'
              : 'bg-gradient-to-r from-emerald-950/90 via-slate-900 to-slate-950 border-emerald-500/40'
          }`}
        >
          {/* Row 1: Desk Identity + Action Controls */}
          <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {myDesk.status === 'UNDER_REVIEW' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase tracking-wider border border-amber-500/30">
                    OTC Desk Application • PENDING ADMIN APPROVAL
                  </span>
                ) : myDesk.status === 'SUSPENDED' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-black uppercase tracking-wider border border-rose-500/30">
                    OTC Desk • SUSPENDED
                  </span>
                ) : myDesk.status === 'CLOSED' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-black uppercase tracking-wider border border-slate-700">
                    OTC Desk • CLOSED / DECLINED
                  </span>
                ) : (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                      myDesk.isOnline
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    My OTC Provider Desk • {myDesk.isOnline ? 'COUNTER OPEN' : 'COUNTER CLOSED'}
                  </span>
                )}
                <span className="font-mono text-xs text-slate-400">{myDesk.deskCode}</span>
                {myDesk.operatorDisplayName && (
                  <span className="font-mono text-xs text-emerald-300">@{myDesk.operatorDisplayName}</span>
                )}
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                  ${Number(myDesk.securityDeposit || otcDepositUsd).toLocaleString()} {myDesk.depositStatus === 'REFUNDED' ? 'Deposit Refunded' : 'Security Deposit Protected'}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-xl font-black text-white">{myDesk.deskName}</h2>
                <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    {myDesk.city}, {myDesk.country} ({myDesk.countryCode}) • {myDesk.locationAddress}
                  </span>
                </span>
                {myDesk.landmark && (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Landmark: {myDesk.landmark}
                  </span>
                )}
                <a
                  href={getDeskGoogleMapsHref(myDesk)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 hover:underline"
                >
                  <Navigation className="w-3 h-3" />
                  <span>View Pin on Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {myDesk.status === 'ACTIVE' && (
              <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCounterPrefill(null);
                    setActiveCounterOrder(null);
                    setCounterModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-lg flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span>Open Counter Terminal</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleOtcCounterOpen(!myDesk.isOnline)}
                  className={`px-3.5 py-2 rounded-2xl font-bold text-xs border shadow-md flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                    myDesk.isOnline
                      ? 'bg-slate-900 hover:bg-slate-800 text-emerald-300 border-emerald-500/40'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                  }`}
                  title="Open or Close your physical OTC Counter (independent of P2P Online/Offline status)"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      myDesk.isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-300'
                    }`}
                  />
                  <span>{myDesk.isOnline ? 'Counter: OPEN (Close)' : 'Counter: CLOSED (Open)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openManageDeskModal(myDesk)}
                  className="px-3.5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sliders className="w-3.5 h-3.5 shrink-0" />
                  <span>Rates &amp; Fiat Liquidity</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCloseDeskConfirmOpen(true)}
                  className="px-3.5 py-2 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold text-xs border border-rose-500/30 flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
                  title="Close OTC Desk and refund security deposit"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Close Desk &amp; Refund</span>
                </button>
              </div>
            )}
          </div>

          {/* Row 2: Full-Width Rates, Currencies, Rails & KPI Stats (never squeezed) */}
          {myDesk.status === 'UNDER_REVIEW' ? (
            <div className="space-y-2">
              <p className="text-xs text-amber-200/90 leading-relaxed max-w-2xl">
                Your OTC Desk application is currently under Admin Compliance verification (${Number(myDesk.securityDeposit || otcDepositUsd).toLocaleString()} security deposit held in escrow). It will go live in the public OTC directory once approved by Admin.
              </p>
              <button
                type="button"
                onClick={() => setCloseDeskConfirmOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold text-xs border border-rose-500/40 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Withdraw Application &amp; Refund ${Number(myDesk.securityDeposit || otcDepositUsd).toLocaleString()} Deposit</span>
              </button>
            </div>
          ) : myDesk.status === 'CLOSED' ? (
            <p className="text-xs text-rose-200/90 leading-relaxed max-w-2xl">
              This OTC desk listing is closed ({myDesk.depositStatus}). {myDesk.adminNotes ? `Compliance Note: ${myDesk.adminNotes}` : 'You may submit a new application anytime.'}
            </p>
          ) : (
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 font-mono">
                <span>Buy Margin: <strong className="text-emerald-400">+{myDesk.buyRateMarginPct}%</strong></span>
                <span className="text-slate-600">•</span>
                <span>Sell Margin: <strong className="text-sky-400">-{myDesk.sellRateMarginPct}%</strong></span>
                <span className="text-slate-600">•</span>
                <span>
                  Custom Fixed Rates:{' '}
                  <strong className="text-amber-300">
                    {myDesk.customRates && Object.keys(myDesk.customRates).length > 0
                      ? Object.entries(myDesk.customRates)
                          .map(([cur, p]) => `${cur}: ${p.buyRate || '-'} / ${p.sellRate || '-'}`)
                          .join(' | ')
                      : 'Following Live Market + Margins'}
                  </strong>
                </span>
                <span className="text-slate-600">•</span>
                <span>
                  Rating: <strong className="text-amber-400">★ {myDesk.rating?.toFixed(2) || '5.00'}</strong> ({myDesk.completedTrades}/{myDesk.totalTrades} settled)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <div className="flex flex-wrap gap-1">
                  {(myDesk.supportedCurrencies || []).map((c) => (
                    <span key={c} className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] font-bold text-slate-200">
                      {c}
                    </span>
                  ))}
                </div>
                <span className="text-slate-500">•</span>
                <span className="text-slate-300">
                  Rails: <strong className="text-white">{(myDesk.settlementMethods || []).join(', ')}</strong>
                </span>
                {myDesk.fiatLiquidity && Object.keys(myDesk.fiatLiquidity).length > 0 && (
                  <>
                    <span className="text-slate-500">•</span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200 font-mono font-bold">
                      <Banknote className="w-3.5 h-3.5 text-sky-400" />
                      <span>
                        Fiat Liquidity:{' '}
                        {Object.entries(myDesk.fiatLiquidity)
                          .map(([cur, amt]) => `${Number(amt).toLocaleString()} ${cur}`)
                          .join(' | ')}
                      </span>
                    </span>
                  </>
                )}
              </div>

              {myDesk.status === 'ACTIVE' && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/30 space-y-1 min-w-0">
                    <div className="text-[11px] text-emerald-300 font-bold uppercase tracking-wide">
                      Your Earned ({otcCommission.operatorFeePct}%)
                    </div>
                    <div className="text-base sm:text-lg font-black font-mono text-emerald-400 whitespace-nowrap">
                      +{myDesk.commissionStats?.earnedCommissionUsdt || '0.00'} USDT
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-amber-950/40 border border-amber-500/30 space-y-1 min-w-0">
                    <div className="text-[11px] text-amber-300 font-bold uppercase tracking-wide">
                      Pending in Escrow
                    </div>
                    <div className="text-base sm:text-lg font-black font-mono text-amber-300 whitespace-nowrap">
                      {myDesk.commissionStats?.pendingCommissionUsdt || '0.00'} USDT
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-1 min-w-0">
                    <div className="text-[11px] text-slate-400 font-bold uppercase tracking-wide">
                      Avora Fee ({otcCommission.platformFeePct}%)
                    </div>
                    <div className="text-base sm:text-lg font-black font-mono text-white whitespace-nowrap">
                      {myDesk.commissionStats?.platformFeeGeneratedUsdt || '0.00'} USDT
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-1 min-w-0">
                    <div className="text-[11px] text-slate-400 font-bold uppercase tracking-wide">
                      Settled Volume
                    </div>
                    <div className="text-base sm:text-lg font-black font-mono text-sky-300 whitespace-nowrap">
                      {myDesk.commissionStats?.completedVolumeUsdt || '0.00'} USDT
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Section A — Dedicated OTC Operator Dashboard (City-Based Counter Analytics, Limits, Incoming USDT & CSV Report) */}
      {user && myDesk && myDesk.status === 'ACTIVE' && (
        <OperatorDualDashboard
          mode="OTC_ONLY"
          onOpenCounterTerminal={() => {
            setCounterPrefill(null);
            setActiveCounterOrder(null);
            setCounterModalOpen(true);
          }}
          onOpenManageOtcDesk={() => openManageDeskModal(myDesk)}
          onOpenCounterOrder={(ord) => {
            setActiveCounterOrder(ord);
            setCounterModalOpen(true);
          }}
        />
      )}

      {/* Guest Preview Notice */}
      {!user && (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-rose-950 via-slate-900 to-rose-950 text-white border border-rose-500/30 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-white">Avora Bank OTC &amp; Physical Liquidity Desk</p>
              <p className="text-xs text-slate-300">
                You are browsing active desks in preview mode. Please sign in to initiate quotes, chat with operators, or apply for an OTC desk.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login?redirect=/exchange"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-500 hover:bg-rose-400 text-slate-950 transition-all shadow-md"
            >
              Sign In to Trade
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 rounded-xl text-xs font-bold border border-white/20 hover:bg-white/10 text-white transition-all"
            >
              Open Account
            </Link>
          </div>
        </div>
      )}

      {/* Mandatory Off-Platform Security & Account-Block Warning */}
      <OutsideSystemDisclaimer compact />

      {/* ========================================================================= */}
      {/* SECTION 1: GLOBAL OTC DESK DISCOVERY */}
      {/* ========================================================================= */}
      <div id="otc-desks-section" className="space-y-5 scroll-mt-20">
        <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <MapPin className="w-6 h-6 text-emerald-500" />
              <span>Available OTC Desks by Location</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Browse independent, ${otcDepositUsd.toLocaleString()}-deposit verified OTC operators with mapped physical pickup counters &amp; landmarks
            </p>
          </div>

          {/* Location Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <input
                type="text"
                placeholder="Search city, address, landmark, desk..."
                value={searchCity}
                onChange={(e) => setSearchCity(e.target.value)}
                className="w-full sm:w-72 px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
              />
              <SearchableCountrySelect
                showAllOption
                allOptionLabel="All Desks (Global)"
                value={selectedCountry}
                onChange={(c) => setSelectedCountry(c.code)}
                size="sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const seen = new Set<string>();
                const activeCountries: { code: string; label: string }[] = [];
                desks.forEach((d) => {
                  const code = String(d.countryCode || '').toUpperCase();
                  if (!code || seen.has(code)) return;
                  seen.add(code);
                  activeCountries.push({ code, label: d.country || code });
                });
                return [{ code: 'ALL', label: 'All Desks' }, ...activeCountries];
              })().map((country) => (
                <button
                  key={country.code}
                  onClick={() => setSelectedCountry(country.code)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    selectedCountry === country.code
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {country.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Desks Grid */}
        {loadingDesks ? (
          <div className="p-12 text-center text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin mx-auto text-emerald-500 mb-2" />
            <p className="text-xs">Loading verified OTC liquidity desks...</p>
          </div>
        ) : filteredDesks.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            No active OTC desks match your location filter.
          </div>
        ) : (
          <div className="space-y-3">
            <div
              ref={desksScrollRef}
              className="max-h-[68vh] scrollable-panel pr-1.5"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-1">
                {desksPagination.pagedItems.map((desk) => {
              const mapsHref = getDeskGoogleMapsHref(desk);
              return (
                <div
                  key={desk.id}
                  className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md hover:shadow-xl transition-all flex flex-col justify-between space-y-5 relative overflow-hidden"
                >
                  <div className="space-y-3">
                    {/* Status Badges */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            desk.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                          }`}
                        />
                        <span
                          className={`text-xs font-bold uppercase tracking-wider ${
                            desk.isOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                          }`}
                        >
                          {desk.isOnline ? 'Counter Open' : 'Counter Closed'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {myDesk && desk.id === myDesk.id && (
                          <button
                            type="button"
                            onClick={() => handleToggleOtcCounterOpen(!desk.isOnline)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer border transition-colors ${
                              desk.isOnline
                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-slate-800 hover:text-slate-200'
                                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-emerald-600 hover:text-white'
                            }`}
                            title="Open or Close your OTC Counter (independent of P2P status)"
                          >
                            {desk.isOnline ? 'Close Counter' : 'Open Counter'}
                          </button>
                        )}
                        <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {desk.deskCode}
                        </span>
                      </div>
                    </div>

                    {/* Desk Title & Gated Location (Exact Address & Google Maps Pin unlock ONLY after OTC order confirmation) */}
                    <div className="space-y-1.5">
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">
                        {desk.deskName}
                      </h3>
                      {desk.operatorDisplayName && (
                        <div className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          Operator: @{desk.operatorDisplayName}
                        </div>
                      )}
                      {desk.locationUnlocked || (myDesk && desk.id === myDesk.id) ? (
                        <>
                          <div className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>
                              {desk.city}, {desk.country} • {myDesk && desk.id === myDesk.id ? myDesk.locationAddress : desk.locationAddress}
                            </span>
                          </div>
                          {(myDesk && desk.id === myDesk.id ? myDesk.landmark : desk.landmark) && (
                            <div className="text-[11px] px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 font-medium">
                              Landmark: {myDesk && desk.id === myDesk.id ? myDesk.landmark : desk.landmark}
                            </div>
                          )}
                          <div>
                            <a
                              href={myDesk && desk.id === myDesk.id ? getDeskGoogleMapsHref(myDesk) : mapsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>View Pin on Google Maps</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-semibold">
                            <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>
                              {desk.city}, {desk.country}
                            </span>
                          </div>
                          <div className="text-[11px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>
                              Exact counter address &amp; Google Maps pin unlock after confirming an OTC order
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Security Deposit Badge */}
                    <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div>
                          <div className="font-bold text-emerald-800 dark:text-emerald-200">
                            ${Number(desk.securityDeposit || otcDepositUsd).toLocaleString()} Security Deposit Protected
                          </div>
                          <div className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                            Custody locked by Avora Bank
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-emerald-600 text-white rounded">
                        VERIFIED
                      </span>
                    </div>

                    {/* Performance Stats */}
                    <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400 block font-semibold">
                          Completion Rate
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {Math.round((desk.completedTrades / (desk.totalTrades || 1)) * 100)}% (
                          {desk.completedTrades} settled)
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400 block font-semibold">
                          Operator Rating
                        </span>
                        <span className="font-mono font-bold text-amber-500">
                          ★ {desk.rating?.toFixed(2) || '5.00'} / 5.0
                        </span>
                      </div>
                    </div>

                    {/* Supported Currencies & Live Desk Quote Preview */}
                    <div className="space-y-2 text-xs">
                      {(() => {
                        const primaryCur =
                          desk.supportedCurrencies.find((c) => c !== 'USDT' && c === calcFiatCurrency) ||
                          desk.supportedCurrencies.find((c) => c !== 'USDT') ||
                          'USD';
                        const mkt = baseRates[primaryCur] || 1;
                        const cr = desk.customRates?.[primaryCur];
                        const buyPreview = cr?.buyRate ? cr.buyRate : mkt * (1 + Number(desk.buyRateMarginPct || 0) / 100);
                        const sellPreview = cr?.sellRate ? cr.sellRate : mkt * (1 - Number(desk.sellRateMarginPct || 0) / 100);
                        const isCustom = Boolean(cr?.buyRate || cr?.sellRate);
                        return (
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-bold uppercase text-slate-500">
                                Desk {primaryCur}/USDT Quote
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono font-bold ${
                                  isCustom
                                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {isCustom ? 'Custom Rate' : `+${desk.buyRateMarginPct}% / -${desk.sellRateMarginPct}%`}
                              </span>
                            </div>
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span className="text-slate-600 dark:text-slate-300">
                                Buy USDT: <strong className="text-slate-900 dark:text-white">{buyPreview.toFixed(4)} {primaryCur}</strong>
                              </span>
                              <span className="text-slate-600 dark:text-slate-300">
                                Sell USDT: <strong className="text-emerald-600 dark:text-emerald-400">{sellPreview.toFixed(4)} {primaryCur}</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                      <div className="flex flex-wrap gap-1">
                        {desk.supportedCurrencies.map((curr) => (
                          <span
                            key={curr}
                            className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            {curr}
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        <span className="font-bold">Rails: </span>
                        {desk.settlementMethods.join(', ')}
                      </div>
                      <div className="p-2.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/60 text-[11px] space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1">
                            <Banknote className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span>Counter Fiat Liquidity</span>
                          </span>
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                            No P2P Cap
                          </span>
                        </div>
                        <div className="font-mono font-bold text-slate-800 dark:text-slate-100">
                          {desk.fiatLiquidity && Object.keys(desk.fiatLiquidity).length > 0
                            ? Object.entries(desk.fiatLiquidity)
                                .map(([cur, amt]) => `${Number(amt).toLocaleString()} ${cur}`)
                                .join(' • ')
                            : `Counter Cash / UPI / Bank (${desk.supportedCurrencies.filter((c) => c !== 'USDT').join(', ') || 'USD'})`}
                        </div>
                        {desk.liquidityNote && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {desk.liquidityNote}
                          </div>
                        )}
                        {(desk.otcLimits?.minTransactionUsdt || desk.otcLimits?.maxTransactionUsdt) && (
                          <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 pt-0.5 border-t border-sky-200/60 dark:border-sky-800/50">
                            OTC Tx Range: {desk.otcLimits?.minTransactionUsdt ? `${Number(desk.otcLimits.minTransactionUsdt).toLocaleString()}` : '10'} –{' '}
                            {desk.otcLimits?.maxTransactionUsdt ? `${Number(desk.otcLimits.maxTransactionUsdt).toLocaleString()}` : 'Unlimited'} USDT
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Button (Counter-Based OTC: Desk Operator creates Counter Orders & QR Codes) */}
                  {myDesk && desk.id === myDesk.id ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCounterPrefill(null);
                          setActiveCounterOrder(null);
                          setCounterModalOpen(true);
                        }}
                        className="w-full py-3 px-3 rounded-2xl font-black text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Counter Terminal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openManageDeskModal(myDesk)}
                        className="w-full py-3 px-3 rounded-2xl font-bold text-xs bg-amber-600 hover:bg-amber-500 text-white shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Sliders className="w-4 h-4" />
                        <span>Rates &amp; Liquidity</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={!desk.isOnline}
                          onClick={() => desk.isOnline && handleOpenQuoteModal(desk)}
                          className={`w-full py-3 px-3 rounded-2xl font-black text-xs shadow-md flex items-center justify-center gap-1.5 transition-all ${
                            desk.isOnline
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed shadow-none border border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <ArrowRightLeft className="w-4 h-4 shrink-0" />
                          <span>{desk.isOnline ? 'Start OTC Trade' : 'Counter Closed'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenInquiryModal(desk)}
                          className="w-full py-3 px-3 rounded-2xl font-bold text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4 shrink-0 text-sky-500" />
                          <span>Ask Desk / Chat</span>
                        </button>
                      </div>
                      <p className="text-[10px] text-center text-slate-400">
                        Reserve USDT in OTC Escrow ({otcCommission.totalFeePct}% comm) • Independent of P2P limits
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
              </div>
            </div>

            {desksPagination.pagedItems.length > 3 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 font-medium">
                  <ArrowUpDown className="w-3.5 h-3.5 text-emerald-500" />
                  <span>
                    Scroll the desk directory above to view all {desksPagination.pagedItems.length} verified OTC desks
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => desksScrollRef.current?.scrollBy({ top: 360, behavior: 'smooth' })}
                    className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-700 dark:text-slate-200 font-bold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                    <span>Scroll Down</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => desksScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                    className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                    <span>Top</span>
                  </button>
                </div>
              </div>
            )}

            <PaginationControls
              currentPage={desksPagination.page}
              totalItems={filteredDesks.length}
              pageSize={desksPagination.pageSize}
              onPageChange={(p) => {
                desksPagination.setPage(p);
                desksScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPageSizeChange={desksPagination.setPageSize}
              itemLabel="OTC desks"
              theme="auto"
            />
          </div>
        )}
      </div>

      {/* OTC Counter Code Lookup & Active Counter Orders (Below Available OTC Desks by Location) */}
      {user && (
        <div
          id="otc-counter-orders"
          className="p-5 rounded-3xl bg-slate-900/95 border border-teal-500/35 text-white space-y-4 shadow-lg scroll-mt-20"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black flex items-center gap-2 text-teal-300">
                <QrCode className="w-4 h-4" />
                <span>
                  OTC Counter Orders &amp; QR Settlement ({counterOrders.length})
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Independent counter-based OTC orders — works with $0 Desk USDT via incoming USDT &amp; fiat counter liquidity
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={(e) => handleLookupCounterCode(e)} className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Enter Counter Code (CTR-...)"
                  value={counterCodeLookup}
                  onChange={(e) => setCounterCodeLookup(e.target.value)}
                  className="w-48 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder:text-slate-500 outline-none focus:border-teal-400"
                />
                <button
                  type="submit"
                  disabled={counterLookupLoading || !counterCodeLookup.trim()}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  {counterLookupLoading ? 'Opening...' : 'Open Code'}
                </button>
              </form>
              {myDesk && myDesk.status === 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => {
                    setCounterPrefill(null);
                    setActiveCounterOrder(null);
                    setCounterModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Counter Order</span>
                </button>
              )}
            </div>
          </div>

          {counterLookupError && (
            <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-700/60 text-xs text-rose-200">
              {counterLookupError}
            </div>
          )}

          {counterOrders.length > 0 && (
            <div className="max-h-72 scrollable-panel pr-1">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {counterOrders.map((co) => {
                  const isDeskOp = user.id === co.operatorId;
                  return (
                    <div
                      key={co.id}
                      className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-white flex flex-wrap items-center gap-1.5">
                            <span>{co.orderCode}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                co.status === 'COMPLETED'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : co.status === 'USDT_CONFIRMED'
                                  ? 'bg-teal-500/20 text-teal-300'
                                  : co.status === 'CANCELLED' || co.status === 'EXPIRED'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {co.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5 font-mono">
                            <strong className="text-emerald-400">{co.cryptoAmount} USDT</strong> ↔{' '}
                            {Number(co.fiatAmount).toLocaleString()} {co.fiatCurrency}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                            {co.direction === 'DESK_BUYS_USDT' ? 'Desk Buys USDT' : 'Desk Sells USDT'} •{' '}
                            {co.settlementMode.replace(/_/g, ' ')} • {isDeskOp ? co.customerName : co.desk?.deskName || 'OTC Desk'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCounterOrder(co);
                            setCounterModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] shrink-0 cursor-pointer flex items-center gap-1"
                        >
                          <QrCode className="w-3 h-3" />
                          <span>Open</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* My Active / Recent OTC Escrow Trades (Positioned cleanly below Available OTC Desks by Location) */}
      {user && myTrades.length > 0 && (
        <div id="otc-active-trades" className="p-5 rounded-3xl bg-slate-900/90 border border-emerald-500/30 text-white space-y-3 shadow-lg scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black flex items-center gap-2 text-emerald-400">
              <MessageSquare className="w-4 h-4" />
              <span>Your Active &amp; Recent OTC Escrow Trades ({myTrades.length})</span>
            </h2>
            <span className="text-[11px] text-slate-400 font-mono">
              Live auto-syncing incoming messages &amp; escrow status every 6s
            </span>
          </div>
          <div className="max-h-72 scrollable-panel pr-1">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {myTradesPagination.pagedItems.map((tr) => {
              const msgs = Array.isArray(tr.messages) ? tr.messages : [];
              const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
              const isOperatorRole = user.id === tr.operatorId;
              const counterpartyLabel = isOperatorRole
                ? `${tr.customer?.firstName || ''} ${tr.customer?.lastName || ''}`.trim() ||
                  (tr.customer?.displayName ? `@${tr.customer.displayName}` : 'Client')
                : tr.desk?.deskName || 'OTC Desk';
              return (
                <div
                  key={tr.id}
                  className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-white flex flex-wrap items-center gap-1.5">
                        <span>{tr.tradeCode}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                            tr.status === 'COMPLETED'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : tr.status === 'DISPUTED'
                              ? 'bg-rose-500/20 text-rose-300'
                              : tr.status === 'IN_PROGRESS'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {tr.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate mt-0.5">
                        {parseFloat(tr.cryptoAmount).toFixed(2)} USDT •{' '}
                        <span className="text-emerald-300 font-semibold">{counterpartyLabel}</span>
                      </div>
                      {(Number(tr.operatorFee || 0) > 0 || Number(tr.platformFee || 0) > 0) && (
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          Comm:{' '}
                          <span className="text-emerald-400 font-bold">
                            {Number(tr.operatorFee || 0).toFixed(2)} USDT Broker
                          </span>{' '}
                          + {Number(tr.platformFee || 0).toFixed(2)} Bank{' '}
                          <span className={tr.status === 'COMPLETED' ? 'text-emerald-300' : 'text-amber-300'}>
                            ({tr.status === 'COMPLETED' ? 'Credited' : tr.status === 'CANCELLED' ? 'Void' : 'Escrowed'})
                          </span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenExistingTrade(tr)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                    >
                      Open Room ({msgs.length})
                    </button>
                  </div>
                  {lastMsg && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800/80 text-[11px] text-slate-300 truncate">
                      <span className="font-bold text-emerald-400">{lastMsg.senderName}: </span>
                      <span>{lastMsg.message}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </div>
          <PaginationControls
            currentPage={myTradesPagination.page}
            totalItems={myTrades.length}
            pageSize={myTradesPagination.pageSize}
            onPageChange={myTradesPagination.setPage}
            onPageSizeChange={myTradesPagination.setPageSize}
            itemLabel="OTC trades"
            theme="dark"
          />
        </div>
      )}

      {/* My Pre-Trade OTC Desk Inquiries (Ask availability / currency before escrow) */}
      {user && otcInquiries.length > 0 && (
        <div id="otc-inquiries" className="p-5 rounded-3xl bg-slate-900/90 border border-sky-500/30 text-white space-y-3 shadow-lg scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black flex items-center gap-2 text-sky-400">
              <MessageSquare className="w-4 h-4" />
              <span>Pre-Trade OTC Desk Questions &amp; Messages ({otcInquiries.length})</span>
            </h2>
            <span className="text-[11px] text-slate-400 font-mono">
              Live synced with Operator &amp; Admin • No escrow lock needed
            </span>
          </div>
          <div className="max-h-72 scrollable-panel pr-1">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {otcInquiriesPagination.pagedItems.map((inq) => {
              const msgs = Array.isArray(inq.messages) ? inq.messages : [];
              const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
              const isOperatorRole = user.id === inq.operatorId;
              const counterpartyLabel = isOperatorRole
                ? `${inq.customer?.firstName || ''} ${inq.customer?.lastName || ''}`.trim() ||
                  (inq.customer?.displayName ? `@${inq.customer.displayName}` : 'Client')
                : inq.desk?.deskName || 'OTC Desk';
              return (
                <div
                  key={inq.id}
                  className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-white flex flex-wrap items-center gap-1.5">
                        <span>{inq.inquiryCode}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                            inq.status === 'REPLIED'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {inq.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate mt-0.5">
                        {isOperatorRole ? 'Question from ' : 'Desk: '}
                        <span className="text-sky-300 font-semibold">{counterpartyLabel}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenExistingInquiry(inq)}
                      className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                    >
                      Open Chat ({msgs.length})
                    </button>
                  </div>
                  {lastMsg && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800/80 text-[11px] text-slate-300 truncate">
                      <span className="font-bold text-sky-400">{lastMsg.senderName}: </span>
                      <span>{lastMsg.message}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </div>
          <PaginationControls
            currentPage={otcInquiriesPagination.page}
            totalItems={otcInquiries.length}
            pageSize={otcInquiriesPagination.pageSize}
            onPageChange={otcInquiriesPagination.setPage}
            onPageSizeChange={otcInquiriesPagination.setPageSize}
            itemLabel="inquiries"
            theme="dark"
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: LIVE QUOTE CALCULATOR & DYNAMIC COMMISSION BREAKDOWN */}
      {/* ========================================================================= */}
      <div id="otc-calculator" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start scroll-mt-20">
        <div className="lg:col-span-7 p-4 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
          <div className="space-y-1">
            <h3 className="text-xl font-black text-slate-900 dark:text-white">
              Institutional OTC Rate Calculator
            </h3>
            <p className="text-xs text-slate-500">
              Calculate instant conversion rates with explicit {otcCommission.totalFeePct}% transparent commission ({otcCommission.operatorFeePct}% OTC Broker + {otcCommission.platformFeePct}% Avora Bank)
            </p>
          </div>

          <div className="flex p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800 gap-1.5 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setCalcDirection('BUY')}
              className={`flex-1 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                calcDirection === 'BUY'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-slate-100'
              }`}
            >
              Buy USDT with Fiat
            </button>
            <button
              onClick={() => setCalcDirection('SELL')}
              className={`flex-1 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
                calcDirection === 'SELL'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-slate-100'
              }`}
            >
              Sell USDT for Fiat
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Select Settlement Currency
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {(['USD', 'EUR', 'LKR', 'AED', 'GEL', 'INR'] as const).map((curr) => (
                <button
                  key={curr}
                  onClick={() => setCalcFiatCurrency(curr)}
                  className={`py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer ${
                    calcFiatCurrency === curr
                      ? 'border-2 border-emerald-500 bg-emerald-600 text-white shadow-sm'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex justify-between text-xs text-slate-500">
                <span>
                  {calcDirection === 'BUY'
                    ? `You Provide (${calcFiatCurrency})`
                    : 'You Provide (USDT)'}
                </span>
                <span>Min: $100 | Max: $100,000</span>
              </div>
              <div className="flex items-center justify-between">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={calcAmount}
                  onChange={(e) => {
                    let val = e.target.value.replace(/[^0-9.]/g, '');
                    const parts = val.split('.');
                    if (parts.length > 2) val = parts[0] + '.' + parts.slice(1).join('');
                    if (val === '0') return;
                    if (val === '.') val = '0.';
                    if (/^0+[1-9]/.test(val)) val = val.replace(/^0+/, '');
                    setCalcAmount(val);
                  }}
                  className="bg-transparent font-mono text-2xl font-black text-slate-900 dark:text-white outline-none w-full"
                />
                <span className="font-bold text-sm text-slate-500 shrink-0 ml-2">
                  {calcDirection === 'BUY' ? calcFiatCurrency : 'USDT'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                {[100, 500, 1000, 5000, 10000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCalcAmount(String(preset))}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                      numericCalcAmount === preset
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    ${preset.toLocaleString()}
                  </button>
                ))}
                {calcAmount !== '' && (
                  <button
                    type="button"
                    onClick={() => setCalcAmount('')}
                    className="ml-auto text-[11px] font-semibold text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 space-y-1">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {calcDirection === 'BUY'
                    ? 'You Receive (USDT)'
                    : `You Receive (${calcFiatCurrency})`}
                </span>
                <span className="flex items-center gap-1 text-emerald-600 font-semibold">
                  <Clock className="w-3 h-3" /> Quote valid: {quoteTimer}s
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  {receiveAmount.toFixed(2)}
                </span>
                <span className="font-bold text-sm text-emerald-700 dark:text-emerald-300 shrink-0 ml-2">
                  {calcDirection === 'BUY' ? 'USDT' : calcFiatCurrency}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    ratesLoading ? 'bg-amber-400 animate-ping' : 'bg-emerald-500 animate-pulse'
                  }`}
                />
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Live Market Benchmark:{' '}
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    1 USDT = {baseRate.toFixed(4)} {calcFiatCurrency}
                  </span>
                </span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">Source: {ratesSource}</span>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
              <span className="flex items-center gap-1.5">
                <Percent className="w-4 h-4 text-emerald-500" />
                Commission Structure ({otcCommission.totalFeePct}% Total)
              </span>
              <span className="font-mono text-emerald-600">${totalCommission.toFixed(2)} USD</span>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>• {otcCommission.operatorFeePct}% Allocated to OTC Broker / Provider:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  ${operatorCommission.toFixed(2)} USD
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>• {otcCommission.platformFeePct}% Allocated to Avora Bank Platform:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  ${platformCommission.toFixed(2)} USD
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold">Important Price &amp; Execution Timing Notice:</strong> Displayed cryptocurrency and foreign exchange rates may vary due to live market fluctuations. Because there can be a time difference between submitting your buy or sell request and actual execution, your transaction will be processed and settled based on the applicable price when we process the request.
            </div>
          </div>
        </div>

        {/* RIGHT: DESK OPERATOR PROGRAM & CONCIERGE */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 text-white border border-indigo-900/50 shadow-xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold">
              <DollarSign className="w-3.5 h-3.5" />
              <span>Earn {otcCommission.operatorFeePct}% OTC Broker Commission Per Trade</span>
            </div>

            <h3 className="text-xl font-black">Operate an Avora OTC Desk in Your City</h3>

            <p className="text-xs text-slate-300 leading-relaxed">
              Register your physical counter or remote exchange desk in Colombo, Dubai, London, or any global city with a verified Google Maps pin and optional nearby landmark. Set your own exchange rates &amp; margins and earn {otcCommission.operatorFeePct}% OTC broker commission on every completed trade ({otcCommission.platformFeePct}% Avora Bank fee).
            </p>

            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>${otcDepositUsd.toLocaleString()} security deposit locked safely from available balance</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Google Maps pin + optional landmark so clients find you easily</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>100% refundable upon desk closure (zero dispute record)</span>
              </div>
            </div>

            <button
              onClick={() => setApplyModalOpen(true)}
              className="w-full py-3.5 rounded-2xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md cursor-pointer"
            >
              Apply for OTC Desk Operator Status
            </button>
          </div>

          <div className="p-6 rounded-3xl bg-slate-950 text-white border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
              <Building2 className="w-4 h-4" />
              <span>Avora Global Liquidity Concierge</span>
            </div>
            <h4 className="text-base font-black">Institutional Digital OTC &amp; Wire Desk</h4>
            <p className="text-xs text-slate-300">
              Institutional block settlement rails open 24/7. Dispensing and executing high-volume USDT, EUR, and USD settlement via SEPA/SWIFT bank wire and digital escrow.
            </p>
            <div className="flex flex-col gap-1.5 text-xs text-slate-400">
              <div>
                Official Support Email:{' '}
                <a
                  href="mailto:avorabank@gmail.com"
                  className="font-mono text-emerald-400 font-bold hover:underline"
                >
                  avorabank@gmail.com
                </a>
              </div>
              <div>
                Telegram:{' '}
                <Link
                  href="/contact"
                  className="font-mono text-sky-400 font-bold hover:underline"
                >
                  Official Avora Bank Telegram Channel
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: APPLY TO OPERATE AN OTC DESK (SCROLLABLE DESKTOP & MOBILE) */}
      {/* ========================================================================= */}
      {applyModalOpen && (
        <div
          onClick={() => setApplyModalOpen(false)}
          className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6 flex items-start sm:items-center justify-center animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            {/* Sticky Modal Header */}
            <div className="shrink-0 px-5 sm:px-7 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20 shadow-sm shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                    Apply to Operate an OTC Desk
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Earn {otcCommission.operatorFeePct}% OTC Broker commission • {otcCommission.totalFeePct}% total fee ({otcCommission.platformFeePct}% Avora Bank) • $1,000 refundable deposit
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalOpen(false)}
                aria-label="Close popup"
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-5 space-y-4">
              {applySuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{applySuccess}</span>
                </div>
              )}

              {applyError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{applyError}</span>
                </div>
              )}

              <form onSubmit={handleApplyDesk} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-xs space-y-1">
                  <span className="font-bold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Security Deposit Mandate (${otcDepositUsd.toLocaleString()} USD/USDT)
                  </span>
                  <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                    An OTC Desk requires ${otcDepositUsd.toLocaleString()} locked from your available balance plus a verified physical location on Google Maps. Deposit is 100% refundable when you close your desk.
                  </p>
                </div>

                {user && (
                  <AvailableBalanceBanner
                    mode="usd_or_usdt"
                    requiredAmount={otcDepositUsd}
                    label={`Available Balance for $${otcDepositUsd.toLocaleString()} Security Deposit`}
                    compact
                  />
                )}

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Unique Desk Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    placeholder="e.g. Metro Premier OTC Liquidity"
                    value={applyDeskName}
                    onChange={(e) => setApplyDeskName(e.target.value)}
                    className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {user && !user.displayName && (
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Unique Operator Display Handle (@username) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative mt-1">
                      <span className="text-slate-400 font-mono text-xs font-bold absolute left-3 top-2.5">@</span>
                      <input
                        type="text"
                        required
                        minLength={4}
                        maxLength={30}
                        placeholder="e.g. amit_batra_mumbai"
                        value={applyOperatorDisplayName}
                        onChange={(e) =>
                          setApplyOperatorDisplayName(e.target.value.replace(/^@+/, '').replace(/\s+/g, '_'))
                        }
                        className="w-full pl-7 pr-4 py-2 rounded-xl text-xs font-mono border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Required once so Admin &amp; customers can uniquely identify your account.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Country <span className="text-rose-500">*</span>
                    </label>
                    <SearchableCountrySelect
                      value={applyCountryCode || applyCountry}
                      onChange={(c) => {
                        setApplyCountry(c.name);
                        setApplyCountryCode(c.code);
                      }}
                      size="sm"
                      className="mt-1 w-full"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      City <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter city (e.g. Mumbai, Dubai, London)"
                      value={applyCity}
                      onChange={(e) => setApplyCity(e.target.value)}
                      className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Office / Physical Settlement Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. World Trade Center West Tower, Level 18, Echelon Square"
                    value={applyAddress}
                    onChange={(e) => {
                      setApplyAddress(e.target.value);
                      if (applyCoords) setApplyCoords(null);
                    }}
                    className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Google Maps Location Section */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Google Maps Location Pin <span className="text-rose-500">*</span></span>
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Use your device GPS or verify/paste a Google Maps link for your counter
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={locatingGps}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {locatingGps ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Navigation className="w-3.5 h-3.5" />
                      )}
                      <span>{locatingGps ? 'Locating...' : 'Use My Current GPS Location'}</span>
                    </button>
                  </div>

                  {applyCoords && (
                    <div className="text-[11px] font-mono px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      GPS Pin Captured: {applyCoords.lat}, {applyCoords.lng}
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      Google Maps Share Link (Auto-generated from address/GPS, or paste your link)
                    </label>
                    <input
                      type="url"
                      required
                      placeholder="https://www.google.com/maps?q=..."
                      value={effectiveGoogleMapsUrl}
                      onChange={(e) => setApplyGoogleMapsUrl(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                    />
                  </div>

                  {mapEmbedUrl && (
                    <div className="space-y-1.5">
                      <div className="w-full h-40 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                        <iframe
                          title="OTC Desk Google Maps Preview"
                          src={mapEmbedUrl}
                          className="w-full h-full border-0"
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                        />
                      </div>
                      <div className="flex justify-end">
                        <a
                          href={effectiveGoogleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          <span>Verify Pin in Google Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Nearby Landmark / Reference Point */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nearby Landmark / Reference Point{' '}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Opposite Central Metro Exit / Next to Grand Plaza Main Gate"
                    value={applyLandmark}
                    onChange={(e) => setApplyLandmark(e.target.value)}
                    className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Supported Currencies (Comma separated) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="USDT, LKR, USD"
                    value={applyCurrencies}
                    onChange={(e) => setApplyCurrencies(e.target.value)}
                    className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Settlement Rails (Click to toggle presets or edit comma-separated) <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5 my-1.5">
                    {dynamicSettlementPresets.map((preset) => {
                      const currentList = applyMethods.split(',').map((s) => s.trim()).filter(Boolean);
                      const isActive = currentList.some((m) => m.toLowerCase() === preset.toLowerCase());
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const next = isActive
                              ? currentList.filter((m) => m.toLowerCase() !== preset.toLowerCase())
                              : [...currentList, preset];
                            setApplyMethods(next.join(', '));
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                            isActive
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Cash Office Pickup, Bank Transfer, Google Pay, Apple Pay"
                    value={applyMethods}
                    onChange={(e) => setApplyMethods(e.target.value)}
                    className="w-full mt-1 px-4 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Initial Buy USDT Margin (%)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      value={applyBuyMargin}
                      onChange={(e) => setApplyBuyMargin(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Initial Sell USDT Margin (%)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      value={applySellMargin}
                      onChange={(e) => setApplySellMargin(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={applyLoading}
                  className="w-full py-3.5 rounded-xl font-bold text-xs bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white disabled:opacity-50 transition-all shadow-md cursor-pointer"
                >
                  {applyLoading ? 'Locking $1,000 Deposit...' : 'Lock $1,000 Deposit & Activate Desk'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: LIVE QUOTE & CHAT NEGOTIATION (SCROLLABLE DESKTOP & MOBILE) */}
      {/* ========================================================================= */}
      {chatModalOpen && activeDeskForQuote && (
        <div
          onClick={closeChatModal}
          className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6 flex items-start sm:items-center justify-center animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            {/* Sticky Modal Header */}
            <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                  {activeDeskForQuote.countryCode}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                    {activeDeskForQuote.deskName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeDeskForQuote.city}, {activeDeskForQuote.country} • Verified $1,000 Deposit
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeChatModal}
                aria-label="Close trade popup"
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-4">
              {/* Desk Location, Landmark & Google Maps Card */}
              <OutsideSystemDisclaimer compact />

              {/* Gated Desk Location Card — Unlocked ONLY after OTC Order Confirmation */}
              {activeTrade || activeDeskForQuote.locationUnlocked ? (
                <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-500/30 text-xs space-y-1.5">
                  <div className="flex items-start gap-1.5 text-emerald-900 dark:text-emerald-200">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span className="font-semibold">
                      Verified Counter Unlocked: {activeTrade?.desk?.locationAddress || activeDeskForQuote.locationAddress}
                    </span>
                  </div>
                  {(activeTrade?.desk?.landmark || activeDeskForQuote.landmark) && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 pl-5">
                      Landmark: {activeTrade?.desk?.landmark || activeDeskForQuote.landmark}
                    </div>
                  )}
                  <div className="pl-5">
                    <a
                      href={getDeskGoogleMapsHref(activeTrade?.desk || activeDeskForQuote)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Open Desk Counter in Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs flex items-start gap-2 text-slate-600 dark:text-slate-300">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      Counter City: {activeDeskForQuote.city}, {activeDeskForQuote.country}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Exact street address, landmark, and Google Maps pin unlock automatically once you confirm your OTC order inside Avora.
                    </div>
                  </div>
                </div>
              )}

              {quoteError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                  {quoteError}
                </div>
              )}

              {!activeTrade ? (
                /* Step 1: Choose Funding Rail (Avora Wallet Escrow OR Order-Specific Avora BEP-20 QR) & Confirm Order */
                <div className="space-y-4">
                  {/* Funding Source Selector */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      USDT Funding &amp; Escrow Method (Avora Commission Protected)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setChatFundingSource('AVORA_WALLET');
                          setQuoteError(null);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          chatFundingSource === 'AVORA_WALLET'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-100'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="font-black text-xs flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>Avora Wallet Escrow</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Reserve USDT from your Avora wallet → instant escrow + {otcCommission.totalFeePct}% auto commission.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setChatFundingSource('EXTERNAL_BEP20_QR');
                          setActiveQuote(null);
                          setQuoteError(null);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          chatFundingSource === 'EXTERNAL_BEP20_QR'
                            ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500 text-teal-900 dark:text-teal-100'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="font-black text-xs flex items-center gap-1.5">
                          <QrCode className="w-4 h-4 text-teal-500 shrink-0" />
                          <span>External Wallet (Avora BEP-20 QR)</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Send USDT from Trust Wallet/Binance to order-specific Avora custody QR → locks in Avora Escrow + {otcCommission.totalFeePct}% auto commission.
                        </p>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Trade Type
                      </label>
                      <select
                        value={chatTradeType}
                        onChange={(e) => {
                          setChatTradeType(e.target.value as any);
                          setActiveQuote(null);
                        }}
                        className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                      >
                        <option value="SELL_USDT">Sell USDT for {chatFiatCurrency} (Reserve Your USDT — $0 Desk USDT OK)</option>
                        <option value="BUY_USDT">Buy USDT with {chatFiatCurrency} (Desk reserves &amp; sends you USDT)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Fiat Currency
                      </label>
                      <select
                        value={chatFiatCurrency}
                        onChange={(e) => setChatFiatCurrency(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                      >
                        {activeDeskForQuote.supportedCurrencies
                          .filter((c) => c !== 'USDT')
                          .map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Crypto Amount (USDT)
                      </label>
                      {user && (
                        <div className="flex items-center gap-2 text-xs flex-wrap justify-end">
                          <span className="text-slate-500 dark:text-slate-400">
                            Available:{' '}
                            <strong className={(walletBalances['USDT'] ?? 0) >= (parseFloat(chatCryptoAmount || '0') || 0) ? 'text-emerald-600 dark:text-emerald-400 font-mono' : 'text-rose-500 font-mono'}>
                              {(walletBalances['USDT'] ?? 0).toFixed(2)} USDT
                            </strong>
                          </span>
                          {(pendingWalletBalances['USDT'] ?? 0) > 0 && (
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 font-mono font-bold">
                              In Escrow: {(pendingWalletBalances['USDT'] ?? 0).toFixed(2)} USDT
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Clear Settlement Flow Indicator so users always verify direction before locking escrow */}
                    <div className={`mb-2 p-2.5 rounded-xl border text-[11px] leading-snug ${
                      chatTradeType === 'SELL_USDT'
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60 text-sky-800 dark:text-sky-200'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                    }`}>
                      {chatTradeType === 'SELL_USDT' ? (
                        <span>
                          <strong>Direction (Selling USDT):</strong> Your <strong>{chatCryptoAmount || '0'} USDT</strong> is locked in escrow → <strong>{activeDeskForQuote.deskName}</strong> pays you <strong>{chatFiatCurrency}</strong> → Once you confirm &amp; release escrow, <strong>{activeDeskForQuote.deskName}</strong> receives the USDT.
                        </span>
                      ) : (
                        <span>
                          <strong>Direction (Buying USDT):</strong> <strong>{activeDeskForQuote.deskName}&apos;s {chatCryptoAmount || '0'} USDT</strong> is locked in escrow → You pay <strong>{chatFiatCurrency}</strong> to <strong>{activeDeskForQuote.deskName}</strong> → Once the desk confirms &amp; releases escrow, <strong>your wallet</strong> receives the USDT.
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={chatCryptoAmount}
                        onChange={(e) => {
                          let val = e.target.value.replace(/[^0-9.]/g, '');
                          const parts = val.split('.');
                          if (parts.length > 2) val = parts[0] + '.' + parts.slice(1).join('');
                          if (val === '0') return;
                          if (val === '.') val = '0.';
                          if (/^0+[1-9]/.test(val)) val = val.replace(/^0+/, '');
                          setChatCryptoAmount(val);
                        }}
                        className={`w-full px-4 py-2.5 rounded-xl text-sm font-mono font-bold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none ${chatTradeType === 'SELL_USDT' ? 'pr-20' : ''}`}
                      />
                      {chatTradeType === 'SELL_USDT' && (
                        <button
                          type="button"
                          onClick={() => {
                            const avail = walletBalances['USDT'] ?? 0;
                            if (avail > 0) setChatCryptoAmount(avail.toString());
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/20 text-slate-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 text-[10px] font-bold transition-colors cursor-pointer"
                        >
                          Use Max
                        </button>
                      )}
                    </div>

                    {/* Quick Percentage Chips — only shown when Customer is selling from their own Avora USDT balance */}
                    {chatTradeType === 'SELL_USDT' && (
                      <div className="flex items-center gap-1.5 mt-2">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Quick Fill:</span>
                        {[0.25, 0.5, 0.75].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              const avail = walletBalances['USDT'] ?? 0;
                              if (avail > 0) setChatCryptoAmount((avail * pct).toFixed(2));
                            }}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                          >
                            {(pct * 100).toFixed(0)}%
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const avail = walletBalances['USDT'] ?? 0;
                            if (avail > 0) setChatCryptoAmount(avail.toString());
                          }}
                          className="ml-auto px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 transition-colors cursor-pointer"
                        >
                          MAX Available
                        </button>
                      </div>
                    )}

                    {/* Insufficient alert only applies to Avora Wallet funding source */}
                    {chatFundingSource === 'AVORA_WALLET' && chatTradeType === 'SELL_USDT' && user && (walletBalances['USDT'] ?? 0) < (parseFloat(chatCryptoAmount || '0') || 0) && (
                      <div className="mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span>Insufficient USDT in Avora wallet</span>
                          <span className="font-mono font-bold">USD: ${(walletBalances['USD'] ?? 0).toFixed(2)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-500/20 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setChatFundingSource('EXTERNAL_BEP20_QR')}
                            className="underline font-bold text-teal-600 dark:text-teal-400 cursor-pointer"
                          >
                            Switch to External Wallet (Avora BEP-20 QR) →
                          </button>
                          <span>•</span>
                          <Link href="/dashboard?tab=swap" className="underline font-bold text-emerald-600 dark:text-emerald-400">
                            ⇄ Swap USD to USDT →
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>

                  {chatFundingSource === 'EXTERNAL_BEP20_QR' ? (
                    <div className="space-y-3 p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-500/35 text-xs">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                          Preferred Fiat Settlement Rail ({chatFiatCurrency})
                        </label>
                        <select
                          value={chatFiatPaymentMethod}
                          onChange={(e) => setChatFiatPaymentMethod(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                        >
                          {Array.from(
                            new Set([
                              ...(activeDeskForQuote.settlementMethods || []),
                              'Physical Cash',
                              'UPI',
                              'Bank Transfer',
                            ])
                          ).map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                        <div>
                          • <strong>Order-Specific Avora Custody QR:</strong> Send BEP-20 USDT from Trust Wallet / Binance into Avora&apos;s verified custody wallet (never direct to a personal wallet).
                        </div>
                        <div>
                          • <strong>Avora Escrow &amp; Auto Commission:</strong> Verified USDT locks in Avora OTC Escrow until Cash / UPI / Bank handover is confirmed, then <strong>{otcCommission.operatorFeePct}% Broker + {otcCommission.platformFeePct}% Avora Bank</strong> commission is collected automatically.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCreateCustomerOnChainOrder}
                        disabled={quoteLoading}
                        className="w-full py-3 rounded-xl font-black text-xs bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-50 shadow-md flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {quoteLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <QrCode className="w-4 h-4" />
                        )}
                        <span>
                          {quoteLoading
                            ? 'Registering OTC Order & Generating Avora QR...'
                            : `Confirm OTC Order & Generate Avora BEP-20 QR (${chatCryptoAmount || '0'} USDT)`}
                        </span>
                      </button>
                    </div>
                  ) : !activeQuote ? (
                    <button
                      onClick={handleRequestQuote}
                      disabled={quoteLoading}
                      className="w-full py-3 rounded-xl font-bold text-xs bg-slate-900 hover:bg-black dark:bg-emerald-600 text-white disabled:opacity-50 shadow-md cursor-pointer"
                    >
                      {quoteLoading
                        ? 'Fetching Operator Quote...'
                        : 'Request Binding Quote from Desk'}
                    </button>
                  ) : (
                    <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 space-y-3">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-emerald-800 dark:text-emerald-300">
                          Binding Quote Received
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {activeQuote.quoteCode}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900">
                          <span className="text-[10px] text-slate-400 block">
                            Operator Quoted Rate
                          </span>
                          <span className="font-mono font-bold">
                            1 USDT = {activeQuote.quotedRate} {activeQuote.fiatCurrency}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900">
                          <span className="text-[10px] text-slate-400 block">
                            Total Fiat Equivalent
                          </span>
                          <span className="font-mono font-bold text-emerald-600">
                            {activeQuote.fiatAmount} {activeQuote.fiatCurrency}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeQuote.feeBreakdown ||
                          `Fee breakdown: ${activeQuote.operatorFeePct ?? otcCommission.operatorFeePct}% OTC Broker ($${activeQuote.operatorFee}) + ${activeQuote.platformFeePct ?? otcCommission.platformFeePct}% Avora Bank ($${activeQuote.platformFee})`}
                      </div>

                      <button
                        onClick={handleAcceptQuote}
                        disabled={quoteLoading}
                        className="w-full py-3 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 shadow-md cursor-pointer"
                      >
                        {quoteLoading
                          ? 'Reserving USDT in OTC Escrow...'
                          : `Accept Quote & Reserve ${activeQuote.cryptoAmount} USDT in Escrow`}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* Step 2: Live Chat Room & Escrow Management */
                <div className="space-y-4">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col gap-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold">Trade #{activeTrade.tradeCode}</span>
                        <span className="text-slate-400 ml-2">
                          {parseFloat(activeTrade.cryptoAmount).toFixed(2)} USDT ↔{' '}
                          {parseFloat(activeTrade.fiatAmount).toFixed(2)} {activeTrade.fiatCurrency}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                          activeTrade.status === 'COMPLETED'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : activeTrade.status === 'PAID'
                            ? 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                            : activeTrade.status === 'DISPUTED'
                            ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                            : activeTrade.status === 'CANCELLED'
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {activeTrade.status === 'COMPLETED'
                          ? 'TRADE COMPLETED'
                          : activeTrade.status === 'PAID'
                          ? 'PAYMENT SENT (AWAITING RELEASE)'
                          : activeTrade.status === 'IN_PROGRESS'
                          ? 'ESCROW LOCKED'
                          : activeTrade.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-800">
                      <span>
                        Broker Commission ({otcCommission.operatorFeePct}%):{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          +{Number(activeTrade.operatorFee || 0).toFixed(2)} USDT
                        </strong>{' '}
                        • Avora Bank ({otcCommission.platformFeePct}%):{' '}
                        <strong className="text-slate-800 dark:text-white">
                          +{Number(activeTrade.platformFee || 0).toFixed(2)} USDT
                        </strong>
                      </span>
                      <span className={activeTrade.status === 'COMPLETED' ? 'text-emerald-500 font-bold' : activeTrade.status === 'PAID' ? 'text-sky-500 font-bold' : 'text-amber-500 font-bold'}>
                        {activeTrade.status === 'COMPLETED'
                          ? 'Credited to Wallet'
                          : activeTrade.status === 'PAID'
                          ? 'Payment Sent'
                          : activeTrade.status === 'CANCELLED'
                          ? 'Cancelled'
                          : 'Releases on Settlement'}
                      </span>
                    </div>

                    {(activeTrade.status === 'IN_PROGRESS' || activeTrade.status === 'PAID') && (
                      <div className="flex flex-col gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        {/* Status Guideline Note */}
                        {activeTrade.status === 'PAID' ? (
                          <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-400/30 flex items-center gap-2 text-[11px] text-sky-800 dark:text-sky-200">
                            <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0" />
                            <span>
                              {isSellerOnActiveTrade
                                ? 'Buyer has marked fiat payment completed. Please verify receipt in your bank/UPI/cash register and click "Confirm Payment Received & Complete Trade" below to release the escrowed USDT.'
                                : `You have marked payment as sent. Waiting for the ${activeTrade.tradeType === 'SELL_USDT' ? 'USDT seller' : 'desk operator'} to verify receipt and release the escrowed USDT to your wallet.`}
                            </span>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400/30 flex items-center gap-2 text-[11px] text-amber-800 dark:text-amber-200">
                            <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                            <span>
                              {isBuyerOnActiveTrade
                                ? `Pay ${parseFloat(activeTrade.fiatAmount).toFixed(2)} ${activeTrade.fiatCurrency} to the ${activeTrade.tradeType === 'SELL_USDT' ? 'USDT seller' : 'desk counter / bank wire'}, then click "Transaction Completed (I Have Paid)".`
                                : `Awaiting buyer payment of ${parseFloat(activeTrade.fiatAmount).toFixed(2)} ${activeTrade.fiatCurrency}. Your USDT is safely locked in escrow — do not release escrow until fiat is received.`}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {/* BUYER ACTION: Transaction Completed */}
                          {isBuyerOnActiveTrade && activeTrade.status === 'IN_PROGRESS' && (
                            <button
                              type="button"
                              onClick={handleMarkPaid}
                              disabled={releasing || tradeActionLoading}
                              className="px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{tradeActionLoading ? 'Marking Completed...' : 'Transaction Completed (I Have Paid)'}</span>
                            </button>
                          )}

                          {isBuyerOnActiveTrade && activeTrade.status === 'PAID' && (
                            <div className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-500/15 border border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center gap-1.5 shadow-sm">
                              <CheckCircle2 className="w-4 h-4 text-sky-500" />
                              <span>
                                Payment Sent — Waiting for {activeTrade.tradeType === 'SELL_USDT' ? 'Seller' : 'Operator'} to Release USDT Escrow
                              </span>
                            </div>
                          )}

                          {/* SELLER / OPERATOR / ADMIN ACTION: Confirm Payment Received & Complete Trade */}
                          {isSellerOnActiveTrade && (
                            <button
                              type="button"
                              onClick={handleReleaseEscrow}
                              disabled={releasing || tradeActionLoading}
                              className={`px-4 py-2 rounded-xl text-xs font-black text-white shadow-md flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 ${
                                activeTrade.status === 'PAID'
                                  ? 'bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 ring-2 ring-emerald-400 animate-pulse'
                                  : 'bg-emerald-600 hover:bg-emerald-700'
                              }`}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>
                                {releasing
                                  ? 'Completing & Releasing...'
                                  : user?.role === 'ADMIN'
                                  ? 'Admin Confirm & Complete Trade'
                                  : 'Confirm Payment Received & Complete Trade'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={handleDisputeTrade}
                            disabled={releasing || tradeActionLoading}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600/20 hover:bg-amber-600 text-amber-700 dark:text-amber-300 hover:text-white border border-amber-500/30 transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1"
                          >
                            <Scale className="w-3.5 h-3.5" />
                            <span>Raise Dispute</span>
                          </button>

                          {activeTrade.status === 'IN_PROGRESS' && (
                            <button
                              type="button"
                              onClick={handleCancelTrade}
                              disabled={releasing || tradeActionLoading}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600/15 hover:bg-rose-600 text-rose-600 dark:text-rose-300 hover:text-white border border-rose-500/30 transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Cancel Trade</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {activeTrade.status === 'COMPLETED' && (
                      <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>✓ Transaction Completed Successfully! Net crypto delivered to buyer and broker commission disbursed.</span>
                      </div>
                    )}
                  </div>

                  {/* Message Log */}
                  <div className="h-56 overflow-y-auto overscroll-contain p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl max-w-[85%] ${
                          m.senderName === 'Avora Security Escrow' || m.senderId === 'SYSTEM'
                            ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-900 text-amber-900 dark:text-amber-200 mx-auto text-center'
                            : m.senderId === user?.id || m.senderName === (user?.firstName || 'You')
                            ? 'bg-emerald-600 text-white ml-auto'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
                        }`}
                      >
                        <div className="text-[10px] opacity-75 font-bold mb-0.5">
                          {m.senderName}
                        </div>
                        <div>{m.message}</div>
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Chat Input */}
                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Coordinate cash pickup location or bank details..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={msgLoading || !chatInput.trim()}
                      className="px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 text-white shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ✓ Messages sent here deliver immediately to the operator&apos;s Notification Bell, <span className="font-mono text-emerald-500">/exchange</span>, and Admin Oversight (<span className="font-semibold">Admin → OTC Desks &amp; Trades</span>).
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: MANAGE MY OTC DESK RATES, MARGINS & PAYMENT RAILS */}
      {/* ========================================================================= */}
      {manageDeskModalOpen && myDesk && (
        <div
          onClick={() => setManageDeskModalOpen(false)}
          className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6 flex items-start sm:items-center justify-center animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-emerald-500" />
                  <span>Manage My OTC Desk Rates &amp; Pricing ({myDesk.deskCode})</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Commission split: {otcCommission.totalFeePct}% Total ({otcCommission.operatorFeePct}% to your OTC Broker wallet + {otcCommission.platformFeePct}% to Avora Bank)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageDeskModalOpen(false)}
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5">
              {manageError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                  {manageError}
                </div>
              )}
              {manageSuccess && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                  {manageSuccess}
                </div>
              )}

              <form onSubmit={handleSaveMyDeskRates} className="space-y-5 text-xs">
                {/* Online Toggle & Margins */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase font-mono">
                      Desk Availability
                    </label>
                    <select
                      value={manageOnline ? 'true' : 'false'}
                      onChange={(e) => setManageOnline(e.target.value === 'true')}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold"
                    >
                      <option value="true">Online (Live Quotes)</option>
                      <option value="false">Offline (Paused)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase font-mono">
                      Default Buy USDT Margin (%)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      value={manageBuyMargin}
                      onChange={(e) => setManageBuyMargin(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase font-mono">
                      Default Sell USDT Margin (%)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      value={manageSellMargin}
                      onChange={(e) => setManageSellMargin(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Supported Currencies */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Supported Currencies (Comma-separated ISO codes)
                  </label>
                  <input
                    type="text"
                    value={manageCurrencies}
                    onChange={(e) => {
                      setManageCurrencies(e.target.value);
                      const list = e.target.value
                        .split(',')
                        .map((c) => c.trim().toUpperCase())
                        .filter((c) => c && c !== 'USDT');
                      setManageCustomRates((prev) => {
                        const next = { ...prev };
                        list.forEach((c) => {
                          if (!next[c]) next[c] = { buyRate: '', sellRate: '' };
                        });
                        return next;
                      });
                    }}
                    placeholder="USDT, USD, EUR, LKR, AED, GEL, INR"
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>

                {/* Declared Counter Fiat Liquidity (Independent of USDT Balance / P2P Caps) */}
                <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 space-y-3">
                  <div>
                    <div className="text-xs font-black text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                      <Banknote className="w-4 h-4 text-sky-500" />
                      <span>Declared Counter Fiat Liquidity (Cash / UPI / Bank)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Show customers how much fiat liquidity you hold at your physical counter (e.g. 2,500,000 INR). Counter purchases depend on this fiat liquidity — never restricted by your USDT balance or P2P limits.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {manageCurrencies
                      .split(',')
                      .map((c) => c.trim().toUpperCase())
                      .filter((c) => c && c !== 'USDT')
                      .map((cur) => (
                        <div key={`liq-${cur}`}>
                          <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                            Available {cur} Counter Liquidity
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder={`e.g. ${cur === 'INR' ? '2500000' : '25000'}`}
                            value={manageFiatLiquidity[cur] || ''}
                            onChange={(e) =>
                              setManageFiatLiquidity((prev) => ({ ...prev, [cur]: e.target.value }))
                            }
                            className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      ))}
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      Counter Availability / Payout Note (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Instant Cash, UPI, IMPS & RTGS available 10am–9pm"
                      value={manageLiquidityNote}
                      onChange={(e) => setManageLiquidityNote(e.target.value)}
                      className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Independent OTC Counter City, Location & Per-Tx / Daily Limits (NEVER mixed with P2P limits) */}
                <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-3">
                  <div>
                    <div className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                      OTC Operating City, Location &amp; Independent Transaction Limits
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Customize your OTC Counter city, address, per-transaction min/max USDT, incoming USDT capacity, and daily volume cap. Updating these never modifies your P2P limits.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        Operating City
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Jaipur, Colombo, Dubai"
                        value={manageCity}
                        onChange={(e) => setManageCity(e.target.value)}
                        className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        Physical Counter / Service Address
                      </label>
                      <input
                        type="text"
                        placeholder="Office / Counter address"
                        value={manageAddress}
                        onChange={(e) => setManageAddress(e.target.value)}
                        className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        OTC Min Per Transaction (USDT)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="e.g. 50"
                        value={manageMinTxUsdt}
                        onChange={(e) => setManageMinTxUsdt(e.target.value)}
                        className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        OTC Max Per Transaction (USDT)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="e.g. 25000 (blank = unlimited)"
                        value={manageMaxTxUsdt}
                        onChange={(e) => setManageMaxTxUsdt(e.target.value)}
                        className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        Incoming USDT Capacity (USDT)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="e.g. 50000"
                        value={manageIncomingCapUsdt}
                        onChange={(e) => setManageIncomingCapUsdt(e.target.value)}
                        className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        Daily OTC Volume Limit (USDT)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="e.g. 100000"
                        value={manageDailyLimitUsdt}
                        onChange={(e) => setManageDailyLimitUsdt(e.target.value)}
                        className="w-full mt-0.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Per-Currency Custom Provider Rates */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      Custom Per-Currency Exchange Rates (1 USDT = Fiat)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Set fixed custom Buy/Sell rates per currency as market conditions change, or leave blank to use Live Market Rate +/- your percentage margin.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {manageCurrencies
                      .split(',')
                      .map((c) => c.trim().toUpperCase())
                      .filter((c) => c && c !== 'USDT')
                      .map((cur) => {
                        const mkt = baseRates[cur] || 1;
                        const entry = manageCustomRates[cur] || { buyRate: '', sellRate: '' };
                        return (
                          <div
                            key={cur}
                            className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-black text-slate-900 dark:text-white">
                                {cur} <span className="text-[11px] font-normal text-slate-400">(Market: {mkt.toFixed(4)})</span>
                              </span>
                              <div className="flex items-center gap-1">
                                {[
                                  { label: 'Market', bMul: 1, sMul: 1 },
                                  { label: '±1%', bMul: 1.01, sMul: 0.99 },
                                  { label: '±2%', bMul: 1.02, sMul: 0.98 },
                                ].map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() =>
                                      setManageCustomRates((prev) => ({
                                        ...prev,
                                        [cur]: {
                                          buyRate: (mkt * preset.bMul).toFixed(4),
                                          sellRate: (mkt * preset.sMul).toFixed(4),
                                        },
                                      }))
                                    }
                                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-[10px] font-mono font-bold cursor-pointer"
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setManageCustomRates((prev) => ({
                                      ...prev,
                                      [cur]: { buyRate: '', sellRate: '' },
                                    }))
                                  }
                                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 hover:text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Clear
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label className="text-[10px] font-bold text-slate-500">
                                  Buy USDT Custom Rate ({cur})
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder={`Auto (${(mkt * (1 + (parseFloat(manageBuyMargin) || 0) / 100)).toFixed(4)})`}
                                  value={entry.buyRate}
                                  onChange={(e) =>
                                    setManageCustomRates((prev) => ({
                                      ...prev,
                                      [cur]: { ...(prev[cur] || { sellRate: '' }), buyRate: e.target.value },
                                    }))
                                  }
                                  className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-slate-500">
                                  Sell USDT Custom Rate ({cur})
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder={`Auto (${(mkt * (1 - (parseFloat(manageSellMargin) || 0) / 100)).toFixed(4)})`}
                                  value={entry.sellRate}
                                  onChange={(e) =>
                                    setManageCustomRates((prev) => ({
                                      ...prev,
                                      [cur]: { ...(prev[cur] || { buyRate: '' }), sellRate: e.target.value },
                                    }))
                                  }
                                  className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Settlement / Payment Methods */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Accepted Settlement / Payment Methods
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(new Set([...dynamicSettlementPresets, ...manageMethodsList])).map((method) => {
                      const active = manageMethodsList.includes(method);
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() =>
                            setManageMethodsList((prev) =>
                              active ? prev.filter((m) => m !== method) : [...prev, method]
                            )
                          }
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {method}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add custom settlement method..."
                      value={manageNewMethodInput}
                      onChange={(e) => setManageNewMethodInput(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = manageNewMethodInput.trim();
                        if (!trimmed) return;
                        if (!manageMethodsList.includes(trimmed)) {
                          setManageMethodsList((prev) => [...prev, trimmed]);
                        }
                        setManageNewMethodInput('');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={manageSaving}
                  className="w-full py-3.5 rounded-2xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg cursor-pointer disabled:opacity-50"
                >
                  {manageSaving ? 'Saving Live OTC Desk Rates...' : 'Save Live OTC Desk Rates & Settings'}
                </button>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setCloseDeskConfirmOpen(true)}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 dark:text-rose-400 font-bold text-xs border border-rose-500/30 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Close OTC Desk &amp; Refund ${Number(myDesk.securityDeposit || otcDepositUsd).toLocaleString()} Deposit</span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      100% Refundable Guarantee • Zero Fee Retention
                    </span>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: PRE-TRADE OTC DESK INQUIRY ("ASK AVAILABILITY / CURRENCY") */}
      {/* ========================================================================= */}
      {inquiryModalOpen && (inquiryDesk || activeInquiry) && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeInquiryModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                  {activeInquiry?.desk?.deskName || inquiryDesk?.deskName || 'OTC Desk Inquiry'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeInquiry ? `Inquiry ${activeInquiry.inquiryCode} • ` : ''}
                  Ask availability, currency on hand, or pickup hours before locking escrow
                </p>
              </div>
              <button
                type="button"
                onClick={closeInquiryModal}
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto overscroll-contain flex-1 min-h-0">
              <OutsideSystemDisclaimer compact />

              {(activeInquiry?.desk?.isOnline === false || inquiryDesk?.isOnline === false) && (
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  <strong>Desk is currently marked Offline.</strong> You can still send your question — it will appear in the operator&apos;s Notification Bell and OTC Portal so they can reply as soon as they are available.
                </div>
              )}

              {inquiryError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                  {inquiryError}
                </div>
              )}

              {!activeInquiry ? (
                <form onSubmit={handleCreateInquiry} className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Question for {inquiryDesk?.deskName}
                    </label>
                    <textarea
                      rows={4}
                      required
                      placeholder="Example: Hi, I want to sell 2,000 USDT for INR (UPI/Cash) at your counter today. Are you available to issue an On-Chain BEP-20 QR?"
                      value={inquiryInitialMsg}
                      onChange={(e) => setInquiryInitialMsg(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:border-sky-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={inquiryLoading || inquiryInitialMsg.trim().length < 2}
                    className="w-full py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    <span>{inquiryLoading ? 'Sending to Desk...' : 'Send Walk-In Inquiry to Desk'}</span>
                  </button>
                </form>
              ) : (
                <>
                  {/* CUSTOMER 1-CLICK ACTION: Start OTC Trade & Reserve USDT directly from Inquiry Chat */}
                  {user && user.id === activeInquiry.customerId && (activeInquiry.desk || inquiryDesk) && (
                    <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-xs min-w-0">
                        <div className="font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>Operator Confirmed Availability? Start Your OTC Trade</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          Reserve your USDT in OTC Escrow ({otcCommission.totalFeePct}% auto commission), receive Cash / UPI / Bank, then confirm to transfer USDT.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const targetDesk = activeInquiry.desk || inquiryDesk;
                          closeInquiryModal();
                          if (targetDesk) handleOpenQuoteModal(targetDesk);
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <ArrowRightLeft className="w-4 h-4" />
                        <span>Start OTC Trade &amp; Reserve USDT</span>
                      </button>
                    </div>
                  )}

                  {/* OPERATOR 1-CLICK ACTION: Issue Counter Order directly from this Inquiry Chat */}
                  {user && user.id === activeInquiry.operatorId && (
                    <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-xs min-w-0">
                        <div className="font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                          <QrCode className="w-4 h-4 shrink-0" />
                          <span>Ready to Transact with {activeInquiry.customer?.firstName || 'Customer'}?</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          Issue a Counter Order (`CTR-...`) with Avora Escrow USDT reservation + automatic commission deduction (or On-Chain BEP-20 QR).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const custFullName = `${activeInquiry.customer?.firstName || ''} ${activeInquiry.customer?.lastName || ''}`.trim();
                          setCounterPrefill({
                            customerIdentifier: activeInquiry.customer?.email || activeInquiry.customer?.displayName || '',
                            customerName: custFullName || activeInquiry.customer?.email || '',
                            inquiryId: activeInquiry.id,
                          });
                          setActiveCounterOrder(null);
                          closeInquiryModal();
                          setCounterModalOpen(true);
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Issue Counter Order</span>
                      </button>
                    </div>
                  )}

                  {/* LIVE COUNTER ORDERS LINKED TO THIS DESK & CUSTOMER (1-click Open QR inside chat!) */}
                  {(() => {
                    const relatedOrders = counterOrders.filter(
                      (co) =>
                        co.deskId === activeInquiry.deskId &&
                        (co.customerId === activeInquiry.customerId ||
                          (user?.id === activeInquiry.operatorId && co.operatorId === user.id))
                    );
                    if (relatedOrders.length === 0) return null;
                    return (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-300 flex items-center gap-1.5">
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Live On-Chain Counter Orders ({relatedOrders.length})</span>
                        </div>
                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-0.5">
                          {relatedOrders.slice(0, 4).map((co) => (
                            <div
                              key={co.id}
                              className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/35 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  <span>{co.orderCode}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-700 dark:text-teal-300 text-[9px] font-black">
                                    {co.status.replace(/_/g, ' ')}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                                  {co.cryptoAmount} USDT ↔ {Number(co.fiatAmount).toLocaleString()} {co.fiatCurrency} ({co.fiatPaymentMethod})
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  closeInquiryModal();
                                  setActiveCounterOrder(co);
                                  setCounterModalOpen(true);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] shrink-0 cursor-pointer flex items-center gap-1"
                              >
                                <QrCode className="w-3 h-3" />
                                <span>Open Live QR</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="h-56 overflow-y-auto overscroll-contain p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    {(activeInquiry.messages || []).map((m: any) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl max-w-[85%] ${
                          m.senderId === user?.id
                            ? 'bg-sky-600 text-white ml-auto'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
                        }`}
                      >
                        <div className="text-[10px] opacity-75 font-bold mb-0.5">
                          {m.senderName}
                        </div>
                        <div>{m.message}</div>
                      </div>
                    ))}
                    <div ref={inquiryMessagesEndRef} />
                  </div>

                  <form onSubmit={handleSendInquiryReply} className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Coordinate amount, Cash/UPI/Bank method, or availability (no phone/email/0x wallet)..."
                        value={inquiryReplyInput}
                        onChange={(e) => setInquiryReplyInput(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none"
                      />
                      <button
                        type="submit"
                        disabled={inquiryLoading || !inquiryReplyInput.trim()}
                        className="px-4 py-2.5 rounded-xl font-bold text-xs bg-sky-600 hover:bg-sky-500 text-white shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-[10px] text-amber-700 dark:text-amber-300/90 px-1">
                      Off-platform protection: Phone numbers, emails, WhatsApp/Telegram links, and external wallet addresses are blocked before OTC order confirmation. Exact counter address &amp; Google Maps pin unlock automatically once your Avora OTC order is confirmed.
                    </p>
                  </form>
                </>
              )}

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-[11px] text-emerald-800 dark:text-emerald-300 space-y-1">
                <div className="font-bold">How OTC Settlement Works From Here:</div>
                <div>
                  • <strong>Step 1 (Confirm INR / Fiat Liquidity):</strong> Confirm Cash / UPI / Bank availability with the counter in this chat.
                </div>
                <div>
                  • <strong>Step 2 (Reserve USDT in Escrow):</strong> Customer clicks <strong>Start OTC Trade &amp; Reserve USDT</strong> (or Operator clicks <strong>Issue Counter Order</strong>) to lock the USDT safely — zero P2P limit interference.
                </div>
                <div>
                  • <strong>Step 3 (Pay INR &amp; Complete):</strong> Once fiat is paid &amp; confirmed, the reserved USDT transfers to the recipient with automatic {otcCommission.operatorFeePct}% OTC Broker + {otcCommission.platformFeePct}% Avora Bank commission deduction.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* CLOSE OTC DESK & REFUND SECURITY DEPOSIT CONFIRMATION MODAL */}
      {closeDeskConfirmOpen && myDesk && (
        <div
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain animate-in fade-in"
          onClick={() => setCloseDeskConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 text-slate-900 dark:text-white shadow-2xl space-y-5 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-500">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base">Close OTC Desk &amp; Refund</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{myDesk.deskCode}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCloseDeskConfirmOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">
                    Refundable Security Deposit
                  </span>
                  <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-base">
                    ${Number(myDesk.securityDeposit || otcDepositUsd).toLocaleString()} {(myDesk as any).depositCurrency || 'USD/USDT'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">Refund Destination:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">Available Wallet Balance</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">Platform Non-Refundable Fee:</span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">$0.00 (100% Returned)</span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>Avora Bank 100% Refundable Security Deposit Policy</span>
                </div>
                <p>
                  Your security deposit is held in custody as a counterparty liquidity assurance while your physical desk operates. Avora Bank <strong>does not charge a non-refundable activation fee</strong>.
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400 pt-1">
                  <li>Your OTC Counter ({myDesk.deskName}) will be unlisted from the public directory.</li>
                  <li>Your ${Number(myDesk.securityDeposit || otcDepositUsd).toLocaleString()} security deposit is returned immediately to your available balance.</li>
                  <li>Ensure all open customer OTC quotes and trades are completed or cancelled.</li>
                </ul>
              </div>

              {closeDeskMsg && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold ${
                    closeDeskMsg.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {closeDeskMsg.text}
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCloseDeskConfirmOpen(false)}
                className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer transition-colors"
              >
                Keep Desk Open
              </button>
              <button
                type="button"
                onClick={handleRefundOtcDesk}
                disabled={closingDesk}
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-950/40 disabled:opacity-50 transition-colors"
              >
                {closingDesk ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Closing &amp; Refunding...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Confirm &amp; Refund Deposit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* INDEPENDENT WALK-IN ON-CHAIN OTC COUNTER TERMINAL & QR SETTLEMENT MODAL */}
      <OtcCounterTerminalModal
        open={counterModalOpen}
        onClose={closeCounterModal}
        user={user}
        myDesk={myDesk}
        initialOrder={activeCounterOrder}
        initialDirection="DESK_BUYS_USDT"
        initialFiatCurrency={calcFiatCurrency}
        initialAmount={calcAmount}
        prefillCustomerIdentifier={counterPrefill?.customerIdentifier}
        prefillCustomerName={counterPrefill?.customerName}
        prefillInquiryId={counterPrefill?.inquiryId}
        baseRates={baseRates}
        availableUsdt={walletBalances['USDT'] ?? 0}
        onOrderUpdated={(updated) => {
          setActiveCounterOrder(updated);
          setCounterOrders((prev) => {
            const exists = prev.some((o) => o.id === updated.id);
            return exists ? prev.map((o) => (o.id === updated.id ? updated : o)) : [updated, ...prev];
          });
          fetchMyInquiries();
          fetchMyDesk();
        }}
        onOpenLinkedTrade={(trade) => {
          handleOpenExistingTrade(trade);
        }}
        onBalancesChanged={() => {
          fetchWalletBalances();
          notifyBalanceUpdated();
          fetchMyDesk();
        }}
      />
    </div>
  );
}
