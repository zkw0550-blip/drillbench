import type { Question, QuestionProgress, SRSRating, SRSState } from '../types';
import { formatDateKey } from './utils';

const DAY_MS = 86_400_000;

function startOfDay(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function endOfDay(timestamp: number): number {
  return startOfDay(timestamp) + DAY_MS - 1;
}

export function createInitialSRS(now: number = Date.now()): SRSState {
  return {
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    nextReviewAt: now,
  };
}

function clampEase(ease: number): number {
  return Math.round(Math.min(2.8, Math.max(1.3, ease)) * 100) / 100;
}

export function applySRSRating(
  current: SRSState | undefined,
  rating: SRSRating,
  now: number = Date.now(),
): SRSState {
  const prev = current ?? createInitialSRS(now);
  let { repetitions, intervalDays, easeFactor } = prev;

  if (rating === 1) {
    // Again: reset streak, re-queue for today/tomorrow (10 min later inside current day)
    repetitions = 0;
    intervalDays = 0;
    easeFactor = clampEase(easeFactor - 0.2);
    return {
      repetitions,
      intervalDays,
      easeFactor,
      lastReviewedAt: now,
      nextReviewAt: now + 10 * 60 * 1000,
    };
  }

  if (rating === 2) {
    // Hard
    easeFactor = clampEase(easeFactor - 0.14);
    if (repetitions === 0) {
      intervalDays = 1;
      repetitions = 1;
    } else if (repetitions === 1) {
      intervalDays = 2;
      repetitions = 2;
    } else {
      intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * 1.2));
      repetitions += 1;
    }
  } else if (rating === 3) {
    // Good (classic SM-2 progression)
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 3;
    } else if (repetitions === 2) {
      intervalDays = 7;
    } else {
      intervalDays = Math.max(intervalDays + 2, Math.round(intervalDays * easeFactor));
    }
    repetitions += 1;
  } else {
    // Easy
    easeFactor = clampEase(easeFactor + 0.15);
    if (repetitions === 0) {
      intervalDays = 4;
    } else if (repetitions === 1) {
      intervalDays = 7;
    } else {
      intervalDays = Math.max(intervalDays + 4, Math.round(intervalDays * easeFactor * 1.3));
    }
    repetitions += 1;
  }

  const nextDayStart = startOfDay(now) + intervalDays * DAY_MS;
  return {
    repetitions,
    intervalDays,
    easeFactor,
    lastReviewedAt: now,
    nextReviewAt: nextDayStart,
  };
}

export function formatIntervalLabel(intervalDays: number): string {
  if (intervalDays <= 0) return '今天';
  if (intervalDays < 30) return `${intervalDays} 天`;
  if (intervalDays < 365) {
    const months = Math.round((intervalDays / 30) * 10) / 10;
    return `${months} 个月`;
  }
  const years = Math.round((intervalDays / 365) * 10) / 10;
  return `${years} 年`;
}

export function previewIntervals(
  current: SRSState | undefined,
  now: number = Date.now(),
): Record<SRSRating, string> {
  return {
    1: formatIntervalLabel(applySRSRating(current, 1, now).intervalDays),
    2: formatIntervalLabel(applySRSRating(current, 2, now).intervalDays),
    3: formatIntervalLabel(applySRSRating(current, 3, now).intervalDays),
    4: formatIntervalLabel(applySRSRating(current, 4, now).intervalDays),
  };
}

export function getDueQuestionIds(
  questions: Question[],
  progressMap: Record<string, QuestionProgress>,
  now: number = Date.now(),
): string[] {
  const limit = endOfDay(now);
  const due: Array<{ id: string; nextReviewAt: number }> = [];
  for (const q of questions) {
    const srs = progressMap[q.id]?.srs;
    if (srs && srs.nextReviewAt <= limit) {
      due.push({ id: q.id, nextReviewAt: srs.nextReviewAt });
    }
  }
  due.sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  return due.map((d) => d.id);
}

export interface ForecastDay {
  date: string;
  label: string;
  count: number;
  isToday: boolean;
}

export function getSevenDayForecast(
  questions: Question[],
  progressMap: Record<string, QuestionProgress>,
  now: number = Date.now(),
): ForecastDay[] {
  const todayStart = startOfDay(now);
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const buckets: ForecastDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(todayStart + i * DAY_MS);
    return {
      date: formatDateKey(d),
      label: i === 0 ? '今天' : i === 1 ? '明天' : `周${weekdays[d.getDay()]}`,
      count: 0,
      isToday: i === 0,
    };
  });

  for (const q of questions) {
    const srs = progressMap[q.id]?.srs;
    if (!srs) continue;
    const dueStart = startOfDay(srs.nextReviewAt);
    const diffDays = Math.floor((dueStart - todayStart) / DAY_MS);
    if (diffDays <= 0) {
      buckets[0].count += 1;
    } else if (diffDays < 7) {
      buckets[diffDays].count += 1;
    }
  }

  return buckets;
}
