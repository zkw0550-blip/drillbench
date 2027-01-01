import { useEffect, useRef } from 'react';
import type React from 'react';

interface UseHorizontalSwipeOptions {
  enabled: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  threshold?: number;
  global?: boolean;
}

// Note: `button` is intentionally excluded so tablet users can swipe anywhere,
// including directly across answer option buttons, while capture-phase click
// suppression prevents accidental option selection on a committed swipe.
export const BLOCKED_SWIPE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], pre, .katex-display, canvas, [data-no-swipe="true"]';

export function isHorizontalScrollContainer(el: HTMLElement | null): boolean {
  if (typeof window === 'undefined') return false;
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (cur.scrollWidth > cur.clientWidth + 4) {
      const ox = window.getComputedStyle(cur).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

export function shouldIgnoreSwipeStart(
  target: EventTarget | null,
  checkDialog = false,
): boolean {
  if (checkDialog && typeof document !== 'undefined') {
    if (document.querySelector('[role="dialog"]')) return true;
  }
  if (!target || !(target instanceof HTMLElement)) return false;
  if (target.closest('header')) return true;
  if (target.closest(BLOCKED_SWIPE_SELECTOR)) return true;
  if (target.closest('[data-sketch-editing="true"]')) return true;
  if (isHorizontalScrollContainer(target)) return true;
  return false;
}

export function classifyHorizontalSwipe(
  dx: number,
  dy: number,
  elapsedMs: number,
  threshold = 56,
): 'left' | 'right' | null {
  if (elapsedMs > 750) return null;
  if (Math.abs(dx) < threshold) return null;
  if (Math.abs(dx) <= Math.abs(dy) * 1.35) return null;
  return dx < 0 ? 'left' : 'right';
}

export function useHorizontalSwipe({
  enabled,
  onSwipeLeft,
  onSwipeRight,
  threshold = 56,
  global = false,
}: UseHorizontalSwipeOptions) {
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const onLeftRef = useRef(onSwipeLeft);
  const onRightRef = useRef(onSwipeRight);
  onLeftRef.current = onSwipeLeft;
  onRightRef.current = onSwipeRight;

  useEffect(() => {
    if (!global || !enabled || typeof window === 'undefined') return;

    const handleStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        startRef.current = null;
        return;
      }
      if (shouldIgnoreSwipeStart(e.target, true)) {
        startRef.current = null;
        return;
      }
      const touch = e.touches[0];
      startRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
    };

    const handleMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        startRef.current = null;
      }
    };

    const handleEnd = (e: TouchEvent) => {
      if (!startRef.current || e.changedTouches.length !== 1) {
        startRef.current = null;
        return;
      }
      const start = startRef.current;
      startRef.current = null;
      const touch = e.changedTouches[0];
      const dir = classifyHorizontalSwipe(
        touch.clientX - start.x,
        touch.clientY - start.y,
        Date.now() - start.t,
        threshold,
      );
      if (!dir) return;
      if (dir === 'left' && onLeftRef.current) {
        suppressClickUntilRef.current = Date.now() + 360;
        onLeftRef.current();
      } else if (dir === 'right' && onRightRef.current) {
        suppressClickUntilRef.current = Date.now() + 360;
        onRightRef.current();
      }
    };

    const handleCancel = () => {
      startRef.current = null;
    };

    const handleClickCapture = (e: MouseEvent) => {
      if (Date.now() < suppressClickUntilRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('touchstart', handleStart, { passive: true });
    window.addEventListener('touchmove', handleMove, { passive: true });
    window.addEventListener('touchend', handleEnd, { passive: true });
    window.addEventListener('touchcancel', handleCancel, { passive: true });
    window.addEventListener('click', handleClickCapture, true);
    return () => {
      window.removeEventListener('touchstart', handleStart);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleCancel);
      window.removeEventListener('click', handleClickCapture, true);
      startRef.current = null;
    };
  }, [global, enabled, threshold]);

  const onTouchStart = (e: React.TouchEvent) => {
    if (global || !enabled || e.touches.length !== 1) {
      if (!global) startRef.current = null;
      return;
    }
    if (shouldIgnoreSwipeStart(e.target, false)) {
      startRef.current = null;
      return;
    }
    const touch = e.touches[0];
    startRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (global || !enabled || !startRef.current || e.changedTouches.length !== 1) {
      if (!global) startRef.current = null;
      return;
    }
    const start = startRef.current;
    startRef.current = null;
    const touch = e.changedTouches[0];
    const dir = classifyHorizontalSwipe(
      touch.clientX - start.x,
      touch.clientY - start.y,
      Date.now() - start.t,
      threshold,
    );
    if (!dir) return;
    if (dir === 'left' && onLeftRef.current) {
      suppressClickUntilRef.current = Date.now() + 360;
      onLeftRef.current();
    } else if (dir === 'right' && onRightRef.current) {
      suppressClickUntilRef.current = Date.now() + 360;
      onRightRef.current();
    }
  };

  const onClickCapture = (e: React.MouseEvent) => {
    if (global) return;
    if (Date.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return { onTouchStart, onTouchEnd, onClickCapture };
}
