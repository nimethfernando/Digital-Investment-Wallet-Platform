'use client';

import { useEffect, useRef } from 'react';

/**
 * Resets viewport scroll cleanly to the top of the page.
 * Runs synchronously plus a next-frame follow-up so swapping from a tall tab
 * to a shorter tab never strands the user near the bottom of the new view.
 */
export function scrollPageToTop(behavior: ScrollBehavior = 'auto') {
  if (typeof window === 'undefined') return;
  try {
    window.scrollTo({ top: 0, left: 0, behavior });
  } catch {
    window.scrollTo(0, 0);
  }
  if (behavior !== 'smooth') {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
  window.requestAnimationFrame(() => {
    if (behavior !== 'smooth' && (window.scrollY > 0 || document.documentElement.scrollTop > 0)) {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      } catch {
        window.scrollTo(0, 0);
      }
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  });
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
