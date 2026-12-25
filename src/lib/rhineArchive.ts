import type { DailyActivity, Question, QuestionProgress } from '../types';
import { formatDateKey } from './utils';

export interface ArchiveSectorNode {
  id: string;
  code: string;
  indexLabel: string;
  title: string;
  kind: 'chapter' | 'tag' | 'subject';
  questionIds: string[];
  totalQuestions: number;
  attemptedQuestions: number;
  masteredQuestions: number;
  wrongBookCount: number;
  totalAttempts: number;
  correctAttempts: number;
  accuracy: number; // -1 if unattempted, 0..100 otherwise
  coveragePct: number; // 0..100
  completed: boolean;
}

export interface RecentArchiveRow {
  date: string;
  shortDate: string;
  attempts: number;
  correct: number;
  accuracy: number;
  studySeconds: number;
  goalMet: boolean;
  active: boolean;
}

export interface ThirtyDayBar {
  date: string;
  shortDate: string;
  attempts: number;
  correct: number;
  minutes: number;
  accuracy: number | null;
}

const CHINESE_NUMERAL_MAP: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function parseChineseOrder(token: string): number {
  const digits = token.match(/\d+/);
  if (digits) return Number(digits[0]);
  if (token === '十') return 10;
  if (token.startsWith('十') && token.length === 2) {
    return 10 + (CHINESE_NUMERAL_MAP[token[1]] ?? 0);
  }
  const tenIdx = token.indexOf('十');
  if (tenIdx > 0) {
    const tens = CHINESE_NUMERAL_MAP[token[0]] ?? 0;
    const ones = token[tenIdx + 1] ? (CHINESE_NUMERAL_MAP[token[tenIdx + 1]] ?? 0) : 0;
    return tens * 10 + ones;
  }
  return CHINESE_NUMERAL_MAP[token] ?? Number.MAX_SAFE_INTEGER;
}

function extractNaturalOrderKey(title: string): number {
  const chapterMatch = title.match(/第\s*([0-9零一二两三四五六七八九十]+)\s*[章节篇讲单元]/);
  if (chapterMatch) return parseChineseOrder(chapterMatch[1]);
  const leadingNum = title.match(/^\s*(\d+)/);
  if (leadingNum) return Number(leadingNum[1]);
  return Number.MAX_SAFE_INTEGER;
}

function compareSectorTitles(a: string, b: string): number {
  const na = extractNaturalOrderKey(a);
  const nb = extractNaturalOrderKey(b);
  if (na !== nb) return na - nb;
  return a.localeCompare(b, 'zh-CN', { numeric: true });
}

export function buildArchiveSectors(
  questions: Question[],
  progressMap: Record<string, QuestionProgress>,
  filter: 'all' | 'incomplete' = 'all',
  maxCount = 6,
): ArchiveSectorNode[] {
  if (questions.length === 0) return [];

  const chapterSet = new Set(questions.map((q) => q.chapter.trim()).filter(Boolean));
  const subjectSet = new Set(questions.map((q) => q.subject.trim()).filter(Boolean));

  let kind: ArchiveSectorNode['kind'] = 'subject';
  const groupFn = (q: Question): string => {
    if (chapterSet.size >= 2) {
      kind = 'chapter';
      return q.chapter.trim() || '未分章节';
    }
    if (subjectSet.size >= 2) {
      kind = 'subject';
      return q.subject.trim() || '未分类科目';
    }
    const firstTag = q.tags.find((t) => t.trim());
    if (firstTag) {
      kind = 'tag';
      return firstTag.trim();
    }
    kind = chapterSet.size === 1 ? 'chapter' : 'subject';
    return q.chapter.trim() || q.subject.trim() || '综合档案';
  };

  // Pre-determine kind cleanly before looping
  if (chapterSet.size >= 2) kind = 'chapter';
  else if (subjectSet.size >= 2) kind = 'subject';
  else if (questions.some((q) => q.tags.some((t) => t.trim()))) kind = 'tag';
  else kind = chapterSet.size === 1 ? 'chapter' : 'subject';

  const groups = new Map<string, Question[]>();
  for (const q of questions) {
    const label = groupFn(q);
    const list = groups.get(label);
    if (list) list.push(q);
    else groups.set(label, [q]);
  }

  let nodes: Omit<ArchiveSectorNode, 'code' | 'indexLabel'>[] = Array.from(groups.entries()).map(
    ([title, list]) => {
      let attemptedQuestions = 0;
      let masteredQuestions = 0;
      let wrongBookCount = 0;
      let totalAttempts = 0;
      let correctAttempts = 0;

      for (const q of list) {
        const prog = progressMap[q.id];
        if (prog && prog.attempts > 0) {
          attemptedQuestions += 1;
          totalAttempts += prog.attempts;
          correctAttempts += prog.correctCount;
          if (prog.lastResult === 'correct') masteredQuestions += 1;
        }
        if (prog?.inWrongBook) wrongBookCount += 1;
      }

      const totalQuestions = list.length;
      const accuracy =
        totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : -1;
      const coveragePct =
        totalQuestions > 0 ? Math.round((attemptedQuestions / totalQuestions) * 100) : 0;
      const completed =
        totalQuestions > 0 && attemptedQuestions === totalQuestions && wrongBookCount === 0;

      return {
        id: `${kind}:${title}`,
        title,
        kind,
        questionIds: list.map((q) => q.id),
        totalQuestions,
        attemptedQuestions,
        masteredQuestions,
        wrongBookCount,
        totalAttempts,
        correctAttempts,
        accuracy,
        coveragePct,
        completed,
      };
    },
  );

  if (filter === 'incomplete') {
    nodes = nodes.filter((n) => !n.completed);
    nodes.sort((a, b) => {
      if (b.wrongBookCount !== a.wrongBookCount) return b.wrongBookCount - a.wrongBookCount;
      const aAcc = a.accuracy >= 0 ? a.accuracy : 101;
      const bAcc = b.accuracy >= 0 ? b.accuracy : 101;
      if (aAcc !== bAcc) return aAcc - bAcc;
      return compareSectorTitles(a.title, b.title);
    });
  } else {
    nodes.sort((a, b) => compareSectorTitles(a.title, b.title));
  }

  const sliced = maxCount > 0 ? nodes.slice(0, maxCount) : nodes;
  return sliced.map((node, idx) => {
    const label = String(idx + 1).padStart(2, '0');
    return {
      ...node,
      code: `SEC.${label}`,
      indexLabel: label,
    };
  });
}

export function buildRecentArchiveMatrix(
  dailyLogs: Record<string, DailyActivity>,
  dailyGoal: number,
  days = 5,
  today: Date = new Date(),
): RecentArchiveRow[] {
  const goal = Math.max(1, dailyGoal);
  const out: RecentArchiveRow[] = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    d.setDate(d.getDate() - i);
    const key = formatDateKey(d);
    const log = dailyLogs[key];
    const attempts = log?.attempts ?? 0;
    const correct = log?.correct ?? 0;
    const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
    out.push({
      date: key,
      shortDate: `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`,
      attempts,
      correct,
      accuracy,
      studySeconds: log?.studySeconds ?? 0,
      goalMet: attempts >= goal,
      active: attempts > 0,
    });
  }
  return out;
}

export function buildThirtyDayBars(
  dailyLogs: Record<string, DailyActivity>,
  today: Date = new Date(),
): ThirtyDayBar[] {
  const out: ThirtyDayBar[] = [];
  for (let i = 29; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    d.setDate(d.getDate() - i);
    const key = formatDateKey(d);
    const log = dailyLogs[key];
    const attempts = log?.attempts ?? 0;
    const correct = log?.correct ?? 0;
    const studySeconds = log?.studySeconds ?? 0;
    out.push({
      date: key,
      shortDate: `${d.getMonth() + 1}/${d.getDate()}`,
      attempts,
      correct,
      minutes: studySeconds > 0 ? Math.max(1, Math.round(studySeconds / 60)) : 0,
      accuracy: attempts > 0 ? Math.round((correct / attempts) * 100) : null,
    });
  }
  return out;
}

export function formatStudyHours(totalSeconds: number): {
  value: string;
  unit: string;
  breakdown: string;
} {
  const safe = Math.max(0, Math.round(totalSeconds));
  const totalMinutes = Math.floor(safe / 60);
  const days = Math.floor(totalMinutes / 1440);
  const remHours = Math.floor((totalMinutes % 1440) / 60);
  const remMinutes = totalMinutes % 60;

  const breakdown =
    days > 0
      ? `${days} 天 ${String(remHours).padStart(2, '0')} 小时 ${String(remMinutes).padStart(2, '0')} 分钟`
      : `${remHours} 小时 ${String(remMinutes).padStart(2, '0')} 分钟`;

  if (safe >= 3600) {
    return {
      value: (safe / 3600).toFixed(2),
      unit: 'h',
      breakdown,
    };
  }
  return {
    value: (safe / 60).toFixed(1),
    unit: 'm',
    breakdown,
  };
}

export type MatrixBreakdownMode = 'chapter' | 'difficulty' | 'type' | 'wrong';

export interface MatrixSlice {
  id: string;
  label: string;
  count: number;
  attempted: number;
  mastered: number;
  wrongCount: number;
  accuracy: number; // -1 if unattempted, 0..100
  pct: number; // share of total (0..100)
  color: string;
  questionIds: string[];
}

export interface MatrixBreakdownResult {
  mode: MatrixBreakdownMode;
  total: number;
  mastered: number;
  wrongTotal: number;
  slices: MatrixSlice[];
}

const MATRIX_PALETTE = [
  'var(--ink-invert-bg)',
  'var(--rhine-taupe)',
  'var(--rhine-lime)',
  'var(--accent)',
  'var(--info)',
  '#6e737b',
];

function summarizeGroup(
  id: string,
  label: string,
  list: Question[],
  progressMap: Record<string, QuestionProgress>,
  total: number,
  color: string,
): MatrixSlice {
  let attempted = 0;
  let mastered = 0;
  let wrongCount = 0;
  let totalAttempts = 0;
  let correctAttempts = 0;

  for (const q of list) {
    const p = progressMap[q.id];
    if (p && p.attempts > 0) {
      attempted += 1;
      totalAttempts += p.attempts;
      correctAttempts += p.correctCount;
      if (p.lastResult === 'correct') mastered += 1;
    }
    if (p?.inWrongBook) wrongCount += 1;
  }

  return {
    id,
    label,
    count: list.length,
    attempted,
    mastered,
    wrongCount,
    accuracy: totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : -1,
    pct: total > 0 ? Math.round((list.length / total) * 100) : 0,
    color,
    questionIds: list.map((q) => q.id),
  };
}

export function buildMatrixBreakdown(
  questions: Question[],
  progressMap: Record<string, QuestionProgress>,
  mode: MatrixBreakdownMode,
): MatrixBreakdownResult {
  if (questions.length === 0) {
    return { mode, total: 0, mastered: 0, wrongTotal: 0, slices: [] };
  }

  const computeTotals = (pool: Question[]) => {
    let mastered = 0;
    let wrongTotal = 0;
    for (const q of pool) {
      const p = progressMap[q.id];
      if (p?.lastResult === 'correct') mastered += 1;
      if (p?.inWrongBook) wrongTotal += 1;
    }
    return { mastered, wrongTotal };
  };

  if (mode === 'difficulty') {
    const groups: Array<{ id: string; label: string; color: string; list: Question[] }> = [
      { id: 'diff:easy', label: '简单', color: 'var(--rhine-lime)', list: [] },
      { id: 'diff:medium', label: '中等', color: 'var(--rhine-taupe)', list: [] },
      { id: 'diff:hard', label: '困难', color: 'var(--ink-invert-bg)', list: [] },
    ];
    for (const q of questions) {
      if (q.difficulty === 'easy') groups[0].list.push(q);
      else if (q.difficulty === 'hard') groups[2].list.push(q);
      else groups[1].list.push(q);
    }
    const { mastered, wrongTotal } = computeTotals(questions);
    const slices = groups
      .filter((g) => g.list.length > 0)
      .map((g) => summarizeGroup(g.id, g.label, g.list, progressMap, questions.length, g.color));
    return { mode, total: questions.length, mastered, wrongTotal, slices };
  }

  if (mode === 'type') {
    const groups: Array<{ id: string; label: string; color: string; list: Question[] }> = [
      { id: 'type:single', label: '单选题', color: 'var(--ink-invert-bg)', list: [] },
      { id: 'type:multiple', label: '多选题', color: 'var(--accent)', list: [] },
      { id: 'type:boolean', label: '判断题', color: 'var(--rhine-taupe)', list: [] },
    ];
    for (const q of questions) {
      if (q.type === 'multiple') groups[1].list.push(q);
      else if (q.type === 'boolean') groups[2].list.push(q);
      else groups[0].list.push(q);
    }
    const { mastered, wrongTotal } = computeTotals(questions);
    const slices = groups
      .filter((g) => g.list.length > 0)
      .map((g) => summarizeGroup(g.id, g.label, g.list, progressMap, questions.length, g.color));
    return { mode, total: questions.length, mastered, wrongTotal, slices };
  }

  const pool =
    mode === 'wrong' ? questions.filter((q) => Boolean(progressMap[q.id]?.inWrongBook)) : questions;
  if (pool.length === 0) {
    return { mode, total: 0, mastered: 0, wrongTotal: 0, slices: [] };
  }

  const chapterSet = new Set(pool.map((q) => q.chapter.trim()).filter(Boolean));
  const subjectSet = new Set(pool.map((q) => q.subject.trim()).filter(Boolean));
  const map = new Map<string, Question[]>();
  for (const q of pool) {
    const key =
      chapterSet.size >= 2
        ? q.chapter.trim() || '未分章节'
        : subjectSet.size >= 2
          ? q.subject.trim() || '未分类科目'
          : q.tags.find((t) => t.trim())?.trim() || q.chapter.trim() || q.subject.trim() || '综合题库';
    const list = map.get(key);
    if (list) list.push(q);
    else map.set(key, [q]);
  }

  const sortedEntries = Array.from(map.entries()).sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return compareSectorTitles(a[0], b[0]);
  });

  const topEntries = sortedEntries.slice(0, 5);
  const restEntries = sortedEntries.slice(5);
  if (restEntries.length === 1) {
    topEntries.push(restEntries[0]);
  } else if (restEntries.length > 1) {
    topEntries.push(['其他章节', restEntries.flatMap(([, list]) => list)]);
  }

  const { mastered, wrongTotal } = computeTotals(pool);
  const prefix = mode === 'wrong' ? 'wrong:' : 'chapter:';
  const slices = topEntries.map(([label, list], idx) =>
    summarizeGroup(
      `${prefix}${label}`,
      label,
      list,
      progressMap,
      pool.length,
      MATRIX_PALETTE[idx % MATRIX_PALETTE.length],
    ),
  );

  return { mode, total: pool.length, mastered, wrongTotal, slices };
}

// Parametric angles on the figure-eight Möbius curve matching CALLOUT_SLOTS[0..5]
// (left-top, left-mid, left-bottom, right-top, right-mid, right-bottom)
export const MOBIUS_SECTOR_ANGLES = [
  1.75 * Math.PI, // SEC.01: Left-Top
  1.5 * Math.PI, // SEC.02: Left-Mid
  1.25 * Math.PI, // SEC.03: Left-Bottom
  0.75 * Math.PI, // SEC.04: Right-Top
  0.5 * Math.PI, // SEC.05: Right-Mid
  0.25 * Math.PI, // SEC.06: Right-Bottom
] as const;

export const MOBIUS_SECTOR_HALF_SPAN = 0.19 * Math.PI;

export function computeMobiusArcIntensity(t: number, sectorIndex: number): number {
  if (sectorIndex < 0 || sectorIndex >= MOBIUS_SECTOR_ANGLES.length) return 0;
  const twoPi = Math.PI * 2;
  const normT = ((t % twoPi) + twoPi) % twoPi;
  const center = MOBIUS_SECTOR_ANGLES[sectorIndex];
  const rawDiff = Math.abs(normT - center);
  const dist = rawDiff > Math.PI ? twoPi - rawDiff : rawDiff;
  if (dist >= MOBIUS_SECTOR_HALF_SPAN) return 0;
  return 0.5 * (1 + Math.cos((dist / MOBIUS_SECTOR_HALF_SPAN) * Math.PI));
}
