'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Check,
  Copy,
  Loader2,
  UserPlus,
  Coins,
  Package,
  ShieldCheck,
  AlertCircle,
  Building,
  DollarSign,
  Calendar,
  Lock,
} from 'lucide-react';
import { api } from '../../../lib/api';

const ALL_MODAL_CURRENCIES: Array<{ code: string; label: string }> = [
  { code: 'USDT', label: 'USDT (Tether USD - Crypto)' },
  { code: 'USD', label: 'USD (United States Dollar)' },
  { code: 'USDC', label: 'USDC (USD Coin - Crypto)' },
  { code: 'BTC', label: 'BTC (Bitcoin - Crypto)' },
  { code: 'ETH', label: 'ETH (Ethereum - Crypto)' },
  { code: 'EUR', label: 'EUR (Euro - SEPA)' },
  { code: 'GBP', label: 'GBP (British Pound Sterling)' },
  { code: 'GEL', label: 'GEL (Georgian Lari)' },
  { code: 'INR', label: 'INR (Indian Rupee)' },
  { code: 'AED', label: 'AED (UAE Dirham)' },
  { code: 'LKR', label: 'LKR (Sri Lankan Rupee)' },
  { code: 'CAD', label: 'CAD (Canadian Dollar)' },
  { code: 'AUD', label: 'AUD (Australian Dollar)' },
  { code: 'CHF', label: 'CHF (Swiss Franc)' },
  { code: 'SGD', label: 'SGD (Singapore Dollar)' },
  { code: 'JPY', label: 'JPY (Japanese Yen)' },
  { code: 'HKD', label: 'HKD (Hong Kong Dollar)' },
  { code: 'CNY', label: 'CNY (Chinese Yuan)' },
  { code: 'SAR', label: 'SAR (Saudi Riyal)' },
  { code: 'QAR', label: 'QAR (Qatari Riyal)' },
  { code: 'KWD', label: 'KWD (Kuwaiti Dinar)' },
  { code: 'BHD', label: 'BHD (Bahraini Dinar)' },
  { code: 'OMR', label: 'OMR (Omani Rial)' },
  { code: 'TRY', label: 'TRY (Turkish Lira)' },
  { code: 'ZAR', label: 'ZAR (South African Rand)' },
  { code: 'BRL', label: 'BRL (Brazilian Real)' },
  { code: 'MXN', label: 'MXN (Mexican Peso)' },
  { code: 'SEK', label: 'SEK (Swedish Krona)' },
  { code: 'NOK', label: 'NOK (Norwegian Krone)' },
  { code: 'DKK', label: 'DKK (Danish Krone)' },
  { code: 'PLN', label: 'PLN (Polish Zloty)' },
  { code: 'THB', label: 'THB (Thai Baht)' },
  { code: 'MYR', label: 'MYR (Malaysian Ringgit)' },
  { code: 'IDR', label: 'IDR (Indonesian Rupiah)' },
  { code: 'PHP', label: 'PHP (Philippine Peso)' },
  { code: 'VND', label: 'VND (Vietnamese Dong)' },
  { code: 'PKR', label: 'PKR (Pakistani Rupee)' },
  { code: 'BDT', label: 'BDT (Bangladeshi Taka)' },
  { code: 'EGP', label: 'EGP (Egyptian Pound)' },
  { code: 'NGN', label: 'NGN (Nigerian Naira)' },
  { code: 'KES', label: 'KES (Kenyan Shilling)' },
];

interface ActionModalsProps {
  onboardOpen: boolean;
  onCloseOnboard: () => void;
  deployPackageOpen: boolean;
  onCloseDeployPackage: () => void;
  manualDepositOpen: boolean;
  onCloseManualDeposit: () => void;
  onRefreshAll: () => void;
  onPackageCreated?: (pkg: any) => void;
  onFeedback: (feedback: { text: string; type: 'success' | 'error' } | null) => void;
  preselectedUser?: any | null;
  usersList?: any[];
  publicFdPlans?: Array<{
    id: string;
    name: string;
    minAmount: number;
    maxAmount: number;
    lockInMonths: number;
    monthlyReturnRate: number;
    currency?: string;
    isActive?: boolean;
  }>;
}

export default function AdminActionModals({
  onboardOpen,
  onCloseOnboard,
  deployPackageOpen,
  onCloseDeployPackage,
  manualDepositOpen,
  onCloseManualDeposit,
  onRefreshAll,
  onPackageCreated,
  onFeedback,
  preselectedUser,
  usersList = [],
  publicFdPlans = [],
}: ActionModalsProps) {
  // Onboard State
  const [onboardData, setOnboardData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    role: 'USER',
    country: 'GE',
    phone: '',
    initialBalance: '',
    initialCurrency: 'USD',
    autoVerifyKyc: true,
  });
  const [onboardLoading, setOnboardLoading] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);
  const [createdUserResult, setCreatedUserResult] = useState<{ email: string; password: string; accountNumber: string } | null>(null);

  // Deploy Package State
  const [pkgTargetEmail, setPkgTargetEmail] = useState('');
  const [pkgAmount, setPkgAmount] = useState('5000');
  const [pkgCurrency, setPkgCurrency] = useState('USD');
  const [pkgTenureMonths, setPkgTenureMonths] = useState('6');
  const [pkgMonthlyPct, setPkgMonthlyPct] = useState('1.0');
  const [pkgRate, setPkgRate] = useState('0.0100');
  const [pkgFundingSource, setPkgFundingSource] = useState<'DIRECT_CREDIT' | 'WALLET'>('DIRECT_CREDIT');
  const [pkgStartDate, setPkgStartDate] = useState('');
  const [pkgInitialStatus, setPkgInitialStatus] = useState<'ACTIVE' | 'PENDING_PAYMENT'>('ACTIVE');
  const [pkgAdminNotes, setPkgAdminNotes] = useState('');
  const [pkgLoading, setPkgLoading] = useState(false);
  const [pkgError, setPkgError] = useState<string | null>(null);

  // Manual Deposit State
  const [depTargetEmail, setDepTargetEmail] = useState('');
  const [depAmount, setDepAmount] = useState('1000');
  const [depCurrency, setDepCurrency] = useState('USDT');
  const [depMethod, setDepMethod] = useState('MANUAL_CREDIT');
  const [depTxHash, setDepTxHash] = useState('');
  const [depNotes, setDepNotes] = useState('');
  const [depLoading, setDepLoading] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);

  const matchedPkgUser = React.useMemo(() => {
    const q = pkgTargetEmail.trim().toLowerCase();
    if (!q || !q.includes('@')) return null;
    return usersList.find((u) => String(u.email || '').toLowerCase() === q) || null;
  }, [pkgTargetEmail, usersList]);

  const matchedDepUser = React.useMemo(() => {
    const q = depTargetEmail.trim().toLowerCase();
    if (!q || !q.includes('@')) return null;
    return usersList.find((u) => String(u.email || '').toLowerCase() === q) || null;
  }, [depTargetEmail, usersList]);

  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const anyModalOpen = Boolean(onboardOpen || createdUserResult || deployPackageOpen || manualDepositOpen);

  // Lock background page scroll and allow Escape key to close any open modal
  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (createdUserResult) setCreatedUserResult(null);
        else if (deployPackageOpen) onCloseDeployPackage();
        else if (manualDepositOpen) onCloseManualDeposit();
        else if (onboardOpen) onCloseOnboard();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [anyModalOpen, createdUserResult, deployPackageOpen, manualDepositOpen, onboardOpen, onCloseDeployPackage, onCloseManualDeposit, onCloseOnboard]);

  // Sync preselected user if provided
  useEffect(() => {
    if (preselectedUser?.email) {
      setPkgTargetEmail(preselectedUser.email);
      setDepTargetEmail(preselectedUser.email);
    }
  }, [preselectedUser]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    onFeedback({ text: `Copied to clipboard: ${text}`, type: 'success' });
  };

  // Submit Onboard
  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardError(null);
    if (!onboardData.email.trim()) {
      const msg = 'Valid client email is required';
      setOnboardError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    setOnboardLoading(true);
    try {
      const res = await api.post('/admin/users/create', {
        ...onboardData,
        initialBalance: onboardData.initialBalance ? parseFloat(onboardData.initialBalance) : 0,
      });
      if (res.data?.success) {
        onFeedback({ text: `Client account created for ${onboardData.email}`, type: 'success' });
        setCreatedUserResult({
          email: res.data.data.user.email,
          password: res.data.data.temporaryPassword,
          accountNumber: res.data.data.user.accountNumber,
        });
        setOnboardData({
          firstName: '',
          lastName: '',
          email: '',
          password: '',
          role: 'USER',
          country: 'GE',
          phone: '',
          initialBalance: '',
          initialCurrency: 'USD',
          autoVerifyKyc: true,
        });
        onRefreshAll();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to onboard client';
      setOnboardError(msg);
      onFeedback({ text: msg, type: 'error' });
    } finally {
      setOnboardLoading(false);
    }
  };

  // Submit Deploy Package
  const handleDeployPackageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPkgError(null);
    const cleanEmail = pkgTargetEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      const msg = 'Valid investor email address is required';
      setPkgError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    const parsedAmount = parseFloat(pkgAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      const msg = 'Enter a valid positive principal amount';
      setPkgError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    const parsedPct = parseFloat(pkgMonthlyPct);
    if (!Number.isFinite(parsedPct) || parsedPct <= 0 || parsedPct > 50) {
      const msg = 'Monthly yield rate must be between 0.01% and 50.0%';
      setPkgError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    const parsedMonths = parseInt(pkgTenureMonths, 10);
    if (isNaN(parsedMonths) || parsedMonths < 1 || parsedMonths > 60) {
      const msg = 'Lock-in tenure must be between 1 and 60 months';
      setPkgError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    setPkgLoading(true);
    try {
      const res = await api.post('/admin/packages/create', {
        ...(matchedPkgUser?.id ? { userId: matchedPkgUser.id } : {}),
        userEmail: cleanEmail,
        amount: parsedAmount,
        currency: pkgCurrency,
        lockInMonths: parsedMonths,
        returnRatePct: parsedPct,
        returnRateSnapshot: (parsedPct / 100).toFixed(4),
        fundingSource: pkgFundingSource,
        startDate: pkgStartDate || undefined,
        status: pkgFundingSource === 'WALLET' ? 'ACTIVE' : pkgInitialStatus,
        adminNotes: pkgAdminNotes.trim() || undefined,
      });
      if (res.data?.success) {
        const createdPkg = res.data?.data?.package;
        onFeedback({
          text:
            res.data.message ||
            `Fixed Deposit package ${createdPkg?.packageCode || ''} activated for ${cleanEmail}!`,
          type: 'success',
        });
        setPkgError(null);
        setPkgStartDate('');
        setPkgAdminNotes('');
        setPkgInitialStatus('ACTIVE');
        onCloseDeployPackage();
        if (onPackageCreated) {
          onPackageCreated(createdPkg);
        }
        onRefreshAll();
      }
    } catch (err: any) {
      const rawMsg = err.response?.data?.message || 'Failed to deploy package';
      const msg = rawMsg.toLowerCase().includes('not found')
        ? `No registered client account found with email "${cleanEmail}". Please verify the email address or onboard the client first.`
        : rawMsg;
      setPkgError(msg);
      onFeedback({ text: msg, type: 'error' });
    } finally {
      setPkgLoading(false);
    }
  };

  // Submit Manual Deposit
  const handleManualDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepError(null);
    if (!depTargetEmail.trim()) {
      const msg = 'Client email is required';
      setDepError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    if (!depAmount || parseFloat(depAmount) <= 0) {
      const msg = 'Enter a valid positive deposit amount';
      setDepError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    if (usersList.length > 0 && !matchedDepUser) {
      const msg = `No registered client account found with email "${depTargetEmail.trim()}". Please check the email address or onboard the client first.`;
      setDepError(msg);
      onFeedback({ text: msg, type: 'error' });
      return;
    }
    setDepLoading(true);
    try {
      const res = await api.post('/admin/deposits/manual', {
        userEmail: depTargetEmail.trim(),
        amount: parseFloat(depAmount),
        currency: depCurrency,
        depositMethod: depMethod,
        txHashOrRef: depTxHash.trim() || undefined,
        notes: depNotes.trim() || 'Institutional deposit credited via admin command desk',
      });
      if (res.data?.success) {
        onFeedback({
          text: `Deposit credited: ${parseFloat(depAmount).toFixed(2)} ${depCurrency} to ${depTargetEmail}! New balance: $${res.data.data.balanceAfter}`,
          type: 'success',
        });
        setDepError(null);
        onCloseManualDeposit();
        onRefreshAll();
      }
    } catch (err: any) {
      const rawMsg = err.response?.data?.message || 'Failed to credit deposit';
      const msg = rawMsg.toLowerCase().includes('not found')
        ? `No registered client account found with email "${depTargetEmail.trim()}". Please verify the email address.`
        : rawMsg;
      setDepError(msg);
      onFeedback({ text: msg, type: 'error' });
    } finally {
      setDepLoading(false);
    }
  };

  if (!isMounted || !anyModalOpen) return null;

  return createPortal(
    <>
      {/* 1. ONBOARD NEW CLIENT MODAL */}
      {onboardOpen && (
        <div
          onClick={onCloseOnboard}
          className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleOnboardSubmit}
            style={{ maxHeight: 'calc(100vh - 1.5rem)' }}
            className="bg-slate-950 border border-slate-800 rounded-3xl max-w-lg w-full flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 pt-4 pb-3.5 border-b border-slate-800/80 bg-slate-950">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center font-bold border border-rose-500/20 shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">Onboard Institutional Client</h3>
                  <p className="text-xs text-slate-400 truncate">Create client profile, assign wallets &amp; grant access</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseOnboard}
                aria-label="Close modal"
                className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">First Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Elena"
                    value={onboardData.firstName}
                    onChange={(e) => setOnboardData({ ...onboardData, firstName: e.target.value })}
                    required
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Last Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Rostova"
                    value={onboardData.lastName}
                    onChange={(e) => setOnboardData({ ...onboardData, lastName: e.target.value })}
                    required
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Client Email Address *</label>
                <input
                  type="email"
                  placeholder="investor@familyoffice.com"
                  value={onboardData.email}
                  onChange={(e) => setOnboardData({ ...onboardData, email: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-rose-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Platform Role</label>
                  <select
                    value={onboardData.role}
                    onChange={(e) => setOnboardData({ ...onboardData, role: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-rose-500"
                  >
                    <option value="USER">Client / Investor</option>
                    <option value="STAFF">Operations Staff</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Country Code</label>
                  <input
                    type="text"
                    placeholder="GE / US / AE / GB"
                    value={onboardData.country}
                    onChange={(e) => setOnboardData({ ...onboardData, country: e.target.value.toUpperCase() })}
                    maxLength={3}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-rose-500 font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Initial Deposit Credit (Optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={onboardData.initialBalance}
                    onChange={(e) => setOnboardData({ ...onboardData, initialBalance: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-rose-500 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Currency</label>
                  <select
                    value={onboardData.initialCurrency}
                    onChange={(e) => setOnboardData({ ...onboardData, initialCurrency: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-rose-500 font-mono"
                  >
                    {ALL_MODAL_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Custom Initial Password (Leave blank to auto-generate)</label>
                <input
                  type="text"
                  placeholder="Optional custom password..."
                  value={onboardData.password}
                  onChange={(e) => setOnboardData({ ...onboardData, password: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-rose-500 font-mono"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="autoVerifyKyc"
                  checked={onboardData.autoVerifyKyc}
                  onChange={(e) => setOnboardData({ ...onboardData, autoVerifyKyc: e.target.checked })}
                  className="rounded border-slate-800 text-rose-600 focus:ring-rose-500"
                />
                <label htmlFor="autoVerifyKyc" className="text-xs text-slate-300 font-medium">
                  Auto-approve Tier 2 KYC status immediately upon registration
                </label>
              </div>

              {onboardError && (
                <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{onboardError}</span>
                </div>
              )}
            </div>

            <div className="shrink-0 grid grid-cols-2 gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950">
              <button
                type="button"
                onClick={onCloseOnboard}
                className="w-full py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={onboardLoading}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shadow-lg shadow-rose-600/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                {onboardLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Create Account</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ONBOARD RESULT / TEMPORARY PASSWORD MODAL */}
      {createdUserResult && (
        <div
          onClick={() => setCreatedUserResult(null)}
          className="fixed inset-0 z-[160] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: 'calc(100vh - 1.5rem)' }}
            className="bg-slate-950 border border-emerald-500/40 rounded-3xl max-w-md w-full overflow-y-auto overscroll-contain p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/30">
                <Check className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">Client Account Initialized</h3>
                <p className="text-xs text-emerald-400 font-mono font-bold">{createdUserResult.accountNumber}</p>
              </div>
            </div>

            <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-2">
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-mono">Client Login Email</span>
                <p className="font-mono text-xs font-bold text-white">{createdUserResult.email}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-mono">Temporary Credentials</span>
                <div className="flex items-center justify-between font-mono font-bold text-emerald-400 text-sm bg-slate-950 p-2.5 rounded-xl border border-slate-800 mt-1">
                  <span>{createdUserResult.password}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(createdUserResult.password)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                    title="Copy Password"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-400">
              Provide these initial credentials to the investor. They will be directed to change their temporary password upon their first login session.
            </p>

            <button
              type="button"
              onClick={() => {
                setCreatedUserResult(null);
                onCloseOnboard();
              }}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              Done &amp; Close
            </button>
          </div>
        </div>
      )}

      {/* 2. DEPLOY FIXED DEPOSIT PACKAGE MODAL */}
      {deployPackageOpen && (
        <div
          onClick={onCloseDeployPackage}
          className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleDeployPackageSubmit}
            style={{ maxHeight: 'calc(100vh - 1.5rem)' }}
            className="bg-slate-950 border border-slate-800 rounded-3xl max-w-lg w-full flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 pt-4 pb-3.5 border-b border-slate-800/80 bg-slate-950">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold border border-amber-500/20 shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">Deploy Fixed Deposit Package</h3>
                  <p className="text-xs text-slate-400 truncate">Create a live FD package immediately visible on the client&apos;s frontend</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseDeployPackage}
                aria-label="Close modal"
                className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-3.5">
              {publicFdPlans.filter((p) => p.isActive !== false).length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase font-mono">
                    Apply Public FD Plan Preset (Optional)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {publicFdPlans
                      .filter((p) => p.isActive !== false)
                      .map((plan) => (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => {
                            setPkgAmount(String(plan.minAmount));
                            setPkgCurrency(plan.currency || 'USD');
                            setPkgTenureMonths(String(plan.lockInMonths));
                            const pctStr = (Number(plan.monthlyReturnRate) * 100).toFixed(2).replace(/\.00$/, '.0');
                            setPkgMonthlyPct(pctStr);
                            setPkgRate(Number(plan.monthlyReturnRate).toFixed(4));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-amber-500/15 border border-slate-800 hover:border-amber-500/40 text-[11px] font-semibold text-slate-200 transition-all cursor-pointer"
                        >
                          {plan.name} · {plan.lockInMonths}m @ {(Number(plan.monthlyReturnRate) * 100).toFixed(2)}%
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Investor Account Email *</label>
                <div className="relative">
                  <input
                    type="email"
                    list="packageUserEmails"
                    placeholder="investor@avorabank.com"
                    value={pkgTargetEmail}
                    onChange={(e) => {
                      setPkgTargetEmail(e.target.value);
                      if (pkgError) setPkgError(null);
                    }}
                    required
                    className={`w-full px-3 py-2 bg-slate-900 border rounded-xl text-white text-xs outline-none font-mono ${
                      matchedPkgUser
                        ? 'border-emerald-500/60 focus:border-emerald-500'
                        : 'border-slate-800 focus:border-amber-500'
                    }`}
                  />
                  <datalist id="packageUserEmails">
                    {usersList.map((u) => (
                      <option key={u.id} value={u.email}>
                        {[u.firstName, u.lastName].filter(Boolean).join(' ')} ({u.accountNumber || u.email})
                      </option>
                    ))}
                  </datalist>
                </div>
                {matchedPkgUser && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-300 text-[11px] flex items-center justify-between">
                    <span className="font-bold">
                      ✓ Verified Client: {[matchedPkgUser.firstName, matchedPkgUser.lastName].filter(Boolean).join(' ') || matchedPkgUser.email}
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">
                      {matchedPkgUser.accountNumber || `KYC: ${matchedPkgUser.kycStatus || 'ACTIVE'}`}
                    </span>
                  </div>
                )}
                {pkgTargetEmail.trim().includes('@') && pkgTargetEmail.trim().length >= 5 && usersList.length > 0 && !matchedPkgUser && (
                  <div className="px-3 py-2 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-200 text-[11px] flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Email not in local quick-list — server will verify client account on submit.</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Principal Amount *</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="any"
                      min="1"
                      placeholder="5000"
                      value={pkgAmount}
                      onChange={(e) => setPkgAmount(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-amber-500 font-mono font-bold pr-14"
                    />
                    <span className="absolute right-3 top-2 text-xs text-slate-400 font-bold">{pkgCurrency}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Currency</label>
                  <select
                    value={pkgCurrency}
                    onChange={(e) => setPkgCurrency(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-amber-500 font-mono"
                  >
                    <option value="USD">USD (United States Dollar)</option>
                    <option value="USDT">USDT (Tether USD)</option>
                    <option value="EUR">EUR (Euro)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Lock-In Tenure (Months)</label>
                  <div className="flex gap-1.5">
                    <select
                      value={['1', '3', '6', '12', '24', '36'].includes(pkgTenureMonths) ? pkgTenureMonths : 'custom'}
                      onChange={(e) => {
                        if (e.target.value !== 'custom') setPkgTenureMonths(e.target.value);
                      }}
                      className="flex-1 px-2.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-amber-500 font-mono"
                    >
                      <option value="1">1 Month</option>
                      <option value="3">3 Months</option>
                      <option value="6">6 Months (Std)</option>
                      <option value="12">12 Months</option>
                      <option value="24">24 Months</option>
                      <option value="36">36 Months</option>
                      <option value="custom">Custom</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={pkgTenureMonths}
                      onChange={(e) => setPkgTenureMonths(e.target.value)}
                      className="w-16 px-2 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white text-center outline-none focus:border-amber-500 font-mono font-bold"
                      title="Custom duration in months (1-60)"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Monthly Yield Rate (%)</label>
                    <span className="text-[10px] text-emerald-400 font-mono font-bold">
                      {((parseFloat(pkgMonthlyPct || '0') * 12)).toFixed(1)}% APY
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.05"
                      min="0.01"
                      max="50"
                      value={pkgMonthlyPct}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPkgMonthlyPct(val);
                        const num = parseFloat(val) || 0;
                        setPkgRate((num / 100).toFixed(4));
                      }}
                      placeholder="e.g. 1.25"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-emerald-400 font-bold text-xs font-mono outline-none focus:border-emerald-500 pr-16"
                    />
                    <span className="absolute right-3 top-2 text-xs font-mono text-slate-400 pointer-events-none">
                      % / mo
                    </span>
                  </div>
                </div>
              </div>

              {/* Yield Rate Presets */}
              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-mono uppercase font-bold">Quick Yield Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {[0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 5.0].map((rate) => {
                    const isSelected = Math.abs(parseFloat(pkgMonthlyPct || '0') - rate) < 0.001;
                    return (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => {
                          setPkgMonthlyPct(String(rate));
                          setPkgRate((rate / 100).toFixed(4));
                        }}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                        }`}
                      >
                        {rate.toFixed(rate % 1 === 0 ? 1 : 2)}%
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Funding Source</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPkgFundingSource('DIRECT_CREDIT')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      pkgFundingSource === 'DIRECT_CREDIT'
                        ? 'border-amber-500/50 bg-amber-500/10 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-xs">Direct Institutional Credit</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Credits locked principal + ledger entry</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPkgFundingSource('WALLET')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      pkgFundingSource === 'WALLET'
                        ? 'border-amber-500/50 bg-amber-500/10 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-xs">Deduct from Available Wallet</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Debits client&apos;s liquid balance</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Start Date (Optional)</label>
                  <input
                    type="date"
                    value={pkgStartDate}
                    onChange={(e) => setPkgStartDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-amber-500 font-mono"
                  />
                </div>
                {pkgFundingSource === 'DIRECT_CREDIT' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Initial Status</label>
                    <select
                      value={pkgInitialStatus}
                      onChange={(e) => setPkgInitialStatus(e.target.value as 'ACTIVE' | 'PENDING_PAYMENT')}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-amber-500 font-mono"
                    >
                      <option value="ACTIVE">ACTIVE (Live immediately)</option>
                      <option value="PENDING_PAYMENT">PENDING_PAYMENT (Awaiting funds)</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Admin Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Institutional wire cleared / VIP custom FD allocation"
                  value={pkgAdminNotes}
                  onChange={(e) => setPkgAdminNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl text-xs space-y-1.5">
                <div className="flex justify-between text-slate-400">
                  <span>Monthly Yield Rate:</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {parseFloat(pkgMonthlyPct || '0').toFixed(2)}% / mo ({(parseFloat(pkgMonthlyPct || '0') * 12).toFixed(1)}% APY)
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Monthly Yield Payout:</span>
                  <span className="font-mono font-bold text-emerald-400">
                    +${(parseFloat(pkgAmount || '0') * (parseFloat(pkgMonthlyPct || '0') / 100)).toFixed(2)} {pkgCurrency} / mo
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Total Lock-In Yields ({pkgTenureMonths || 0} mo):</span>
                  <span className="font-mono font-bold text-amber-300">
                    +${(parseFloat(pkgAmount || '0') * (parseFloat(pkgMonthlyPct || '0') / 100) * (parseInt(pkgTenureMonths, 10) || 0)).toFixed(2)} {pkgCurrency}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400 border-t border-slate-800/80 pt-1.5">
                  <span className="font-bold text-slate-300">Total Return at Maturity:</span>
                  <span className="font-mono font-bold text-white">
                    ${(parseFloat(pkgAmount || '0') * (1 + (parseFloat(pkgMonthlyPct || '0') / 100) * (parseInt(pkgTenureMonths, 10) || 0))).toFixed(2)} {pkgCurrency}
                  </span>
                </div>
              </div>

              {pkgError && (
                <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{pkgError}</span>
                </div>
              )}
            </div>

            <div className="shrink-0 grid grid-cols-2 gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950">
              <button
                type="button"
                onClick={onCloseDeployPackage}
                className="w-full py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pkgLoading}
                className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black shadow-lg shadow-amber-600/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                {pkgLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{pkgInitialStatus === 'PENDING_PAYMENT' && pkgFundingSource === 'DIRECT_CREDIT' ? 'Create Pending FD' : 'Activate FD Package'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. QUICK MANUAL DEPOSIT MODAL */}
      {manualDepositOpen && (
        <div
          onClick={onCloseManualDeposit}
          className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleManualDepositSubmit}
            style={{ maxHeight: 'calc(100vh - 1.5rem)' }}
            className="bg-slate-950 border border-slate-800 rounded-3xl max-w-lg w-full flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 pt-4 pb-3.5 border-b border-slate-800/80 bg-slate-950">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/20 shrink-0">
                  <Coins className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">Manual Credit Deposit Desk</h3>
                  <p className="text-xs text-slate-400 truncate">Credit verified bank wire or crypto funds directly to client balance</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseManualDeposit}
                aria-label="Close modal"
                className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Recipient Client Email *</label>
                <input
                  type="email"
                  list="depositUserEmails"
                  placeholder="client@avorabank.com"
                  value={depTargetEmail}
                  onChange={(e) => {
                    setDepTargetEmail(e.target.value);
                    if (depError) setDepError(null);
                  }}
                  required
                  className={`w-full px-3 py-2 bg-slate-900 border rounded-xl text-white text-xs outline-none font-mono ${
                    depTargetEmail.trim().includes('@') && usersList.length > 0 && !matchedDepUser
                      ? 'border-rose-500/60 focus:border-rose-500'
                      : matchedDepUser
                      ? 'border-emerald-500/60 focus:border-emerald-500'
                      : 'border-slate-800 focus:border-emerald-500'
                  }`}
                />
                <datalist id="depositUserEmails">
                  {usersList.map((u) => (
                    <option key={u.id} value={u.email}>{u.firstName} {u.lastName} ({u.accountNumber || u.email})</option>
                  ))}
                </datalist>
                {matchedDepUser && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-300 text-[11px] flex items-center justify-between">
                    <span className="font-bold">
                      ✓ Verified Client: {[matchedDepUser.firstName, matchedDepUser.lastName].filter(Boolean).join(' ') || matchedDepUser.email}
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">
                      {matchedDepUser.accountNumber || `KYC: ${matchedDepUser.kycStatus || 'ACTIVE'}`}
                    </span>
                  </div>
                )}
                {depTargetEmail.trim().includes('@') && depTargetEmail.trim().length >= 5 && usersList.length > 0 && !matchedDepUser && (
                  <div className="px-3 py-2 rounded-xl bg-rose-950/30 border border-rose-500/40 text-rose-300 text-[11px] flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>No registered user found with email &ldquo;{depTargetEmail.trim()}&rdquo;.</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Deposit Amount *</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      placeholder="1000.00"
                      value={depAmount}
                      onChange={(e) => setDepAmount(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-emerald-500 font-mono font-bold"
                    />
                    <span className="absolute right-3 top-2 text-xs text-slate-400 font-bold">{depCurrency}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Currency</label>
                  <select
                    value={depCurrency}
                    onChange={(e) => setDepCurrency(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-emerald-500 font-mono"
                  >
                    {ALL_MODAL_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Deposit Method</label>
                  <select
                    value={depMethod}
                    onChange={(e) => setDepMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white outline-none focus:border-emerald-500"
                  >
                    <option value="MANUAL_CREDIT">Manual Institutional Credit</option>
                    <option value="CRYPTO_TRANSFER">Crypto Transfer (USDT / BTC)</option>
                    <option value="WIRE_TRANSFER">Bank Wire (SWIFT / SEPA)</option>
                    <option value="CASH_DESK">Physical Cash / OTC Desk</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Transaction Hash / Ref</label>
                  <input
                    type="text"
                    placeholder="Auto-generated if blank (0x...)"
                    value={depTxHash}
                    onChange={(e) => setDepTxHash(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">Audit Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Bank of Georgia Wire Ref #91823 confirmed"
                  value={depNotes}
                  onChange={(e) => setDepNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs outline-none focus:border-emerald-500"
                />
              </div>

              <div className="p-3 bg-emerald-950/20 border border-emerald-500/20 rounded-2xl text-xs text-emerald-300 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Executing this action immediately updates the client's available balance and records an atomic journal entry in the Avora Core Double-Entry Ledger.
                </span>
              </div>

              {depError && (
                <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{depError}</span>
                </div>
              )}
            </div>

            <div className="shrink-0 grid grid-cols-2 gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950">
              <button
                type="button"
                onClick={onCloseManualDeposit}
                className="w-full py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={depLoading}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                {depLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Credit Client Balance</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </>,
    document.body
  );
}

