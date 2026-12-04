'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { scrollPageToTop } from '../lib/scrollUtils';

/**
 * Single authoritative scroll-lock controller for the entire platform.
 *
 * Locks background page scrolling ONLY via the `html.modal-scroll-locked` CSS class whenever
 * a genuinely visible full-screen modal overlay (`.fixed.inset-0` with visible rendered content)
 * is present in the DOM, and guarantees instant, self-healing release as soon as no visible modal
 * remains — eliminating stuck-scroll deadlocks, inline `overflow: hidden` races, and wheel hijacks.
 */
export function GlobalModalScrollLock() {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);

  // Reset scroll to the top whenever navigating to a different page (unless targeting an explicit #hash anchor)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (prevPathnameRef.current !== null && prevPathnameRef.current !== pathname) {
      if (!window.location.hash) {
        scrollPageToTop('auto');
      }
    }
    prevPathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let isLocked = false;
    let rafId: number | null = null;
    let watchdogId: number | null = null;

    const getVisibleModalOverlays = (): HTMLElement[] => {
      const candidates = document.querySelectorAll<HTMLElement>('.fixed.inset-0');
      const active: HTMLElement[] = [];
      const minWidth = Math.max(100, window.innerWidth * 0.5);
      const minHeight = Math.max(100, window.innerHeight * 0.5);

      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (!el || !el.isConnected || el.children.length === 0) continue;
        if (el.getAttribute('data-scroll-lock-ignore') === 'true') continue;
        if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') continue;
        if (
          el.classList.contains('pointer-events-none') ||
          el.classList.contains('hidden') ||
          el.classList.contains('invisible') ||
          el.classList.contains('opacity-0')
        ) {
          continue;
        }

        // Native ancestor-aware visibility check (Chrome 105+, Edge 105+, Firefox 106+, Safari 17.4+)
        const checkVis = (el as HTMLElement & { checkVisibility?: (opts?: Record<string, boolean>) => boolean })
          .checkVisibility;
        if (typeof checkVis === 'function') {
          try {
            if (!checkVis.call(el, { checkOpacity: true, checkVisibilityCSS: true })) {
              continue;
            }
          } catch {
            // Ignore browsers with partial checkVisibility support
          }
        }

        const style = window.getComputedStyle(el);
        if (
          style.position !== 'fixed' ||
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.pointerEvents === 'none' ||
          parseFloat(style.opacity || '1') <= 0.01
        ) {
          continue;
        }

        // Verify the overlay actually occupies the viewport (automatically filters out display:none ancestors)
        const rect = el.getBoundingClientRect();
        if (rect.width < minWidth || rect.height < minHeight) {
          continue;
        }

        active.push(el);
      }

      return active;
    };

    const hasScrollableAncestorWithinModal = (target: EventTarget | null, modals: HTMLElement[]): boolean => {
      let node: Node | null = target instanceof Node ? target : null;
      if (node && !(node instanceof Element)) {
        node = node.parentElement;
      }
      const modalSet = new Set<Element>(modals);
      while (node instanceof HTMLElement && node !== document.body && node !== document.documentElement) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        const canScrollY =
          (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
          node.scrollHeight > node.clientHeight + 1;
        if (canScrollY) {
          return true;
        }
        if (modalSet.has(node)) {
          break;
        }
        node = node.parentElement;
      }
      return false;
    };

    const clearInlineOverflowOverrides = () => {
      const html = document.documentElement;
      const body = document.body;
      if (html.style.overflow === 'hidden') html.style.removeProperty('overflow');
      if (html.style.overflowY === 'hidden') html.style.removeProperty('overflow-y');
      if (body.style.overflow === 'hidden') body.style.removeProperty('overflow');
      if (body.style.overflowY === 'hidden') body.style.removeProperty('overflow-y');
    };

    const stopWatchdog = () => {
      if (watchdogId !== null) {
        window.clearInterval(watchdogId);
        watchdogId = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isLocked) return;
      const modals = getVisibleModalOverlays();
      if (modals.length === 0) {
        releaseLock();
        return;
      }
      if (e.cancelable && !hasScrollableAncestorWithinModal(e.target, modals)) {
        e.preventDefault();
      }
    };

    // Passive self-healing listener: never blocks wheel scrolling; immediately releases any stale lock
    const handlePassiveSelfHeal = () => {
      if (!isLocked) return;
      if (getVisibleModalOverlays().length === 0) {
        releaseLock();
      }
    };

    const applyLock = () => {
      if (isLocked) return;
      const html = document.documentElement;
      const body = document.body;
      const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

      // Clear any stray inline overflow styles so only the CSS class owns lock state
      clearInlineOverflowOverrides();

      html.classList.add('modal-scroll-locked');
      body.classList.add('modal-scroll-locked');
      if (scrollbarWidth > 0 && scrollbarWidth <= 32) {
        body.style.paddingRight = `${scrollbarWidth}px`;
      }

      // Only intercept touchmove for iOS Safari rubber-banding; desktop relies cleanly on CSS overflow:hidden
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('wheel', handlePassiveSelfHeal, { passive: true });
      window.addEventListener('pointerdown', handlePassiveSelfHeal, { passive: true });

      stopWatchdog();
      watchdogId = window.setInterval(() => {
        if (getVisibleModalOverlays().length === 0) {
          releaseLock();
        }
      }, 350);

      isLocked = true;
    };

    const releaseLock = () => {
      const html = document.documentElement;
      const body = document.body;

      html.classList.remove('modal-scroll-locked');
      body.classList.remove('modal-scroll-locked');
      clearInlineOverflowOverrides();
      body.style.removeProperty('padding-right');

      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('wheel', handlePassiveSelfHeal);
      window.removeEventListener('pointerdown', handlePassiveSelfHeal);
      stopWatchdog();
      isLocked = false;
    };

    const syncScrollLock = () => {
      const hasOpenModal = getVisibleModalOverlays().length > 0;
      if (hasOpenModal) {
        applyLock();
      } else if (
        isLocked ||
        document.documentElement.classList.contains('modal-scroll-locked') ||
        document.body.classList.contains('modal-scroll-locked') ||
        document.documentElement.style.overflow === 'hidden' ||
        document.body.style.overflow === 'hidden'
      ) {
        releaseLock();
      }
    };

    const scheduleSync = () => {
      syncScrollLock();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncScrollLock();
      });
    };

    scheduleSync();

    const observer = new MutationObserver((records) => {
      const onlyRootSelfAttrs = records.every(
        (r) => r.type === 'attributes' && (r.target === document.body || r.target === document.documentElement)
      );
      if (onlyRootSelfAttrs) return;
      scheduleSync();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'],
    });

    const handleWindowSync = () => scheduleSync();
    window.addEventListener('popstate', handleWindowSync);
    window.addEventListener('pageshow', handleWindowSync);
    window.addEventListener('focus', handleWindowSync);
    window.addEventListener('resize', handleWindowSync);
    document.addEventListener('visibilitychange', handleWindowSync);

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('popstate', handleWindowSync);
      window.removeEventListener('pageshow', handleWindowSync);
      window.removeEventListener('focus', handleWindowSync);
      window.removeEventListener('resize', handleWindowSync);
      document.removeEventListener('visibilitychange', handleWindowSync);
      releaseLock();
    };
  }, [pathname]);

  return null;
}
