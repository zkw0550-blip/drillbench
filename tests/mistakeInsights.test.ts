import { describe, expect, it } from 'vitest';
import {
  createSampleConfusionPair,
  MISTAKE_REASON_LIST,
  MISTAKE_REASON_MAP,
  sanitizeConfusionPairs,
} from '../src/lib/mistakeInsights';

describe('mistakeInsights', () => {
  it('defines four distinct mistake causes with metadata', () => {
    expect(MISTAKE_REASON_LIST.map((r) => r.id)).toEqual([
      'concept',
      'memory',
      'careless',
      'trap',
    ]);
    expect(MISTAKE_REASON_MAP.concept.label).toBe('概念混淆');
    expect(MISTAKE_REASON_MAP.trap.label).toBe('干扰陷阱');
  });

  it('creates valid sample confusion pair and sanitizes untrusted arrays', () => {
    const sample = createSampleConfusionPair();
    expect(sample.termA).toContain('人格');
    expect(sample.termB).toContain('人格特征');
    expect(sample.diffSummary.length).toBeGreaterThan(10);

    const cleaned = sanitizeConfusionPairs([
      null,
      { termA: '  ', termB: 'B' },
      {
        id: 'p1',
        termA: ' 应激 ',
        termB: ' 应激源 ',
        diffSummary: ' 过程 vs 刺激 ',
        questionIds: ['q1', 'q1', '', 42],
        createdAt: 1234,
      },
    ]);
    expect(cleaned).toEqual([
      {
        id: 'p1',
        termA: '应激',
        termB: '应激源',
        diffSummary: '过程 vs 刺激',
        questionIds: ['q1'],
        createdAt: 1234,
      },
    ]);
  });
});
