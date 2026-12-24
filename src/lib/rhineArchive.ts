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
