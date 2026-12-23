import type {
  DailyActivity,
  Difficulty,
  ExamScoringRule,
  Question,
  QuestionProgress,
} from '../types';
import { formatDateKey, parseDateKey } from './utils';

export function normalizeAnswer(ans: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of ans) {
    const clean = item.trim().toUpperCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.sort();
}

export interface AnswerEvaluation {
  isCorrect: boolean;
  isPartial: boolean;
  points: number;
}

export function evaluateAnswer(
  question: Pick<Question, 'type' | 'answer'>,
  userAnswer: string[],
  rule: ExamScoringRule = 'strict',
  maxPoints = 1,
): AnswerEvaluation {
  const expected = normalizeAnswer(question.answer);
  const actual = normalizeAnswer(userAnswer);

  if (expected.length === 0 || actual.length === 0) {
    return { isCorrect: false, isPartial: false, points: 0 };
  }

  const isExact =
    expected.length === actual.length && expected.every((val, idx) => val === actual[idx]);

  if (isExact) {
    return { isCorrect: true, isPartial: false, points: maxPoints };
  }

  if (question.type === 'multiple' && rule === 'partial') {
    const expectedSet = new Set(expected);
    const allInExpected = actual.every((val) => expectedSet.has(val));
    if (allInExpected && actual.length < expected.length) {
      return {
        isCorrect: false,
        isPartial: true,
        points: Math.round(maxPoints * 50) / 100,
      };
    }
  }

  return { isCorrect: false, isPartial: false, points: 0 };
}

export function computeStreak(
  dailyLogs: Record<string, DailyActivity>,
  todayStr: string = formatDateKey(),
): { current: number; longest: number } {
  const activeDates = Object.values(dailyLogs)
    .filter((d) => d.attempts > 0)
    .map((d) => d.date)
    .sort();

  if (activeDates.length === 0) {
    return { current: 0, longest: 0 };
  }

  const activeSet = new Set(activeDates);

  // Current streak: start from today if active, otherwise yesterday
  let cursor = parseDateKey(todayStr);
  if (!activeSet.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let current = 0;
  while (activeSet.has(formatDateKey(cursor))) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Longest streak across all history
  let longest = 0;
  let run = 0;
  let prevTime: number | null = null;
  for (const ds of activeDates) {
    const dt = parseDateKey(ds);
    const dayTime = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
    if (prevTime !== null) {
      const diffDays = Math.round((dayTime - prevTime) / 86_400_000);
      run = diffDays === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prevTime = dayTime;
  }

  return { current, longest };
}

export interface GroupAccuracyStat {
  name: string;
  totalQuestions: number;
  attemptedQuestions: number;
  totalAttempts: number;
  correctAttempts: number;
  wrongCount: number;
  accuracy: number; // 0..100
}

export interface DifficultyStat {
  difficulty: Difficulty;
  total: number;
  attempted: number;
  mastered: number;
  attempts: number;
  correct: number;
  accuracy: number;
}

export interface WeaknessStats {
  weakTags: GroupAccuracyStat[];
  weakSubjects: GroupAccuracyStat[];
  difficultyStats: DifficultyStat[];
}

export function computeWeaknessStats(
  questions: Question[],
  progressMap: Record<string, QuestionProgress>,
): WeaknessStats {
  const tagMap = new Map<string, Omit<GroupAccuracyStat, 'accuracy'>>();
  const subjectMap = new Map<string, Omit<GroupAccuracyStat, 'accuracy'>>();
  const diffMap = new Map<Difficulty, Omit<DifficultyStat, 'accuracy'>>([
    ['easy', { difficulty: 'easy', total: 0, attempted: 0, mastered: 0, attempts: 0, correct: 0 }],
    ['medium', { difficulty: 'medium', total: 0, attempted: 0, mastered: 0, attempts: 0, correct: 0 }],
    ['hard', { difficulty: 'hard', total: 0, attempted: 0, mastered: 0, attempts: 0, correct: 0 }],
  ]);

  const touch = (
    map: Map<string, Omit<GroupAccuracyStat, 'accuracy'>>,
    key: string,
    prog: QuestionProgress | undefined,
  ) => {
    const entry = map.get(key) ?? {
      name: key,
      totalQuestions: 0,
      attemptedQuestions: 0,
      totalAttempts: 0,
      correctAttempts: 0,
      wrongCount: 0,
    };
    entry.totalQuestions += 1;
    if (prog && prog.attempts > 0) {
      entry.attemptedQuestions += 1;
      entry.totalAttempts += prog.attempts;
      entry.correctAttempts += prog.correctCount;
      entry.wrongCount += prog.wrongCount;
    }
    map.set(key, entry);
  };

  for (const q of questions) {
    const prog = progressMap[q.id];
    const subjectName = q.subject || '未分类';
    touch(subjectMap, subjectName, prog);

    const uniqueTags = Array.from(new Set(q.tags.filter((t) => t.trim())));
    for (const tag of uniqueTags) {
      touch(tagMap, tag, prog);
    }

    const ds = diffMap.get(q.difficulty);
    if (ds) {
      ds.total += 1;
      if (prog && prog.attempts > 0) {
        ds.attempted += 1;
        ds.attempts += prog.attempts;
        ds.correct += prog.correctCount;
        if (prog.lastResult === 'correct') {
          ds.mastered += 1;
        }
      }
    }
  }

  const finalize = (map: Map<string, Omit<GroupAccuracyStat, 'accuracy'>>): GroupAccuracyStat[] =>
    Array.from(map.values())
      .map((item) => ({
        ...item,
        accuracy:
          item.totalAttempts > 0
            ? Math.round((item.correctAttempts / item.totalAttempts) * 100)
            : -1,
      }))
      .sort((a, b) => {
        const aAttempted = a.totalAttempts > 0 ? 0 : 1;
        const bAttempted = b.totalAttempts > 0 ? 0 : 1;
        if (aAttempted !== bAttempted) return aAttempted - bAttempted;
        if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
        return b.wrongCount - a.wrongCount;
      });

  const difficultyStats: DifficultyStat[] = (['easy', 'medium', 'hard'] as Difficulty[]).map(
    (d) => {
      const s = diffMap.get(d)!;
      return {
        ...s,
        accuracy: s.attempts > 0 ? Math.round((s.correct / s.attempts) * 100) : 0,
      };
    },
  );

  return {
    weakTags: finalize(tagMap),
    weakSubjects: finalize(subjectMap),
    difficultyStats,
  };
}
