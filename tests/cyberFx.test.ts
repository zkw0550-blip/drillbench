import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CYBER_FX_EVENT_NAME,
  emitCyberFx,
  getCyberHeatTier,
  questionHexTag,
  subscribeCyberFx,
  type CyberFxEvent,
} from '../src/lib/cyberFx';

describe('cyberFx', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('maps combo counts to escalating heat tiers', () => {
    expect(getCyberHeatTier(0)).toBe('idle');
    expect(getCyberHeatTier(-2)).toBe('idle');
    expect(getCyberHeatTier(1)).toBe('linked');
    expect(getCyberHeatTier(2)).toBe('linked');
    expect(getCyberHeatTier(3)).toBe('overdrive');
    expect(getCyberHeatTier(7)).toBe('overdrive');
    expect(getCyberHeatTier(8)).toBe('cyberpsycho');
    expect(getCyberHeatTier(25)).toBe('cyberpsycho');
  });

  it('generates deterministic 0xXXXX hex fingerprints for question IDs', () => {
    const tagA = questionHexTag('q_med_psy_001');
    const tagA2 = questionHexTag('q_med_psy_001');
    const tagB = questionHexTag('q_med_psy_002');
    expect(tagA).toMatch(/^0x[0-9A-F]{4}$/);
    expect(tagB).toMatch(/^0x[0-9A-F]{4}$/);
    expect(tagA).toBe(tagA2);
    expect(tagA).not.toBe(tagB);
  });

  it('dispatches and unsubscribes cyber FX events safely via window', () => {
    const listeners = new Map<string, Set<(ev: Event) => void>>();
    const mockWindow = {
      addEventListener: (name: string, fn: (ev: Event) => void) => {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)!.add(fn);
      },
      removeEventListener: (name: string, fn: (ev: Event) => void) => {
        listeners.get(name)?.delete(fn);
      },
      dispatchEvent: (ev: Event) => {
        listeners.get(ev.type)?.forEach((fn) => fn(ev));
        return true;
      },
    };
    vi.stubGlobal('window', mockWindow);

    const received: CyberFxEvent[] = [];
    const unsub = subscribeCyberFx((ev) => received.push(ev));

    emitCyberFx({ kind: 'overdrive', combo: 5, label: 'SYNC' });
    expect(received).toHaveLength(1);
    expect(received[0].kind).toBe('overdrive');
    expect(received[0].combo).toBe(5);
    expect(received[0].label).toBe('SYNC');
    expect(typeof received[0].timestamp).toBe('number');
    expect(listeners.get(CYBER_FX_EVENT_NAME)?.size).toBe(1);

    unsub();
    expect(listeners.get(CYBER_FX_EVENT_NAME)?.size).toBe(0);
    emitCyberFx({ kind: 'wrong', combo: 0 });
    expect(received).toHaveLength(1);
  });
});
