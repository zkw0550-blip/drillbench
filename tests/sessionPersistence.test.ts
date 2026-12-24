import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuestionProgress } from '../src/types';
import {
  ACTIVE_PRACTICE_STORAGE_KEY,
  buildPracticeSessionRecord,
  buildReviewSessionRecord,
  clearActivePracticeSession,
  hydratePracticeSnapshots,
  loadActivePracticeSession,
  resetProgressAnswerHistory,
  saveActivePracticeSession,
} from '../src/lib/sessionPersistence';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeProgress(
  questionId: string,
  overrides: Partial<QuestionProgress> = {},
): QuestionProgress {
  return {
    questionId,
    attempts: 0,
    correctCount: 0,
    wrongCount: 0,
    consecutiveCorrect: 0,
    inWrongBook: false,
    bookmarked: false,
    note: '',
    ...overrides,
  };
}

describe('sessionPersistence', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('hydratePracticeSnapshots', () => {
    const progressMap: Record<string, QuestionProgress> = {
      q1: makeProgress('q1', {
        attempts: 1,
        correctCount: 1,
        lastResult: 'correct',
        lastUserAnswer: ['A'],
      }),
      q2: makeProgress('q2', {
        attempts: 2,
        wrongCount: 2,
        lastResult: 'wrong',
        lastUserAnswer: ['C'],
      }),
    };

    it('returns empty snapshots and index 0 when preserveHistory is false', () => {
      const res = hydratePracticeSnapshots(['q1', 'q2', 'q3'], progressMap, false);
      expect(res.snapshots).toEqual({});
      expect(res.initialIndex).toBe(0);
    });

    it('hydrates prior answers and lands on first unanswered question', () => {
      const res = hydratePracticeSnapshots(['q1', 'q2', 'q3'], progressMap, true);
      expect(res.initialIndex).toBe(2);
      expect(res.snapshots.q1).toEqual({
        selected: ['A'],
        submitted: true,
        isCorrect: true,
        revealed: true,
        fromHistory: true,
      });
      expect(res.snapshots.q2).toEqual({
        selected: ['C'],
        submitted: true,
        isCorrect: false,
        revealed: true,
        fromHistory: true,
      });
      expect(res.snapshots.q3).toBeUndefined();
    });

    it('returns initialIndex 0 when every question already has history', () => {
      const res = hydratePracticeSnapshots(['q1', 'q2'], progressMap, true);
      expect(res.initialIndex).toBe(0);
      expect(Object.keys(res.snapshots)).toEqual(['q1', 'q2']);
    });
  });

  describe('buildPracticeSessionRecord', () => {
    it('returns null when only historical traces exist (no duplicate records)', () => {
      const rec = buildPracticeSessionRecord({
        sessionId: 'rec_1',
        mode: 'practice',
        title: '医学心理学',
        startedAt: 1000,
        finishedAt: 5000,
        queueIds: ['q1', 'q2'],
        snapshots: {
          q1: {
            selected: ['A'],
            submitted: true,
            isCorrect: true,
            revealed: true,
            fromHistory: true,
          },
        },
      });
      expect(rec).toBeNull();
    });

    it('collects only newly submitted answers and computes accurate stats', () => {
      const rec = buildPracticeSessionRecord({
        sessionId: 'rec_2',
        mode: 'practice',
        title: '专项练习',
        startedAt: 1000,
        finishedAt: 16500,
        queueIds: ['q1', 'q2', 'q3', 'q4'],
        snapshots: {
          q1: {
            selected: ['A'],
            submitted: true,
            isCorrect: true,
            revealed: true,
            fromHistory: true,
          },
          q2: {
            selected: ['B'],
            submitted: true,
            isCorrect: true,
            revealed: true,
            fromHistory: false,
          },
          q3: {
            selected: ['D'],
            submitted: true,
            isCorrect: false,
            revealed: true,
          },
        },
      });
      expect(rec).not.toBeNull();
      expect(rec?.id).toBe('rec_2');
      expect(rec?.totalQuestions).toBe(4);
      expect(rec?.answeredCount).toBe(2);
      expect(rec?.correctCount).toBe(1);
      expect(rec?.durationSec).toBe(16);
      expect(rec?.items).toEqual([
        { questionId: 'q2', userAnswer: ['B'], isCorrect: true },
        { questionId: 'q3', userAnswer: ['D'], isCorrect: false },
      ]);
    });
  });

  describe('buildReviewSessionRecord', () => {
    it('returns null for empty itemsMap', () => {
      const rec = buildReviewSessionRecord({
        sessionId: 'rev_empty',
        startedAt: 1000,
        finishedAt: 2000,
        initialTotal: 5,
        itemsMap: {},
      });
      expect(rec).toBeNull();
    });

    it('summarizes graded review cards accurately', () => {
      const rec = buildReviewSessionRecord({
        sessionId: 'rev_1',
        startedAt: 1000,
        finishedAt: 4000,
        initialTotal: 4,
        itemsMap: {
          q1: { questionId: 'q1', userAnswer: ['A'], isCorrect: true },
          q2: { questionId: 'q2', userAnswer: [], isCorrect: false },
        },
      });
      expect(rec).not.toBeNull();
      expect(rec?.mode).toBe('review');
      expect(rec?.title).toBe('间隔重复复习');
      expect(rec?.totalQuestions).toBe(4);
      expect(rec?.answeredCount).toBe(2);
      expect(rec?.correctCount).toBe(1);
      expect(rec?.durationSec).toBe(3);
    });
  });

  describe('resetProgressAnswerHistory', () => {
    const sample: Record<string, QuestionProgress> = {
      q1: makeProgress('q1', {
        attempts: 3,
        correctCount: 2,
        wrongCount: 1,
        consecutiveCorrect: 1,
        lastResult: 'wrong',
        lastUserAnswer: ['B'],
        lastAttemptAt: 123456,
        inWrongBook: true,
        bookmarked: true,
        note: '重点记忆',
        srs: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          nextReviewAt: 999999,
        },
      }),
    };

    it('clears attempts while preserving bookmarks, notes, wrong book, and SRS by default', () => {
      const next = resetProgressAnswerHistory(sample, false);
      expect(next.q1.attempts).toBe(0);
      expect(next.q1.correctCount).toBe(0);
      expect(next.q1.wrongCount).toBe(0);
      expect(next.q1.consecutiveCorrect).toBe(0);
      expect(next.q1.lastResult).toBeUndefined();
      expect(next.q1.lastUserAnswer).toBeUndefined();
      expect(next.q1.lastAttemptAt).toBeUndefined();
      expect(next.q1.bookmarked).toBe(true);
      expect(next.q1.note).toBe('重点记忆');
      expect(next.q1.inWrongBook).toBe(true);
      expect(next.q1.srs).toBeDefined();
    });

    it('also clears wrong book and SRS when requested, while still keeping bookmarks and notes', () => {
      const next = resetProgressAnswerHistory(sample, true);
      expect(next.q1.attempts).toBe(0);
      expect(next.q1.inWrongBook).toBe(false);
      expect(next.q1.srs).toBeUndefined();
      expect(next.q1.bookmarked).toBe(true);
      expect(next.q1.note).toBe('重点记忆');
    });
  });

  describe('active practice session storage', () => {
    it('saves, loads, filters deleted question ids, clamps index, and clears', () => {
      saveActivePracticeSession({
        version: 1,
        sessionId: 'rec_active',
        title: '测试章节',
        mode: 'practice',
        queueIds: ['q1', 'deleted_q', 'q2'],
        index: 2,
        snapshots: {
          q1: { selected: ['A'], submitted: true, isCorrect: true, revealed: true },
          deleted_q: { selected: ['B'], submitted: true, isCorrect: false, revealed: true },
        },
        startedAt: 1000,
        updatedAt: 2000,
      });

      expect(localStorage.getItem(ACTIVE_PRACTICE_STORAGE_KEY)).toBeTruthy();

      const loaded = loadActivePracticeSession(new Set(['q1', 'q2']));
      expect(loaded).not.toBeNull();
      expect(loaded?.queueIds).toEqual(['q1', 'q2']);
      expect(loaded?.index).toBe(1);
      expect(Object.keys(loaded?.snapshots ?? {})).toEqual(['q1']);

      clearActivePracticeSession();
      expect(loadActivePracticeSession()).toBeNull();
    });
  });
});
