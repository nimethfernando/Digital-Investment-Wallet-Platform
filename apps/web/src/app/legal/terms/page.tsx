'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Home
      </Link>

      <div className="space-y-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Platform Terms of Service
        </h1>
        <p className="text-xs text-slate-500">Effective Date: October 2026</p>
      </div>

      <div className="text-sm text-slate-700 dark:text-slate-300 space-y-6 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">1. Acceptance of Terms</h2>
          <p>
            By registering, depositing, or utilizing any services provided by Avora Bank—including multi-currency digital wallets, fixed-term investment packages (FDs), startup venture investments, OTC currency exchange desks, global money transfers, or peer-to-peer (P2P) escrow trading—you agree to be bound by these Terms of Service.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">2. Eligibility &amp; KYC Verification</h2>
          <p>
            You must be at least 18 years of age and satisfy mandatory Know-Your-Customer (KYC) and Anti-Money Laundering (AML) verification requirements as configured on the platform before accessing restricted investment, P2P/OTC, or withdrawal settlement features.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">3. Double-Entry Accounting Record</h2>
          <p>
            All wallet balances, locked investment principals, and escrow reserves are maintained in an immutable double-entry ledger. In the event of system errors, duplicate transmissions, or unverified credits, Avora Bank reserves the right to record auditable reversing journal entries.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">4. Fixed Deposit Packages, Early Redemption &amp; Startup Investments</h2>
          <p>
            Fixed Deposit (FD) packages and Startup Investment commitments are subject to their respective lock-in periods and maturity schedules disclosed prior to commitment. Monthly FD payouts are scheduled according to the package start date and product rules; standard principal redemption is locked until the eligible maturity date. If a client requests to break or redeem an FD before its eligible maturity date, the request is not processed automatically and requires explicit Admin review and approval; approved early FD redemptions are subject to a 5% early redemption deduction on principal (recorded as platform fee income) with the remaining 95% net principal credited to the client&apos;s available wallet balance. Startup investments carry capital risk, returns are not guaranteed, and early exit is governed strictly by the specific terms disclosed on each startup listing.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">5. Deposits, BEP-20 Withdrawal Fees &amp; P2P/OTC Escrow Rules</h2>
          <p>
            Deposits are credited after blockchain confirmation or administrative verification of payment proof. BEP-20 (BNB Smart Chain) crypto deposits carry a 0% Avora deposit service fee, whereas BEP-20 (BNB Smart Chain) withdrawals are subject to a mandatory 2% withdrawal fee deducted automatically from the total withdrawal amount prior to disbursement (for example, a $1,000 withdrawal request has a $20 fee deducted and delivers $980 net). Withdrawal requests undergo compliance and anti-fraud review prior to settlement. P2P trading availability is controlled by country corridor (currently active for India / INR, and shown as not available for other countries unless explicitly enabled by Administration). All P2P and OTC transactions must be conducted strictly within the official Avora Bank escrow system; off-platform transactions are prohibited and carry zero platform liability.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">6. Official Contact &amp; Support</h2>
          <p>
            For official support or compliance inquiries, contact Avora Bank via email at{' '}
            <a href="mailto:avorabank@gmail.com" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">
              avorabank@gmail.com
            </a>{' '}
            or through the Official Avora Bank Telegram channel.
          </p>
        </section>
      </div>
    </div>
  );
}
