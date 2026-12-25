import type { QuestionProgress, SessionItemResult, SessionRecord } from '../types';
import { deleteDraft, getDraft, putDraft } from './db';

export const ACTIVE_PRACTICE_STORAGE_KEY = 'drillbench_active_practice_v1';
export const ACTIVE_REVIEW_STORAGE_KEY = 'drillbench_active_review_v1';

export interface AttemptSnapshot {
  selected: string[];
  submitted: boolean;
  isCorrect?: boolean;
  revealed: boolean;
  autoRemovedHint?: boolean;
  fromHistory?: boolean;
}

export interface ActivePracticeSession {
  version: 1;
  sessionId: string;
  title: string;
  mode: 'practice' | 'wrong';
  queueIds: string[];
  index: number;
  snapshots: Record<string, AttemptSnapshot>;
  startedAt: number;
  updatedAt: number;
  paused?: boolean;
}

export interface ActiveReviewSession {
  version: 1;
  sessionId: string;
  title: string;
  queueIds: string[];
  initialTotal: number;
  startedAt: number;
  updatedAt: number;
  reviewedCount: number;
  items: Record<string, SessionItemResult>;
}

export function hydratePracticeSnapshots(
  queueIds: string[],
  progressMap: Record<string, QuestionProgress>,
  preserveHistory: boolean,
): { snapshots: Record<string, AttemptSnapshot>; initialIndex: number } {
  if (!preserveHistory) {
    return { snapshots: {}, initialIndex: 0 };
  }

  const snapshots: Record<string, AttemptSnapshot> = {};
  let firstUnanswered = -1;

  for (let i = 0; i < queueIds.length; i += 1) {
    const id = queueIds[i];
    const prog = progressMap[id];
    if (prog && prog.attempts > 0 && prog.lastUserAnswer && prog.lastUserAnswer.length > 0) {
      snapshots[id] = {
        selected: prog.lastUserAnswer.slice(),
        submitted: true,
        isCorrect: prog.lastResult === 'correct',
        revealed: true,
        fromHistory: true,
      };
    } else if (firstUnanswered === -1) {
      firstUnanswered = i;
    }
  }

  return {
    snapshots,
    initialIndex: firstUnanswered === -1 ? 0 : firstUnanswered,
  };
}

export function buildPracticeSessionRecord(params: {
  sessionId: string;
  mode: 'practice' | 'wrong';
  title: string;
  startedAt: number;
  finishedAt?: number;
  queueIds: string[];
  snapshots: Record<string, AttemptSnapshot>;
}): SessionRecord | null {
  const { sessionId, mode, title, startedAt, queueIds, snapshots } = params;
  const finishedAt = params.finishedAt ?? Date.now();
  const items: SessionItemResult[] = [];

  for (const id of queueIds) {
    const snap = snapshots[id];
    if (snap && snap.submitted && !snap.fromHistory && snap.selected.length > 0) {
      items.push({
        questionId: id,
        userAnswer: snap.selected.slice(),
        isCorrect: Boolean(snap.isCorrect),
      });
    }
  }

  if (items.length === 0) return null;

  const correctCount = items.filter((item) => item.isCorrect).length;
  return {
    id: sessionId,
    mode,
    title,
    startedAt,
    finishedAt,
    durationSec: Math.max(1, Math.round((finishedAt - startedAt) / 1000)),
    totalQuestions: queueIds.length,
    answeredCount: items.length,
    correctCount,
    items,
  };
}

export function buildReviewSessionRecord(params: {
  sessionId: string;
  title?: string;
  startedAt: number;
  finishedAt?: number;
  initialTotal: number;
  itemsMap: Record<string, SessionItemResult>;
}): SessionRecord | null {
  const { sessionId, startedAt, initialTotal, itemsMap } = params;
  const items = Object.values(itemsMap);
  if (items.length === 0) return null;

  const finishedAt = params.finishedAt ?? Date.now();
  const correctCount = items.filter((item) => item.isCorrect).length;
  return {
    id: sessionId,
    mode: 'review',
    title: params.title ?? '间隔重复复习',
    startedAt,
    finishedAt,
    durationSec: Math.max(1, Math.round((finishedAt - startedAt) / 1000)),
    totalQuestions: Math.max(initialTotal, items.length),
    answeredCount: items.length,
    correctCount,
    items,
  };
}

export function resetProgressAnswerHistory(
  progressMap: Record<string, QuestionProgress>,
  alsoClearWrongBookAndSRS: boolean,
): Record<string, QuestionProgress> {
  const next: Record<string, QuestionProgress> = {};
  for (const [id, item] of Object.entries(progressMap)) {
    next[id] = {
      ...item,
      attempts: 0,
      correctCount: 0,
      wrongCount: 0,
      consecutiveCorrect: 0,
      lastResult: undefined,
      lastUserAnswer: undefined,
      lastAttemptAt: undefined,
      inWrongBook: alsoClearWrongBookAndSRS ? false : item.inWrongBook,
      srs: alsoClearWrongBookAndSRS ? undefined : item.srs,
    };
  }
  return next;
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function sanitizeActivePracticeSession(
  raw: unknown,
  validQuestionIds?: Set<string>,
): ActivePracticeSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<ActivePracticeSession>;
  if (
    parsed.version !== 1 ||
    typeof parsed.sessionId !== 'string' ||
    !Array.isArray(parsed.queueIds) ||
    parsed.queueIds.length === 0
  ) {
    return null;
  }

  const queueIds = validQuestionIds
    ? parsed.queueIds.filter((id): id is string => typeof id === 'string' && validQuestionIds.has(id))
    : parsed.queueIds.filter((id): id is string => typeof id === 'string');

  if (queueIds.length === 0) return null;

  const queueIdSet = new Set(queueIds);
  const snapshots: Record<string, AttemptSnapshot> = {};
  if (parsed.snapshots && typeof parsed.snapshots === 'object') {
    for (const [id, snap] of Object.entries(parsed.snapshots)) {
      if (!queueIdSet.has(id) || !snap || typeof snap !== 'object') continue;
      snapshots[id] = {
        selected: Array.isArray(snap.selected) ? snap.selected.filter((s) => typeof s === 'string') : [],
        submitted: Boolean(snap.submitted),
        isCorrect: typeof snap.isCorrect === 'boolean' ? snap.isCorrect : undefined,
        revealed: Boolean(snap.revealed),
        autoRemovedHint: snap.autoRemovedHint ? true : undefined,
        fromHistory: snap.fromHistory ? true : undefined,
      };
    }
  }

  const rawIndex =
    typeof parsed.index === 'number' && Number.isFinite(parsed.index) ? Math.floor(parsed.index) : 0;
  const index = Math.max(0, Math.min(queueIds.length - 1, rawIndex));
  const startedAt =
    typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
      ? parsed.startedAt
      : Date.now();
  const updatedAt =
    typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
      ? parsed.updatedAt
      : startedAt;

  return {
    version: 1,
    sessionId: parsed.sessionId,
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : '专项刷题',
    mode: parsed.mode === 'wrong' ? 'wrong' : 'practice',
    queueIds,
    index,
    snapshots,
    startedAt,
    updatedAt,
    paused: Boolean(parsed.paused),
  };
}

export function sanitizeActiveReviewSession(
  raw: unknown,
  validQuestionIds?: Set<string>,
): ActiveReviewSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<ActiveReviewSession>;
  if (
    parsed.version !== 1 ||
    typeof parsed.sessionId !== 'string' ||
    !Array.isArray(parsed.queueIds) ||
    parsed.queueIds.length === 0
  ) {
    return null;
  }

  const queueIds = validQuestionIds
    ? parsed.queueIds.filter((id): id is string => typeof id === 'string' && validQuestionIds.has(id))
    : parsed.queueIds.filter((id): id is string => typeof id === 'string');

  if (queueIds.length === 0) return null;

  const items: Record<string, SessionItemResult> = {};
  if (parsed.items && typeof parsed.items === 'object') {
    for (const [id, item] of Object.entries(parsed.items)) {
      if (validQuestionIds && !validQuestionIds.has(id)) continue;
      if (!item || typeof item !== 'object') continue;
      items[id] = {
        questionId: typeof item.questionId === 'string' ? item.questionId : id,
        userAnswer: Array.isArray(item.userAnswer) ? item.userAnswer.filter((s) => typeof s === 'string') : [],
        isCorrect: Boolean(item.isCorrect),
      };
    }
  }

  const startedAt =
    typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
      ? parsed.startedAt
      : Date.now();
  const updatedAt =
    typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
      ? parsed.updatedAt
      : startedAt;
  const initialTotal =
    typeof parsed.initialTotal === 'number' && parsed.initialTotal > 0
      ? Math.floor(parsed.initialTotal)
      : queueIds.length + Object.keys(items).length;
  const reviewedCount =
    typeof parsed.reviewedCount === 'number' && parsed.reviewedCount >= 0
      ? Math.floor(parsed.reviewedCount)
      : Object.keys(items).length;

  return {
    version: 1,
    sessionId: parsed.sessionId,
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : '间隔重复复习',
    queueIds,
    initialTotal,
    startedAt,
    updatedAt,
    reviewedCount,
    items,
  };
}

// Legacy sync localStorage helpers (retained for unit tests & non-IndexedDB fallback)
export function saveActivePracticeSession(session: ActivePracticeSession): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ACTIVE_PRACTICE_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function loadActivePracticeSession(
  validQuestionIds?: Set<string>,
): ActivePracticeSession | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(ACTIVE_PRACTICE_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeActivePracticeSession(JSON.parse(raw), validQuestionIds);
  } catch {
    return null;
  }
}

export function clearActivePracticeSession(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_PRACTICE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function saveActiveReviewSession(session: ActiveReviewSession): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ACTIVE_REVIEW_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function loadActiveReviewSession(
  validQuestionIds?: Set<string>,
): ActiveReviewSession | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(ACTIVE_REVIEW_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeActiveReviewSession(JSON.parse(raw), validQuestionIds);
  } catch {
    return null;
  }
}

export function clearActiveReviewSession(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_REVIEW_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

// Async IndexedDB-backed session drafts (with automatic legacy localStorage migration & fallback)
export async function saveActivePracticeSessionAsync(
  session: ActivePracticeSession,
): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    saveActivePracticeSession(session);
    return;
  }
  try {
    const saved = await putDraft(ACTIVE_PRACTICE_STORAGE_KEY, session);
    if (saved) clearActivePracticeSession();
    else saveActivePracticeSession(session);
  } catch {
    saveActivePracticeSession(session);
  }
}

export async function loadActivePracticeSessionAsync(
  validQuestionIds?: Set<string>,
): Promise<ActivePracticeSession | null> {
  if (typeof indexedDB === 'undefined') {
    return loadActivePracticeSession(validQuestionIds);
  }
  try {
    const stored = await getDraft<unknown>(ACTIVE_PRACTICE_STORAGE_KEY);
    const sanitized = sanitizeActivePracticeSession(stored, validQuestionIds);
    if (sanitized) return sanitized;
  } catch {
    // fall through to legacy localStorage migration
  }
  const legacy = loadActivePracticeSession(validQuestionIds);
  if (legacy) {
    try {
      const saved = await putDraft(ACTIVE_PRACTICE_STORAGE_KEY, legacy);
      if (saved) clearActivePracticeSession();
    } catch {
      // ignore migration failure
    }
    return legacy;
  }
  return null;
}

export async function clearActivePracticeSessionAsync(): Promise<void> {
  clearActivePracticeSession();
  if (typeof indexedDB === 'undefined') return;
  try {
    await deleteDraft(ACTIVE_PRACTICE_STORAGE_KEY);
  } catch {
    // ignore delete error
  }
}

export async function saveActiveReviewSessionAsync(session: ActiveReviewSession): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    saveActiveReviewSession(session);
    return;
  }
  try {
    const saved = await putDraft(ACTIVE_REVIEW_STORAGE_KEY, session);
    if (saved) clearActiveReviewSession();
    else saveActiveReviewSession(session);
  } catch {
    saveActiveReviewSession(session);
  }
}

export async function loadActiveReviewSessionAsync(
  validQuestionIds?: Set<string>,
): Promise<ActiveReviewSession | null> {
  if (typeof indexedDB === 'undefined') {
    return loadActiveReviewSession(validQuestionIds);
  }
  try {
    const stored = await getDraft<unknown>(ACTIVE_REVIEW_STORAGE_KEY);
    const sanitized = sanitizeActiveReviewSession(stored, validQuestionIds);
    if (sanitized) return sanitized;
  } catch {
    // fall through to legacy localStorage migration
  }
  const legacy = loadActiveReviewSession(validQuestionIds);
  if (legacy) {
    try {
      const saved = await putDraft(ACTIVE_REVIEW_STORAGE_KEY, legacy);
      if (saved) clearActiveReviewSession();
    } catch {
      // ignore migration failure
    }
    return legacy;
  }
  return null;
}

export async function clearActiveReviewSessionAsync(): Promise<void> {
  clearActiveReviewSession();
  if (typeof indexedDB === 'undefined') return;
  try {
    await deleteDraft(ACTIVE_REVIEW_STORAGE_KEY);
  } catch {
    // ignore delete error
  }
}
