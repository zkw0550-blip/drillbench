import type {
  AppSettings,
  AttemptEvent,
  BackupPayload,
  DailyActivity,
  Question,
  QuestionProgress,
  ReaderFontScale,
  ReaderLineHeight,
  SessionRecord,
} from '../types';
import {
  DEFAULT_RHINE_APPEARANCE,
  getThemeColorMeta,
  isValidAppTheme,
  normalizeThemeSettings,
} from './rhineTheme';

const DB_NAME = 'drillbench_db';
const AUX_DB_NAME = 'drillbench_aux_db';
const AUX_DB_VERSION = 1;
const DB_SYNC_CHANNEL_NAME = 'drillbench_db_sync';

const STORES = {
  questions: 'questions',
  progress: 'progress',
  records: 'records',
  dailyLogs: 'dailyLogs',
  attemptEvents: 'attemptEvents',
  drafts: 'drafts',
} as const;

export const SETTINGS_STORAGE_KEY = 'drillbench_settings';
export const THEME_STORAGE_KEY = 'drillbench_theme';
export const INITIALIZED_STORAGE_KEY = 'drillbench_initialized';

const VALID_FONT_SCALES = new Set<ReaderFontScale>(['sm', 'md', 'lg', 'xl']);
const VALID_LINE_HEIGHTS = new Set<ReaderLineHeight>(['compact', 'normal', 'relaxed']);

export const DEFAULT_SETTINGS: AppSettings = {
  ...DEFAULT_RHINE_APPEARANCE,
  dailyGoal: 20,
  autoRemoveWrongAfter: 2,
  shortcutsEnabled: true,
  reciteMaskByDefault: false,
  fastPracticeMode: false,
  fastAutoNextOnCorrect: true,
  preservePracticeHistory: true,
  swipeNavEnabled: true,
  readerFontScale: 'md',
  readerLineHeight: 'normal',
  lastBackupAt: 0,
  backupReminderDays: 7,
  githubGistToken: '',
  githubGistId: '',
  lastCloudSyncAt: 0,
  autoCloudBackup: true,
  geminiMode: 'good-learning',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  geminiBaseUrl: '',
};

let dbPromise: Promise<IDBDatabase> | null = null;
let auxDbPromise: Promise<IDBDatabase> | null = null;
let coreDbInstance: IDBDatabase | null = null;
let auxDbInstance: IDBDatabase | null = null;
let syncChannel: BroadcastChannel | null = null;

// Temporary in-memory fallback store when IndexedDB is unavailable or locked
let memoryMode = false;
const memQuestions = new Map<string, Question>();
const memProgress = new Map<string, QuestionProgress>();
const memRecords = new Map<string, SessionRecord>();
const memDailyLogs = new Map<string, DailyActivity>();
const memAttemptEvents = new Map<string, AttemptEvent>();
const memDrafts = new Map<string, unknown>();

function closeLocalConnections(): void {
  try {
    coreDbInstance?.close();
  } catch {
    // ignore
  }
  try {
    auxDbInstance?.close();
  } catch {
    // ignore
  }
  coreDbInstance = null;
  auxDbInstance = null;
  dbPromise = null;
  auxDbPromise = null;
}

function ensureSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (syncChannel) return syncChannel;
  try {
    syncChannel = new BroadcastChannel(DB_SYNC_CHANNEL_NAME);
    syncChannel.onmessage = (ev: MessageEvent<{ type?: string }>) => {
      if (ev.data?.type === 'release-db') {
        closeLocalConnections();
      }
    };
  } catch {
    syncChannel = null;
  }
  return syncChannel;
}

// Subscribe immediately so other open tabs can ask this tab to release DB handles
ensureSyncChannel();

export function requestOtherTabsReleaseDB(): void {
  closeLocalConnections();
  try {
    ensureSyncChannel()?.postMessage({ type: 'release-db' });
  } catch {
    // ignore broadcast error
  }
}

export function enableMemoryFallbackMode(): void {
  closeLocalConnections();
  memoryMode = true;
}

export function disableMemoryFallbackMode(): void {
  memoryMode = false;
}

export function isMemoryFallbackMode(): boolean {
  return memoryMode;
}

export function resetDBConnectionForTests(): void {
  closeLocalConnections();
  memoryMode = false;
  memQuestions.clear();
  memProgress.clear();
  memRecords.clear();
  memDailyLogs.clear();
  memAttemptEvents.clear();
  memDrafts.clear();
}

function attachVersionChange(db: IDBDatabase, reset: () => void): void {
  db.onversionchange = () => {
    db.close();
    reset();
  };
}

function ensureCoreStores(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(STORES.questions)) {
    db.createObjectStore(STORES.questions, { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains(STORES.progress)) {
    db.createObjectStore(STORES.progress, { keyPath: 'questionId' });
  }
  if (!db.objectStoreNames.contains(STORES.records)) {
    db.createObjectStore(STORES.records, { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains(STORES.dailyLogs)) {
    db.createObjectStore(STORES.dailyLogs, { keyPath: 'date' });
  }
}

/**
 * Opens drillbench_db WITHOUT a version number so it never enqueues a blocking
 * versionchange request against older open tabs (and opens v1 or already-upgraded v2 cleanly).
 */
function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  ensureSyncChannel();
  dbPromise = new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      dbPromise = null;
      reject(new Error('IndexedDB core open timed out'));
    }, 5000);

    const req = indexedDB.open(DB_NAME);
    req.onupgradeneeded = () => {
      ensureCoreStores(req.result);
    };
    req.onsuccess = () => {
      if (settled) {
        req.result.close();
        return;
      }
      settled = true;
      clearTimeout(timer);
      coreDbInstance = req.result;
      attachVersionChange(req.result, () => {
        coreDbInstance = null;
        dbPromise = null;
      });
      resolve(req.result);
    };
    req.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open drillbench_db'));
    };
  });
  return dbPromise;
}

/**
 * Opens a separate auxiliary DB (drillbench_aux_db v1) for attemptEvents and session drafts.
 */
function openAuxDB(): Promise<IDBDatabase> {
  if (auxDbPromise) return auxDbPromise;
  ensureSyncChannel();
  auxDbPromise = new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      auxDbPromise = null;
      reject(new Error('IndexedDB aux open timed out'));
    }, 3000);

    const req = indexedDB.open(AUX_DB_NAME, AUX_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.attemptEvents)) {
        db.createObjectStore(STORES.attemptEvents, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.drafts)) {
        db.createObjectStore(STORES.drafts, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      if (settled) {
        req.result.close();
        return;
      }
      settled = true;
      clearTimeout(timer);
      auxDbInstance = req.result;
      attachVersionChange(req.result, () => {
        auxDbInstance = null;
        auxDbPromise = null;
      });
      resolve(req.result);
    };
    req.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      auxDbPromise = null;
      reject(req.error ?? new Error('Failed to open drillbench_aux_db'));
    };
  });
  return auxDbPromise;
}

function getAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  if (!db.objectStoreNames.contains(storeName)) {
    return Promise.resolve([]);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function runWrite(
  db: IDBDatabase,
  storeName: string,
  operation: (store: IDBObjectStore) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    operation(store);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export interface LoadedDatabaseState {
  questions: Question[];
  progress: QuestionProgress[];
  records: SessionRecord[];
  dailyLogs: DailyActivity[];
  attemptEvents: AttemptEvent[];
}

export async function loadAllData(): Promise<LoadedDatabaseState> {
  if (memoryMode) {
    const questions = Array.from(memQuestions.values()).sort((a, b) => a.createdAt - b.createdAt);
    const progress = Array.from(memProgress.values());
    const records = Array.from(memRecords.values()).sort((a, b) => b.finishedAt - a.finishedAt);
    const dailyLogs = Array.from(memDailyLogs.values());
    const attemptEvents = Array.from(memAttemptEvents.values()).sort((a, b) => a.at - b.at);
    return { questions, progress, records, dailyLogs, attemptEvents };
  }

  const db = await openDB();
  const [questions, progress, records, dailyLogs, legacyEvents] = await Promise.all([
    getAll<Question>(db, STORES.questions),
    getAll<QuestionProgress>(db, STORES.progress),
    getAll<SessionRecord>(db, STORES.records),
    getAll<DailyActivity>(db, STORES.dailyLogs),
    getAll<AttemptEvent>(db, STORES.attemptEvents),
  ]);

  let auxEvents: AttemptEvent[] = [];
  if (typeof indexedDB !== 'undefined') {
    try {
      const auxDb = await openAuxDB();
      auxEvents = await getAll<AttemptEvent>(auxDb, STORES.attemptEvents);
    } catch {
      auxEvents = [];
    }
  }

  const eventMap = new Map<string, AttemptEvent>();
  for (const ev of legacyEvents) {
    if (ev?.id) eventMap.set(ev.id, ev);
  }
  for (const ev of auxEvents) {
    if (ev?.id && !eventMap.has(ev.id)) eventMap.set(ev.id, ev);
  }
  const attemptEvents = Array.from(eventMap.values()).sort((a, b) => a.at - b.at);

  questions.sort((a, b) => a.createdAt - b.createdAt);
  records.sort((a, b) => b.finishedAt - a.finishedAt);
  return { questions, progress, records, dailyLogs, attemptEvents };
}

export async function putQuestions(questions: Question[]): Promise<void> {
  if (questions.length === 0) return;
  if (memoryMode) {
    for (const q of questions) memQuestions.set(q.id, q);
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.questions, (store) => {
    for (const q of questions) store.put(q);
  });
}

export async function deleteQuestions(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  if (memoryMode) {
    for (const id of ids) {
      memQuestions.delete(id);
      memProgress.delete(id);
    }
    return;
  }
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.questions, STORES.progress], 'readwrite');
    const qStore = tx.objectStore(STORES.questions);
    const pStore = tx.objectStore(STORES.progress);
    for (const id of ids) {
      qStore.delete(id);
      pStore.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function putProgress(item: QuestionProgress): Promise<void> {
  if (memoryMode) {
    memProgress.set(item.questionId, item);
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.progress, (store) => {
    store.put(item);
  });
}

export async function putProgressBatch(items: QuestionProgress[]): Promise<void> {
  if (items.length === 0) return;
  if (memoryMode) {
    for (const item of items) memProgress.set(item.questionId, item);
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.progress, (store) => {
    for (const item of items) store.put(item);
  });
}

export async function putRecord(record: SessionRecord): Promise<void> {
  if (memoryMode) {
    memRecords.set(record.id, record);
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.records, (store) => {
    store.put(record);
  });
}

export async function deleteRecord(id: string): Promise<void> {
  if (memoryMode) {
    memRecords.delete(id);
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.records, (store) => {
    store.delete(id);
  });
}

export async function clearRecords(): Promise<void> {
  if (memoryMode) {
    memRecords.clear();
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.records, (store) => {
    store.clear();
  });
}

export async function clearDailyLogs(): Promise<void> {
  if (memoryMode) {
    memDailyLogs.clear();
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.dailyLogs, (store) => {
    store.clear();
  });
}

export async function putDailyLog(log: DailyActivity): Promise<void> {
  if (memoryMode) {
    memDailyLogs.set(log.date, log);
    return;
  }
  const db = await openDB();
  await runWrite(db, STORES.dailyLogs, (store) => {
    store.put(log);
  });
}

export async function putAttemptEvent(ev: AttemptEvent): Promise<void> {
  if (memoryMode) {
    memAttemptEvents.set(ev.id, ev);
    return;
  }
  if (typeof indexedDB === 'undefined') return;
  try {
    const auxDb = await openAuxDB();
    if (!auxDb.objectStoreNames.contains(STORES.attemptEvents)) return;
    await runWrite(auxDb, STORES.attemptEvents, (store) => {
      store.put(ev);
    });
  } catch {
    // ignore aux DB write failure so core answering never breaks
  }
}

export async function clearAttemptEvents(): Promise<void> {
  if (memoryMode) {
    memAttemptEvents.clear();
    return;
  }
  if (typeof indexedDB === 'undefined') return;
  try {
    const auxDb = await openAuxDB();
    if (auxDb.objectStoreNames.contains(STORES.attemptEvents)) {
      await runWrite(auxDb, STORES.attemptEvents, (store) => {
        store.clear();
      });
    }
  } catch {
    // ignore aux clear error
  }
  const db = await openDB();
  if (db.objectStoreNames.contains(STORES.attemptEvents)) {
    await runWrite(db, STORES.attemptEvents, (store) => {
      store.clear();
    });
  }
}

export async function getDraft<T>(key: string): Promise<T | null> {
  if (memoryMode) {
    return memDrafts.has(key) ? (memDrafts.get(key) as T) : null;
  }
  if (typeof indexedDB === 'undefined') return null;
  const auxDb = await openAuxDB();
  if (!auxDb.objectStoreNames.contains(STORES.drafts)) return null;
  return new Promise((resolve, reject) => {
    const tx = auxDb.transaction(STORES.drafts, 'readonly');
    const req = tx.objectStore(STORES.drafts).get(key);
    req.onsuccess = () => {
      const row = req.result as { key: string; value: T } | undefined;
      resolve(row ? row.value : null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function putDraft<T>(key: string, value: T): Promise<boolean> {
  if (memoryMode) {
    memDrafts.set(key, value);
    return true;
  }
  if (typeof indexedDB === 'undefined') return false;
  const auxDb = await openAuxDB();
  if (!auxDb.objectStoreNames.contains(STORES.drafts)) return false;
  await runWrite(auxDb, STORES.drafts, (store) => {
    store.put({ key, value, updatedAt: Date.now() });
  });
  return true;
}

export async function deleteDraft(key: string): Promise<void> {
  if (memoryMode) {
    memDrafts.delete(key);
    return;
  }
  if (typeof indexedDB === 'undefined') return;
  const auxDb = await openAuxDB();
  if (!auxDb.objectStoreNames.contains(STORES.drafts)) return;
  await runWrite(auxDb, STORES.drafts, (store) => {
    store.delete(key);
  });
}

export async function clearAllData(): Promise<void> {
  if (memoryMode) {
    memQuestions.clear();
    memProgress.clear();
    memRecords.clear();
    memDailyLogs.clear();
    memAttemptEvents.clear();
    memDrafts.clear();
    return;
  }
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const names = [
      STORES.questions,
      STORES.progress,
      STORES.records,
      STORES.dailyLogs,
      STORES.attemptEvents,
      STORES.drafts,
    ].filter((n) => db.objectStoreNames.contains(n));
    if (names.length === 0) {
      resolve();
      return;
    }
    const tx = db.transaction(names, 'readwrite');
    for (const name of names) tx.objectStore(name).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (typeof indexedDB !== 'undefined') {
    try {
      const auxDb = await openAuxDB();
      const auxNames = [STORES.attemptEvents, STORES.drafts].filter((n) =>
        auxDb.objectStoreNames.contains(n),
      );
      if (auxNames.length > 0) {
        await new Promise<void>((resolve, reject) => {
          const tx = auxDb.transaction(auxNames, 'readwrite');
          for (const name of auxNames) tx.objectStore(name).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
    } catch {
      // ignore aux clear error
    }
  }
}

export async function replaceAllData(payload: BackupPayload): Promise<void> {
  if (memoryMode) {
    memQuestions.clear();
    memProgress.clear();
    memRecords.clear();
    memDailyLogs.clear();
    memAttemptEvents.clear();
    memDrafts.clear();
    for (const q of payload.questions ?? []) memQuestions.set(q.id, q);
    for (const p of payload.progress ?? []) memProgress.set(p.questionId, p);
    for (const r of payload.records ?? []) memRecords.set(r.id, r);
    for (const d of payload.dailyLogs ?? []) memDailyLogs.set(d.date, d);
    for (const ev of payload.attemptEvents ?? []) memAttemptEvents.set(ev.id, ev);
    return;
  }

  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const names = [
      STORES.questions,
      STORES.progress,
      STORES.records,
      STORES.dailyLogs,
      STORES.attemptEvents,
      STORES.drafts,
    ].filter((n) => db.objectStoreNames.contains(n));
    if (names.length === 0) {
      resolve();
      return;
    }
    const tx = db.transaction(names, 'readwrite');
    for (const name of names) tx.objectStore(name).clear();
    if (db.objectStoreNames.contains(STORES.questions)) {
      const qStore = tx.objectStore(STORES.questions);
      for (const q of payload.questions ?? []) qStore.put(q);
    }
    if (db.objectStoreNames.contains(STORES.progress)) {
      const pStore = tx.objectStore(STORES.progress);
      for (const p of payload.progress ?? []) pStore.put(p);
    }
    if (db.objectStoreNames.contains(STORES.records)) {
      const rStore = tx.objectStore(STORES.records);
      for (const r of payload.records ?? []) rStore.put(r);
    }
    if (db.objectStoreNames.contains(STORES.dailyLogs)) {
      const dStore = tx.objectStore(STORES.dailyLogs);
      for (const d of payload.dailyLogs ?? []) dStore.put(d);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (typeof indexedDB !== 'undefined') {
    try {
      const auxDb = await openAuxDB();
      const auxNames = [STORES.attemptEvents, STORES.drafts].filter((n) =>
        auxDb.objectStoreNames.contains(n),
      );
      if (auxNames.length > 0) {
        await new Promise<void>((resolve, reject) => {
          const tx = auxDb.transaction(auxNames, 'readwrite');
          for (const name of auxNames) tx.objectStore(name).clear();
          if (auxDb.objectStoreNames.contains(STORES.attemptEvents)) {
            const eStore = tx.objectStore(STORES.attemptEvents);
            for (const ev of payload.attemptEvents ?? []) eStore.put(ev);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
    } catch {
      // ignore aux write error
    }
  }
}

export function estimateStorageStats(
  state: Omit<LoadedDatabaseState, 'attemptEvents'> & { attemptEvents?: AttemptEvent[] },
): {
  questionCount: number;
  recordCount: number;
  approxBytes: number;
} {
  const serialized = JSON.stringify(state);
  const approxBytes = new TextEncoder().encode(serialized).length;
  return {
    questionCount: state.questions.length,
    recordCount: state.records.length,
    approxBytes,
  };
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<AppSettings>) : {};
    const theme = isValidAppTheme(parsed.theme)
      ? parsed.theme
      : isValidAppTheme(savedTheme)
        ? savedTheme
        : 'light';
    return {
      theme,
      ...normalizeThemeSettings(parsed),
      dailyGoal:
        typeof parsed.dailyGoal === 'number' && parsed.dailyGoal >= 1
          ? Math.round(parsed.dailyGoal)
          : DEFAULT_SETTINGS.dailyGoal,
      autoRemoveWrongAfter:
        typeof parsed.autoRemoveWrongAfter === 'number' && parsed.autoRemoveWrongAfter >= 0
          ? Math.round(parsed.autoRemoveWrongAfter)
          : DEFAULT_SETTINGS.autoRemoveWrongAfter,
      shortcutsEnabled:
        typeof parsed.shortcutsEnabled === 'boolean'
          ? parsed.shortcutsEnabled
          : DEFAULT_SETTINGS.shortcutsEnabled,
      reciteMaskByDefault:
        typeof parsed.reciteMaskByDefault === 'boolean'
          ? parsed.reciteMaskByDefault
          : DEFAULT_SETTINGS.reciteMaskByDefault,
      fastPracticeMode:
        typeof parsed.fastPracticeMode === 'boolean'
          ? parsed.fastPracticeMode
          : DEFAULT_SETTINGS.fastPracticeMode,
      fastAutoNextOnCorrect:
        typeof parsed.fastAutoNextOnCorrect === 'boolean'
          ? parsed.fastAutoNextOnCorrect
          : DEFAULT_SETTINGS.fastAutoNextOnCorrect,
      preservePracticeHistory:
        typeof parsed.preservePracticeHistory === 'boolean'
          ? parsed.preservePracticeHistory
          : DEFAULT_SETTINGS.preservePracticeHistory,
      swipeNavEnabled:
        typeof parsed.swipeNavEnabled === 'boolean'
          ? parsed.swipeNavEnabled
          : DEFAULT_SETTINGS.swipeNavEnabled,
      readerFontScale:
        typeof parsed.readerFontScale === 'string' &&
        VALID_FONT_SCALES.has(parsed.readerFontScale as ReaderFontScale)
          ? (parsed.readerFontScale as ReaderFontScale)
          : DEFAULT_SETTINGS.readerFontScale,
      readerLineHeight:
        typeof parsed.readerLineHeight === 'string' &&
        VALID_LINE_HEIGHTS.has(parsed.readerLineHeight as ReaderLineHeight)
          ? (parsed.readerLineHeight as ReaderLineHeight)
          : DEFAULT_SETTINGS.readerLineHeight,
      lastBackupAt:
        typeof parsed.lastBackupAt === 'number' && parsed.lastBackupAt >= 0
          ? parsed.lastBackupAt
          : DEFAULT_SETTINGS.lastBackupAt,
      backupReminderDays:
        typeof parsed.backupReminderDays === 'number' && parsed.backupReminderDays >= 0
          ? Math.round(parsed.backupReminderDays)
          : DEFAULT_SETTINGS.backupReminderDays,
      githubGistToken:
        typeof parsed.githubGistToken === 'string'
          ? parsed.githubGistToken.trim()
          : DEFAULT_SETTINGS.githubGistToken,
      githubGistId:
        typeof parsed.githubGistId === 'string'
          ? parsed.githubGistId.trim()
          : DEFAULT_SETTINGS.githubGistId,
      lastCloudSyncAt:
        typeof parsed.lastCloudSyncAt === 'number' && parsed.lastCloudSyncAt >= 0
          ? parsed.lastCloudSyncAt
          : DEFAULT_SETTINGS.lastCloudSyncAt,
      autoCloudBackup:
        typeof parsed.autoCloudBackup === 'boolean'
          ? parsed.autoCloudBackup
          : DEFAULT_SETTINGS.autoCloudBackup,
      geminiMode:
        parsed.geminiMode === 'web'
          ? 'web'
          : parsed.geminiMode === 'preview' ||
              ((parsed.geminiMode as string | undefined) === 'panel' &&
                typeof parsed.geminiApiKey === 'string' &&
                parsed.geminiApiKey.trim().length > 0)
            ? 'preview'
            : 'good-learning',
      geminiApiKey:
        typeof parsed.geminiApiKey === 'string'
          ? parsed.geminiApiKey
          : DEFAULT_SETTINGS.geminiApiKey,
      geminiModel:
        typeof parsed.geminiModel === 'string' && parsed.geminiModel.trim()
          ? parsed.geminiModel.trim()
          : DEFAULT_SETTINGS.geminiModel,
      geminiBaseUrl:
        typeof parsed.geminiBaseUrl === 'string'
          ? parsed.geminiBaseUrl.trim()
          : DEFAULT_SETTINGS.geminiBaseUrl,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    localStorage.setItem(THEME_STORAGE_KEY, settings.theme);
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.accent = settings.accentColor;
    document.documentElement.dataset.cyber = settings.cyberPracticeMode ? 'on' : 'off';
    document.documentElement.dataset.cyberIntensity = settings.cyberIntensity;
    document.documentElement.dataset.fontScale = settings.readerFontScale;
    document.documentElement.dataset.lineHeight = settings.readerLineHeight;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', getThemeColorMeta(settings.theme));
    }
  } catch {
    // ignore storage quota errors
  }
}
