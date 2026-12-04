'use client';

import { useEffect } from 'react';

/**
 * Globally locks background page scrolling whenever any full-screen modal/popup overlay
 * (`.fixed.inset-0` with content) is open anywhere in the platform, while preserving smooth
 * scrolling inside the modal itself and preventing horizontal scrollbar layout shift.
 */
export function GlobalModalScrollLock() {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let isLocked = false;
    let savedBodyPaddingRight = '';
    let savedHtmlOverflow = '';
    let savedBodyOverflow = '';

    const getVisibleModalOverlays = (): HTMLElement[] => {
      const candidates = document.querySelectorAll<HTMLElement>('.fixed.inset-0');
      const active: HTMLElement[] = [];
      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (!el || el.children.length === 0) continue;
        if (el.classList.contains('pointer-events-none') || el.classList.contains('hidden')) continue;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
          continue;
        }
        active.push(el);
      }
      return active;
    };

    const hasScrollableAncestorWithinModal = (target: EventTarget | null, modals: HTMLElement[]): boolean => {
      let node = target as HTMLElement | null;
      const modalSet = new Set(modals);
      while (node && node !== document.body && node !== document.documentElement) {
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

    const handleTouchMove = (e: TouchEvent) => {
      if (!isLocked) return;
      const modals = getVisibleModalOverlays();
      if (modals.length === 0) return;
      if (!hasScrollableAncestorWithinModal(e.target, modals)) {
        e.preventDefault();
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!isLocked) return;
      const modals = getVisibleModalOverlays();
      if (modals.length === 0) return;
      if (!hasScrollableAncestorWithinModal(e.target, modals)) {
        e.preventDefault();
      }
    };

    const applyLock = () => {
      if (isLocked) return;
      const html = document.documentElement;
      const body = document.body;
      const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

      savedHtmlOverflow = html.style.overflow;
      savedBodyOverflow = body.style.overflow;
      savedBodyPaddingRight = body.style.paddingRight;

      html.classList.add('modal-scroll-locked');
      body.classList.add('modal-scroll-locked');
      html.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) {
        body.style.paddingRight = `${scrollbarWidth}px`;
      }

      window.addEventListener('wheel', handleWheel, { passive: false });
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      isLocked = true;
    };

    const releaseLock = () => {
      if (!isLocked) return;
      const html = document.documentElement;
      const body = document.body;

      html.classList.remove('modal-scroll-locked');
      body.classList.remove('modal-scroll-locked');
      html.style.overflow = savedHtmlOverflow;
      body.style.overflow = savedBodyOverflow;
      body.style.paddingRight = savedBodyPaddingRight;

      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchmove', handleTouchMove);
      isLocked = false;
    };

    const syncScrollLock = () => {
      const hasOpenModal = getVisibleModalOverlays().length > 0;
      if (hasOpenModal) {
        applyLock();
      } else {
        releaseLock();
      }
    };

    syncScrollLock();

    const observer = new MutationObserver((records) => {
      const onlyBodySelfAttrs = records.every(
        (r) => r.type === 'attributes' && (r.target === document.body || r.target === document.documentElement)
      );
      if (onlyBodySelfAttrs) return;
      syncScrollLock();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    });

    return () => {
      observer.disconnect();
      releaseLock();
    };
  }, []);

  return null;
}
