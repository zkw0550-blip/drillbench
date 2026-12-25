import { useRef } from 'react';
import type React from 'react';

interface UseHorizontalSwipeOptions {
  enabled: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  threshold?: number;
}

const INTERACTIVE_SELECTOR =
  'input, textarea, select, button, pre, code, .katex-display, [data-no-swipe="true"]';

export function useHorizontalSwipe({
  enabled,
  onSwipeLeft,
  onSwipeRight,
  threshold = 64,
}: UseHorizontalSwipeOptions) {
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    if (!enabled || e.touches.length !== 1) {
      startRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) {
      startRef.current = null;
      return;
    }
    const touch = e.touches[0];
    startRef.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (!enabled || !startRef.current || e.changedTouches.length !== 1) {
      startRef.current = null;
      return;
    }
    const start = startRef.current;
    startRef.current = null;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const elapsed = Date.now() - start.t;

    if (elapsed > 700) return;
    if (Math.abs(dx) < threshold) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.45) return;

    if (dx < 0) onSwipeLeft?.();
    else onSwipeRight?.();
  };

  return { onTouchStart, onTouchEnd };
}
