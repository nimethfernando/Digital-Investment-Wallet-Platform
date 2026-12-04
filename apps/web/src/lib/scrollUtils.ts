'use client';

import { useEffect, useRef } from 'react';

let cancelActiveScrollReset: (() => void) | null = null;

function forceScrollTopNow() {
  if (typeof window === 'undefined') return;
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  } catch {
    window.scrollTo(0, 0);
  }
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

/**
 * Reliably resets viewport scroll to the top of the page across Next.js App Router
 * sticky-header navigations, dynamic/async tab mounts, and tall-to-short tab swaps.
 * Cancels immediately if the user starts scrolling manually.
 */
export function scrollPageToTop(behavior: ScrollBehavior = 'auto') {
  if (typeof window === 'undefined') return;

  if (cancelActiveScrollReset) {
    cancelActiveScrollReset();
    cancelActiveScrollReset = null;
  }

  if (behavior === 'smooth') {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
    return;
  }

  forceScrollTopNow();

  let cancelled = false;
  let raf1: number | null = null;
  let raf2: number | null = null;
  const timers: number[] = [];

  const cleanup = () => {
    if (cancelled) return;
    cancelled = true;
    if (raf1 !== null) window.cancelAnimationFrame(raf1);
    if (raf2 !== null) window.cancelAnimationFrame(raf2);
    timers.forEach((id) => window.clearTimeout(id));
    window.removeEventListener('wheel', cleanup);
    window.removeEventListener('touchstart', cleanup);
    window.removeEventListener('pointerdown', cleanup);
    window.removeEventListener('keydown', onKeyCancel);
    if (cancelActiveScrollReset === cleanup) {
      cancelActiveScrollReset = null;
    }
  };

  const onKeyCancel = (e: KeyboardEvent) => {
    if (
      e.key === 'ArrowDown' ||
      e.key === 'ArrowUp' ||
      e.key === 'PageDown' ||
      e.key === 'PageUp' ||
      e.key === 'Space' ||
      e.key === ' ' ||
      e.key === 'End' ||
      e.key === 'Home'
    ) {
      cleanup();
    }
  };

  cancelActiveScrollReset = cleanup;
  window.addEventListener('wheel', cleanup, { passive: true });
  window.addEventListener('touchstart', cleanup, { passive: true });
  window.addEventListener('pointerdown', cleanup, { passive: true });
  window.addEventListener('keydown', onKeyCancel, { passive: true });

  const assertTop = () => {
    if (cancelled) return;
    if (window.scrollY > 0 || document.documentElement.scrollTop > 0 || document.body.scrollTop > 0) {
      forceScrollTopNow();
    }
  };

  raf1 = window.requestAnimationFrame(() => {
    assertTop();
    raf2 = window.requestAnimationFrame(() => {
      assertTop();
    });
  });

  timers.push(window.setTimeout(assertTop, 60));
  timers.push(window.setTimeout(() => {
    assertTop();
    cleanup();
  }, 180));
}

/**
 * Automatically scrolls the viewport back to the top whenever a tab/view state
 * changes after initial mount.
 */
export function useScrollToTopOnChange(value: unknown, enabled = true) {
  const isFirstRender = useRef(true);
  const prevValue = useRef(value);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      prevValue.current = value;
      return;
    }
    if (!enabled) {
      prevValue.current = value;
      return;
    }
    if (prevValue.current !== value) {
      prevValue.current = value;
      scrollPageToTop('auto');
    }
  }, [value, enabled]);
}
