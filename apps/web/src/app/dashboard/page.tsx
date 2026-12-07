'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { BALANCE_UPDATED_EVENT, notifyBalanceUpdated } from '../../context/WalletBalanceContext';
import { useFeatureControls } from '../../context/FeatureControlContext';
import { api, resolveMediaUrl, ADMIN_PORTAL_PATH } from '../../lib/api';
import { VirtualCardModule } from '../../components/VirtualCardModule';
import { RedotPayAppModule } from '../../components/RedotPayAppModule';
import { SupportTicketModule } from '../../components/SupportTicketModule';
import { KycVerificationModal } from '../../components/KycVerificationModal';
import { QrTransferModal } from '../../components/QrTransferModal';
import { DepositModal } from '../../components/DepositModal';
import { ChooseSendMethodModal } from '../../components/ChooseSendMethodModal';
import { BankAccountsModule, UserBankAccount } from '../../components/BankAccountsModule';
import OperatorDualDashboard from '../../components/OperatorDualDashboard';
import InvestorPortfolioTrackingPanel from '../../components/InvestorPortfolioTrackingPanel';
import { InvestmentInfoTip } from '../../components/InvestmentInfoTip';
import PaginationControls, { usePagination } from '../../components/PaginationControls';
import ListingDateFilterAndExport from '../../components/ListingDateFilterAndExport';
import { useDateRangeFilter } from '../../lib/useDateRangeFilter';
import { exportToCsv, exportToJson, printReportTable } from '../../lib/exportUtils';
import { scrollPageToTop, useScrollToTopOnChange } from '../../lib/scrollUtils';
import {
  CustomerNotificationItem,
  CustomerNotificationSummary,
  getNotificationVisuals,
} from '../../components/CustomerNotificationBell';
import { getExplorerInfo } from '../../lib/blockchain';
import {
  Bell,
  CheckCheck,
  Wallet,
  Users,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Send,
  Package,
  Clock,
  Search,
  Download,
  CheckCircle2,
  QrCode,
  Lock,
  ChevronLeft,
  ChevronRight,
  X,
  CreditCard,
  Headphones,
  MessageSquare,
  Plus,
  PlusCircle,
  Copy,
  Check,
  Bookmark,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  Info,
  Landmark,
  Smartphone,
  Globe,
  Coins,
  Building,
  Rocket,
  Award,
  ExternalLink,
  RefreshCw,
  ArrowLeftRight,
  Eye,
  FileText,
  DollarSign,
  Calendar,
} from 'lucide-react';

interface WalletSummary {
  walletId: string;
  balances: {
    currency: string;
    availableBalance: string;
    lockedPrincipal: string;
    pendingSettlement: string;
  }[];
  totalPortfolioValueUsd: string;
  totalActiveInvestmentsUsd: string;
  totalReturnsPaidUsd: string;
  totalPendingWithdrawalsUsd: string;
  earningsSummary?: {
    totalCumulativeEarningsUsd: string;
    fdYieldsPaidUsd: string;
    fdYieldsCount: number;
    monthlyYieldObligationUsd: string;
    nextScheduledYieldDate: string | null;
    daysUntilNextYield: number | null;
    p2pTradingProfitUsd: string;
    p2pCompletedTradesCount: number;
    p2pFeeSavingsUsd: string;
    otcCommissionsUsd: string;
    otcCompletedTradesCount: number;
    ventureRealizedProfitsUsd: string;
    ventureUnrealizedGainsUsd: string;
    creditedReturnsList?: Array<{
      id: string;
      packageCode: string;
      periodIndex: number;
      amount: string;
      currency: string;
      payoutDate: string;
      status: string;
    }>;
    p2pTradeProfitsList?: Array<{
      id: string;
      orderCode: string;
      role: string;
      cryptoAmount: string;
      cryptoCurrency: string;
      fiatAmount: string;
      fiatCurrency: string;
      price: string;
      completedAt: string;
    }>;
  };
}

interface PackageItem {
  id: string;
  packageCode: string;
  amount: string;
  currency: string;
  monthlyReturnPct?: string;
  returnRatePercent?: string;
  returnRateSnapshot?: string;
  projectedMonthly?: string;
  lockInMonths?: number;
  startDate?: string;
  purchaseDate?: string;
  lockInStart?: string;
  lockInEnd?: string;
  withdrawalEligibilityDate?: string;
  eligibleRedemptionDate?: string;
  isRedeemable?: boolean;
  isLocked?: boolean;
  redemptionLockStatusLabel?: string;
  redemptionBlockReason?: string | null;
  daysRemaining?: number;
  progressPercent?: number;
  totalReturnsPaid?: string;
  totalEarned?: string;
  grossAmount?: string;
  maturityDeductionPct?: number;
  maturityDeductionAmount?: string;
  netMaturityPayout?: string;
  maturityDeductionReason?: string;
  earlyExitPenaltyPct?: number;
  earlyExitDeductionAmount?: string;
  netEarlyExitPayout?: string;
  earlyExitDeductionReason?: string;
  status: string;
  payoutSchedule?: Array<{
    periodNumber: number;
    periodIndex: number;
    scheduledPayoutDate: string;
    expectedPayoutAmount: string;
    actualPayoutDate: string | null;
    actualPayoutAmount: string | null;
    payoutStatus: string;
    transactionReference: string | null;
    ledgerJournalId: string | null;
    processingStatus: string;
    isEligibleToProcess: boolean;
  }>;
  returns?: Array<{
    periodIndex: number;
    periodNumber?: number;
    amount?: string;
    returnAmount?: string;
    expectedAmount?: string;
    scheduledPayoutDate?: string;
    payoutDate?: string;
    paidAt?: string;
    transactionReference?: string | null;
    status: string;
  }>;
}

interface StartupInvestmentItem {
  id: string;
  investmentCode: string;
  companyName?: string;
  slug?: string;
  industry?: string;
  country?: string;
  grossAmount: string;
  allocationFeePct?: number | string | null;
  allocationFeeAmount: string;
  netInvestedAmount: string;
  profitShareFeePct?: number | string | null;
  instrument: string;
  ownershipPct?: string | null;
  currentValuation?: string | number | null;
  unrealizedReturnPct?: string | number | null;
  status: string;
  createdAt: string;
  realizedProceeds?: string | number;
  returnOfCapital?: string | number;
  eligibleNetProfit?: string | number;
  profitShareFeeAmount?: string | number;
  netDistributedProfit?: string | number;
  settlementReference?: string | null;
  profitLossUsd?: number;
  lockInMonths?: number;
  commitmentPeriodMonths?: number;
  lockInEnd?: string | null;
  expectedMaturityDate?: string | null;
  isLockInEnded?: boolean;
  daysRemaining?: number;
  earlyExitPermitted?: boolean;
  earlyExitFeePct?: number;
  earlyExitConditions?: string | null;
  exitConditions?: string | null;
  applicableEarlyExitFee?: number;
  estimatedNetExitPayout?: number;
  canRedeemOrEarlyExit?: boolean;
  termsVersion?: string | null;
  acknowledgedAt?: string | null;
  notes?: string | null;
  listing: {
    id: string;
    slug: string;
    companyName: string;
    logoUrl?: string;
    industry: string;
    country: string;
    stage: string;
    valuation?: number;
    lockInMonths?: number;
    earlyExitFeePct?: number;
    startDate?: string | null;
    maturityDate?: string | null;
    expectedReturnPct?: number;
    performancePct?: number;
    providerName?: string | null;
    termsAndNotes?: string | null;
    supportingDocuments?: { title: string; url: string; uploadedAt?: string }[];
  };
}

interface TokenStatusItem {
  earlyAccess?: {
    registeredInterest: boolean;
    requestedAllocationUsd: string | number;
    paidAllocationUsd?: string | number;
    tokensAllocated?: number;
    paidCurrency?: string | null;
    lastPurchaseAt?: string | null;
    unpaidReservationUsd?: number;
    isPaidAllocation?: boolean;
    currentTokenPriceUsd?: number;
    avgEntryPriceUsd?: number;
    currentValueUsd?: number;
    unrealizedProfitUsd?: number;
    unrealizedRoiPct?: number;
    lockinDays?: number;
    unlockAt?: string | null;
    isUnlocked?: boolean;
    daysRemaining?: number;
    redemptionEnabled?: boolean;
    unlockAllNow?: boolean;
    status: string;
    walletAddress?: string;
    notes?: string;
    createdAt?: string;
  } | null;
  purchaseHistory?: Array<{
    id: string;
    transactionCode: string;
    referenceCode: string;
    action: 'BUY' | 'REDEEM';
    amount: number;
    currency: string;
    tokens: number;
    unitPriceUsd: number;
    status: string;
    notes: string;
    createdAt: string;
  }>;
  wallet?: {
    walletAddress?: string;
    testnetBalance?: number;
  };
  testnetBalance?: number;
}

interface TransactionItem {
  id: string;
  transactionCode: string;
  type: string;
  amount: string;
  currency: string;
  status: string;
  balanceBefore: string;
  balanceAfter: string;
  settlementReference: string | null;
  packageCode: string | null;
  notes: string | null;
  createdAt: string;
}

interface WithdrawalItem {
  id: string;
  requestCode: string;
  withdrawalType: string;
  packageCode: string | null;
  amount: string;
  currency: string;
  payoutMethod: string;
  payoutDetails: any;
  status: string;
  settlementReference: string | null;
  createdAt: string;
  settledAt: string | null;
}

interface SavedPayee {
  id: string;
  name: string;
  identifier: string; // Email or Account Number
  accountNumber?: string;
}

interface SupportTicket {
  id: string;
  type?: string;
  category?: string;
  ticketNumber?: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'PENDING' | 'WAITING_USER' | 'IN_REVIEW' | 'RESOLVED' | 'CLOSED' | 'NEW' | string;
  adminNotes?: string | null;
  createdAt: string;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 text-sm">
          Loading Avora Bank portal...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

function generateLocalAccountNumber(userId?: string): string {
  if (!userId) return 'AVR-7829-4102';
  let hash = 5381;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) + hash) + userId.charCodeAt(i);
    hash |= 0;
  }
  const positive = Math.abs(hash).toString().padStart(8, '0');
  return `AVR-${positive.slice(0, 4)}-${positive.slice(4, 8)}`;
}

const formatExactDateTime = (dateStr: string | Date | undefined | null) => {
  if (!dateStr) return { date: '—', time: '—', full: '—' };
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return { date: String(dateStr), time: '', full: String(dateStr) };
  const dateFormatted = d.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeFormatted = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return {
    date: dateFormatted,
    time: timeFormatted,
    full: `${dateFormatted} • ${timeFormatted}`,
  };
};

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, token, isLoading: authLoading, refreshUser, updateAvailability } = useAuth();
  const { isFeatureEnabled } = useFeatureControls();
  const inspectUserId = searchParams.get('inspectUser');
  const isInspectMode = Boolean(inspectUserId && (user?.role === 'ADMIN' || user?.role === 'STAFF'));
  const [inspectedUser, setInspectedUser] = useState<any | null>(null);
  const [togglingP2pAvailability, setTogglingP2pAvailability] = useState(false);
  const viewedUser: any = isInspectMode && inspectedUser ? inspectedUser : user;

  const [activeTab, setActiveTab] = useState<'overview' | 'notifications' | 'packages' | 'card' | 'transactions' | 'withdrawals' | 'p2p' | 'transfers' | 'support' | 'security' | 'swap' | 'bank_details' | 'earnings' | 'operator'>('overview');
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const hasHydratedDashboardTabRef = useRef(false);
  const suppressDashboardTabHistoryRef = useRef(false);
  useScrollToTopOnChange(activeTab);
  const [earningsSubTab, setEarningsSubTab] = useState<'ALL' | 'FD' | 'P2P_OTC' | 'VENTURE'>('ALL');
  const [virtualCardsEnabled, setVirtualCardsEnabled] = useState(false);
  const [p2pMinTransferUsd, setP2pMinTransferUsd] = useState<number>(10);
  const [p2pDailyLimitUsd, setP2pDailyLimitUsd] = useState<number>(5000);

  useEffect(() => {
    api
      .get('/cms/settings')
      .then((res) => {
        const s = res.data?.settings;
        if (!s) return;
        if (s.enable_virtual_cards === 'true') {
          setVirtualCardsEnabled(true);
        }
        const minT = parseFloat(String(s.p2p_min_transfer_usd ?? ''));
        if (Number.isFinite(minT) && minT > 0) setP2pMinTransferUsd(minT);
        const dailyL = parseFloat(String(s.p2p_daily_limit_usd ?? ''));
        if (Number.isFinite(dailyL) && dailyL > 0) setP2pDailyLimitUsd(dailyL);
      })
      .catch(() => {});
  }, []);
  const [customerNotifications, setCustomerNotifications] = useState<CustomerNotificationItem[]>([]);
  const [notifSummary, setNotifSummary] = useState<CustomerNotificationSummary>({
    totalCount: 0,
    unreadCount: 0,
    p2pCount: 0,
    swapCount: 0,
    supportCount: 0,
    fdCount: 0,
    depositWithdrawalCount: 0,
    transactionCount: 0,
    accountCount: 0,
    otcCount: 0,
  });
  const [notifCategoryFilter, setNotifCategoryFilter] = useState<'ALL' | 'UNREAD' | 'P2P' | 'SWAP' | 'OTC' | 'SUPPORT' | 'FD_PACKAGE' | 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSACTION' | 'ACCOUNT'>('ALL');
  const [notifSearch, setNotifSearch] = useState('');
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [startupInvestments, setStartupInvestments] = useState<StartupInvestmentItem[]>([]);
  const [startupSummary, setStartupSummary] = useState<any>(null);
  const [tokenStatus, setTokenStatus] = useState<TokenStatusItem | null>(null);
  const [portfolioSubTab, setPortfolioSubTab] = useState<'ALL' | 'FD' | 'STARTUP' | 'TOKEN'>('ALL');
  const [selectedStartupDetail, setSelectedStartupDetail] = useState<StartupInvestmentItem | null>(null);
  const [selectedFdDetail, setSelectedFdDetail] = useState<PackageItem | null>(null);
  const [fdEarlyRedeemModalPkg, setFdEarlyRedeemModalPkg] = useState<PackageItem | null>(null);
  const [fdEarlyQuote, setFdEarlyQuote] = useState<any | null>(null);
  const [fdEarlyQuoteLoading, setFdEarlyQuoteLoading] = useState(false);
  const [fdEarlyReason, setFdEarlyReason] = useState('');
  const [fdEarlyAck, setFdEarlyAck] = useState(false);
  const [fdEarlySubmitting, setFdEarlySubmitting] = useState(false);
  const [fdEarlyMsg, setFdEarlyMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [fdEarlyRedemptions, setFdEarlyRedemptions] = useState<any[]>([]);
  const [showTokenDetailModal, setShowTokenDetailModal] = useState(false);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Filters for Transactions
  const [txTypeFilter, setTxTypeFilter] = useState('');
  const [txCurrencyFilter, setTxCurrencyFilter] = useState('');
  const [txSearch, setTxSearch] = useState('');
  const [wthSearch, setWthSearch] = useState('');
  const [pkgSearch, setPkgSearch] = useState('');

  // Modals
  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [p2pModalOpen, setP2PModalOpen] = useState(false);
  const [twoFactorModalOpen, setTwoFactorModalOpen] = useState(false);
  const [inquiryChatOpen, setInquiryChatOpen] = useState(false);
  const [sendMethodModalOpen, setSendMethodModalOpen] = useState(false);

  // Deposit Form State
  const [depositAmount, setDepositAmount] = useState('');
  const [depositCurrency, setDepositCurrency] = useState('USDT');
  const [depositMethod, setDepositMethod] = useState('CRYPTO_TRANSFER');
  const [depositTxHash, setDepositTxHash] = useState('');
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositSuccess, setDepositSuccess] = useState<string | null>(null);
  const [depositError, setDepositError] = useState<string | null>(null);

  // User Deposits History & Real-Time Confirmation
  const [userDeposits, setUserDeposits] = useState<any[]>([]);
  const [dismissedDepositAlert, setDismissedDepositAlert] = useState(false);

  // Withdrawal Form State
  const [wthSource, setWthSource] = useState<'USD_WALLET' | 'USDT_WALLET_BAL' | 'FD_PRINCIPAL'>('USD_WALLET');
  const [wthCryptoNetwork, setWthCryptoNetwork] = useState<'BEP20' | 'TRC20'>('BEP20');
  const [wthType, setWthType] = useState<'MONTHLY_RETURNS' | 'PRINCIPAL_RELEASE'>('MONTHLY_RETURNS');
  const [wthPackageId, setWthPackageId] = useState('');
  const [wthAmount, setWthAmount] = useState('');
  const handleWthAmountChange = (rawVal: string) => {
    if (rawVal === '') {
      setWthAmount('');
      setWthError(null);
      return;
    }
    let cleaned = rawVal.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
    }
    // Prevent user from putting 0 first
    if (cleaned === '0') {
      return;
    }
    if (cleaned === '.') {
      cleaned = '0.';
    }
    if (/^0+[1-9]/.test(cleaned)) {
      cleaned = cleaned.replace(/^0+/, '');
    }
    setWthAmount(cleaned);
    setWthError(null);
  };
  const [wthCurrency, setWthCurrency] = useState('USD');
  const [wthMethod, setWthMethod] = useState<'USDT_WALLET' | 'BANK_TRANSFER'>('USDT_WALLET');
  const [wthWalletAddress, setWthWalletAddress] = useState('');
  const [wthBankName, setWthBankName] = useState('');
  const [wthIban, setWthIban] = useState('');
  const [wthSwift, setWthSwift] = useState('');
  const [wthBankRail, setWthBankRail] = useState<'INTERNATIONAL_SWIFT' | 'DOMESTIC_LOCAL'>('INTERNATIONAL_SWIFT');
  const [wth2FACode, setWth2FACode] = useState('');
  const [wthLoading, setWthLoading] = useState(false);
  const [wthSuccess, setWthSuccess] = useState<string | null>(null);
  const [wthError, setWthError] = useState<string | null>(null);
  const [savedBankAccounts, setSavedBankAccounts] = useState<UserBankAccount[]>([]);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>('');
  const [saveBankOnWithdraw, setSaveBankOnWithdraw] = useState<boolean>(true);
  const [wthPayoutCurrency, setWthPayoutCurrency] = useState<string>('USD');
  const [wthFxRates, setWthFxRates] = useState<Record<string, number>>({
    USD: 1,
    EUR: 0.909,
    GBP: 0.785,
    AED: 3.6725,
    INR: 93.96,
    LKR: 332.68,
    GEL: 2.593,
    CAD: 1.38,
    AUD: 1.54,
    SGD: 1.32,
    CHF: 0.89,
    JPY: 152.3,
  });
  const [wthPricingConfig, setWthPricingConfig] = useState<{
    feePct: number;
    bankWireFeePct: number;
    internationalFeePct: number;
    domesticFeePct: number;
    cryptoFeePct: number;
    fxSpreadPct: number;
    minAmountUsd: number;
    trc20Enabled: boolean;
  }>({
    feePct: 0,
    bankWireFeePct: 5.0,
    internationalFeePct: 5.0,
    domesticFeePct: 5.0,
    cryptoFeePct: 2.0,
    fxSpreadPct: 0,
    minAmountUsd: 10,
    trc20Enabled: false,
  });

  // P2P Transfer Form State
  const [p2pRecipientInput, setP2PRecipientInput] = useState('');
  const [p2pPreview, setP2PPreview] = useState<{ recipientId: string; emailMasked: string; fullName: string; kycStatus: string; accountNumber?: string } | null>(null);
  const [p2pLookupLoading, setP2PLookupLoading] = useState(false);
  const [p2pAmount, setP2PAmount] = useState('');
  const [p2pCurrency, setP2PCurrency] = useState('USD');
  const [p2pNotes, setP2PNotes] = useState('');
  const [p2p2FACode, setP2P2FACode] = useState('');
  const [p2pTransferLoading, setP2PTransferLoading] = useState(false);
  const [p2pSuccess, setP2PSuccess] = useState<string | null>(null);
  const [p2pError, setP2PError] = useState<string | null>(null);
  const [savePayeeCheck, setSavePayeeCheck] = useState(true);

  // Saved Payees
  const [savedPayees, setSavedPayees] = useState<SavedPayee[]>([]);

  // Support Tickets
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketType, setNewTicketType] = useState('TRADE_DISPUTE');
  const [newTicketMessage, setNewTicketMessage] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketSuccess, setTicketSuccess] = useState<string | null>(null);

  // 2FA Setup State
  const [qrCodeData, setQrCodeData] = useState<{ secret: string; qrCodeUrl: string } | null>(null);
  const [twoFactorInputCode, setTwoFactorInputCode] = useState('');
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [twoFactorSuccess, setTwoFactorSuccess] = useState<string | null>(null);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);

  // Copy Account Number
  const [accountCopied, setAccountCopied] = useState(false);

  // Responsive Horizontal Tabs Navigation
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkTabScroll = () => {
    const el = tabsContainerRef.current;
    if (el) {
      setCanScrollLeft(el.scrollLeft > 10);
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 10);
    }
  };

  useEffect(() => {
    checkTabScroll();
    window.addEventListener('resize', checkTabScroll);
    return () => window.removeEventListener('resize', checkTabScroll);
  }, []);

  const scrollTabs = (direction: 'left' | 'right') => {
    const el = tabsContainerRef.current;
    if (el) {
      const scrollAmount = direction === 'left' ? -220 : 220;
      el.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // KYC Modal State
  const [kycModalOpen, setKycModalOpen] = useState(false);

  // QR Send / Receive Modal State
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrModalTab, setQrModalTab] = useState<'RECEIVE' | 'SEND'>('RECEIVE');
  const [qrInitialRecipient, setQrInitialRecipient] = useState<string>('');
  const [qrInitialAmount, setQrInitialAmount] = useState<string>('');

  const userAccountNumber = viewedUser?.accountNumber || generateLocalAccountNumber(viewedUser?.id);

  // Handle query params on initial load and browser Back/Forward navigation
  useEffect(() => {
    const tab = searchParams.get('tab');
    const depositParam = searchParams.get('deposit');
    const payTo = searchParams.get('payTo') || searchParams.get('to');
    const payAmount = searchParams.get('amount') || '';

    if (depositParam === 'true' || depositParam === '1' || tab === 'deposit') {
      setDepositModalOpen(true);
    }

    const applyTabFromUrl = (
      next: 'overview' | 'notifications' | 'packages' | 'card' | 'transactions' | 'withdrawals' | 'p2p' | 'transfers' | 'support' | 'security' | 'swap' | 'bank_details' | 'earnings' | 'operator'
    ) => {
      if (next !== activeTabRef.current) {
        suppressDashboardTabHistoryRef.current = true;
        setActiveTab(next);
      }
    };

    if (payTo) {
      applyTabFromUrl('transfers');
      setQrInitialRecipient(payTo);
      setQrInitialAmount(payAmount);
      setQrModalTab('SEND');
      setQrModalOpen(true);
    } else if (tab === 'notifications' || tab === 'alerts') {
      applyTabFromUrl('notifications');
    } else if (tab === 'overview') {
      applyTabFromUrl('overview');
    } else if (tab === 'qr') {
      applyTabFromUrl('transfers');
      setQrModalTab('RECEIVE');
      setQrModalOpen(true);
    } else if (tab === 'transfers' || tab === 'transfer' || tab === 'p2p') {
      applyTabFromUrl('transfers');
    } else if (tab === 'packages' || tab === 'investments' || tab === 'portfolio') {
      applyTabFromUrl('packages');
    } else if (tab === 'earnings' || tab === 'gains' || tab === 'yields' || tab === 'commissions') {
      applyTabFromUrl('earnings');
    } else if (tab === 'withdraw') {
      setWithdrawModalOpen(true);
    } else if (tab === 'withdrawals') {
      applyTabFromUrl('withdrawals');
    } else if (tab === 'transactions' || tab === 'ledger') {
      applyTabFromUrl('transactions');
    } else if (tab === 'card') {
      if (virtualCardsEnabled) {
        applyTabFromUrl('card');
      } else {
        applyTabFromUrl('overview');
      }
    } else if (tab === 'support' || tab === 'inquiry' || tab === 'inquiries' || tab === 'chat') {
      applyTabFromUrl('support');
    } else if (tab === 'security') {
      applyTabFromUrl('security');
    } else if (tab === 'redotpay' || tab === 'swap' || tab === 'fx') {
      applyTabFromUrl('swap');
    } else if (tab === 'bank' || tab === 'bank_details' || tab === 'bank-details' || tab === 'accounts' || tab === 'bankdetails' || tab === 'linked-accounts') {
      applyTabFromUrl('bank_details');
    } else if (tab === 'operator' || tab === 'operator-hub' || tab === 'otc-p2p') {
      applyTabFromUrl('operator');
    } else if (!tab) {
      applyTabFromUrl('overview');
    }
    hasHydratedDashboardTabRef.current = true;
  }, [searchParams, virtualCardsEnabled]);

  // Keep Dashboard URL (?tab=...) & browser history synchronized with activeTab so Refresh stays
  // on the current tab and browser Back/Forward returns smoothly to previously viewed tabs.
  useEffect(() => {
    if (typeof window === 'undefined' || !hasHydratedDashboardTabRef.current) return;
    if (suppressDashboardTabHistoryRef.current) {
      suppressDashboardTabHistoryRef.current = false;
      return;
    }
    try {
      const url = new URL(window.location.href);
      const currentUrlTab = url.searchParams.get('tab') || 'overview';
      if (currentUrlTab !== activeTab) {
        const nextParams = new URLSearchParams();
        const inspectParam = url.searchParams.get('inspectUser');
        if (inspectParam) nextParams.set('inspectUser', inspectParam);
        if (activeTab !== 'overview') {
          nextParams.set('tab', activeTab);
        }
        const nextSearch = nextParams.toString();
        const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
        window.history.pushState(null, '', nextUrl);
      }
    } catch {
      // Ignore history errors in restricted browser contexts
    }
  }, [activeTab]);

  // Auth gate
  useEffect(() => {
    if (!authLoading && !token) {
      const fullPath =
        typeof window !== 'undefined'
          ? window.location.pathname + window.location.search
          : '/dashboard';
      router.replace(`/login?redirect=${encodeURIComponent(fullPath)}`);
    }
  }, [authLoading, token, router]);

  // Load Saved Payees from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('avora_saved_payees');
      if (stored) {
        setSavedPayees(JSON.parse(stored));
      } else {
        const defaults: SavedPayee[] = [
          { id: '1', name: 'Global Treasury Desk', identifier: 'treasury@avorabank.com', accountNumber: 'AVR-1000-0001' },
          { id: '2', name: 'Georgia Regional OTC Desk', identifier: 'tbilisi-desk@avorabank.com', accountNumber: 'AVR-2000-0002' },
        ];
        setSavedPayees(defaults);
        localStorage.setItem('avora_saved_payees', JSON.stringify(defaults));
      }
    } catch (e) {
      // ignore
    }
  }, []);

  // Load Saved Real Bank Accounts from localStorage for Withdrawals
  const loadSavedBankAccounts = () => {
    try {
      const stored = localStorage.getItem('avora_user_bank_accounts');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSavedBankAccounts(parsed);
          const def = parsed.find((a: any) => a.isDefault) || parsed[0];
          setSelectedBankAccountId(def.id);
          setWthBankName(def.bankName);
          setWthIban(def.iban || def.accountNumber);
          setWthSwift(def.swiftCode || def.routingNumber || '');
          return;
        }
      }
      const defaultAccounts: UserBankAccount[] = [
        {
          id: 'bank-1',
          bankName: 'JPMorgan Chase & Co.',
          accountHolder: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Alex Morgan' : 'Alex Morgan',
          accountNumber: '4829104829',
          accountType: 'Checking',
          currency: 'USD',
          payoutRail: 'LOCAL',
          routingNumber: '021000021',
          bankCountry: 'United States',
          nationality: 'United States',
          dateOfBirth: '1990-05-14',
          nickname: 'Primary US Checking',
          isDefault: true,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'bank-2',
          bankName: 'Barclays Bank UK',
          accountHolder: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Alex Morgan' : 'Alex Morgan',
          accountNumber: '38491029',
          iban: 'GB29BARC20041538491029',
          swiftCode: 'BARCGB22',
          accountType: 'Business',
          currency: 'GBP',
          payoutRail: 'SWIFT',
          bankCountry: 'United Kingdom',
          recipientEmail: user?.email || 'alex.morgan@treasury.co',
          nickname: 'London Treasury Wire',
          isDefault: false,
          createdAt: new Date().toISOString(),
        },
      ];
      setSavedBankAccounts(defaultAccounts);
      setSelectedBankAccountId(defaultAccounts[0].id);
      setWthBankName(defaultAccounts[0].bankName);
      setWthIban(defaultAccounts[0].accountNumber);
      setWthSwift(defaultAccounts[0].routingNumber || '');
      localStorage.setItem('avora_user_bank_accounts', JSON.stringify(defaultAccounts));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSavedBankAccounts();
  }, [user, activeTab, withdrawModalOpen]);

  useEffect(() => {
    if (!withdrawModalOpen) return;
    setWthError(null);
    setWthSuccess(null);

    const usdBal = parseFloat(wallet?.balances?.find((b) => b.currency === 'USD')?.availableBalance || '0') || 0;
    const usdtBal = parseFloat(wallet?.balances?.find((b) => b.currency === 'USDT')?.availableBalance || '0') || 0;

    if (usdBal <= 0 && usdtBal > 0) {
      setWthSource('USDT_WALLET_BAL');
      setWthType('MONTHLY_RETURNS');
      setWthCurrency('USDT');
    } else {
      setWthSource('USD_WALLET');
      setWthType('MONTHLY_RETURNS');
      setWthCurrency('USD');
    }

    if (packages.length > 0 && !wthPackageId) {
      const now = new Date();
      const firstMatured = packages.find(
        (p) => p.status === 'MATURED' || (p.status === 'ACTIVE' && p.lockInEnd && new Date(p.lockInEnd) <= now)
      );
      setWthPackageId((firstMatured || packages[0]).id);
    }

    // Fetch live Admin-controlled exchange rates & withdrawal pricing config
    api
      .get('/otc/rates')
      .then((res) => {
        if (res.data?.rates) {
          setWthFxRates((prev) => ({ ...prev, ...res.data.rates }));
        }
        if (res.data?.withdrawalConfig) {
          const cfg = res.data.withdrawalConfig;
          const bankFee = Number(cfg.bankWireFeePct ?? cfg.internationalFeePct ?? 5.0);
          setWthPricingConfig({
            feePct: Number(cfg.feePct || 0),
            bankWireFeePct: bankFee,
            internationalFeePct: bankFee,
            domesticFeePct: Number(cfg.domesticFeePct ?? bankFee ?? 5.0),
            cryptoFeePct: Math.max(2.0, Number(cfg.cryptoFeePct ?? 2.0) || 2.0),
            fxSpreadPct: Number(cfg.fxSpreadPct || 0),
            minAmountUsd: Number(cfg.minAmountUsd || 10),
            trc20Enabled: Boolean(cfg.trc20Enabled),
          });
        }
      })
      .catch(() => {});
  }, [withdrawModalOpen]);

  const syncCustomerNotifications = async () => {
    if (!token) return;
    if (isInspectMode && inspectUserId) return;
    try {
      const notifRes = await api.get('/wallet/notifications');
      const payload = notifRes.data?.data || notifRes.data;
      if (Array.isArray(payload?.notifications)) {
        const enriched = payload.notifications.map((n: any) => {
          let cat = n.category;
          const rawCat = String(cat || '').toUpperCase();
          const rawType = String(n.type || '').toUpperCase();
          const rawTitle = String(n.title || '').toUpperCase();
          const rawUrl = String(n.actionUrl || '').toLowerCase();
          if (rawCat === 'P2P' || rawType.startsWith('P2P') || rawTitle.includes('P2P') || rawUrl.includes('/p2p')) {
            cat = 'P2P';
          } else if (rawCat === 'SWAP' || rawType.startsWith('SWAP') || rawType === 'EXCHANGE_BUY' || rawType === 'EXCHANGE_SELL' || rawTitle.includes('SWAP') || rawUrl.includes('tab=swap')) {
            cat = 'SWAP';
          }
          return { ...n, category: cat };
        });
        setCustomerNotifications(enriched);
        const p2pCount = payload.summary?.p2pCount ?? enriched.filter((n: any) => n.category === 'P2P').length;
        const swapCount = payload.summary?.swapCount ?? enriched.filter((n: any) => n.category === 'SWAP').length;
        setNotifSummary({
          ...(payload.summary || notifSummary),
          p2pCount,
          swapCount,
        });
      } else if (payload?.summary) {
        setNotifSummary(payload.summary);
      }
    } catch {
      // non-blocking
    }
  };

  // Fetch Dashboard Data
  const fetchDashboardData = async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      if (isInspectMode && inspectUserId) {
        const res = await api.get(`/admin/users/${inspectUserId}/client-view`);
        const d = res.data?.data;
        if (d) {
          setInspectedUser(d.user || null);
          setWallet(d.wallet || null);
          setPackages(Array.isArray(d.packages) ? d.packages : []);
          setTransactions(Array.isArray(d.transactions) ? d.transactions : []);
          setWithdrawals(Array.isArray(d.withdrawals) ? d.withdrawals : []);
          setTickets(Array.isArray(d.tickets) ? d.tickets : []);
          setUserDeposits(Array.isArray(d.deposits) ? d.deposits : []);
          setStartupInvestments(Array.isArray(d.investments?.commitments) ? d.investments.commitments : []);
          setStartupSummary(d.investments?.summary || null);
          setTokenStatus(d.tokenStatus || null);
          if (Array.isArray(d.notifications?.notifications)) {
            setCustomerNotifications(d.notifications.notifications);
          } else {
            setCustomerNotifications([]);
          }
          if (d.notifications?.summary) {
            setNotifSummary(d.notifications.summary);
          }
        }
        return;
      }

      setInspectedUser(null);
      const [walletRes, pkgRes, txRes, wthRes, ticketRes, depRes, investRes, tokenRes, notifRes, fdErRes] = await Promise.all([
        api.get('/wallet').catch(() => ({ data: { wallet: null } })),
        api.get('/packages?limit=500').catch(() => ({ data: { packages: [] } })),
        api.get('/wallet/transactions?limit=500').catch(() => ({ data: { transactions: [] } })),
        api.get('/withdrawals?limit=500').catch(() => ({ data: { withdrawals: [] } })),
        api.get('/tickets?limit=500').catch(() => ({ data: { data: [] } })),
        api.get('/wallet/deposits?limit=500').catch(() => ({ data: { data: [] } })),
        api.get('/investments/dashboard').catch(() => ({ data: { commitments: [], summary: null } })),
        api.get('/token/my-status').catch(() => ({ data: { earlyAccess: null, testnetBalance: 0 } })),
        api.get('/wallet/notifications').catch(() => ({ data: { notifications: [], summary: null } })),
        api.get('/packages/early-redemptions').catch(() => ({ data: { data: [] } })),
      ]);
      const erList = fdErRes.data?.data || fdErRes.data?.requests || [];
      if (Array.isArray(erList)) setFdEarlyRedemptions(erList);

      const resolvedWallet = walletRes.data?.wallet || walletRes.data?.data;
      if (resolvedWallet) setWallet(resolvedWallet);

      const resolvedPackages = pkgRes.data?.packages || pkgRes.data?.data;
      if (Array.isArray(resolvedPackages)) setPackages(resolvedPackages);

      const resolvedTxs =
        txRes.data?.transactions ||
        txRes.data?.data?.transactions ||
        (Array.isArray(txRes.data?.data) ? txRes.data.data : null);
      if (Array.isArray(resolvedTxs)) setTransactions(resolvedTxs);

      const resolvedWths = wthRes.data?.withdrawals || wthRes.data?.data;
      if (Array.isArray(resolvedWths)) setWithdrawals(resolvedWths);

      if (ticketRes.data?.data && Array.isArray(ticketRes.data.data)) {
        setTickets(ticketRes.data.data);
      }

      if (depRes.data?.data && Array.isArray(depRes.data.data)) {
        setUserDeposits(depRes.data.data);
      }

      const resolvedInvest = investRes.data?.data || investRes.data;
      if (resolvedInvest?.commitments && Array.isArray(resolvedInvest.commitments)) {
        setStartupInvestments(resolvedInvest.commitments);
      }
      if (resolvedInvest?.summary) {
        setStartupSummary(resolvedInvest.summary);
      }
      const resolvedToken = tokenRes.data?.data || tokenRes.data;
      if (resolvedToken) {
        setTokenStatus(resolvedToken);
      }

      const notifPayload = notifRes.data?.data || notifRes.data;
      if (Array.isArray(notifPayload?.notifications)) {
        const enriched = notifPayload.notifications.map((n: any) => {
          let cat = n.category;
          const rawCat = String(cat || '').toUpperCase();
          const rawType = String(n.type || '').toUpperCase();
          const rawTitle = String(n.title || '').toUpperCase();
          const rawUrl = String(n.actionUrl || '').toLowerCase();
          if (rawCat === 'P2P' || rawType.startsWith('P2P') || rawTitle.includes('P2P') || rawUrl.includes('/p2p')) {
            cat = 'P2P';
          } else if (rawCat === 'SWAP' || rawType.startsWith('SWAP') || rawType === 'EXCHANGE_BUY' || rawType === 'EXCHANGE_SELL' || rawTitle.includes('SWAP') || rawUrl.includes('tab=swap')) {
            cat = 'SWAP';
          }
          return { ...n, category: cat };
        });
        setCustomerNotifications(enriched);
        const p2pCount = notifPayload.summary?.p2pCount ?? enriched.filter((n: any) => n.category === 'P2P').length;
        const swapCount = notifPayload.summary?.swapCount ?? enriched.filter((n: any) => n.category === 'SWAP').length;
        setNotifSummary({
          ...(notifPayload.summary || notifSummary),
          p2pCount,
          swapCount,
        });
      } else if (notifPayload?.summary) {
        setNotifSummary(notifPayload.summary);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('avora-notifications-refresh'));
      }

      // Synchronize latest user state (KYC approval, roles)
      refreshUser().catch(() => {});
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchDashboardData();
      const poll = setInterval(syncCustomerNotifications, 25000);
      const onBellSync = () => syncCustomerNotifications();
      const onBalanceSync = () => fetchDashboardData();
      window.addEventListener('avora-bell-read-sync', onBellSync);
      window.addEventListener(BALANCE_UPDATED_EVENT, onBalanceSync);
      return () => {
        clearInterval(poll);
        window.removeEventListener('avora-bell-read-sync', onBellSync);
        window.removeEventListener(BALANCE_UPDATED_EVENT, onBalanceSync);
      };
    }
  }, [token, inspectUserId, user?.role]);

  const navigateFromNotification = (actionUrl?: string) => {
    if (!actionUrl) {
      setActiveTab('notifications');
      return;
    }
    if (/^\/(admin|administrator)(\b|\/|\?|$)/i.test(actionUrl)) {
      const qsIdx = actionUrl.indexOf('?');
      const qs = qsIdx >= 0 ? actionUrl.slice(qsIdx) : '';
      const isAdminOrStaff = Boolean(user && (user.role === 'ADMIN' || user.role === 'STAFF'));
      if (isAdminOrStaff) {
        router.push(`${ADMIN_PORTAL_PATH}${qs}`);
      } else {
        setActiveTab('notifications');
      }
      return;
    }
    if (!actionUrl.startsWith('/dashboard')) {
      router.push(actionUrl);
      return;
    }
    const queryIdx = actionUrl.indexOf('?');
    if (queryIdx !== -1) {
      const qs = new URLSearchParams(actionUrl.slice(queryIdx + 1));
      const tab = qs.get('tab');
      if (tab === 'withdraw') {
        setWithdrawModalOpen(true);
        return;
      }
      if (
        tab === 'overview' ||
        tab === 'notifications' ||
        tab === 'packages' ||
        tab === 'card' ||
        tab === 'transactions' ||
        tab === 'withdrawals' ||
        tab === 'transfers' ||
        tab === 'support' ||
        tab === 'security' ||
        tab === 'swap' ||
        tab === 'bank_details'
      ) {
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    setActiveTab('overview');
  };

  const handleMarkNotificationRead = async (
    item: CustomerNotificationItem,
    navigate = true
  ) => {
    if (!item.isRead) {
      setCustomerNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setNotifSummary((prev) => ({
        ...prev,
        unreadCount: Math.max(0, prev.unreadCount - 1),
      }));
      api
        .post('/wallet/notifications/read', { notificationIds: [item.id] })
        .then(() => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('avora-notifications-refresh'));
          }
        })
        .catch(() => {});
    }
    if (navigate) {
      navigateFromNotification(item.actionUrl);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setCustomerNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setNotifSummary((prev) => ({ ...prev, unreadCount: 0 }));
    try {
      await api.post('/wallet/notifications/read', { markAll: true });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('avora-notifications-refresh'));
      }
    } catch {
      // ignore
    }
  };

  const handleCopyAccount = () => {
    navigator.clipboard.writeText(userAccountNumber);
    setAccountCopied(true);
    setTimeout(() => setAccountCopied(false), 2000);
  };

  // ---------------------------------------------------------------------------
  // P2P Recipient Lookup
  // ---------------------------------------------------------------------------
  const handleLookupRecipient = async () => {
    if (!p2pRecipientInput.trim()) return;
    setP2PLookupLoading(true);
    setP2PError(null);
    setP2PPreview(null);
    try {
      const res = await api.post('/p2p/lookup', { identifier: p2pRecipientInput.trim() });
      if (res.data.success && res.data.recipient) {
        setP2PPreview(res.data.recipient);
      }
    } catch (err: any) {
      setP2PError(err.response?.data?.message || err.message || 'Lookup failed');
    } finally {
      setP2PLookupLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Execute P2P Transfer
  // ---------------------------------------------------------------------------
  const handleExecuteP2PTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p2pPreview) return;
    setP2PTransferLoading(true);
    setP2PError(null);
    setP2PSuccess(null);

    try {
      const res = await api.post('/p2p/transfer', {
        recipientIdentifier: p2pRecipientInput.trim(),
        amount: parseFloat(p2pAmount),
        currency: p2pCurrency,
        notes: p2pNotes || undefined,
        twoFactorCode: p2p2FACode || undefined,
      });

      if (res.data.success) {
        setP2PSuccess(`Successfully transferred ${p2pAmount} ${p2pCurrency} to ${p2pPreview.fullName} (${p2pPreview.emailMasked})!`);
        
        // Save payee if selected
        if (savePayeeCheck && !savedPayees.some((p) => p.identifier === p2pRecipientInput.trim())) {
          const updated = [
            ...savedPayees,
            {
              id: Date.now().toString(),
              name: p2pPreview.fullName,
              identifier: p2pRecipientInput.trim(),
              accountNumber: p2pPreview.accountNumber,
            },
          ];
          setSavedPayees(updated);
          localStorage.setItem('avora_saved_payees', JSON.stringify(updated));
        }

        setP2PAmount('');
        setP2PNotes('');
        setP2P2FACode('');
        setP2PPreview(null);
        setP2PRecipientInput('');
        fetchDashboardData();
        notifyBalanceUpdated();
        refreshUser();
      }
    } catch (err: any) {
      setP2PError(err.response?.data?.message || err.message || 'Transfer failed');
    } finally {
      setP2PTransferLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Handle Support Ticket Submit
  // ---------------------------------------------------------------------------
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketLoading(true);
    try {
      const res = await api.post('/tickets', {
        category: newTicketType,
        priority: 'MEDIUM',
        subject: newTicketSubject,
        message: newTicketMessage,
      });

      const createdTicket = res.data?.data;
      const newT: SupportTicket = createdTicket || {
        id: `t-${Date.now()}`,
        type: newTicketType,
        subject: newTicketSubject,
        message: newTicketMessage,
        status: 'OPEN',
        createdAt: new Date().toISOString(),
      };
      setTickets([newT, ...tickets]);
      setTicketSuccess(res.data?.message || 'Support ticket raised successfully. A desk specialist has been assigned.');
      setTimeout(() => {
        setTicketModalOpen(false);
        setTicketSuccess(null);
        setNewTicketSubject('');
        setNewTicketMessage('');
      }, 1800);
    } catch (e: any) {
      alert(e.response?.data?.message || 'Error submitting ticket');
    } finally {
      setTicketLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Handle Deposit Submission
  // ---------------------------------------------------------------------------
  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepositLoading(true);
    setDepositError(null);
    setDepositSuccess(null);

    try {
      const res = await api.post('/wallet/deposit', {
        amount: parseFloat(depositAmount),
        currency: depositCurrency,
        depositMethod,
        txHashOrRef: depositTxHash,
      });

      if (res.data.success) {
        setDepositSuccess(
          res.data.message || 'Deposit request submitted successfully! Awaiting verification.'
        );
        setDepositAmount('');
        setDepositTxHash('');
        fetchDashboardData();
        notifyBalanceUpdated();
      }
    } catch (err: any) {
      setDepositError(err.response?.data?.message || err.message || 'Deposit submission failed');
    } finally {
      setDepositLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Handle Withdrawal Submission
  // ---------------------------------------------------------------------------
  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWthError(null);
    setWthSuccess(null);

    const effectiveType: 'MONTHLY_RETURNS' | 'PRINCIPAL_RELEASE' =
      wthSource === 'FD_PRINCIPAL' ? 'PRINCIPAL_RELEASE' : 'MONTHLY_RETURNS';
    const effectiveCurrency = wthSource === 'USDT_WALLET_BAL' ? 'USDT' : 'USD';
    const parsedAmount = parseFloat(wthAmount);
    const minWthLimit = wthPricingConfig.minAmountUsd || 10;

    if (isNaN(parsedAmount) || parsedAmount < minWthLimit) {
      setWthError(`Minimum withdrawal amount is $${minWthLimit.toFixed(2)} ${effectiveCurrency}.`);
      return;
    }

    if (wthSource === 'FD_PRINCIPAL') {
      if (packages.length === 0) {
        setWthError(
          'You do not have any FD Investment Packages on record. Please select "Available USD Wallet" or "Available USDT Wallet" above to withdraw your balance.'
        );
        return;
      }
      if (!wthPackageId) {
        setWthError('Please select the matured FD package you want to release and withdraw.');
        return;
      }
    }

    const usdBal = parseFloat(wallet?.balances?.find((b) => b.currency === 'USD')?.availableBalance || '0') || 0;
    const usdtBal = parseFloat(wallet?.balances?.find((b) => b.currency === 'USDT')?.availableBalance || '0') || 0;
    const sourceAvail = wthSource === 'USDT_WALLET_BAL' ? usdtBal : usdBal;

    if (wthSource !== 'FD_PRINCIPAL' && parsedAmount > sourceAvail) {
      const label = wthSource === 'USDT_WALLET_BAL' ? 'Available USDT Wallet' : 'Available USD Wallet';
      const fmtReq = `${effectiveCurrency === 'USD' ? '$' : ''}${parsedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${effectiveCurrency}`;
      const fmtAvail = `${effectiveCurrency === 'USD' ? '$' : ''}${sourceAvail.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${effectiveCurrency}`;
      setWthError(`Requested amount (${fmtReq}) exceeds your ${label} balance (${fmtAvail}).`);
      return;
    }

    const sourceBalanceLabel =
      wthSource === 'USDT_WALLET_BAL'
        ? 'Available USDT Wallet'
        : wthSource === 'FD_PRINCIPAL'
        ? 'Matured FD Package Principal'
        : 'Available USD Wallet';

    let payoutDetails: any = {
      sourceBalance: wthSource,
      sourceBalanceLabel,
    };

    if (wthMethod === 'USDT_WALLET') {
      const trimmedAddr = wthWalletAddress.trim();
      if (!trimmedAddr) {
        setWthError('Please enter your destination BEP20 USDT wallet address.');
        return;
      }

      if (trimmedAddr.startsWith('T')) {
        setWthError(
          'TRON (TRC20) network is disabled due to high network gas fees. Please enter a valid BEP20 (BNB Smart Chain) 0x address.'
        );
        return;
      }
      if (!/^0x[a-fA-F0-9]{40}$/.test(trimmedAddr)) {
        setWthError(
          'Invalid BEP20 wallet address. BNB Smart Chain (BEP20) addresses must start with "0x" and be 42 hexadecimal characters long.'
        );
        return;
      }

      const cryptoFee = wthPricingConfig.cryptoFeePct || 0;
      payoutDetails = {
        ...payoutDetails,
        address: trimmedAddr,
        network: 'BEP20',
        networkLabel: 'BNB Smart Chain (BEP20)',
        payoutCurrency: 'USDT',
        withdrawalRail: 'USDT_BLOCKCHAIN',
        withdrawalFeePct: cryptoFee,
      };
    } else if (wthMethod === 'BANK_TRANSFER') {
      if (!wthBankName.trim() || !wthIban.trim() || !wthSwift.trim()) {
        setWthError('Please complete Bank Name, IBAN / Account Number, and SWIFT / Routing details.');
        return;
      }

      const activeFee =
        wthBankRail === 'DOMESTIC_LOCAL'
          ? wthPricingConfig.domesticFeePct
          : wthPricingConfig.internationalFeePct;

      const targetCur = (wthPayoutCurrency || 'USD').toUpperCase();
      const benchmarkFx = targetCur === 'USD' || targetCur === 'USDT' ? 1 : wthFxRates[targetCur] || 1;
      const effectiveFx =
        targetCur === effectiveCurrency
          ? 1
          : benchmarkFx * Math.max(0, 1 - (wthPricingConfig.fxSpreadPct || 0) / 100);
      const netSource = Math.max(0, parsedAmount * (1 - (activeFee || 0) / 100));
      const estLocalPayout = (netSource * effectiveFx).toFixed(2);

      payoutDetails = {
        ...payoutDetails,
        bankName: wthBankName.trim(),
        iban: wthIban.trim(),
        swift: wthSwift.trim(),
        payoutCurrency: targetCur,
        estimatedPayoutAmount: estLocalPayout,
        withdrawalRail: wthBankRail,
        isDomestic: wthBankRail === 'DOMESTIC_LOCAL',
        withdrawalFeePct: activeFee,
        accountHolder: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : undefined,
      };

      // Save new bank account to linked accounts for future 1-click withdrawals
      if (saveBankOnWithdraw && wthBankName && wthIban) {
        try {
          const stored = localStorage.getItem('avora_user_bank_accounts');
          const existingList: UserBankAccount[] = stored ? JSON.parse(stored) : [];
          const alreadyExists = existingList.some(
            (b) => b.bankName.toLowerCase() === wthBankName.toLowerCase() && (b.accountNumber === wthIban || b.iban === wthIban)
          );
          if (!alreadyExists) {
            const newAcc: UserBankAccount = {
              id: `bank-${Date.now()}`,
              bankName: wthBankName,
              accountHolder: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Beneficiary' : 'Beneficiary',
              accountNumber: wthIban,
              iban: wthIban,
              swiftCode: wthSwift,
              routingNumber: wthSwift.length === 9 ? wthSwift : undefined,
              accountType: 'Checking',
              currency: targetCur || effectiveCurrency || 'USD',
              payoutRail: wthSwift.length === 9 ? 'LOCAL' : 'SWIFT',
              bankCountry: 'United States',
              nickname: `${wthBankName} (${targetCur || effectiveCurrency})`,
              isDefault: existingList.length === 0,
              createdAt: new Date().toISOString(),
            };
            const updated = [newAcc, ...existingList];
            localStorage.setItem('avora_user_bank_accounts', JSON.stringify(updated));
            setSavedBankAccounts(updated);
          }
        } catch {
          // ignore
        }
      }
    }

    setWthLoading(true);
    try {
      const res = await api.post('/withdrawals', {
        withdrawalType: effectiveType,
        packageId: effectiveType === 'PRINCIPAL_RELEASE' ? wthPackageId : undefined,
        amount: parsedAmount,
        currency: effectiveCurrency,
        payoutMethod: wthMethod,
        payoutDetails,
        twoFactorCode: wth2FACode || undefined,
      });

      if (res.data.success) {
        const railDesc =
          wthMethod === 'USDT_WALLET'
            ? `USDT (${wthCryptoNetwork})`
            : 'Bank Wire (SWIFT / SEPA)';
        setWthSuccess(
          `Withdrawal request queued for ${effectiveCurrency === 'USD' ? '$' : ''}${parsedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${effectiveCurrency} from ${sourceBalanceLabel} via ${railDesc}. Settlements follow the 15-day window.`
        );
        setWthAmount('');
        setWthWalletAddress('');
        setWth2FACode('');
        fetchDashboardData();
        notifyBalanceUpdated();
        refreshUser();
      }
    } catch (err: any) {
      setWthError(err.response?.data?.message || err.message || 'Withdrawal submission failed');
    } finally {
      setWthLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 2FA Setup Helpers
  // ---------------------------------------------------------------------------
  const handleStart2FASetup = async () => {
    setTwoFactorError(null);
    setTwoFactorSuccess(null);
    setTwoFactorInputCode('');
    try {
      const res = await api.post('/auth/2fa/generate');
      if (res.data.success) {
        setQrCodeData({
          secret: res.data.secret,
          qrCodeUrl: res.data.qrCodeUrl,
        });
        setTwoFactorModalOpen(true);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to initialize 2FA');
    }
  };

  const handleConfirm2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFactorLoading(true);
    setTwoFactorError(null);
    setTwoFactorSuccess(null);

    try {
      const res = await api.post('/auth/2fa/enable', { code: twoFactorInputCode });
      if (res.data.success) {
        setTwoFactorSuccess('Two-Factor Authentication is now enabled on your account!');
        refreshUser();
        setTimeout(() => {
          setTwoFactorModalOpen(false);
          setQrCodeData(null);
        }, 1500);
      }
    } catch (err: any) {
      setTwoFactorError(err.response?.data?.message || 'Invalid 2FA code. Please verify the code in your authenticator app.');
    } finally {
      setTwoFactorLoading(false);
    }
  };

  // Balances
  const usdBalance = wallet?.balances?.find((b) => b.currency === 'USD')?.availableBalance || '0.00';
  const usdtBalance = wallet?.balances?.find((b) => b.currency === 'USDT')?.availableBalance || '0.00';
  const usdcBalance = wallet?.balances?.find((b) => b.currency === 'USDC')?.availableBalance || '0.00';
  const btcBalance = wallet?.balances?.find((b) => b.currency === 'BTC')?.availableBalance || '0.000000';
  const ethBalance = wallet?.balances?.find((b) => b.currency === 'ETH')?.availableBalance || '0.000000';
  const activeFdSum = packages
    .filter((p) => p.status === 'ACTIVE')
    .reduce((sum, p) => sum + (parseFloat(p.amount || '0') || 0), 0);
  const lockedPrincipal =
    packages.length > 0
      ? activeFdSum.toFixed(2)
      : (wallet as any)?.activeFdPrincipalUsd || (wallet as any)?.summary?.lockedPrincipal || '0.00';
  const returnsPaid = wallet?.totalReturnsPaidUsd || '0.00';
  const pendingWth = wallet?.totalPendingWithdrawalsUsd || '0.00';
  const earningsSummary = wallet?.earningsSummary || null;
  const totalCumulativeEarnings = earningsSummary?.totalCumulativeEarningsUsd || returnsPaid;

  const availUsdNum = parseFloat(usdBalance || '0') || 0;
  const availUsdtNum = parseFloat(usdtBalance || '0') || 0;
  const maturedPackagesList = packages.filter(
    (p) =>
      p.status === 'MATURED' ||
      (p.status === 'ACTIVE' &&
        (p.daysRemaining === 0 || (p.lockInEnd && new Date(p.lockInEnd) <= new Date())))
  );
  const selectedWthPackage = packages.find((p) => p.id === wthPackageId) || null;
  const wthSelectedCurrency = wthSource === 'USDT_WALLET_BAL' ? 'USDT' : 'USD';
  const wthSelectedPackageMatured = Boolean(
    selectedWthPackage &&
      (selectedWthPackage.status === 'MATURED' ||
        (selectedWthPackage.status === 'ACTIVE' &&
          (selectedWthPackage.daysRemaining === 0 ||
            (selectedWthPackage.lockInEnd && new Date(selectedWthPackage.lockInEnd) <= new Date()))))
  );
  const wthSelectedAvailableNum =
    wthSource === 'USDT_WALLET_BAL'
      ? availUsdtNum
      : wthSource === 'FD_PRINCIPAL'
      ? selectedWthPackage
        ? wthSelectedPackageMatured
          ? selectedWthPackage.status === 'MATURED'
            ? availUsdNum
            : parseFloat(selectedWthPackage.amount || '0')
          : 0
        : maturedPackagesList.reduce(
            (sum, p) => sum + (p.status === 'ACTIVE' ? parseFloat(p.amount || '0') : 0),
            0
          )
      : availUsdNum;

  const txDateFilter = useDateRangeFilter(transactions, (tx) => tx.createdAt);
  const wthDateFilter = useDateRangeFilter(withdrawals, (w) => w.createdAt);

  // Filtered Transactions
  const filteredTransactions = txDateFilter.filteredItems.filter((tx) => {
    if (txTypeFilter === 'ALL_EARNINGS') {
      const isEarning = [
        'MONTHLY_RETURN',
        'INVESTMENT_DISTRIBUTION',
        'INVESTMENT_PROFIT_SHARE',
        'P2P_TRANSFER_IN',
        'OTC_TRADE',
        'COMMISSION',
        'PRINCIPAL_RELEASE',
      ].includes(tx.type);
      if (!isEarning) return false;
    } else if (txTypeFilter && tx.type !== txTypeFilter) {
      return false;
    }
    if (txCurrencyFilter && tx.currency !== txCurrencyFilter) return false;
    if (txSearch) {
      const q = txSearch.toLowerCase();
      return (
        tx.transactionCode.toLowerCase().includes(q) ||
        (tx.settlementReference && tx.settlementReference.toLowerCase().includes(q)) ||
        (tx.notes && tx.notes.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredNotifications = customerNotifications.filter((item) => {
    if (notifCategoryFilter === 'UNREAD' && item.isRead) return false;
    if (
      notifCategoryFilter !== 'ALL' &&
      notifCategoryFilter !== 'UNREAD' &&
      item.category !== notifCategoryFilter
    ) {
      return false;
    }
    if (notifSearch.trim()) {
      const q = notifSearch.trim().toLowerCase();
      const hay = `${item.title} ${item.message} ${item.referenceCode || ''} ${item.status || ''} ${item.amount || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredWithdrawals = wthDateFilter.filteredItems.filter((w) => {
    if (!wthSearch.trim()) return true;
    const q = wthSearch.trim().toLowerCase();
    const hay = `${w.requestCode || ''} ${w.currency || ''} ${w.payoutMethod || ''} ${w.status || ''} ${w.settlementReference || ''} ${w.payoutDetails || ''} ${w.packageCode || ''}`.toLowerCase();
    return hay.includes(q);
  });

  const filteredDashboardPackages = packages.filter((pkg) => {
    if (!pkgSearch.trim()) return true;
    const q = pkgSearch.trim().toLowerCase();
    const hay = `${pkg.packageCode || ''} ${pkg.status || ''} ${(pkg as any).depositMethod || ''} ${pkg.currency || ''} ${pkg.amount || ''}`.toLowerCase();
    return hay.includes(q);
  });

  const txPagination = usePagination(filteredTransactions, 50);
  const wthPagination = usePagination(filteredWithdrawals, 50);
  const notifPagination = usePagination(filteredNotifications, 50);

  const handleExportStatementCsv = () => {
    exportToCsv(
      `AvoraBank-Statement-${txDateFilter.startDate || 'all'}-to-${txDateFilter.endDate || 'now'}`,
      filteredTransactions,
      [
        { label: 'Transaction Code', key: 'transactionCode' },
        { label: 'Date', format: (t) => new Date(t.createdAt).toISOString().split('T')[0] },
        { label: 'Time', format: (t) => new Date(t.createdAt).toLocaleTimeString() },
        { label: 'Type', key: 'type' },
        { label: 'Amount', format: (t) => parseFloat(t.amount || '0').toFixed(2) },
        { label: 'Currency', key: 'currency' },
        { label: 'Status', key: 'status' },
        { label: 'Balance Before', format: (t) => parseFloat(t.balanceBefore || '0').toFixed(2) },
        { label: 'Balance After', format: (t) => parseFloat(t.balanceAfter || '0').toFixed(2) },
        { label: 'Reference', key: 'settlementReference' },
        { label: 'Notes', key: 'notes' },
      ]
    );
  };

  const handleExportStatementJson = () => {
    exportToJson(
      `AvoraBank-Statement-${txDateFilter.startDate || 'all'}-to-${txDateFilter.endDate || 'now'}`,
      filteredTransactions
    );
  };

  const handlePrintStatementPdf = () => {
    printReportTable({
      title: 'Avora Bank Account Statement & Financial Ledger',
      subtitle: `Account Holder: ${user?.firstName || ''} ${user?.lastName || ''} (${user?.email || ''})`,
      dateRangeText: txDateFilter.dateRangeText,
      columns: [
        { label: 'Date & Time', format: (t) => new Date(t.createdAt).toLocaleString() },
        { label: 'Transaction Code', key: 'transactionCode' },
        { label: 'Type', key: 'type' },
        { label: 'Amount', format: (t) => `${parseFloat(t.amount || '0').toFixed(2)} ${t.currency}` },
        { label: 'Balance After', format: (t) => `${parseFloat(t.balanceAfter || '0').toFixed(2)} ${t.currency}` },
        { label: 'Status', key: 'status' },
      ],
      rows: filteredTransactions,
    });
  };

  const handleExportUserWithdrawalsCsv = () => {
    exportToCsv(
      `AvoraBank-Withdrawals-${wthDateFilter.startDate || 'all'}-to-${wthDateFilter.endDate || 'now'}`,
      filteredWithdrawals,
      [
        { label: 'Request Code', key: 'requestCode' },
        { label: 'Date', format: (w) => new Date(w.createdAt).toISOString() },
        { label: 'Status', key: 'status' },
        { label: 'Amount', format: (w) => `${parseFloat(w.amount || '0').toFixed(2)} ${w.currency}` },
        { label: 'Method', key: 'payoutMethod' },
        { label: 'Destination / Reference', key: 'settlementReference' },
      ]
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors pb-20">
      
      {/* ADMIN CLIENT VIEW INSPECTION BANNER */}
      {isInspectMode && (
        <div className="bg-blue-600 text-white border-b border-blue-500 px-4 py-3 sm:px-6 shadow-md">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 text-xs sm:text-sm">
              <Eye className="w-5 h-5 shrink-0 mt-0.5 sm:mt-0 text-blue-100" />
              <div>
                <span className="font-black">Admin Client View (Support Inspection): </span>
                <span>
                  Viewing exact portal state for{' '}
                  <strong>
                    {viewedUser?.firstName || viewedUser?.lastName
                      ? `${viewedUser?.firstName || ''} ${viewedUser?.lastName || ''}`.trim()
                      : viewedUser?.email || 'Loading customer...'}
                  </strong>
                  {viewedUser?.email ? ` (${viewedUser.email})` : ''}
                </span>
                {viewedUser?.status && viewedUser.status !== 'ACTIVE' && (
                  <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase">
                    Status: {viewedUser.status}
                  </span>
                )}
                {viewedUser?.p2pBlocked && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-900 text-white uppercase">
                    P2P Banned
                  </span>
                )}
                {viewedUser?.withdrawalLockedUntil && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-900 text-amber-100 uppercase">
                    Withdrawals Frozen
                  </span>
                )}
              </div>
            </div>
            <Link
              href={`${ADMIN_PORTAL_PATH}?tab=users`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 font-black text-xs shrink-0 self-start sm:self-auto shadow-sm transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Admin Users</span>
            </Link>
          </div>
        </div>
      )}

      {/* 24-HOUR SECURITY COOLDOWN BANNER */}
      {(viewedUser?.isWithdrawalLocked || (isInspectMode && Boolean(viewedUser?.withdrawalLockedUntil))) && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-3 sm:px-6">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0" />
              <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                <span className="font-bold">Security Protection Active: </span>
                Outbound withdrawals and P2P transfers are temporarily locked for 24 hours following a credential update. Your existing assets and package earnings remain completely secure.
              </div>
            </div>
            <div className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200">
              Account Shield Active
            </div>
          </div>


        </div>
      )}

      {/* DASHBOARD HEADER */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  {isInspectMode
                    ? `Client View: ${viewedUser?.firstName || ''} ${viewedUser?.lastName || ''}`.trim() || 'Client Account'
                    : `Welcome back, ${viewedUser?.firstName || 'Private Client'}`}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-900 text-white dark:bg-emerald-950 dark:text-emerald-300">
                  {viewedUser?.role}
                </span>
                {viewedUser?.twoFactorEnabled ? (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    2FA Verified
                  </span>
                ) : (
                  <button
                    onClick={() => !isInspectMode && handleStart2FASetup()}
                    disabled={isInspectMode}
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 hover:bg-amber-200 transition-colors disabled:opacity-75"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    {isInspectMode ? '2FA Disabled' : 'Enable 2FA'}
                  </button>
                )}

                {/* KYC Identity Verification Badge across all 7 Compliance Statuses */}
                {viewedUser?.kycStatus === 'APPROVED' ? (
                  <button
                    type="button"
                    onClick={() => !isInspectMode && setKycModalOpen(true)}
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-200 dark:hover:bg-emerald-900 transition-colors cursor-pointer"
                    title="Click to view KYC verification status"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    KYC Approved
                  </button>
                ) : viewedUser?.kycStatus === 'PENDING' || viewedUser?.kycStatus === 'UNDER_REVIEW' ? (
                  <button
                    type="button"
                    onClick={() => !isInspectMode && setKycModalOpen(true)}
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 hover:bg-amber-200 transition-colors cursor-pointer"
                    title="Verification undergoing compliance review"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {viewedUser?.kycStatus === 'UNDER_REVIEW' ? 'KYC Under Review' : 'KYC Pending Review'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => !isInspectMode && setKycModalOpen(true)}
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 hover:bg-rose-200 transition-colors cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    {isInspectMode
                      ? `KYC: ${viewedUser?.kycStatusLabel || viewedUser?.kycStatus || 'NOT_STARTED'}`
                      : viewedUser?.kycStatus === 'ADDITIONAL_INFO_REQUIRED'
                      ? 'KYC: Action Required'
                      : viewedUser?.kycStatus === 'EXPIRED'
                      ? 'KYC Expired — Re-verify'
                      : viewedUser?.kycStatus === 'REJECTED'
                      ? 'KYC Rejected — Re-submit'
                      : 'Complete KYC Verification'}
                  </button>
                )}

                {!isInspectMode && (
                  <button
                    type="button"
                    disabled={togglingP2pAvailability}
                    onClick={async () => {
                      if (togglingP2pAvailability) return;
                      setTogglingP2pAvailability(true);
                      try {
                        await updateAvailability(user?.isAvailable === false);
                      } finally {
                        setTogglingP2pAvailability(false);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                      user?.isAvailable === false
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-500'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                    title="P2P Marketplace Online / Offline toggle (independent of your physical OTC Counter Open/Closed status)."
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        user?.isAvailable === false ? 'bg-slate-400' : 'bg-emerald-500 animate-pulse'
                      }`}
                    />
                    <span>
                      {togglingP2pAvailability
                        ? 'Updating...'
                        : user?.isAvailable === false
                        ? 'P2P Offline (Go Online)'
                        : 'P2P Online (Mark Offline)'}
                    </span>
                  </button>
                )}
              </div>

              {/* ACCOUNT NUMBER WITH COPY BUTTON */}
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 pt-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-400">Avora Account Number:</span>
                  <button
                    onClick={handleCopyAccount}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    title="Click to copy account number"
                  >
                    <span>{userAccountNumber}</span>
                    {accountCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
                <span>•</span>
                <span className="truncate max-w-full">{viewedUser?.email}</span>
              </div>
            </div>

            {/* Executive Action Bar */}
            <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
              {isFeatureEnabled('DEPOSITS') && (
                <button
                  onClick={() => setDepositModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
                >
                  <ArrowDownLeft className="w-4 h-4 shrink-0" />
                  Deposit Funds
                </button>
              )}

              {/* Clean Send Option (Opens Choose a Method: International vs Avora User) */}
              {(isFeatureEnabled('REMITTANCE') || isFeatureEnabled('INTERNAL_P2P_TRANSFER')) && (
                <button
                  onClick={() => setSendMethodModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 text-white shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  title="Send money internationally or to another Avora Bank account"
                >
                  <Send className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
                  <span>Send Money</span>
                </button>
              )}

              {isFeatureEnabled('INTERNAL_P2P_TRANSFER') && (
                <button
                  onClick={() => {
                    setQrModalTab('RECEIVE');
                    setQrModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  title="View your personal Avora Account Number & QR Code"
                >
                  <QrCode className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>Receive / QR</span>
                </button>
              )}

              {isFeatureEnabled('WITHDRAWALS') && (
                <button
                  onClick={() => setWithdrawModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-sm inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
                >
                  <ArrowUpRight className="w-4 h-4 text-slate-500 shrink-0" />
                  Withdraw
                </button>
              )}

              {isFeatureEnabled('INSTANT_SWAP') && (
                <button
                  onClick={() => {
                    setActiveTab('swap');
                    scrollPageToTop('auto');
                  }}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>Instant Swap</span>
                </button>
              )}

              {isFeatureEnabled('REMITTANCE') && (
                <Link
                  href="/transfer"
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-sm inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
                >
                  <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Global Remittance</span>
                </Link>
              )}

              <button
                onClick={() => setActiveTab('bank_details')}
                className="px-4 py-2.5 rounded-xl font-bold text-xs bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                title="Manage your linked bank accounts and withdrawal settlement rails"
              >
                <Landmark className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Bank Details</span>
              </button>
            </div>
          </div>

          {/* Compliance Onboarding & KYC Access Restriction Notice */}
          {!isInspectMode && viewedUser && (viewedUser.emailVerified === false || viewedUser.kycStatus !== 'APPROVED') && (
            <div className="mt-5 p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <div className="font-black text-amber-900 dark:text-amber-200 uppercase tracking-wider">
                    {viewedUser.emailVerified === false
                      ? 'Email Verification & KYC Required for Full Financial Access'
                      : `KYC Access Restriction — ${viewedUser.kycStatusLabel || viewedUser.kycStatus || 'Verification Needed'}`}
                  </div>
                  <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                    {viewedUser.emailVerified === false
                      ? 'Please verify your email address and complete KYC identity verification. P2P trading, transfers, deposits, withdrawals, and financial services are restricted until verified.'
                      : viewedUser.kycStatus === 'PENDING' || viewedUser.kycStatus === 'UNDER_REVIEW'
                      ? 'Your KYC documents are currently under review by Compliance. Restricted financial features will unlock once approved.'
                      : viewedUser.kycNotes
                      ? `Compliance Note: ${viewedUser.kycNotes}`
                      : 'Registered accounts have limited access until identity verification (KYC) is approved by Administration. Upload documents or submit via avorabank@gmail.com.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {viewedUser.emailVerified === false && (
                  <Link
                    href={`/verify-email?email=${encodeURIComponent(viewedUser.email)}&autosend=1`}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-xs"
                  >
                    Verify Email
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setKycModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  {viewedUser.kycStatus === 'PENDING' || viewedUser.kycStatus === 'UNDER_REVIEW'
                    ? 'View KYC Status'
                    : 'Complete KYC Verification'}
                </button>
              </div>
            </div>
          )}



          {/* Navigation Tabs with Smooth Horizontal Scroll & Indicator Arrows */}
          <div className="relative mt-7">
            {canScrollLeft && (
              <button
                type="button"
                onClick={() => scrollTabs('left')}
                className="absolute left-0 top-1/2 -translate-y-1/2 z-10 p-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:scale-105 transition-all cursor-pointer"
                title="Scroll left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <div
              ref={tabsContainerRef}
              onScroll={checkTabScroll}
              className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-px scrollbar-none scroll-smooth pr-14 sm:pr-16"
            >
              {[
                { key: 'overview', label: 'Overview', icon: Wallet },
                { key: 'notifications', label: 'Notifications', icon: Bell, badgeCount: notifSummary.unreadCount },
                ...(isFeatureEnabled('INSTANT_SWAP') ? [{ key: 'swap', label: 'Instant Swap & FX', icon: ArrowLeftRight }] : []),
                ...(isFeatureEnabled('INTERNAL_P2P_TRANSFER') ? [{ key: 'transfers', label: 'Account & QR Transfers', icon: QrCode }] : []),
                { key: 'bank_details', label: 'Bank Details', icon: Landmark },
                { key: 'operator', label: 'Operator Hub (OTC & P2P)', icon: Building },
                ...(virtualCardsEnabled && isFeatureEnabled('VIRTUAL_CARDS') ? [{ key: 'card', label: 'Virtual Cards', icon: CreditCard }] : []),
                ...(isFeatureEnabled('INVESTMENT_PRODUCTS') || packages.length > 0 || startupInvestments.length > 0
                  ? [{ key: 'packages', label: `Investments (${packages.length + startupInvestments.length + (tokenStatus?.earlyAccess?.registeredInterest ? 1 : 0)})`, icon: Package }]
                  : []),
                ...(isFeatureEnabled('PORTFOLIO_FEATURES')
                  ? [
                      {
                        key: 'earnings',
                        label: 'Earnings & Gains',
                        icon: TrendingUp,
                        badgeCount: earningsSummary?.fdYieldsCount || 0,
                      },
                    ]
                  : []),
                ...(isFeatureEnabled('WITHDRAWALS') || withdrawals.length > 0
                  ? [{ key: 'withdrawals', label: `Withdrawals (${withdrawals.length})`, icon: ArrowUpRight }]
                  : []),
                { key: 'transactions', label: 'Ledger Audit', icon: Clock },
                { key: 'security', label: 'Security', icon: ShieldCheck },
                { key: 'support', label: `Inquiries & Chat (${tickets.length})`, icon: MessageSquare },
              ].map((tab: any) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key || (tab.key === 'transfers' && (activeTab as string) === 'p2p');
                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key as any)}
                    className={`flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                        : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                    {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                        {tab.badgeCount > 99 ? '99+' : tab.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollTabs('right')}
                className="absolute right-0 top-1/2 -translate-y-1/2 z-10 p-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:scale-105 transition-all cursor-pointer"
                title="Scroll right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 sm:pb-12 space-y-6 sm:space-y-8">

        {/* DUAL OPERATOR HUB TAB (A. OTC COUNTER DASHBOARD + B. P2P MARKETPLACE DASHBOARD) */}
        {activeTab === 'operator' && (
          <div className="py-2 animate-in fade-in duration-300">
            <OperatorDualDashboard mode="BOTH" />
          </div>
        )}

        {/* INSTANT SWAP & FX MODE TAB */}
        {activeTab === 'swap' && (
          <div className="py-2 animate-in fade-in duration-300">
            <RedotPayAppModule
              user={user}
              wallet={wallet}
              transactions={transactions}
              onOpenDeposit={() => setDepositModalOpen(true)}
              onOpenWithdraw={() => setWithdrawModalOpen(true)}
              onOpenQrScanner={() => {
                setQrModalTab('RECEIVE');
                setQrModalOpen(true);
              }}
              onOpenP2P={() => router.push('/p2p')}
              onOpenPackages={() => setActiveTab('packages')}
              onOpenInternationalTransfer={() => router.push('/transfer')}
              onRefresh={fetchDashboardData}
            />
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Real-Time Client Notifications & Updates Bar */}
            {customerNotifications.length > 0 && (
              <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Bell className={`w-4 h-4 ${notifSummary.unreadCount > 0 ? 'animate-pulse' : ''}`} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                          Real-Time Account Notifications
                        </h3>
                        {notifSummary.unreadCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                            {notifSummary.unreadCount} Unread
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            All Caught Up
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Instant updates on ticket replies, FD activations &amp; yields, deposits, withdrawals, and transfers.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {notifSummary.unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllNotificationsRead}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Mark All Read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('notifications')}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <span>View All Notifications ({notifSummary.totalCount})</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(customerNotifications.some((n) => !n.isRead)
                    ? customerNotifications.filter((n) => !n.isRead).slice(0, 3)
                    : customerNotifications.slice(0, 3)
                  ).map((item) => {
                    const visual = getNotificationVisuals(item);
                    const Icon = visual.Icon;
                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 ${
                          !item.isRead
                            ? 'bg-emerald-500/[0.06] border-emerald-500/35'
                            : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${visual.badgeClass}`}
                            >
                              <Icon className="w-3 h-3" />
                              {visual.label}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {!item.isRead && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              )}
                              <span className="text-[10px] text-slate-400">
                                {new Date(item.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                            {item.message}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                          <span className="text-[10px] font-mono text-slate-500 truncate">
                            {item.referenceCode || item.status || ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMarkNotificationRead(item, true)}
                            className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                          >
                            {item.actionLabel} →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Approved Deposit Confirmation Banner */}
            {!dismissedDepositAlert && userDeposits.find((d) => d.status === 'APPROVED') && (
              (() => {
                const dep = userDeposits.find((d) => d.status === 'APPROVED');
                return (
                  <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-500/5 border border-emerald-500/30 flex items-start sm:items-center justify-between gap-4 shadow-sm animate-in fade-in">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-2xl bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20 shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Payment Received &amp; Credited
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono font-bold text-emerald-700 dark:text-emerald-300">
                            {dep.depositCode}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {new Date(dep.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          +${Number(dep.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} {dep.currency} has been verified and added to your available ledger balance.
                        </p>
                        {dep.txHashOrRef && (
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-md">
                            Tx: {dep.txHashOrRef}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => setDismissedDepositAlert(true)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs font-semibold p-1.5 rounded-lg cursor-pointer"
                      title="Dismiss notification"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })()
            )}

            {/* Pending Deposits In-Review Alert */}
            {userDeposits.filter((d) => d.status === 'PENDING').length > 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between text-xs text-amber-800 dark:text-amber-200">
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
                  <span>
                    <strong>{userDeposits.filter((d) => d.status === 'PENDING').length} deposit(s)</strong> awaiting on-chain review ({userDeposits.filter((d) => d.status === 'PENDING').map((d) => `$${Number(d.amount).toLocaleString()} ${d.currency}`).join(', ')}). Your balance will update automatically upon verification.
                  </span>
                </div>
                <button
                  onClick={() => setDepositModalOpen(true)}
                  className="text-[11px] font-bold text-amber-700 dark:text-amber-300 underline hover:no-underline cursor-pointer shrink-0 ml-2"
                >
                  Deposit More
                </button>
              </div>
            )}

            {/* Admin Platform Commission Earnings Notice (Visible Only to Admins on Own Dashboard) */}
            {!isInspectMode && user?.role === 'ADMIN' && (wallet as any)?.adminRevenueSummary && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-950 border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-white shadow-md">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-black text-emerald-400 uppercase tracking-wider text-[11px]">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Admin Commission Revenue Vault</span>
                  </div>
                  <div className="text-slate-200">
                    Unclaimed Platform Commissions Ready:{' '}
                    <strong className="font-mono text-emerald-300">
                      ${Number((wallet as any).adminRevenueSummary.unclaimedVaultTotalUsd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD eq.
                    </strong>{' '}
                    ({Object.entries((wallet as any).adminRevenueSummary.unclaimedByCurrency || {}).map(([cur, amt]: any) => `${Number(amt || 0).toFixed(2)} ${cur}`).join(' • ') || '0.00'})
                    {' · '}Claimed to Wallet:{' '}
                    <strong className="font-mono text-slate-300">
                      ${Number((wallet as any).adminRevenueSummary.claimedToAdminWalletTotalUsd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                    </strong>
                  </div>
                </div>
                <Link
                  href={ADMIN_PORTAL_PATH}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs whitespace-nowrap shrink-0 text-center transition-colors"
                >
                  Open Admin Treasury &amp; Claim →
                </Link>
              </div>
            )}

            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              
              {/* Card 1: Available Balance */}
              <div
                onClick={() => setActiveTab('swap')}
                className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2 cursor-pointer hover:border-emerald-500/50 hover:shadow-md transition-all group"
                title="Click to view full Multi-Currency Balances & Instant Swap"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Available Fiat (USD)</span>
                  <Wallet className="w-4 h-4 text-emerald-500 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight">
                  ${parseFloat(usdBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80 gap-1">
                  <span>Crypto Vault:</span>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-bold">
                    {parseFloat(usdcBalance) > 0 && (
                      <span className="text-blue-600 dark:text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                        {parseFloat(usdcBalance).toFixed(2)} USDC
                      </span>
                    )}
                    {parseFloat(usdtBalance) > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                        {parseFloat(usdtBalance).toFixed(2)} USDT
                      </span>
                    )}
                    {parseFloat(btcBalance) > 0 && (
                      <span className="text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                        {parseFloat(btcBalance).toFixed(6)} BTC
                      </span>
                    )}
                    {parseFloat(ethBalance) > 0 && (
                      <span className="text-purple-600 dark:text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded border border-purple-500/20">
                        {parseFloat(ethBalance).toFixed(6)} ETH
                      </span>
                    )}
                    {parseFloat(usdtBalance) <= 0 && parseFloat(usdcBalance) <= 0 && parseFloat(btcBalance) <= 0 && parseFloat(ethBalance) <= 0 && (
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">0.00 USDT</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 2: Active Packages */}
              <button
                type="button"
                onClick={() => {
                  setPortfolioSubTab('FD');
                  setActiveTab('packages');
                }}
                className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 hover:shadow-md transition-all shadow-sm space-y-2 text-left cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Locked Principal</span>
                  <Lock className="w-4 h-4 text-blue-500 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight">
                  ${parseFloat(lockedPrincipal).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>
                    Packages:{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {packages.filter((p) => p.status === 'ACTIVE').length} Active
                      {packages.find((p) => p.status === 'ACTIVE')?.lockInMonths
                        ? ` (${packages.find((p) => p.status === 'ACTIVE')!.lockInMonths}-mo lock)`
                        : ''}
                    </span>
                  </span>
                  <span className="text-blue-500 font-bold opacity-80 group-hover:opacity-100">View →</span>
                </div>
              </button>

              {/* Card 3: Accumulated Yields & Consolidated Earnings */}
              <button
                type="button"
                onClick={() => setActiveTab('earnings')}
                className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 hover:shadow-md transition-all shadow-sm space-y-2 text-left cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold">Total Earnings &amp; Yields</span>
                  <TrendingUp className="w-4 h-4 text-emerald-500 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
                  +${parseFloat(totalCumulativeEarnings).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>
                    {earningsSummary?.nextScheduledYieldDate && earningsSummary?.daysUntilNextYield !== null && earningsSummary?.daysUntilNextYield !== undefined ? (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Next Yield in {earningsSummary.daysUntilNextYield}d (+${parseFloat(earningsSummary.monthlyYieldObligationUsd || '0').toFixed(2)}/mo)
                      </span>
                    ) : (
                      <span>
                        Rate:{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {packages.find((p) => p.status === 'ACTIVE')?.returnRatePercent || '1.0%'} Monthly Return
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="text-emerald-500 font-bold opacity-80 group-hover:opacity-100 flex items-center gap-0.5">
                    Earnings Hub →
                  </span>
                </div>
              </button>

              {/* Card 4: Pending Withdrawals / Settlement Queue */}
              <button
                type="button"
                onClick={() => setActiveTab('withdrawals')}
                className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/50 hover:shadow-md transition-all shadow-sm space-y-2 text-left cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Withdrawal Settlement Queue</span>
                  <Clock className="w-4 h-4 text-amber-500 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight text-amber-600 dark:text-amber-400">
                  ${parseFloat(pendingWth).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>
                    Pending Payouts: <span className="font-semibold text-slate-700 dark:text-slate-300">15-day settlement window</span>
                  </span>
                  <span className="text-amber-500 font-bold opacity-80 group-hover:opacity-100">Inspect →</span>
                </div>
              </button>

            </div>

            {/* CONSOLIDATED INVESTOR PORTFOLIO & TENURE STRIP */}
            <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
                <div>
                  <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 mb-1">
                    <Award className="w-3 h-3 text-emerald-500" />
                    <span>Consolidated Asset Portfolio</span>
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">Active Investments & Tenure Overview</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live capital deployment across Fixed Deposits, Venture Crowdfunding & Avora Tokens — click any block for full details
                  </p>
                </div>

                <button
                  onClick={() => {
                    setPortfolioSubTab('ALL');
                    setActiveTab('packages');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 transition-all self-start sm:self-auto cursor-pointer"
                >
                  <span>Full Portfolio & Tenures</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Asset Allocation Breakdown Mini-Bar (All 3 Clickable) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPortfolioSubTab('FD');
                    setActiveTab('packages');
                  }}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 hover:border-emerald-500/60 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 hover:shadow-md transition-all space-y-1.5 text-left cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      <Package className="w-3.5 h-3.5 text-emerald-500" /> Fixed Deposits ({packages.find((p) => p.status === 'ACTIVE')?.returnRatePercent || '1.0%'} Mo)
                    </span>
                    <span className="font-mono text-[11px] font-bold text-emerald-600">{packages.filter((p) => p.status === 'ACTIVE').length} Active</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    ${parseFloat(lockedPrincipal).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate">
                      {packages.some((p) => p.status === 'ACTIVE')
                        ? `Next maturity: ${packages.find((p) => p.status === 'ACTIVE')?.lockInEnd ? new Date(packages.find((p) => p.status === 'ACTIVE')!.lockInEnd!).toLocaleDateString() : 'Active lock'}`
                        : packages.length > 0
                        ? `${packages.length} pending activation`
                        : 'Zero locked capital deployed'}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0 ml-2 group-hover:translate-x-0.5 transition-transform">
                      Details →
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPortfolioSubTab('STARTUP');
                    setActiveTab('packages');
                  }}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 hover:border-amber-500/60 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 hover:shadow-md transition-all space-y-1.5 text-left cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                      <Building className="w-3.5 h-3.5 text-amber-500" /> Startup Venture Equity
                    </span>
                    <span className="font-mono text-[11px] font-bold text-amber-600">{startupInvestments.length} {startupInvestments.length === 1 ? 'Commitment' : 'Commitments'}</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    ${parseFloat(startupSummary?.totalNetInvested || startupInvestments.reduce((sum, c) => sum + parseFloat(c.netInvestedAmount || '0'), 0).toFixed(2)).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 gap-2">
                    <span className="truncate">
                      {startupInvestments.length > 0
                        ? Array.from(new Set(startupInvestments.map((c) => c.listing?.companyName || c.companyName).filter(Boolean))).join(', ') ||
                          `${startupSummary?.feeRules?.profitShareFeePct || '5.0%'} Profit-Share active`
                        : 'Zero venture commitments'}
                    </span>
                    <span className="font-bold text-amber-600 dark:text-amber-400 shrink-0 group-hover:translate-x-0.5 transition-transform">
                      Details →
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTokenDetailModal(true)}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 hover:border-purple-500/60 hover:bg-purple-50/40 dark:hover:bg-purple-950/20 hover:shadow-md transition-all space-y-1.5 text-left cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                      <Coins className="w-3.5 h-3.5 text-purple-500" /> Avora Token ($AVR)
                    </span>
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        tokenStatus?.earlyAccess?.isPaidAllocation
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : tokenStatus?.earlyAccess?.registeredInterest
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-purple-600'
                      }`}
                    >
                      {tokenStatus?.earlyAccess?.isPaidAllocation
                        ? 'ALLOCATED (PAID)'
                        : tokenStatus?.earlyAccess?.registeredInterest
                        ? 'WHITELISTED (UNPAID)'
                        : tokenStatus?.earlyAccess?.status || 'Open'}
                    </span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    ${parseFloat(String(tokenStatus?.earlyAccess?.currentValueUsd ?? tokenStatus?.earlyAccess?.paidAllocationUsd ?? '0')).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 gap-2">
                    <span className="truncate">
                      {tokenStatus?.earlyAccess?.isPaidAllocation
                        ? `${Number(tokenStatus.earlyAccess.tokensAllocated || 0).toLocaleString()} AVR @ $${Number(tokenStatus.earlyAccess.currentTokenPriceUsd || 0.10).toFixed(2)}`
                        : tokenStatus?.earlyAccess?.registeredInterest
                        ? `Unpaid reservation: $${parseFloat(String(tokenStatus.earlyAccess.requestedAllocationUsd || '0')).toLocaleString()}`
                        : 'Buy $AVR or join Q4 2027 Whitelist'}
                    </span>
                    <span className="font-bold text-purple-600 dark:text-purple-400 shrink-0 group-hover:translate-x-0.5 transition-transform">
                      Details →
                    </span>
                  </div>
                </button>
              </div>

              {/* Active Holdings Preview Cards */}
              {packages.length === 0 && startupInvestments.length === 0 && !tokenStatus?.earlyAccess?.registeredInterest ? (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-4">
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    You currently have no capital deployed. Deploy funds into fixed-term monthly deposit packages, venture equity, or token allocations:
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Link
                      href="/packages"
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-sm flex items-center gap-1.5"
                    >
                      <Package className="w-3.5 h-3.5" /> Deploy 1% Monthly FD
                    </Link>
                    <Link
                      href="/investments"
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-black transition-all shadow-sm flex items-center gap-1.5"
                    >
                      <Building className="w-3.5 h-3.5" /> Browse Startups ($250+)
                    </Link>
                    <Link
                      href="/token"
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-700 transition-all shadow-sm flex items-center gap-1.5"
                    >
                      <Coins className="w-3.5 h-3.5" /> Join Token Whitelist
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Active Allocations &amp; Tenure Countdown (Click Any Card to Inspect)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* FD Cards with Tenure Countdown */}
                    {packages.slice(0, 2).map((pkg) => (
                      <button
                        type="button"
                        key={pkg.id}
                        onClick={() => setSelectedFdDetail(pkg)}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 hover:shadow-md transition-all space-y-3 text-left cursor-pointer group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-emerald-600 group-hover:underline">{pkg.packageCode}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                              {pkg.status}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            ${parseFloat(pkg.amount).toLocaleString()} USD
                          </span>
                        </div>

                        {/* Tenure Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-slate-500 font-medium">Remaining Tenure:</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              {pkg.daysRemaining !== undefined && pkg.daysRemaining > 0
                                ? `${pkg.daysRemaining} Days Left`
                                : 'Matured (Eligible for Release)'}
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                              style={{ width: `${pkg.progressPercent !== undefined ? pkg.progressPercent : 35}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span>Started: {pkg.lockInStart ? new Date(pkg.lockInStart).toLocaleDateString() : 'Recent'}</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              Maturity: {pkg.lockInEnd ? new Date(pkg.lockInEnd).toLocaleDateString() : '6 Months'} • Inspect →
                            </span>
                          </div>
                        </div>
                      </button>
                    ))}

                    {/* Startup Commitments Preview */}
                    {startupInvestments.slice(0, 4).map((inv) => {
                      const companyLabel = inv.listing?.companyName || inv.companyName || inv.investmentCode;
                      const netAmt = parseFloat(String(inv.netInvestedAmount || '0'));
                      const curVal = parseFloat(String(inv.currentValuation || inv.netInvestedAmount || '0'));
                      const pl = curVal - netAmt;
                      const plPct = netAmt > 0 ? (pl / netAmt) * 100 : 0;
                      const matDate = inv.expectedMaturityDate || inv.lockInEnd || inv.listing?.maturityDate;
                      return (
                        <button
                          type="button"
                          key={inv.id}
                          onClick={() => setSelectedStartupDetail(inv)}
                          className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-amber-500/60 hover:shadow-md transition-all space-y-2.5 text-left cursor-pointer group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {inv.listing?.logoUrl ? (
                                <img
                                  src={resolveMediaUrl(inv.listing.logoUrl)}
                                  alt={companyLabel}
                                  className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                                  <Building className="w-4 h-4 text-amber-500" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <span className="font-bold text-xs text-slate-900 dark:text-white block truncate group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                                  {companyLabel}
                                </span>
                                <span className="text-[10px] text-slate-400 block truncate">
                                  {inv.listing?.industry || inv.industry || 'Venture Round'} • {inv.instrument}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-mono text-xs font-black text-amber-600 dark:text-amber-400 block">
                                ${netAmt.toLocaleString()} USD Net
                              </span>
                              <span className="text-[10px] text-slate-400">
                                ${parseFloat(String(inv.grossAmount || '0')).toLocaleString()} gross (5% fee: ${parseFloat(String(inv.allocationFeeAmount || '0')).toFixed(0)})
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[10px]">
                            <div>
                              <span className="text-slate-400 block">Current Value</span>
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                ${curVal.toLocaleString(undefined, { maximumFractionDigits: 2 })} ({pl >= 0 ? '+' : ''}{plPct.toFixed(1)}%)
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">Lock-In / Exit</span>
                              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                                {inv.status === 'EXITED'
                                  ? 'Exited'
                                  : matDate
                                  ? new Date(matDate).toLocaleDateString()
                                  : `${inv.lockInMonths ?? 12}m Lock`}
                              </span>
                            </div>
                            <div className="sm:text-right">
                              <span className="text-slate-400 block">{inv.investmentCode}</span>
                              <span className="text-amber-600 dark:text-amber-400 font-bold group-hover:underline">
                                Full Details →
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* PLATFORM EARNINGS, COMMISSIONS & ORDER PROFITS HUB */}
            <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
                <div>
                  <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 mb-1">
                    <TrendingUp className="w-3 h-3 text-emerald-500" />
                    <span>Real-Time Earnings Engine</span>
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">Your Platform Earnings, Commissions &amp; Order Profits</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Transparent and audited breakdown of all yields, escrow spreads, and broker commissions credited directly to your wallet
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('earnings')}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 transition-all self-start sm:self-auto cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Open Dedicated Earnings Hub</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* End-to-End Activity to Settlement Pipeline */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80">
                <div className="space-y-0.5">
                  <div className="text-[10px] uppercase font-bold text-slate-400">1. Orders &amp; Contracts</div>
                  <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white font-mono">
                    {(earningsSummary?.p2pCompletedTradesCount || 0) + (earningsSummary?.otcCompletedTradesCount || 0) + packages.filter((p) => p.status === 'ACTIVE').length} Total
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {earningsSummary?.p2pCompletedTradesCount || 0} P2P • {earningsSummary?.otcCompletedTradesCount || 0} OTC • {packages.filter((p) => p.status === 'ACTIVE').length} FDs
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[10px] uppercase font-bold text-slate-400">2. Monthly Obligation</div>
                  <div className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">
                    +${parseFloat(earningsSummary?.monthlyYieldObligationUsd || '0').toFixed(2)}/mo
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {earningsSummary?.daysUntilNextYield !== null && earningsSummary?.daysUntilNextYield !== undefined ? `Next payout in ${earningsSummary.daysUntilNextYield}d` : 'Active 1.0% yield'}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[10px] uppercase font-bold text-slate-400">3. Cumulative Earnings</div>
                  <div className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">
                    +${parseFloat(totalCumulativeEarnings).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Audited across all streams
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[10px] uppercase font-bold text-slate-400">4. Settlement Status</div>
                  <div className="text-base sm:text-lg font-black text-blue-600 dark:text-blue-400 font-mono flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>100% Credited</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Available in spendable wallet
                  </div>
                </div>
              </div>

              {/* 4 Earning Stream Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Stream 1: Fixed Deposit Yields */}
                <button
                  type="button"
                  onClick={() => {
                    setEarningsSubTab('FD');
                    setActiveTab('earnings');
                  }}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 hover:border-emerald-500/60 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 transition-all text-left space-y-2 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-500" /> FD Yields
                    </span>
                    <span className="font-mono text-[10px] font-bold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                      1.0% / mo
                    </span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    +${parseFloat(returnsPaid).toFixed(2)} USD
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>{packages.filter((p) => p.status === 'ACTIVE').length} active lock-in(s)</span>
                    <span className="text-emerald-500 font-bold group-hover:translate-x-0.5 transition-transform">Inspect →</span>
                  </div>
                </button>

                {/* Stream 2: P2P Order Spreads & Escrow */}
                <button
                  type="button"
                  onClick={() => {
                    setEarningsSubTab('P2P_OTC');
                    setActiveTab('earnings');
                  }}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 hover:border-blue-500/60 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition-all text-left space-y-2 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      <Users className="w-3.5 h-3.5 text-blue-500" /> P2P Escrow Spreads
                    </span>
                    <span className="font-mono text-[10px] font-bold text-blue-600 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                      {earningsSummary?.p2pCompletedTradesCount || 0} Trades
                    </span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    +${parseFloat(earningsSummary?.p2pTradingProfitUsd || '0').toFixed(2)} USD
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>${parseFloat(earningsSummary?.p2pFeeSavingsUsd || '0').toFixed(2)} fee savings</span>
                    <span className="text-blue-500 font-bold group-hover:translate-x-0.5 transition-transform">Inspect →</span>
                  </div>
                </button>

                {/* Stream 3: OTC Broker Commissions */}
                <button
                  type="button"
                  onClick={() => {
                    setEarningsSubTab('P2P_OTC');
                    setActiveTab('earnings');
                  }}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 hover:border-cyan-500/60 hover:bg-cyan-50/30 dark:hover:bg-cyan-950/20 transition-all text-left space-y-2 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
                      <Award className="w-3.5 h-3.5 text-cyan-500" /> OTC Commissions
                    </span>
                    <span className="font-mono text-[10px] font-bold text-cyan-600 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20">
                      1.5% Broker
                    </span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    +${parseFloat(earningsSummary?.otcCommissionsUsd || '0').toFixed(2)} USD
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>{earningsSummary?.otcCompletedTradesCount || 0} OTC trade(s) settled</span>
                    <span className="text-cyan-500 font-bold group-hover:translate-x-0.5 transition-transform">Inspect →</span>
                  </div>
                </button>

                {/* Stream 4: Venture Crowdfunding Equity */}
                <button
                  type="button"
                  onClick={() => {
                    setEarningsSubTab('VENTURE');
                    setActiveTab('earnings');
                  }}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 hover:border-amber-500/60 hover:bg-amber-50/30 dark:hover:bg-amber-950/20 transition-all text-left space-y-2 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                      <Building className="w-3.5 h-3.5 text-amber-500" /> Venture Dividends
                    </span>
                    <span className="font-mono text-[10px] font-bold text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                      {startupInvestments.length} Deals
                    </span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    +${parseFloat(earningsSummary?.ventureRealizedProfitsUsd || '0').toFixed(2)} USD
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>+${parseFloat(earningsSummary?.ventureUnrealizedGainsUsd || '0').toFixed(2)} unrl. growth</span>
                    <span className="text-amber-500 font-bold group-hover:translate-x-0.5 transition-transform">Inspect →</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Institutional Banking & Liquidity Suite Hub */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Link
                href="/exchange"
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition-all group flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    OTC Desks • Staging
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Global OTC Exchange</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Physical counter &amp; liquidity desks onboarding across 3–4 international hubs
                  </p>
                </div>
              </Link>

              <Link
                href="/p2p"
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition-all group flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    P2P Escrow • $50 Bond
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">P2P Marketplace</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Buy & sell USDT in LKR, INR, AED, GEL, EUR & USD with escrow
                  </p>
                </div>
              </Link>

              <Link
                href="/investments"
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition-all group flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    Venture Crowdfunding
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Startup Equity Portal</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Allocate capital into vetted growth companies (5% fee model)
                  </p>
                </div>
              </Link>

              <Link
                href="/token"
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition-all group flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400">
                    $AVR Early Access
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Avora Token ($AVR)</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Early-access whitelist allocation &amp; Mainnet Genesis roadmap
                  </p>
                </div>
              </Link>
            </div>

            {/* Quick Banner to Virtual Card (Only rendered when card partner integration is active) */}
            {virtualCardsEnabled && (
              <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl flex flex-col sm:flex-row items-center justify-between gap-6 border border-slate-800">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                    <CreditCard className="w-3 h-3" />
                    <span>Avora Private BaaS</span>
                  </div>
                  <h3 className="text-lg font-black">Your Virtual Visa/Mastercard is Ready</h3>
                  <p className="text-xs text-slate-400">
                    Access live card details, freeze toggles, Apple Wallet integration, and custom daily spending limits.
                  </p>
                </div>

                <button
                  onClick={() => setActiveTab('card')}
                  className="px-5 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all shrink-0"
                >
                  Open Virtual Card Module
                </button>
              </div>
            )}

            {/* Quick Banner: Linked Bank Accounts for Withdrawals */}
            <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-950 to-emerald-950 text-white shadow-xl flex flex-col sm:flex-row items-center justify-between gap-6 border border-slate-800">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                  <Landmark className="w-3 h-3" />
                  <span>Settlement &amp; Withdrawal Rails</span>
                </div>
                <h3 className="text-lg font-black">Link Real Bank Accounts for Direct Withdrawal</h3>
                <p className="text-xs text-slate-400">
                  Register your domestic checking, savings, or international SWIFT bank details to withdraw money directly to your real bank account.
                </p>
              </div>

              <button
                onClick={() => setActiveTab('bank_details')}
                className="px-5 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all shrink-0 cursor-pointer"
              >
                Manage Bank Details →
              </button>
            </div>

            {/* Recent Ledger Entries */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold">Recent Ledger Movements</h3>
                  <p className="text-xs text-slate-500">Immutable double-entry transaction journal</p>
                </div>
                <button
                  onClick={() => setActiveTab('transactions')}
                  className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                >
                  View Full Audit Trail <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {transactions.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  No transaction records found yet. Make a deposit to fund your account.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-semibold">
                      <tr>
                        <th className="pb-3">Transaction ID</th>
                        <th className="pb-3">Type</th>
                        <th className="pb-3">Amount</th>
                        <th className="pb-3">Before</th>
                        <th className="pb-3">After</th>
                        <th className="pb-3">Reference / Explorer</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {transactions.slice(0, 6).map((tx) => {
                        const explorer = getExplorerInfo(tx.settlementReference, tx.currency);
                        const isUsd = tx.currency === 'USD';
                        return (
                          <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                            <td className="py-3 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                              {tx.transactionCode}
                            </td>
                            <td className="py-3 font-bold text-slate-900 dark:text-white">
                              {tx.type.replace(/_/g, ' ')}
                            </td>
                            <td className="py-3 font-mono font-bold text-slate-900 dark:text-white">
                              {isUsd ? `$${parseFloat(tx.amount).toFixed(2)} USD` : `${parseFloat(tx.amount).toFixed(2)} ${tx.currency}`}
                            </td>
                            <td className="py-3 font-mono text-slate-500">
                              {parseFloat(tx.balanceBefore).toFixed(2)} {tx.currency}
                            </td>
                            <td className="py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {parseFloat(tx.balanceAfter).toFixed(2)} {tx.currency}
                            </td>
                            <td className="py-3 font-mono text-[11px]">
                              {explorer?.isCrypto ? (
                                <a
                                  href={explorer.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 transition-all cursor-pointer shadow-sm group"
                                  title={`View on ${explorer.name}: ${explorer.hash}`}
                                >
                                  <span>{explorer.shortHash}</span>
                                  <span className="text-[9px] uppercase font-sans font-extrabold px-1 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200">
                                    {explorer.name}
                                  </span>
                                  <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                                </a>
                              ) : tx.settlementReference && /^INV-/i.test(tx.settlementReference) ? (
                                (() => {
                                  const matchedInv = startupInvestments.find(
                                    (s) => s.investmentCode === tx.settlementReference
                                  );
                                  return matchedInv ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedStartupDetail(matchedInv)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 cursor-pointer"
                                      title={`Inspect ${matchedInv.listing?.companyName || matchedInv.companyName || tx.settlementReference}`}
                                    >
                                      <span>{tx.settlementReference}</span>
                                      <span className="font-sans font-bold">
                                        · {(matchedInv.listing?.companyName || matchedInv.companyName || '').split(' ')[0]} →
                                      </span>
                                    </button>
                                  ) : (
                                    <span className="text-slate-500 text-[11px]">{tx.settlementReference}</span>
                                  );
                                })()
                              ) : (
                                <span className="text-slate-500 text-[11px]">
                                  {tx.settlementReference || '—'}
                                </span>
                              )}
                            </td>
                            <td className="py-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                {tx.status}
                              </span>
                            </td>
                            <td className="py-3 text-slate-400 whitespace-nowrap" title={new Date(tx.createdAt).toISOString()}>
                              {(() => {
                                const dt = formatExactDateTime(tx.createdAt);
                                return (
                                  <div>
                                    <div className="font-semibold text-slate-700 dark:text-slate-300">{dt.date}</div>
                                    <div className="font-mono text-[10px] text-slate-400">{dt.time}</div>
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>


        )}

        {/* LINKED REAL BANK ACCOUNTS & WITHDRAWAL DESTINATIONS */}
        {activeTab === 'bank_details' && (
          <BankAccountsModule
            user={user}
            onOpenWithdrawWithAccount={(acc) => {
              setWthMethod('BANK_TRANSFER');
              setWthBankName(acc.bankName);
              setWthIban(acc.iban || acc.accountNumber);
              setWthSwift(acc.swiftCode || acc.routingNumber || '');
              setSelectedBankAccountId(acc.id);
              setWithdrawModalOpen(true);
            }}
          />
        )}

        {/* VIRTUAL CARD TAB - Only rendered if complete card facility is enabled */}
        {activeTab === 'card' && virtualCardsEnabled && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold">Virtual Visa / Mastercard Module</h2>
              <p className="text-xs text-slate-500">
                Connected directly to your Avora USD available wallet balance
              </p>
            </div>
            <VirtualCardModule
              cardHolderName={`${user?.firstName || 'Avora Client'} ${user?.lastName || ''}`.trim()}
              accountNumber={userAccountNumber}
              onRefresh={fetchDashboardData}
            />
          </div>
        )}

        {/* INVESTOR PORTFOLIO & TENURE TRACKING TAB */}
        {activeTab === 'packages' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Header & Quick Action CTAs */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-2">
                  <Award className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Institutional Investor Portfolio</span>
                </div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">Active Investments & Tenure Tracking</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl mt-1">
                  Manage your fixed-term capital deployments with remaining tenure countdowns, venture startup equity commitments, and AVR token allocations in one place.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/packages"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-all flex items-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  + Deploy 1% Monthly FD
                </Link>
                <Link
                  href="/investments"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 hover:bg-black text-white border border-slate-700 shadow-md transition-all flex items-center gap-1.5"
                >
                  <Building className="w-4 h-4 text-amber-400" />
                  Browse Startups
                </Link>
                <Link
                  href="/token"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-md transition-all flex items-center gap-1.5"
                >
                  <Coins className="w-4 h-4 text-purple-200" />
                  AVR Token Portal
                </Link>
              </div>
            </div>

            {/* Asset Class Filter Pills */}
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
              {[
                { key: 'ALL', label: `All Portfolio (${packages.length + startupInvestments.length + (tokenStatus?.earlyAccess?.registeredInterest ? 1 : 0)})` },
                { key: 'FD', label: `Fixed Deposits (${packages.length})` },
                { key: 'STARTUP', label: `Startup Equity (${startupInvestments.length})` },
                { key: 'TOKEN', label: `AVR Tokens (${tokenStatus?.earlyAccess?.registeredInterest ? 1 : 0})` },
              ].map((filter) => (
                <button
                  key={filter.key}
                  onClick={() => setPortfolioSubTab(filter.key as any)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    portfolioSubTab === filter.key
                      ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>

            {/* 1. FIXED DEPOSITS SECTION */}
            {(portfolioSubTab === 'ALL' || portfolioSubTab === 'FD') && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Package className="w-5 h-5 text-emerald-500" />
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Fixed-Term Capital Deployments (1% Monthly Yield)
                    </h3>
                    <InvestmentInfoTip
                      tone="emerald"
                      title="How Your Fixed Deposits Work"
                      subtitle="Monthly yield credits & maturity principal release"
                      items={[
                        {
                          label: 'Principal Locked Until Maturity',
                          detail: 'Your FD principal remains locked for the 6-month term while generating monthly returns.',
                        },
                        {
                          label: 'Monthly Yields Pay to USD Wallet',
                          detail: 'Each monthly cycle credits yield straight to your Available USD Wallet, withdrawable immediately.',
                        },
                        {
                          label: 'Principal Release on Maturity',
                          detail: 'When lock-in completes, principal moves to Available USD Wallet (or can be released via Withdrawals → Request Settlement → FD Principal).',
                        },
                      ]}
                      linkHref="/packages"
                      linkLabel="Open Packages Desk"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {packages.length > 0 && (
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={pkgSearch}
                          onChange={(e) => setPkgSearch(e.target.value)}
                          placeholder="Search FD code, status..."
                          className="pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs outline-none focus:border-emerald-500 w-44 sm:w-52"
                        />
                      </div>
                    )}
                    <span className="text-xs text-slate-500 font-mono">
                      Total Locked: ${parseFloat(lockedPrincipal).toLocaleString()} USD
                    </span>
                  </div>
                </div>

                {/* FD Yield Accruals & Payout Status Banner */}
                {packages.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Locked FD Capital</span>
                      <div className="text-xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
                        ${parseFloat(lockedPrincipal).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                      </div>
                      <span className="text-[11px] text-slate-400">{packages.filter((p) => p.status === 'ACTIVE').length} Active Packages</span>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">FD Yields Paid to Date</span>
                      <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                        +${parseFloat(returnsPaid).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                      </div>
                      <span className="text-[11px] text-emerald-600/80 font-semibold">{earningsSummary?.fdYieldsCount || 0} Monthly Cycles Credited</span>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Monthly Yield Rate</span>
                      <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                        {packages.find((p) => p.status === 'ACTIVE')?.returnRatePercent || '1.0%'} / mo
                      </div>
                      <span className="text-[11px] text-slate-400">
                        Obligation: +${parseFloat(earningsSummary?.monthlyYieldObligationUsd || '0').toFixed(2)} USD/mo
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Next Scheduled Payout</span>
                      <div className="text-base font-black text-slate-900 dark:text-white font-mono mt-1">
                        {earningsSummary?.nextScheduledYieldDate ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {new Date(earningsSummary.nextScheduledYieldDate).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-sm">Active Cycle</span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {earningsSummary?.daysUntilNextYield !== null && earningsSummary?.daysUntilNextYield !== undefined
                          ? `${earningsSummary.daysUntilNextYield} days remaining until automatic credit`
                          : 'Credited to Available USD Wallet'}
                      </span>
                    </div>
                  </div>
                )}

                {packages.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                    <p className="text-xs text-slate-500">You do not have any active Fixed Deposit packages yet.</p>
                    <Link
                      href="/packages"
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white inline-block shadow-sm"
                    >
                      Purchase Fixed Deposit ($1,000 - $10,000)
                    </Link>
                  </div>
                ) : filteredDashboardPackages.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                    No FD packages match &ldquo;{pkgSearch}&rdquo;.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredDashboardPackages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-5 relative overflow-hidden"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-emerald-600">{pkg.packageCode}</span>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                            {pkg.status}
                          </span>
                        </div>

                        <div>
                          <div className="text-3xl font-black text-slate-900 dark:text-white font-mono">
                            ${parseFloat(pkg.amount).toLocaleString()} USD
                          </div>
                          <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                            Yield: {pkg.returnRatePercent || '1.0%'} Monthly (+${parseFloat(String(pkg.projectedMonthly ?? (parseFloat(pkg.amount) * 0.01))).toFixed(2)}/mo)
                          </p>
                        </div>

                        {/* REMAINING TENURE WITH COUNTDOWN & PROGRESS BAR */}
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-500">Remaining Tenure:</span>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {pkg.daysRemaining !== undefined && pkg.daysRemaining > 0
                                ? `${pkg.daysRemaining} Days Left`
                                : 'Matured • Ready for Release'}
                            </span>
                          </div>

                          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                              style={{ width: `${pkg.progressPercent !== undefined ? pkg.progressPercent : 40}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-500">
                            <div>
                              <span className="block text-[10px] text-slate-400">Lock-in Term:</span>
                              <span className="font-bold text-slate-800 dark:text-slate-200">{pkg.lockInMonths || 6} Months FD</span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-slate-400">Maturity Date:</span>
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {pkg.lockInEnd ? new Date(pkg.lockInEnd).toLocaleDateString() : 'Active Lock'}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-slate-400">Start Date:</span>
                              <span className="font-mono text-slate-700 dark:text-slate-300">
                                {pkg.purchaseDate ? new Date(pkg.purchaseDate).toLocaleDateString() : 'N/A'}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-slate-400">Returns Accrued:</span>
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                +${parseFloat(pkg.totalEarned || pkg.totalReturnsPaid || '0').toFixed(2)} USD
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Redemption Lock / Eligibility Status Banner */}
                        <div
                          className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                            pkg.isRedeemable
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              : pkg.status === 'MATURED' || pkg.status === 'SETTLED'
                              ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800 text-purple-700 dark:text-purple-300'
                              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          <span>
                            {pkg.redemptionLockStatusLabel ||
                              (pkg.lockInEnd
                                ? `LOCKED — Redemption unavailable until ${new Date(pkg.lockInEnd).toLocaleDateString()}`
                                : 'Active Lock-In')}
                          </span>
                        </div>

                        {/* Complete Monthly Payout Schedule (Individual Scheduled Monthly Dates) */}
                        {((pkg.payoutSchedule && pkg.payoutSchedule.length > 0) ||
                          (pkg.returns && pkg.returns.length > 0)) && (() => {
                          const nowMs = Date.now();
                          const rawList =
                            pkg.payoutSchedule && pkg.payoutSchedule.length > 0
                              ? pkg.payoutSchedule
                              : pkg.returns;
                          const normalizedList = rawList.map((item: any, idx: number) => {
                            const periodNum = item.periodNumber ?? item.periodIndex ?? idx + 1;
                            const schedRaw = item.scheduledPayoutDate || item.payoutDate || item.paidAt;
                            const schedMs = schedRaw ? new Date(schedRaw).getTime() : 0;
                            const isFutureDate = schedMs > nowMs;
                            // A payout period whose scheduled date has not arrived yet is NEVER displayed as PAID
                            const isPaid = !isFutureDate && (item.payoutStatus === 'PAID' || item.status === 'CREDITED');
                            const isDue = !isFutureDate && !isPaid && item.payoutStatus === 'DUE';
                            const amtVal = parseFloat(
                              String(
                                item.actualPayoutAmount ??
                                  item.expectedPayoutAmount ??
                                  item.amount ??
                                  item.returnAmount ??
                                  pkg.projectedMonthly ??
                                  '0'
                              )
                            );
                            return { item, periodNum, schedRaw, isPaid, isDue, amtVal };
                          });
                          const paidPeriodsCount = normalizedList.filter((x: any) => x.isPaid).length;
                          return (
                            <div className="space-y-1.5 pt-1 text-[11px]">
                              <span className="font-bold text-slate-400 uppercase tracking-wider text-[10px] block">
                                Monthly Payout Schedule ({paidPeriodsCount} / {pkg.lockInMonths || 6} Periods Paid)
                              </span>
                              <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                                {normalizedList.map(({ periodNum, schedRaw, isPaid, isDue, amtVal }: any, idx: number) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-mono text-[10px] py-0.5 border-b border-slate-100 dark:border-slate-800/60 last:border-0"
                                  >
                                    <span>
                                      Period {periodNum} —{' '}
                                      {schedRaw
                                        ? new Date(schedRaw).toLocaleDateString('en-GB', {
                                            day: '2-digit',
                                            month: 'short',
                                            year: 'numeric',
                                          })
                                        : 'Scheduled'}
                                    </span>
                                    <span
                                      className={`font-bold ${
                                        isPaid
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : isDue
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      +${Number.isFinite(amtVal) ? amtVal.toFixed(2) : '0.00'}{' '}
                                      <span className="text-[9px] uppercase">
                                        ({isPaid ? 'PAID' : isDue ? 'DUE' : 'SCHEDULED'})
                                      </span>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}

                        <button
                          type="button"
                          onClick={() => setSelectedFdDetail(pkg)}
                          className="w-full py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/60 border border-slate-200 dark:border-slate-700 hover:border-emerald-500/40 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all cursor-pointer"
                        >
                          Inspect Full Contract &amp; Payouts →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 2. STARTUP VENTURE CROWDFUNDING SECTION */}
            {(portfolioSubTab === 'ALL' || portfolioSubTab === 'STARTUP') && (
              <div className="space-y-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building className="w-5 h-5 text-amber-500" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Startup Venture Equity Investments ({startupInvestments.length})
                        </h3>
                        <InvestmentInfoTip
                          tone="amber"
                          title="How Your Startup Investments Are Adjusted & Settled"
                          subtitle="Valuation updates, dividend payouts & exit buyouts"
                          items={[
                            {
                              label: 'Initial Net Allocation & Fee',
                              detail: 'When you invest, the net amount is held under Venture Nominee Escrow and the entry fee (e.g. 5%) is added on top. Zero ongoing fee is charged on paper valuation.',
                            },
                            {
                              label: 'Mark-to-Market Valuation Adjustments',
                              detail: 'When Admin updates a startup’s valuation in Startup Portfolio & Equity, your Holding Value & Unrealized Growth % scale proportionally.',
                            },
                            {
                              label: 'Cash Dividends & Exit / Buyout Payouts',
                              detail: 'When Admin executes a Dividend or Exit/Buyout distribution, your capital return + net profit (minus the realized profit-share fee on gains only) credit straight into your Available USD Wallet.',
                            },
                          ]}
                          linkHref="/investments"
                          linkLabel="Open Startup Equity Portal"
                        />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Track live mark-to-market valuation growth, quarterly disclosures, and realized exit distributions.
                      </p>
                    </div>
                  </div>
                  <Link href="/investments" className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline">
                    Browse Crowdfunding Directory →
                  </Link>
                </div>

                {/* Startup Money-Growing Valuation Metrics Bar */}
                {startupInvestments.length > 0 && (() => {
                  const totalCapital = startupInvestments.reduce((sum, inv) => sum + parseFloat(inv.netInvestedAmount || '0'), 0);
                  const totalValuation = startupInvestments.reduce((sum, inv) => sum + parseFloat(String(inv.currentValuation || inv.netInvestedAmount || '0')), 0);
                  const totalGain = totalValuation - totalCapital;
                  const totalGainPct = totalCapital > 0 ? (totalGain / totalCapital) * 100 : 0;
                  const totalProceeds = startupInvestments.reduce((sum, inv) => sum + parseFloat(String(inv.realizedProceeds || '0')), 0);

                  return (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Capital Deployed</span>
                        <p className="text-lg font-black text-slate-900 dark:text-white font-mono mt-1">
                          ${totalCapital.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                        </p>
                      </div>

                      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Portfolio Holding Value</span>
                        <p className="text-lg font-black text-slate-900 dark:text-white font-mono mt-1">
                          ${totalValuation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                        </p>
                      </div>

                      <div className={`p-4 rounded-2xl border shadow-sm ${
                        totalGain >= 0
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/30'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-500/30'
                      }`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${
                          totalGain >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                        }`}>
                          Portfolio Valuation P&amp;L (Unrealized)
                        </span>
                        <p className={`text-lg font-black font-mono mt-1 flex items-center gap-1.5 ${
                          totalGain >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}>
                          <span>{totalGain >= 0 ? '+' : '-'}${Math.abs(totalGain).toFixed(2)} USD</span>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                            totalGain >= 0 ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                          }`}>
                            {totalGainPct >= 0 ? '+' : ''}{totalGainPct.toFixed(1)}%
                          </span>
                        </p>
                      </div>

                      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Realized Cash Distributions</span>
                        <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono mt-1">
                          ${totalProceeds.toFixed(2)} USD
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <InvestorPortfolioTrackingPanel />

                {startupInvestments.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                    <p className="text-xs text-slate-500">You have not allocated capital into any startup equity offerings yet.</p>
                    <Link
                      href="/investments"
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 text-white inline-block shadow-sm"
                    >
                      Explore Startups from $250
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {startupInvestments.map((inv) => {
                      const netInvested = parseFloat(inv.netInvestedAmount || '0');
                      const currentVal = parseFloat(String(inv.currentValuation || inv.netInvestedAmount || '0'));
                      const unrealizedGrowth = currentVal - netInvested;
                      const growthPct = netInvested > 0 ? (unrealizedGrowth / netInvested) * 100 : 0;
                      const lockMonths = inv.lockInMonths ?? inv.listing?.lockInMonths ?? 12;
                      const matDate = inv.expectedMaturityDate || inv.lockInEnd || inv.listing?.maturityDate;
                      const isProfit = unrealizedGrowth >= 0;
                      const docs = Array.isArray(inv.listing?.supportingDocuments) ? inv.listing.supportingDocuments : [];
                      return (
                        <div
                          key={inv.id}
                          className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-4 relative overflow-hidden"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-amber-600">{inv.investmentCode}</span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              inv.status === 'EXITED'
                                ? 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border-purple-500/20'
                                : inv.isLockInEnded
                                ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-500/20'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-500/20'
                            }`}>
                              {inv.status === 'EXITED'
                                ? 'Exited / Distributed'
                                : inv.isLockInEnded
                                ? 'Lock-In Ended'
                                : `Locked · ${inv.daysRemaining ?? 0}d left`}
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            {inv.listing?.logoUrl && (
                              <img
                                src={resolveMediaUrl(inv.listing.logoUrl)}
                                alt={inv.listing.companyName}
                                className="w-11 h-11 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            )}
                            <div>
                              <h4 className="text-lg font-black text-slate-900 dark:text-white">{inv.listing?.companyName || (inv as any).companyName}</h4>
                              <p className="text-xs text-slate-500">
                                {inv.listing?.industry} • {inv.listing?.stage} • {inv.instrument}
                              </p>
                            </div>
                          </div>

                          {/* Live Holding Valuation & Profit/Loss Tracker */}
                          <div className={`p-4 rounded-2xl bg-gradient-to-br border space-y-2 ${
                            isProfit
                              ? 'from-amber-500/10 via-emerald-500/10 to-transparent border-emerald-500/30'
                              : 'from-rose-500/10 via-amber-500/5 to-transparent border-rose-500/30'
                          }`}>
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                                Current Investment Value
                              </span>
                              <span className={`text-[10px] font-mono font-black px-2 py-0.5 rounded-full ${
                                isProfit
                                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                              }`}>
                                {growthPct >= 0 ? '+' : ''}{growthPct.toFixed(2)}% Return
                              </span>
                            </div>
                            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                              ${currentVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-800/60">
                              <span>Invested: ${netInvested.toLocaleString()} USD</span>
                              <span className={`font-bold ${isProfit ? 'text-emerald-600' : 'text-rose-500'}`}>
                                {isProfit ? 'Profit' : 'Loss'}: {isProfit ? '+' : '-'}${Math.abs(unrealizedGrowth).toFixed(2)} USD
                              </span>
                            </div>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Investment Date:</span>
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {new Date(inv.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Lock-In Period:</span>
                              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                                {lockMonths} Months ({inv.isLockInEnded ? 'Completed' : 'In Lock-In'})
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Expected Maturity / Exit:</span>
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {matDate ? new Date(matDate).toLocaleDateString() : 'Per Round Schedule'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Early-Exit Rule:</span>
                              <span className={`font-mono font-bold ${inv.earlyExitPermitted ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500'}`}>
                                {inv.earlyExitPermitted
                                  ? `Permitted (${inv.earlyExitFeePct ?? inv.listing?.earlyExitFeePct ?? 5}% Fee)`
                                  : `Strict ${lockMonths}m Lock-In`}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Terms Acknowledged:</span>
                              <span className="font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300">
                                {inv.termsVersion || 'AVR-VENTURE-TERMS-v2026.4'}
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-1">
                              <span className="text-slate-500">Gross / Fee / Net Principal:</span>
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                ${parseFloat(inv.grossAmount).toLocaleString()} / ${parseFloat(inv.allocationFeeAmount).toFixed(2)} / ${netInvested.toLocaleString()}
                              </span>
                            </div>
                          </div>

                          {/* Terms, Notes & Supporting Documents */}
                          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200 space-y-1.5">
                            <strong className="block font-bold">Terms &amp; Exit Payout Disclosures:</strong>
                            <p className="leading-relaxed">
                              {inv.listing?.termsAndNotes ||
                                `Principal is locked for ${lockMonths} months until maturity/exit. Upon distribution, principal returns 100% fee-free and Avora applies ${Number(inv.profitShareFeePct ?? (parseFloat(startupSummary?.feeRules?.profitShareFeePct || '5') || 5))}% profit-share only on net profits above principal.`}
                            </p>
                            {docs.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {docs.map((doc, dIdx) => (
                                  <a
                                    key={dIdx}
                                    href={resolveMediaUrl(doc.url)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-[10px] font-bold text-slate-900 dark:text-amber-200 hover:underline"
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>{doc.title}</span>
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex justify-between items-center text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                            <span>Status: <strong className="text-slate-600 dark:text-slate-300">{inv.status}</strong></span>
                            <span className="font-mono text-emerald-600 font-bold">
                              Distributed: ${parseFloat(String(inv.realizedProceeds || '0')).toFixed(2)} USD
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedStartupDetail(inv)}
                            className="w-full py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/80 text-xs font-bold text-amber-700 dark:text-amber-300 transition-all cursor-pointer"
                          >
                            Inspect Full Allocation, Settlement &amp; Documents →
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* HOW RETURNS & EXITS WORK TRANSPARENCY SECTION */}
                <div className="p-6 sm:p-8 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
                  <div className="max-w-2xl space-y-2">
                    <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                      Transparency &amp; Liquidity Mechanics
                    </span>
                    <h4 className="text-xl font-black text-slate-900 dark:text-white">
                      How Startup Investment Returns Are Paid to You
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Avora Bank operates under a nominee structure. Here is the exact end-to-end procedure for how your capital is protected and how payouts are credited to your account:
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold">1</div>
                      <h5 className="font-bold text-slate-900 dark:text-white text-sm">Valuation Tracking &amp; Growth</h5>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                        As startups achieve revenue milestones, release products, or complete subsequent funding rounds (Seed &rarr; Series A/B), their mark-to-market valuations update dynamically in your portal so you can watch your capital appreciation in real time.
                      </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-bold">2</div>
                      <h5 className="font-bold text-slate-900 dark:text-white text-sm">Dividends &amp; Exit Buyouts</h5>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                        When a startup distributes revenue dividends or completes an exit (M&amp;A corporate acquisition, secondary institutional buyback, or IPO), the proceeds are wired directly to the Avora Nominee Account and allocated pro-rata to investors.
                      </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">3</div>
                      <h5 className="font-bold text-slate-900 dark:text-white text-sm">Instant Ledger Credit &amp; Withdrawal</h5>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                        Your initial principal capital is returned 100% fee-free. The 5% Avora profit-sharing fee applies only to net profits. The entire net payout lands directly in your Available Wallet Balance, ready for instant Bank Wire (SEPA/SWIFT) or USDT withdrawal.
                      </p>
                    </div>
                  </div>

                  {/* Interactive Exit Return Simulation Matrix */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Sample Return Matrix for $1,000 USD Invested Capital:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400 block font-sans">2x Exit ($2,000 gross)</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">$1,950.00 Net</span>
                        <span className="text-[10px] text-slate-500 block font-sans">(5% fee on $1,000 gain)</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400 block font-sans">3x Exit ($3,000 gross)</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">$2,900.00 Net</span>
                        <span className="text-[10px] text-slate-500 block font-sans">(5% fee on $2,000 gain)</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400 block font-sans">5x Exit ($5,000 gross)</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">$4,800.00 Net</span>
                        <span className="text-[10px] text-slate-500 block font-sans">(5% fee on $4,000 gain)</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400 block font-sans">10x Exit ($10,000 gross)</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">$9,550.00 Net</span>
                        <span className="text-[10px] text-slate-500 block font-sans">(5% fee on $9,000 gain)</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. AVORA TOKEN ALLOCATIONS SECTION */}
            {(portfolioSubTab === 'ALL' || portfolioSubTab === 'TOKEN') && (
              <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Coins className="w-5 h-5 text-purple-500" />
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Avora Ecosystem Native Token ($AVR)
                    </h3>
                  </div>
                  <Link href="/token" className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline">
                    Token Allocation &amp; Roadmap →
                  </Link>
                </div>

                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-4">
                  {tokenStatus?.earlyAccess?.isPaidAllocation || tokenStatus?.earlyAccess?.registeredInterest || (tokenStatus?.wallet?.testnetBalance ?? tokenStatus?.testnetBalance ?? 0) > 0 ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <span className="text-xs font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider">
                            {tokenStatus?.earlyAccess?.isPaidAllocation
                              ? 'Funded Avora Token ($AVR) Allocation'
                              : tokenStatus?.earlyAccess?.registeredInterest
                              ? 'Unpaid Early-Access Whitelist Reservation'
                              : 'Avora Testnet Wallet Active'}
                          </span>
                          <h4 className="text-xl font-black text-slate-900 dark:text-white">
                            {tokenStatus?.earlyAccess?.isPaidAllocation
                              ? `${Number(tokenStatus.earlyAccess.tokensAllocated || 0).toLocaleString()} AVR Owned ($${parseFloat(String(tokenStatus.earlyAccess.paidAllocationUsd || 0)).toLocaleString()} Paid)`
                              : tokenStatus?.earlyAccess?.registeredInterest
                              ? `$${parseFloat(String(tokenStatus.earlyAccess.requestedAllocationUsd)).toLocaleString()} USD Unpaid Whitelist Reservation`
                              : `${tokenStatus?.wallet?.testnetBalance ?? tokenStatus?.testnetBalance ?? 0} AVR Testnet Balance`}
                          </h4>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          tokenStatus?.earlyAccess?.isUnlocked
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : tokenStatus?.earlyAccess?.isPaidAllocation
                            ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        }`}>
                          {tokenStatus?.earlyAccess?.isUnlocked
                            ? 'UNLOCKED • REDEEMABLE'
                            : tokenStatus?.earlyAccess?.isPaidAllocation
                            ? `LOCKED (${tokenStatus?.earlyAccess?.daysRemaining || 0}d left)`
                            : 'WHITELISTED (UNPAID)'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                          <span className="text-slate-400 text-[11px]">Funded Amount Paid:</span>
                          <p className="font-bold text-slate-900 dark:text-white font-mono">
                            ${parseFloat(String(tokenStatus?.earlyAccess?.paidAllocationUsd || '0')).toLocaleString('en-US', { minimumFractionDigits: 2 })} {tokenStatus?.earlyAccess?.paidCurrency || 'USD'}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                          <span className="text-slate-400 text-[11px]">$AVR Tokens Owned:</span>
                          <p className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                            {Number(tokenStatus?.earlyAccess?.tokensAllocated || 0).toLocaleString()} AVR (@ ${Number(tokenStatus?.earlyAccess?.currentTokenPriceUsd || 0.10).toFixed(2)})
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                          <span className="text-slate-400 text-[11px]">Live Value &amp; Return:</span>
                          <p className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                            ${Number(tokenStatus?.earlyAccess?.currentValueUsd || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                            <span className="text-[10px]">
                              ({Number(tokenStatus?.earlyAccess?.unrealizedRoiPct || 0) >= 0 ? '+' : ''}
                              {Number(tokenStatus?.earlyAccess?.unrealizedRoiPct || 0).toFixed(1)}%)
                            </span>
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                          <span className="text-slate-400 text-[11px]">Unlock Date:</span>
                          <p className="font-bold text-amber-600 dark:text-amber-400 font-mono">
                            {tokenStatus?.earlyAccess?.isUnlocked
                              ? 'Unlocked Now'
                              : tokenStatus?.earlyAccess?.unlockAt
                              ? `${new Date(tokenStatus.earlyAccess.unlockAt).toLocaleDateString()} (${tokenStatus.earlyAccess.daysRemaining}d)`
                              : `${tokenStatus?.earlyAccess?.lockinDays ?? 180} days`}
                          </p>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900 text-purple-800 dark:text-purple-200 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {tokenStatus?.earlyAccess?.isUnlocked
                            ? 'Your $AVR tokens are unlocked! Redeem anytime to USD, USDT, or USDC in your wallet at live valuation.'
                            : tokenStatus?.earlyAccess?.isPaidAllocation
                            ? `Funded $AVR holdings unlock on ${new Date(tokenStatus.earlyAccess.unlockAt).toLocaleDateString()} (${tokenStatus.earlyAccess.daysRemaining} days left) for wallet redemption, plus appreciation if $AVR price rises.`
                            : 'This whitelist reservation has not deducted funds from your wallet yet. Purchase $AVR from your wallet to lock your token allocation.'}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {tokenStatus?.earlyAccess?.isPaidAllocation && (
                            <Link
                              href="/token#redeem"
                              className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs"
                            >
                              {tokenStatus?.earlyAccess?.isUnlocked ? 'Redeem to Wallet →' : 'View Unlock & Profit →'}
                            </Link>
                          )}
                          <Link
                            href="/token"
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                          >
                            {tokenStatus?.earlyAccess?.isPaidAllocation ? 'Buy More $AVR →' : 'Pay from Wallet Now →'}
                          </Link>
                        </div>
                      </div>

                      {Array.isArray(tokenStatus?.purchaseHistory) && tokenStatus.purchaseHistory.length > 0 && (
                        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Bought &amp; Redemption History ({tokenStatus.purchaseHistory.length})
                          </div>
                          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="bg-slate-50 dark:bg-slate-950 text-[10px] uppercase font-mono text-slate-500 border-b border-slate-200 dark:border-slate-800">
                                  <th className="py-2 px-3">Date</th>
                                  <th className="py-2 px-3">Reference</th>
                                  <th className="py-2 px-3">Type</th>
                                  <th className="py-2 px-3">Tokens ($AVR)</th>
                                  <th className="py-2 px-3">Price</th>
                                  <th className="py-2 px-3 text-right">Amount</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                                {tokenStatus.purchaseHistory.map((h) => (
                                  <tr key={h.id}>
                                    <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                      {new Date(h.createdAt).toLocaleDateString()}
                                    </td>
                                    <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                      {h.referenceCode}
                                    </td>
                                    <td className="py-2 px-3">
                                      <span
                                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                                          h.action === 'REDEEM'
                                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        }`}
                                      >
                                        {h.action === 'REDEEM' ? 'REDEEMED' : 'BOUGHT'}
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 font-mono font-bold text-purple-600 dark:text-purple-400 whitespace-nowrap">
                                      {h.action === 'REDEEM' ? '-' : '+'}
                                      {Number(h.tokens || 0).toLocaleString()} AVR
                                    </td>
                                    <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                                      ${Number(h.unitPriceUsd || 0).toFixed(4)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                      ${Number(h.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} {h.currency}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-6 text-center space-y-3">
                      <p className="text-xs text-slate-500">
                        You have not registered for early-access AVR token allocations or claimed testnet tokens.
                      </p>
                      <Link
                        href="/token"
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 text-white inline-block shadow-sm"
                      >
                        Open Token Portal & Join Whitelist
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* EARNINGS, YIELDS & COMMISSIONS HUB */}
        {activeTab === 'earnings' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Header & Quick Action CTAs */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-2">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Institutional Wealth &amp; Yield Distribution</span>
                </div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">Earnings, Gains &amp; Commissions Hub</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl mt-1">
                  Permanent audited record of your Digital Fixed Deposit 1% monthly yields, P2P merchant spreads, OTC broker commissions, and venture startup equity distributions.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setWithdrawModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Withdraw Earnings
                </button>
                <Link
                  href="/packages"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 hover:bg-black text-white border border-slate-700 shadow-md transition-all flex items-center gap-1.5"
                >
                  <Package className="w-4 h-4 text-emerald-400" />
                  + Deploy 1% Monthly FD
                </Link>
                <Link
                  href="/p2p"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 shadow-sm transition-all flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4 text-blue-500" />
                  P2P Desk
                </Link>
              </div>
            </div>

            {/* 4 Hero KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Total Cumulative All-Time Earnings */}
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold">Total Audited Earnings</span>
                  <Award className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
                  +${parseFloat(totalCumulativeEarnings).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] mb-1">
                    ✓ Credited to Available USD Wallet
                  </span>
                  <p className="text-[11px] text-slate-400">Withdrawable immediately via bank wire or USDT</p>
                </div>
              </div>

              {/* Card 2: Digital Fixed Deposit Yields */}
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold">Fixed Deposit Yields</span>
                  <Package className="w-4 h-4 text-teal-500" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white font-mono">
                  +${parseFloat(returnsPaid).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span>Monthly Yield Rate:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {packages.find((p) => p.status === 'ACTIVE')?.returnRatePercent || '1.0%'} / mo
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Monthly Obligation:</span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      +${parseFloat(earningsSummary?.monthlyYieldObligationUsd || '0').toFixed(2)} USD/mo
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 3: P2P & OTC Trading Margins */}
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold">P2P &amp; OTC Trading Profits</span>
                  <Users className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white font-mono">
                  +${(parseFloat(earningsSummary?.p2pTradingProfitUsd || '0') + parseFloat(earningsSummary?.otcCommissionsUsd || '0')).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span>Completed Trades:</span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      {(earningsSummary?.p2pCompletedTradesCount || 0) + (earningsSummary?.otcCompletedTradesCount || 0)} Orders
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Escrow Fees Saved:</span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      +${parseFloat(earningsSummary?.p2pFeeSavingsUsd || '0').toFixed(2)} USD
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 4: Venture Crowdfunding & Capital Gains */}
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold">Venture Equity Dividends</span>
                  <Building className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white font-mono">
                  +${parseFloat(earningsSummary?.ventureRealizedProfitsUsd || '0').toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span>Active Portfolios:</span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">{startupInvestments.length} Startups</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Paper Valuation Gains:</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      +${parseFloat(earningsSummary?.ventureUnrealizedGainsUsd || '0').toFixed(2)} USD
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* UPCOMING YIELD PAYOUT SCHEDULE BANNER */}
            {earningsSummary?.nextScheduledYieldDate && (
              <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-bold">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Scheduled Monthly Target Yield Distribution</span>
                  </div>
                  <h3 className="text-lg font-black tracking-tight">
                    Next Distribution: {new Date(earningsSummary.nextScheduledYieldDate).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                  </h3>
                  <p className="text-xs text-emerald-100 max-w-xl">
                    Estimated yield of <span className="font-mono font-bold text-white">+${parseFloat(earningsSummary.monthlyYieldObligationUsd || '0').toFixed(2)} USD</span> will automatically credit to your Available USD Wallet balance.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="p-3 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 text-center min-w-[100px]">
                    <span className="text-[10px] text-emerald-100 uppercase tracking-wider block font-bold">Countdown</span>
                    <span className="text-xl font-black font-mono">
                      {earningsSummary.daysUntilNextYield} {earningsSummary.daysUntilNextYield === 1 ? 'Day' : 'Days'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPortfolioSubTab('FD');
                      setActiveTab('packages');
                    }}
                    className="px-4 py-3 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-bold transition-all shadow-md cursor-pointer"
                  >
                    View Packages →
                  </button>
                </div>
              </div>
            )}

            {/* Interactive Stream Filter Pills */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
              <div className="flex items-center gap-2">
                {[
                  { key: 'ALL', label: 'All Earnings Streams' },
                  { key: 'FD', label: `Fixed Deposit Yields (${packages.reduce((acc, p) => acc + (p.returns?.length || 0), 0) || earningsSummary?.fdYieldsCount || 0})` },
                  { key: 'P2P_OTC', label: `P2P & OTC Trading Margins (${(earningsSummary?.p2pCompletedTradesCount || 0) + (earningsSummary?.otcCompletedTradesCount || 0)})` },
                  { key: 'VENTURE', label: `Venture Equity Distributions (${startupInvestments.length})` },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setEarningsSubTab(f.key as any)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      earningsSubTab === f.key
                        ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setTxTypeFilter('ALL_EARNINGS');
                  setActiveTab('transactions');
                }}
                className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>Full Ledger Audit View</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Stream Table */}
            <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              {(() => {
                const streamItems = transactions.filter((tx) => {
                  if (earningsSubTab === 'FD') return tx.type === 'MONTHLY_RETURN';
                  if (earningsSubTab === 'P2P_OTC') return tx.type === 'P2P_TRANSFER_IN' || tx.type === 'OTC_TRADE';
                  if (earningsSubTab === 'VENTURE') return tx.type === 'INVESTMENT_DISTRIBUTION' || tx.type === 'INVESTMENT_PROFIT_SHARE';
                  return ['MONTHLY_RETURN', 'INVESTMENT_DISTRIBUTION', 'INVESTMENT_PROFIT_SHARE', 'P2P_TRANSFER_IN', 'OTC_TRADE', 'COMMISSION'].includes(tx.type);
                });

                if (streamItems.length === 0) {
                  return (
                    <div className="text-center py-12 text-slate-400 text-xs space-y-2">
                      <Sparkles className="w-8 h-8 mx-auto text-emerald-500/50" />
                      <p className="font-semibold text-slate-600 dark:text-slate-300">
                        No credited earnings recorded under this filter yet.
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Monthly returns from active FD packages automatically credit on the 1st of every month.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-semibold">
                      <tr>
                        <th className="pb-3">Reference / Code</th>
                        <th className="pb-3">Credit Date</th>
                        <th className="pb-3">Earning Source</th>
                        <th className="pb-3">Amount Credited</th>
                        <th className="pb-3">Settlement Balance After</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3 text-right">Ledger Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {streamItems.slice(0, 50).map((item) => {
                        const isMonthlyReturn = item.type === 'MONTHLY_RETURN';
                        const isVenture = item.type === 'INVESTMENT_DISTRIBUTION' || item.type === 'INVESTMENT_PROFIT_SHARE';
                        const isP2p = item.type === 'P2P_TRANSFER_IN';
                        const isOtc = item.type === 'OTC_TRADE';

                        return (
                          <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              <div>{item.transactionCode}</div>
                              {item.notes && (
                                <div className="text-[10px] text-slate-400 font-sans font-normal truncate max-w-[220px]">
                                  {item.notes}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 text-slate-500 whitespace-nowrap" title={new Date(item.createdAt).toISOString()}>
                              {(() => {
                                const dt = formatExactDateTime(item.createdAt);
                                return (
                                  <div>
                                    <div className="font-semibold text-slate-700 dark:text-slate-300">{dt.date}</div>
                                    <div className="font-mono text-[10px] text-slate-400">{dt.time}</div>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-3.5">
                              {isMonthlyReturn ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-extrabold text-[11px] border border-emerald-500/30">
                                  <Sparkles className="w-3 h-3 text-emerald-500" /> Fixed Deposit 1% Yield
                                </span>
                              ) : isVenture ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-extrabold text-[11px] border border-amber-500/30">
                                  <Building className="w-3 h-3 text-amber-500" /> Venture Dividend Payout
                                </span>
                              ) : isP2p ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 font-bold text-[11px] border border-blue-500/30">
                                  <Users className="w-3 h-3 text-blue-500" /> P2P Escrow Release / Settle
                                </span>
                              ) : isOtc ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/80 text-cyan-800 dark:text-cyan-300 font-bold text-[11px] border border-cyan-500/30">
                                  <Award className="w-3 h-3 text-cyan-500" /> OTC Broker Commission
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
                                  {item.type.replace(/_/g, ' ')}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 font-mono font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap text-sm">
                              +{item.currency === 'USD' ? `$${parseFloat(item.amount).toFixed(2)} USD` : `${parseFloat(item.amount).toFixed(2)} ${item.currency}`}
                            </td>
                            <td className="py-3.5 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {parseFloat(item.balanceAfter).toFixed(2)} {item.currency}
                            </td>
                            <td className="py-3.5">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                                ✓ CREDITED
                              </span>
                            </td>
                            <td className="py-3.5 text-right font-mono">
                              <button
                                type="button"
                                onClick={() => {
                                  setTxSearch(item.transactionCode);
                                  setActiveTab('transactions');
                                }}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                              >
                                View in Ledger →
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>


        )}

        {/* TRANSACTIONS TAB */}
        {activeTab === 'transactions' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold">Complete Financial Ledger</h3>
                <p className="text-xs text-slate-500">Permanent and audited double-entry transaction records</p>
              </div>

              <button
                onClick={handleExportStatementCsv}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                title="Download complete transaction statement"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            {/* Audited Cumulative Earnings Strip & Quick Filter Pills */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-500/25 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Audited Cumulative Earnings Credited</div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono">
                    +${parseFloat(totalCumulativeEarnings).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Fixed Deposits: +${parseFloat(returnsPaid).toFixed(2)} USD • P2P &amp; OTC Spreads: +${(parseFloat(earningsSummary?.p2pTradingProfitUsd || '0') + parseFloat(earningsSummary?.otcCommissionsUsd || '0')).toFixed(2)} USD
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTxTypeFilter('ALL_EARNINGS')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    txTypeFilter === 'ALL_EARNINGS'
                      ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/50'
                      : 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Earnings &amp; Yields Only</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTxTypeFilter('MONTHLY_RETURN')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    txTypeFilter === 'MONTHLY_RETURN'
                      ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/50'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  FD Yields
                </button>
                <button
                  type="button"
                  onClick={() => setTxTypeFilter('P2P_TRANSFER_IN')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    txTypeFilter === 'P2P_TRANSFER_IN'
                      ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-500/50'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  P2P Inbound
                </button>
                {txTypeFilter && (
                  <button
                    type="button"
                    onClick={() => setTxTypeFilter('')}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 transition-all cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('earnings')}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-black transition-all cursor-pointer ml-auto sm:ml-0"
                >
                  Open Earnings Hub →
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by transaction reference code..."
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <select
                value={txCurrencyFilter}
                onChange={(e) => setTxCurrencyFilter(e.target.value)}
                className="w-full sm:w-44 px-3 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="">All Currencies</option>
                <option value="USD">USD (US Dollar)</option>
                <option value="USDT">USDT (Tether)</option>
                <option value="EUR">EUR (Euro)</option>
                <option value="GEL">GEL (Lari)</option>
                <option value="INR">INR (Rupee)</option>
              </select>

              <select
                value={txTypeFilter}
                onChange={(e) => setTxTypeFilter(e.target.value)}
                className="w-full sm:w-56 px-3 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Movement Types</option>
                <option value="ALL_EARNINGS" className="bg-white dark:bg-slate-900 font-bold text-emerald-600 dark:text-emerald-400">💰 All Earnings &amp; Gains Only</option>
                <option value="MONTHLY_RETURN" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">FD Monthly Yields (Returns)</option>
                <option value="P2P_TRANSFER_IN" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">P2P Escrow Inbound / Settle</option>
                <option value="OTC_TRADE" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">OTC Trades &amp; Broker Commissions</option>
                <option value="INVESTMENT_DISTRIBUTION" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Venture Equity Profit Share</option>
                <option value="DEPOSIT" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Deposits</option>
                <option value="PACKAGE_PURCHASE" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Package Purchases</option>
                <option value="P2P_TRANSFER_OUT" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">P2P Outbound</option>
                <option value="WITHDRAWAL_REQUEST" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Withdrawals</option>
              </select>
            </div>

            <ListingDateFilterAndExport
              startDate={txDateFilter.startDate}
              endDate={txDateFilter.endDate}
              onStartDateChange={txDateFilter.setStartDate}
              onEndDateChange={txDateFilter.setEndDate}
              activePreset={txDateFilter.activePreset}
              onPresetSelect={txDateFilter.setPreset}
              onClear={txDateFilter.clearFilter}
              isFiltered={txDateFilter.isFiltered}
              totalFilteredCount={filteredTransactions.length}
              totalOriginalCount={transactions.length}
              onExportCsv={handleExportStatementCsv}
              onExportJson={handleExportStatementJson}
              onPrintPdf={handlePrintStatementPdf}
              itemLabel="transactions"
            />

            <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              {filteredTransactions.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  No transaction records matched the current filter criteria.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="pb-3">Reference Code</th>
                      <th className="pb-3">Date</th>
                      <th className="pb-3">Type</th>
                      <th className="pb-3">Amount</th>
                      <th className="pb-3">Balance Before</th>
                      <th className="pb-3">Balance After</th>
                      <th className="pb-3">On-Chain / BSCScan Verification</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {txPagination.pagedItems.map((tx) => {
                      const explorer = getExplorerInfo(tx.settlementReference, tx.currency);
                      const isUsd = tx.currency === 'USD';
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            <div>{tx.transactionCode}</div>
                            {tx.notes && (
                              <div className="text-[10px] text-slate-400 font-sans font-normal truncate max-w-[220px]">
                                {tx.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-3 text-slate-500 whitespace-nowrap" title={new Date(tx.createdAt).toISOString()}>
                            {(() => {
                              const dt = formatExactDateTime(tx.createdAt);
                              return (
                                <div>
                                  <div className="font-semibold text-slate-700 dark:text-slate-300">{dt.date}</div>
                                  <div className="font-mono text-[10px] text-slate-400">{dt.time}</div>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-3 font-bold text-slate-900 dark:text-white">
                            {tx.type === 'MONTHLY_RETURN' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-extrabold text-[11px] border border-emerald-500/30">
                                <Sparkles className="w-3 h-3 text-emerald-500" /> FD YIELD PAID
                              </span>
                            ) : tx.type === 'INVESTMENT_DISTRIBUTION' || tx.type === 'INVESTMENT_PROFIT_SHARE' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-extrabold text-[11px] border border-amber-500/30">
                                <Building className="w-3 h-3 text-amber-500" /> VENTURE PROFIT
                              </span>
                            ) : tx.type === 'P2P_TRANSFER_IN' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 font-bold text-[11px] border border-blue-500/30">
                                <Users className="w-3 h-3 text-blue-500" /> P2P ESCROW IN
                              </span>
                            ) : tx.type === 'OTC_TRADE' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/80 text-cyan-800 dark:text-cyan-300 font-bold text-[11px] border border-cyan-500/30">
                                <Award className="w-3 h-3 text-cyan-500" /> OTC TRADE
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                                {tx.type.replace(/_/g, ' ')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {['MONTHLY_RETURN', 'INVESTMENT_DISTRIBUTION', 'INVESTMENT_PROFIT_SHARE', 'P2P_TRANSFER_IN', 'PRINCIPAL_RELEASE'].includes(tx.type) ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-black">
                                +{isUsd ? `$${parseFloat(tx.amount).toFixed(2)} USD` : `${parseFloat(tx.amount).toFixed(2)} ${tx.currency}`}
                              </span>
                            ) : (
                              <span>{isUsd ? `$${parseFloat(tx.amount).toFixed(2)} USD` : `${parseFloat(tx.amount).toFixed(2)} ${tx.currency}`}</span>
                            )}
                          </td>
                          <td className="py-3 font-mono text-slate-500 whitespace-nowrap">
                            {parseFloat(tx.balanceBefore).toFixed(2)} {tx.currency}
                          </td>
                          <td className="py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {parseFloat(tx.balanceAfter).toFixed(2)} {tx.currency}
                          </td>
                          <td className="py-3 font-mono">
                            {explorer?.isCrypto ? (
                              <a
                                href={explorer.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 transition-all shadow-sm group"
                                title={`Verify on ${explorer.name}: ${explorer.hash}`}
                              >
                                <span>{explorer.shortHash}</span>
                                <span className="text-[9px] uppercase font-sans font-extrabold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200">
                                  {explorer.name}
                                </span>
                                <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                              </a>
                            ) : tx.settlementReference && /^INV-/i.test(tx.settlementReference) ? (
                              (() => {
                                const matchedInv = startupInvestments.find(
                                  (s) => s.investmentCode === tx.settlementReference
                                );
                                return matchedInv ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedStartupDetail(matchedInv)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 cursor-pointer"
                                  >
                                    <span>{tx.settlementReference}</span>
                                    <span className="font-sans font-semibold">
                                      · {(matchedInv.listing?.companyName || matchedInv.companyName || '').split(' ')[0]} →
                                    </span>
                                  </button>
                                ) : (
                                  <span className="text-slate-400 text-xs font-mono">{tx.settlementReference}</span>
                                );
                              })()
                            ) : (
                              <span className="text-slate-400 text-xs font-mono">
                                {tx.settlementReference || '—'}
                              </span>
                            )}
                          </td>
                          <td className="py-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              {tx.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              )}
              {filteredTransactions.length > 0 && (
                <PaginationControls
                  currentPage={txPagination.page}
                  totalItems={filteredTransactions.length}
                  pageSize={txPagination.pageSize}
                  onPageChange={txPagination.setPage}
                  onPageSizeChange={txPagination.setPageSize}
                  itemLabel="transactions"
                  theme="auto"
                />
              )}
            </div>
          </div>


        )}

        {/* WITHDRAWALS TAB */}
        {activeTab === 'withdrawals' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold">Withdrawal Queue &amp; Settlement</h3>
                <p className="text-xs text-slate-500">
                  Withdraw available USD, USDT (BEP20 BNB Smart Chain), or matured FD principal to your crypto wallet or linked bank account
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWthMethod('USDT_WALLET');
                    setWthCryptoNetwork('BEP20');
                    setWithdrawModalOpen(true);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer"
                >
                  + USDT (BEP20)
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawModalOpen(true)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-emerald-600 text-white shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Request Settlement
                </button>
              </div>
            </div>

            {/* Available Withdrawable Balances Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                  <span>Available USD Wallet</span>
                  <Wallet className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  ${availUsdNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawModalOpen(true);
                    setTimeout(() => {
                      setWthSource('USD_WALLET');
                      setWthCurrency('USD');
                    }, 0);
                  }}
                  className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Withdraw USD Balance →
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                  <span>Available USDT Wallet</span>
                  <Coins className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  {availUsdtNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setWthMethod('USDT_WALLET');
                      setWthCryptoNetwork('BEP20');
                      setWithdrawModalOpen(true);
                      setTimeout(() => {
                        setWthSource('USDT_WALLET_BAL');
                        setWthCurrency('USDT');
                      }, 0);
                    }}
                    className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Withdraw USDT (BEP20) →
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                  <span>FD Package Principal</span>
                  <Lock className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  ${parseFloat(lockedPrincipal).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </div>
                <p className="text-[11px] text-slate-500">
                  {maturedPackagesList.length} matured • {packages.length} total package(s)
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                  <span>Pending Settlements</span>
                  <Clock className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-xl font-black font-mono text-amber-600 dark:text-amber-400">
                  ${parseFloat(pendingWth).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </div>
                <p className="text-[11px] text-slate-500">15-day administrative clearing</p>
              </div>
            </div>

            {/* Linked Real Bank Accounts for Direct Fiat Settlement */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Landmark className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Linked Real Bank Accounts ({savedBankAccounts.length})
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Withdraw your money directly to your domestic checking, savings, or international SWIFT bank account
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('bank_details')}
                  className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Link / Manage Real Bank Accounts</span>
                </button>
              </div>

              {savedBankAccounts.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-slate-500">No real bank accounts linked yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bank_details')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs shadow-sm cursor-pointer"
                  >
                    + Add Your Real Bank Account
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {savedBankAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                        acc.isDefault
                          ? 'border-emerald-500/50 bg-emerald-500/5 ring-1 ring-emerald-500/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-xs text-slate-900 dark:text-white truncate">
                            {acc.bankName}
                          </span>
                          {acc.isDefault && (
                            <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {acc.iban ? acc.iban.slice(-4) : acc.accountNumber.slice(-4)} • {acc.currency} {acc.accountType}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {acc.payoutRail === 'LOCAL' ? `ABA Routing: ${acc.routingNumber || 'N/A'}` : `SWIFT: ${acc.swiftCode || 'N/A'}`}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setWthMethod('BANK_TRANSFER');
                          setWthBankName(acc.bankName);
                          setWthIban(acc.iban || acc.accountNumber);
                          setWthSwift(acc.swiftCode || acc.routingNumber || '');
                          setSelectedBankAccountId(acc.id);
                          setWithdrawModalOpen(true);
                        }}
                        className="w-full py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all active:scale-[0.98]"
                      >
                        <span>Withdraw to This Account</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {withdrawals.length === 0 ? (
              <div className="p-6 sm:p-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-slate-400 text-xs">
                No withdrawal requests on record.
              </div>
            ) : (
              <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    Withdrawal Requests ({filteredWithdrawals.length} of {withdrawals.length})
                  </h4>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={wthSearch}
                      onChange={(e) => setWthSearch(e.target.value)}
                      placeholder="Search WTH-, method, status..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <ListingDateFilterAndExport
                  startDate={wthDateFilter.startDate}
                  endDate={wthDateFilter.endDate}
                  onStartDateChange={wthDateFilter.setStartDate}
                  onEndDateChange={wthDateFilter.setEndDate}
                  activePreset={wthDateFilter.activePreset}
                  onPresetSelect={wthDateFilter.setPreset}
                  onClear={wthDateFilter.clearFilter}
                  isFiltered={wthDateFilter.isFiltered}
                  totalFilteredCount={filteredWithdrawals.length}
                  totalOriginalCount={withdrawals.length}
                  onExportCsv={handleExportUserWithdrawalsCsv}
                  itemLabel="withdrawals"
                />

                {filteredWithdrawals.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No withdrawal requests match &ldquo;{wthSearch}&rdquo;.
                  </div>
                ) : (
                <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="pb-3">Request Code</th>
                      <th className="pb-3">Withdrawn From</th>
                      <th className="pb-3">Gross Requested</th>
                      <th className="pb-3">Fee &amp; Estimated Net</th>
                      <th className="pb-3">Network &amp; Destination</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3">Date &amp; Exact Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {wthPagination.pagedItems.map((w) => {
                      let details: any = {};
                      try {
                        details = typeof w.payoutDetails === 'string' ? JSON.parse(w.payoutDetails) : (w.payoutDetails || {});
                      } catch {
                        details = {};
                      }
                      const netName = details?.network || (details?.address?.startsWith('0x') ? 'BEP20' : details?.address?.startsWith('T') ? 'TRC20' : '');
                      const sourceLabel =
                        details?.sourceBalanceLabel ||
                        (w.withdrawalType === 'PRINCIPAL_RELEASE'
                          ? 'Matured FD Principal'
                          : w.currency === 'USDT'
                          ? 'Available USDT Wallet'
                          : 'Available USD Wallet');
                      const dt = formatExactDateTime(w.createdAt);
                      return (
                        <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 font-mono font-bold text-amber-600">
                            <div>{w.requestCode}</div>
                            {w.settlementReference && (
                              <div className="text-[10px] font-mono text-slate-500 truncate max-w-[130px]">
                                Ref: {w.settlementReference}
                              </div>
                            )}
                          </td>
                          <td className="py-3">
                            <div className="font-bold text-slate-900 dark:text-white">{sourceLabel}</div>
                            {w.packageCode && (
                              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                                {w.packageCode}
                              </span>
                            )}
                          </td>
                          <td className="py-3 font-mono font-bold whitespace-nowrap">
                            {w.currency === 'USD' ? '$' : ''}
                            {parseFloat(w.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {w.currency}
                          </td>
                          <td className="py-3 font-mono text-xs whitespace-nowrap">
                            {details?.withdrawalFeeAmount ? (
                              <div>
                                <div className="text-rose-500 font-bold text-[10px]">
                                  Fee: -${parseFloat(details.withdrawalFeeAmount).toFixed(2)} ({details.withdrawalFeePct || 5.0}%)
                                </div>
                                <div className="font-black text-emerald-600 dark:text-emerald-400">
                                  Net: ~${parseFloat(details.netSettlementAmount || details.estimatedPayoutAmount || w.amount).toFixed(2)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400 text-[11px]">—</span>
                            )}
                          </td>
                          <td className="py-3">
                            {w.payoutMethod === 'USDT_WALLET' ? (
                              <div className="space-y-0.5">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  USDT • {netName || 'BEP20'}
                                </span>
                                {details?.address && (
                                  <div className="text-[10px] font-mono text-slate-500 truncate max-w-[160px]" title={details.address}>
                                    {details.address.slice(0, 8)}...{details.address.slice(-6)}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-black uppercase bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                  {w.payoutMethod.replace(/_/g, ' ')}
                                </span>
                                {details?.bankName && (
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[180px]">
                                    {details.bankName}
                                  </div>
                                )}
                                {(details?.iban || details?.accountNumber) && (
                                  <div className="text-[10px] font-mono text-slate-400">
                                    Acct: ••••{(details.iban || details.accountNumber).slice(-4)}
                                    {details.swift ? ` • ${details.swift}` : ''}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                w.status === 'SETTLED'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : w.status === 'REJECTED'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              }`}
                            >
                              {w.status}
                            </span>
                          </td>
                          <td className="py-3 text-slate-400 whitespace-nowrap" title={new Date(w.createdAt).toISOString()}>
                            <div className="font-semibold text-slate-700 dark:text-slate-300">{dt.date}</div>
                            <div className="font-mono text-[10px] text-slate-400">{dt.time}</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
                )}
                <PaginationControls
                  currentPage={wthPagination.page}
                  totalItems={filteredWithdrawals.length}
                  pageSize={wthPagination.pageSize}
                  onPageChange={wthPagination.setPage}
                  onPageSizeChange={wthPagination.setPageSize}
                  itemLabel="withdrawals"
                  theme="auto"
                />
              </div>
            )}
          </div>
        )}

        {/* ACCOUNT & QR TRANSFERS TAB */}
        {(activeTab === 'transfers' || (activeTab as string) === 'p2p') && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold">Account &amp; QR Transfers</h3>
                <p className="text-xs text-slate-500">Instant zero-fee account-to-account settlement via Avora Account Number or personal QR code</p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => {
                    setQrModalTab('RECEIVE');
                    setQrModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>My QR Code</span>
                </button>
                <button
                  onClick={() => {
                    setQrModalTab('SEND');
                    setQrModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Send Transfer</span>
                </button>
              </div>
            </div>

            {/* Quick Hero Banner: Account Number & Scannable QR Access */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white border border-slate-800 shadow-xl relative overflow-hidden flex flex-col justify-between">
                <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-44 h-44 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
                <div className="space-y-3 relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Avora Clearing Network
                    </span>
                    <span className="text-[11px] text-emerald-400 font-bold">0.00% Transfer Fee</span>
                  </div>

                  <div>
                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Your Avora Account Number</span>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-xl sm:text-2xl font-black font-mono tracking-tight text-white">{userAccountNumber}</span>
                      <button
                        onClick={handleCopyAccount}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 transition-colors"
                        title="Copy Account Number"
                      >
                        {accountCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-300 flex items-center gap-2">
                    <span className="text-slate-400">Account Holder:</span>
                    <span className="font-semibold text-white">
                      {user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : (user?.email || 'Valued Client')}
                    </span>
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between relative z-10">
                  <span className="text-[11px] text-slate-400">Instant internal bank settlement</span>
                  <button
                    onClick={() => {
                      setQrModalTab('RECEIVE');
                      setQrModalOpen(true);
                    }}
                    className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                  >
                    <span>View Full QR Code</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Quick Send Card */}
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center">
                      <Send className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold">Account-to-Account Transfer</h4>
                      <p className="text-[11px] text-slate-500">Send USD balance directly to another Avora account</p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Recipient Account Number or Registered Email</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="e.g. AVR-7829-4102 or client@domain.com"
                        value={p2pRecipientInput}
                        onChange={(e) => setP2PRecipientInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                      />
                      <button
                        onClick={() => {
                          if (p2pRecipientInput.trim()) {
                            setQrInitialRecipient(p2pRecipientInput.trim());
                          }
                          setQrModalTab('SEND');
                          setQrModalOpen(true);
                        }}
                        className="px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 shadow-sm transition-colors cursor-pointer"
                      >
                        Continue
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Available Balance: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">${parseFloat(usdBalance || '0').toLocaleString(undefined, { minimumFractionDigits: 2 })} USD</strong></span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">Zero Commission</span>
                </div>
              </div>
            </div>

            {/* Saved Payees Card */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-sm font-bold">Saved Payees &amp; Recent Contacts</h4>
                </div>
                <span className="text-xs text-slate-400">{savedPayees.length} saved</span>
              </div>

              {savedPayees.length === 0 ? (
                <div className="text-center py-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                  <p className="text-xs text-slate-400">No saved payees yet. Complete a transfer to save frequent contacts for 1-click access.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {savedPayees.map((payee) => (
                    <div
                      key={payee.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 flex items-center justify-between hover:border-emerald-500/30 transition-all"
                    >
                      <div className="space-y-0.5 truncate mr-2">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{payee.name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{payee.accountNumber || payee.identifier}</div>
                      </div>
                      <button
                        onClick={() => {
                          setP2PRecipientInput(payee.accountNumber || payee.identifier);
                          setQrModalTab('SEND');
                          setQrModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shrink-0 cursor-pointer"
                      >
                        Send
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Distinct P2P Escrow Market Section */}
            <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      External P2P Escrow Exchange
                    </h4>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">Marketplace</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Looking to buy or sell USDT using local domestic bank accounts (LKR, INR, AED, EUR, USD)? Trade securely via the escrow exchange.
                  </p>
                </div>
              </div>
              <Link
                href="/p2p"
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white font-bold text-xs whitespace-nowrap shadow-sm shrink-0 flex items-center gap-1.5 transition-colors"
              >
                <span>Open P2P Market</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>


        )}

        {/* NOTIFICATIONS CENTER TAB */}
        {activeTab === 'notifications' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
              <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Unread Updates</span>
                <div className="text-xl font-black text-slate-900 dark:text-white">
                  {notifSummary.unreadCount}
                  <span className="text-xs font-semibold text-slate-400 ml-1">
                    / {notifSummary.totalCount}
                  </span>
                </div>
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                  Real-time sync active
                </p>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">P2P Trading</span>
                <div className="text-xl font-black text-violet-600 dark:text-violet-400">
                  {notifSummary.p2pCount ?? 0}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  Escrow orders &amp; trades
                </p>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Currency Swap</span>
                <div className="text-xl font-black text-cyan-600 dark:text-cyan-400">
                  {notifSummary.swapCount ?? 0}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  Instant FX &amp; conversions
                </p>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Support &amp; Tickets</span>
                <div className="text-xl font-black text-sky-600 dark:text-sky-400">
                  {notifSummary.supportCount}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  Replies &amp; venture notes
                </p>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">FD &amp; Monthly Yields</span>
                <div className="text-xl font-black text-amber-600 dark:text-amber-400">
                  {notifSummary.fdCount}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  1% yield credits &amp; maturities
                </p>
              </div>

              <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Funding &amp; Wires</span>
                <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                  {notifSummary.depositWithdrawalCount + notifSummary.transactionCount}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  Deposits, withdrawals, tx
                </p>
              </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Bell className="w-5 h-5 text-emerald-500" />
                    <span>Customer Notification Center</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Every ticket response, FD lifecycle event, deposit/withdrawal approval, and completed transfer in one timeline.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={syncCustomerNotifications}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                  {notifSummary.unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllNotificationsRead}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark All Read ({notifSummary.unreadCount})</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: 'ALL', label: `All (${notifSummary.totalCount})` },
                    { key: 'UNREAD', label: `Unread (${notifSummary.unreadCount})` },
                    { key: 'P2P', label: `P2P Trading (${notifSummary.p2pCount ?? 0})` },
                    { key: 'SWAP', label: `Currency Swap (${notifSummary.swapCount ?? 0})` },
                    { key: 'OTC', label: `OTC Desk (${notifSummary.otcCount ?? 0})` },
                    { key: 'SUPPORT', label: `Tickets (${notifSummary.supportCount})` },
                    { key: 'FD_PACKAGE', label: `FD & Yields (${notifSummary.fdCount})` },
                    { key: 'DEPOSIT', label: 'Deposits' },
                    { key: 'WITHDRAWAL', label: 'Withdrawals' },
                    { key: 'TRANSACTION', label: `Transfers & Tx (${notifSummary.transactionCount})` },
                    { key: 'ACCOUNT', label: `Account & KYC (${notifSummary.accountCount})` },
                  ].map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setNotifCategoryFilter(pill.key as any)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        notifCategoryFilter === pill.key
                          ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={notifSearch}
                    onChange={(e) => setNotifSearch(e.target.value)}
                    placeholder="Search reference code, title, status..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Feed Cards */}
              {(() => {
                if (filteredNotifications.length === 0) {
                  return (
                    <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto opacity-80" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        No notifications match the current filter.
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        New ticket replies, FD payouts, deposits, withdrawals, and transfers will appear here automatically.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {notifPagination.pagedItems.map((item) => {
                      const visual = getNotificationVisuals(item);
                      const Icon = visual.Icon;
                      const severityAccent =
                        item.severity === 'CRITICAL'
                          ? 'border-l-rose-500'
                          : item.severity === 'WARNING'
                          ? 'border-l-amber-500'
                          : item.severity === 'SUCCESS'
                          ? 'border-l-emerald-500'
                          : 'border-l-sky-500';
                      return (
                        <div
                          key={item.id}
                          className={`p-4 rounded-2xl border border-l-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${severityAccent} ${
                            !item.isRead
                              ? 'bg-emerald-500/[0.05] border-emerald-500/30 dark:bg-emerald-500/[0.07]'
                              : 'bg-slate-50/70 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${visual.badgeClass}`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${visual.badgeClass}`}
                                >
                                  {visual.label}
                                </span>
                                {!item.isRead && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black uppercase">
                                    New
                                  </span>
                                )}
                                {item.referenceCode && (
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                                    {item.referenceCode}
                                  </span>
                                )}
                                {item.amount && item.currency && (
                                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                    {item.amount} {item.currency}
                                  </span>
                                )}
                                {item.status && (
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                    {item.status.replace(/_/g, ' ')}
                                  </span>
                                )}
                                <span className="text-[11px] text-slate-400">
                                  {new Date(item.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                {item.title}
                              </h4>
                              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                {item.message}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 sm:pl-2">
                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={() => handleMarkNotificationRead(item, false)}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Mark Read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleMarkNotificationRead(item, true)}
                              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <span>{item.actionLabel}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    <PaginationControls
                      currentPage={notifPagination.page}
                      totalItems={filteredNotifications.length}
                      pageSize={notifPagination.pageSize}
                      onPageChange={notifPagination.setPage}
                      onPageSizeChange={notifPagination.setPageSize}
                      itemLabel="notifications"
                      theme="auto"
                    />
                  </div>
                );
              })()}
            </div>
          </div>


        )}

        {/* SUPPORT TICKETS TAB */}
        {activeTab === 'support' && (
          <div className="space-y-6">
            <SupportTicketModule onTicketCreated={fetchDashboardData} />
          </div>
        )}

        {/* SECURITY & 2FA TAB */}
        {activeTab === 'security' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-bold">Security &amp; Financial Risk Controls</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Manage TOTP two-factor authentication and withdrawal safety locks</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {/* Card 1: 2FA */}
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 shrink-0 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold">Two-Factor Authentication (TOTP)</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Google Authenticator or Authy</p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Enforces 6-digit cryptographic verification on withdrawals and internal P2P transfers.
                  </p>
                </div>

                {user?.twoFactorEnabled ? (
                  <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>2FA is Active and Protecting Your Account</span>
                  </div>
                ) : (
                  <button
                    onClick={handleStart2FASetup}
                    className="w-full py-3 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-colors cursor-pointer"
                  >
                    Configure Authenticator App
                  </button>
                )}
              </div>

              {/* Card 2: 24h Cooldown */}
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 shrink-0 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold">24-Hour Security Cooldown</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Automated Account Hijack Defense</p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Whenever security credentials or passwords are updated, Avora Bank engages a mandatory 24-hour moratorium on outbound transfers to prevent account takeover.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  Status:{' '}
                  {user?.isWithdrawalLocked ? (
                    <span className="font-bold text-amber-500">Lock Active (Moratorium Engaged)</span>
                  ) : (
                    <span className="font-bold text-emerald-500">Clear • Standard Payout Window</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* ========================================================================= */}
      {/* MODAL: P2P TRANSFER (WITH SAFEGUARDS & ACCOUNT NUMBER) */}
      {/* ========================================================================= */}
      {p2pModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 relative my-auto">
            <button
              onClick={() => {
                setP2PModalOpen(false);
                setP2PPreview(null);
                setP2PError(null);
                setP2PSuccess(null);
              }}
              className="absolute right-5 top-5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black">Account-to-Account Transfer</h3>
                <p className="text-xs text-slate-500">Zero fees between registered Avora Bank accounts</p>
              </div>
            </div>

            {p2pSuccess && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-xs text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{p2pSuccess}</span>
              </div>
            )}

            {p2pError && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{p2pError}</span>
              </div>
            )}

            {!p2pPreview ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    Recipient Account Number or Registered Email
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. AVR-7829-4102 or client@domain.com"
                      value={p2pRecipientInput}
                      onChange={(e) => setP2PRecipientInput(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                    <button
                      type="button"
                      disabled={p2pLookupLoading || !p2pRecipientInput.trim()}
                      onClick={handleLookupRecipient}
                      className="px-4 py-2.5 rounded-xl font-bold text-xs bg-slate-900 dark:bg-emerald-600 text-white shrink-0 disabled:opacity-50"
                    >
                      {p2pLookupLoading ? 'Checking...' : 'Verify'}
                    </button>
                  </div>
                </div>

                {savedPayees.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400">Quick select from Saved Payees:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {savedPayees.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setP2PRecipientInput(p.accountNumber || p.identifier);
                          }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950 text-slate-700 dark:text-slate-300 transition-colors"
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleExecuteP2PTransfer} className="space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/40 border border-emerald-500/30 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Recipient Verified:</span>
                    <button
                      type="button"
                      onClick={() => setP2PPreview(null)}
                      className="text-[10px] text-slate-500 underline"
                    >
                      Change
                    </button>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{p2pPreview.fullName}</div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                    {p2pPreview.accountNumber ? `${p2pPreview.accountNumber} • ` : ''}{p2pPreview.emailMasked}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    Currency &amp; Amount to Send
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={p2pCurrency}
                      onChange={(e) => setP2PCurrency(e.target.value)}
                      className="col-span-1 px-3 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 outline-none"
                    >
                      <option value="USD">USD</option>
                      <option value="USDT">USDT</option>
                      <option value="USDC">USDC</option>
                      <option value="EUR">EUR</option>
                      <option value="GEL">GEL</option>
                      <option value="INR">INR</option>
                      <option value="BTC">BTC</option>
                      <option value="ETH">ETH</option>
                    </select>
                    <input
                      type="number"
                      step={['BTC', 'ETH'].includes(p2pCurrency) ? '0.000001' : '0.01'}
                      min={['BTC', 'ETH'].includes(p2pCurrency) ? '0.000001' : ['USD', 'USDT', 'USDC'].includes(p2pCurrency) ? String(p2pMinTransferUsd) : '0.01'}
                      placeholder={['BTC', 'ETH'].includes(p2pCurrency) ? 'e.g. 0.01' : `Min: ${p2pMinTransferUsd} USD equiv`}
                      value={p2pAmount}
                      onChange={(e) => setP2PAmount(e.target.value)}
                      required
                      className="col-span-2 w-full px-4 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-base font-bold"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Available {p2pCurrency}: {parseFloat(wallet?.balances?.find((b) => b.currency === p2pCurrency)?.availableBalance || '0').toFixed(['BTC', 'ETH'].includes(p2pCurrency) ? 6 : 2)} • Min transfer: ${p2pMinTransferUsd.toLocaleString()} USD equiv • Daily limit: ${p2pDailyLimitUsd.toLocaleString()} USD equiv/24h
                  </span>
                </div>

                {user?.twoFactorEnabled && (
                  <div>
                    <label className="block text-xs font-bold mb-1.5">
                      6-Digit Two-Factor Authentication Code
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="000000"
                      value={p2p2FACode}
                      onChange={(e) => setP2P2FACode(e.target.value)}
                      required
                      className="w-full px-4 py-2.5 rounded-xl text-center text-sm font-mono tracking-widest border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="savePayee"
                    checked={savePayeeCheck}
                    onChange={(e) => setSavePayeeCheck(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <label htmlFor="savePayee" className="text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    Save recipient to Saved Payees directory
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={p2pTransferLoading || !p2pAmount}
                  className="w-full py-3.5 rounded-2xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors shadow-md"
                >
                  {p2pTransferLoading ? 'Executing double-entry transfer...' : `Confirm & Transfer ${p2pAmount || '0'} ${p2pCurrency}`}
                </button>
              </form>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
              <Link
                href="/p2p"
                className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center justify-center gap-1"
              >
                Go to Avora P2P Escrow &amp; OTC Trading Board
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: SUPPORT TICKET */}
      {/* ========================================================================= */}
      {ticketModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 relative my-auto">
            <button
              onClick={() => setTicketModalOpen(false)}
              className="absolute right-5 top-5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">Raise Support Ticket</h3>
              <p className="text-xs text-slate-500">Direct thread with Avora Bank operations and compliance sub-admins</p>
            </div>

            {ticketSuccess && (
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-xs text-emerald-700 dark:text-emerald-300 font-bold">
                {ticketSuccess}
              </div>
            )}

            <form onSubmit={handleCreateTicket} className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1">Inquiry Category</label>
                <select
                  value={newTicketType}
                  onChange={(e) => setNewTicketType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="TRADE_DISPUTE" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">P2P Trade Dispute & Escrow</option>
                  <option value="KYC_VERIFICATION" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">KYC Identity Verification</option>
                  <option value="PAYOUT_QUERY" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Settlement / Payout Query</option>
                  <option value="STARTUP_LISTING" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">I Want to List My Startup</option>
                  <option value="GENERAL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">General Banking Inquiry</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Subject</label>
                <input
                  type="text"
                  required
                  placeholder="Summary of issue"
                  value={newTicketSubject}
                  onChange={(e) => setNewTicketSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Detailed Message</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Provide transaction IDs or specific details..."
                  value={newTicketMessage}
                  onChange={(e) => setNewTicketMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={ticketLoading}
                className="w-full py-3 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-colors"
              >
                {ticketLoading ? 'Submitting...' : 'Dispatch Ticket to Desk'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CRYPTO & USDT DEPOSIT WITH LIVE QR CODE & RAILS */}
      {/* ========================================================================= */}
      <DepositModal
        isOpen={depositModalOpen}
        onClose={() => setDepositModalOpen(false)}
        onDepositSuccess={() => {
          fetchDashboardData();
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: WITHDRAWAL */}
      {/* ========================================================================= */}
      {withdrawModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 relative my-auto">
            <button
              type="button"
              onClick={() => {
                setWithdrawModalOpen(false);
                setWthError(null);
                setWthSuccess(null);
              }}
              className="absolute right-5 top-5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950 text-amber-600 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">Request Withdrawal Settlement</h3>
                <p className="text-xs text-slate-500">
                  1st-of-month settlement window • Supports USDT (BEP20 BNB Smart Chain) and Bank Wire
                </p>
              </div>
            </div>

            {/* AVAILABLE BALANCE OVERVIEW BANNER */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span>Your Separate Balances</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                  Active Source: {wthSource === 'USDT_WALLET_BAL' ? 'USDT Wallet' : wthSource === 'FD_PRINCIPAL' ? 'FD Principal' : 'USD Wallet'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Each bucket is held separately: USD Wallet does <strong>not</strong> include your USDT Vault or still-locked FD Principal. (Already-released matured FDs &amp; 1% monthly yields are credited into USD Wallet.)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Available USD (Fiat)</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white">
                    ${availUsdNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-[9px] text-slate-400 block">Liquid USD only</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Available USDT (Crypto)</span>
                  <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                    {availUsdtNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
                  </span>
                  <span className="text-[9px] text-slate-400 block">Separate from USD</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Locked FD Principal</span>
                  <span className="font-mono font-black text-blue-600 dark:text-blue-400">
                    ${parseFloat(lockedPrincipal).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-[9px] text-slate-400 block">
                    {maturedPackagesList.length} matured / {packages.length} total
                  </span>
                </div>
              </div>
            </div>

            {wthSuccess && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-bold flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{wthSuccess}</span>
              </div>
            )}

            {wthError && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{wthError}</span>
              </div>
            )}

            <form onSubmit={handleWithdrawalSubmit} className="space-y-5">
              {/* STEP 1: WITHDRAWING FROM (SOURCE BALANCE) */}
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  1. Select Balance to Withdraw From
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setWthSource('USD_WALLET');
                      setWthType('MONTHLY_RETURNS');
                      setWthCurrency('USD');
                      setWthError(null);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      wthSource === 'USD_WALLET'
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-black text-slate-900 dark:text-white">Available USD Wallet</span>
                      {wthSource === 'USD_WALLET' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                    </div>
                    <div className="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400">
                      ${availUsdNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Liquid balance &amp; yields</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setWthSource('USDT_WALLET_BAL');
                      setWthType('MONTHLY_RETURNS');
                      setWthCurrency('USDT');
                      setWthError(null);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      wthSource === 'USDT_WALLET_BAL'
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-black text-slate-900 dark:text-white">Available USDT Wallet</span>
                      {wthSource === 'USDT_WALLET_BAL' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                    </div>
                    <div className="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400">
                      {availUsdtNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Crypto vault balance</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setWthSource('FD_PRINCIPAL');
                      setWthType('PRINCIPAL_RELEASE');
                      setWthCurrency('USD');
                      setWthError(null);
                      if (packages.length > 0) {
                        const targetPkg = maturedPackagesList[0] || packages[0];
                        setWthPackageId(targetPkg.id);
                        const isMat =
                          targetPkg.status === 'MATURED' ||
                          (targetPkg.lockInEnd && new Date(targetPkg.lockInEnd) <= new Date());
                        if (isMat) {
                          setWthAmount(String(parseFloat(targetPkg.amount || '0')));
                        }
                      }
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      wthSource === 'FD_PRINCIPAL'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-2 ring-amber-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-black text-slate-900 dark:text-white">FD Principal (Locked)</span>
                      {wthSource === 'FD_PRINCIPAL' && <CheckCircle2 className="w-3.5 h-3.5 text-amber-500" />}
                    </div>
                    <div className="font-mono text-sm font-black text-amber-600 dark:text-amber-400">
                      ${parseFloat(lockedPrincipal).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      {maturedPackagesList.filter((p) => p.status === 'ACTIVE').length > 0
                        ? `${maturedPackagesList.filter((p) => p.status === 'ACTIVE').length} ready to release • ${packages.length} total`
                        : maturedPackagesList.length > 0
                        ? `${maturedPackagesList.length} matured (in USD) • ${packages.length} total`
                        : `${packages.length} locked package(s)`}
                    </span>
                  </button>
                </div>

                {/* Package Selector when Matured FD Principal is selected */}
                {wthSource === 'FD_PRINCIPAL' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                    {packages.length === 0 ? (
                      <div className="space-y-2">
                        <p className="text-amber-700 dark:text-amber-300 font-semibold">
                          You do not have any Fixed Deposit packages on record. Please withdraw from your Available USD Wallet or Available USDT Wallet instead.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setWthSource(availUsdNum <= 0 && availUsdtNum > 0 ? 'USDT_WALLET_BAL' : 'USD_WALLET');
                            setWthType('MONTHLY_RETURNS');
                            setWthCurrency(availUsdNum <= 0 && availUsdtNum > 0 ? 'USDT' : 'USD');
                            setWthError(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-[11px] cursor-pointer"
                        >
                          Use Available Wallet Balance Instead
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            Select Investment Package to Release *
                          </label>
                          <select
                            value={wthPackageId}
                            onChange={(e) => {
                              const pid = e.target.value;
                              setWthPackageId(pid);
                              setWthError(null);
                              const pkg = packages.find((p) => p.id === pid);
                              if (pkg) {
                                const isMat =
                                  pkg.status === 'MATURED' ||
                                  (pkg.lockInEnd && new Date(pkg.lockInEnd) <= new Date());
                                if (isMat) {
                                  setWthAmount(String(parseFloat(pkg.amount || '0')));
                                }
                              }
                            }}
                            className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none cursor-pointer"
                          >
                            {packages.map((pkg) => {
                              const isMat =
                                pkg.status === 'MATURED' ||
                                (pkg.status === 'ACTIVE' &&
                                  (pkg.daysRemaining === 0 || (pkg.lockInEnd && new Date(pkg.lockInEnd) <= new Date())));
                              return (
                                <option key={pkg.id} value={pkg.id}>
                                  {pkg.packageCode} — ${parseFloat(pkg.amount).toLocaleString()} USD ({isMat ? 'Matured • Eligible' : `Locked • ${pkg.daysRemaining ?? '?'}d remaining`})
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {selectedWthPackage && !wthSelectedPackageMatured && (
                          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 space-y-1.5">
                            <p className="text-[11px]">
                              <strong>{selectedWthPackage.packageCode}</strong> is still in lock-in until{' '}
                              <span className="font-mono font-bold">
                                {selectedWthPackage.lockInEnd ? new Date(selectedWthPackage.lockInEnd).toLocaleDateString() : 'maturity'}
                              </span>
                              . To withdraw your liquid balance immediately, switch to Available Wallet.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setWthSource(availUsdNum <= 0 && availUsdtNum > 0 ? 'USDT_WALLET_BAL' : 'USD_WALLET');
                                setWthType('MONTHLY_RETURNS');
                                setWthCurrency(availUsdNum <= 0 && availUsdtNum > 0 ? 'USDT' : 'USD');
                                setWthError(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] cursor-pointer"
                            >
                              Switch to Available Wallet ({availUsdNum > 0 ? `$${availUsdNum.toFixed(2)} USD` : `${availUsdtNum.toFixed(2)} USDT`})
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* STEP 2: DESTINATION NETWORK / PAYOUT OPTION */}
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  2. Choose Payout Network / Method
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setWthMethod('USDT_WALLET');
                      setWthCryptoNetwork('BEP20');
                      setWthError(null);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      wthMethod === 'USDT_WALLET'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-2 ring-amber-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-black text-slate-900 dark:text-white">USDT (BEP20)</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-black">
                        BNB Chain
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 block font-mono">0x... address • Lowest gas fees (&lt; $0.15)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setWthMethod('BANK_TRANSFER');
                      setWthError(null);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      wthMethod === 'BANK_TRANSFER'
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-black text-slate-900 dark:text-white">Bank Wire</span>
                      <Landmark className="w-3.5 h-3.5 text-blue-500" />
                    </div>
                    <span className="text-[10px] text-slate-500 block">SWIFT Wire / Domestic Clearing</span>
                  </button>
                </div>
              </div>

              {/* DESTINATION DETAILS SECTION */}
              {wthMethod === 'USDT_WALLET' && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Coins className="w-4 h-4 text-amber-500" />
                      <span className="font-bold text-slate-900 dark:text-white">
                        USDT Crypto Destination (BEP20 BNB Smart Chain)
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Lowest Network Fees (&lt; $0.15)
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Destination BNB Smart Chain (BEP20) Address (0x...)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
                      value={wthWalletAddress}
                      onChange={(e) => setWthWalletAddress(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono outline-none focus:border-emerald-500"
                    />
                  </div>

                  {wthWalletAddress.trim() && (
                    <div className="flex items-center justify-between text-[11px]">
                      {wthWalletAddress.trim().startsWith('T') ? (
                        <div className="flex items-center justify-between w-full p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
                          <span>TRON (TRC20) network is disabled due to high network gas fees. Please enter a BEP20 (0x...) address.</span>
                        </div>
                      ) : !/^0x[a-fA-F0-9]{40}$/.test(wthWalletAddress.trim()) ? (
                        <span className="text-amber-600 dark:text-amber-400">
                          Must be a valid BNB Smart Chain (BEP20) 0x address (42 hex characters).
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          Valid BEP20 address detected
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {wthMethod === 'BANK_TRANSFER' && (
                <div className="space-y-3.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-200">Real Bank Account Destination</span>
                    <button
                      type="button"
                      onClick={() => {
                        setWithdrawModalOpen(false);
                        setActiveTab('bank_details');
                      }}
                      className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline cursor-pointer"
                    >
                      + Manage Accounts
                    </button>
                  </div>

                  {/* Settlement Rail: International SWIFT Wire vs. Domestic Clearing */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Bank Settlement Rail &amp; Clearing Network
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setWthBankRail('INTERNATIONAL_SWIFT')}
                        className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                          wthBankRail === 'INTERNATIONAL_SWIFT'
                            ? 'bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-200 shadow-sm ring-1 ring-amber-500/50'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs flex items-center gap-1.5">
                            <span>🌐</span> International Wire
                          </span>
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                            {wthPricingConfig.internationalFeePct}% fee
                          </span>
                        </div>
                        <p className="text-[10px] opacity-75 mt-1">Cross-border SWIFT wire network</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWthBankRail('DOMESTIC_LOCAL')}
                        className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                          wthBankRail === 'DOMESTIC_LOCAL'
                            ? 'bg-cyan-500/10 border-cyan-500 text-cyan-900 dark:text-cyan-200 shadow-sm ring-1 ring-cyan-500/50'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs flex items-center gap-1.5">
                            <span>🏛️</span> Domestic Clearing
                          </span>
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-700 dark:text-cyan-300">
                            {wthPricingConfig.domesticFeePct}% fee
                          </span>
                        </div>
                        <p className="text-[10px] opacity-75 mt-1">ACH / SEPA / Local clearing rail</p>
                      </button>
                    </div>
                  </div>

                  {savedBankAccounts.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Select Linked Bank Account</label>
                      <select
                        value={selectedBankAccountId}
                        onChange={(e) => {
                          setSelectedBankAccountId(e.target.value);
                          if (e.target.value === 'custom') {
                            setWthBankName('');
                            setWthIban('');
                            setWthSwift('');
                          } else {
                            const acc = savedBankAccounts.find((a: any) => a.id === e.target.value);
                            if (acc) {
                              setWthBankName(acc.bankName);
                              setWthIban(acc.iban || acc.accountNumber);
                              setWthSwift(acc.swiftCode || acc.routingNumber || '');
                              if (acc.currency) {
                                setWthPayoutCurrency(acc.currency.toUpperCase());
                              }
                            }
                          }
                        }}
                        className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none cursor-pointer"
                      >
                        {savedBankAccounts.map((acc: any) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.bankName} ({acc.currency}) • {acc.iban ? acc.iban.slice(-4) : acc.accountNumber.slice(-4)} {acc.isDefault ? '★' : ''}
                          </option>
                        ))}
                        <option value="custom">Other / Enter Manual Details...</option>
                      </select>
                    </div>
                  )}

                  {/* Target Payout Currency & Dynamic Rate Selector */}
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Target Bank Payout Currency (Dynamic FX Estimation)
                      </label>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
                        {(() => {
                          const cur = (wthPayoutCurrency || 'USD').toUpperCase();
                          if (cur === wthSelectedCurrency) {
                            return `Direct Settlement (${cur}) • No FX Spread`;
                          }
                          const rawRate = cur === 'USD' ? 1 : wthFxRates[cur] || 1;
                          const effRate = rawRate * Math.max(0, 1 - (wthPricingConfig.fxSpreadPct || 0) / 100);
                          return `Indicative Reference: ~1 ${wthSelectedCurrency} ≈ ${effRate.toFixed(cur === 'JPY' || cur === 'INR' || cur === 'LKR' ? 2 : 4)} ${cur}`;
                        })()}
                      </span>
                    </div>
                    <select
                      value={wthPayoutCurrency}
                      onChange={(e) => setWthPayoutCurrency(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white outline-none cursor-pointer"
                    >
                      {['USD', 'EUR', 'GBP', 'AED', 'INR', 'LKR', 'GEL', 'CAD', 'AUD', 'SGD', 'CHF', 'JPY', 'HKD', 'TRY', 'BRL', 'MXN', 'ZAR', 'SAR', 'QAR'].map((code) => {
                        const isSame = code === wthSelectedCurrency;
                        const rate = code === 'USD' ? 1 : wthFxRates[code] || 1;
                        return (
                          <option key={code} value={code}>
                            {isSame
                              ? `${code} — Direct Currency Payout (Same Currency Rail)`
                              : `${code} — Indicative ~1 ${wthSelectedCurrency} ≈ ${rate.toFixed(4)} ${code} (Dynamic Execution)`}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Bank Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. JPMorgan Chase & Co."
                      value={wthBankName}
                      onChange={(e) => setWthBankName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">IBAN / Account Number</label>
                      <input
                        type="text"
                        required
                        placeholder="Account or IBAN"
                        value={wthIban}
                        onChange={(e) => setWthIban(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">SWIFT / Routing (ABA)</label>
                      <input
                        type="text"
                        required
                        placeholder="SWIFT BIC or ABA"
                        value={wthSwift}
                        onChange={(e) => setWthSwift(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 rounded-xl text-xs font-mono uppercase border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="saveWithdrawBank"
                      checked={saveBankOnWithdraw}
                      onChange={(e) => setSaveBankOnWithdraw(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <label htmlFor="saveWithdrawBank" className="text-[11px] text-slate-500 cursor-pointer">
                      Save this bank account to my linked accounts for future 1-click withdrawals
                    </label>
                  </div>
                </div>
              )}

              {/* STEP 3: WITHDRAWAL AMOUNT */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    3. Withdrawal Amount ({wthSelectedCurrency})
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                      Min: ${(wthPricingConfig.minAmountUsd || 10).toFixed(2)} {wthSelectedCurrency}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Available:{' '}
                      <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                        {wthSelectedCurrency === 'USD' ? '$' : ''}
                        {wthSelectedAvailableNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {wthSelectedCurrency}
                      </strong>
                    </span>
                    <div className="flex items-center gap-1">
                      {[
                        { label: '25%', pct: 0.25 },
                        { label: '50%', pct: 0.5 },
                        { label: 'MAX', pct: 1 },
                      ].map((q) => (
                        <button
                          key={q.label}
                          type="button"
                          disabled={wthSelectedAvailableNum <= 0}
                          onClick={() => {
                            const val = Math.floor(wthSelectedAvailableNum * q.pct * 100) / 100;
                            setWthAmount(val > 0 ? val.toFixed(2) : '');
                            setWthError(null);
                          }}
                          className="px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-700 dark:text-slate-300 disabled:opacity-40 transition-colors cursor-pointer"
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder={`Enter amount (Min: $${(wthPricingConfig.minAmountUsd || 10).toFixed(2)} ${wthSelectedCurrency})`}
                    value={wthAmount}
                    onChange={(e) => handleWthAmountChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-16 rounded-xl text-sm border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                  <span className="absolute right-3.5 top-2.5 text-xs font-mono font-bold text-slate-400">
                    {wthSelectedCurrency}
                  </span>
                </div>

                {parseFloat(wthAmount || '0') > 0 && parseFloat(wthAmount || '0') < (wthPricingConfig.minAmountUsd || 10) && (
                  <p className="text-[11px] font-semibold text-rose-500 flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Minimum withdrawal amount is ${(wthPricingConfig.minAmountUsd || 10).toFixed(2)} {wthSelectedCurrency}.</span>
                  </p>
                )}

                {wthSource !== 'FD_PRINCIPAL' && parseFloat(wthAmount || '0') > wthSelectedAvailableNum && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Amount exceeds your {wthSource === 'USDT_WALLET_BAL' ? 'Available USDT' : 'Available USD'} balance ({wthSelectedCurrency === 'USD' ? '$' : ''}{wthSelectedAvailableNum.toFixed(2)} {wthSelectedCurrency}).
                    </span>
                    {wthSource === 'USD_WALLET' && availUsdtNum >= parseFloat(wthAmount || '0') && (
                      <button
                        type="button"
                        onClick={() => {
                          setWthSource('USDT_WALLET_BAL');
                          setWthCurrency('USDT');
                          setWthError(null);
                        }}
                        className="font-bold underline text-emerald-600 dark:text-emerald-400 cursor-pointer"
                      >
                        Switch to USDT Wallet ({availUsdtNum.toFixed(2)} USDT)
                      </button>
                    )}
                    {wthSource === 'USDT_WALLET_BAL' && availUsdNum >= parseFloat(wthAmount || '0') && (
                      <button
                        type="button"
                        onClick={() => {
                          setWthSource('USD_WALLET');
                          setWthCurrency('USD');
                          setWthError(null);
                        }}
                        className="font-bold underline text-emerald-600 dark:text-emerald-400 cursor-pointer"
                      >
                        Switch to USD Wallet (${availUsdNum.toFixed(2)} USD)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {user?.twoFactorEnabled && (
                <div>
                  <label className="block text-xs font-bold mb-1">6-Digit 2FA Code</label>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="000000"
                    value={wth2FACode}
                    onChange={(e) => setWth2FACode(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl text-center text-sm font-mono tracking-widest border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              )}

              {/* WITHDRAWAL SETTLEMENT SUMMARY */}
              <div className="p-3.5 rounded-2xl bg-slate-900 text-white border border-slate-800 space-y-2 text-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Withdrawal Summary Confirmation
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Withdrawing From:</span>
                  <span className="font-bold text-white">
                    {wthSource === 'USDT_WALLET_BAL'
                      ? 'Available USDT Wallet'
                      : wthSource === 'FD_PRINCIPAL'
                      ? `FD Package${selectedWthPackage ? ` (${selectedWthPackage.packageCode})` : ''}`
                      : 'Available USD Wallet'}
                  </span>
                </div>
                  <div className="flex justify-between">
                  <span className="text-slate-400">Payout Network / Rail:</span>
                  <span className="font-bold text-emerald-400">
                    {wthMethod === 'USDT_WALLET'
                      ? `USDT Wallet • BNB Smart Chain (BEP20) • ${wthPricingConfig.cryptoFeePct || 2}% fee`
                      : wthBankRail === 'DOMESTIC_LOCAL'
                      ? `Domestic Clearing (ACH / Local) • ${wthPricingConfig.domesticFeePct || 5}% fee`
                      : `Bank Wire (SWIFT / International) • ${wthPricingConfig.bankWireFeePct || wthPricingConfig.internationalFeePct || 5}% fee`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Destination:</span>
                  <span className="font-mono text-slate-200 truncate max-w-[230px]">
                    {wthMethod === 'USDT_WALLET'
                      ? wthWalletAddress.trim() || 'Enter wallet address above'
                      : wthBankName
                      ? `${wthBankName} (${wthIban ? `••••${wthIban.slice(-4)}` : 'Bank'})`
                      : 'Select bank account'}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800 pt-2">
                  <span className="text-slate-400">Withdrawal Amount:</span>
                  <span className="font-mono font-black text-amber-400">
                    {wthSelectedCurrency === 'USD' ? '$' : ''}
                    {(parseFloat(wthAmount || '0') || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {wthSelectedCurrency}
                  </span>
                </div>
                {wthMethod === 'BANK_TRANSFER' && (() => {
                  const rawAmt = parseFloat(wthAmount || '0') || 0;
                  const targetCur = (wthPayoutCurrency || 'USD').toUpperCase();
                  const baseRate = targetCur === 'USD' ? 1 : wthFxRates[targetCur] || 1;
                  const effRate =
                    targetCur === wthSelectedCurrency
                      ? 1
                      : baseRate * Math.max(0, 1 - (wthPricingConfig.fxSpreadPct || 0) / 100);
                  const activeFeePct =
                    wthBankRail === 'DOMESTIC_LOCAL'
                      ? (wthPricingConfig.domesticFeePct ?? wthPricingConfig.bankWireFeePct ?? 5.0)
                      : (wthPricingConfig.bankWireFeePct ?? wthPricingConfig.internationalFeePct ?? 5.0);
                  const feeAmt = rawAmt * (activeFeePct / 100);
                  const netSourceAmt = Math.max(0, rawAmt - feeAmt);
                  const convertedPayout = netSourceAmt * effRate;
                  const isSameCurrency = targetCur === wthSelectedCurrency;
                  const railLabel = wthBankRail === 'DOMESTIC_LOCAL' ? 'Domestic Clearing Fee' : 'Bank Wire Fee (SWIFT & Intermediary)';
                  return (
                    <>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">
                          {railLabel} ({activeFeePct.toFixed(1)}%):
                        </span>
                        <span className="font-mono font-bold text-rose-400">
                          -{feeAmt.toFixed(2)} {wthSelectedCurrency}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Net Settleable Principal:</span>
                        <span className="font-mono text-slate-200">
                          {wthSelectedCurrency === 'USD' ? '$' : ''}{netSourceAmt.toFixed(2)} {wthSelectedCurrency}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Conversion / FX Reference:</span>
                        {isSameCurrency ? (
                          <span className="font-mono font-bold text-slate-300">
                            Direct Settlement ({targetCur}) • Parity Baseline (~1:1)
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-cyan-300">
                            Indicative ~1 {wthSelectedCurrency} ≈ {effRate.toFixed(4)} {targetCur} (Dynamic)
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between text-xs pt-1 border-t border-slate-800/70">
                        <span className="text-slate-300 font-bold">Estimated Bank Payout:</span>
                        <span className="font-mono font-black text-emerald-400">
                          ~{convertedPayout.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {targetCur}
                        </span>
                      </div>
                      {/* Prominent Disclaimer Box */}
                      <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[10px] text-slate-400 space-y-1 mt-2">
                        <div className="flex items-center gap-1.5 font-bold text-amber-400">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>Dynamic Settlement &amp; Bank Charges Notice</span>
                        </div>
                        <p className="leading-relaxed">
                          Bank wire withdrawals are chargeable (minimum {activeFeePct.toFixed(1)}% processing fee) and subject to variable correspondent/intermediary banking deductions (SWIFT messaging costs, intermediary handling, and live execution FX spreads). The payout amount above is an estimate and not a guaranteed fixed commitment. The final amount credited to your bank account may vary depending on intermediary routing and receiving bank clearing fees.
                        </p>
                      </div>
                    </>
                  );
                })()}
                {wthMethod === 'USDT_WALLET' && (() => {
                  const rawAmt = parseFloat(wthAmount || '0') || 0;
                  const cryptoFeePct = wthPricingConfig.cryptoFeePct || 2.0;
                  const feeAmt = rawAmt * (cryptoFeePct / 100);
                  const netCrypto = Math.max(0, rawAmt - feeAmt);
                  return (
                    <>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">
                          BEP-20 (BNB Smart Chain) Withdrawal Fee ({cryptoFeePct.toFixed(1)}%):
                        </span>
                        <span className="font-mono font-bold text-rose-400">
                          -{feeAmt.toFixed(2)} {wthSelectedCurrency}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Supported Network:</span>
                        <span className="font-mono font-bold text-amber-400">
                          BNB Smart Chain (BEP20)
                        </span>
                      </div>
                      <div className="flex justify-between text-xs pt-1 border-t border-slate-800/70">
                        <span className="text-slate-300 font-bold">Net Amount Received by You:</span>
                        <span className="font-mono font-black text-emerald-400">
                          {netCrypto.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[10px] text-slate-400 space-y-1 mt-2">
                        <div className="flex items-center gap-1.5 font-bold text-cyan-400">
                          <Info className="w-3 h-3 shrink-0" />
                          <span>BEP-20 Withdrawal Fee &amp; Settlement Notice</span>
                        </div>
                        <p className="leading-relaxed">
                          BEP-20 (BNB Smart Chain) deposits have 0% Avora service fee, while BEP-20 withdrawals carry a mandatory {cryptoFeePct.toFixed(1)}% withdrawal fee deducted automatically before processing (e.g., $1,000 requested → $20 fee → $980 net received).
                        </p>
                      </div>
                    </>
                  );
                })()}
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Remaining Source Balance:</span>
                  <span className="font-mono font-bold text-slate-200">
                    {wthSelectedCurrency === 'USD' ? '$' : ''}
                    {Math.max(0, wthSelectedAvailableNum - (parseFloat(wthAmount || '0') || 0)).toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {wthSelectedCurrency}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={wthLoading || !wthAmount || parseFloat(wthAmount || '0') <= 0}
                className="w-full py-3.5 rounded-2xl font-bold text-xs bg-slate-900 dark:bg-emerald-600 hover:bg-black dark:hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors shadow-md cursor-pointer"
              >
                {wthLoading ? 'Queuing settlement...' : 'Confirm & Submit Withdrawal Request'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: 2FA SETUP */}
      {/* ========================================================================= */}
      {twoFactorModalOpen && qrCodeData && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 relative my-auto">
            <button
              onClick={() => {
                setTwoFactorModalOpen(false);
                setQrCodeData(null);
                setTwoFactorError(null);
                setTwoFactorSuccess(null);
              }}
              className="absolute right-5 top-5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center mx-auto">
                <QrCode className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold">Configure Authenticator App</h3>
              <p className="text-xs text-slate-500">Scan this QR code with Google Authenticator or Authy</p>
            </div>

            {twoFactorSuccess && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-xs text-emerald-700 dark:text-emerald-300 text-center font-bold">
                {twoFactorSuccess}
              </div>
            )}

            {twoFactorError && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950 text-xs text-rose-700 dark:text-rose-300 text-center">
                {twoFactorError}
              </div>
            )}

            <div className="flex justify-center p-3 rounded-2xl bg-white border border-slate-200 w-fit mx-auto">
              <img src={qrCodeData.qrCodeUrl} alt="2FA QR Code" className="w-48 h-48" />
            </div>

            <div className="space-y-1 text-center">
              <div className="text-[11px] text-slate-500">Secret Key (if manual entry required):</div>
              <div className="font-mono text-xs font-bold select-all text-slate-700 dark:text-slate-300">
                {qrCodeData.secret}
              </div>
            </div>

            <form onSubmit={handleConfirm2FA} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-center mb-1.5">
                  Enter 6-digit TOTP Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="000000"
                  value={twoFactorInputCode}
                  onChange={(e) => setTwoFactorInputCode(e.target.value)}
                  required
                  className="w-full px-4 py-2.5 rounded-xl text-center text-lg font-mono tracking-widest border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <button
                type="submit"
                disabled={twoFactorLoading || twoFactorInputCode.length !== 6}
                className="w-full py-3 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors"
              >
                {twoFactorLoading ? 'Verifying...' : 'Verify and Enable 2FA'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* KYC Identity Verification Modal */}
      <KycVerificationModal
        isOpen={kycModalOpen}
        onClose={() => {
          setKycModalOpen(false);
          refreshUser().catch(() => {});
        }}
        onVerified={() => {
          fetchDashboardData();
          refreshUser().catch(() => {});
        }}
      />

      {/* Choose Send Method Modal (International vs Avora User) */}
      <ChooseSendMethodModal
        isOpen={sendMethodModalOpen}
        onClose={() => setSendMethodModalOpen(false)}
        onSelectInternational={() => {
          router.push('/transfer');
        }}
        onSelectAvoraUser={() => {
          setQrModalTab('SEND');
          setQrModalOpen(true);
        }}
      />

      {/* QR Send / Receive Modal */}
      <QrTransferModal
        isOpen={qrModalOpen}
        onClose={() => {
          setQrModalOpen(false);
          setQrInitialRecipient('');
          setQrInitialAmount('');
        }}
        initialTab={qrModalTab}
        initialRecipient={qrInitialRecipient}
        initialAmount={qrInitialAmount}
        user={user}
        userAccountNumber={userAccountNumber}
        onTransferSuccess={fetchDashboardData}
        onOpenExternalDeposit={() => {
          setQrModalOpen(false);
          setDepositModalOpen(true);
        }}
      />

      {/* Floating Support Inquiries & Admin Chat Launcher */}
      <button
        onClick={() => setInquiryChatOpen(true)}
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-full bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-extrabold text-xs shadow-2xl shadow-emerald-950/40 border border-emerald-500/40 flex items-center gap-2 transition-all hover:scale-105 active:scale-95 group cursor-pointer"
        title="Open Support Inquiries & Admin Chat"
      >
        <div className="relative">
          <MessageSquare className="w-4 h-4 text-emerald-400 dark:text-white" />
          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
        </div>
        <span className="hidden sm:inline">Ask Admin / Inquiries</span>
        <span className="sm:hidden">Inquiries</span>
        {tickets.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED').length > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-mono font-bold">
            {tickets.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED').length}
          </span>
        )}
      </button>

      {/* Standalone Support Inquiry Chat Modal (Accessible from anywhere) */}
      {inquiryChatOpen && (
        <SupportTicketModule
          isOpenModal={true}
          onCloseModal={() => setInquiryChatOpen(false)}
          onTicketCreated={fetchDashboardData}
        />
      )}

      {/* Startup Venture Allocation Detail Modal */}
      {selectedStartupDetail && (() => {
        const inv = selectedStartupDetail;
        const companyLabel = inv.listing?.companyName || inv.companyName || inv.investmentCode;
        const netInvested = parseFloat(String(inv.netInvestedAmount || '0'));
        const grossCommitted = parseFloat(String(inv.grossAmount || '0'));
        const entryFee = parseFloat(String(inv.allocationFeeAmount || '0'));
        const curVal = parseFloat(String(inv.currentValuation ?? inv.netInvestedAmount ?? '0'));
        const plUsd = curVal - netInvested;
        const plPct = netInvested > 0 ? (plUsd / netInvested) * 100 : 0;
        const realizedProceeds = parseFloat(String(inv.realizedProceeds || '0'));
        const returnOfCapital = parseFloat(String(inv.returnOfCapital || '0'));
        const eligibleNetProfit = parseFloat(String(inv.eligibleNetProfit || '0'));
        const profitShareFee = parseFloat(String(inv.profitShareFeeAmount || '0'));
        const netDistributedProfit = parseFloat(String(inv.netDistributedProfit || '0'));
        const lockMonths = inv.lockInMonths ?? inv.listing?.lockInMonths ?? 12;
        const matDate = inv.expectedMaturityDate || inv.lockInEnd || inv.listing?.maturityDate;
        const docs = Array.isArray(inv.listing?.supportingDocuments) ? inv.listing.supportingDocuments : [];

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
            <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
              <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {inv.listing?.logoUrl ? (
                    <img
                      src={resolveMediaUrl(inv.listing.logoUrl)}
                      alt={companyLabel}
                      className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <Building className="w-6 h-6 text-amber-500" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">{inv.investmentCode}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        inv.status === 'EXITED'
                          ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                          : inv.isLockInEnded
                          ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {inv.status}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white truncate">{companyLabel}</h3>
                    <p className="text-xs text-slate-500">
                      {inv.listing?.industry || inv.industry || 'Venture Round'} • {inv.listing?.stage || 'Private Offering'} • {inv.instrument}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStartupDetail(null)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs">
                {/* Key Financial Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Net Principal Invested</span>
                    <span className="text-base font-black font-mono text-slate-900 dark:text-white mt-1 block">
                      ${netInvested.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Gross ${grossCommitted.toLocaleString()} − ${entryFee.toFixed(2)} fee
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Current Holding Value</span>
                    <span className="text-base font-black font-mono text-slate-900 dark:text-white mt-1 block">
                      ${curVal.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                    </span>
                    <span className="text-[10px] text-slate-400">Mark-to-market equity</span>
                  </div>
                  <div className={`p-3.5 rounded-2xl border ${
                    plUsd >= 0
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900'
                  }`}>
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Profit / Loss</span>
                    <span className={`text-base font-black font-mono mt-1 block ${plUsd >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {plUsd >= 0 ? '+' : '-'}${Math.abs(plUsd).toFixed(2)} USD
                    </span>
                    <span className={`text-[10px] font-bold ${plUsd >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {plPct >= 0 ? '+' : ''}{plPct.toFixed(2)}% unrealized
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Realized Settlements</span>
                    <span className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                      ${realizedProceeds.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                    </span>
                    <span className="text-[10px] text-slate-400">Paid to USD Wallet</span>
                  </div>
                </div>

                {/* Full Audit & Traceability Grid */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Investor / Account Holder</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {viewedUser?.firstName} {viewedUser?.lastName} ({userAccountNumber})
                    </span>
                    <span className="block text-[11px] text-slate-500 font-mono">{viewedUser?.email}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Venture Destination &amp; Country</span>
                    <span className="font-bold text-slate-900 dark:text-white">{companyLabel}</span>
                    <span className="block text-[11px] text-slate-500">
                      {inv.listing?.country || inv.country || 'International'}
                      {inv.listing?.providerName ? ` • Custody/Provider: ${inv.listing.providerName}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Investment Date</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {new Date(inv.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Lock-In Period &amp; Expected Exit</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                      {lockMonths} Months ({inv.status === 'EXITED' ? 'Exited' : inv.isLockInEnded ? 'Lock-In Ended' : `${inv.daysRemaining ?? 0} days left`})
                    </span>
                    <span className="block text-[11px] text-slate-500 font-mono">
                      Maturity / Exit Target: {matDate ? new Date(matDate).toLocaleDateString() : 'Per Round Schedule'}
                    </span>
                  </div>
                </div>

                {/* Settlement & Fee Accounting */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[10px]">
                    Settlement &amp; Distribution Breakdown
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                    <div className="flex justify-between sm:block">
                      <span className="text-slate-400 font-sans block">Gross Committed:</span>
                      <span className="font-bold text-slate-900 dark:text-white">${grossCommitted.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between sm:block">
                      <span className="text-slate-400 font-sans block">Entry Fee ({Number(inv.allocationFeePct ?? 5)}%):</span>
                      <span className="font-bold text-amber-600">-${entryFee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between sm:block">
                      <span className="text-slate-400 font-sans block">Capital Returned:</span>
                      <span className="font-bold text-slate-900 dark:text-white">${returnOfCapital.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between sm:block">
                      <span className="text-slate-400 font-sans block">Eligible Gross Gain:</span>
                      <span className="font-bold text-emerald-600">${eligibleNetProfit.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between sm:block">
                      <span className="text-slate-400 font-sans block">Profit-Share ({Number(inv.profitShareFeePct ?? 5)}%):</span>
                      <span className="font-bold text-slate-700 dark:text-slate-300">${profitShareFee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between sm:block">
                      <span className="text-slate-400 font-sans block">Net Profit Credited:</span>
                      <span className="font-bold text-emerald-600">${netDistributedProfit.toFixed(2)}</span>
                    </div>
                  </div>
                  {inv.settlementReference && (
                    <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800 font-mono">
                      Settlement Ref: <strong className="text-slate-700 dark:text-slate-200">{inv.settlementReference}</strong>
                    </div>
                  )}
                </div>

                {/* Product-Specific Startup Investment Early-Exit / Redemption Deduction Breakdown (5% Rule) */}
                {(() => {
                  const startupExitPct = Number(inv.earlyExitFeePct ?? inv.listing?.earlyExitFeePct ?? 5) === 15
                    ? 5
                    : Number(inv.earlyExitFeePct ?? inv.listing?.earlyExitFeePct ?? 5);
                  const isLockedNow = !inv.isLockInEnded && inv.status !== 'EXITED';
                  const applicablePct = isLockedNow ? startupExitPct : 0;
                  const applicableDeduction = Number(((netInvested * applicablePct) / 100).toFixed(2));
                  const netReceived = Math.max(0, Number((netInvested - applicableDeduction).toFixed(2)));
                  const reasonText = !isLockedNow
                    ? '0% Deduction — Standard Startup Maturity Redemption (Lock-In Completed)'
                    : `${startupExitPct.toFixed(2)}% Startup Investment Early-Exit Deduction (Prior to ${lockMonths}-Month Lock-In Completion)`;
                  return (
                    <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400">
                          Startup Investment Redemption / Early-Exit Deduction Rule
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono text-[10px] font-bold">
                          Product Rule: {startupExitPct.toFixed(2)}% Early-Exit Fee
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
                        <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                          <span className="text-[10px] text-slate-400 font-sans block">Gross Amount</span>
                          <span className="font-bold text-white">${netInvested.toFixed(2)} USD</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                          <span className="text-[10px] text-slate-400 font-sans block">Deduction Percentage</span>
                          <span className="font-bold text-amber-400">{applicablePct.toFixed(2)}%</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                          <span className="text-[10px] text-slate-400 font-sans block">Applicable Deduction</span>
                          <span className="font-bold text-rose-400">-${applicableDeduction.toFixed(2)} USD</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                          <span className="text-[10px] text-slate-400 font-sans block">Net Amount Received</span>
                          <span className="font-bold text-emerald-400">${netReceived.toFixed(2)} USD</span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-300 pt-1 border-t border-slate-800">
                        <strong className="text-slate-400">Reason for Deduction:</strong> {reasonText}
                      </div>
                    </div>
                  );
                })()}

                {/* Documents & Notes */}
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
                    Terms, Supporting Documents &amp; Audit Notes
                  </span>
                  <p className="text-amber-900 dark:text-amber-200 leading-relaxed">
                    {inv.listing?.termsAndNotes ||
                      `Principal is held under nominee protection for ${lockMonths} months. Principal returns 100% fee-free; profit-share fee applies only on realized net profits upon distribution.`}
                  </p>
                  {inv.notes && (
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-amber-200 dark:border-amber-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {inv.notes}
                    </div>
                  )}
                  {docs.length > 0 ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {docs.map((doc, idx) => (
                        <a
                          key={idx}
                          href={resolveMediaUrl(doc.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-bold text-slate-900 dark:text-amber-200 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5 text-amber-500" />
                          <span>{doc.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700/80 dark:text-amber-300/70">No additional PDF attachments uploaded for this round.</p>
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                <Link
                  href="/investments"
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Open Startup Directory</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedStartupDetail(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>


        );
      })()}

      {/* Fixed Deposit Detail Modal */}
      {selectedFdDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-emerald-600">{selectedFdDetail.packageCode}</span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">Fixed Deposit Contract Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFdDetail(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Principal Amount</span>
                <span className="text-base font-black font-mono text-slate-900 dark:text-white">
                  ${parseFloat(selectedFdDetail.amount).toLocaleString()} {selectedFdDetail.currency || 'USD'}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 uppercase font-bold block">Yield Credited</span>
                <span className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                  +${parseFloat(selectedFdDetail.totalEarned || selectedFdDetail.totalReturnsPaid || '0').toFixed(2)} USD
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Start / Purchase Date</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {selectedFdDetail.lockInStart || selectedFdDetail.purchaseDate
                    ? new Date(selectedFdDetail.lockInStart || selectedFdDetail.purchaseDate!).toLocaleDateString()
                    : 'N/A'}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Maturity Date</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {selectedFdDetail.lockInEnd ? new Date(selectedFdDetail.lockInEnd).toLocaleDateString() : '6-Month Lock'}
                </span>
              </div>
            </div>
            {/* Principal Redemption Lock Status */}
            <div
              className={`p-3 rounded-2xl border text-xs font-bold ${
                selectedFdDetail.isRedeemable
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
              }`}
            >
              {selectedFdDetail.redemptionLockStatusLabel ||
                (selectedFdDetail.lockInEnd
                  ? `LOCKED — Redemption unavailable until ${new Date(selectedFdDetail.lockInEnd).toLocaleDateString()}`
                  : 'Principal locked until maturity')}
            </div>

            {/* Product-Specific FD Redemption / Maturity Deduction Breakdown (2% Maturity Rule vs 5% Early Break Rule) */}
            {(() => {
              const grossAmt = parseFloat(String(selectedFdDetail.grossAmount || selectedFdDetail.amount || '0'));
              const cur = selectedFdDetail.currency || 'USD';
              const matDedPct = Number(selectedFdDetail.maturityDeductionPct ?? 2);
              const matDedAmt = parseFloat(
                String(selectedFdDetail.maturityDeductionAmount ?? ((grossAmt * matDedPct) / 100).toFixed(2))
              );
              const netMatAmt = parseFloat(
                String(selectedFdDetail.netMaturityPayout ?? Math.max(0, grossAmt - matDedAmt).toFixed(2))
              );
              const matReason =
                selectedFdDetail.maturityDeductionReason ||
                `${matDedPct.toFixed(2)}% FD Maturity / Redemption Deduction`;
              return (
                <div className="p-3.5 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                      FD Redemption / Maturity Settlement Breakdown
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                      FD Maturity Rule: {matDedPct.toFixed(2)}% Deduction
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                    <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-sans block">Gross Amount</span>
                      <span className="font-bold text-white">${grossAmt.toFixed(2)} {cur}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-sans block">Deduction %</span>
                      <span className="font-bold text-amber-400">{matDedPct.toFixed(2)}%</span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-sans block">Applicable Deduction</span>
                      <span className="font-bold text-rose-400">-${matDedAmt.toFixed(2)} {cur}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-sans block">Net Amount Received</span>
                      <span className="font-bold text-emerald-400">${netMatAmt.toFixed(2)} {cur}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-300 pt-1 border-t border-slate-800">
                    <strong className="text-slate-400">Reason for Deduction:</strong> {matReason} (Early break before maturity requires Admin approval &amp; carries a {Number(selectedFdDetail.earlyExitPenaltyPct ?? 5).toFixed(2)}% early redemption deduction).
                  </div>
                </div>
              );
            })()}

            {((selectedFdDetail.payoutSchedule && selectedFdDetail.payoutSchedule.length > 0) ||
              (selectedFdDetail.returns && selectedFdDetail.returns.length > 0)) && (() => {
              const nowMs = Date.now();
              const rawModalList =
                selectedFdDetail.payoutSchedule && selectedFdDetail.payoutSchedule.length > 0
                  ? selectedFdDetail.payoutSchedule
                  : selectedFdDetail.returns;
              const normalizedModalList = rawModalList.map((r: any, i: number) => {
                const periodNum = r.periodNumber ?? r.periodIndex ?? i + 1;
                const schedRaw = r.scheduledPayoutDate || r.payoutDate || r.paidAt;
                const schedMs = schedRaw ? new Date(schedRaw).getTime() : 0;
                const isFutureDate = schedMs > nowMs;
                const isPaid = !isFutureDate && (r.payoutStatus === 'PAID' || r.status === 'CREDITED');
                const isDue = !isFutureDate && !isPaid && r.payoutStatus === 'DUE';
                const amtVal = parseFloat(
                  String(
                    r.actualPayoutAmount ??
                      r.expectedPayoutAmount ??
                      r.amount ??
                      r.returnAmount ??
                      selectedFdDetail.projectedMonthly ??
                      '0'
                  )
                );
                return { r, periodNum, schedRaw, isPaid, isDue, amtVal };
              });
              const paidCount = normalizedModalList.filter((x: any) => x.isPaid).length;
              return (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 max-h-56 overflow-y-auto text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Monthly Payout Schedule ({selectedFdDetail.lockInMonths || 6} Periods)
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      Paid: {paidCount} / {selectedFdDetail.lockInMonths || 6}
                    </span>
                  </div>
                  {normalizedModalList.map(({ r, periodNum, schedRaw, isPaid, isDue, amtVal }: any, i: number) => (
                    <div
                      key={i}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-1.5 border-b border-slate-200/70 dark:border-slate-800/70 last:border-0 font-mono text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          Period {periodNum}
                        </span>{' '}
                        —{' '}
                        <span>
                          {schedRaw
                            ? new Date(schedRaw).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Scheduled'}
                        </span>
                        {isPaid && r.transactionReference && (
                          <span className="block text-[9px] text-slate-400">
                            Ref: {r.transactionReference}
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-bold ${
                          isPaid
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isDue
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-400'
                        }`}
                      >
                        +${Number.isFinite(amtVal) ? amtVal.toFixed(2) : '0.00'} USD (
                        {isPaid ? 'PAID' : isDue ? 'DUE NOW' : 'SCHEDULED'})
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFdDetail(null);
                    setPortfolioSubTab('FD');
                    setActiveTab('packages');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  View All Fixed Deposits →
                </button>
                {selectedFdDetail.status === 'ACTIVE' && !selectedFdDetail.isRedeemable && !isInspectMode && (
                  <button
                    type="button"
                    onClick={async () => {
                      const pkg = selectedFdDetail;
                      setSelectedFdDetail(null);
                      setFdEarlyRedeemModalPkg(pkg);
                      setFdEarlyQuote(null);
                      setFdEarlyReason('');
                      setFdEarlyAck(false);
                      setFdEarlyMsg(null);
                      setFdEarlyQuoteLoading(true);
                      try {
                        const res = await api.get(`/packages/${pkg.id}/early-redemption/quote`);
                        setFdEarlyQuote(res.data?.data || null);
                      } catch (err: any) {
                        setFdEarlyMsg({
                          type: 'error',
                          text: err.response?.data?.message || err.message || 'Unable to load early redemption quote.',
                        });
                      } finally {
                        setFdEarlyQuoteLoading(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer"
                  >
                    Request Early Redemption (5% Penalty)
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedFdDetail(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>


        </div>
      )}

      {/* FD Early Redemption ("Breaking an FD") Request Modal */}
      {fdEarlyRedeemModalPkg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                  {fdEarlyRedeemModalPkg.packageCode} • EARLY REDEMPTION REQUEST
                </span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Request to Break / Redeem FD Early
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFdEarlyRedeemModalPkg(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {fdEarlyQuoteLoading ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Calculating server-side early redemption breakdown...
              </div>
            ) : fdEarlyQuote ? (
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">FD Principal Amount:</span>
                    <span className="font-mono font-bold text-white">
                      ${parseFloat(fdEarlyQuote.principalAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} {fdEarlyQuote.currency}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      Early Redemption Deduction ({fdEarlyQuote.penaltyPct}%):
                    </span>
                    <span className="font-mono font-bold text-rose-400">
                      -${parseFloat(fdEarlyQuote.penaltyAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} {fdEarlyQuote.currency}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-800">
                    <span className="text-slate-300 font-bold">Net Amount Credited to Your Wallet (if approved):</span>
                    <span className="font-mono font-black text-emerald-400 text-sm">
                      ${parseFloat(fdEarlyQuote.netAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} {fdEarlyQuote.currency}
                    </span>
                  </div>
                </div>

                {fdEarlyQuote.pendingRequest ? (
                  <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 space-y-2">
                    <div className="font-bold">
                      Pending Admin Review — {fdEarlyQuote.pendingRequest.requestCode}
                    </div>
                    <p className="text-[11px]">
                      Your early redemption request is awaiting Admin review and approval. It is not processed automatically.
                    </p>
                    <button
                      type="button"
                      disabled={fdEarlySubmitting}
                      onClick={async () => {
                        setFdEarlySubmitting(true);
                        try {
                          await api.post(`/packages/early-redemptions/${fdEarlyQuote.pendingRequest.id}/cancel`);
                          setFdEarlyMsg({ type: 'success', text: 'Pending early redemption request cancelled.' });
                          const refreshed = await api.get(`/packages/${fdEarlyRedeemModalPkg.id}/early-redemption/quote`);
                          setFdEarlyQuote(refreshed.data?.data || null);
                          fetchDashboardData();
                        } catch (err: any) {
                          setFdEarlyMsg({
                            type: 'error',
                            text: err.response?.data?.message || 'Unable to cancel request.',
                          });
                        } finally {
                          setFdEarlySubmitting(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Cancel Pending Request
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 space-y-1 text-[11px]">
                      <div className="font-bold">Important Early Redemption Terms:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        <li>Breaking an FD before maturity is <strong>not automatic</strong> and requires Admin review &amp; approval.</li>
                        <li>An approved early redemption deducts a <strong>{fdEarlyQuote.penaltyPct}% early redemption penalty</strong> (${parseFloat(fdEarlyQuote.penaltyAmount).toFixed(2)} {fdEarlyQuote.currency}) from principal.</li>
                        <li>Net amount credited to your available balance upon approval: <strong>${parseFloat(fdEarlyQuote.netAmount).toFixed(2)} {fdEarlyQuote.currency}</strong>.</li>
                      </ul>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Reason for Early Redemption Request (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={fdEarlyReason}
                        onChange={(e) => setFdEarlyReason(e.target.value)}
                        placeholder="Provide context for the Administration Treasury Desk..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs outline-none"
                      />
                    </div>

                    <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={fdEarlyAck}
                        onChange={(e) => setFdEarlyAck(e.target.checked)}
                        className="mt-0.5 rounded text-emerald-600"
                      />
                      <span>
                        I understand and acknowledge that a <strong>{fdEarlyQuote.penaltyPct}% deduction (-${parseFloat(fdEarlyQuote.penaltyAmount).toFixed(2)} {fdEarlyQuote.currency})</strong> applies upon Admin approval and that I will receive <strong>${parseFloat(fdEarlyQuote.netAmount).toFixed(2)} {fdEarlyQuote.currency}</strong>.
                      </span>
                    </label>
                  </>
                )}
              </div>
            ) : null}

            {fdEarlyMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold ${
                  fdEarlyMsg.type === 'success'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                }`}
              >
                {fdEarlyMsg.text}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setFdEarlyRedeemModalPkg(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              {fdEarlyQuote && !fdEarlyQuote.pendingRequest && (
                <button
                  type="button"
                  disabled={!fdEarlyAck || fdEarlySubmitting}
                  onClick={async () => {
                    setFdEarlySubmitting(true);
                    setFdEarlyMsg(null);
                    try {
                      const res = await api.post(`/packages/${fdEarlyRedeemModalPkg.id}/early-redemption`, {
                        acknowledged: true,
                        reason: fdEarlyReason,
                      });
                      setFdEarlyMsg({
                        type: 'success',
                        text: res.data?.message || 'Early redemption request submitted for Admin review.',
                      });
                      const refreshed = await api.get(`/packages/${fdEarlyRedeemModalPkg.id}/early-redemption/quote`);
                      setFdEarlyQuote(refreshed.data?.data || null);
                      fetchDashboardData();
                      notifyBalanceUpdated();
                    } catch (err: any) {
                      setFdEarlyMsg({
                        type: 'error',
                        text: err.response?.data?.message || err.message || 'Failed to submit early redemption request.',
                      });
                    } finally {
                      setFdEarlySubmitting(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  {fdEarlySubmitting ? 'Submitting...' : 'Submit for Admin Approval'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Avora Token ($AVR) Position Modal */}
      {showTokenDetailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">$AVR TOKEN ALLOCATION</span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">Avora Token Position &amp; Unlock Schedule</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTokenDetailModal(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Tokens Owned</span>
                <span className="text-base font-black font-mono text-purple-600 dark:text-purple-400">
                  {Number(tokenStatus?.earlyAccess?.tokensAllocated || 0).toLocaleString()} $AVR
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Current Valuation</span>
                <span className="text-base font-black font-mono text-slate-900 dark:text-white">
                  ${parseFloat(String(tokenStatus?.earlyAccess?.currentValueUsd ?? tokenStatus?.earlyAccess?.paidAllocationUsd ?? '0')).toFixed(2)} USD
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Paid Allocation</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  ${parseFloat(String(tokenStatus?.earlyAccess?.paidAllocationUsd || '0')).toFixed(2)} USD
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Lock-In / Unlock</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {tokenStatus?.earlyAccess?.isUnlocked
                    ? 'Unlocked & Redeemable'
                    : tokenStatus?.earlyAccess?.unlockAt
                    ? `Unlocks ${new Date(tokenStatus.earlyAccess.unlockAt).toLocaleDateString()}`
                    : `${tokenStatus?.earlyAccess?.lockinDays ?? 90} days lock`}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
              <Link
                href="/token"
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Open Avora Token Desk &amp; Redeem →</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowTokenDetailModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>


        </div>
      )}

    </div>
  );
}
