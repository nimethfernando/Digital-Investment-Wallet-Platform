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

  // Reset scroll to the top whenever navigating to a different page, clicking any internal link,
  // or following a notification deep-link (overrides Next.js sticky-header scroll skip)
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

    const handleInternalLinkClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) {
        return;
      }
      const target = ev.target instanceof Element ? ev.target : null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        if (dest.hash) return;
        // Schedule scroll-to-top for any same-origin navigation (including ?tab= switches & Footer links)
        window.setTimeout(() => scrollPageToTop('auto'), 0);
      } catch {
        // Ignore malformed hrefs
      }
    };

    const handleNotifNavigate = () => {
      scrollPageToTop('auto');
    };

    document.addEventListener('click', handleInternalLinkClick, true);
    window.addEventListener('avora-notification-navigate', handleNotifNavigate);
    return () => {
      document.removeEventListener('click', handleInternalLinkClick, true);
      window.removeEventListener('avora-notification-navigate', handleNotifNavigate);
    };
  }, []);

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
