'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api, getApiBaseUrl, ADMIN_API_PREFIX } from '../../../lib/api';
import PaginationControls from '../../../components/PaginationControls';
import {
  Radio,
  Pause,
  Play,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  ExternalLink,
  Copy,
  Check,
  Activity,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Layers,
  X,
  Download,
  Filter,
  Loader2,
  Eye,
} from 'lucide-react';

export interface AdminTxEvent {
  id: string;
  referenceCode: string;
  userId: string | null;
  userEmail: string;
  userName: string;
  category: string;
  action: string;
  asset: string;
  amount: string;
  counterAsset: string | null;
  counterAmount: string | null;
  fiatValueUsd: string;
  feeAmount: string | null;
  feeCurrency: string | null;
  status: string;
  paymentStatus: string;
  lifecycleStage: string;
  balanceBefore: string | null;
  balanceAfter: string | null;
  balanceDelta: string | null;
  txHash: string | null;
  paymentMethod: string | null;
  edgeCaseFlag: string;
  summary: string;
  metadata: Record<string, any> | null;
  createdAt: string;
}

export interface LiveTxSummary {
  totalAll: number;
  last24hCount: number;
  volumeUsd24h: string;
  pendingCount: number;
  processingCount: number;
  completedCount: number;
  flaggedCount: number;
}

export type StreamConnectionState = 'CONNECTING' | 'LIVE' | 'RECONNECTING' | 'PAUSED' | 'OFFLINE';

/**
 * Shared authenticated SSE hook using fetch() + ReadableStream so the Admin JWT
 * stays strictly inside the Authorization header (never exposed in URL query strings).
 */
export function useAdminLiveTxStream(options: {
  enabled: boolean;
  paused?: boolean;
  onEvent: (event: AdminTxEvent) => void;
}) {
  const { enabled, paused = false, onEvent } = options;
  const [connectionState, setConnectionState] = useState<StreamConnectionState>(
    paused ? 'PAUSED' : 'CONNECTING'
  );
  const [lastHeartbeat, setLastHeartbeat] = useState<string | null>(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled) {
      setConnectionState('OFFLINE');
      return;
    }
    if (paused) {
      setConnectionState('PAUSED');
      return;
    }

    let cancelled = false;
    let retryDelayMs = 1500;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let currentAbort: AbortController | null = null;

    const connect = async () => {
      if (cancelled) return;
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('avora_token') || localStorage.getItem('nexis_token')
          : null;
      if (!token) {
        setConnectionState('OFFLINE');
        return;
      }

      setConnectionState((prev) => (prev === 'LIVE' ? 'LIVE' : 'CONNECTING'));
      currentAbort = new AbortController();

      try {
        const baseUrl = getApiBaseUrl().replace(/\/+$/, '');
        const response = await fetch(`${baseUrl}${ADMIN_API_PREFIX}/live-transactions/stream`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
            'Cache-Control': 'no-cache',
            'X-Admin-Console': '1',
          },
          signal: currentAbort.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`Stream HTTP ${response.status}`);
        }

        setConnectionState('LIVE');
        retryDelayMs = 1500;

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let currentEventName = 'message';
        let currentDataLines: string[] = [];

        const dispatchFrame = () => {
          if (currentDataLines.length === 0) {
            currentEventName = 'message';
            return;
          }
          const rawData = currentDataLines.join('\n').trim();
          const evName = currentEventName;
          currentEventName = 'message';
          currentDataLines = [];

          if (!rawData) return;
          try {
            const parsed = JSON.parse(rawData);
            if (evName === 'tx_event' && parsed?.id) {
              setLastHeartbeat(new Date().toISOString());
              onEventRef.current(parsed as AdminTxEvent);
            } else if (evName === 'connected') {
              setConnectionState('LIVE');
              setLastHeartbeat(parsed?.timestamp || new Date().toISOString());
            }
          } catch {
            // ignore non-JSON frames
          }
        };

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (line === '') {
              dispatchFrame();
            } else if (line.startsWith(':')) {
              // SSE comment heartbeat
              setLastHeartbeat(new Date().toISOString());
            } else if (line.startsWith('event:')) {
              currentEventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              currentDataLines.push(line.slice(5).trim());
            }
          }
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
      }

      if (!cancelled) {
        setConnectionState('RECONNECTING');
        reconnectTimer = setTimeout(() => {
          retryDelayMs = Math.min(retryDelayMs * 1.8, 12000);
          connect();
        }, retryDelayMs);
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (currentAbort) currentAbort.abort();
    };
  }, [enabled, paused]);

  return { connectionState, lastHeartbeat };
}

export function formatTxAmount(val: string | number | null | undefined, asset?: string): string {
  if (val === null || val === undefined || val === '') return '0';
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  const upper = String(asset || '').toUpperCase();
  const isCrypto = ['BTC', 'ETH', 'BNB', 'SOL', 'LTC', 'AVAX'].includes(upper);
  if (isCrypto) {
    return num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    });
  }
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatUsdValue(val: string | number | null | undefined): string {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatShortTimestamp(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { date: '—', time: '' };
  return {
    date: d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }),
  };
}

export function getStatusBadgeStyle(status: string): string {
  switch (String(status || '').toUpperCase()) {
    case 'COMPLETED':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'PROCESSING':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
    case 'PENDING':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'PARTIAL':
      return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
    case 'DUPLICATE':
      return 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40';
    case 'FAILED':
    case 'REJECTED':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'CANCELLED':
    case 'EXPIRED':
      return 'bg-slate-700/60 text-slate-300 border-slate-600/60';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
}

export function getActionBadgeStyle(action: string): string {
  switch (String(action || '').toUpperCase()) {
    case 'BUY':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    case 'SELL':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'SWAP':
      return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40';
    case 'DEPOSIT':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
    case 'WITHDRAWAL':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'INVEST':
      return 'bg-violet-500/20 text-violet-300 border-violet-500/40';
    case 'REDEMPTION':
      return 'bg-teal-500/20 text-teal-300 border-teal-500/40';
    case 'TRANSFER':
      return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
}

export function getEdgeCaseBadgeStyle(flag: string): string {
  switch (String(flag || '').toUpperCase()) {
    case 'FAILED':
    case 'BLOCKED':
    case 'HIGH_RISK':
      return 'bg-rose-500/25 text-rose-200 border-rose-500/50';
    case 'DUPLICATE':
      return 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-500/50';
    case 'PARTIAL':
      return 'bg-orange-500/25 text-orange-200 border-orange-500/50';
    case 'CANCELLED':
    case 'REJECTED':
      return 'bg-slate-700/70 text-slate-200 border-slate-500/50';
    case 'PENDING':
      return 'bg-amber-500/20 text-amber-200 border-amber-500/40';
    default:
      return '';
  }
}

export interface AdminLiveActivityTabProps {
  pendingWithdrawalsCount?: number;
  onViewPendingWithdrawals?: () => void;
}

export default function AdminLiveActivityTab({
  pendingWithdrawalsCount = 0,
  onViewPendingWithdrawals,
}: AdminLiveActivityTabProps = {}) {
  const [events, setEvents] = useState<AdminTxEvent[]>([]);
  const [summary, setSummary] = useState<LiveTxSummary>({
    totalAll: 0,
    last24hCount: 0,
    volumeUsd24h: '0.00',
    pendingCount: 0,
    processingCount: 0,
    completedCount: 0,
    flaggedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalItems, setTotalItems] = useState(0);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [assetFilter, setAssetFilter] = useState('ALL');
  const [edgeCasesOnly, setEdgeCasesOnly] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Stream controls & live pulse tracking
  const [paused, setPaused] = useState(false);
  const [newEventIds, setNewEventIds] = useState<Record<string, boolean>>({});
  const [liveCountSinceLoad, setLiveCountSinceLoad] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Lifecycle Timeline Modal
  const [timelineRef, setTimelineRef] = useState<string | null>(null);
  const [timelineEvents, setTimelineEvents] = useState<AdminTxEvent[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchSnapshot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, any> = {
        page,
        limit,
      };
      if (actionFilter !== 'ALL') params.action = actionFilter;
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (categoryFilter !== 'ALL') params.category = categoryFilter;
      if (assetFilter !== 'ALL') params.asset = assetFilter;
      if (edgeCasesOnly) params.edgeCasesOnly = 'true';
      if (searchQuery) params.search = searchQuery;

      const res = await api.get('/admin/live-transactions', { params });
      if (res.data?.success) {
        const items = Array.isArray(res.data.data)
          ? res.data.data
          : Array.isArray(res.data.data?.items)
          ? res.data.data.items
          : [];
        const total =
          typeof res.data.meta?.total === 'number'
            ? res.data.meta.total
            : typeof res.data.data?.total === 'number'
            ? res.data.data.total
            : items.length;
        const sum = res.data.summary || res.data.data?.summary || null;
        setEvents(items);
        setTotalItems(total);
        if (sum) {
          setSummary(sum);
        }
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load live transaction feed');
    } finally {
      setLoading(false);
    }
  }, [page, limit, actionFilter, statusFilter, categoryFilter, assetFilter, edgeCasesOnly, searchQuery]);

  useEffect(() => {
    fetchSnapshot();
  }, [fetchSnapshot]);

  // Filter matcher for incoming real-time SSE events
  const matchesActiveFilters = useCallback(
    (ev: AdminTxEvent): boolean => {
      if (actionFilter !== 'ALL' && ev.action !== actionFilter) return false;
      if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
      if (assetFilter !== 'ALL' && ev.asset !== assetFilter && ev.counterAsset !== assetFilter) return false;
      if (edgeCasesOnly) {
        const isFlagged =
          ev.edgeCaseFlag !== 'NONE' ||
          ['FAILED', 'REJECTED', 'CANCELLED', 'PARTIAL', 'DUPLICATE', 'PENDING', 'EXPIRED'].includes(ev.status);
        if (!isFlagged) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const hay = `${ev.referenceCode} ${ev.userEmail} ${ev.userName} ${ev.asset} ${ev.counterAsset || ''} ${ev.txHash || ''} ${ev.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [actionFilter, statusFilter, categoryFilter, assetFilter, edgeCasesOnly, searchQuery]
  );

  const handleIncomingLiveEvent = useCallback(
    (ev: AdminTxEvent) => {
      setLiveCountSinceLoad((c) => c + 1);

      // Update top summary KPIs immediately in real time
      setSummary((prev) => {
        const nextVol =
          ev.status === 'COMPLETED'
            ? (Number(prev.volumeUsd24h || 0) + Number(ev.fiatValueUsd || 0)).toFixed(2)
            : prev.volumeUsd24h;
        const isFlagged = ['FAILED', 'REJECTED', 'CANCELLED', 'PARTIAL', 'DUPLICATE', 'EXPIRED'].includes(ev.status);
        return {
          totalAll: prev.totalAll + 1,
          last24hCount: prev.last24hCount + 1,
          volumeUsd24h: nextVol,
          pendingCount: prev.pendingCount + (ev.status === 'PENDING' ? 1 : 0),
          processingCount: prev.processingCount + (ev.status === 'PROCESSING' ? 1 : 0),
          completedCount: prev.completedCount + (ev.status === 'COMPLETED' ? 1 : 0),
          flaggedCount: prev.flaggedCount + (isFlagged ? 1 : 0),
        };
      });

      // If timeline modal is open for this reference, append live stage!
      setTimelineEvents((prev) => {
        if (!timelineRef) return prev;
        if (ev.referenceCode !== timelineRef && ev.txHash !== timelineRef) return prev;
        if (prev.some((p) => p.id === ev.id)) return prev;
        return [...prev, ev];
      });

      if (!matchesActiveFilters(ev)) return;

      // Only prepend on page 1 so we don't disrupt pagination browsing on older pages
      if (page === 1) {
        setEvents((prev) => {
          if (prev.some((item) => item.id === ev.id)) return prev;
          return [ev, ...prev].slice(0, limit);
        });
        setTotalItems((t) => t + 1);

        // Flash row highlight for 5 seconds
        setNewEventIds((prev) => ({ ...prev, [ev.id]: true }));
        setTimeout(() => {
          setNewEventIds((prev) => {
            const next = { ...prev };
            delete next[ev.id];
            return next;
          });
        }, 5000);
      }
    },
    [matchesActiveFilters, page, limit, timelineRef]
  );

  const { connectionState, lastHeartbeat } = useAdminLiveTxStream({
    enabled: true,
    paused,
    onEvent: handleIncomingLiveEvent,
  });

  const openTimeline = async (refCode: string) => {
    setTimelineRef(refCode);
    setTimelineLoading(true);
    setTimelineEvents([]);
    try {
      const res = await api.get(`/admin/live-transactions/${encodeURIComponent(refCode)}/timeline`);
      if (res.data?.success) {
        const tl = Array.isArray(res.data.data)
          ? res.data.data
          : Array.isArray(res.data.data?.events)
          ? res.data.data.events
          : [];
        setTimelineEvents(tl);
      }
    } catch {
      setTimelineEvents([]);
    } finally {
      setTimelineLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleExportCsv = () => {
    const headers = [
      'Timestamp',
      'Reference',
      'User Name',
      'User Email',
      'Action',
      'Category',
      'Asset',
      'Amount',
      'Counter Asset',
      'Counter Amount',
      'USD Value',
      'Fee',
      'Status',
      'Payment Status',
      'Lifecycle Stage',
      'Balance Delta',
      'TX Hash',
      'Edge Case',
      'Summary',
    ];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = events.map((ev) => [
      ev.createdAt,
      ev.referenceCode,
      ev.userName,
      ev.userEmail,
      ev.action,
      ev.category,
      ev.asset,
      ev.amount,
      ev.counterAsset || '',
      ev.counterAmount || '',
      ev.fiatValueUsd,
      ev.feeAmount ? `${ev.feeAmount} ${ev.feeCurrency || ''}` : '',
      ev.status,
      ev.paymentStatus,
      ev.lifecycleStage,
      ev.balanceDelta || '',
      ev.txHash || '',
      ev.edgeCaseFlag,
      ev.summary,
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `avora-live-transactions-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setActionFilter('ALL');
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setAssetFilter('ALL');
    setEdgeCasesOnly(false);
    setSearchInput('');
    setSearchQuery('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Top Live Stream Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {connectionState === 'LIVE' ? (
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider font-mono">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                LIVE • Real-Time Stream Connected
              </span>
            ) : connectionState === 'PAUSED' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-black uppercase tracking-wider font-mono">
                <Pause className="w-3 h-3 text-amber-400" />
                Stream Paused
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-black uppercase tracking-wider font-mono">
                <Loader2 className="w-3 h-3 animate-spin" />
                {connectionState === 'RECONNECTING' ? 'Reconnecting Stream...' : 'Connecting Stream...'}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-[10px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Authoritative Backend DB Feed
            </span>
            {liveCountSinceLoad > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black font-mono">
                +{liveCountSinceLoad} pushed live
              </span>
            )}
          </div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Radio className="w-5 h-5 text-emerald-400" />
            <span>Real-Time Platform Transaction Monitor</span>
          </h2>
          <p className="text-xs text-slate-400 max-w-3xl">
            Instant end-to-end visibility across every Buy, Sell, Swap, Deposit, Approved/Settled Withdrawal, P2P, OTC, Fixed Deposit, and Startup Investment event — streamed directly from verified backend ledger state without page refresh. Unreviewed withdrawal requests wait in Alerts &amp; Pending Queue until Admin approves them.
          </p>
          {pendingWithdrawalsCount > 0 && onViewPendingWithdrawals && (
            <button
              type="button"
              onClick={onViewPendingWithdrawals}
              className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-bold transition-colors cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {pendingWithdrawalsCount} withdrawal request{pendingWithdrawalsCount === 1 ? '' : 's'} awaiting Admin review in Alerts &amp; Pending Queue →
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
              paused
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{paused ? 'Resume Live' : 'Pause Stream'}</span>
          </button>

          <button
            type="button"
            onClick={() => fetchSnapshot()}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync Snapshot</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={events.length === 0}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Live 24h KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Events (24h)</p>
          <p className="text-2xl font-black text-white font-mono">{summary.last24hCount.toLocaleString()}</p>
          <p className="text-[10px] text-slate-500">{summary.totalAll.toLocaleString()} total logged</p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 font-mono">24h Settled Vol</p>
          <p className="text-2xl font-black text-emerald-300 font-mono">{formatUsdValue(summary.volumeUsd24h)}</p>
          <p className="text-[10px] text-slate-500">Completed USD equiv.</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setStatusFilter(statusFilter === 'COMPLETED' ? 'ALL' : 'COMPLETED');
            setEdgeCasesOnly(false);
            setPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
            statusFilter === 'COMPLETED'
              ? 'bg-emerald-950/35 border-emerald-500/60'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700'
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 font-mono">Completed</p>
          <p className="text-2xl font-black text-white font-mono">{summary.completedCount.toLocaleString()}</p>
          <p className="text-[10px] text-slate-500">Click to filter</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter(statusFilter === 'PENDING' ? 'ALL' : 'PENDING');
            setEdgeCasesOnly(false);
            setPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
            statusFilter === 'PENDING'
              ? 'bg-amber-950/35 border-amber-500/60'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700'
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400 font-mono">Pending / Active</p>
          <p className="text-2xl font-black text-amber-300 font-mono">
            {(summary.pendingCount + summary.processingCount).toLocaleString()}
          </p>
          <p className="text-[10px] text-slate-500">
            {summary.pendingCount} pending • {summary.processingCount} processing
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setEdgeCasesOnly((v) => !v);
            setStatusFilter('ALL');
            setPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
            edgeCasesOnly
              ? 'bg-rose-950/40 border-rose-500/60'
              : summary.flaggedCount > 0
              ? 'bg-rose-950/20 border-rose-500/35 hover:border-rose-400'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700'
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400 font-mono flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            <span>Edge Cases / Flagged</span>
          </p>
          <p className="text-2xl font-black text-rose-300 font-mono">{summary.flaggedCount.toLocaleString()}</p>
          <p className="text-[10px] text-slate-400">Failed • Partial • Duplicate • Cancelled</p>
        </button>
      </div>

      {/* Filters & Search Bar */}
      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[230px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search user, email, reference ID, TX hash, or asset..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Actions</option>
            <option value="BUY">Buy</option>
            <option value="SELL">Sell</option>
            <option value="SWAP">Swap</option>
            <option value="DEPOSIT">Deposit</option>
            <option value="WITHDRAWAL">Withdrawal</option>
            <option value="TRANSFER">Transfer</option>
            <option value="INVEST">Invest</option>
            <option value="REDEMPTION">Redemption</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="PROCESSING">Processing</option>
            <option value="COMPLETED">Completed</option>
            <option value="FAILED">Failed</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="PARTIAL">Partial / Underpaid</option>
            <option value="DUPLICATE">Duplicate TX</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Modules</option>
            <option value="CRYPTO_BUY">Crypto Buy</option>
            <option value="CRYPTO_SELL">Crypto Sell</option>
            <option value="EXCHANGE_SWAP">Exchange Swap</option>
            <option value="DEPOSIT">Deposits</option>
            <option value="WITHDRAWAL">Withdrawals</option>
            <option value="P2P">P2P Escrow</option>
            <option value="OTC">OTC Desk</option>
            <option value="FIXED_DEPOSIT">Fixed Deposits</option>
            <option value="STARTUP_INVESTMENT">Startup Equity</option>
          </select>

          <select
            value={assetFilter}
            onChange={(e) => {
              setAssetFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Assets</option>
            <option value="BTC">BTC</option>
            <option value="ETH">ETH</option>
            <option value="USDT">USDT</option>
            <option value="BNB">BNB</option>
            <option value="USD">USD</option>
            <option value="INR">INR</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
            <option value="AED">AED</option>
            <option value="AVR">AVR</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setEdgeCasesOnly((v) => !v);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
              edgeCasesOnly
                ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-rose-500/50'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Edge Cases Only</span>
          </button>

          {(actionFilter !== 'ALL' ||
            statusFilter !== 'ALL' ||
            categoryFilter !== 'ALL' ||
            assetFilter !== 'ALL' ||
            edgeCasesOnly ||
            searchQuery) && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            Showing <strong className="text-slate-200">{events.length}</strong> of{' '}
            <strong className="text-slate-200">{totalItems.toLocaleString()}</strong> matching transaction events
          </span>
          {lastHeartbeat && (
            <span className="font-mono text-[10px] text-slate-500">
              Stream heartbeat: {new Date(lastHeartbeat).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-500/40 text-rose-300 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => fetchSnapshot()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Live Transaction Stream Table */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/80 text-[10px] font-black uppercase tracking-wider text-slate-400 font-mono">
                <th className="py-3.5 px-4">Timestamp &amp; Ref</th>
                <th className="py-3.5 px-4">Initiating User</th>
                <th className="py-3.5 px-4">Action / Module</th>
                <th className="py-3.5 px-4">Asset &amp; Value</th>
                <th className="py-3.5 px-4">Status &amp; Payment Lifecycle</th>
                <th className="py-3.5 px-4">Wallet Impact &amp; Fees</th>
                <th className="py-3.5 px-4">TX Hash / Trail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {loading && events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-400" />
                    Loading authoritative transaction stream...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Activity className="w-6 h-6 mx-auto mb-2 text-slate-600" />
                    No transactions match the current filters.
                  </td>
                </tr>
              ) : (
                events.map((ev) => {
                  const ts = formatShortTimestamp(ev.createdAt);
                  const isNewlyStreamed = Boolean(newEventIds[ev.id]);
                  const hasBscHash = ev.txHash && /^0x[0-9a-fA-F]{40,}$/.test(ev.txHash);
                  const hasEdgeAlert = ev.edgeCaseFlag && ev.edgeCaseFlag !== 'NONE';
                  return (
                    <tr
                      key={ev.id}
                      className={`transition-colors align-top ${
                        isNewlyStreamed
                          ? 'bg-emerald-500/15 hover:bg-emerald-500/20'
                          : hasEdgeAlert && ['FAILED', 'DUPLICATE', 'PARTIAL', 'HIGH_RISK', 'BLOCKED'].includes(ev.edgeCaseFlag)
                          ? 'bg-rose-950/15 hover:bg-rose-950/25'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Timestamp & Reference */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-[11px] font-bold text-slate-200">{ts.time}</div>
                        <div className="text-[10px] text-slate-500">{ts.date}</div>
                        <div className="mt-1 flex items-center gap-1">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-sky-300">
                            {ev.referenceCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(ev.id + '-ref', ev.referenceCode)}
                            className="text-slate-500 hover:text-white cursor-pointer"
                            title="Copy Reference ID"
                          >
                            {copiedId === ev.id + '-ref' ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        {ev.paymentMethod && (
                          <div className="mt-1 text-[10px] text-slate-400 font-mono truncate max-w-[160px]">
                            {ev.paymentMethod}
                          </div>
                        )}
                      </td>

                      {/* User */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-white truncate max-w-[170px]">{ev.userName}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[170px]">{ev.userEmail}</div>
                        {ev.userId && (
                          <div className="text-[9px] font-mono text-slate-600 mt-0.5">
                            UID: {ev.userId.slice(0, 12)}…
                          </div>
                        )}
                      </td>

                      {/* Action & Category */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase font-mono ${getActionBadgeStyle(
                            ev.action
                          )}`}
                        >
                          {ev.action === 'BUY' || ev.action === 'DEPOSIT' ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : ev.action === 'SELL' || ev.action === 'WITHDRAWAL' ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowLeftRight className="w-3 h-3" />
                          )}
                          {ev.action}
                        </span>
                        <div className="mt-1 text-[10px] font-semibold text-slate-400 font-mono">
                          {ev.category.replace(/_/g, ' ')}
                        </div>
                        {isNewlyStreamed && (
                          <span className="mt-1 inline-block px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 text-[9px] font-black uppercase animate-pulse">
                            NEW LIVE
                          </span>
                        )}
                      </td>

                      {/* Asset & Value */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-black text-white text-xs">
                          {formatTxAmount(ev.amount, ev.asset)}{' '}
                          <span className="text-emerald-400">{ev.asset}</span>
                        </div>
                        {ev.counterAsset && ev.counterAmount && (
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                            ↔ {formatTxAmount(ev.counterAmount, ev.counterAsset)} {ev.counterAsset}
                          </div>
                        )}
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                          ≈ <span className="text-slate-200 font-bold">{formatUsdValue(ev.fiatValueUsd)}</span> USD
                        </div>
                      </td>

                      {/* Status & Payment Lifecycle */}
                      <td className="py-3.5 px-4 max-w-[260px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase font-mono ${getStatusBadgeStyle(
                              ev.status
                            )}`}
                          >
                            {ev.status === 'COMPLETED' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : ev.status === 'PENDING' || ev.status === 'PROCESSING' ? (
                              <Clock className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            {ev.status}
                          </span>
                          {ev.paymentStatus && ev.paymentStatus !== ev.status && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[9px] font-mono font-bold">
                              {ev.paymentStatus}
                            </span>
                          )}
                          {hasEdgeAlert && ev.edgeCaseFlag !== 'PENDING' && (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase font-mono ${getEdgeCaseBadgeStyle(
                                ev.edgeCaseFlag
                              )}`}
                            >
                              ⚑ {ev.edgeCaseFlag}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-slate-200 leading-snug">
                          {ev.lifecycleStage}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400 leading-snug line-clamp-2" title={ev.summary}>
                          {ev.summary}
                        </div>
                      </td>

                      {/* Wallet Impact & Fees */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {ev.balanceDelta ? (
                          <div
                            className={`font-mono text-[11px] font-bold ${
                              ev.balanceDelta.startsWith('+')
                                ? 'text-emerald-400'
                                : ev.balanceDelta.startsWith('-')
                                ? 'text-rose-300'
                                : 'text-sky-300'
                            }`}
                          >
                            {ev.balanceDelta}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-500">No balance change</div>
                        )}
                        {(ev.balanceBefore || ev.balanceAfter) && (
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                            {ev.balanceBefore ? formatTxAmount(ev.balanceBefore, ev.asset) : '—'} →{' '}
                            <span className="text-slate-200">
                              {ev.balanceAfter ? formatTxAmount(ev.balanceAfter, ev.asset) : '—'}
                            </span>
                          </div>
                        )}
                        {ev.feeAmount && Number(ev.feeAmount) > 0 && (
                          <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] font-bold">
                            Fee: {formatTxAmount(ev.feeAmount, ev.feeCurrency || ev.asset)}{' '}
                            {ev.feeCurrency || ev.asset}
                          </div>
                        )}
                      </td>

                      {/* TX Hash & Lifecycle Timeline */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1.5">
                          {ev.txHash ? (
                            hasBscHash ? (
                              <a
                                href={`https://bscscan.com/tx/${ev.txHash}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 hover:text-indigo-200 font-mono text-[10px] font-bold"
                                title={ev.txHash}
                              >
                                <span>
                                  {ev.txHash.slice(0, 8)}…{ev.txHash.slice(-6)}
                                </span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleCopy(ev.id + '-tx', ev.txHash!)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-mono text-[10px] cursor-pointer"
                                title={ev.txHash}
                              >
                                <span className="truncate max-w-[110px]">{ev.txHash}</span>
                                {copiedId === ev.id + '-tx' ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )
                          ) : (
                            <span className="text-[10px] text-slate-600 font-mono">Internal Ledger</span>
                          )}

                          <button
                            type="button"
                            onClick={() => openTimeline(ev.referenceCode)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            <Layers className="w-3 h-3 text-emerald-400" />
                            <span>Lifecycle</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server-Side Pagination */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60">
          <PaginationControls
            currentPage={page}
            totalItems={totalItems}
            pageSize={limit}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(s) => {
              setLimit(s);
              setPage(1);
            }}
            pageSizeOptions={[15, 25, 50]}
            itemLabel="transaction events"
            theme="dark"
          />
        </div>
      </div>

      {/* Transaction Lifecycle Timeline Modal */}
      {timelineRef && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTimelineRef(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-emerald-400 font-mono">
                  <Layers className="w-4 h-4" />
                  <span>Authoritative Transaction Lifecycle</span>
                </div>
                <h3 className="text-lg font-black text-white font-mono mt-1">{timelineRef}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Chronological audit progression recorded directly by backend services &amp; ledger state.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTimelineRef(null)}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {timelineLoading ? (
              <div className="py-10 text-center text-slate-400 text-xs">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-400" />
                Loading full lifecycle timeline...
              </div>
            ) : timelineEvents.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No lifecycle events found for reference <code className="text-white">{timelineRef}</code>.
              </div>
            ) : (
              <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
                {timelineEvents.map((step, idx) => {
                  const st = formatShortTimestamp(step.createdAt);
                  return (
                    <div
                      key={step.id}
                      className="relative p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2"
                    >
                      <span
                        className={`absolute -left-[22px] top-4 w-3.5 h-3.5 rounded-full border-2 border-slate-950 ${
                          step.status === 'COMPLETED'
                            ? 'bg-emerald-500'
                            : step.status === 'FAILED' || step.status === 'REJECTED' || step.status === 'DUPLICATE'
                            ? 'bg-rose-500'
                            : step.status === 'PARTIAL'
                            ? 'bg-orange-500'
                            : 'bg-sky-500'
                        }`}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black font-mono text-slate-500">#{idx + 1}</span>
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase font-mono ${getStatusBadgeStyle(
                              step.status
                            )}`}
                          >
                            {step.status}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{step.paymentStatus}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">
                          {st.date} • {st.time}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-white">{step.lifecycleStage}</div>
                      <p className="text-xs text-slate-300 leading-relaxed">{step.summary}</p>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                        <div>
                          <span className="text-slate-500 block text-[10px]">Amount / Value</span>
                          <span className="font-mono font-bold text-white">
                            {formatTxAmount(step.amount, step.asset)} {step.asset} ({formatUsdValue(step.fiatValueUsd)})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">Wallet Impact</span>
                          <span className="font-mono text-emerald-300">{step.balanceDelta || '—'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">Fees</span>
                          <span className="font-mono text-amber-300">
                            {step.feeAmount && Number(step.feeAmount) > 0
                              ? `${formatTxAmount(step.feeAmount, step.feeCurrency || step.asset)} ${
                                  step.feeCurrency || step.asset
                                }`
                              : 'None'}
                          </span>
                        </div>
                      </div>

                      {step.txHash && (
                        <div className="pt-1 text-[10px] font-mono text-slate-400 break-all">
                          TX / Ref:{' '}
                          {/^0x[0-9a-fA-F]{40,}$/.test(step.txHash) ? (
                            <a
                              href={`https://bscscan.com/tx/${step.txHash}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-400 hover:underline"
                            >
                              {step.txHash}
                            </a>
                          ) : (
                            <span className="text-slate-200">{step.txHash}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Compact Live Platform Activity Widget embedded directly inside AdminOverviewTab
 * so Admin immediately sees live Buy/Sell/Deposit/Withdrawal activity without changing tabs or refreshing.
 */
export function AdminOverviewLiveFeedWidget({ onOpenFullMonitor }: { onOpenFullMonitor: () => void }) {
  const [recentEvents, setRecentEvents] = useState<AdminTxEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [flashIds, setFlashIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let mounted = true;
    api
      .get('/admin/live-transactions', { params: { page: 1, limit: 8 } })
      .then((res) => {
        if (mounted && res.data?.success) {
          const items = Array.isArray(res.data.data)
            ? res.data.data
            : Array.isArray(res.data.data?.items)
            ? res.data.data.items
            : [];
          setRecentEvents(items);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleEvent = useCallback((ev: AdminTxEvent) => {
    setRecentEvents((prev) => {
      if (prev.some((x) => x.id === ev.id)) return prev;
      return [ev, ...prev].slice(0, 8);
    });
    setFlashIds((prev) => ({ ...prev, [ev.id]: true }));
    setTimeout(() => {
      setFlashIds((prev) => {
        const next = { ...prev };
        delete next[ev.id];
        return next;
      });
    }, 5000);
  }, []);

  const { connectionState } = useAdminLiveTxStream({
    enabled: true,
    onEvent: handleEvent,
  });

  return (
    <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  connectionState === 'LIVE' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              ></span>
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  connectionState === 'LIVE' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              ></span>
            </span>
            <span className="text-[10px] font-black uppercase tracking-wider font-mono text-emerald-400">
              {connectionState === 'LIVE' ? 'LIVE SSE STREAM • REAL-TIME ACTIVITY' : 'CONNECTING LIVE STREAM...'}
            </span>
          </div>
          <h3 className="text-base font-black text-white mt-0.5">
            Real-Time Platform Transactions (Buy / Sell / Deposits / Settlements)
          </h3>
        </div>

        <button
          type="button"
          onClick={onOpenFullMonitor}
          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Open Full Live Monitor →</span>
        </button>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-slate-400">Loading real-time activity feed...</div>
      ) : recentEvents.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500">
          Waiting for platform transactions — every Buy, Sell, Deposit, or Withdrawal will stream here live.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {recentEvents.map((ev) => {
            const ts = formatShortTimestamp(ev.createdAt);
            const isNew = Boolean(flashIds[ev.id]);
            return (
              <div
                key={ev.id}
                className={`p-3 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                  isNew
                    ? 'bg-emerald-500/15 border-emerald-500/50'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase font-mono ${getActionBadgeStyle(
                        ev.action
                      )}`}
                    >
                      {ev.action}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase font-mono ${getStatusBadgeStyle(
                        ev.status
                      )}`}
                    >
                      {ev.status}
                    </span>
                    <span className="font-mono text-[10px] text-sky-300 truncate">{ev.referenceCode}</span>
                  </div>
                  <p className="text-xs font-bold text-white truncate">
                    {ev.userName}{' '}
                    <span className="font-normal text-slate-400 text-[11px]">({ev.userEmail})</span>
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">{ev.lifecycleStage}</p>
                </div>

                <div className="text-right whitespace-nowrap shrink-0">
                  <div className="font-mono text-xs font-black text-white">
                    {formatTxAmount(ev.amount, ev.asset)}{' '}
                    <span className="text-emerald-400">{ev.asset}</span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">{formatUsdValue(ev.fiatValueUsd)}</div>
                  <div className="font-mono text-[9px] text-slate-500 mt-0.5">{ts.time}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
