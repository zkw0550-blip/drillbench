import type {
  AppSettings,
  AttemptEvent,
  BackupPayload,
  DailyActivity,
  Question,
  QuestionProgress,
  SessionRecord,
} from '../types';
import { DEFAULT_RHINE_APPEARANCE, normalizeThemeSettings } from './rhineTheme';

const DB_NAME = 'drillbench_db';
const AUX_DB_NAME = 'drillbench_aux_db';
const AUX_DB_VERSION = 1;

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
  lastBackupAt: 0,
  backupReminderDays: 7,
  githubGistToken: '',
  githubGistId: '',
  lastCloudSyncAt: 0,
  autoCloudBackup: true,
  geminiMode: 'panel',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  geminiBaseUrl: '',
};

let dbPromise: Promise<IDBDatabase> | null = null;
let auxDbPromise: Promise<IDBDatabase> | null = null;

function attachVersionChange(db: IDBDatabase, reset: () => void): void {
  db.onversionchange = () => {
    db.close();
    reset();
  };
}

export function resetDBConnectionForTests(): void {
  dbPromise = null;
  auxDbPromise = null;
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
 * On brand-new browsers, onupgradeneeded fires at v1 and creates the 4 core stores.
 */
function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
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
      attachVersionChange(req.result, () => {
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
 * Isolating these stores permanently avoids versionchange deadlocks on drillbench_db.
 */
function openAuxDB(): Promise<IDBDatabase> {
  if (auxDbPromise) return auxDbPromise;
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
      attachVersionChange(req.result, () => {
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

  // Merge and deduplicate legacy v2 events (if any) with aux DB events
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
  const db = await openDB();
  await runWrite(db, STORES.questions, (store) => {
    for (const q of questions) {
      store.put(q);
    }
  });
}

export async function deleteQuestions(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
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
  const db = await openDB();
  await runWrite(db, STORES.progress, (store) => {
    store.put(item);
  });
}

export async function putProgressBatch(items: QuestionProgress[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDB();
  await runWrite(db, STORES.progress, (store) => {
    for (const item of items) {
      store.put(item);
    }
  });
}

export async function putRecord(record: SessionRecord): Promise<void> {
  const db = await openDB();
  await runWrite(db, STORES.records, (store) => {
    store.put(record);
  });
}

export async function deleteRecord(id: string): Promise<void> {
  const db = await openDB();
  await runWrite(db, STORES.records, (store) => {
    store.delete(id);
  });
}

export async function clearRecords(): Promise<void> {
  const db = await openDB();
  await runWrite(db, STORES.records, (store) => {
    store.clear();
  });
}

export async function clearDailyLogs(): Promise<void> {
  const db = await openDB();
  await runWrite(db, STORES.dailyLogs, (store) => {
    store.clear();
  });
}

export async function putDailyLog(log: DailyActivity): Promise<void> {
  const db = await openDB();
  await runWrite(db, STORES.dailyLogs, (store) => {
    store.put(log);
  });
}

export async function putAttemptEvent(ev: AttemptEvent): Promise<void> {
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
  if (typeof indexedDB === 'undefined') return false;
  const auxDb = await openAuxDB();
  if (!auxDb.objectStoreNames.contains(STORES.drafts)) return false;
  await runWrite(auxDb, STORES.drafts, (store) => {
    store.put({ key, value, updatedAt: Date.now() });
  });
  return true;
}

export async function deleteDraft(key: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const auxDb = await openAuxDB();
  if (!auxDb.objectStoreNames.contains(STORES.drafts)) return;
  await runWrite(auxDb, STORES.drafts, (store) => {
    store.delete(key);
  });
}

export async function clearAllData(): Promise<void> {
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
    for (const name of names) {
      tx.objectStore(name).clear();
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
    for (const name of names) {
      tx.objectStore(name).clear();
    }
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
    const theme: 'dark' | 'light' =
      savedTheme === 'light' || parsed.theme === 'light' ? 'light' : 'dark';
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
      geminiMode: parsed.geminiMode === 'web' ? 'web' : 'panel',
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
  } catch {
    // ignore storage quota errors
  }
}
