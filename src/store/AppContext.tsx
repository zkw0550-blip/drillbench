import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AppSettings,
  AppView,
  AttemptEvent,
  BackupPayload,
  ConfusionPair,
  DailyActivity,
  Difficulty,
  MistakeReason,
  PracticeLaunchIntent,
  Question,
  QuestionProgress,
  SessionRecord,
  SketchStroke,
  SRSRating,
} from '../types';
import {
  clearAllData as dbClearAllData,
  clearAttemptEvents as dbClearAttemptEvents,
  clearDailyLogs as dbClearDailyLogs,
  clearRecords as dbClearRecords,
  DEFAULT_SETTINGS,
  deleteQuestions as dbDeleteQuestions,
  deleteRecord as dbDeleteRecord,
  enableMemoryFallbackMode,
  INITIALIZED_STORAGE_KEY,
  loadAllData,
  loadSettings,
  putAttemptEvent,
  putDailyLog,
  putProgress,
  putProgressBatch,
  putQuestions,
  putRecord,
  replaceAllData,
  requestOtherTabsReleaseDB,
  saveSettings,
} from '../lib/db';
import { applyServiceWorkerUpdate, registerPWA } from '../lib/pwa';
import {
  clearActivePracticeSessionAsync,
  clearActiveReviewSessionAsync,
  loadActivePracticeSessionAsync,
  loadActiveReviewSessionAsync,
  resetProgressAnswerHistory,
} from '../lib/sessionPersistence';
import { evaluateAnswer } from '../lib/scoring';
import { applySRSRating, createInitialSRS, getDueQuestionIds } from '../lib/srs';
import { buildSampleQuestions } from '../lib/sampleData';
import {
  buildGeminiPrompt,
  buildGoodLearningPrompt,
  copyAndOpenGeminiWeb,
  copyTextToClipboard,
  type GeminiQuestionContext,
} from '../lib/gemini';
import {
  planQuestionImport,
  type ImportDuplicateStrategy,
} from '../lib/questionImportMerge';
import {
  loadConfusionPairs,
  sanitizeConfusionPairs,
  saveConfusionPairs,
} from '../lib/mistakeInsights';
import {
  checkGitHubGistUpdate,
  detectDeviceLabel,
  listDrillBenchGists,
  mergeBackupPayloads,
  pullBackupFromGitHubGist,
  pushBackupToGitHubGist,
  shouldRemindBackup,
  type CloudGistSummary,
} from '../lib/cloudBackup';
import { formatDateKey, generateId, triggerDownload } from '../lib/utils';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

export interface CloudStatusMessage {
  tone: 'info' | 'success' | 'error';
  text: string;
}

export interface CloudUpdateNotice {
  gistId: string;
  description: string;
  updatedAt: number;
}

interface RecordAnswerOptions {
  studySeconds?: number;
  skipAutoWrongBook?: boolean;
  autoEnrollSRSOnWrong?: boolean;
}

// ==================== Focused Context Types ====================

export interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  toggleTheme: () => void;
}

export interface UIContextValue {
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  launchIntent: PracticeLaunchIntent | null;
  launchSession: (intent: Omit<PracticeLaunchIntent, 'id'>) => void;
  clearLaunchIntent: () => void;
  importOpen: boolean;
  setImportOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  themeConsoleOpen: boolean;
  setThemeConsoleOpen: (open: boolean) => void;
  editingQuestion: Question | null;
  editorOpen: boolean;
  openNewQuestionEditor: () => void;
  openEditQuestionEditor: (q: Question) => void;
  closeQuestionEditor: () => void;
  geminiContext: GeminiQuestionContext | null;
  askGemini: (ctx: GeminiQuestionContext) => Promise<boolean>;
  closeGemini: () => void;
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  cloudStatus: CloudStatusMessage | null;
  cloudUpdateAvailable: CloudUpdateNotice | null;
  dismissCloudUpdate: () => void;
  initError: string | null;
  memoryMode: boolean;
  retryInit: () => Promise<void>;
  enterMemoryMode: () => Promise<void>;
  swUpdateAvailable: boolean;
  applySwUpdate: () => void;
  dismissSwUpdate: () => void;
  isOffline: boolean;
}

export interface BankContextValue {
  ready: boolean;
  questions: Question[];
  subjects: string[];
  allTags: string[];
  demoCount: number;
  addQuestions: (
    newQs: Array<Omit<Question, 'id' | 'createdAt' | 'updatedAt'>>,
    mode?: boolean | ImportDuplicateStrategy,
    options?: { pruneMissingInSameSubject?: boolean; deleteQuestionIds?: string[] },
  ) => Promise<{ added: number; updated: number; skipped: number; deleted: number }>;
  updateQuestion: (q: Question) => Promise<void>;
  deleteQuestions: (ids: string[]) => Promise<void>;
  batchUpdateQuestions: (
    ids: string[],
    patch: { subject?: string; chapter?: string; difficulty?: Difficulty; addTags?: string[] },
  ) => Promise<void>;
  clearDemoQuestions: () => Promise<void>;
  restoreDemoQuestions: () => Promise<number>;
}

export interface ProgressContextValue {
  progressMap: Record<string, QuestionProgress>;
  records: SessionRecord[];
  dailyLogs: Record<string, DailyActivity>;
  attemptEvents: AttemptEvent[];
  confusionPairs: ConfusionPair[];
  dueQuestionIds: string[];
  wrongCount: number;
  favoriteCount: number;
  todayActivity: DailyActivity;
  backupOverdue: boolean;
  recordAnswer: (
    questionId: string,
    userAnswer: string[],
    opts?: RecordAnswerOptions,
  ) => { isCorrect: boolean; autoRemovedFromWrong: boolean };
  logStudySeconds: (seconds: number) => void;
  gradeSRS: (questionId: string, rating: SRSRating, countAttempt?: boolean) => void;
  toggleBookmark: (questionId: string) => void;
  setWrongBookStatus: (questionId: string, inWrongBook: boolean) => void;
  setMistakeReason: (questionId: string, reason: MistakeReason | undefined) => void;
  addConfusionPair: (pair: Omit<ConfusionPair, 'id' | 'createdAt'>) => void;
  deleteConfusionPair: (id: string) => void;
  updateNote: (questionId: string, note: string) => void;
  updateSketch: (questionId: string, strokes: SketchStroke[]) => void;
  enrollInSRS: (questionIds: string[]) => Promise<number>;
  saveSessionRecord: (record: SessionRecord) => Promise<void>;
  deleteSessionRecord: (id: string) => Promise<void>;
  clearSessionRecords: () => Promise<void>;
  clearPracticeHistory: (opts?: { alsoClearWrongBookAndSRS?: boolean }) => Promise<void>;
  exportFullBackup: () => void;
  importFullBackup: (jsonText: string, mode?: 'merge' | 'replace') => Promise<void>;
  listCloudBackups: () => Promise<{ ok: boolean; gists: CloudGistSummary[]; error?: string }>;
  pushCloudBackup: (silent?: boolean) => Promise<boolean>;
  pullCloudBackup: (opts?: { gistId?: string; mode?: 'merge' | 'replace' }) => Promise<boolean>;
  checkCloudUpdate: () => Promise<CloudUpdateNotice | null>;
  resetAllData: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);
const UIContext = createContext<UIContextValue | null>(null);
const BankContext = createContext<BankContextValue | null>(null);
const ProgressContext = createContext<ProgressContextValue | null>(null);

const MAX_ATTEMPT_EVENTS = 20_000;

function emptyProgress(questionId: string): QuestionProgress {
  return {
    questionId,
    attempts: 0,
    correctCount: 0,
    wrongCount: 0,
    consecutiveCorrect: 0,
    inWrongBook: false,
    bookmarked: false,
    note: '',
  };
}

const VALID_VIEWS = new Set<AppView>([
  'dashboard',
  'bank',
  'practice',
  'exam',
  'review',
  'recite',
  'wrong',
  'favorites',
  'history',
]);

function readViewFromHash(): AppView {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as AppView;
  return VALID_VIEWS.has(raw) ? raw : 'dashboard';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, QuestionProgress>>({});
  const [records, setRecords] = useState<SessionRecord[]>([]);
  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyActivity>>({});
  const [attemptEvents, setAttemptEvents] = useState<AttemptEvent[]>([]);
  const [confusionPairs, setConfusionPairs] = useState<ConfusionPair[]>(() => loadConfusionPairs());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [activeView, setActiveViewState] = useState<AppView>(() => readViewFromHash());
  const [launchIntent, setLaunchIntent] = useState<PracticeLaunchIntent | null>(null);
  const intentCounter = useRef(1);

  const [importOpen, setImportOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeConsoleOpen, setThemeConsoleOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [geminiContext, setGeminiContext] = useState<GeminiQuestionContext | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [cloudStatus, setCloudStatus] = useState<CloudStatusMessage | null>(null);
  const [cloudUpdateAvailable, setCloudUpdateAvailable] = useState<CloudUpdateNotice | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [memoryMode, setMemoryMode] = useState(false);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  // Mirror refs for synchronous reads inside callbacks
  const questionsRef = useRef(questions);
  const progressRef = useRef(progressMap);
  const dailyRef = useRef(dailyLogs);
  const recordsRef = useRef(records);
  const attemptEventsRef = useRef(attemptEvents);
  const confusionPairsRef = useRef(confusionPairs);
  const settingsRef = useRef(settings);
  const autoCloudSyncedIdsRef = useRef<Set<string>>(new Set());
  questionsRef.current = questions;
  progressRef.current = progressMap;
  dailyRef.current = dailyLogs;
  recordsRef.current = records;
  attemptEventsRef.current = attemptEvents;
  confusionPairsRef.current = confusionPairs;
  settingsRef.current = settings;

  const setActiveView = useCallback((view: AppView) => {
    setActiveViewState(view);
    if (typeof window !== 'undefined') {
      const targetHash = `#/${view}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveViewState(readViewFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissCloudUpdate = useCallback(() => {
    setCloudUpdateAvailable(null);
  }, []);

  const applySwUpdate = useCallback(() => {
    applyServiceWorkerUpdate();
  }, []);

  const dismissSwUpdate = useCallback(() => {
    setSwUpdateAvailable(false);
  }, []);

  // Register PWA Service Worker for offline practice & update notifications
  useEffect(() => {
    const cleanup = registerPWA({
      onUpdateAvailable: () => setSwUpdateAvailable(true),
    });
    return cleanup;
  }, []);

  // Track online / offline network status
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Apply theme, accent, cyber mode, intensity & reader typography attributes
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.accent = settings.accentColor;
    document.documentElement.dataset.cyber = settings.cyberPracticeMode ? 'on' : 'off';
    document.documentElement.dataset.cyberIntensity = settings.cyberIntensity;
    document.documentElement.dataset.fontScale = settings.readerFontScale;
    document.documentElement.dataset.lineHeight = settings.readerLineHeight;
  }, [
    settings.theme,
    settings.accentColor,
    settings.cyberPracticeMode,
    settings.cyberIntensity,
    settings.readerFontScale,
    settings.readerLineHeight,
  ]);

  const runInit = useCallback(async (isMounted: () => boolean = () => true) => {
    try {
      setInitError(null);
      const loaded = await loadAllData();
      let initialQuestions = loaded.questions;
      const alreadyInit = localStorage.getItem(INITIALIZED_STORAGE_KEY) === '1';

      if (!alreadyInit && initialQuestions.length === 0) {
        const samples = buildSampleQuestions();
        await putQuestions(samples);
        localStorage.setItem(INITIALIZED_STORAGE_KEY, '1');
        initialQuestions = samples;
      } else if (!alreadyInit) {
        localStorage.setItem(INITIALIZED_STORAGE_KEY, '1');
      }

      if (!isMounted()) return;
      const pMap: Record<string, QuestionProgress> = {};
      for (const p of loaded.progress) pMap[p.questionId] = p;
      const dMap: Record<string, DailyActivity> = {};
      for (const d of loaded.dailyLogs) dMap[d.date] = d;

      questionsRef.current = initialQuestions;
      progressRef.current = pMap;
      recordsRef.current = loaded.records;
      dailyRef.current = dMap;
      attemptEventsRef.current = loaded.attemptEvents;

      setQuestions(initialQuestions);
      setProgressMap(pMap);
      setRecords(loaded.records);
      setDailyLogs(dMap);
      setAttemptEvents(loaded.attemptEvents);
      setReady(true);
    } catch (err) {
      console.error('Failed to load IndexedDB:', err);
      if (isMounted()) {
        setInitError(
          err instanceof Error ? err.message : '本地数据库初始化失败，可能被其他标签页占用或被浏览器隐私模式限制',
        );
      }
    }
  }, []);

  const retryInit = useCallback(async () => {
    requestOtherTabsReleaseDB();
    setInitError(null);
    await new Promise((r) => setTimeout(r, 240));
    await runInit();
  }, [runInit]);

  const enterMemoryMode = useCallback(async () => {
    enableMemoryFallbackMode();
    setMemoryMode(true);
    setInitError(null);
    const samples = buildSampleQuestions();
    await putQuestions(samples);
    questionsRef.current = samples;
    progressRef.current = {};
    recordsRef.current = [];
    dailyRef.current = {};
    attemptEventsRef.current = [];
    setQuestions(samples);
    setProgressMap({});
    setRecords([]);
    setDailyLogs({});
    setAttemptEvents([]);
    setReady(true);
    notify('已进入临时内存模式：刷新后数据不会保留，请及时导出 JSON 或云同步', 'warning');
  }, [notify]);

  // Initial load from IndexedDB + auto-seed demo questions on very first visit
  useEffect(() => {
    let active = true;
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    void runInit(() => active);
    return () => {
      active = false;
    };
  }, [runInit]);

  // Global keyboard shortcuts: Ctrl+K search, ? cheatsheet
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const launchSession = useCallback(
    (intent: Omit<PracticeLaunchIntent, 'id'>) => {
      const id = intentCounter.current++;
      setLaunchIntent({ ...intent, id });
      setActiveView(intent.target);
    },
    [setActiveView],
  );

  const clearLaunchIntent = useCallback(() => {
    setLaunchIntent(null);
  }, []);

  const openNewQuestionEditor = useCallback(() => {
    setEditingQuestion(null);
    setEditorOpen(true);
  }, []);

  const openEditQuestionEditor = useCallback((q: Question) => {
    setEditingQuestion(q);
    setEditorOpen(true);
  }, []);

  const closeQuestionEditor = useCallback(() => {
    setEditorOpen(false);
    setEditingQuestion(null);
  }, []);

  const askGemini = useCallback(
    async (ctx: GeminiQuestionContext): Promise<boolean> => {
      const prog = progressRef.current[ctx.question.id];
      const enrichedCtx: GeminiQuestionContext = {
        ...ctx,
        mistakeReason: ctx.mistakeReason ?? prog?.mistakeReason,
      };
      const mode = settingsRef.current.geminiMode;

      if (mode === 'good-learning') {
        const prompt = buildGoodLearningPrompt(
          enrichedCtx,
          enrichedCtx.defaultPreset ?? 'explain',
        );
        const copied = await copyTextToClipboard(prompt);
        if (copied) {
          notify('已复制 Good Learning 提示词，粘贴到 Antigravity 即可解析本题', 'success');
          return true;
        }
        setGeminiContext(enrichedCtx);
        notify('自动复制受限，已打开提示词窗口供手动复制', 'warning');
        return false;
      }

      if (mode === 'web') {
        const prompt = buildGeminiPrompt(enrichedCtx, enrichedCtx.defaultPreset ?? 'explain');
        const { copied } = await copyAndOpenGeminiWeb(prompt);
        if (copied) {
          notify('已复制题目并打开 Gemini 网页版，粘贴 (Ctrl+V) 即可发送', 'success');
        } else {
          notify('已打开 Gemini 网页版，但自动复制失败，请手动复制题目', 'warning');
        }
        return copied;
      }

      setGeminiContext(enrichedCtx);
      return false;
    },
    [notify],
  );

  const closeGemini = useCallback(() => {
    setGeminiContext(null);
  }, []);

  // ==================== Settings Mutations ====================

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, ...patch };
      if (
        patch.theme &&
        (patch.theme === 'sepia' || patch.theme === 'night-warm') &&
        patch.cyberPracticeMode === undefined
      ) {
        next.cyberPracticeMode = false;
      }
      saveSettings(next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    const order: AppSettings['theme'][] = ['light', 'sepia', 'night-warm', 'dark'];
    const labels: Record<AppSettings['theme'], string> = {
      light: '实验室白',
      sepia: '护眼暖纸（已关闭赛博霓虹）',
      'night-warm': '暖夜护眼（已关闭赛博霓虹）',
      dark: '孤星暗室',
    };
    const cur = settingsRef.current.theme;
    const nextTheme = order[(order.indexOf(cur) + 1) % order.length];
    const disableCyber = nextTheme === 'sepia' || nextTheme === 'night-warm';
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        theme: nextTheme,
        ...(disableCyber ? { cyberPracticeMode: false } : {}),
      };
      saveSettings(next);
      return next;
    });
    notify(`已切换主题：${labels[nextTheme]}`, 'info');
  }, [notify]);

  // ==================== Bank Mutations ====================

  const addQuestions = useCallback(
    async (
      newQs: Array<Omit<Question, 'id' | 'createdAt' | 'updatedAt'>>,
      mode: boolean | ImportDuplicateStrategy = 'skip',
      options?: { pruneMissingInSameSubject?: boolean; deleteQuestionIds?: string[] },
    ): Promise<{ added: number; updated: number; skipped: number; deleted: number }> => {
      const strategy: ImportDuplicateStrategy =
        typeof mode === 'boolean' ? (mode ? 'skip' : 'append') : mode;
      const plan = planQuestionImport(questionsRef.current, newQs, strategy, {
        pruneMissingInSameSubject: Boolean(options?.pruneMissingInSameSubject),
      });
      const { toInsert, toUpdate, added, updated, skipped } = plan;

      let deleteIds: string[] = [];
      if (options?.deleteQuestionIds) {
        const allowed = new Set(plan.missingInSameSubject.map((q) => q.id));
        deleteIds = Array.from(new Set(options.deleteQuestionIds.filter((id) => allowed.has(id))));
      } else {
        deleteIds = plan.toDeleteIds;
      }

      const toPersist = [...toUpdate, ...toInsert];
      if (toPersist.length > 0) {
        await putQuestions(toPersist);
      }
      if (deleteIds.length > 0) {
        await dbDeleteQuestions(deleteIds);
      }

      if (toPersist.length > 0 || deleteIds.length > 0) {
        const updatedMap = new Map(toUpdate.map((q) => [q.id, q]));
        const deleteSet = new Set(deleteIds);
        const computeNext = (prev: Question[]) => {
          const kept = deleteSet.size > 0 ? prev.filter((item) => !deleteSet.has(item.id)) : prev;
          const mapped =
            toUpdate.length > 0 ? kept.map((item) => updatedMap.get(item.id) ?? item) : kept;
          return toInsert.length > 0 ? [...mapped, ...toInsert] : mapped;
        };
        questionsRef.current = computeNext(questionsRef.current);
        setQuestions(computeNext);

        if (deleteIds.length > 0) {
          setProgressMap((prev) => {
            const next = { ...prev };
            for (const id of deleteIds) delete next[id];
            return next;
          });
        }
      }
      return { added, updated, skipped, deleted: deleteIds.length };
    },
    [],
  );

  const updateQuestion = useCallback(async (q: Question) => {
    const updated: Question = { ...q, updatedAt: Date.now() };
    await putQuestions([updated]);
    setQuestions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  }, []);

  const deleteQuestions = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    await dbDeleteQuestions(ids);
    setQuestions((prev) => prev.filter((q) => !idSet.has(q.id)));
    setProgressMap((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
  }, []);

  const batchUpdateQuestions = useCallback(
    async (
      ids: string[],
      patch: { subject?: string; chapter?: string; difficulty?: Difficulty; addTags?: string[] },
    ) => {
      const idSet = new Set(ids);
      const now = Date.now();
      const updatedList: Question[] = [];
      setQuestions((prev) =>
        prev.map((q) => {
          if (!idSet.has(q.id)) return q;
          const nextTags = patch.addTags?.length
            ? Array.from(new Set([...q.tags, ...patch.addTags]))
            : q.tags;
          const updated: Question = {
            ...q,
            subject: patch.subject !== undefined ? patch.subject : q.subject,
            chapter: patch.chapter !== undefined ? patch.chapter : q.chapter,
            difficulty: patch.difficulty !== undefined ? patch.difficulty : q.difficulty,
            tags: nextTags,
            updatedAt: now,
          };
          updatedList.push(updated);
          return updated;
        }),
      );
      if (updatedList.length > 0) {
        await putQuestions(updatedList);
      }
    },
    [],
  );

  const clearDemoQuestions = useCallback(async () => {
    const demoIds = questionsRef.current.filter((q) => q.source === 'demo').map((q) => q.id);
    if (demoIds.length === 0) {
      notify('当前没有可清空的示例题目', 'info');
      return;
    }
    await deleteQuestions(demoIds);
    notify(`已清空 ${demoIds.length} 道示例题目`, 'success');
  }, [deleteQuestions, notify]);

  const restoreDemoQuestions = useCallback(async (): Promise<number> => {
    const samples = buildSampleQuestions();
    const existingIds = new Set(questionsRef.current.map((q) => q.id));
    const missing = samples.filter((s) => !existingIds.has(s.id));
    if (missing.length > 0) {
      await putQuestions(missing);
      setQuestions((prev) => [...prev, ...missing]);
    }
    return missing.length;
  }, []);

  // ==================== Progress & Backup Mutations ====================

  const appendAttemptEvent = useCallback(
    (questionId: string, isCorrect: boolean, at: number, studySeconds = 0) => {
      const ev: AttemptEvent = {
        id: generateId('ev'),
        questionId,
        isCorrect,
        at,
        date: formatDateKey(new Date(at)),
        ...(studySeconds > 0 ? { studySeconds: Math.round(studySeconds) } : {}),
        device: detectDeviceLabel(),
      };
      const next =
        attemptEventsRef.current.length >= MAX_ATTEMPT_EVENTS
          ? [...attemptEventsRef.current.slice(attemptEventsRef.current.length - MAX_ATTEMPT_EVENTS + 1), ev]
          : [...attemptEventsRef.current, ev];
      attemptEventsRef.current = next;
      setAttemptEvents(next);
      void putAttemptEvent(ev);
    },
    [],
  );

  const touchDailyLog = useCallback((isCorrectDelta: number, attemptDelta: number, seconds = 0) => {
    const today = formatDateKey();
    const prev = dailyRef.current[today] ?? {
      date: today,
      attempts: 0,
      correct: 0,
      studySeconds: 0,
    };
    const next: DailyActivity = {
      date: today,
      attempts: prev.attempts + attemptDelta,
      correct: prev.correct + isCorrectDelta,
      studySeconds: prev.studySeconds + Math.max(0, Math.round(seconds)),
    };
    dailyRef.current = { ...dailyRef.current, [today]: next };
    setDailyLogs((p) => ({ ...p, [today]: next }));
    void putDailyLog(next);
  }, []);

  const logStudySeconds = useCallback(
    (seconds: number) => {
      if (seconds <= 0) return;
      touchDailyLog(0, 0, seconds);
    },
    [touchDailyLog],
  );

  const recordAnswer = useCallback(
    (questionId: string, userAnswer: string[], opts: RecordAnswerOptions = {}) => {
      const q = questionsRef.current.find((item) => item.id === questionId);
      if (!q) return { isCorrect: false, autoRemovedFromWrong: false };
      const { isCorrect } = evaluateAnswer(q, userAnswer, 'strict', 1);
      const prev = progressRef.current[questionId] ?? emptyProgress(questionId);
      const threshold = settingsRef.current.autoRemoveWrongAfter;
      const now = Date.now();

      const nextConsecutive = isCorrect ? prev.consecutiveCorrect + 1 : 0;
      let nextInWrong = prev.inWrongBook;
      let autoRemovedFromWrong = false;

      if (!isCorrect && !opts.skipAutoWrongBook) {
        nextInWrong = true;
      } else if (isCorrect && prev.inWrongBook && threshold > 0 && nextConsecutive >= threshold) {
        nextInWrong = false;
        autoRemovedFromWrong = true;
      }

      let nextSrs = prev.srs;
      if (!isCorrect && opts.autoEnrollSRSOnWrong !== false) {
        nextSrs = {
          ...(prev.srs ?? createInitialSRS(now)),
          repetitions: 0,
          intervalDays: 0,
          nextReviewAt: now,
        };
      }

      const next: QuestionProgress = {
        ...prev,
        attempts: prev.attempts + 1,
        correctCount: prev.correctCount + (isCorrect ? 1 : 0),
        wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
        consecutiveCorrect: nextConsecutive,
        lastResult: isCorrect ? 'correct' : 'wrong',
        lastUserAnswer: userAnswer.slice().sort(),
        lastAttemptAt: now,
        inWrongBook: nextInWrong,
        srs: nextSrs,
      };

      progressRef.current = { ...progressRef.current, [questionId]: next };
      setProgressMap((p) => ({ ...p, [questionId]: next }));
      void putProgress(next);
      touchDailyLog(isCorrect ? 1 : 0, 1, opts.studySeconds ?? 0);
      appendAttemptEvent(questionId, isCorrect, now, opts.studySeconds ?? 0);

      return { isCorrect, autoRemovedFromWrong };
    },
    [touchDailyLog, appendAttemptEvent],
  );

  const gradeSRS = useCallback(
    (questionId: string, rating: SRSRating, countAttempt = false) => {
      const now = Date.now();
      const prev = progressRef.current[questionId] ?? emptyProgress(questionId);
      const nextSrs = applySRSRating(prev.srs, rating, now);
      const next: QuestionProgress = {
        ...prev,
        srs: nextSrs,
        lastAttemptAt: now,
      };
      progressRef.current = { ...progressRef.current, [questionId]: next };
      setProgressMap((p) => ({ ...p, [questionId]: next }));
      void putProgress(next);
      if (countAttempt) {
        const isCorrect = rating >= 3;
        touchDailyLog(isCorrect ? 1 : 0, 1, 0);
        appendAttemptEvent(questionId, isCorrect, now, 0);
      }
    },
    [touchDailyLog, appendAttemptEvent],
  );

  const toggleBookmark = useCallback((questionId: string) => {
    const prev = progressRef.current[questionId] ?? emptyProgress(questionId);
    const next: QuestionProgress = { ...prev, bookmarked: !prev.bookmarked };
    progressRef.current = { ...progressRef.current, [questionId]: next };
    setProgressMap((p) => ({ ...p, [questionId]: next }));
    void putProgress(next);
  }, []);

  const setWrongBookStatus = useCallback((questionId: string, inWrongBook: boolean) => {
    const prev = progressRef.current[questionId] ?? emptyProgress(questionId);
    const next: QuestionProgress = {
      ...prev,
      inWrongBook,
      consecutiveCorrect: inWrongBook ? 0 : prev.consecutiveCorrect,
    };
    progressRef.current = { ...progressRef.current, [questionId]: next };
    setProgressMap((p) => ({ ...p, [questionId]: next }));
    void putProgress(next);
  }, []);

  const setMistakeReason = useCallback((questionId: string, reason: MistakeReason | undefined) => {
    const prev = progressRef.current[questionId] ?? emptyProgress(questionId);
    const next: QuestionProgress = {
      ...prev,
      mistakeReason: reason,
    };
    progressRef.current = { ...progressRef.current, [questionId]: next };
    setProgressMap((p) => ({ ...p, [questionId]: next }));
    void putProgress(next);
  }, []);

  const addConfusionPair = useCallback(
    (pair: Omit<ConfusionPair, 'id' | 'createdAt'>) => {
      const termA = pair.termA.trim();
      const termB = pair.termB.trim();
      if (!termA || !termB) return;
      const key = `${termA.toLowerCase()}||${termB.toLowerCase()}`;
      let added = false;
      setConfusionPairs((prev) => {
        if (prev.some((p) => `${p.termA.trim().toLowerCase()}||${p.termB.trim().toLowerCase()}` === key)) {
          return prev;
        }
        added = true;
        const item: ConfusionPair = {
          id: generateId('cmp'),
          termA: termA.slice(0, 60),
          termB: termB.slice(0, 60),
          diffSummary: pair.diffSummary.trim().slice(0, 500),
          questionIds: Array.from(new Set(pair.questionIds.filter(Boolean))),
          createdAt: Date.now(),
        };
        const next = [item, ...prev];
        saveConfusionPairs(next);
        return next;
      });
      notify(added ? '已收录至易混淆对照卡' : '该对照卡已存在，无需重复添加', added ? 'success' : 'info');
    },
    [notify],
  );

  const deleteConfusionPair = useCallback(
    (id: string) => {
      setConfusionPairs((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveConfusionPairs(next);
        return next;
      });
      notify('已删除对照卡', 'info');
    },
    [notify],
  );

  const updateNote = useCallback((questionId: string, note: string) => {
    const prev = progressRef.current[questionId] ?? emptyProgress(questionId);
    const next: QuestionProgress = { ...prev, note };
    progressRef.current = { ...progressRef.current, [questionId]: next };
    setProgressMap((p) => ({ ...p, [questionId]: next }));
    void putProgress(next);
  }, []);

  const updateSketch = useCallback((questionId: string, strokes: SketchStroke[]) => {
    const prev = progressRef.current[questionId] ?? emptyProgress(questionId);
    const next: QuestionProgress = {
      ...prev,
      sketch: strokes.length > 0 ? strokes : undefined,
    };
    progressRef.current = { ...progressRef.current, [questionId]: next };
    setProgressMap((p) => ({ ...p, [questionId]: next }));
    void putProgress(next);
  }, []);

  const enrollInSRS = useCallback(async (questionIds: string[]): Promise<number> => {
    const now = Date.now();
    const updates: QuestionProgress[] = [];
    const nextMap = { ...progressRef.current };
    for (const id of questionIds) {
      const prev = nextMap[id] ?? emptyProgress(id);
      if (prev.srs && prev.srs.nextReviewAt <= now) continue;
      const updated: QuestionProgress = {
        ...prev,
        srs: createInitialSRS(now),
      };
      nextMap[id] = updated;
      updates.push(updated);
    }
    if (updates.length > 0) {
      progressRef.current = nextMap;
      setProgressMap(nextMap);
      await putProgressBatch(updates);
    }
    return updates.length;
  }, []);

  const buildBackupPayload = useCallback((): BackupPayload => {
    return {
      version: 1,
      exportedAt: Date.now(),
      app: 'drillbench',
      questions: questionsRef.current,
      progress: Object.values(progressRef.current),
      records: recordsRef.current,
      dailyLogs: Object.values(dailyRef.current),
      attemptEvents: attemptEventsRef.current,
      confusionPairs: confusionPairsRef.current,
      settings: {
        ...settingsRef.current,
        geminiApiKey: '',
        githubGistToken: '',
      },
    };
  }, []);

  const pushCloudBackup = useCallback(
    async (silent = false): Promise<boolean> => {
      const cur = settingsRef.current;
      if (!cur.githubGistToken.trim()) {
        const msg = '请先填写 GitHub Token（需勾选 gist 权限）';
        if (!silent) {
          setCloudStatus({ tone: 'error', text: msg });
          notify(msg, 'warning');
        }
        return false;
      }
      if (!silent) {
        setCloudStatus({ tone: 'info', text: '正在上传至 GitHub 私有云 Gist…' });
      }
      const res = await pushBackupToGitHubGist({
        token: cur.githubGistToken,
        gistId: cur.githubGistId,
        payload: buildBackupPayload(),
      });
      if (!res.ok) {
        const msg = res.error || '云端备份失败';
        if (!silent) {
          setCloudStatus({ tone: 'error', text: msg });
          notify(msg, 'error');
        }
        return false;
      }
      const now = res.updatedAt ?? Date.now();
      const boundId = res.gistId || cur.githubGistId;
      setCloudUpdateAvailable(null);
      setSettings((prev) => {
        const next: AppSettings = {
          ...prev,
          githubGistId: res.gistId || prev.githubGistId,
          lastCloudSyncAt: now,
          lastBackupAt: now,
        };
        saveSettings(next);
        return next;
      });
      if (!silent) {
        const msg = `已同步至私有云 Gist（ID: ${boundId}）`;
        setCloudStatus({ tone: 'success', text: msg });
        notify(msg, 'success');
      }
      return true;
    },
    [buildBackupPayload, notify],
  );

  const saveSessionRecord = useCallback(
    async (record: SessionRecord) => {
      setRecords((prev) => {
        const existing = prev.find((r) => r.id === record.id);
        if (existing && existing.finishedAt > record.finishedAt) {
          return prev;
        }
        return [record, ...prev.filter((r) => r.id !== record.id)].sort(
          (a, b) => b.finishedAt - a.finishedAt,
        );
      });
      await putRecord(record);
      const cur = settingsRef.current;
      if (
        cur.autoCloudBackup &&
        cur.githubGistToken.trim() &&
        record.totalQuestions > 0 &&
        record.answeredCount >= record.totalQuestions &&
        !autoCloudSyncedIdsRef.current.has(record.id)
      ) {
        autoCloudSyncedIdsRef.current.add(record.id);
        void pushCloudBackup(true);
      }
    },
    [pushCloudBackup],
  );

  const deleteSessionRecord = useCallback(async (id: string) => {
    await dbDeleteRecord(id);
    setRecords((prev) => prev.filter((r) => r.id !== id));
    const [activePractice, activeReview] = await Promise.all([
      loadActivePracticeSessionAsync(),
      loadActiveReviewSessionAsync(),
    ]);
    if (activePractice?.sessionId === id) {
      await clearActivePracticeSessionAsync();
    }
    if (activeReview?.sessionId === id) {
      await clearActiveReviewSessionAsync();
    }
  }, []);

  const clearSessionRecords = useCallback(async () => {
    await Promise.all([
      dbClearRecords(),
      clearActivePracticeSessionAsync(),
      clearActiveReviewSessionAsync(),
    ]);
    setRecords([]);
    notify('已清空全部历史答卷记录', 'info');
  }, [notify]);

  const clearPracticeHistory = useCallback(
    async (opts?: { alsoClearWrongBookAndSRS?: boolean }) => {
      const alsoClearWrongBookAndSRS = Boolean(opts?.alsoClearWrongBookAndSRS);
      await Promise.all([
        dbClearRecords(),
        dbClearDailyLogs(),
        dbClearAttemptEvents(),
        clearActivePracticeSessionAsync(),
        clearActiveReviewSessionAsync(),
      ]);
      const nextMap = resetProgressAnswerHistory(progressRef.current, alsoClearWrongBookAndSRS);
      await putProgressBatch(Object.values(nextMap));
      progressRef.current = nextMap;
      setProgressMap(nextMap);
      setRecords([]);
      dailyRef.current = {};
      setDailyLogs({});
      attemptEventsRef.current = [];
      setAttemptEvents([]);
      notify(
        alsoClearWrongBookAndSRS
          ? '已清空全部历史记录、作答痕迹、错题本与复习计划（题库/收藏/笔记已保留）'
          : '已清空全部历史记录与作答痕迹（题库/错题本/复习计划/收藏/笔记已保留）',
        'info',
      );
    },
    [notify],
  );

  const exportFullBackup = useCallback(() => {
    const payload = buildBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerDownload(blob, `drillbench_backup_${formatDateKey()}.json`);
    const now = Date.now();
    setSettings((prev) => {
      const next = { ...prev, lastBackupAt: now };
      saveSettings(next);
      return next;
    });
    notify('已导出全量备份 JSON 文件', 'success');
  }, [buildBackupPayload, notify]);

  const importFullBackup = useCallback(
    async (jsonText: string, mode: 'merge' | 'replace' = 'replace') => {
      const parsed = JSON.parse(jsonText) as BackupPayload;
      if (Array.isArray(parsed)) {
        throw new Error(
          '检测到这是纯题库 JSON（不含刷题记录），请点击顶部「导入」按钮导入题库，勿在完整存档恢复处导入',
        );
      }
      if (
        parsed &&
        typeof parsed === 'object' &&
        (parsed as unknown as Record<string, unknown>).__drillbenchChunks === true
      ) {
        throw new Error(
          '检测到这是云端分片索引文件，请刷新页面确认显示 SYNC v2.2 后直接点击「拉取并合并」自动重组',
        );
      }
      if (!parsed || !Array.isArray(parsed.questions)) {
        throw new Error('无效的备份文件格式');
      }
      const finalPayload =
        mode === 'merge' ? mergeBackupPayloads(buildBackupPayload(), parsed) : parsed;

      await replaceAllData(finalPayload);
      await Promise.all([
        clearActivePracticeSessionAsync(),
        clearActiveReviewSessionAsync(),
      ]);
      localStorage.setItem(INITIALIZED_STORAGE_KEY, '1');

      const sortedRecords = (finalPayload.records ?? [])
        .slice()
        .sort((a, b) => b.finishedAt - a.finishedAt);
      const pMap: Record<string, QuestionProgress> = {};
      for (const p of finalPayload.progress ?? []) pMap[p.questionId] = p;
      const dMap: Record<string, DailyActivity> = {};
      for (const d of finalPayload.dailyLogs ?? []) dMap[d.date] = d;
      const events = (finalPayload.attemptEvents ?? []).slice().sort((a, b) => a.at - b.at);

      questionsRef.current = finalPayload.questions;
      progressRef.current = pMap;
      recordsRef.current = sortedRecords;
      dailyRef.current = dMap;
      attemptEventsRef.current = events;

      setQuestions(finalPayload.questions);
      setProgressMap(pMap);
      setRecords(sortedRecords);
      setDailyLogs(dMap);
      setAttemptEvents(events);

      if (Array.isArray(finalPayload.confusionPairs)) {
        const cleanedPairs = sanitizeConfusionPairs(finalPayload.confusionPairs);
        saveConfusionPairs(cleanedPairs);
        confusionPairsRef.current = cleanedPairs;
        setConfusionPairs(cleanedPairs);
      }

      if (mode === 'replace' && parsed.settings) {
        const localCur = settingsRef.current;
        const mergedSettings: AppSettings = {
          ...DEFAULT_SETTINGS,
          ...parsed.settings,
          geminiApiKey: parsed.settings.geminiApiKey || localCur.geminiApiKey,
          githubGistToken: parsed.settings.githubGistToken || localCur.githubGistToken,
          githubGistId: parsed.settings.githubGistId || localCur.githubGistId,
        };
        saveSettings(mergedSettings);
        setSettings(mergedSettings);
      }

      notify(
        mode === 'merge'
          ? `已智能合并备份：共 ${finalPayload.questions.length} 道题 · ${sortedRecords.length} 条记录`
          : `已恢复备份：共 ${finalPayload.questions.length} 道题 · ${sortedRecords.length} 条记录`,
        'success',
      );
    },
    [buildBackupPayload, notify],
  );

  const listCloudBackups = useCallback(async () => {
    setCloudStatus({ tone: 'info', text: '正在查询 GitHub 私有云存档…' });
    const res = await listDrillBenchGists(settingsRef.current.githubGistToken);
    if (!res.ok) {
      setCloudStatus({ tone: 'error', text: res.error || '查询云端存档失败' });
    } else if (res.gists.length === 0) {
      setCloudStatus({ tone: 'info', text: '当前 Token 下未找到 DrillBench 云端存档' });
    } else {
      setCloudStatus({
        tone: 'success',
        text: `找到 ${res.gists.length} 份云端存档，点击列表项即可切换绑定`,
      });
    }
    return res;
  }, []);

  const checkCloudUpdate = useCallback(async (): Promise<CloudUpdateNotice | null> => {
    const cur = settingsRef.current;
    if (!cur.githubGistToken.trim()) return null;
    const res = await checkGitHubGistUpdate({
      token: cur.githubGistToken,
      gistId: cur.githubGistId,
    });
    if (!res.ok || !res.gistId || !res.updatedAt) return null;
    if (res.updatedAt > cur.lastCloudSyncAt + 5000) {
      const notice: CloudUpdateNotice = {
        gistId: res.gistId,
        description: res.description || 'DrillBench 私有云备份',
        updatedAt: res.updatedAt,
      };
      setCloudUpdateAvailable(notice);
      return notice;
    }
    setCloudUpdateAvailable(null);
    return null;
  }, []);

  // Lightweight startup cloud update check (~3 KB metadata)
  useEffect(() => {
    if (!ready) return;
    if (!settingsRef.current.githubGistToken.trim()) return;
    const timer = window.setTimeout(() => {
      void checkCloudUpdate();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [ready, checkCloudUpdate]);

  const pullCloudBackup = useCallback(
    async (opts?: { gistId?: string; mode?: 'merge' | 'replace' }): Promise<boolean> => {
      const cur = settingsRef.current;
      let targetGistId = (opts?.gistId ?? cur.githubGistId).trim();

      setCloudStatus({ tone: 'info', text: '正在从 GitHub 私有云拉取备份…' });

      if (!targetGistId && cur.githubGistToken.trim()) {
        const found = await listDrillBenchGists(cur.githubGistToken);
        if (!found.ok) {
          const msg = found.error || '无法查询云端备份列表';
          setCloudStatus({ tone: 'error', text: msg });
          notify(msg, 'error');
          return false;
        }
        if (found.gists.length === 0) {
          const msg = '当前 GitHub Token 下未找到任何 DrillBench 云端存档';
          setCloudStatus({ tone: 'error', text: msg });
          notify(msg, 'warning');
          return false;
        }
        targetGistId = found.gists[0].id;
      }

      if (!targetGistId) {
        const msg = '请先填写 Gist ID，或填写 Token 后点击「查找云端存档」';
        setCloudStatus({ tone: 'error', text: msg });
        notify(msg, 'warning');
        return false;
      }

      const res = await pullBackupFromGitHubGist({
        token: cur.githubGistToken,
        gistId: targetGistId,
      });
      if (!res.ok || !res.jsonText) {
        const msg = res.error || '云端拉取失败';
        setCloudStatus({ tone: 'error', text: msg });
        notify(msg, 'error');
        return false;
      }
      try {
        const mode = opts?.mode ?? 'merge';
        await importFullBackup(res.jsonText, mode);
        const now = res.updatedAt ?? Date.now();
        setCloudUpdateAvailable(null);
        setSettings((prev) => {
          const next: AppSettings = {
            ...prev,
            githubGistId: targetGistId,
            lastCloudSyncAt: now,
            lastBackupAt: now,
          };
          saveSettings(next);
          return next;
        });
        setCloudStatus({
          tone: 'success',
          text:
            mode === 'merge'
              ? `拉取并合并成功：当前共 ${questionsRef.current.length} 道题 · ${recordsRef.current.length} 条记录`
              : `拉取并覆盖成功：当前共 ${questionsRef.current.length} 道题 · ${recordsRef.current.length} 条记录`,
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '解析云端备份失败';
        setCloudStatus({ tone: 'error', text: msg });
        notify(msg, 'error');
        return false;
      }
    },
    [importFullBackup, notify],
  );

  const resetAllData = useCallback(async () => {
    await dbClearAllData();
    await Promise.all([
      clearActivePracticeSessionAsync(),
      clearActiveReviewSessionAsync(),
    ]);
    localStorage.setItem(INITIALIZED_STORAGE_KEY, '1');
    questionsRef.current = [];
    progressRef.current = {};
    recordsRef.current = [];
    dailyRef.current = {};
    attemptEventsRef.current = [];
    setQuestions([]);
    setProgressMap({});
    setRecords([]);
    setDailyLogs({});
    setAttemptEvents([]);
    notify('已清空全部本地数据', 'info');
  }, [notify]);

  // ==================== Derived Memoized Values ====================

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) {
      if (q.subject) set.add(q.subject);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [questions]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) {
      for (const t of q.tags) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [questions]);

  const demoCount = useMemo(
    () => questions.filter((q) => q.source === 'demo').length,
    [questions],
  );

  const dueQuestionIds = useMemo(
    () => getDueQuestionIds(questions, progressMap),
    [questions, progressMap],
  );

  const wrongCount = useMemo(() => {
    let count = 0;
    for (const q of questions) {
      if (progressMap[q.id]?.inWrongBook) count += 1;
    }
    return count;
  }, [questions, progressMap]);

  const favoriteCount = useMemo(() => {
    let count = 0;
    for (const q of questions) {
      if (progressMap[q.id]?.bookmarked) count += 1;
    }
    return count;
  }, [questions, progressMap]);

  const todayKey = formatDateKey();
  const todayActivity: DailyActivity = useMemo(
    () =>
      dailyLogs[todayKey] ?? {
        date: todayKey,
        attempts: 0,
        correct: 0,
        studySeconds: 0,
      },
    [dailyLogs, todayKey],
  );

  const backupOverdue = useMemo(
    () =>
      shouldRemindBackup({
        lastBackupAt: settings.lastBackupAt,
        reminderDays: settings.backupReminderDays,
        questionCount: questions.length,
        recordCount: records.length,
      }),
    [settings.lastBackupAt, settings.backupReminderDays, questions.length, records.length],
  );

  // ==================== Memoized Context Values ====================

  const settingsValue = useMemo<SettingsContextValue>(
    () => ({ settings, updateSettings, toggleTheme }),
    [settings, updateSettings, toggleTheme],
  );

  const uiValue = useMemo<UIContextValue>(
    () => ({
      activeView,
      setActiveView,
      launchIntent,
      launchSession,
      clearLaunchIntent,
      importOpen,
      setImportOpen,
      searchOpen,
      setSearchOpen,
      shortcutsOpen,
      setShortcutsOpen,
      settingsOpen,
      setSettingsOpen,
      themeConsoleOpen,
      setThemeConsoleOpen,
      editingQuestion,
      editorOpen,
      openNewQuestionEditor,
      openEditQuestionEditor,
      closeQuestionEditor,
      geminiContext,
      askGemini,
      closeGemini,
      toasts,
      notify,
      dismissToast,
      cloudStatus,
      cloudUpdateAvailable,
      dismissCloudUpdate,
      initError,
      memoryMode,
      retryInit,
      enterMemoryMode,
      swUpdateAvailable,
      applySwUpdate,
      dismissSwUpdate,
      isOffline,
    }),
    [
      activeView,
      setActiveView,
      launchIntent,
      launchSession,
      clearLaunchIntent,
      importOpen,
      searchOpen,
      shortcutsOpen,
      settingsOpen,
      themeConsoleOpen,
      editingQuestion,
      editorOpen,
      openNewQuestionEditor,
      openEditQuestionEditor,
      closeQuestionEditor,
      geminiContext,
      askGemini,
      closeGemini,
      toasts,
      notify,
      dismissToast,
      cloudStatus,
      cloudUpdateAvailable,
      dismissCloudUpdate,
      initError,
      memoryMode,
      retryInit,
      enterMemoryMode,
      swUpdateAvailable,
      applySwUpdate,
      dismissSwUpdate,
      isOffline,
    ],
  );

  const bankValue = useMemo<BankContextValue>(
    () => ({
      ready,
      questions,
      subjects,
      allTags,
      demoCount,
      addQuestions,
      updateQuestion,
      deleteQuestions,
      batchUpdateQuestions,
      clearDemoQuestions,
      restoreDemoQuestions,
    }),
    [
      ready,
      questions,
      subjects,
      allTags,
      demoCount,
      addQuestions,
      updateQuestion,
      deleteQuestions,
      batchUpdateQuestions,
      clearDemoQuestions,
      restoreDemoQuestions,
    ],
  );

  const progressValue = useMemo<ProgressContextValue>(
    () => ({
      progressMap,
      records,
      dailyLogs,
      attemptEvents,
      confusionPairs,
      dueQuestionIds,
      wrongCount,
      favoriteCount,
      todayActivity,
      backupOverdue,
      recordAnswer,
      logStudySeconds,
      gradeSRS,
      toggleBookmark,
      setWrongBookStatus,
      setMistakeReason,
      addConfusionPair,
      deleteConfusionPair,
      updateNote,
      updateSketch,
      enrollInSRS,
      saveSessionRecord,
      deleteSessionRecord,
      clearSessionRecords,
      clearPracticeHistory,
      exportFullBackup,
      importFullBackup,
      listCloudBackups,
      pushCloudBackup,
      pullCloudBackup,
      checkCloudUpdate,
      resetAllData,
    }),
    [
      progressMap,
      records,
      dailyLogs,
      attemptEvents,
      confusionPairs,
      dueQuestionIds,
      wrongCount,
      favoriteCount,
      todayActivity,
      backupOverdue,
      recordAnswer,
      logStudySeconds,
      gradeSRS,
      toggleBookmark,
      setWrongBookStatus,
      setMistakeReason,
      addConfusionPair,
      deleteConfusionPair,
      updateNote,
      updateSketch,
      enrollInSRS,
      saveSessionRecord,
      deleteSessionRecord,
      clearSessionRecords,
      clearPracticeHistory,
      exportFullBackup,
      importFullBackup,
      listCloudBackups,
      pushCloudBackup,
      pullCloudBackup,
      checkCloudUpdate,
      resetAllData,
    ],
  );

  return (
    <SettingsContext.Provider value={settingsValue}>
      <UIContext.Provider value={uiValue}>
        <BankContext.Provider value={bankValue}>
          <ProgressContext.Provider value={progressValue}>
            {children}
          </ProgressContext.Provider>
        </BankContext.Provider>
      </UIContext.Provider>
    </SettingsContext.Provider>
  );
};

// ==================== Consumer Hooks ====================

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within AppProvider');
  return ctx;
}

export function useUI(): UIContextValue {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used within AppProvider');
  return ctx;
}

export function useBank(): BankContextValue {
  const ctx = useContext(BankContext);
  if (!ctx) throw new Error('useBank must be used within AppProvider');
  return ctx;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used within AppProvider');
  return ctx;
}

export type AppContextValue = SettingsContextValue &
  UIContextValue &
  BankContextValue &
  ProgressContextValue;

export function useApp(): AppContextValue {
  const settings = useSettings();
  const ui = useUI();
  const bank = useBank();
  const progress = useProgress();
  return useMemo(
    () => ({ ...settings, ...ui, ...bank, ...progress }),
    [settings, ui, bank, progress],
  );
}
