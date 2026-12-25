import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAllData, putDraft, resetDBConnectionForTests } from '../src/lib/db';

describe('db v2 upgrade onblocked fallback', () => {
  afterEach(() => {
    resetDBConnectionForTests();
    vi.unstubAllGlobals();
  });

  it('falls back cleanly to existing v1 DB when v2 upgrade fires onblocked', async () => {
    const v1Stores = new Set(['questions', 'progress', 'records', 'dailyLogs']);
    const sampleQuestion = {
      id: 'q1',
      type: 'single',
      stem: 'Sample',
      options: [{ key: 'A', text: '1' }],
      answer: ['A'],
      explanation: '',
      subject: '医学心理学',
      chapter: '第1章',
      tags: [],
      difficulty: 'easy',
      createdAt: 1,
      updatedAt: 1,
    };

    const fakeV1Db = {
      objectStoreNames: {
        contains: (name: string) => v1Stores.has(name),
      },
      onversionchange: null as (() => void) | null,
      close: vi.fn(),
      transaction: (storeName: string) => ({
        objectStore: () => ({
          getAll: () => {
            const req: { result?: unknown[]; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
              result: storeName === 'questions' ? [sampleQuestion] : [],
              onsuccess: null,
              onerror: null,
            };
            queueMicrotask(() => req.onsuccess?.());
            return req;
          },
        }),
      }),
    };

    const openMock = vi.fn((_name: string, version?: number) => {
      const req: {
        result: typeof fakeV1Db;
        error: Error | null;
        onblocked: (() => void) | null;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
      } = {
        result: fakeV1Db,
        error: null,
        onblocked: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      if (version === 2) {
        queueMicrotask(() => req.onblocked?.());
      } else {
        queueMicrotask(() => req.onsuccess?.());
      }
      return req;
    });

    vi.stubGlobal('indexedDB', { open: openMock });
    resetDBConnectionForTests();

    const loaded = await loadAllData();
    expect(loaded.questions).toHaveLength(1);
    expect(loaded.questions[0].id).toBe('q1');
    expect(loaded.attemptEvents).toEqual([]);
    expect(openMock).toHaveBeenCalledTimes(2);
    expect(openMock.mock.calls[0][1]).toBe(2);
    expect(openMock.mock.calls[1][1]).toBeUndefined();

    const draftSaved = await putDraft('drillbench_active_practice_v1', { foo: 1 });
    expect(draftSaved).toBe(false);
  });
});
