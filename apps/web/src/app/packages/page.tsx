'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useFeatureControls } from '../../context/FeatureControlContext';
import { api } from '../../lib/api';
import { buildPlatformVariablesFromSettings } from '../../lib/blog-data';
import {
  Coins,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Clock,
  Wallet,
  Building,
  Smartphone,
  CreditCard,
  Check,
  Loader2,
  Sparkles,
  Info,
  QrCode,
  RefreshCw,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import { DepositModal } from '../../components/DepositModal';
import { InvestmentInfoTip } from '../../components/InvestmentInfoTip';
import { AvailableBalanceBanner } from '../../components/AvailableBalanceBanner';
import { useWalletBalance, notifyBalanceUpdated } from '../../context/WalletBalanceContext';

export default function PackagesPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { getAvailable, hasLoaded: balanceLoaded, refreshBalances } = useWalletBalance();
  const { isFeatureEnabled } = useFeatureControls();
  const [hasActiveUpiOptions, setHasActiveUpiOptions] = useState<boolean>(false);

  const [selectedAmount, setSelectedAmount] = useState<number>(5000);
  const [selectedTerm, setSelectedTerm] = useState<number>(6); // 3, 6, 12 months
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [depositMethod, setDepositMethod] = useState<'WALLET_BALANCE' | 'UPI' | 'RAZORPAY' | 'USDT_TRC20' | 'BANK_WIRE'>('WALLET_BALANCE');
  const [riskAcknowledged, setRiskAcknowledged] = useState<boolean>(false);
  const [purchasing, setPurchasing] = useState<boolean>(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [isDepositModalOpen, setIsDepositModalOpen] = useState<boolean>(false);
  const [createdPackageCode, setCreatedPackageCode] = useState<string | null>(null);
  const [userPackages, setUserPackages] = useState<any[]>([]);
  const [userPackagesLoading, setUserPackagesLoading] = useState<boolean>(false);
  const [pkgConfig, setPkgConfig] = useState<{
    minAmount: number;
    maxAmount: number;
    monthlyReturnRate: number;
    lockInMonths: number;
    payoutDayOfMonth: number;
    availableTerms: Array<{ months: number; monthlyRate: number; aprLabel: string; name: string }>;
    plans: Array<{
      id: string;
      name: string;
      badge?: string;
      description: string;
      minAmount: number;
      maxAmount: number;
      lockInMonths: number;
      monthlyReturnRate: number;
      aprLabel: string;
      currency: string;
      isActive: boolean;
      isFeatured?: boolean;
    }>;
  }>({
    minAmount: 1000,
    maxAmount: 10000,
    monthlyReturnRate: 0.01,
    lockInMonths: 6,
    payoutDayOfMonth: 1,
    availableTerms: [
      { months: 3, monthlyRate: 0.008, aprLabel: '9.6% APR', name: '3 Months (Quarterly)' },
      { months: 6, monthlyRate: 0.01, aprLabel: '12.0% APR', name: '6 Months (Classic)' },
      { months: 12, monthlyRate: 0.0125, aprLabel: '15.0% APR', name: '12 Months (Annual Maximizer)' },
    ],
    plans: [],
  });
  const [cmsSettings, setCmsSettings] = useState<Record<string, string>>({});

  const loadTiersAndCatalog = useCallback(async () => {
    try {
      const res = await api.get('/packages/tiers', { params: { _t: Date.now() } });
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        const livePlans = Array.isArray(d.plans) ? d.plans : [];
        setPkgConfig((prev) => ({
          ...prev,
          minAmount: Number(d.minAmount) || 1000,
          maxAmount: Number(d.maxAmount) || 10000,
          monthlyReturnRate: Number(d.monthlyReturnRate) || 0.01,
          lockInMonths: Number(d.lockInMonths) || 6,
          payoutDayOfMonth: Number(d.payoutDayOfMonth) || 1,
          availableTerms: Array.isArray(d.availableTerms) && d.availableTerms.length > 0 ? d.availableTerms : prev.availableTerms,
          plans: livePlans,
        }));
        if (d.lockInMonths) setSelectedTerm(Number(d.lockInMonths));
      }
    } catch {
      // keep existing catalog state on transient network error
    }
  }, []);

  const loadMyPackages = useCallback(async () => {
    if (!user) {
      setUserPackages([]);
      return;
    }
    setUserPackagesLoading(true);
    try {
      const res = await api.get('/packages', { params: { _t: Date.now() } });
      const list = res.data?.packages || res.data?.data || [];
      if (Array.isArray(list)) setUserPackages(list);
    } catch {
      // non-blocking
    } finally {
      setUserPackagesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadTiersAndCatalog();

    api.get('/cms/settings')
      .then((res) => {
        if (res.data?.settings) setCmsSettings(res.data.settings);
      })
      .catch(() => {});
  }, [loadTiersAndCatalog]);

  useEffect(() => {
    loadMyPackages();
  }, [loadMyPackages]);

  useEffect(() => {
    const handleFocus = () => {
      loadTiersAndCatalog();
      if (user) loadMyPackages();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [loadTiersAndCatalog, loadMyPackages, user]);

  useEffect(() => {
    if (!user) {
      setHasActiveUpiOptions(false);
      return;
    }
    api.get('/wallet/deposit/instructions', { params: { _t: Date.now() } })
      .then((res) => {
        const upi = res.data?.data?.upi;
        const methods = Array.isArray(upi?.methods) ? upi.methods : [];
        setHasActiveUpiOptions(Boolean(upi?.enabled && methods.length > 0));
      })
      .catch(() => setHasActiveUpiOptions(false));
  }, [user]);

  const depositsAllowed = isFeatureEnabled('DEPOSITS');
  const upiFundingAvailable = depositsAllowed && isFeatureEnabled('GATEWAY_UPI_IMPS') && hasActiveUpiOptions;
  const cardFundingAvailable =
    depositsAllowed && isFeatureEnabled('GATEWAY_RAZORPAY') && isFeatureEnabled('GATEWAY_CARD_PAYMENT');
  const usdtFundingAvailable =
    depositsAllowed && isFeatureEnabled('GATEWAY_CRYPTO_ONCHAIN') && isFeatureEnabled('NETWORK_USDT_BEP20');
  const wireFundingAvailable = depositsAllowed && isFeatureEnabled('GATEWAY_BANK_WIRE');

  useEffect(() => {
    if (
      (depositMethod === 'UPI' && !upiFundingAvailable) ||
      (depositMethod === 'RAZORPAY' && !cardFundingAvailable) ||
      (depositMethod === 'USDT_TRC20' && !usdtFundingAvailable) ||
      (depositMethod === 'BANK_WIRE' && !wireFundingAvailable)
    ) {
      setDepositMethod('WALLET_BALANCE');
    }
  }, [depositMethod, upiFundingAvailable, cardFundingAvailable, usdtFundingAvailable, wireFundingAvailable]);

  const vars = buildPlatformVariablesFromSettings(cmsSettings);
  const terms = pkgConfig.availableTerms.map((t) => ({
    months: t.months,
    label: `${t.months} Months`,
    sublabel: t.name,
    rate: t.monthlyRate,
    apr: t.aprLabel,
  }));

  const activeSelectedPlan = selectedPlanId
    ? pkgConfig.plans.find((p) => p.id === selectedPlanId) || null
    : null;

  const currentTermObj = activeSelectedPlan
    ? {
        months: activeSelectedPlan.lockInMonths,
        label: `${activeSelectedPlan.lockInMonths} Months`,
        sublabel: activeSelectedPlan.name,
        rate: activeSelectedPlan.monthlyReturnRate,
        apr: activeSelectedPlan.aprLabel || `${(activeSelectedPlan.monthlyReturnRate * 12 * 100).toFixed(1)}% APR`,
      }
    : terms.find((t) => t.months === selectedTerm) || terms[1] || terms[0];

  const minPkg = activeSelectedPlan ? activeSelectedPlan.minAmount : pkgConfig.minAmount;
  const maxPkg = activeSelectedPlan ? activeSelectedPlan.maxAmount : pkgConfig.maxAmount;
  const effectiveSelectedAmount = Math.min(Math.max(selectedAmount, minPkg), maxPkg);
  const effectiveTermMonths = activeSelectedPlan ? activeSelectedPlan.lockInMonths : selectedTerm;
  const monthlyRate = currentTermObj.rate;
  const monthlyEst = effectiveSelectedAmount * monthlyRate;
  const totalReturnsEst = monthlyEst * effectiveTermMonths;
  const totalMaturity = effectiveSelectedAmount + totalReturnsEst;

  const t1Max = Math.round(pkgConfig.minAmount + (pkgConfig.maxAmount - pkgConfig.minAmount) * 0.2);
  const t2Min = Math.round(pkgConfig.minAmount + (pkgConfig.maxAmount - pkgConfig.minAmount) * 0.25);
  const t2Max = Math.round(pkgConfig.minAmount + (pkgConfig.maxAmount - pkgConfig.minAmount) * 0.65);
  const t3Min = Math.round(pkgConfig.minAmount + (pkgConfig.maxAmount - pkgConfig.minAmount) * 0.72);

  const displayPlans =
    pkgConfig.plans.length > 0
      ? pkgConfig.plans
      : [
          {
            id: 'default-core',
            name: 'Core Package',
            badge: '',
            minAmount: pkgConfig.minAmount,
            maxAmount: t1Max,
            lockInMonths: selectedTerm,
            monthlyReturnRate: monthlyRate,
            aprLabel: currentTermObj.apr,
            currency: 'USD',
            isActive: true,
            isFeatured: false,
            description: 'Entry-level digital capital allocation with monthly distributions.',
          },
          {
            id: 'default-growth',
            name: 'Growth Package',
            badge: 'Popular',
            minAmount: t2Min,
            maxAmount: t2Max,
            lockInMonths: selectedTerm,
            monthlyReturnRate: monthlyRate,
            aprLabel: currentTermObj.apr,
            currency: 'USD',
            isActive: true,
            isFeatured: true,
            description: 'Balanced medium allocation with predictable monthly target credits.',
          },
          {
            id: 'default-prime',
            name: 'Prime Package',
            badge: 'VIP',
            minAmount: t3Min,
            maxAmount: pkgConfig.maxAmount,
            lockInMonths: selectedTerm,
            monthlyReturnRate: monthlyRate,
            aprLabel: currentTermObj.apr,
            currency: 'USD',
            isActive: true,
            isFeatured: false,
            description: 'Maximum single package size with VIP counter settlement priority.',
          },
        ];

  const rzpCommPct = Math.max(0, parseFloat(cmsSettings.razorpay_commission_percent || '5.0') || 5.0);
  const rzpGatewayPct = Math.max(0, parseFloat(cmsSettings.razorpay_gateway_fee_percent || '3.0') || 3.0);
  const rzpSpreadPct = Math.max(0, Number((rzpCommPct - rzpGatewayPct).toFixed(2)));
  const presetAmounts = Array.from(
    new Set([
      minPkg,
      Math.round(minPkg + (maxPkg - minPkg) * 0.25),
      Math.round((minPkg + maxPkg) / 2),
      Math.round(minPkg + (maxPkg - minPkg) * 0.75),
      maxPkg,
    ])
  )
    .filter((v) => v >= minPkg && v <= maxPkg)
    .sort((a, b) => a - b);

  const handlePurchase = async () => {
    if (!user) {
      router.push('/login?redirect=/packages');
      return;
    }
    if (!riskAcknowledged) {
      setPurchaseError('Please acknowledge the terms and market risk disclosure.');
      return;
    }
    setPurchasing(true);
    setPurchaseError(null);
    setPurchaseSuccess(null);

    try {
      const res = await api.post('/packages/purchase', {
        amount: effectiveSelectedAmount,
        depositMethod,
        lockInMonths: effectiveTermMonths,
        ...(activeSelectedPlan && pkgConfig.plans.length > 0 ? { planId: activeSelectedPlan.id } : {}),
      });

      if (res.data?.success) {
        const pkgCode = res.data?.package?.packageCode;
        if (pkgCode) setCreatedPackageCode(pkgCode);
        setPurchaseSuccess(res.data.message || 'Investment package allocated successfully!');
        refreshBalances(true);
        notifyBalanceUpdated();
        loadMyPackages();

        // If paying via crypto, UPI, Razorpay, or bank wire, automatically open the Deposit modal
        if (depositMethod === 'UPI' || depositMethod === 'USDT_TRC20' || depositMethod === 'BANK_WIRE' || depositMethod === 'RAZORPAY') {
          setIsDepositModalOpen(true);
        }
      } else {
        setPurchaseError(res.data?.message || 'Failed to activate package');
      }
    } catch (err: any) {
      setPurchaseError(
        err.response?.data?.message || err.message || 'An error occurred during package allocation'
      );
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
      
      {/* HEADER */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
          <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Fixed Deposit & Structured Digital Capital Engine</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Avora Fixed Deposit Packages
        </h1>
        <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed">
          Structured capital deployment with configurable terms and automated double-entry ledger settlement on the {vars.payout_day} of every month.
        </p>
      </div>

      {/* LIVE AVAILABLE BALANCE OVERVIEW */}
      {user && (
        <div className="max-w-3xl mx-auto">
          <AvailableBalanceBanner
            mode="overview"
            currencies={['USD', 'USDT']}
            label="Your Available Wallet Balance"
            onDepositClick={() => setIsDepositModalOpen(true)}
          />
        </div>
      )}

      {/* DURATION SELECTOR TABS */}
      <div className="max-w-2xl mx-auto p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
        {terms.map((t) => (
          <button
            key={t.months}
            onClick={() => {
              setSelectedPlanId(null);
              setSelectedTerm(t.months);
            }}
            className={`flex-1 min-w-[110px] py-3 px-4 rounded-xl text-center transition-all cursor-pointer ${
              effectiveTermMonths === t.months && !activeSelectedPlan
                ? 'bg-emerald-600 text-white font-black shadow-md'
                : 'bg-white/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 font-bold border border-slate-200/80 dark:border-slate-700/80'
            }`}
          >
            <div className="text-sm">{t.label}</div>
            <div
              className={`text-[11px] font-bold ${
                effectiveTermMonths === t.months && !activeSelectedPlan
                  ? 'text-emerald-100'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {t.apr}
            </div>
          </button>
        ))}
      </div>

      {/* LIVE PUBLIC FD PLANS GRID (ADMIN-MANAGED) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {displayPlans.map((plan) => {
          const isPlanSelected =
            selectedPlanId === plan.id ||
            (!selectedPlanId && selectedAmount >= plan.minAmount && selectedAmount <= plan.maxAmount && effectiveTermMonths === plan.lockInMonths);
          const planRatePct = (Number(plan.monthlyReturnRate) * 100).toFixed(2);
          return (
            <div
              key={plan.id}
              className={`p-5 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border transition-all flex flex-col justify-between ${
                isPlanSelected
                  ? 'border-emerald-600 shadow-xl ring-2 ring-emerald-500/20'
                  : plan.isFeatured
                  ? 'border-emerald-500/40 shadow-md'
                  : 'border-slate-200 dark:border-slate-800 shadow-sm'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      {plan.name}
                    </span>
                    {plan.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    {plan.lockInMonths}-Month Term
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-2xl font-black text-slate-900 dark:text-white">
                    ${Number(plan.minAmount).toLocaleString()} – ${Number(plan.maxAmount).toLocaleString()}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {plan.currency || 'USD'} per allocation
                  </p>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-400 mt-4 leading-relaxed">
                  {plan.description}
                </p>

                <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{planRatePct}% monthly return ({plan.aprLabel || `${(Number(plan.monthlyReturnRate) * 1200).toFixed(1)}% APR`})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Credited {vars.payout_day} of each month via double-entry ledger</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Principal released automatically at {plan.lockInMonths}-month maturity</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (pkgConfig.plans.length > 0) setSelectedPlanId(plan.id);
                  setSelectedTerm(plan.lockInMonths);
                  setSelectedAmount(plan.minAmount);
                  document.getElementById('fd-allocation-desk')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className={`mt-6 w-full py-2.5 rounded-xl font-bold text-xs border transition-colors cursor-pointer ${
                  isPlanSelected
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-emerald-600 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                }`}
              >
                {isPlanSelected
                  ? `Selected: ${plan.name} ($${Number(plan.minAmount).toLocaleString()}+)`
                  : `Select ${plan.name} ($${Number(plan.minAmount).toLocaleString()})`}
              </button>
            </div>
          );
        })}
      </div>

      {/* LIVE USER FIXED DEPOSIT PACKAGES (INCLUDES ADMIN-DEPLOYED & SELF-PURCHASED FDs) */}
      {user && (
        <div className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                <span>My Fixed Deposit Packages ({userPackages.length})</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All active, pending, and matured Fixed Deposits on your Avora Bank account — updated in real time.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={loadMyPackages}
                disabled={userPackagesLoading}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${userPackagesLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <Link
                href="/dashboard?tab=packages"
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Open Full Portfolio</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {userPackagesLoading && userPackages.length === 0 ? (
            <div className="py-10 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
              <span>Loading your Fixed Deposit packages...</span>
            </div>
          ) : userPackages.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
              You don&apos;t have any Fixed Deposit packages yet. Choose a plan above or allocate below to start earning monthly returns.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {userPackages.map((pkg) => {
                const statusColors =
                  pkg.status === 'ACTIVE'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                    : pkg.status === 'PENDING_PAYMENT'
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
                    : pkg.status === 'CANCELLED'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                    : 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30';
                return (
                  <div
                    key={pkg.id}
                    className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                        {pkg.packageCode}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${statusColors}`}>
                        {pkg.status}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div>
                        <p className="text-xl font-black font-mono text-slate-900 dark:text-white">
                          ${parseFloat(pkg.amount || '0').toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {pkg.currency || 'USD'}
                        </p>
                        <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                          +${parseFloat(pkg.projectedMonthly || '0').toFixed(2)}/mo ({pkg.returnRatePercent || '1.0%'})
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                        {pkg.lockInMonths} Months
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-200/80 dark:border-slate-800">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Start Date</span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {pkg.lockInStart ? new Date(pkg.lockInStart).toLocaleDateString() : 'Pending'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Maturity Date</span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {pkg.lockInEnd ? new Date(pkg.lockInEnd).toLocaleDateString() : 'Pending'}
                        </span>
                      </div>
                    </div>

                    {pkg.status === 'ACTIVE' && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          <span>Earned: +${parseFloat(pkg.totalEarned || '0').toFixed(2)}</span>
                          <span>{pkg.progressPercent || 0}% ({pkg.daysRemaining ?? 0}d left)</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${Math.min(100, Math.max(2, pkg.progressPercent || 0))}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CUSTOM ALLOCATOR & RETURN CALCULATOR */}
      <div id="fd-allocation-desk" className="max-w-3xl mx-auto rounded-3xl p-5 sm:p-10 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-6 sm:space-y-8">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                Package Calculator & Allocation Desk
              </h3>
              <InvestmentInfoTip
                tone="emerald"
                title="What Happens When You Invest in an FD Package"
                subtitle={`${selectedTerm}-Month Lock-In • ${(monthlyRate * 100).toFixed(2)}% Monthly Return`}
                items={[
                  {
                    label: 'Principal Moves to Locked Vault',
                    detail: 'Your invested amount moves from Available USD Wallet into Locked FD Principal for the selected lock-in period (or activates once your deposit is verified).',
                  },
                  {
                    label: 'Monthly Yield Credits to Available USD',
                    detail: `Each completed monthly cycle credits ${(monthlyRate * 100).toFixed(2)}% (+$${monthlyEst.toFixed(2)} USD/mo) directly to your liquid Available USD Wallet — withdrawable immediately.`,
                  },
                  {
                    label: 'Maturity Principal Release',
                    detail: `After ${selectedTerm} months, your full principal is released back into your Available USD Wallet (or via Dashboard → Request Withdrawal Settlement → FD Principal).`,
                  },
                  {
                    label: 'Where to Track Your Package',
                    detail: 'Track countdown, paid monthly yields, and maturity dates inside Client Dashboard → Investments → Fixed Deposits.',
                  },
                ]}
                linkHref="/dashboard"
                linkLabel="View My Packages in Dashboard"
              />
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">
              {activeSelectedPlan ? `${activeSelectedPlan.name} · ` : ''}{effectiveTermMonths} Months @ {(monthlyRate * 100).toFixed(2)}%/mo
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Choose your package amount from ${minPkg.toLocaleString()} to ${maxPkg.toLocaleString()} USD. You can hold multiple packages simultaneously.
          </p>
        </div>

        {/* AMOUNT SLIDER & PRESETS */}
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="text-xs uppercase font-bold text-slate-500">Package Value</span>
            <span className="font-mono text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
              ${effectiveSelectedAmount.toLocaleString()} USD
            </span>
          </div>

          <input
            type="range"
            min={minPkg}
            max={maxPkg}
            step="500"
            value={effectiveSelectedAmount}
            onChange={(e) => setSelectedAmount(Number(e.target.value))}
            className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            {presetAmounts.map((amt) => (
              <button
                key={amt}
                onClick={() => setSelectedAmount(amt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                  effectiveSelectedAmount === amt
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                ${amt.toLocaleString()}
              </button>
            ))}
          </div>
        </div>

        {/* PROJECTION STATS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Target Monthly Return</span>
            <p className="font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              +${monthlyEst.toFixed(2)} USD
            </p>
            <span className="text-[11px] text-slate-400">{(monthlyRate * 100).toFixed(2)}% / month</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Total {effectiveTermMonths}-Month Returns</span>
            <p className="font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              +${totalReturnsEst.toFixed(2)} USD
            </p>
            <span className="text-[11px] text-slate-400">Paid out monthly</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Capital + Returns</span>
            <p className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-1">
              ${totalMaturity.toFixed(2)} USD
            </p>
            <span className="text-[11px] text-slate-400">At lock-in maturity</span>
          </div>
        </div>

        {/* FUNDING METHOD SELECTOR */}
        <div className="space-y-3">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Funding Method
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => setDepositMethod('WALLET_BALANCE')}
              className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                depositMethod === 'WALLET_BALANCE'
                  ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Wallet className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">Avora Balance</span>
              </div>
              {user && balanceLoaded ? (
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  Avail: ${getAvailable('USD').toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </span>
              ) : (
                <span className="text-[11px] text-slate-500">Instant 1-Click • 0% Fee</span>
              )}
            </button>

            {upiFundingAvailable && (
              <button
                type="button"
                onClick={() => setDepositMethod('UPI')}
                className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                  depositMethod === 'UPI'
                    ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <QrCode className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">UPI (India)</span>
                </div>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  0% Avora Fee • QR &amp; Proof
                </span>
              </button>
            )}

            {cardFundingAvailable && (
              <button
                type="button"
                onClick={() => setDepositMethod('RAZORPAY')}
                className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                  depositMethod === 'RAZORPAY'
                    ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">Card Payment</span>
                </div>
                <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                  {rzpCommPct.toFixed(1)}% Fee ({rzpGatewayPct.toFixed(1)}% RZP + {rzpSpreadPct.toFixed(1)}% Avora)
                </span>
              </button>
            )}

            {usdtFundingAvailable && (
              <button
                type="button"
                onClick={() => setDepositMethod('USDT_TRC20')}
                className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                  depositMethod === 'USDT_TRC20'
                    ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Smartphone className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">USDT (BEP-20)</span>
                </div>
                <span className="text-[11px] text-slate-500">0% Deposit Fee • On-Chain</span>
              </button>
            )}

            {wireFundingAvailable && (
              <button
                type="button"
                onClick={() => setDepositMethod('BANK_WIRE')}
                className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                  depositMethod === 'BANK_WIRE'
                    ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Building className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">Bank Wire / SWIFT</span>
                </div>
                <span className="text-[11px] text-slate-500">Institutional Fiat Rail</span>
              </button>
            )}
          </div>

          {depositMethod === 'WALLET_BALANCE' && user && (
            <AvailableBalanceBanner
              mode="single"
              currency="USD"
              requiredAmount={effectiveSelectedAmount}
              label="Available USD Wallet Balance"
              onDepositClick={() => setIsDepositModalOpen(true)}
              helperNote="Fixed Deposit packages funded via Avora Balance debit your Available USD Wallet instantaneously with 0% fee."
            />
          )}

          {depositMethod === 'UPI' && (
            <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-500/25 text-xs text-slate-700 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-bold text-emerald-700 dark:text-emerald-300">UPI Payment (0% Avora Deposit Fee): </span>
                <span>
                  After confirming, select an active official Avora UPI option, scan the QR or copy the UPI ID, pay via your Indian UPI app, and upload your UTR + payment proof for Admin verification.
                </span>
              </div>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                0% Avora Fee
              </span>
            </div>
          )}

          {depositMethod === 'RAZORPAY' && (
            <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-500/25 text-xs text-slate-700 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-bold text-blue-700 dark:text-blue-300">Razorpay {rzpCommPct.toFixed(1)}% Commission Breakdown: </span>
                <span>
                  {rzpGatewayPct.toFixed(1)}% Razorpay Gateway Fee (${((effectiveSelectedAmount * rzpGatewayPct) / 100).toFixed(2)}) + {rzpSpreadPct.toFixed(1)}% Avora Margin (${((effectiveSelectedAmount * rzpSpreadPct) / 100).toFixed(2)}) = +${((effectiveSelectedAmount * rzpCommPct) / 100).toFixed(2)} USD
                </span>
              </div>
              <span className="font-mono font-bold text-blue-700 dark:text-blue-300 shrink-0">
                Total Payable: ${(effectiveSelectedAmount * (1 + rzpCommPct / 100)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
              </span>
            </div>
          )}
        </div>

        {/* RISK NOTICE */}
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <span className="font-bold">Required Risk Notice: </span>
              All returns stated are proposed and target performance benchmarks, subject to digital market risks and platform terms. Capital is locked for a strict term of {selectedTerm} calendar months. Monthly returns are credited on the {vars.payout_day} of each month.
            </div>
          </div>

          <label className="flex items-center gap-3 pt-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={riskAcknowledged}
              onChange={(e) => setRiskAcknowledged(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>I acknowledge and accept the proposed return terms, market risks, and {selectedTerm}-month lock-in.</span>
          </label>
        </div>

        {/* FEEDBACK NOTICES */}
        {purchaseSuccess && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{purchaseSuccess}</span>
            </div>
            {(depositMethod === 'UPI' || depositMethod === 'USDT_TRC20' || depositMethod === 'BANK_WIRE') && (
              <button
                type="button"
                onClick={() => setIsDepositModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer shadow-md transition-all shrink-0"
              >
                <QrCode className="w-4 h-4" />
                <span>{depositMethod === 'UPI' ? 'Open UPI QR & Upload Proof' : 'View Deposit QR Code'}</span>
              </button>
            )}
          </div>
        )}

        {purchaseError && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{purchaseError}</span>
          </div>
        )}

        {/* ACTION BUTTON */}
        {user ? (
          <button
            onClick={handlePurchase}
            disabled={!riskAcknowledged || purchasing}
            className={`w-full py-4 rounded-xl font-bold text-sm text-center transition-all flex items-center justify-center gap-2 shadow-lg ${
              riskAcknowledged && !purchasing
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25 cursor-pointer'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
            }`}
          >
            {purchasing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Allocating Fixed Deposit Package...
              </>
            ) : (
              <>
                Confirm & Activate {effectiveTermMonths}-Month FD Package (${effectiveSelectedAmount.toLocaleString()} USD)
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        ) : (
          <div className="space-y-3 text-center">
            <Link
              href="/register"
              className="w-full py-4 rounded-xl font-bold text-sm text-center bg-emerald-600 hover:bg-emerald-700 text-white transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25"
            >
              Sign Up to Purchase Packages
              <ArrowRight className="w-4 h-4" />
            </Link>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Already have an account? <Link href="/login" className="text-emerald-600 dark:text-emerald-400 font-semibold underline">Sign In</Link>
            </p>
          </div>
        )}
      </div>

      {/* POPUP DEPOSIT QR MODAL FOR UPI / CRYPTO / RAZORPAY / BANK WIRE FUNDING */}
      <DepositModal
        isOpen={isDepositModalOpen}
        onClose={() => setIsDepositModalOpen(false)}
        initialAmount={effectiveSelectedAmount}
        initialRail={
          depositMethod === 'UPI'
            ? 'UPI'
            : depositMethod === 'BANK_WIRE'
            ? 'BANK_WIRE'
            : depositMethod === 'RAZORPAY'
            ? 'RAZORPAY'
            : 'USDT'
        }
        initialNetwork="BEP20"
        intendedPackageCode={createdPackageCode || undefined}
        onDepositSuccess={() => {
          setPurchaseSuccess('Deposit transaction submitted! Our desk will verify payment and activate your package.');
          refreshBalances(true);
          notifyBalanceUpdated();
        }}
      />
    </div>
  );
}
