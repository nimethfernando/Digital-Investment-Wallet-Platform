'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { useFeatureControls } from '../context/FeatureControlContext';
import { ADMIN_PORTAL_PATH } from '../lib/api';
import { LockKeyhole, ArrowRight, ShieldCheck, AlertTriangle, Wrench, ShieldAlert, Clock, QrCode } from 'lucide-react';

/**
 * Approved public marketing & legal paths accessible to non-registered visitors.
 * All other platform routes require authentication.
 */
const APPROVED_PUBLIC_PATHS = new Set([
  '/',
  '/about',
  '/contact',
  '/blog',
  '/announcements',
  '/legal/terms',
  '/legal/privacy',
  '/legal/risk',
  '/legal/aml',
]);

const APPROVED_PUBLIC_PREFIXES = ['/blog/', '/announcements/'];

/**
 * Guest-only authentication paths. Authenticated users are redirected away immediately.
 */
const AUTH_GUEST_ONLY_PATHS = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
]);

const VERIFY_EMAIL_PATHS = new Set([
  '/verify-email',
]);

/**
 * Retired predictable legacy admin paths that must always render a generic 404 Not Found.
 */
const RETIRED_ADMIN_PATHS = new Set(['/admin', '/administrator', '/wp-admin', '/cpanel']);

export function isApprovedPublicPath(pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  return (
    APPROVED_PUBLIC_PATHS.has(clean) ||
    APPROVED_PUBLIC_PREFIXES.some((prefix) => clean.startsWith(prefix))
  );
}

export function isGuestOnlyAuthPath(pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  return AUTH_GUEST_ONLY_PATHS.has(clean);
}

export function isVerifyEmailPath(pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  return VERIFY_EMAIL_PATHS.has(clean);
}

export const PublicAccessGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { getDisabledFeatureForPath, emergency, isLoaded: featuresLoaded } = useFeatureControls();

  const cleanPath = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const isRetiredAdminPath =
    RETIRED_ADMIN_PATHS.has(cleanPath) ||
    cleanPath.startsWith('/admin/') ||
    cleanPath.startsWith('/administrator/');
  const isPublic = isApprovedPublicPath(cleanPath);
  const isAuthScreen = isGuestOnlyAuthPath(cleanPath);
  const isVerifyEmail = isVerifyEmailPath(cleanPath);
  const isSecureAdminRoute =
    cleanPath === ADMIN_PORTAL_PATH || cleanPath.startsWith(`${ADMIN_PORTAL_PATH}/`);
  const isAdminOrStaff = Boolean(user && (user.role === 'ADMIN' || user.role === 'STAFF'));
  const isProtected = !isPublic && !isAuthScreen && !isVerifyEmail && !isRetiredAdminPath;

  const disabledRouteFeature =
    featuresLoaded && !isSecureAdminRoute && !isPublic && !isAuthScreen
      ? getDisabledFeatureForPath(cleanPath)
      : null;

  useEffect(() => {
    if (isLoading) return;

    // 0. If an ALREADY authenticated Admin/Staff lands on a retired legacy /admin path (e.g. via browser Back,
    // old bookmark, or legacy notification), replace it cleanly with the secure operations console so /admin is
    // scrubbed from browser history. Unauthenticated visitors and normal users still receive a strict 404.
    if (isRetiredAdminPath) {
      if (isAdminOrStaff) {
        const currentSearch = typeof window !== 'undefined' ? window.location.search : '';
        router.replace(`${ADMIN_PORTAL_PATH}${currentSearch}`);
      }
      return;
    }

    // 1. Authenticated user visiting Login / Register / Forgot Password -> redirect immediately
    if (user && isAuthScreen) {
      const pendingVerifyEmail =
        typeof window !== 'undefined' ? sessionStorage.getItem('avora_pending_verify_email') : null;
      if (pendingVerifyEmail && user.emailVerified === false) {
        router.replace(`/verify-email?email=${encodeURIComponent(pendingVerifyEmail)}`);
        return;
      }
      const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const redirectUrl = searchParams?.get('redirect');
      if (user.mustChangePassword) {
        router.replace('/change-password');
      } else if (user.role === 'ADMIN' || user.role === 'STAFF') {
        router.replace(ADMIN_PORTAL_PATH);
      } else if (
        redirectUrl &&
        redirectUrl.startsWith('/') &&
        !redirectUrl.startsWith('//') &&
        !isGuestOnlyAuthPath(redirectUrl) &&
        !redirectUrl.startsWith(ADMIN_PORTAL_PATH)
      ) {
        router.replace(redirectUrl);
      } else {
        router.replace('/dashboard');
      }
      return;
    }

    // 2. Non-registered user attempting to access a normal protected route (NOT admin entry)
    if (!user && isProtected && !isSecureAdminRoute) {
      const currentSearch = typeof window !== 'undefined' ? window.location.search : '';
      const targetPath = `${pathname}${currentSearch}`;
      router.replace(`/login?redirect=${encodeURIComponent(targetPath)}`);
    }
  }, [user, isLoading, isAuthScreen, isProtected, isSecureAdminRoute, isRetiredAdminPath, isAdminOrStaff, pathname, router]);

  // On retired predictable routes: authenticated Admins seamlessly replace history -> secure console;
  // everyone else receives the genuine server 404 page with zero hint of the console route.
  if (isRetiredAdminPath) {
    if (!isLoading && isAdminOrStaff) {
      return (
        <div className="min-h-[75vh] flex items-center justify-center px-4">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
            <p className="text-xs font-mono text-slate-400">Opening Operations Console...</p>
          </div>
        </div>
      );
    }
    return <>{children}</>;
  }

  // Prevent any flash of protected or unauthorized content while auth state resolves
  if (isLoading && (isProtected || isAuthScreen)) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <p className="text-xs font-mono text-slate-400">Verifying session access...</p>
        </div>
      </div>
    );
  }

  // Block rendering of auth screens when user is already signed in
  if (user && isAuthScreen) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  // Secure Admin Route protection: Unauthenticated or non-Admin/Staff receives a generic 404 (no leak of console existence)
  if (isSecureAdminRoute && !isAdminOrStaff) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full p-5 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-4">
          <div className="text-4xl font-black font-mono text-slate-300 dark:text-slate-700">404</div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white">Page Not Found</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            The requested resource could not be located or is unavailable.
          </p>
          <Link
            href={user ? '/dashboard' : '/'}
            replace
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold"
          >
            <span>Return Home</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  // Block rendering of normal protected routes for guests
  if (!user && isProtected) {
    const encodedRedirect = encodeURIComponent(pathname);
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full p-5 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <LockKeyhole className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-mono font-bold uppercase tracking-wider">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              Private Client Portal
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              Authentication Required
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Sign in to your verified Avora Bank account to access this module.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <Link
              href={`/login?redirect=${encodedRedirect}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
            >
              <span>Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Block direct URL access to disabled/maintenance/suspended platform modules for regular users
  if (disabledRouteFeature && !isAdminOrStaff) {
    const isComingSoon =
      disabledRouteFeature.key === 'REMITTANCE' ||
      disabledRouteFeature.key === 'VIRTUAL_CARDS' ||
      String(disabledRouteFeature.reason || '').toLowerCase().includes('coming soon');
    const statusLabel = isComingSoon
      ? 'COMING SOON'
      : disabledRouteFeature.effectiveStatus.replace(/_/g, ' ');
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full p-5 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-amber-500/30 shadow-2xl text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto">
            {isComingSoon ? (
              <Clock className="w-7 h-7" />
            ) : disabledRouteFeature.effectiveStatus === 'MAINTENANCE' ? (
              <Wrench className="w-7 h-7" />
            ) : (
              <ShieldAlert className="w-7 h-7" />
            )}
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider font-mono">
              {statusLabel}
            </span>
            <h1 className="text-xl font-black text-slate-900 dark:text-white">
              {isComingSoon
                ? `${disabledRouteFeature.label} — Coming Soon`
                : `${disabledRouteFeature.label} is Currently Unavailable`}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {disabledRouteFeature.reason ||
                (isComingSoon
                  ? 'Outbound international bank wire payouts are coming soon while Avora Bank finalizes regulated clearing rails. Instant zero-fee Account & QR Transfers between Avora Bank accounts remain available 24/7.'
                  : 'This module is temporarily unavailable while our operations team completes scheduled maintenance or policy updates. Existing balances and transaction history remain safely preserved.')}
            </p>
            {disabledRouteFeature.scheduledEndAt && disabledRouteFeature.autoEnable && (
              <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 pt-1">
                Scheduled restoration: {new Date(disabledRouteFeature.scheduledEndAt).toLocaleString()}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {disabledRouteFeature.key === 'REMITTANCE' && (
              <Link
                href="/dashboard?tab=transfers"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Account &amp; QR Transfers (0% Fee)</span>
              </Link>
            )}
            <Link
              href="/dashboard"
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                disabledRouteFeature.key === 'REMITTANCE'
                  ? 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              <span>Return to Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Contact Support
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Global Emergency Operational Suspension Advisory Banner */}
      {emergency.active && !isSecureAdminRoute && (
        <div className="bg-rose-950/95 border-b border-rose-500/40 text-rose-100 px-4 py-2.5 text-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 animate-pulse" />
              <span>
                <strong>Operational Notice:</strong> Selected platform transaction services (
                {emergency.affectedGroups.join(', ')}) are temporarily suspended.
                {emergency.reason ? ` ${emergency.reason}` : ''} Balances, records, and support remain secure.
              </span>
            </div>
            {isAdminOrStaff && (
              <Link
                href={`${ADMIN_PORTAL_PATH}?tab=features`}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black uppercase tracking-wider whitespace-nowrap"
              >
                Manage Emergency Switch →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Admin Preview Notice when inspecting a feature that is currently disabled for clients */}
      {disabledRouteFeature && isAdminOrStaff && (
        <div className="bg-amber-950/90 border-b border-amber-500/40 text-amber-100 px-4 py-2 text-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Admin Notice:</strong> <strong>{disabledRouteFeature.label}</strong> is currently{' '}
                <code className="px-1.5 py-0.5 rounded bg-amber-900/80 text-amber-200 font-bold">
                  {disabledRouteFeature.effectiveStatus}
                </code>{' '}
                for regular users ({disabledRouteFeature.reason || 'Disabled via Master Feature Control'}).
              </span>
            </div>
            <Link
              href={`${ADMIN_PORTAL_PATH}?tab=features`}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-black uppercase tracking-wider"
            >
              Master Feature Control →
            </Link>
          </div>
        </div>
      )}

      {children}
    </>
  );
};
