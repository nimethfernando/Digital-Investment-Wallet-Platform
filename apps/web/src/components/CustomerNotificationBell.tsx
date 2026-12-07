'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { api, ADMIN_PORTAL_PATH } from '../lib/api';
import {
  Bell,
  CheckCheck,
  RefreshCw,
  X,
  MessageSquare,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Users,
} from 'lucide-react';

export interface CustomerNotificationItem {
  id: string;
  category: 'SUPPORT' | 'FD_PACKAGE' | 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSACTION' | 'ACCOUNT' | 'OTC' | 'P2P' | 'SWAP';
  type: string;
  severity: 'SUCCESS' | 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  referenceCode?: string | null;
  amount?: string | null;
  currency?: string | null;
  status?: string | null;
  actionUrl: string;
  actionLabel: string;
  createdAt: string;
  isRead: boolean;
}

export interface CustomerNotificationSummary {
  totalCount: number;
  unreadCount: number;
  withdrawalCount?: number;
  depositCount?: number;
  p2pCount?: number;
  swapCount?: number;
  supportCount: number;
  fdCount: number;
  depositWithdrawalCount: number;
  transactionCount: number;
  accountCount: number;
  otcCount?: number;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 45_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function getNotificationVisuals(item: CustomerNotificationItem) {
  switch (item.category) {
    case 'P2P':
      return {
        Icon: Users,
        badgeClass: 'bg-violet-500/20 text-violet-600 dark:text-violet-400 border-violet-500/35 font-extrabold shadow-sm',
        label: 'P2P Trading',
      };
    case 'SWAP':
      return {
        Icon: RefreshCw,
        badgeClass: 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500/35 font-extrabold shadow-sm',
        label: 'Currency Swap',
      };
    case 'SUPPORT':
      return {
        Icon: MessageSquare,
        badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
        label: 'Support',
      };
    case 'FD_PACKAGE':
      return {
        Icon: Package,
        badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
        label: 'FD Package',
      };
    case 'DEPOSIT':
      return {
        Icon: ArrowDownLeft,
        badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        label: 'Deposit',
      };
    case 'WITHDRAWAL':
      return {
        Icon: ArrowUpRight,
        badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
        label: 'Withdrawal',
      };
    case 'ACCOUNT':
      return {
        Icon: ShieldCheck,
        badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
        label: 'Account & KYC',
      };
    case 'OTC':
      return {
        Icon: MessageSquare,
        badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        label: 'OTC Desk',
      };
    case 'TRANSACTION':
    default:
      return {
        Icon: ArrowLeftRight,
        badgeClass: 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30',
        label: 'Transaction',
      };
  }
}

export const CustomerNotificationBell: React.FC = () => {
  const { user, token, isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>([]);
  const [summary, setSummary] = useState<CustomerNotificationSummary>({
    totalCount: 0,
    unreadCount: 0,
    withdrawalCount: 0,
    depositCount: 0,
    p2pCount: 0,
    swapCount: 0,
    supportCount: 0,
    fdCount: 0,
    depositWithdrawalCount: 0,
    transactionCount: 0,
    accountCount: 0,
    otcCount: 0,
  });
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'WITHDRAWAL' | 'DEPOSIT' | 'P2P' | 'SWAP' | 'OTC' | 'SUPPORT' | 'FD_PACKAGE' | 'DEP_WTH' | 'TRANSACTION'>('ALL');
  const [liveToasts, setLiveToasts] = useState<CustomerNotificationItem[]>([]);
  const [isMounted, setIsMounted] = useState(false);

  const popoverRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const activeUserId = user?.id || null;

  useEffect(() => {
    setIsMounted(true);
    return () => {
      toastTimersRef.current.forEach((timer) => clearTimeout(timer));
      toastTimersRef.current.clear();
    };
  }, []);

  const getToastedStorageKey = (uid: string) => `avora_toasted_notif_ids_${uid}`;

  const loadPersistedToastedIds = (uid: string): Set<string> => {
    try {
      const raw = localStorage.getItem(getToastedStorageKey(uid));
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  };

  const savePersistedToastedIds = (uid: string, ids: Set<string>) => {
    try {
      const capped = Array.from(ids).slice(-300);
      localStorage.setItem(getToastedStorageKey(uid), JSON.stringify(capped));
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  };

  const playNotificationChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
      setTimeout(() => ctx.close().catch(() => {}), 400);
    } catch {
      // Autoplay policy may block before user gesture; visual toast still renders
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
    setLiveToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const enqueueToasts = useCallback(
    (items: CustomerNotificationItem[]) => {
      if (items.length === 0) return;
      // Prioritize incoming OTC requests / payments / messages and P2P trade alerts at the top
      const sorted = [...items].sort((a, b) => {
        const aOtc = a.category === 'OTC' ? 0 : a.category === 'P2P' ? 1 : 2;
        const bOtc = b.category === 'OTC' ? 0 : b.category === 'P2P' ? 1 : 2;
        if (aOtc !== bOtc) return aOtc - bOtc;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      const toShow = sorted.slice(0, 3);

      setLiveToasts((prev) => {
        const existingIds = new Set(prev.map((x) => x.id));
        const merged = [...toShow.filter((x) => !existingIds.has(x.id)), ...prev];
        return merged.slice(0, 3);
      });

      const hasUrgentTradeAlert = toShow.some((t) => t.category === 'OTC' || t.category === 'P2P');
      if (hasUrgentTradeAlert) {
        playNotificationChime();
      }

      for (const item of toShow) {
        const existingTimer = toastTimersRef.current.get(item.id);
        if (existingTimer) clearTimeout(existingTimer);
        // Keep incoming OTC & P2P request popups visible longer (15s) so operators never miss them
        const durationMs = item.category === 'OTC' || item.category === 'P2P' ? 15000 : 8000;
        const timer = setTimeout(() => {
          toastTimersRef.current.delete(item.id);
          setLiveToasts((prev) => prev.filter((t) => t.id !== item.id));
        }, durationMs);
        toastTimersRef.current.set(item.id, timer);
      }
    },
    [playNotificationChime]
  );

  const fetchNotifications = useCallback(async () => {
    if (!token || !activeUserId) return;
    setLoading(true);
    try {
      let list: CustomerNotificationItem[] = [];
      let sum: CustomerNotificationSummary = {
        totalCount: 0,
        unreadCount: 0,
        supportCount: 0,
        fdCount: 0,
        depositWithdrawalCount: 0,
        transactionCount: 0,
        accountCount: 0,
      };

      if (isAdmin) {
        const res = await api.get('/admin/notifications');
        const adminData = res.data?.data || res.data;
        const rawAlerts: any[] = Array.isArray(adminData?.alerts) ? adminData.alerts : [];
        // Map ALL alerts and sort newest-first so newly submitted requests (e.g. a new $50 withdrawal)
        // always appear at the top of Live Notifications instead of getting buried behind older overdue items.
        list = rawAlerts
          .map((al: any): CustomerNotificationItem => {
            const catMap = (c: string, title: string = '', type: string = ''): CustomerNotificationItem['category'] => {
              const sc = String(c || '').toUpperCase();
              const st = String(type || '').toUpperCase();
              const sTitle = String(title || '').toUpperCase();
              if (sc === 'WITHDRAWAL') return 'WITHDRAWAL';
              if (sc === 'DEPOSIT') return 'DEPOSIT';
              if (sc === 'P2P_ORDER' || sc === 'P2P_DISPUTE' || sc === 'P2P_TRANSFER' || sc === 'P2P_OFFER' || sc.startsWith('P2P') || st.startsWith('P2P') || sTitle.includes('P2P')) return 'P2P';
              if (sc === 'CURRENCY_SWAP' || sc === 'SWAP_APPROVAL' || sc === 'SWAP' || sc.startsWith('SWAP') || st.startsWith('SWAP') || sTitle.includes('SWAP')) return 'SWAP';
              if (sc === 'SUPPORT_TICKET' || sc === 'INQUIRY' || sc === 'VENTURE_INQUIRY') return 'SUPPORT';
              if (sc.startsWith('FD_')) return 'FD_PACKAGE';
              if (sc.startsWith('OTC_')) return 'OTC';
              if (sc === 'KYC_VERIFICATION' || sc === 'P2P_APPLICATION') return 'ACCOUNT';
              return 'TRANSACTION';
            };
            const resolvedCat = catMap(al.category || '', al.title || '', al.type || '');
            const defaultTargetTab =
              resolvedCat === 'WITHDRAWAL'
                ? 'withdrawals'
                : resolvedCat === 'DEPOSIT'
                ? 'deposits'
                : resolvedCat === 'P2P'
                ? 'p2p'
                : resolvedCat === 'SWAP'
                ? 'liquidity'
                : 'alerts';
            const targetTab = al.targetTab || defaultTargetTab;
            const refQuery = al.code ? `&ref=${encodeURIComponent(al.code)}` : '';
            return {
              id: String(al.id),
              category: resolvedCat,
              type: al.category || 'ADMIN_ALERT',
              severity: al.isOverdue ? 'CRITICAL' : al.urgency === 'HIGH' || al.urgency === 'DUE_TODAY' ? 'WARNING' : 'INFO',
              title: al.title || al.typeLabel || 'Admin Alert',
              message: `${al.customerName || 'Client'}${al.customerEmail ? ` (${al.customerEmail})` : ''} — ${al.description || ''}`,
              referenceCode: al.code || null,
              amount: al.amount || null,
              currency: al.currency || null,
              status: al.status || null,
              actionUrl: `${ADMIN_PORTAL_PATH}?tab=${encodeURIComponent(targetTab)}${refQuery}`,
              actionLabel: resolvedCat === 'WITHDRAWAL' ? 'Review & Approve' : 'Open in Admin',
              createdAt: al.requestDate || al.createdDate || new Date().toISOString(),
              isRead: false,
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        sum = {
          totalCount: rawAlerts.length,
          unreadCount: rawAlerts.length,
          withdrawalCount: list.filter((n) => n.category === 'WITHDRAWAL').length,
          depositCount: list.filter((n) => n.category === 'DEPOSIT').length,
          p2pCount: list.filter((n) => n.category === 'P2P').length,
          swapCount: list.filter((n) => n.category === 'SWAP').length,
          supportCount: list.filter((n) => n.category === 'SUPPORT').length,
          fdCount: list.filter((n) => n.category === 'FD_PACKAGE').length,
          depositWithdrawalCount: list.filter((n) => n.category === 'DEPOSIT' || n.category === 'WITHDRAWAL').length,
          transactionCount: list.filter((n) => n.category === 'TRANSACTION').length,
          accountCount: list.filter((n) => n.category === 'ACCOUNT').length,
          otcCount: list.filter((n) => n.category === 'OTC').length,
        };
      } else {
        const res = await api.get('/wallet/notifications');
        const data = res.data?.data || res.data;
        const rawList: any[] = Array.isArray(data?.notifications) ? data.notifications : [];
        list = rawList.map((n) => {
          let cat = n.category;
          const rawCat = String(cat || '').toUpperCase();
          const rawType = String(n.type || '').toUpperCase();
          const rawTitle = String(n.title || '').toUpperCase();
          const rawUrl = String(n.actionUrl || '').toLowerCase();

          if (rawCat === 'OTC' || rawType.startsWith('OTC') || rawTitle.includes('OTC') || rawUrl.includes('/exchange')) {
            cat = 'OTC';
          } else if (rawCat === 'P2P' || rawType.startsWith('P2P') || rawTitle.includes('P2P') || rawUrl.includes('/p2p')) {
            cat = 'P2P';
          } else if (rawCat === 'SWAP' || rawType.startsWith('SWAP') || rawType === 'EXCHANGE_BUY' || rawType === 'EXCHANGE_SELL' || rawTitle.includes('SWAP') || rawUrl.includes('tab=swap')) {
            cat = 'SWAP';
          }
          return {
            ...n,
            category: cat,
          };
        });
        const serverSummary = data?.summary || {};
        sum = {
          totalCount: list.length,
          unreadCount: list.filter((n) => !n.isRead).length,
          withdrawalCount: list.filter((n) => n.category === 'WITHDRAWAL').length,
          depositCount: list.filter((n) => n.category === 'DEPOSIT').length,
          p2pCount: serverSummary.p2pCount ?? list.filter((n) => n.category === 'P2P').length,
          swapCount: serverSummary.swapCount ?? list.filter((n) => n.category === 'SWAP').length,
          supportCount: serverSummary.supportCount ?? list.filter((n) => n.category === 'SUPPORT').length,
          fdCount: serverSummary.fdCount ?? list.filter((n) => n.category === 'FD_PACKAGE').length,
          depositWithdrawalCount: serverSummary.depositWithdrawalCount ?? list.filter((n) => n.category === 'DEPOSIT' || n.category === 'WITHDRAWAL').length,
          transactionCount: serverSummary.transactionCount ?? list.filter((n) => n.category === 'TRANSACTION').length,
          accountCount: serverSummary.accountCount ?? list.filter((n) => n.category === 'ACCOUNT').length,
          otcCount: serverSummary.otcCount ?? list.filter((n) => n.category === 'OTC').length,
        };
      }

      const persistedToasted = loadPersistedToastedIds(activeUserId);

      if (seenIdsRef.current === null) {
        seenIdsRef.current = new Set(list.map((n) => n.id));
        // On initial mount / login / refresh, immediately pop up any fresh unread OTC or P2P request
        // (created within the last 30 minutes) that hasn't already been toasted on this browser!
        const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;
        const freshActionable = list.filter((n) => {
          if (n.isRead || persistedToasted.has(n.id)) return false;
          const isOtcOrP2pRequest =
            n.category === 'OTC' ||
            n.type === 'OTC_TRADE_STARTED' ||
            n.type === 'OTC_TRADE_PAID' ||
            n.type === 'OTC_INQUIRY_MESSAGE' ||
            n.type === 'OTC_NEW_MESSAGE' ||
            n.type === 'P2P_ORDER_CREATED' ||
            n.type === 'P2P_PAYMENT_SENT' ||
            n.type === 'P2P_NEW_MESSAGE';
          if (!isOtcOrP2pRequest) return false;
          const createdMs = new Date(n.createdAt).getTime();
          return Number.isFinite(createdMs) && createdMs >= thirtyMinsAgo;
        });

        for (const item of list) {
          persistedToasted.add(item.id);
        }
        savePersistedToastedIds(activeUserId, persistedToasted);

        if (freshActionable.length > 0) {
          enqueueToasts(freshActionable);
        }
      } else {
        const newlyArrived = list.filter(
          (n) => !n.isRead && !seenIdsRef.current!.has(n.id) && !persistedToasted.has(n.id)
        );
        for (const item of list) {
          seenIdsRef.current.add(item.id);
          persistedToasted.add(item.id);
        }
        if (newlyArrived.length > 0) {
          savePersistedToastedIds(activeUserId, persistedToasted);
          enqueueToasts(newlyArrived);
        }
      }

      setNotifications(list);
      setSummary(sum);
    } catch {
      // Non-blocking background poll
    } finally {
      setLoading(false);
    }
  }, [token, activeUserId, isAdmin, enqueueToasts]);

  useEffect(() => {
    if (!token || !activeUserId) {
      seenIdsRef.current = null;
      setNotifications([]);
      setLiveToasts([]);
      return;
    }

    fetchNotifications();
    // Fast 6-second live polling while tab is visible so incoming OTC & P2P requests pop up promptly
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchNotifications();
    }, 6000);
    const onFocus = () => fetchNotifications();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchNotifications();
    };
    const onCustomRefresh = () => fetchNotifications();

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('avora-notifications-refresh', onCustomRefresh);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('avora-notifications-refresh', onCustomRefresh);
    };
  }, [token, activeUserId, fetchNotifications]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setPopoverOpen(false);
  }, [pathname]);

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setSummary((prev) => ({ ...prev, unreadCount: 0 }));
    if (isAdmin) return;
    try {
      await api.post('/wallet/notifications/read', { markAll: true });
      window.dispatchEvent(new Event('avora-bell-read-sync'));
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = async (item: CustomerNotificationItem) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setSummary((prev) => ({
        ...prev,
        unreadCount: Math.max(0, prev.unreadCount - 1),
      }));
      if (!isAdmin) {
        api
          .post('/wallet/notifications/read', { notificationIds: [item.id] })
          .then(() => {
            window.dispatchEvent(new Event('avora-bell-read-sync'));
          })
          .catch(() => {});
      }
    }
    setPopoverOpen(false);
    dismissToast(item.id);
    let rawUrl = item.actionUrl || (isAdmin ? `${ADMIN_PORTAL_PATH}?tab=alerts` : '/dashboard?tab=notifications');
    // Rewrite any legacy stored /admin or /administrator notification URLs so they never hit 404
    if (/^\/(admin|administrator)(\b|\/|\?|$)/i.test(rawUrl)) {
      const qsIdx = rawUrl.indexOf('?');
      const qs = qsIdx >= 0 ? rawUrl.slice(qsIdx) : '';
      rawUrl = isAdmin ? `${ADMIN_PORTAL_PATH}${qs}` : '/dashboard?tab=notifications';
    }
    const targetUrl = rawUrl;
    window.dispatchEvent(
      new CustomEvent('avora-notification-navigate', {
        detail: { actionUrl: targetUrl },
      })
    );
    router.push(targetUrl);
  };

  if (!user || !token) return null;

  const filteredList = notifications.filter((item) => {
    if (filter === 'UNREAD') return !item.isRead;
    if (filter === 'WITHDRAWAL') return item.category === 'WITHDRAWAL';
    if (filter === 'DEPOSIT') return item.category === 'DEPOSIT';
    if (filter === 'P2P') return item.category === 'P2P';
    if (filter === 'SWAP') return item.category === 'SWAP';
    if (filter === 'OTC') return item.category === 'OTC';
    if (filter === 'SUPPORT') return item.category === 'SUPPORT';
    if (filter === 'FD_PACKAGE') return item.category === 'FD_PACKAGE';
    if (filter === 'DEP_WTH') return item.category === 'DEPOSIT' || item.category === 'WITHDRAWAL';
    if (filter === 'TRANSACTION') return item.category === 'TRANSACTION';
    return true;
  });

  return (
    <>
      <div className="relative" ref={popoverRef}>
        <button
          type="button"
          onClick={() => {
            const next = !popoverOpen;
            setPopoverOpen(next);
            if (next) fetchNotifications();
          }}
          className={`relative p-1.5 sm:p-2 rounded-xl border transition-all cursor-pointer ${
            summary.unreadCount > 0
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          aria-label="Customer Notifications"
          title="Real-time account notifications"
        >
          <Bell className={`w-4 h-4 ${summary.unreadCount > 0 ? 'animate-pulse' : ''}`} />
          {summary.unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
              {summary.unreadCount > 99 ? '99+' : summary.unreadCount}
            </span>
          )}
        </button>

        {popoverOpen && (
          <div className="fixed inset-x-3 top-[68px] sm:inset-auto sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-[410px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl z-[70] overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/60">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  Live Notifications
                </span>
                {summary.unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    {summary.unreadCount} New
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={fetchNotifications}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Refresh notifications"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                {summary.unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                  >
                    <CheckCheck className="w-3 h-3" />
                    <span>Mark All Read</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills */}
            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1 overflow-x-auto scrollbar-none">
              {[
                { key: 'ALL', label: `All (${summary.totalCount})`, count: summary.totalCount },
                { key: 'WITHDRAWAL', label: `Withdrawals (${summary.withdrawalCount ?? 0})`, count: summary.withdrawalCount ?? 0, highlight: 'amber' },
                { key: 'DEPOSIT', label: `Deposits (${summary.depositCount ?? 0})`, count: summary.depositCount ?? 0, highlight: 'emerald' },
                { key: 'UNREAD', label: `Unread (${summary.unreadCount})`, count: summary.unreadCount, highlight: 'rose' },
                { key: 'P2P', label: `P2P (${summary.p2pCount ?? 0})`, count: summary.p2pCount ?? 0, highlight: 'violet' },
                { key: 'SWAP', label: `Swap (${summary.swapCount ?? 0})`, count: summary.swapCount ?? 0, highlight: 'cyan' },
                { key: 'OTC', label: `OTC (${summary.otcCount ?? 0})`, count: summary.otcCount ?? 0 },
                { key: 'SUPPORT', label: `Tickets (${summary.supportCount})`, count: summary.supportCount },
                { key: 'FD_PACKAGE', label: `FDs (${summary.fdCount})`, count: summary.fdCount },
                { key: 'TRANSACTION', label: 'Other', count: summary.transactionCount },
              ].map((pill) => {
                const isActive = filter === pill.key;
                const hasCount = (pill.count || 0) > 0;
                let activeClass = 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white';
                if (pill.key === 'WITHDRAWAL') activeClass = 'bg-amber-600 text-white shadow-sm';
                if (pill.key === 'DEPOSIT') activeClass = 'bg-emerald-600 text-white shadow-sm';
                if (pill.key === 'P2P') activeClass = 'bg-violet-600 text-white shadow-sm';
                if (pill.key === 'SWAP') activeClass = 'bg-cyan-600 text-white shadow-sm';
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setFilter(pill.key as any)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1 ${
                      isActive
                        ? activeClass
                        : pill.highlight === 'amber' && hasCount
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 font-extrabold'
                        : pill.highlight === 'emerald' && hasCount
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 font-extrabold'
                        : pill.highlight === 'violet' && hasCount
                        ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30 font-extrabold'
                        : pill.highlight === 'cyan' && hasCount
                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 font-extrabold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{pill.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Notification Items */}
            <div className="max-h-[400px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredList.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto opacity-80" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {filter === 'UNREAD'
                      ? 'All caught up — zero unread notifications.'
                      : 'No activity notifications in this filter yet.'}
                  </p>
                </div>
              ) : (
                filteredList.slice(0, 100).map((item) => {
                  const visual = getNotificationVisuals(item);
                  const Icon = visual.Icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNotificationClick(item)}
                      className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        !item.isRead
                          ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/[0.11] dark:bg-emerald-500/[0.08] dark:hover:bg-emerald-500/[0.14]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${visual.badgeClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-1">
                            {item.title}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!item.isRead && (
                              <span
                                className="w-2 h-2 rounded-full bg-emerald-500"
                                title="Unread"
                              />
                            )}
                            <span className="text-[10px] text-slate-400 whitespace-nowrap">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {item.message}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border ${visual.badgeClass}`}>
                            {visual.label}
                          </span>
                          {item.referenceCode && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                              {item.referenceCode}
                            </span>
                          )}
                          {item.amount && item.currency && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                              {item.amount} {item.currency}
                            </span>
                          )}
                          <span className="ml-auto inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            {item.actionLabel}
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  const dest = isAdmin ? `${ADMIN_PORTAL_PATH}?tab=alerts` : '/dashboard?tab=notifications';
                  window.dispatchEvent(
                    new CustomEvent('avora-notification-navigate', {
                      detail: { actionUrl: dest },
                    })
                  );
                  router.push(dest);
                }}
                className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{isAdmin ? `Open Admin Alerts & Pending Queue (${summary.totalCount})` : `Open Full Notification Center (${summary.totalCount})`}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Real-Time Floating Toast Stack (Rendered via Portal into document.body so Header backdrop-blur never clips or traps it) */}
      {isMounted &&
        liveToasts.length > 0 &&
        createPortal(
          <div
            data-scroll-lock-ignore="true"
            className="fixed top-20 right-4 z-[120] w-[340px] sm:w-[390px] max-w-[calc(100vw-2rem)] space-y-2.5 pointer-events-none"
          >
            {liveToasts.map((toast) => {
              const isOtc = toast.category === 'OTC';
              const isP2p = toast.category === 'P2P';
              const badgeLabel = isOtc
                ? toast.type === 'OTC_TRADE_STARTED'
                  ? 'Incoming OTC Trade Request'
                  : toast.type === 'OTC_TRADE_PAID'
                  ? 'OTC Payment Completed'
                  : toast.type === 'OTC_INQUIRY_MESSAGE'
                  ? 'New OTC Desk Question'
                  : 'Live OTC Desk Update'
                : isP2p
                ? 'Live P2P Trade Alert'
                : 'Live Account Update';

              return (
                <div
                  key={toast.id}
                  className={`pointer-events-auto rounded-2xl bg-white dark:bg-slate-900 border-2 shadow-2xl p-4 animate-in fade-in slide-in-from-right-4 duration-200 ${
                    isOtc
                      ? 'border-emerald-500/80 shadow-emerald-950/50'
                      : toast.severity === 'CRITICAL'
                      ? 'border-rose-500/70'
                      : 'border-emerald-500/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 relative ${
                        isOtc
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-500 dark:text-emerald-400'
                          : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isOtc && (
                        <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                        </span>
                      )}
                      {toast.severity === 'CRITICAL' ? (
                        <AlertTriangle className="w-4 h-4 text-rose-500" />
                      ) : (
                        <Bell className="w-4 h-4" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider ${
                            isOtc
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {badgeLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => dismissToast(toast.id)}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          aria-label="Dismiss alert"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-2">
                        {toast.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug">
                        {toast.message}
                      </p>
                      <div className="pt-1.5 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          {toast.referenceCode && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                              {toast.referenceCode}
                            </span>
                          )}
                          {toast.amount && toast.currency && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                              {toast.amount} {toast.currency}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleNotificationClick(toast)}
                          className="ml-auto px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shadow-sm cursor-pointer transition-colors"
                        >
                          {toast.actionLabel} →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};
