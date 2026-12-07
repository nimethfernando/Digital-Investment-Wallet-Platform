'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ADMIN_PORTAL_PATH } from '../lib/api';

export default function NotFoundPage() {
  const { user } = useAuth();
  const isAdminOrStaff = Boolean(user && (user.role === 'ADMIN' || user.role === 'STAFF'));
  const homeDestination = user ? (isAdminOrStaff ? ADMIN_PORTAL_PATH : '/dashboard') : '/';

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full p-5 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl text-center space-y-4">
        <div className="text-4xl sm:text-5xl font-black font-mono text-slate-300 dark:text-slate-700">404</div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white">Page Not Found</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          The page you requested could not be found or has moved.
        </p>
        <div className="pt-2 flex items-center justify-center gap-2.5">
          <Link
            href={homeDestination}
            replace
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
          >
            <span>{user ? (isAdminOrStaff ? 'Return to Console' : 'Return to Dashboard') : 'Return Home'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
