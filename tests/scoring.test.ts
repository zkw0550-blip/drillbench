import { describe, expect, it } from 'vitest';
import {
  computeStreak,
  computeWeaknessStats,
  evaluateAnswer,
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
});
