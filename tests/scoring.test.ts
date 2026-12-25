import { describe, expect, it } from 'vitest';
import {
  computeChapterMastery,
  computeStreak,
  computeWeaknessStats,
  evaluateAnswer,
  getWeakChapterQuestionIds,
} from '../src/lib/scoring';
import type { DailyActivity, Question, QuestionProgress } from '../src/types';

describe('scoring engine', () => {
  it('evaluates single, multiple (strict vs partial), and boolean questions', () => {
    expect(evaluateAnswer({ type: 'single', answer: ['B'] }, ['b']).isCorrect).toBe(true);
    expect(evaluateAnswer({ type: 'boolean', answer: ['A'] }, ['B']).isCorrect).toBe(false);

    const multi = { type: 'multiple' as const, answer: ['A', 'C', 'D'] };
    expect(evaluateAnswer(multi, ['D', 'A', 'C'], 'strict', 4)).toEqual({
      isCorrect: true,
      isPartial: false,
      points: 4,
    });
    expect(evaluateAnswer(multi, ['A', 'C'], 'strict', 4)).toEqual({
      isCorrect: false,
      isPartial: false,
      points: 0,
    });
    expect(evaluateAnswer(multi, ['A', 'C'], 'partial', 4)).toEqual({
      isCorrect: false,
      isPartial: true,
      points: 2,
    });
    // Wrong selection cancels partial credit
    expect(evaluateAnswer(multi, ['A', 'B'], 'partial', 4)).toEqual({
      isCorrect: false,
      isPartial: false,
      points: 0,
    });
  });

  it('computes current and longest streaks accurately', () => {
    const logs: Record<string, DailyActivity> = {
      '2026-12-10': { date: '2026-12-10', attempts: 5, correct: 4, studySeconds: 120 },
      '2026-12-11': { date: '2026-12-11', attempts: 8, correct: 7, studySeconds: 200 },
      '2026-12-12': { date: '2026-12-12', attempts: 3, correct: 2, studySeconds: 90 },
      '2026-12-13': { date: '2026-12-13', attempts: 6, correct: 6, studySeconds: 150 },
      '2026-12-21': { date: '2026-12-21', attempts: 4, correct: 3, studySeconds: 80 },
      '2026-12-22': { date: '2026-12-22', attempts: 7, correct: 5, studySeconds: 160 },
    };
    // Even if today (2026-12-23) has no attempts yet, streak from yesterday stays alive
    expect(computeStreak(logs, '2026-12-23')).toEqual({ current: 2, longest: 4 });
    // Active today extends streak to 3
    logs['2026-12-23'] = { date: '2026-12-23', attempts: 1, correct: 1, studySeconds: 20 };
    expect(computeStreak(logs, '2026-12-23')).toEqual({ current: 3, longest: 4 });
  });

  it('sorts weak tags lowest-accuracy first', () => {
    const qs: Question[] = [
      {
        id: '1',
        type: 'single',
        stem: 's1',
        options: [],
        answer: ['A'],
        explanation: '',
        subject: 'CS',
        chapter: '',
        tags: ['DP'],
        difficulty: 'hard',
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: '2',
        type: 'single',
        stem: 's2',
        options: [],
        answer: ['A'],
        explanation: '',
        subject: 'CS',
        chapter: '',
        tags: ['Array'],
        difficulty: 'easy',
        createdAt: 0,
        updatedAt: 0,
      },
    ];
    const progress: Record<string, QuestionProgress> = {
      '1': {
        questionId: '1',
        attempts: 4,
        correctCount: 1,
        wrongCount: 3,
        consecutiveCorrect: 0,
        lastResult: 'wrong',
        inWrongBook: true,
        bookmarked: false,
        note: '',
      },
      '2': {
        questionId: '2',
        attempts: 4,
        correctCount: 4,
        wrongCount: 0,
        consecutiveCorrect: 4,
        lastResult: 'correct',
        inWrongBook: false,
        bookmarked: false,
        note: '',
      },
    };
    const res = computeWeaknessStats(qs, progress);
    expect(res.weakTags[0].name).toBe('DP');
    expect(res.weakTags[0].accuracy).toBe(25);
    expect(res.weakTags[1].name).toBe('Array');
    expect(res.weakTags[1].accuracy).toBe(100);
  });

  it('computes chapter mastery and prioritizes wrong questions in weak chapters', () => {
    const baseQ = {
      type: 'single' as const,
      stem: 's',
      options: [],
      answer: ['A'],
      explanation: '',
      subject: '医学心理学',
      tags: [],
      difficulty: 'medium' as const,
      createdAt: 0,
      updatedAt: 0,
    };
    const qs: Question[] = [
      { ...baseQ, id: 'c1a', chapter: '第1章 绪论' },
      { ...baseQ, id: 'c1b', chapter: '第1章 绪论' },
      { ...baseQ, id: 'c2a', chapter: '第2章 人格' },
      { ...baseQ, id: 'c2b', chapter: '第2章 人格' },
      { ...baseQ, id: 'c3a', chapter: '第3章 应激' },
    ];
    const progress: Record<string, QuestionProgress> = {
      c1a: {
        questionId: 'c1a',
        attempts: 2,
        correctCount: 2,
        wrongCount: 0,
        consecutiveCorrect: 2,
        lastResult: 'correct',
        inWrongBook: false,
        bookmarked: false,
        note: '',
      },
      c2a: {
        questionId: 'c2a',
        attempts: 3,
        correctCount: 1,
        wrongCount: 2,
        consecutiveCorrect: 0,
        lastResult: 'wrong',
        inWrongBook: true,
        bookmarked: false,
        note: '',
      },
      c2b: {
        questionId: 'c2b',
        attempts: 1,
        correctCount: 1,
        wrongCount: 0,
        consecutiveCorrect: 1,
        lastResult: 'correct',
        inWrongBook: false,
        bookmarked: false,
        note: '',
      },
    };
    const chapters = computeChapterMastery(qs, progress);
    expect(chapters[0].name).toBe('第2章 人格');
    expect(chapters[0].isWeak).toBe(true);
    expect(chapters[0].accuracy).toBe(50);
    expect(chapters.find((c) => c.name === '第1章 绪论')?.isWeak).toBe(false);
    expect(chapters.find((c) => c.name === '第3章 应激')?.attemptedQuestions).toBe(0);

    const weakIds = getWeakChapterQuestionIds(chapters, progress);
    expect(weakIds).toEqual(['c2a', 'c2b']);
  });
});
