'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Wallet,
  ChevronDown,
  RefreshCw,
  PlusCircle,
  ArrowRightLeft,
  ArrowUpRight,
  Lock,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWalletBalance, formatCurrencyAmount } from '../context/WalletBalanceContext';

export const HeaderBalancePill: React.FC = () => {
  const { user } = useAuth();
  const pathname = usePathname();
  const {
    hasLoaded,
    refreshing,
    lastUpdatedAt,
    totalAvailableUsd,
    totalLockedUsd,
    totalPendingUsd,
    getAvailable,
    nonZeroBalances,
    refreshBalances,
  } = useWalletBalance();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  if (!user) return null;

  // Always show USD & USDT at top of popover, followed by any other non-zero currencies
  const primaryCurrencies = ['USD', 'USDT'];
  const extraNonZero = nonZeroBalances.filter((b) => !primaryCurrencies.includes(b.currency));
  const formattedTotal = totalAvailableUsd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) refreshBalances(true);
        }}
        className="flex items-center gap-1 sm:gap-1.5 px-2 min-[1620px]:px-2.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-all cursor-pointer shrink-0"
        title="Live Available Balance — click to view all currency wallets"
      >
        <Wallet className="hidden sm:block w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <div className="flex flex-col items-start leading-none">
          <span className="text-[9px] uppercase tracking-wider font-extrabold text-emerald-600/80 dark:text-emerald-400/80 hidden min-[1560px]:block">
            Available
          </span>
          <span className="font-mono font-black text-[11px] sm:text-xs text-slate-900 dark:text-white whitespace-nowrap">
            {hasLoaded ? `$${formattedTotal}` : '...'}
          </span>
        </div>
        <ChevronDown
          className={`hidden sm:block w-3 h-3 text-emerald-600 dark:text-emerald-400 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="fixed inset-x-3 top-[68px] sm:inset-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 z-[70] space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
          {/* Popover Header */}
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Total Available to Spend
                </span>
                <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              </div>
              <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
                ${formattedTotal}{' '}
                <span className="text-xs font-bold text-slate-400">USD eq.</span>
              </div>
              {lastUpdatedAt && (
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Updated {lastUpdatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => refreshBalances(false)}
              disabled={refreshing}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Refresh live balances now"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-500' : ''}`} />
            </button>
          </div>

          {/* Primary & Active Currency Wallets */}
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Spendable Currency Wallets
            </div>
            {primaryCurrencies.map((cur) => {
              const amt = getAvailable(cur);
              return (
                <div
                  key={cur}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800"
                >
                  <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    {cur}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      {cur === 'USD' ? '(Primary Fiat)' : '(Stablecoin)'}
                    </span>
                  </span>
                  <span
                    className={`font-mono text-xs font-black ${
                      amt > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {formatCurrencyAmount(amt, cur)}
                  </span>
                </div>
              );
            })}
            {extraNonZero.map((item) => (
              <div
                key={item.currency}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800"
              >
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  {item.currency}
                </span>
                <div className="text-right">
                  <div className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">
                    {formatCurrencyAmount(item.available, item.currency)}
                  </div>
                  {item.availableUsd > 0 && item.currency !== 'USDC' && (
                    <div className="font-mono text-[10px] text-slate-400">
                      ≈ ${item.availableUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Locked & Pending Summary */}
          {(totalLockedUsd > 0 || totalPendingUsd > 0) && (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-blue-500" />
                  Locked
                </span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                  ${totalLockedUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-500" />
                  Pending
                </span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                  ${totalPendingUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Link
              href="/dashboard?deposit=true"
              onClick={() => setOpen(false)}
              className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Deposit</span>
            </Link>
            <Link
              href="/dashboard?tab=swap"
              onClick={() => setOpen(false)}
              className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-500" />
              <span>Swap</span>
            </Link>
          </div>
          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="w-full py-1.5 rounded-xl text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-center gap-1 transition-colors"
          >
            <span>Open Full Portfolio &amp; Wallets</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
};
