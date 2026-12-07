'use client';

import React from 'react';
import Link from 'next/link';
import {
  Wallet,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  ArrowRightLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWalletBalance, formatCurrencyAmount } from '../context/WalletBalanceContext';

export interface AvailableBalanceBannerProps {
  /**
   * 'single': Checks a single currency wallet (e.g. USD for FD Packages, selected currency for QR/Token/Swap/P2P Sell).
   * 'usd_or_usdt': Matches backend auto-fallback services that debit USD first, or USDT if USD is lower (Investments, Transfer, OTC Bond, P2P Bond/Promo).
   * 'overview': Displays multi-currency available balance strip without checking a single required amount.
   */
  mode?: 'single' | 'usd_or_usdt' | 'overview';
  /** Target currency for mode='single' (default 'USD') */
  currency?: string;
  /** Additional currencies to display as chips in mode='overview' (default ['USD', 'USDT']) */
  currencies?: string[];
  /** Amount required for the current action — triggers live sufficient/shortfall feedback */
  requiredAmount?: number;
  /** Optional label override (e.g. 'Available USD Balance') */
  label?: string;
  /** Compact strip styling for inside tight modals */
  compact?: boolean;
  /** Force dark card palette (for modals/cards that are always dark regardless of site theme) */
  darkSurface?: boolean;
  /** Optional Deposit button callback; falls back to linking to /dashboard?deposit=true */
  onDepositClick?: () => void;
  /** Optional "Use Max" helper callback for amount inputs */
  onUseMax?: (maxAmount: number) => void;
  /** Optional note shown beneath the balance */
  helperNote?: string;
  className?: string;
}

export const AvailableBalanceBanner: React.FC<AvailableBalanceBannerProps> = ({
  mode = 'single',
  currency = 'USD',
  currencies = ['USD', 'USDT'],
  requiredAmount,
  label,
  compact = false,
  darkSurface = false,
  onDepositClick,
  onUseMax,
  helperNote,
  className = '',
}) => {
  const { user } = useAuth();
  const {
    hasLoaded,
    refreshing,
    totalAvailableUsd,
    getAvailable,
    nonZeroBalances,
    refreshBalances,
  } = useWalletBalance();

  if (!user) return null;

  const targetCur = (currency || 'USD').toUpperCase();
  const req = typeof requiredAmount === 'number' && Number.isFinite(requiredAmount) && requiredAmount > 0 ? requiredAmount : 0;

  const singleAvail = getAvailable(targetCur);
  const usdAvail = getAvailable('USD');
  const usdtAvail = getAvailable('USDT');
  const usdcAvail = getAvailable('USDC');

  let isInsufficient = false;
  let shortfall = 0;
  let debitSourceLabel = '';
  let canSwapOtherCurrency = false;
  let otherFundingHint = '';

  if (mode === 'single' && req > 0 && hasLoaded) {
    if (singleAvail + 1e-9 < req) {
      isInsufficient = true;
      shortfall = Math.max(0, req - singleAvail);
      // Check if user has funds in other major spendable currencies they can swap
      const otherCandidates = ['USD', 'USDT', 'USDC']
        .filter((c) => c !== targetCur)
        .map((c) => ({ cur: c, amt: getAvailable(c) }))
        .filter((x) => x.amt > 0.01);
      if (otherCandidates.length > 0) {
        canSwapOtherCurrency = true;
        otherFundingHint = otherCandidates
          .map((x) => formatCurrencyAmount(x.amt, x.cur))
          .join(' • ');
      }
    } else {
      debitSourceLabel = `Sufficient ${targetCur} available`;
    }
  } else if (mode === 'usd_or_usdt' && req > 0 && hasLoaded) {
    if (usdAvail + 1e-9 >= req) {
      debitSourceLabel = 'Will debit from USD Wallet';
    } else if (usdtAvail + 1e-9 >= req) {
      debitSourceLabel = 'Will debit from USDT Wallet';
    } else {
      isInsufficient = true;
      const bestSingle = Math.max(usdAvail, usdtAvail);
      shortfall = Math.max(0, req - bestSingle);
      if (usdAvail + usdtAvail + 1e-9 >= req) {
        canSwapOtherCurrency = true;
        otherFundingHint = `Combined USD + USDT (${formatCurrencyAmount(usdAvail + usdtAvail, 'USD')}) covers this — swap into one currency first`;
      } else if (usdcAvail > 0.01) {
        canSwapOtherCurrency = true;
        otherFundingHint = `You also hold ${formatCurrencyAmount(usdcAvail, 'USDC')}`;
      }
    }
  }

  const containerClass = isInsufficient
    ? darkSurface
      ? 'bg-amber-950/40 border-amber-500/40 text-white'
      : 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-500/40 text-slate-900 dark:text-white'
    : darkSurface
    ? 'bg-slate-900/90 border-slate-800 text-white'
    : 'bg-emerald-50/60 dark:bg-slate-950/90 border-emerald-200/80 dark:border-emerald-500/30 text-slate-900 dark:text-white';

  const mutedText = darkSurface ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400';
  const chipBg = darkSurface
    ? 'bg-slate-950 border-slate-800 text-slate-200'
    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200';

  const renderDepositAction = () => {
    if (onDepositClick) {
      return (
        <button
          type="button"
          onClick={onDepositClick}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors cursor-pointer shrink-0 shadow-sm"
        >
          <PlusCircle className="w-3 h-3" />
          <span>Deposit Funds</span>
        </button>
      );
    }
    return (
      <Link
        href="/dashboard?deposit=true"
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors shrink-0 shadow-sm"
      >
        <PlusCircle className="w-3 h-3" />
        <span>Deposit Funds</span>
      </Link>
    );
  };

  // OVERVIEW MODE
  if (mode === 'overview') {
    const displayCurrencies = Array.from(
      new Set([
        ...currencies.map((c) => c.toUpperCase()),
        ...nonZeroBalances.slice(0, 4).map((b) => b.currency),
      ])
    ).slice(0, 6);

    return (
      <div
        className={`rounded-2xl border ${compact ? 'p-3' : 'p-4'} ${containerClass} ${className} transition-colors`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                  {label || 'Your Available Balance (Live)'}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                {!hasLoaded ? (
                  <span className={`text-xs font-mono ${mutedText}`}>Syncing wallet...</span>
                ) : (
                  displayCurrencies.map((cur) => {
                    const val = getAvailable(cur);
                    return (
                      <span
                        key={cur}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono font-bold ${chipBg}`}
                      >
                        <span className={`text-[10px] font-sans font-bold ${mutedText}`}>{cur}:</span>
                        <span className={val > 0 ? 'text-emerald-600 dark:text-emerald-400' : mutedText}>
                          {formatCurrencyAmount(val, cur)}
                        </span>
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right hidden sm:block mr-1">
              <div className={`text-[10px] font-bold uppercase ${mutedText}`}>Total Spendable</div>
              <div className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
                {hasLoaded
                  ? `$${totalAvailableUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : '—'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => refreshBalances(false)}
              disabled={refreshing}
              title="Refresh live available balance"
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                darkSurface
                  ? 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-emerald-600'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-500' : ''}`} />
            </button>
            {renderDepositAction()}
          </div>
        </div>
        {helperNote && <p className={`text-[11px] mt-2 ${mutedText}`}>{helperNote}</p>}
      </div>
    );
  }

  // SINGLE OR USD_OR_USDT MODE
  return (
    <div
      className={`rounded-2xl border ${compact ? 'p-3 space-y-2' : 'p-4 space-y-2.5'} ${containerClass} ${className} transition-colors`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
              isInsufficient
                ? 'bg-amber-500/20 text-amber-500'
                : 'bg-emerald-500/15 text-emerald-500'
            }`}
          >
            {isInsufficient ? <AlertTriangle className="w-4 h-4" /> : <Wallet className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                {label ||
                  (mode === 'usd_or_usdt'
                    ? 'Available Spendable Balance (USD / USDT)'
                    : `Available ${targetCur} Balance`)}
              </span>
              {hasLoaded && debitSourceLabel && !isInsufficient && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  {debitSourceLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {mode === 'single' && onUseMax && hasLoaded && singleAvail > 0 && (
            <button
              type="button"
              onClick={() => onUseMax(singleAvail)}
              className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-mono font-bold transition-colors cursor-pointer"
            >
              Use Max
            </button>
          )}
          <button
            type="button"
            onClick={() => refreshBalances(false)}
            disabled={refreshing}
            title="Refresh live balance"
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              darkSurface
                ? 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-300 hover:text-emerald-600'
            }`}
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin text-emerald-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* Balance Values */}
      {!hasLoaded ? (
        <div className={`text-xs font-mono ${mutedText}`}>Loading your live wallet balance...</div>
      ) : mode === 'usd_or_usdt' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className={`px-3 py-2 rounded-xl border ${chipBg}`}>
            <span className={`text-[10px] font-bold uppercase block ${mutedText}`}>USD Wallet (Primary)</span>
            <span
              className={`font-mono font-black text-sm ${
                req > 0 && usdAvail < req && usdtAvail < req
                  ? 'text-amber-600 dark:text-amber-400'
                  : usdAvail > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : mutedText
              }`}
            >
              {formatCurrencyAmount(usdAvail, 'USD')}
            </span>
          </div>
          <div className={`px-3 py-2 rounded-xl border ${chipBg}`}>
            <span className={`text-[10px] font-bold uppercase block ${mutedText}`}>USDT Wallet (Auto-Fallback)</span>
            <span
              className={`font-mono font-black text-sm ${
                req > 0 && usdAvail < req && usdtAvail < req
                  ? 'text-amber-600 dark:text-amber-400'
                  : usdtAvail > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : mutedText
              }`}
            >
              {formatCurrencyAmount(usdtAvail, 'USDT')}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div
            className={`font-mono font-black ${compact ? 'text-base' : 'text-lg'} ${
              isInsufficient
                ? 'text-amber-600 dark:text-amber-400'
                : singleAvail > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : mutedText
            }`}
          >
            {formatCurrencyAmount(singleAvail, targetCur)}
          </div>
          {req > 0 && (
            <div className={`text-[11px] font-mono ${mutedText}`}>
              Required:{' '}
              <strong className={darkSurface ? 'text-white' : 'text-slate-900 dark:text-white'}>
                {formatCurrencyAmount(req, targetCur)}
              </strong>
            </div>
          )}
        </div>
      )}

      {/* Proactive Insufficient Balance Notice */}
      {isInsufficient && (
        <div
          className={`pt-2 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] ${
            darkSurface ? 'border-amber-500/30 text-amber-200' : 'border-amber-300/60 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
          }`}
        >
          <div className="space-y-0.5">
            <div className="font-bold">
              Insufficient {mode === 'usd_or_usdt' ? 'USD / USDT' : targetCur} balance — short by{' '}
              <span className="font-mono">
                {formatCurrencyAmount(shortfall, mode === 'usd_or_usdt' ? 'USD' : targetCur)}
              </span>
            </div>
            {canSwapOtherCurrency && otherFundingHint && (
              <div className="opacity-90 flex items-center gap-1.5 flex-wrap">
                <span>{mode === 'single' ? `Other balances: ${otherFundingHint}.` : otherFundingHint}</span>
                <Link
                  href="/dashboard?tab=swap"
                  className="inline-flex items-center gap-1 underline font-bold text-emerald-600 dark:text-emerald-400"
                >
                  <ArrowRightLeft className="w-3 h-3" />
                  <span>Instant Swap</span>
                </Link>
              </div>
            )}
          </div>
          {renderDepositAction()}
        </div>
      )}

      {helperNote && !isInsufficient && <p className={`text-[11px] ${mutedText}`}>{helperNote}</p>}
    </div>
  );
};
