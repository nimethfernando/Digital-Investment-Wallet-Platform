'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CreditCard,
  Landmark,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Zap,
  Clock,
  ArrowRightLeft,
  AlertCircle,
  Loader2,
  QrCode,
  Copy,
  Check,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWalletBalance, notifyBalanceUpdated } from '../../context/WalletBalanceContext';
import { useFeatureControls } from '../../context/FeatureControlContext';
import { api, extractErrorMessage } from '../../lib/api';
import { DepositModal } from '../../components/DepositModal';
import { AvailableBalanceBanner } from '../../components/AvailableBalanceBanner';

interface ActiveBankAccount {
  id: string;
  label: string;
  currency: string;
  bankName: string;
  beneficiaryName: string;
  accountNumberOrIban: string;
  swiftOrBic?: string;
  routingOrIfsc?: string;
  branchAddress?: string;
  country?: string;
  minDeposit?: number;
  instructions?: string;
  isActive: boolean;
}

interface FiatCurrency {
  code: string;
  symbol: string;
  name: string;
  flag: string;
  perUsd: number; // units of fiat per 1 USD (live from /otc/rates)
}

interface CryptoToken {
  code: string;
  name: string;
  chain: string;
  icon: string;
  priceInUsd: number; // live USD spot price per 1 token
}

const BASE_FIAT_META: Omit<FiatCurrency, 'perUsd'>[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', flag: '🇺🇸' },
  { code: 'EUR', symbol: '€', name: 'Euro', flag: '🇪🇺' },
  { code: 'GBP', symbol: '£', name: 'British Pound', flag: '🇬🇧' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', flag: '🇦🇪' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', flag: '🇮🇳' },
  { code: 'GEL', symbol: '₾', name: 'Georgian Lari', flag: '🇬🇪' },
];

const INITIAL_PER_USD: Record<string, number> = {
  USD: 1.0,
  EUR: 0.909,
  GBP: 0.785,
  AED: 3.6725,
  INR: 93.96,
  GEL: 2.593,
};

export default function BuyCryptoPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { refreshBalances } = useWalletBalance();

  const [perUsdRates, setPerUsdRates] = useState<Record<string, number>>(INITIAL_PER_USD);
  const [cryptoPrices, setCryptoPrices] = useState<{ USDT: number; BTC: number; ETH: number }>({
    USDT: 1.0,
    BTC: 65000.0,
    ETH: 1850.0,
  });
  const [rateSourceLabel, setRateSourceLabel] = useState<string>('Live Market Feed');

  const [fiatAmount, setFiatAmount] = useState<string>('1000');
  const [cryptoInput, setCryptoInput] = useState<string>('1000');
  const [inputSide, setInputSide] = useState<'FIAT' | 'CRYPTO'>('FIAT');
  const [selectedFiatCode, setSelectedFiatCode] = useState<string>('USD');
  const [selectedCryptoKey, setSelectedCryptoKey] = useState<string>('USDT_BEP-20');
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'upi' | 'wire'>('razorpay');
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [proofUrl, setProofUrl] = useState<string>('');
  const [proofFileName, setProofFileName] = useState<string>('');
  const [uploadingProof, setUploadingProof] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [bankAccounts, setBankAccounts] = useState<ActiveBankAccount[]>([]);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>('');
  const [razorpayHasLiveKeys, setRazorpayHasLiveKeys] = useState<boolean>(true);
  const [razorpayCommPct, setRazorpayCommPct] = useState<number>(5.0);
  const [razorpayGatewayPct, setRazorpayGatewayPct] = useState<number>(3.0);
  const [bankWireFeePct, setBankWireFeePct] = useState<number>(5.0);
  const [upiFeePct, setUpiFeePct] = useState<number>(0.0);

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderProcessing, setOrderProcessing] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<any | null>(null);
  const [depositQrModalOpen, setDepositQrModalOpen] = useState(false);

  // Fetch live fiat rates from backend /otc/rates + live BTC/ETH spot rates
  useEffect(() => {
    let active = true;

    const loadLiveMarketPricing = async () => {
      try {
        const res = await api.get('/otc/rates');
        if (active && res.data?.success && res.data?.rates) {
          setPerUsdRates((prev) => ({
            ...prev,
            ...res.data.rates,
            USD: 1.0,
          }));
          const srvBtc = res.data.rates.BTC ? 1 / parseFloat(res.data.rates.BTC) : undefined;
          const srvEth = res.data.rates.ETH ? 1 / parseFloat(res.data.rates.ETH) : undefined;
          setCryptoPrices((prev) => ({
            USDT: 1.0,
            BTC: srvBtc && Number.isFinite(srvBtc) ? Number(srvBtc.toFixed(2)) : prev.BTC,
            ETH: srvEth && Number.isFinite(srvEth) ? Number(srvEth.toFixed(2)) : prev.ETH,
          }));
          if (res.data.source) {
            setRateSourceLabel(res.data.source);
          }
        }
      } catch {
        // Retain latest cached backend rates (single source of truth with Admin overrides & Zero-Loss Guard)
      }
    };

    loadLiveMarketPricing();
    const interval = setInterval(loadLiveMarketPricing, 60000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // Fetch dynamic Regional & Currency feature flags
  const [featureMap, setFeatureMap] = useState<Record<string, any>>({});

  useEffect(() => {
    let active = true;
    const loadFeatureFlags = async () => {
      try {
        const res = await api.get('/cms/feature-flags');
        if (active && res.data?.success && res.data?.data?.featureMap) {
          setFeatureMap(res.data.data.featureMap);
        }
      } catch {
        // Silently retain latest
      }
    };
    loadFeatureFlags();
    const interval = setInterval(loadFeatureFlags, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const fiatList: FiatCurrency[] = useMemo(() => {
    return BASE_FIAT_META.filter((m) => {
      const curOff = featureMap[`CURRENCY_${m.code}`]?.enabled === false;
      const buyOff = featureMap[`BUY_CRYPTO_CURRENCY_${m.code}`]?.enabled === false;
      const countryCode =
        m.code === 'INR' ? 'IN' :
        m.code === 'LKR' ? 'LK' :
        m.code === 'AED' ? 'AE' :
        m.code === 'GEL' ? 'GE' :
        m.code === 'EUR' ? 'EU' :
        m.code === 'GBP' ? 'GB' : 'US';
      const countryOff = featureMap[`COUNTRY_${countryCode}`]?.enabled === false;
      return !curOff && !buyOff && !countryOff;
    }).map((m) => ({
      ...m,
      perUsd: perUsdRates[m.code] || 1.0,
    }));
  }, [featureMap, perUsdRates]);

  // Fallback selectedFiatCode if currently selected currency was disabled by Admin
  useEffect(() => {
    if (fiatList.length > 0) {
      const exists = fiatList.some((f) => f.code === selectedFiatCode);
      if (!exists) {
        setSelectedFiatCode(fiatList[0].code);
      }
    }
  }, [fiatList, selectedFiatCode]);

  const cryptoList: CryptoToken[] = [
    { code: 'USDT', name: 'Tether USD', chain: 'BEP-20', icon: '₮', priceInUsd: cryptoPrices.USDT },
    { code: 'BTC', name: 'Bitcoin', chain: 'Native', icon: '₿', priceInUsd: cryptoPrices.BTC },
    { code: 'ETH', name: 'Ethereum', chain: 'Native', icon: 'Ξ', priceInUsd: cryptoPrices.ETH },
  ];

  const selectedFiat = fiatList.find((f) => f.code === selectedFiatCode) || fiatList[0];
  const selectedCrypto =
    cryptoList.find((c) => `${c.code}_${c.chain}` === selectedCryptoKey) || cryptoList[0];

  const isRazorpayRail = paymentMethod === 'razorpay';
  const activeCommissionPercent = isRazorpayRail
    ? razorpayCommPct
    : paymentMethod === 'wire'
    ? bankWireFeePct
    : upiFeePct;
  const activeGatewayFeePercent = isRazorpayRail ? razorpayGatewayPct : 0;
  const activePlatformMarginPercent = Math.max(0, activeCommissionPercent - activeGatewayFeePercent);
  const netFactor = Math.max(0.01, 1 - activeCommissionPercent / 100);

  const rawFiatInput = Math.max(0, parseFloat(fiatAmount) || 0);
  const rawCryptoInput = Math.max(0, parseFloat(cryptoInput) || 0);

  const fiatValueInUsd =
    inputSide === 'FIAT'
      ? selectedFiat.perUsd > 0
        ? rawFiatInput / selectedFiat.perUsd
        : 0
      : (rawCryptoInput * selectedCrypto.priceInUsd) / netFactor;

  const numFiat =
    inputSide === 'FIAT'
      ? rawFiatInput
      : fiatValueInUsd * (selectedFiat.perUsd > 0 ? selectedFiat.perUsd : 1);

  const razorpayFeeUsd = fiatValueInUsd * (activeGatewayFeePercent / 100);
  const avoraMarginUsd = fiatValueInUsd * (activePlatformMarginPercent / 100);
  const totalCommissionUsd = razorpayFeeUsd + avoraMarginUsd;
  const netConvertedUsd = Math.max(0, fiatValueInUsd - totalCommissionUsd);
  const cryptoReceived =
    inputSide === 'CRYPTO'
      ? rawCryptoInput
      : selectedCrypto.priceInUsd > 0
      ? netConvertedUsd / selectedCrypto.priceInUsd
      : 0;
  const networkFee = 0.0;

  const handleToggleDirection = () => {
    if (inputSide === 'FIAT') {
      const decimals = selectedCrypto.code === 'USDT' ? 2 : 6;
      setCryptoInput(cryptoReceived > 0 ? cryptoReceived.toFixed(decimals) : '0');
      setInputSide('CRYPTO');
    } else {
      setFiatAmount(numFiat > 0 ? numFiat.toFixed(2) : '0');
      setInputSide('FIAT');
    }
  };

  const { isFeatureEnabled } = useFeatureControls();
  const [hasActiveUpiOptions, setHasActiveUpiOptions] = useState<boolean>(false);
  const [hasActiveBankAccounts, setHasActiveBankAccounts] = useState<boolean>(true);
  const [instructionsLoaded, setInstructionsLoaded] = useState<boolean>(false);

  // Publicly load commission settings for guests & logged-in users
  useEffect(() => {
    api
      .get('/cms/settings')
      .then((res) => {
        const s = res.data?.settings;
        if (s) {
          if (s.razorpay_commission_percent !== undefined) {
            const c = parseFloat(s.razorpay_commission_percent);
            if (Number.isFinite(c) && c >= 0) setRazorpayCommPct(c);
          }
          if (s.razorpay_gateway_fee_percent !== undefined) {
            const g = parseFloat(s.razorpay_gateway_fee_percent);
            if (Number.isFinite(g) && g >= 0) setRazorpayGatewayPct(g);
          }
          if (s.deposit_bank_wire_fee_percent !== undefined) {
            const bw = parseFloat(s.deposit_bank_wire_fee_percent);
            if (Number.isFinite(bw) && bw >= 0) setBankWireFeePct(bw);
          }
          if (s.deposit_upi_fee_percent !== undefined) {
            const uf = parseFloat(s.deposit_upi_fee_percent);
            if (Number.isFinite(uf) && uf >= 0) setUpiFeePct(uf);
          }
        }
      })
      .catch(() => {});
  }, []);

  // Load authenticated deposit instructions (live Razorpay status, active Bank Accounts, active UPI methods)
  useEffect(() => {
    if (!user) {
      setBankAccounts([]);
      setHasActiveUpiOptions(false);
      setHasActiveBankAccounts(true);
      setInstructionsLoaded(true);
      return;
    }
    setInstructionsLoaded(false);
    api
      .get('/wallet/deposit/instructions', { params: { _t: Date.now() } })
      .then((res) => {
        const d = res.data?.data;
        const rzp = d?.razorpay;
        if (rzp) {
          if (rzp.commissionPercent !== undefined) setRazorpayCommPct(Number(rzp.commissionPercent));
          if (rzp.gatewayFeePercent !== undefined) setRazorpayGatewayPct(Number(rzp.gatewayFeePercent));
          if (rzp.hasLiveKeys !== undefined) setRazorpayHasLiveKeys(Boolean(rzp.hasLiveKeys));
        }
        const upi = d?.upi;
        const methods = Array.isArray(upi?.methods) ? upi.methods : [];
        setHasActiveUpiOptions(Boolean(upi?.enabled && methods.length > 0));
        if (upi?.depositFeePercent !== undefined) {
          const uf = Number(upi.depositFeePercent);
          if (Number.isFinite(uf) && uf >= 0) setUpiFeePct(uf);
        }

        const bAccounts: ActiveBankAccount[] = Array.isArray(d?.bankWire?.accounts)
          ? d.bankWire.accounts.filter((a: any) => a.isActive !== false)
          : [];
        setBankAccounts(bAccounts);
        setHasActiveBankAccounts(Boolean(d?.bankWire?.enabled && bAccounts.length > 0));
        if (d?.bankWire?.depositFeePercent !== undefined) {
          const bw = Number(d.bankWire.depositFeePercent);
          if (Number.isFinite(bw) && bw >= 0) setBankWireFeePct(bw);
        }
        if (bAccounts.length > 0) {
          setSelectedBankAccountId((prev) =>
            prev && bAccounts.some((a) => a.id === prev) ? prev : bAccounts[0].id
          );
        }
      })
      .catch(() => {
        setHasActiveUpiOptions(false);
      })
      .finally(() => setInstructionsLoaded(true));
  }, [user]);

  const activeBankAccount = useMemo(() => {
    if (bankAccounts.length === 0) return null;
    return (
      bankAccounts.find((a) => a.id === selectedBankAccountId) ||
      bankAccounts.find((a) => a.currency === selectedFiat.code) ||
      bankAccounts[0]
    );
  }, [bankAccounts, selectedBankAccountId, selectedFiat.code]);

  // Exact wire amount converted into the selected Bank Account's accepted currency
  const wireAmountInBankCurrency = useMemo(() => {
    const bankCur = (activeBankAccount?.currency || 'USD').toUpperCase();
    if (bankCur === selectedFiat.code) return numFiat;
    const bankPerUsd = perUsdRates[bankCur] || 1.0;
    return fiatValueInUsd * bankPerUsd;
  }, [activeBankAccount, selectedFiat.code, numFiat, fiatValueInUsd, perUsdRates]);

  const isFlagOn = (key: string) => {
    if (!isFeatureEnabled(key)) return false;
    const item = featureMap[key];
    if (item && (item.effectiveEnabled === false || item.enabled === false)) return false;
    return true;
  };
  const upiBuyAvailable = isFlagOn('DEPOSITS') && isFlagOn('GATEWAY_UPI_IMPS') && instructionsLoaded && hasActiveUpiOptions;
  const cardsBuyAvailable = isFlagOn('GATEWAY_RAZORPAY') && isFlagOn('GATEWAY_CARD_PAYMENT') && razorpayHasLiveKeys;
  const wireBuyAvailable =
    isFlagOn('DEPOSITS') && isFlagOn('GATEWAY_BANK_WIRE') && (!user || !instructionsLoaded || hasActiveBankAccounts);

  useEffect(() => {
    const currentAllowed =
      (paymentMethod === 'upi' && upiBuyAvailable) ||
      (paymentMethod === 'wire' && wireBuyAvailable) ||
      (paymentMethod === 'razorpay' && cardsBuyAvailable);
    if (!currentAllowed) {
      if (cardsBuyAvailable) setPaymentMethod('razorpay');
      else if (wireBuyAvailable) setPaymentMethod('wire');
      else if (upiBuyAvailable) setPaymentMethod('upi');
    }
  }, [paymentMethod, upiBuyAvailable, cardsBuyAvailable, wireBuyAvailable]);

  const handleCopyText = (val: string, fieldKey: string) => {
    if (!val || typeof navigator === 'undefined') return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setOrderError('Transfer receipt file size must not exceed 10MB.');
      return;
    }
    setOrderError(null);
    setUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append('proof', file);
      const res = await api.post('/upload/document', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success && res.data?.url) {
        setProofUrl(res.data.url);
        setProofFileName(file.name);
      } else {
        throw new Error('Could not upload transfer receipt.');
      }
    } catch (err: any) {
      setOrderError(extractErrorMessage(err, 'Failed to upload transfer receipt.'));
    } finally {
      setUploadingProof(false);
    }
  };

  const handleQuickAmount = (val: number) => {
    setFiatAmount(val.toString());
  };

  const handleProceedClick = () => {
    if (!user) {
      router.push('/login?redirect=/buy-crypto');
      return;
    }
    if (paymentMethod === 'upi') {
      setDepositQrModalOpen(true);
      return;
    }
    setOrderError(null);
    setCreatedOrder(null);
    setPaymentRef('');
    setProofUrl('');
    setProofFileName('');
    if (paymentMethod === 'wire' && bankAccounts.length > 0) {
      const matchCur = bankAccounts.find((a) => a.currency === selectedFiat.code);
      if (matchCur) setSelectedBankAccountId(matchCur.id);
    }
    setOrderModalOpen(true);
  };

  const handleExecutePurchase = async () => {
    if (!user) {
      router.push('/login?redirect=/buy-crypto');
      return;
    }
    const isFiatOff =
      featureMap[`CURRENCY_${selectedFiatCode}`]?.enabled === false ||
      featureMap[`BUY_CRYPTO_CURRENCY_${selectedFiatCode}`]?.enabled === false;
    if (isFiatOff) {
      setOrderError(`Purchases in ${selectedFiatCode} are temporarily disabled by Platform Administration.`);
      return;
    }
    if (fiatValueInUsd < 10) {
      setOrderError('Minimum order value is $10.00 USD equivalent.');
      return;
    }

    if (paymentMethod === 'wire') {
      if (!activeBankAccount) {
        setOrderError('No active receiving bank account is currently available. Please use Card Checkout or contact support.');
        return;
      }
      const minWire = activeBankAccount.minDeposit || 500;
      if (wireAmountInBankCurrency < minWire) {
        setOrderError(
          `Minimum Bank Wire amount for ${activeBankAccount.label} is ${minWire.toLocaleString()} ${activeBankAccount.currency}.`
        );
        return;
      }
      if (!paymentRef.trim() || paymentRef.trim().length < 4) {
        setOrderError('Please enter your Bank Wire Reference / UTR / SWIFT Transfer ID after sending the wire.');
        return;
      }
    }

    setOrderProcessing(true);
    setOrderError(null);

    try {
      const targetCryptoAmount = Number(
        cryptoReceived.toFixed(selectedCrypto.code === 'USDT' ? 2 : 8)
      );

      if (isRazorpayRail) {
        const orderRes = await api.post('/wallet/razorpay/create-order', {
          amount: Number(fiatValueInUsd.toFixed(2)),
          currency: selectedCrypto.code,
          creditAmount: targetCryptoAmount,
          checkoutCurrency: 'USD',
          feeMode: 'DEDUCT_FROM_GROSS',
          purpose: `BUY_CRYPTO_${selectedCrypto.code}_${selectedCrypto.chain}_CARDS`,
        });

        const orderData = orderRes.data?.data;
        if (!orderData?.deposit) {
          throw new Error('Unable to initialize Card Checkout order');
        }

        const activeKeyId = orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';
        if (orderData.mode !== 'LIVE' || !activeKeyId || typeof window === 'undefined') {
          throw new Error('Live Card Gateway (Razorpay) is temporarily unavailable. Please try Bank Wire or retry shortly.');
        }

        const loadScript = (): Promise<boolean> =>
          new Promise((resolve) => {
            if ((window as any).Razorpay) return resolve(true);
            const script = document.createElement('script');
            script.src = 'https://checkout.razorpay.com/v1/checkout.js';
            script.async = true;
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
          });

        const loaded = await loadScript();
        if (!loaded || !(window as any).Razorpay) {
          throw new Error('Could not load Razorpay Card Checkout. Please disable ad/script blockers and try again.');
        }

        const rzp = new (window as any).Razorpay({
          key: activeKeyId,
          amount: orderData.amountSubunits,
          currency: orderData.checkoutCurrency || 'USD',
          name: 'Avora Bank',
          description: `Buy ${selectedCrypto.code} (${selectedCrypto.chain}) • Net ${orderData.feeBreakdown?.netWalletCredit} ${selectedCrypto.code}`,
          order_id: orderData.razorpayOrderId,
          notes: {
            project: 'AVORA_BANK',
            application: 'avora-bank-wallet',
            isolatedFrom: 'avora-library',
            depositCode: orderData.deposit.depositCode,
          },
          prefill: {
            name: orderData.user?.name || '',
            email: orderData.user?.email || '',
          },
          theme: { color: '#059669' },
          handler: async (response: any) => {
            try {
              const vRes = await api.post('/wallet/razorpay/verify', {
                depositId: orderData.deposit.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              if (vRes.data?.success) {
                setCreatedOrder({
                  ...orderData.deposit,
                  status: vRes.data.data?.status || 'APPROVED',
                  txHashOrRef: response.razorpay_payment_id,
                });
                refreshBalances(true);
                notifyBalanceUpdated();
              }
            } catch (vErr: any) {
              setOrderError(extractErrorMessage(vErr, 'Card payment verification failed.'));
            } finally {
              setOrderProcessing(false);
            }
          },
          modal: {
            ondismiss: () => setOrderProcessing(false),
          },
        });
        rzp.open();
        return;
      }

      // Bank Wire Crypto Purchase Order (linked to the chosen active Admin Bank Account)
      const res = await api.post('/wallet/deposit', {
        amount: targetCryptoAmount > 0 ? targetCryptoAmount : Number(netConvertedUsd.toFixed(2)),
        currency: selectedCrypto.code,
        depositMethod: 'BANK_WIRE',
        bankAccountId: activeBankAccount!.id,
        fiatAmount: Number(wireAmountInBankCurrency.toFixed(2)),
        fiatCurrency: activeBankAccount!.currency,
        txHashOrRef: paymentRef.trim(),
        proofUrl: proofUrl.trim() || undefined,
      });

      if (res.data?.success) {
        setCreatedOrder(res.data.data);
        refreshBalances(true);
        notifyBalanceUpdated();
      } else {
        setOrderError(res.data?.message || 'Unable to submit Bank Wire crypto purchase order.');
      }
    } catch (err: any) {
      setOrderError(extractErrorMessage(err, 'Failed to register purchase order with treasury.'));
    } finally {
      setOrderProcessing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
      {/* Hero Header */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-bold shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Aggregated Fiat-to-Crypto Rail • {rateSourceLabel}</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
          Instant <span className="text-emerald-600 dark:text-emerald-400">Buy Crypto</span> Gateway
        </h1>
        <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed">
          Acquire USDT (BEP-20), BTC, or ETH via live Card Checkout (Visa / Mastercard / RuPay) or institutional Bank Wire. Verified orders credit directly to your Avora Bank ledger.
        </p>
      </div>

      {/* Main Aggregator Card */}
      <div className="max-w-2xl mx-auto space-y-5">
        {user && (
          <AvailableBalanceBanner
            mode="overview"
            currencies={[selectedCrypto.code, 'USD', 'USDT', 'BTC', 'ETH']}
            label="Your Current Wallet Balances (Live)"
            compact
            onDepositClick={() => setDepositQrModalOpen(true)}
          />
        )}
        <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
          {/* STEP 1: TOP INPUT BOX (Fiat or Target Crypto depending on arrow toggle) */}
          {inputSide === 'FIAT' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>You Pay</span>
                <span className="text-slate-400 font-normal">Min: $50 USD • Max: $50,000 USD</span>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 transition-all">
                <input
                  type="number"
                  min="10"
                  max="5000000"
                  step="any"
                  value={fiatAmount}
                  onChange={(e) => {
                    let val = e.target.value;
                    if (/^0+[1-9]/.test(val)) val = val.replace(/^0+/, '');
                    else if (/^0{2,}$/.test(val)) val = '0';
                    setFiatAmount(val);
                  }}
                  placeholder="1000"
                  className="w-full bg-transparent text-2xl font-black font-mono focus:outline-none text-slate-900 dark:text-white"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={selectedFiat.code}
                    onChange={(e) => setSelectedFiatCode(e.target.value)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {fiatList.map((f) => (
                      <option key={f.code} value={f.code} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {f.flag} {f.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {[250, 500, 1000, 2500, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleQuickAmount(amt)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950 text-slate-700 dark:text-slate-200 hover:text-emerald-600 transition-colors cursor-pointer"
                  >
                    {selectedFiat.symbol}{amt}
                  </button>
                ))}
                {selectedFiat.code !== 'USD' && (
                  <span className="text-[11px] font-mono text-slate-400 ml-auto">
                    ≈ ${fiatValueInUsd.toFixed(2)} USD (1 USD = {selectedFiat.perUsd} {selectedFiat.code})
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>You Receive (Exact Crypto Amount)</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  Live Spot Pricing
                </span>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 transition-all">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={cryptoInput}
                  onChange={(e) => setCryptoInput(e.target.value)}
                  placeholder={selectedCrypto.code === 'USDT' ? '1000' : '0.1'}
                  className="w-full bg-transparent text-2xl font-black font-mono focus:outline-none text-emerald-600 dark:text-emerald-400"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={`${selectedCrypto.code}_${selectedCrypto.chain}`}
                    onChange={(e) => setSelectedCryptoKey(e.target.value)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {cryptoList.map((c, i) => (
                      <option key={`${c.code}_${c.chain}_${i}`} value={`${c.code}_${c.chain}`} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {c.code} ({c.chain})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick Crypto Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {(selectedCrypto.code === 'BTC'
                  ? [0.01, 0.05, 0.1, 0.5, 1]
                  : selectedCrypto.code === 'ETH'
                  ? [0.1, 0.5, 1, 2, 5]
                  : [100, 500, 1000, 2500, 5000]
                ).map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setCryptoInput(qty.toString())}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950 text-slate-700 dark:text-slate-200 hover:text-emerald-600 transition-colors cursor-pointer"
                  >
                    {qty} {selectedCrypto.code}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* INTERACTIVE SWAP DIRECTION BUTTON */}
          <div className="flex justify-center -my-2 relative z-10">
            <button
              type="button"
              onClick={handleToggleDirection}
              aria-label="Swap Pay Fiat and Receive Crypto inputs"
              title="Click to switch between entering Fiat to Pay or Crypto to Receive"
              className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 flex items-center justify-center text-slate-600 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 shadow-sm hover:shadow-md transition-all cursor-pointer active:scale-95"
            >
              <ArrowRightLeft
                className={`w-4 h-4 transition-transform duration-200 ${
                  inputSide === 'CRYPTO' ? '-rotate-90 text-emerald-500' : 'rotate-90'
                }`}
              />
            </button>
          </div>

          {/* STEP 2: BOTTOM OUTPUT BOX */}
          {inputSide === 'FIAT' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>You Receive (Live Market Rate)</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  Live Spot Pricing
                </span>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="w-full text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 truncate">
                  {cryptoReceived > 0 ? cryptoReceived.toFixed(selectedCrypto.code === 'USDT' ? 2 : 6) : '0.00'}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={`${selectedCrypto.code}_${selectedCrypto.chain}`}
                    onChange={(e) => setSelectedCryptoKey(e.target.value)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {cryptoList.map((c, i) => (
                      <option key={`${c.code}_${c.chain}_${i}`} value={`${c.code}_${c.chain}`} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {c.code} ({c.chain})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>You Pay (Estimated Total incl. Fees)</span>
                <span className="text-slate-400 font-normal">Min: $50 USD • Max: $50,000 USD</span>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="w-full text-2xl font-black font-mono text-slate-900 dark:text-white truncate">
                  {numFiat > 0 ? numFiat.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={selectedFiat.code}
                    onChange={(e) => setSelectedFiatCode(e.target.value)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {fiatList.map((f) => (
                      <option key={f.code} value={f.code} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {f.flag} {f.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {selectedFiat.code !== 'USD' && (
                <div className="text-right text-[11px] font-mono text-slate-400">
                  ≈ ${fiatValueInUsd.toFixed(2)} USD (1 USD = {selectedFiat.perUsd} {selectedFiat.code})
                </div>
              )}
            </div>
          )}

          {/* STEP 3: PAYMENT METHOD */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Select Payment Method
              </label>
              {paymentMethod === 'upi' ? (
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  Official UPI Desk ({upiFeePct.toFixed(1)}% Fee • Admin Verified)
                </span>
              ) : isRazorpayRail ? (
                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                  Card Gateway ({razorpayCommPct.toFixed(1)}% Total Fee)
                </span>
              ) : (
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  Institutional Bank Wire ({bankWireFeePct.toFixed(1)}% Processing Fee)
                </span>
              )}
            </div>

            <div
              className={`grid grid-cols-1 gap-3 ${
                [cardsBuyAvailable, wireBuyAvailable, upiBuyAvailable].filter(Boolean).length >= 3
                  ? 'sm:grid-cols-3'
                  : 'sm:grid-cols-2'
              }`}
            >
              {cardsBuyAvailable && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('razorpay')}
                  className={`p-4 rounded-2xl text-left border transition-all flex items-center gap-3 cursor-pointer ${
                    paymentMethod === 'razorpay'
                      ? 'border-2 border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/60 text-slate-900 dark:text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <span>Cards (Razorpay)</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-black uppercase">
                        Instant
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Visa • Mastercard • RuPay ({razorpayCommPct.toFixed(1)}% fee)
                    </div>
                  </div>
                </button>
              )}

              {wireBuyAvailable && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('wire')}
                  className={`p-4 rounded-2xl text-left border transition-all flex items-center gap-3 cursor-pointer ${
                    paymentMethod === 'wire'
                      ? 'border-2 border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/60 text-slate-900 dark:text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <span>Bank Wire</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          bankWireFeePct > 0
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {bankWireFeePct > 0 ? `${bankWireFeePct.toFixed(1)}% Fee` : '0% Fee'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      SEPA / SWIFT • Choose Active Bank Account
                    </div>
                  </div>
                </button>
              )}

              {upiBuyAvailable && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`p-4 rounded-2xl text-left border transition-all flex items-center gap-3 cursor-pointer ${
                    paymentMethod === 'upi'
                      ? 'border-2 border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/60 text-slate-900 dark:text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold">UPI (India)</div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      {upiFeePct > 0 ? `${upiFeePct.toFixed(1)}% Fee` : '0% Avora Fee'} • Admin Verified
                    </div>
                  </div>
                </button>
              )}

              {!cardsBuyAvailable && !wireBuyAvailable && !upiBuyAvailable && (
                <div className="col-span-full p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  Buy Crypto payment rails are temporarily offline. Please check back shortly or contact support.
                </div>
              )}
            </div>
          </div>

          {/* BREAKDOWN BOX */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Live Spot Rate</span>
              <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold">
                1 {selectedCrypto.code} = ${selectedCrypto.priceInUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
              </span>
            </div>
            {isRazorpayRail ? (
              <>
                <div className="flex justify-between text-slate-500">
                  <span>Card Gateway Fee ({activeGatewayFeePercent.toFixed(1)}%)</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    -${razorpayFeeUsd.toFixed(2)} USD
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Avora Platform Commission ({activePlatformMarginPercent.toFixed(1)}%)</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    -${avoraMarginUsd.toFixed(2)} USD
                  </span>
                </div>
                <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                  <span>Total Platform & Gateway Fee ({activeCommissionPercent.toFixed(1)}%)</span>
                  <span className="font-mono">
                    -${totalCommissionUsd.toFixed(2)} USD (Net: ${netConvertedUsd.toFixed(2)} USD)
                  </span>
                </div>
              </>
            ) : paymentMethod === 'upi' ? (
              upiFeePct > 0 ? (
                <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                  <span>Avora UPI Processing Fee ({upiFeePct.toFixed(1)}%)</span>
                  <span className="font-mono">
                    -${totalCommissionUsd.toFixed(2)} USD (Net: ${netConvertedUsd.toFixed(2)} USD)
                  </span>
                </div>
              ) : (
                <div className="flex justify-between text-slate-500">
                  <span>Avora UPI Deposit Fee</span>
                  <span className="font-mono text-emerald-600 font-semibold">0.00% (0% Avora Fee • Admin Verified)</span>
                </div>
              )
            ) : bankWireFeePct > 0 ? (
              <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                <span>Bank Wire Processing &amp; Clearing Fee ({bankWireFeePct.toFixed(1)}%)</span>
                <span className="font-mono">
                  -${totalCommissionUsd.toFixed(2)} USD (Net: ${netConvertedUsd.toFixed(2)} USD)
                </span>
              </div>
            ) : (
              <div className="flex justify-between text-slate-500">
                <span>Bank Wire Processing Fee</span>
                <span className="font-mono text-emerald-600 font-semibold">0.00% (Direct Institutional Wire)</span>
              </div>
            )}
            <div className="flex justify-between text-slate-500">
              <span>Estimated Network Fee ({selectedCrypto.chain})</span>
              <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold">
                ${networkFee.toFixed(2)} USD
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Settlement Verification</span>
              <span className="text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1">
                <Clock className="w-3 h-3 text-emerald-500" /> {isRazorpayRail ? 'Card Gateway + Ledger Credit' : 'Treasury Verification & Ledger Credit'}
              </span>
            </div>
          </div>

          {/* PRICE VARIATION & EXECUTION TIMING DISCLOSURE NOTE */}
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold">Important Price &amp; Execution Notice:</strong> The displayed cryptocurrency price (<span className="font-mono font-bold">1 {selectedCrypto.code} = ${selectedCrypto.priceInUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</span>) may vary due to market volatility. Because there can be a time difference between your purchase/sell request and actual treasury execution, your transaction will be executed based on the applicable market price when your request is processed.
            </div>
          </div>

          {/* ACTION BUTTONS */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleProceedClick}
              disabled={numFiat <= 0}
              className="w-full py-4 rounded-2xl font-black text-sm bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white shadow-lg shadow-slate-950/20 transition-all flex items-center justify-center gap-2 hover:scale-[1.01] disabled:opacity-50 cursor-pointer"
            >
              <span>{user ? `Proceed to Buy ${selectedCrypto.code}` : `Sign In to Buy ${selectedCrypto.code}`}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {user && (
              <button
                type="button"
                onClick={() => setDepositQrModalOpen(true)}
                className="w-full py-3 rounded-2xl font-bold text-xs border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-emerald-500" />
                <span>Already have USDT? Deposit directly via QR Code</span>
              </button>
            )}
          </div>

          {/* Security guarantee */}
          <div className="flex items-center justify-center gap-2 text-center text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>256-Bit Bank Encryption • Double-Entry Ledger Verification • Institutional Custody</span>
          </div>
        </div>
      </div>

      {/* MODAL: ORDER CONFIRMATION */}
      {orderModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 my-auto">
            {createdOrder ? (
              <div className="text-center space-y-4 py-2">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  Order Registered with Treasury
                </h3>
                <p className="text-xs font-mono font-bold text-emerald-600">
                  Reference Code: {createdOrder.depositCode}
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Your purchase order for{' '}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {cryptoReceived.toFixed(selectedCrypto.code === 'USDT' ? 2 : 6)} {selectedCrypto.code}
                  </span>{' '}
                  (${fiatValueInUsd.toFixed(2)} USD equivalent) is logged with status{' '}
                  <span className="font-bold text-amber-600">{createdOrder.status || 'PENDING'}</span>. Once payment settlement is verified by our treasury desk, your Avora ledger will be credited automatically.
                </p>
                <div className="pt-2 space-y-2">
                  {paymentMethod === 'wire' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderModalOpen(false);
                        setDepositQrModalOpen(true);
                      }}
                      className="w-full py-3 rounded-xl font-bold text-xs border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 transition-colors cursor-pointer"
                    >
                      View Bank Wire IBAN / SWIFT Instructions
                    </button>
                  )}
                  <Link
                    href="/dashboard"
                    className="w-full py-3.5 rounded-xl font-bold text-xs bg-slate-900 dark:bg-emerald-600 text-white block text-center shadow-md"
                  >
                    Track Status in Client Portal
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Confirm Crypto Purchase Order
                  </h3>
                  <p className="text-xs text-slate-500">
                    Submit order to Avora Treasury for settlement & ledger crediting
                  </p>
                </div>

                {orderError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{orderError}</span>
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Gross Order Amount:</span>
                    <span className="font-bold font-mono text-slate-900 dark:text-white">
                      {selectedFiat.symbol}{numFiat.toLocaleString()} {selectedFiat.code} (${fiatValueInUsd.toFixed(2)} USD)
                    </span>
                  </div>
                  {isRazorpayRail ? (
                    <>
                      <div className="flex justify-between text-slate-500">
                        <span>Card Gateway Fee ({activeGatewayFeePercent.toFixed(1)}%):</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">-${razorpayFeeUsd.toFixed(2)} USD</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>Avora Platform Commission ({activePlatformMarginPercent.toFixed(1)}%):</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">-${avoraMarginUsd.toFixed(2)} USD</span>
                      </div>
                      <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                        <span>Total Commission ({activeCommissionPercent.toFixed(1)}%):</span>
                        <span className="font-mono">-${totalCommissionUsd.toFixed(2)} USD</span>
                      </div>
                    </>
                  ) : activeCommissionPercent > 0 ? (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                      <span>Bank Wire Processing Fee ({activeCommissionPercent.toFixed(1)}%):</span>
                      <span className="font-mono">-${totalCommissionUsd.toFixed(2)} USD (Net: ${netConvertedUsd.toFixed(2)} USD)</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Net Credited Asset:</span>
                    <span className="font-bold font-mono text-emerald-600">
                      {cryptoReceived.toFixed(selectedCrypto.code === 'USDT' ? 2 : 6)} {selectedCrypto.code} ({selectedCrypto.chain})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Destination:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Avora Available Balance (Pending Verification)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment Rail:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {isRazorpayRail ? 'Cards (Razorpay Live)' : 'Bank Wire (SEPA / SWIFT)'}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  <strong>Price Execution Disclosure:</strong> Displayed crypto prices may vary between request submission and settlement. Final quantity credited is executed at the applicable market price when processed.
                </div>

                {paymentMethod === 'wire' && (
                  <div className="space-y-3.5">
                    {/* Active Multi-Bank Account Selector */}
                    {bankAccounts.length > 0 ? (
                      <div className="space-y-2.5">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          1. Select Receiving Bank Account ({bankAccounts.length} Active)
                        </label>
                        <div className="grid grid-cols-1 gap-2">
                          {bankAccounts.map((acc) => {
                            const selected = activeBankAccount?.id === acc.id;
                            return (
                              <button
                                key={acc.id}
                                type="button"
                                onClick={() => setSelectedBankAccountId(acc.id)}
                                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                  selected
                                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/50'
                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-600'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">{acc.label}</span>
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold">
                                    {acc.currency}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {acc.bankName} • Min: {(acc.minDeposit || 500).toLocaleString()} {acc.currency}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {activeBankAccount && (
                          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Wire Exact Amount:</span>
                              <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                                {wireAmountInBankCurrency.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                                {activeBankAccount.currency}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-slate-500">Beneficiary:</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(activeBankAccount.beneficiaryName, 'ben')}
                                className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white hover:text-emerald-500 cursor-pointer min-w-0"
                              >
                                <span className="truncate max-w-[180px] sm:max-w-none">{activeBankAccount.beneficiaryName}</span>
                                {copiedField === 'ben' ? <Check className="w-3 h-3 text-emerald-500 shrink-0" /> : <Copy className="w-3 h-3 text-slate-400 shrink-0" />}
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">IBAN / Account:</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(activeBankAccount.accountNumberOrIban, 'iban')}
                                className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 dark:text-white hover:text-emerald-500 cursor-pointer"
                              >
                                <span className="truncate max-w-[160px] sm:max-w-[200px]">{activeBankAccount.accountNumberOrIban}</span>
                                {copiedField === 'iban' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 text-slate-400" />}
                              </button>
                            </div>
                            {activeBankAccount.swiftOrBic && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500">SWIFT / BIC:</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(activeBankAccount.swiftOrBic!, 'swift')}
                                  className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 dark:text-white hover:text-emerald-500 cursor-pointer"
                                >
                                  <span>{activeBankAccount.swiftOrBic}</span>
                                  {copiedField === 'swift' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 text-slate-400" />}
                                </button>
                              </div>
                            )}
                            {activeBankAccount.routingOrIfsc && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500">IFSC / Routing:</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(activeBankAccount.routingOrIfsc!, 'ifsc')}
                                  className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 dark:text-white hover:text-emerald-500 cursor-pointer"
                                >
                                  <span>{activeBankAccount.routingOrIfsc}</span>
                                  {copiedField === 'ifsc' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 text-slate-400" />}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                        No active receiving bank accounts are configured right now. Please switch to Cards (Razorpay).
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        2. Bank Wire Reference / UTR / SWIFT Transfer ID *
                      </label>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="Enter wire reference or UTR after sending"
                        className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        3. Upload Bank Transfer Receipt (Optional)
                      </label>
                      <label className="flex items-center justify-center gap-2 w-full px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-emerald-500 text-xs text-slate-600 dark:text-slate-300 cursor-pointer transition-colors">
                        {uploadingProof ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                            <span>Uploading receipt...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="truncate">
                              {proofFileName || (proofUrl ? 'Receipt uploaded ✓' : 'Attach wire confirmation screenshot or PDF')}
                            </span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={handleProofUpload}
                          className="hidden"
                          disabled={uploadingProof}
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setOrderModalOpen(false)}
                    className="flex-1 py-3 rounded-xl font-bold text-xs border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={orderProcessing || uploadingProof || (paymentMethod === 'wire' && (!activeBankAccount || !paymentRef.trim()))}
                    onClick={handleExecutePurchase}
                    className="flex-1 py-3 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {orderProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {orderProcessing
                        ? isRazorpayRail
                          ? 'Opening Card Checkout...'
                          : 'Submitting Wire Order...'
                        : isRazorpayRail
                        ? 'Pay with Card (Razorpay)'
                        : 'Submit Bank Wire Order'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Direct QR / UPI / Bank Wire Deposit Modal */}
      <DepositModal
        isOpen={depositQrModalOpen}
        onClose={() => setDepositQrModalOpen(false)}
        initialAmount={
          paymentMethod === 'upi'
            ? selectedFiat.code === 'INR'
              ? Math.max(500, Math.round(numFiat))
              : Math.max(500, Math.round(fiatValueInUsd * (perUsdRates.INR || 84)))
            : Number(fiatValueInUsd.toFixed(2)) || 1000
        }
        initialRail={paymentMethod === 'upi' ? 'UPI' : paymentMethod === 'wire' ? 'BANK_WIRE' : 'USDT'}
        initialNetwork={
          selectedCrypto.chain === 'ERC-20'
            ? 'ERC20'
            : selectedCrypto.chain === 'BEP-20'
            ? 'BEP20'
            : 'TRC20'
        }
      />
    </div>
  );
}
