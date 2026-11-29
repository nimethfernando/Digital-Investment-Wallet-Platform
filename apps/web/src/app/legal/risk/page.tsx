'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export default function RiskDisclosurePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Home
      </Link>

      <div className="space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs font-semibold">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Statutory Compliance Notice</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Comprehensive Risk Disclosure Policy
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Last revised: October 2026 &bull; Avora Bank Compliance Committee
        </p>
      </div>

      <div className="max-w-none text-sm text-slate-700 dark:text-slate-300 space-y-6 leading-relaxed">
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 font-medium">
          CRITICAL NOTICE: Avora Bank does NOT offer "guaranteed returns", "risk-free" products, or "principal-protected" schemes. All figures cited (including the 1.0% monthly return benchmark) represent proposed and target returns subject to virtual asset market conditions, counterparties, and platform operational terms.
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">1. Nature of Digital Assets & Volatility</h2>
          <p>
            Virtual currencies and digital tokens (including USDT, USD, EUR, GEL pairs) carry inherent liquidity and volatility characteristics. Exchange rates fluctuate based on global macroeconomic forces and liquidity conditions. While our desk provides locked quotes for agreed transactions, market spreads may widen during extreme volatility.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">2. Fixed-Term Investment Package Lock-in, Maturity Deduction &amp; Early Redemption Penalty</h2>
          <p>
            Each investment package purchased on the platform is bound to an independent minimum lock-in period (e.g., six calendar months or as configured for the selected tier). Standard principal release is unavailable prior to the contractual maturity date; at standard maturity redemption, the product-specific FD maturity deduction applies (default 2%, configured independently for FD products). Any request to break or redeem an FD early is not automatic and requires explicit Admin review and approval. Where an early FD redemption is approved by Administration, a mandatory 5% early redemption deduction/penalty is deducted from principal and recorded as platform income, and the net 95% balance is credited to the user&apos;s wallet.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">3. Proposed Returns & Distribution Schedule</h2>
          <p>
            Monthly return distributions (1.0% proposed target per month) are credited to internal investor wallets on the 1st of each calendar month. The platform operations desk reserves the right to audit, adjust, or reschedule distribution timings in accordance with systemic risk assessments or regulatory advisories.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">4. Startup &amp; Venture Investment Risks</h2>
          <p>
            Startup and venture investments offered on the platform involve early-stage and growth-stage private businesses and carry significant risk of illiquidity, dilution, and partial or total loss of invested capital. Returns are not guaranteed. Information provided by startups is clearly distinguished from Avora-verified information, and investors should conduct independent due diligence and commit only capital they can afford to lose.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">5. Deposits (UPI &amp; BEP-20), BEP-20 Withdrawal Fee Schedule &amp; Administrative Processing</h2>
          <p>
            Withdrawal requests are processed according to the platform&apos;s configured withdrawal schedule and settlement rules. While both UPI deposits (verified manually by Administration upon UTR and proof review) and BEP-20 (BNB Smart Chain) deposits carry a 0% Avora deposit service fee, all BEP-20 (BNB Smart Chain) withdrawals carry a mandatory 2% withdrawal fee deducted automatically from the requested withdrawal amount before processing. Submitted requests undergo compliance verification, anti-fraud review, and banking or blockchain settlement processing before external disbursement.
          </p>
        </section>

        <section className="space-y-2 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-900 dark:text-rose-200">
          <h2 className="text-lg font-bold text-rose-700 dark:text-rose-300">6. Strict Prohibition of Outside-System Transactions &amp; Zero Recovery Liability</h2>
          <p>
            All OTC desk quotes, P2P trades, escrow settlements, and payments must occur exclusively inside the official Avora Bank platform and recorded escrow rooms.{' '}
            <strong>
              Any user, trader, or operator who initiates, requests, encourages, or completes any transaction outside the Avora Bank system will have their profile permanently suspended and blocked.
            </strong>{' '}
            Avora Bank has no control or verification over private transfers or off-platform deals and is{' '}
            <strong>
              strictly not responsible for any financial loss, fraud, or recovery of funds
            </strong>{' '}
            resulting from transactions conducted outside the system.
          </p>
        </section>
      </div>
    </div>
  );
}
