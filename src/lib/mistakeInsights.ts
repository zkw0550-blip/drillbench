import type { ConfusionPair, MistakeReason } from '../types';
import { generateId } from './utils';

export const CONFUSION_PAIRS_STORAGE_KEY = 'drillbench_confusion_pairs_v1';

export interface MistakeReasonMeta {
  id: MistakeReason;
  label: string;
  short: string;
  color: string;
  bg: string;
}

export const MISTAKE_REASON_LIST: MistakeReasonMeta[] = [
  { id: 'concept', label: '概念混淆', short: '概念', color: 'var(--info)', bg: 'var(--info-soft)' },
  { id: 'memory', label: '记忆不牢', short: '记忆', color: 'var(--medium)', bg: 'var(--medium-soft)' },
  { id: 'careless', label: '审题失误', short: '审题', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  { id: 'trap', label: '干扰陷阱', short: '陷阱', color: 'var(--hard)', bg: 'var(--hard-soft)' },
];

export const MISTAKE_REASON_MAP: Record<MistakeReason, MistakeReasonMeta> = {
  concept: MISTAKE_REASON_LIST[0],
  memory: MISTAKE_REASON_LIST[1],
  careless: MISTAKE_REASON_LIST[2],
  trap: MISTAKE_REASON_LIST[3],
};

export function createSampleConfusionPair(): ConfusionPair {
  return {
    id: generateId('cmp'),
    termA: '人格（Personality）',
    termB: '人格特征（Traits）',
    diffSummary:
      '人格是个体稳定的心理特征总和（整体结构）；人格特征是构成人格的单个维度或特质（如外向性、神经质等），偏向“整体 vs 成分”的关系。',
    questionIds: [],
    createdAt: Date.now(),
  };
}

export function sanitizeConfusionPairs(raw: unknown): ConfusionPair[] {
  if (!Array.isArray(raw)) return [];
  const out: ConfusionPair[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<ConfusionPair>;
    const termA = typeof obj.termA === 'string' ? obj.termA.trim() : '';
    const termB = typeof obj.termB === 'string' ? obj.termB.trim() : '';
    const diffSummary = typeof obj.diffSummary === 'string' ? obj.diffSummary.trim() : '';
    if (!termA || !termB) continue;
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : generateId('cmp'),
      termA: termA.slice(0, 60),
      termB: termB.slice(0, 60),
      diffSummary: diffSummary.slice(0, 500),
      questionIds: Array.isArray(obj.questionIds)
        ? Array.from(new Set(obj.questionIds.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)))
        : [],
      createdAt: typeof obj.createdAt === 'number' && obj.createdAt > 0 ? obj.createdAt : Date.now(),
    });
  }
  return out;
}

export function loadConfusionPairs(): ConfusionPair[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CONFUSION_PAIRS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeConfusionPairs(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveConfusionPairs(pairs: ConfusionPair[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CONFUSION_PAIRS_STORAGE_KEY, JSON.stringify(pairs));
  } catch {
    // ignore storage quota errors
  }
}
