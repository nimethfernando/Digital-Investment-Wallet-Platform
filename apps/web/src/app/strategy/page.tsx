'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';
import { buildPlatformVariablesFromSettings } from '../../lib/blog-data';
import {
  TrendingUp,
  ShieldCheck,
  PieChart,
  Lock,
  Landmark,
  Scale,
  FileText,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Globe2,
  CheckCircle2,
} from 'lucide-react';

export default function StrategyPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});

  useEffect(() => {
    api.get('/cms/settings')
      .then((res) => {
        if (res.data?.settings) setSettings(res.data.settings);
      })
      .catch(() => {});
  }, []);

  const vars = buildPlatformVariablesFromSettings(settings);

  const strategies = [
    {
      title: 'Algorithmic & Quantitative Arbitrage',
      allocation: '35%',
      riskLevel: 'Low-to-Moderate',
      description:
        'Delta-neutral funding rate arbitrage, cross-exchange liquidity spreads, and triangular arbitrage across tier-1 regulated cryptocurrency derivatives exchanges (Binance, Bybit, OKX). Capital remains hedged against spot price volatility at all times.',
      metrics: ['Delta-Neutral Hedged', '0% Directional Exposure', '24/7 Automated Execution'],
    },
    {
      title: 'OTC Liquidity & Settlement Desk Turnover',
      allocation: '30%',
      riskLevel: 'Low',
      description:
        `Market-making commissions (${vars.otc_total_fee} total split: ${vars.otc_broker_fee} Broker + ${vars.otc_platform_fee} Platform) generated from our verified OTC liquidity desks and direct institutional bank settlement rails (USD, EUR, GEL, INR). High capital velocity supports active trading volume.`,
      metrics: ['Instant Escrow Settlement', 'Verified OTC Settlement Desks', 'High Daily Velocity'],
    },
    {
      title: 'Institutional Secured Debt Facilities',
      allocation: '20%',
      riskLevel: 'Low-to-Moderate',
      description:
        'Short-term (30–90 day) liquidity loans extended to verified institutional market makers and VASP-licensed desks. All credit facilities are secured by a minimum of 130% over-collateralization in liquid digital assets held in multi-sig custody.',
      metrics: ['130% Over-Collateralized', 'Multi-Sig Escrow', 'Audited Borrowers'],
    },
    {
      title: 'Early-Stage Fintech & Web3 Allocations',
      allocation: '15%',
      riskLevel: 'Moderate',
      description:
        'Selective capital deployment into high-growth seed and Series A ventures building institutional compliance software, BaaS rails, and payment clearing infrastructure. Value appreciation supports the platform reserve fund.',
      metrics: ['Venture Upside', 'Equity & Token Warrants', 'Long-Term Value Creation'],
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10 sm:space-y-16">
      
      {/* Page Header */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-bold shadow-sm">
          <Scale className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Institutional Yield Engine & Compliance</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
          Diversified Capital Strategy & Disclosures
        </h1>
        <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed">
          How Avora Bank funds its {vars.monthly_return} monthly target package distributions: our multi-pillar yield model, capital preservation framework, and legal disclosure standards.
        </p>
      </div>

      {/* Allocation Overview Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {strategies.map((strat, i) => (
          <div
            key={i}
            className="p-5 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                  {strat.allocation}
                </span>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  Risk: {strat.riskLevel}
                </span>
              </div>

              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {strat.title}
              </h3>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {strat.description}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {strat.metrics.map((m, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{m}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 6-Month Lock-in & Payout Architecture Explanation */}
      <div className="p-5 sm:p-10 rounded-3xl bg-slate-900 text-white shadow-xl space-y-6 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-4 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
            <Lock className="w-3.5 h-3.5" />
            <span>Structured Liquidity Architecture</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black">
            Why the {vars.lock_in_months}-Month Lock-in and {vars.withdrawal_window_day}-of-Month Settlement?
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            In standard retail platforms, sudden liquidity withdrawals cause cascade liquidations and insolvency. Avora Bank solves this through programmatic capital cycles:
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 relative z-10">
          <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <div className="text-sm font-bold text-emerald-400">Term Stability</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              The {vars.lock_in_months}-month lock-in ensures that arbitrage strategies and market-making desks maintain consistent balance sheet depth to capture spreads without premature unwinding.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <div className="text-sm font-bold text-emerald-400">Structured Target Yields</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {vars.monthly_return} target monthly returns are generated from active desk volume and credited directly into your Avora ledger wallet on the {vars.payout_day} day of each calendar month.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <div className="text-sm font-bold text-emerald-400">{vars.withdrawal_processing_days}-Day Settlement Window</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Opening withdrawal requests on the {vars.withdrawal_window_day} of each month provides our treasury desk a controlled {vars.withdrawal_processing_days}-day window to settle bank wires or execute USDT disbursements.
            </p>
          </div>
        </div>
      </div>

      {/* Compliance & Regulatory Standing */}
      <div className="p-5 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Jurisdictional Compliance & VASP Alignment
            </h3>
            <p className="text-xs text-slate-500">
              Operating standards aligned with international Virtual Asset Service Provider guidelines
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 dark:text-white">Operational Standards & Identity Verification</h4>
            <p>
              Operating from Georgia, our platform adheres to strict Virtual Asset Service Provider (VASP) compliance guidelines and mandatory Know Your Customer (KYC) verification procedures for all accounts, deposits, and settlement disbursements.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 dark:text-white">FATF Travel Rule & AML Sanctions Screening</h4>
            <p>
              All deposits, P2P transactions, and outbound settlements are continuously monitored against OFAC, EU, and UN sanctions lists. Inbound blockchain deposits are screened for high-risk illicit origin (mixing services, darknet markets) prior to ledger crediting.
            </p>
          </div>
        </div>

        {/* Links to legal policies */}
        <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-4">
          <Link
            href="/legal/terms"
            className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            Terms of Banking
          </Link>

          <Link
            href="/legal/privacy"
            className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Privacy Policy
          </Link>

          <Link
            href="/legal/risk"
            className="px-4 py-2 rounded-xl text-xs font-bold border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Risk Disclosure Policy
          </Link>

          <Link
            href="/legal/aml"
            className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
          >
            <Globe2 className="w-3.5 h-3.5" />
            AML & CFT Framework
          </Link>
        </div>
      </div>

    </div>
  );
}

