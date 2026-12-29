import type { Question, QuestionOption, QuestionType } from '../types';
import { generateId, normalizeStemFingerprint } from './utils';

export type ImportDuplicateStrategy = 'update' | 'skip' | 'append';

export type IncomingQuestion = Omit<Question, 'id' | 'createdAt' | 'updatedAt'>;

export interface PlanImportOptions {
  now?: number;
  pruneMissingInSameSubject?: boolean;
  pruneTargetSubjects?: string[];
}

export interface MergeImportResult {
  toInsert: Question[];
  toUpdate: Question[];
  missingInSameSubject: Question[];
  toDelete: Question[];
  toDeleteIds: string[];
  affectedSubjects: string[];
  added: number;
  updated: number;
  skipped: number;
  deleted: number;
}

function normalizeOptionText(text: string): string {
  return text
    .replace(/\s+/g, '')
    .replace(/[，。；：！？、“”‘’（）()\[\]【】,.!?;:'"`]/g, '')
    .toLowerCase();
}

function buildStemKey(type: QuestionType, stem: string): string {
  const fp = normalizeStemFingerprint(stem);
  return fp ? `${type}|${fp}` : '';
}

function buildFullKey(type: QuestionType, stem: string, options: QuestionOption[]): string {
  const fp = normalizeStemFingerprint(stem);
  if (!fp) return '';
  const optsFp = options
    .map((o) => normalizeOptionText(o.text))
    .filter(Boolean)
    .sort()
    .join('|');
  return `${type}|${fp}|${optsFp}`;
}

function computeOptionOverlap(a: QuestionOption[], b: QuestionOption[]): number {
  const setA = new Set(a.map((o) => normalizeOptionText(o.text)).filter(Boolean));
  const setB = new Set(b.map((o) => normalizeOptionText(o.text)).filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const x of setA) {
    if (setB.has(x)) inter += 1;
  }
  return inter / Math.max(setA.size, setB.size);
}

/**
 * Plan how incoming questions merge with existing questions in IndexedDB.
 * - 'update': Match existing questions in place (preserving id, createdAt, and all progress/wrong-book/bookmark/SRS data),
 *             updating stem/options/answer/explanation/metadata; insert unmatched questions; skip intra-batch duplicates.
 * - 'skip':   Skip matching existing questions and intra-batch duplicates; insert only new ones.
 * - 'append': Insert every incoming question as a brand-new record with a fresh id.
 */
export function planQuestionImport(
  existing: Question[],
  incoming: IncomingQuestion[],
  strategy: ImportDuplicateStrategy,
  nowOrOptions: number | PlanImportOptions = Date.now(),
): MergeImportResult {
  const opts: PlanImportOptions =
    typeof nowOrOptions === 'number' ? { now: nowOrOptions } : nowOrOptions;
  const now = opts.now ?? Date.now();
  const pruneMissingInSameSubject = Boolean(opts.pruneMissingInSameSubject);

  const affectedSubjects = opts.pruneTargetSubjects
    ? Array.from(new Set(opts.pruneTargetSubjects.map((s) => s.trim()).filter(Boolean)))
    : Array.from(new Set(incoming.map((q) => q.subject.trim()).filter(Boolean)));

  const toInsert: Question[] = [];
  const toUpdate: Question[] = [];
  let skipped = 0;

  if (strategy === 'append') {
    incoming.forEach((raw, idx) => {
      toInsert.push({
        ...raw,
        id: generateId('q'),
        createdAt: now + idx,
        updatedAt: now + idx,
      });
    });
    return {
      toInsert,
      toUpdate,
      missingInSameSubject: [],
      toDelete: [],
      toDeleteIds: [],
      affectedSubjects,
      added: toInsert.length,
      updated: 0,
      skipped: 0,
      deleted: 0,
    };
  }

  const byFullKey = new Map<string, Question[]>();
  const byStemKey = new Map<string, Question[]>();
  for (const q of existing) {
    const fk = buildFullKey(q.type, q.stem, q.options);
    if (fk) {
      const list = byFullKey.get(fk);
      if (list) list.push(q);
      else byFullKey.set(fk, [q]);
    }
    const sk = buildStemKey(q.type, q.stem);
    if (sk) {
      const list = byStemKey.get(sk);
      if (list) list.push(q);
      else byStemKey.set(sk, [q]);
    }
  }

  const matchedExistingIds = new Set<string>();
  const batchFullKeys = new Set<string>();

  const findMatch = (raw: IncomingQuestion): Question | null => {
    const rawSubj = raw.subject.trim();
    const fk = buildFullKey(raw.type, raw.stem, raw.options);
    if (fk) {
      const exactList = byFullKey.get(fk);
      if (exactList) {
        const sameSubjHit = exactList.find(
          (q) => !matchedExistingIds.has(q.id) && q.subject.trim() === rawSubj,
        );
        if (sameSubjHit) return sameSubjHit;
        const hit = exactList.find((q) => !matchedExistingIds.has(q.id));
        if (hit) return hit;
      }
    }

    const sk = buildStemKey(raw.type, raw.stem);
    if (!sk) return null;
    const candidates = (byStemKey.get(sk) ?? []).filter((q) => !matchedExistingIds.has(q.id));
    if (candidates.length === 0) return null;

    if (raw.type === 'boolean') {
      return candidates.find((q) => q.subject.trim() === rawSubj) ?? candidates[0];
    }

    let best: Question | null = null;
    let bestOverlap = 0;
    let bestSameSubj = false;
    for (const cand of candidates) {
      const ov = computeOptionOverlap(cand.options, raw.options);
      const sameSubj = cand.subject.trim() === rawSubj;
      if (
        ov > bestOverlap ||
        (ov === bestOverlap && ov > 0 && sameSubj && !bestSameSubj)
      ) {
        bestOverlap = ov;
        best = cand;
        bestSameSubj = sameSubj;
      }
    }

    if (best && (bestOverlap >= 0.5 || (candidates.length === 1 && bestOverlap >= 0.25))) {
      return best;
    }
    return null;
  };

  incoming.forEach((raw, idx) => {
    const fk = buildFullKey(raw.type, raw.stem, raw.options);
    const matched = findMatch(raw);

    if (matched) {
      matchedExistingIds.add(matched.id);
      if (fk) batchFullKeys.add(fk);
      if (strategy === 'update') {
        toUpdate.push({
          ...matched,
          stem: raw.stem,
          options: raw.options.length > 0 ? raw.options : matched.options,
          answer: raw.answer.length > 0 ? raw.answer : matched.answer,
          explanation: raw.explanation.trim() || matched.explanation,
          subject: raw.subject || matched.subject,
          chapter: raw.chapter || matched.chapter,
          difficulty: raw.difficulty || matched.difficulty,
          tags: raw.tags.length > 0 ? raw.tags : matched.tags,
          textbookRef: raw.textbookRef?.trim() || matched.textbookRef,
          source: raw.source || matched.source,
          updatedAt: now + idx,
        });
      } else {
        skipped += 1;
      }
      return;
    }

    if (fk && batchFullKeys.has(fk)) {
      skipped += 1;
      return;
    }
    if (fk) batchFullKeys.add(fk);

    toInsert.push({
      ...raw,
      id: generateId('q'),
      createdAt: now + idx,
      updatedAt: now + idx,
    });
  });

  const subjectSet = new Set(affectedSubjects);
  const missingInSameSubject =
    incoming.length > 0 && subjectSet.size > 0
      ? existing.filter((q) => subjectSet.has(q.subject.trim()) && !matchedExistingIds.has(q.id))
      : [];
  const toDelete = pruneMissingInSameSubject ? missingInSameSubject : [];
  const toDeleteIds = toDelete.map((q) => q.id);

  return {
    toInsert,
    toUpdate,
    missingInSameSubject,
    toDelete,
    toDeleteIds,
    affectedSubjects,
    added: toInsert.length,
    updated: toUpdate.length,
    skipped,
    deleted: toDeleteIds.length,
  };
}
