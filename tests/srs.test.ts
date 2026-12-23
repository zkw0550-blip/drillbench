import { describe, expect, it } from 'vitest';
import {
  applySRSRating,
  createInitialSRS,
  getDueQuestionIds,
  getSevenDayForecast,
} from '../src/lib/srs';
import type { Question, QuestionProgress } from '../src/types';

const DAY_MS = 86_400_000;
const BASE_NOW = new Date(2026, 11, 23, 10, 0, 0).getTime();

describe('SM-2 spaced repetition engine', () => {
  it('progresses intervals accurately on Good (3) rating', () => {
    const s1 = applySRSRating(undefined, 3, BASE_NOW);
    expect(s1.repetitions).toBe(1);
    expect(s1.intervalDays).toBe(1);

    const s2 = applySRSRating(s1, 3, BASE_NOW + DAY_MS);
    expect(s2.repetitions).toBe(2);
    expect(s2.intervalDays).toBe(3);

    const s3 = applySRSRating(s2, 3, BASE_NOW + 4 * DAY_MS);
    expect(s3.repetitions).toBe(3);
    expect(s3.intervalDays).toBe(7);

    const s4 = applySRSRating(s3, 3, BASE_NOW + 11 * DAY_MS);
    expect(s4.intervalDays).toBeGreaterThanOrEqual(15);
  });

  it('resets streak and clamps ease factor on repeated Again (1) ratings', () => {
    let state = applySRSRating(undefined, 4, BASE_NOW);
    expect(state.intervalDays).toBe(4);
    for (let i = 0; i < 10; i++) {
      state = applySRSRating(state, 1, BASE_NOW);
    }
    expect(state.repetitions).toBe(0);
    expect(state.intervalDays).toBe(0);
    expect(state.easeFactor).toBe(1.3);
  });

  it('computes due queue and 7-day forecast buckets', () => {
    const qs: Question[] = ['a', 'b', 'c'].map((id) => ({
      id,
      type: 'single',
      stem: id,
      options: [],
      answer: ['A'],
      explanation: '',
      subject: 's',
      chapter: '',
      tags: [],
      difficulty: 'easy',
      createdAt: 0,
      updatedAt: 0,
    }));

    const progressMap: Record<string, QuestionProgress> = {
      a: {
        questionId: 'a',
        attempts: 1,
        correctCount: 0,
        wrongCount: 1,
        consecutiveCorrect: 0,
        inWrongBook: true,
        bookmarked: false,
        note: '',
        srs: createInitialSRS(BASE_NOW - DAY_MS), // overdue
      },
      b: {
        questionId: 'b',
        attempts: 1,
        correctCount: 1,
        wrongCount: 0,
        consecutiveCorrect: 1,
        inWrongBook: false,
        bookmarked: false,
        note: '',
        srs: applySRSRating(undefined, 3, BASE_NOW), // due in 1 day
      },
      c: {
        questionId: 'c',
        attempts: 1,
        correctCount: 1,
        wrongCount: 0,
        consecutiveCorrect: 1,
        inWrongBook: false,
        bookmarked: false,
        note: '',
        srs: applySRSRating(undefined, 4, BASE_NOW), // due in 4 days
      },
    };

    expect(getDueQuestionIds(qs, progressMap, BASE_NOW)).toEqual(['a']);
    const forecast = getSevenDayForecast(qs, progressMap, BASE_NOW);
    expect(forecast).toHaveLength(7);
    expect(forecast[0].count).toBe(1);
    expect(forecast[1].count).toBe(1);
    expect(forecast[4].count).toBe(1);
  });
});
