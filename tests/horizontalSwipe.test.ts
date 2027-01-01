import { describe, expect, it } from 'vitest';
import {
  BLOCKED_SWIPE_SELECTOR,
  classifyHorizontalSwipe,
} from '../src/hooks/useHorizontalSwipe';

describe('useHorizontalSwipe helpers', () => {
  it('classifies horizontal left/right swipes and rejects vertical or slow gestures', () => {
    expect(classifyHorizontalSwipe(-90, 12, 220)).toBe('left');
    expect(classifyHorizontalSwipe(88, -10, 260)).toBe('right');
    // Below threshold
    expect(classifyHorizontalSwipe(-40, 2, 180)).toBeNull();
    // Too vertical (scrolling page)
    expect(classifyHorizontalSwipe(70, 75, 220)).toBeNull();
    // Too slow
    expect(classifyHorizontalSwipe(-120, 5, 900)).toBeNull();
  });

  it('allows swiping on answer option buttons while blocking inputs, canvas, and code blocks', () => {
    const tokens = BLOCKED_SWIPE_SELECTOR.split(',').map((s) => s.trim());
    expect(tokens).not.toContain('button');
    expect(tokens).toContain('input');
    expect(tokens).toContain('textarea');
    expect(tokens).toContain('select');
    expect(tokens).toContain('canvas');
    expect(tokens).toContain('pre');
    expect(tokens).toContain('[data-no-swipe="true"]');
  });
});
