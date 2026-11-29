'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Home
      </Link>

      <div className="space-y-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Privacy & Data Protection Policy
        </h1>
        <p className="text-xs text-slate-500">Effective Date: October 2026</p>
      </div>

      <div className="text-sm text-slate-700 dark:text-slate-300 space-y-6 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">1. Data Collection &amp; Purpose</h2>
          <p>
            Avora Bank collects personal identification details (such as name, email address, phone number, and government-issued ID documents) strictly for identity verification (KYC/AML), executing double-entry financial ledger transactions, and protecting account security.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">2. Confidentiality &amp; Document Storage</h2>
          <p>
            Customer identification documents, transaction receipts, and investment acknowledgements are stored in access-controlled storage accessible only to authorized compliance personnel. We do not sell or monetize personal client data.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">3. Session &amp; Account Security</h2>
          <p>
            Authentication tokens, optional two-factor authentication (2FA), and audit logs are used to protect client sessions against unauthorized access. Clients may contact{' '}
            <a href="mailto:avorabank@gmail.com" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">
              avorabank@gmail.com
            </a>{' '}
            for privacy or account data inquiries.
          </p>
        </section>
      </div>
    </div>
  );
}
