'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

export const BALANCE_UPDATED_EVENT = 'avora-balance-updated';

/**
 * Broadcasts a real-time balance refresh signal across the entire app
 * (Header pill, banners, open modals, Dashboard, P2P, OTC, Investments, etc.).
 */
export function notifyBalanceUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(BALANCE_UPDATED_EVENT));
  }
}

export interface CurrencyBalanceInfo {
  currency: string;
  available: number;
  locked: number;
  pending: number;
  total: number;
  availableUsd: number;
  totalUsd: number;
  unitPriceUsd: number;
  category?: string;
}

interface WalletBalanceContextType {
  loading: boolean;
  refreshing: boolean;
  hasLoaded: boolean;
  lastUpdatedAt: Date | null;
  totalAvailableUsd: number;
  totalLockedUsd: number;
  totalPendingUsd: number;
  totalPortfolioUsd: number;
  balancesByCurrency: Record<string, CurrencyBalanceInfo>;
  balancesMap: Record<string, number>;
  nonZeroBalances: CurrencyBalanceInfo[];
  getAvailable: (currency: string) => number;
  getBalanceInfo: (currency: string) => CurrencyBalanceInfo;
  formatBalance: (amount: number, currency: string) => string;
  refreshBalances: (silent?: boolean) => Promise<void>;
}

const CRYPTO_HIGH_PRECISION = new Set(['BTC', 'ETH']);

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  INR: '₹',
  GEL: '₾',
  AED: 'AED ',
  LKR: 'Rs ',
  BTC: '₿',
  ETH: 'Ξ',
};

export function formatCurrencyAmount(amount: number, currency: string): string {
  const cur = (currency || 'USD').toUpperCase();
  const safe = Number.isFinite(amount) ? amount : 0;
  if (CRYPTO_HIGH_PRECISION.has(cur)) {
    const dp = safe === 0 ? 4 : safe < 0.01 ? 8 : 6;
    const formatted = safe.toLocaleString('en-US', {
      minimumFractionDigits: Math.min(4, dp),
      maximumFractionDigits: dp,
    });
    return `${formatted} ${cur}`;
  }
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (cur === 'USD') return `$${formatted} USD`;
  if (cur === 'USDT' || cur === 'USDC') return `${formatted} ${cur}`;
  const sym = CURRENCY_SYMBOLS[cur];
  return sym ? `${sym}${formatted} ${cur}` : `${formatted} ${cur}`;
}

const EMPTY_BALANCE = (currency: string): CurrencyBalanceInfo => ({
  currency: (currency || 'USD').toUpperCase(),
  available: 0,
  locked: 0,
  pending: 0,
  total: 0,
  availableUsd: 0,
  totalUsd: 0,
  unitPriceUsd: 0,
});

const WalletBalanceContext = createContext<WalletBalanceContextType>({
  loading: false,
  refreshing: false,
  hasLoaded: false,
  lastUpdatedAt: null,
  totalAvailableUsd: 0,
  totalLockedUsd: 0,
  totalPendingUsd: 0,
  totalPortfolioUsd: 0,
  balancesByCurrency: {},
  balancesMap: {},
  nonZeroBalances: [],
  getAvailable: () => 0,
  getBalanceInfo: (c) => EMPTY_BALANCE(c),
  formatBalance: formatCurrencyAmount,
  refreshBalances: async () => {},
});

export const WalletBalanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading: authLoading } = useAuth();

  const [loading, setLoading] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [hasLoaded, setHasLoaded] = useState<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [totalAvailableUsd, setTotalAvailableUsd] = useState<number>(0);
  const [totalLockedUsd, setTotalLockedUsd] = useState<number>(0);
  const [totalPendingUsd, setTotalPendingUsd] = useState<number>(0);
  const [totalPortfolioUsd, setTotalPortfolioUsd] = useState<number>(0);
  const [balancesByCurrency, setBalancesByCurrency] = useState<Record<string, CurrencyBalanceInfo>>({});

  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastFetchMsRef = useRef<number>(0);
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = user?.id || null;

  const resetBalances = useCallback(() => {
    setHasLoaded(false);
    setLoading(false);
    setRefreshing(false);
    setLastUpdatedAt(null);
    setTotalAvailableUsd(0);
    setTotalLockedUsd(0);
    setTotalPendingUsd(0);
    setTotalPortfolioUsd(0);
    setBalancesByCurrency({});
    lastFetchMsRef.current = 0;
  }, []);

  const refreshBalances = useCallback(async (silent = false) => {
    const activeUserId = userIdRef.current;
    if (!activeUserId) {
      resetBalances();
      return;
    }

    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const task = (async () => {
      if (!silent) {
        setRefreshing(true);
        if (!hasLoaded) setLoading(true);
      }
      try {
        const res = await api.get('/wallet', { params: { _t: Date.now() } });
        // Guard against user switching/logging out while request was in flight
        if (userIdRef.current !== activeUserId) return;

        const payload = res.data?.data || res.data?.wallet || res.data;
        if (!payload || typeof payload !== 'object') return;

        const rawBalances: any[] = Array.isArray(payload.balances) ? payload.balances : [];
        const breakdownItems: any[] = Array.isArray(payload.portfolioBreakdown?.items)
          ? payload.portfolioBreakdown.items
          : [];

        const itemByCur = new Map<string, any>();
        for (const item of breakdownItems) {
          const cur = String(item?.currency || '').toUpperCase();
          if (cur) itemByCur.set(cur, item);
        }

        const nextMap: Record<string, CurrencyBalanceInfo> = {};

        for (const b of rawBalances) {
          const cur = String(b?.currency || '').toUpperCase();
          if (!cur) continue;
          const avail = parseFloat(String(b.availableBalance ?? b.available ?? '0')) || 0;
          const locked = parseFloat(String(b.lockedPrincipal ?? b.locked ?? '0')) || 0;
          const pending = parseFloat(String(b.pendingSettlement ?? b.pending ?? '0')) || 0;
          const total = avail + locked + pending;
          const meta = itemByCur.get(cur);
          const unitPriceUsd =
            parseFloat(String(meta?.unitPriceUsd ?? (cur === 'USD' || cur === 'USDT' || cur === 'USDC' ? '1' : '0'))) ||
            0;
          const availableUsd =
            meta?.availableUsd !== undefined
              ? parseFloat(String(meta.availableUsd)) || 0
              : cur === 'USD' || cur === 'USDT' || cur === 'USDC'
              ? avail
              : avail * unitPriceUsd;
          const totalUsd =
            meta?.totalUsd !== undefined
              ? parseFloat(String(meta.totalUsd)) || 0
              : cur === 'USD' || cur === 'USDT' || cur === 'USDC'
              ? total
              : total * unitPriceUsd;

          nextMap[cur] = {
            currency: cur,
            available: avail,
            locked,
            pending,
            total,
            availableUsd,
            totalUsd,
            unitPriceUsd,
            category: meta?.category,
          };
        }

        // Also include any currency present in breakdownItems that wasn't in balances
        for (const [cur, meta] of itemByCur.entries()) {
          if (!nextMap[cur]) {
            const avail = parseFloat(String(meta.available ?? '0')) || 0;
            const locked = parseFloat(String(meta.locked ?? '0')) || 0;
            const pending = parseFloat(String(meta.pending ?? '0')) || 0;
            nextMap[cur] = {
              currency: cur,
              available: avail,
              locked,
              pending,
              total: avail + locked + pending,
              availableUsd: parseFloat(String(meta.availableUsd ?? '0')) || 0,
              totalUsd: parseFloat(String(meta.totalUsd ?? '0')) || 0,
              unitPriceUsd: parseFloat(String(meta.unitPriceUsd ?? '0')) || 0,
              category: meta.category,
            };
          }
        }

        const sumAvail =
          parseFloat(
            String(
              payload.summary?.available ??
                payload.portfolioBreakdown?.liquidAvailableUsd ??
                Object.values(nextMap).reduce((s, x) => s + x.availableUsd, 0)
            )
          ) || 0;
        const sumLocked =
          parseFloat(String(payload.summary?.lockedPrincipal ?? payload.portfolioBreakdown?.lockedPrincipalUsd ?? '0')) ||
          0;
        const sumPending =
          parseFloat(
            String(payload.summary?.pendingSettlement ?? payload.portfolioBreakdown?.pendingSettlementUsd ?? '0')
          ) || 0;
        const sumPortfolio =
          parseFloat(
            String(payload.totalPortfolioValueUsd ?? payload.summary?.total ?? sumAvail + sumLocked + sumPending)
          ) || 0;

        setBalancesByCurrency(nextMap);
        setTotalAvailableUsd(sumAvail);
        setTotalLockedUsd(sumLocked);
        setTotalPendingUsd(sumPending);
        setTotalPortfolioUsd(sumPortfolio);
        setHasLoaded(true);
        setLastUpdatedAt(new Date());
        lastFetchMsRef.current = Date.now();
      } catch {
        // Silently keep latest known balance snapshot on transient network hiccup
      } finally {
        setLoading(false);
        setRefreshing(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = task;
    return task;
  }, [hasLoaded, resetBalances]);

  // Initial fetch & reset on auth state changes
  useEffect(() => {
    if (authLoading) return;
    if (!user?.id) {
      resetBalances();
      return;
    }
    refreshBalances(false);
  }, [user?.id, authLoading, refreshBalances, resetBalances]);

  // Real-time event listener, tab focus/visibility sync, and 20s background polling
  useEffect(() => {
    if (!user?.id) return;

    const onBalanceEvent = () => {
      refreshBalances(true);
    };

    const onFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - lastFetchMsRef.current < 3000) return;
      refreshBalances(true);
    };

    window.addEventListener(BALANCE_UPDATED_EVENT, onBalanceEvent);
    window.addEventListener('avora-notifications-refresh', onBalanceEvent);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshBalances(true);
      }
    }, 20000);

    return () => {
      window.removeEventListener(BALANCE_UPDATED_EVENT, onBalanceEvent);
      window.removeEventListener('avora-notifications-refresh', onBalanceEvent);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [user?.id, refreshBalances]);

  const balancesMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [cur, info] of Object.entries(balancesByCurrency)) {
      map[cur] = info.available;
    }
    return map;
  }, [balancesByCurrency]);

  const nonZeroBalances = useMemo(() => {
    const priorityOrder: Record<string, number> = {
      USD: 1,
      USDT: 2,
      USDC: 3,
      EUR: 4,
      GBP: 5,
      INR: 6,
      AED: 7,
      GEL: 8,
      BTC: 9,
      ETH: 10,
    };
    return Object.values(balancesByCurrency)
      .filter((b) => b.available > 0.00000001)
      .sort((a, b) => {
        if (Math.abs(b.availableUsd - a.availableUsd) > 0.01) {
          return b.availableUsd - a.availableUsd;
        }
        return (priorityOrder[a.currency] ?? 99) - (priorityOrder[b.currency] ?? 99);
      });
  }, [balancesByCurrency]);

  const getAvailable = useCallback(
    (currency: string): number => {
      const cur = (currency || 'USD').toUpperCase();
      return balancesByCurrency[cur]?.available ?? 0;
    },
    [balancesByCurrency]
  );

  const getBalanceInfo = useCallback(
    (currency: string): CurrencyBalanceInfo => {
      const cur = (currency || 'USD').toUpperCase();
      return balancesByCurrency[cur] || EMPTY_BALANCE(cur);
    },
    [balancesByCurrency]
  );

  return (
    <WalletBalanceContext.Provider
      value={{
        loading,
        refreshing,
        hasLoaded,
        lastUpdatedAt,
        totalAvailableUsd,
        totalLockedUsd,
        totalPendingUsd,
        totalPortfolioUsd,
        balancesByCurrency,
        balancesMap,
        nonZeroBalances,
        getAvailable,
        getBalanceInfo,
        formatBalance: formatCurrencyAmount,
        refreshBalances,
      }}
    >
      {children}
    </WalletBalanceContext.Provider>
  );
};

export const useWalletBalance = () => useContext(WalletBalanceContext);
