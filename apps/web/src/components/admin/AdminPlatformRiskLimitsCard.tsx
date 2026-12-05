'use client';

import React, { useState, useEffect } from 'react';
import { ShieldCheck, Save, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { api, extractErrorMessage } from '../../lib/api';

interface AdminPlatformRiskLimitsCardProps {
  channel: 'OTC' | 'P2P';
  admin2FaCode?: string;
  onFeedback?: (feedback: { text: string; type: 'success' | 'error' } | null) => void;
}

export default function AdminPlatformRiskLimitsCard({
  channel,
  admin2FaCode,
  onFeedback,
}: AdminPlatformRiskLimitsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localMsg, setLocalMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // OTC fields
  const [otcEnabled, setOtcEnabled] = useState(true);
  const [otcMinPerTx, setOtcMinPerTx] = useState('10');
  const [otcMaxPerTx, setOtcMaxPerTx] = useState('250000');
  const [otcMaxDaily, setOtcMaxDaily] = useState('1000000');
  const [otcAllowWalkIn, setOtcAllowWalkIn] = useState(true);
  const [otcRequireOpen, setOtcRequireOpen] = useState(false);

  // P2P fields
  const [p2pEnabled, setP2pEnabled] = useState(true);
  const [p2pMinOrder, setP2pMinOrder] = useState('10');
  const [p2pMaxOrder, setP2pMaxOrder] = useState('50000');
  const [p2pMaxOffers, setP2pMaxOffers] = useState('20');
  const [p2pMaxDaily, setP2pMaxDaily] = useState('200000');

  const endpoint = channel === 'OTC' ? '/admin/risk-limits/otc' : '/admin/risk-limits/p2p';

  const fetchLimits = async () => {
    setLoading(true);
    try {
      const res = await api.get(endpoint);
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        if (channel === 'OTC') {
          setOtcEnabled(Boolean(d.enabled));
          setOtcMinPerTx(String(d.minPerTxUsdt ?? 10));
          setOtcMaxPerTx(String(d.maxPerTxUsdt ?? 250000));
          setOtcMaxDaily(String(d.maxDailyVolumePerDeskUsdt ?? 1000000));
          setOtcAllowWalkIn(d.allowWalkInOnChainBep20 !== false);
          setOtcRequireOpen(Boolean(d.requireDeskOnlineForCounterOrders));
        } else {
          setP2pEnabled(Boolean(d.enabled));
          setP2pMinOrder(String(d.minOrderUsdt ?? 10));
          setP2pMaxOrder(String(d.maxOrderUsdt ?? 50000));
          setP2pMaxOffers(String(d.maxActiveOffersPerMerchant ?? 20));
          setP2pMaxDaily(String(d.maxDailyVolumePerMerchantUsdt ?? 200000));
        }
      }
    } catch {
      // keep defaults
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLimits();
  }, [channel]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setLocalMsg(null);
    try {
      const payload =
        channel === 'OTC'
          ? {
              enabled: otcEnabled,
              minPerTxUsdt: parseFloat(otcMinPerTx),
              maxPerTxUsdt: parseFloat(otcMaxPerTx),
              maxDailyVolumePerDeskUsdt: parseFloat(otcMaxDaily),
              allowWalkInOnChainBep20: otcAllowWalkIn,
              requireDeskOnlineForCounterOrders: otcRequireOpen,
              ...(admin2FaCode ? { admin2FaCode } : {}),
            }
          : {
              enabled: p2pEnabled,
              minOrderUsdt: parseFloat(p2pMinOrder),
              maxOrderUsdt: parseFloat(p2pMaxOrder),
              maxActiveOffersPerMerchant: parseInt(p2pMaxOffers, 10),
              maxDailyVolumePerMerchantUsdt: parseFloat(p2pMaxDaily),
              ...(admin2FaCode ? { admin2FaCode } : {}),
            };
      const res = await api.post(endpoint, payload, {
        headers: admin2FaCode ? { 'x-admin-2fa': admin2FaCode } : undefined,
      });
      if (res.data?.success) {
        const msg =
          res.data.message ||
          `Independent ${channel} platform risk limits saved (other channel untouched).`;
        setLocalMsg({ type: 'success', text: msg });
        onFeedback?.({ type: 'success', text: msg });
      }
    } catch (err: any) {
      const msg = extractErrorMessage(err, `Failed to update ${channel} platform risk limits.`);
      setLocalMsg({ type: 'error', text: msg });
      onFeedback?.({ type: 'error', text: msg });
    } finally {
      setSaving(false);
    }
  };

  const isOtc = channel === 'OTC';

  return (
    <div
      className={`rounded-2xl border p-4 text-xs transition-all ${
        isOtc
          ? 'bg-emerald-950/25 border-emerald-500/30'
          : 'bg-indigo-950/25 border-indigo-500/30'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className={`w-4 h-4 shrink-0 ${isOtc ? 'text-emerald-400' : 'text-indigo-400'}`} />
          <div className="min-w-0">
            <div className="font-extrabold text-white flex flex-wrap items-center gap-2">
              <span>
                {isOtc
                  ? 'Independent Platform OTC Counter Risk Limits'
                  : 'Independent Platform P2P Marketplace Risk Limits'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  isOtc
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                }`}
              >
                {isOtc ? 'Isolated from P2P' : 'Isolated from OTC'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isOtc
                ? `Platform guardrails for Physical OTC Counters only (Min ${otcMinPerTx} – Max ${Number(otcMaxPerTx).toLocaleString()} USDT | Daily Cap ${Number(otcMaxDaily).toLocaleString()} USDT). Never mixes with P2P or operator limits.`
                : `Platform guardrails for Nationwide P2P Marketplace only (Min ${p2pMinOrder} – Max ${Number(p2pMaxOrder).toLocaleString()} USDT | Max ${p2pMaxOffers} offers/merchant). Never mixes with OTC Counter limits.`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <span>{expanded ? 'Hide Controls' : 'Configure Risk Limits'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <form onSubmit={handleSave} className="mt-4 pt-4 border-t border-slate-800 space-y-3">
          {loading ? (
            <div className="flex items-center gap-2 text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading {channel} risk limits...</span>
            </div>
          ) : isOtc ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400">
                    OTC Min Per Tx (USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={otcMinPerTx}
                    onChange={(e) => setOtcMinPerTx(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400">
                    OTC Max Per Tx (USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={otcMaxPerTx}
                    onChange={(e) => setOtcMaxPerTx(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400">
                    OTC Max Daily Desk Volume (USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={otcMaxDaily}
                    onChange={(e) => setOtcMaxDaily(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={otcEnabled}
                    onChange={(e) => setOtcEnabled(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Enforce OTC Platform Risk Caps</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={otcAllowWalkIn}
                    onChange={(e) => setOtcAllowWalkIn(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Allow Walk-In On-Chain BEP-20 Counter Deposits</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={otcRequireOpen}
                    onChange={(e) => setOtcRequireOpen(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Require Counter Status = OPEN for New Orders</span>
                </label>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400">
                    P2P Min Order (USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={p2pMinOrder}
                    onChange={(e) => setP2pMinOrder(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400">
                    P2P Max Order (USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={p2pMaxOrder}
                    onChange={(e) => setP2pMaxOrder(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400">
                    Max Active Offers / Merchant
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={p2pMaxOffers}
                    onChange={(e) => setP2pMaxOffers(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400">
                    P2P Max Daily Merchant Vol (USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={p2pMaxDaily}
                    onChange={(e) => setP2pMaxDaily(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={p2pEnabled}
                  onChange={(e) => setP2pEnabled(e.target.checked)}
                  className="accent-indigo-500"
                />
                <span>Enforce P2P Platform Risk Caps (Independent of OTC)</span>
              </label>
            </>
          )}

          {localMsg && (
            <div
              className={`p-2.5 rounded-xl text-[11px] font-semibold ${
                localMsg.type === 'success'
                  ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/60 border border-rose-500/40 text-rose-200'
              }`}
            >
              {localMsg.text}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className={`px-4 py-2 rounded-xl font-black text-xs text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                isOtc ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-indigo-600 hover:bg-indigo-500'
              }`}
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Independent {channel} Risk Limits</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
