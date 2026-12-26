import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  enableMemoryFallbackMode,
  isMemoryFallbackMode,
  loadAllData,
  putDraft,
  putQuestions,
  resetDBConnectionForTests,
} from '../src/lib/db';

describe('db versionless core open and separate aux DB', () => {
  afterEach(() => {
    resetDBConnectionForTests();
    vi.unstubAllGlobals();
  });

  it('opens drillbench_db without a version, isolates attemptEvents/drafts in drillbench_aux_db, and deduplicates legacy v2 events', async () => {
    const coreStores = new Set(['questions', 'progress', 'records', 'dailyLogs', 'attemptEvents']);
    const auxStores = new Set(['attemptEvents', 'drafts']);
    const auxDraftMap = new Map<string, unknown>();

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

    const legacyEvent = { id: 'ev_1', questionId: 'q1', isCorrect: true, at: 100, date: '2026-12-25' };
    const auxDupEvent = { id: 'ev_1', questionId: 'q1', isCorrect: true, at: 100, date: '2026-12-25' };
    const auxNewEvent = { id: 'ev_2', questionId: 'q1', isCorrect: false, at: 200, date: '2026-12-25' };

    const makeFakeDb = (storeSet: Set<string>, data: Record<string, unknown[]>, draftMap?: Map<string, unknown>) => ({
      objectStoreNames: {
        contains: (name: string) => storeSet.has(name),
      },
      onversionchange: null as (() => void) | null,
      close: vi.fn(),
      transaction: (storeName: string) => {
        const tx: {
          oncomplete: (() => void) | null;
          onerror: (() => void) | null;
          onabort: (() => void) | null;
          objectStore: () => {
            getAll: () => { result: unknown[]; onsuccess: (() => void) | null; onerror: (() => void) | null };
            put: (row: { key: string; value: unknown }) => void;
          };
        } = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: () => ({
            getAll: () => {
              const req: { result: unknown[]; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
                result: data[storeName] ?? [],
                onsuccess: null,
                onerror: null,
              };
              queueMicrotask(() => req.onsuccess?.());
              return req;
            },
            put: (row) => {
              draftMap?.set(row.key, row.value);
              queueMicrotask(() => tx.oncomplete?.());
            },
          }),
        };
        return tx;
      },
    });

    const coreDb = makeFakeDb(coreStores, {
      questions: [sampleQuestion],
      attemptEvents: [legacyEvent],
    });
    const auxDb = makeFakeDb(
      auxStores,
      {
        attemptEvents: [auxDupEvent, auxNewEvent],
      },
      auxDraftMap,
    );

    const openMock = vi.fn((name: string, _version?: number) => {
      const target = name === 'drillbench_aux_db' ? auxDb : coreDb;
      const req: {
        result: typeof coreDb;
        error: Error | null;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
      } = {
        result: target,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    });

    vi.stubGlobal('indexedDB', { open: openMock });
    resetDBConnectionForTests();

    const loaded = await loadAllData();
    expect(loaded.questions).toHaveLength(1);
    expect(loaded.attemptEvents.map((e) => e.id)).toEqual(['ev_1', 'ev_2']);
    expect(openMock).toHaveBeenCalledWith('drillbench_db');
    expect(openMock.mock.calls.find((c) => c[0] === 'drillbench_db')?.[1]).toBeUndefined();
    expect(openMock).toHaveBeenCalledWith('drillbench_aux_db', 1);

    const saved = await putDraft('drillbench_active_practice_v1', { ok: true });
    expect(saved).toBe(true);
    expect(auxDraftMap.get('drillbench_active_practice_v1')).toEqual({ ok: true });
  });

  it('supports temporary in-memory fallback mode when IndexedDB is unavailable', async () => {
    enableMemoryFallbackMode();
    expect(isMemoryFallbackMode()).toBe(true);

    await putQuestions([
      {
        id: 'mem_q1',
        type: 'single',
        stem: 'Memory question',
        options: [{ key: 'A', text: '1' }],
        answer: ['A'],
        explanation: '',
        subject: '医学心理学',
        chapter: '第1章',
        tags: [],
        difficulty: 'easy',
        createdAt: 1,
        updatedAt: 1,
      },
    ]);
    await putDraft('draft_k', { step: 2 });

    const loaded = await loadAllData();
    expect(loaded.questions.map((q) => q.id)).toEqual(['mem_q1']);
  });
});
