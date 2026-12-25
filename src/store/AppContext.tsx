import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings,
  AppView,
  BackupPayload,
  ConfusionPair,
  DailyActivity,
  Difficulty,
  MistakeReason,
  PracticeLaunchIntent,
  Question,
  QuestionProgress,
  SessionRecord,
  SRSRating,
} from '../types';
import {
  clearAllData as dbClearAllData,
  clearDailyLogs as dbClearDailyLogs,
  clearRecords as dbClearRecords,
  DEFAULT_SETTINGS,
  deleteQuestions as dbDeleteQuestions,
  deleteRecord as dbDeleteRecord,
  INITIALIZED_STORAGE_KEY,
  loadAllData,
  loadSettings,
  putDailyLog,
  putProgress,
  putProgressBatch,
  putQuestions,
  putRecord,
  replaceAllData,
  saveSettings,
} from '../lib/db';
import {
  clearActivePracticeSession,
  clearActiveReviewSession,
  loadActivePracticeSession,
  loadActiveReviewSession,
  resetProgressAnswerHistory,
} from '../lib/sessionPersistence';
import { markBootSplashPlayed, shouldPlayBootSplash } from '../lib/rhineTheme';
import { evaluateAnswer } from '../lib/scoring';
import { applySRSRating, createInitialSRS, getDueQuestionIds } from '../lib/srs';
import { buildSampleQuestions } from '../lib/sampleData';
import {
  buildGeminiPrompt,
  copyAndOpenGeminiWeb,
  type GeminiQuestionContext,
} from '../lib/gemini';
import {
  fetchSyncInfo,
  pullBankSnapshot,
  pushBankSnapshot,
  syncCurrentQuestionToServer,
  type SyncServerInfo,
} from '../lib/antigravitySync';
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

interface RecordAnswerOptions {
  studySeconds?: number;
  skipAutoWrongBook?: boolean;
  autoEnrollSRSOnWrong?: boolean;
}

interface AppContextValue {
  ready: boolean;
  questions: Question[];
  progressMap: Record<string, QuestionProgress>;
  records: SessionRecord[];
  dailyLogs: Record<string, DailyActivity>;
  settings: AppSettings;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  launchIntent: PracticeLaunchIntent | null;
  launchSession: (intent: Omit<PracticeLaunchIntent, 'id'>) => void;
  clearLaunchIntent: () => void;

  // Derived quick counts
  subjects: string[];
  allTags: string[];
  dueQuestionIds: string[];
  wrongCount: number;
  favoriteCount: number;
  todayActivity: DailyActivity;
  demoCount: number;

  // Modals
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
  bootSplashOpen: boolean;
  replayBootSplash: () => void;
  dismissBootSplash: () => void;
  syncModalOpen: boolean;
  setSyncModalOpen: (open: boolean) => void;
  editingQuestion: Question | null;
  editorOpen: boolean;
  openNewQuestionEditor: () => void;
  openEditQuestionEditor: (q: Question) => void;
  closeQuestionEditor: () => void;
  geminiContext: GeminiQuestionContext | null;
  askGemini: (ctx: GeminiQuestionContext) => void;
  closeGemini: () => void;

  // LAN / Antigravity Live Sync
  syncInfo: SyncServerInfo | null;
  syncConnected: boolean;
  lastSyncedAt: number | null;
  lastSyncedQuestionId: string | null;
  refreshSyncInfo: () => Promise<SyncServerInfo | null>;
  reportActiveQuestion: (
    ctx: GeminiQuestionContext & {
      mode: string;
      submitted?: boolean;
      revealed?: boolean;
      immediate?: boolean;
    },
  ) => Promise<boolean>;
  pushBankToServer: () => Promise<boolean>;
  pullBankFromServer: () => Promise<boolean>;

  // Toasts
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Data Mutations
  addQuestions: (
    newQs: Array<Omit<Question, 'id' | 'createdAt' | 'updatedAt'>>,
    mode?: boolean | ImportDuplicateStrategy,
  ) => Promise<{ added: number; updated: number; skipped: number }>;
  updateQuestion: (q: Question) => Promise<void>;
  deleteQuestions: (ids: string[]) => Promise<void>;
  batchUpdateQuestions: (
    ids: string[],
    patch: { subject?: string; chapter?: string; difficulty?: Difficulty; addTags?: string[] },
  ) => Promise<void>;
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
  confusionPairs: ConfusionPair[];
  addConfusionPair: (pair: Omit<ConfusionPair, 'id' | 'createdAt'>) => void;
  deleteConfusionPair: (id: string) => void;
  updateNote: (questionId: string, note: string) => void;
  enrollInSRS: (questionIds: string[]) => Promise<number>;
  saveSessionRecord: (record: SessionRecord) => Promise<void>;
  deleteSessionRecord: (id: string) => Promise<void>;
  clearSessionRecords: () => Promise<void>;
  clearPracticeHistory: (opts?: { alsoClearWrongBookAndSRS?: boolean }) => Promise<void>;

  // Settings & Maintenance
  updateSettings: (patch: Partial<AppSettings>) => void;
  toggleTheme: () => void;
  clearDemoQuestions: () => Promise<void>;
  restoreDemoQuestions: () => Promise<number>;
  exportFullBackup: () => void;
  importFullBackup: (jsonText: string, mode?: 'merge' | 'replace') => Promise<void>;
  listCloudBackups: () => Promise<{ ok: boolean; gists: CloudGistSummary[]; error?: string }>;
  pushCloudBackup: (silent?: boolean) => Promise<boolean>;
  pullCloudBackup: (opts?: { gistId?: string; mode?: 'merge' | 'replace' }) => Promise<boolean>;
  cloudStatus: { tone: 'info' | 'success' | 'error'; text: string } | null;
  backupOverdue: boolean;
  resetAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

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
  const [confusionPairs, setConfusionPairs] = useState<ConfusionPair[]>(() => loadConfusionPairs());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [activeView, setActiveViewState] = useState<AppView>(() => readViewFromHash());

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
  const [launchIntent, setLaunchIntent] = useState<PracticeLaunchIntent | null>(null);
  const intentCounter = useRef(1);

  const [importOpen, setImportOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeConsoleOpen, setThemeConsoleOpen] = useState(false);
  const [bootSplashOpen, setBootSplashOpen] = useState(false);
  const bootCheckedRef = useRef(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [geminiContext, setGeminiContext] = useState<GeminiQuestionContext | null>(null);

  const [syncInfo, setSyncInfo] = useState<SyncServerInfo | null>(null);
  const [syncConnected, setSyncConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastSyncedQuestionId, setLastSyncedQuestionId] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const syncConnectedRef = useRef(false);
  syncConnectedRef.current = syncConnected;

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [cloudStatus, setCloudStatus] = useState<{
    tone: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  // Mirror refs for synchronous reads inside callbacks
  const questionsRef = useRef(questions);
  const progressRef = useRef(progressMap);
  const dailyRef = useRef(dailyLogs);
  const recordsRef = useRef(records);
  const confusionPairsRef = useRef(confusionPairs);
  const settingsRef = useRef(settings);
  const autoCloudSyncedIdsRef = useRef<Set<string>>(new Set());
  questionsRef.current = questions;
  progressRef.current = progressMap;
  dailyRef.current = dailyLogs;
  recordsRef.current = records;
  confusionPairsRef.current = confusionPairs;
  settingsRef.current = settings;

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

  // Apply theme, accent, cyber mode & intensity attributes
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.accent = settings.accentColor;
    document.documentElement.dataset.cyber = settings.cyberPracticeMode ? 'on' : 'off';
    document.documentElement.dataset.cyberIntensity = settings.cyberIntensity;
  }, [settings.theme, settings.accentColor, settings.cyberPracticeMode, settings.cyberIntensity]);

  // Auto-trigger Rhine OS boot splash once ready (respects session/always/off)
  useEffect(() => {
    if (!ready || bootCheckedRef.current) return;
    bootCheckedRef.current = true;
    if (shouldPlayBootSplash(settingsRef.current.bootSplashMode)) {
      markBootSplashPlayed();
      setBootSplashOpen(true);
    }
  }, [ready]);

  const replayBootSplash = useCallback(() => {
    setBootSplashOpen(true);
  }, []);

  const dismissBootSplash = useCallback(() => {
    setBootSplashOpen(false);
  }, []);

  // Initial load from IndexedDB + auto-seed demo questions on very first visit
  useEffect(() => {
    let active = true;
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    (async () => {
      try {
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

        if (!active) return;
        const pMap: Record<string, QuestionProgress> = {};
        for (const p of loaded.progress) pMap[p.questionId] = p;
        const dMap: Record<string, DailyActivity> = {};
        for (const d of loaded.dailyLogs) dMap[d.date] = d;

        setQuestions(initialQuestions);
        setProgressMap(pMap);
        setRecords(loaded.records);
        setDailyLogs(dMap);
      } catch (err) {
        console.error('Failed to load IndexedDB:', err);
        if (active) notify('本地数据库初始化失败，请检查浏览器隐私设置', 'error');
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [notify]);

  // Global keyboard shortcuts: Ctrl+K search, ? cheatsheet, Esc closes modals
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

  const launchSession = useCallback((intent: Omit<PracticeLaunchIntent, 'id'>) => {
    const id = intentCounter.current++;
    setLaunchIntent({ ...intent, id });
    setActiveView(intent.target);
  }, []);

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
    (ctx: GeminiQuestionContext) => {
      if (settingsRef.current.geminiMode === 'web') {
        const prompt = buildGeminiPrompt(ctx, ctx.defaultPreset ?? 'explain');
        void copyAndOpenGeminiWeb(prompt).then(({ copied }) => {
          if (copied) {
            notify('已复制题目并打开 Gemini 网页版，粘贴 (Ctrl+V) 即可发送', 'success');
          } else {
            notify('已打开 Gemini 网页版，但自动复制失败，请手动复制题目', 'warning');
          }
        });
        return;
      }
      setGeminiContext(ctx);
    },
    [notify],
  );

  const closeGemini = useCallback(() => {
    setGeminiContext(null);
  }, []);

  const refreshSyncInfo = useCallback(async (): Promise<SyncServerInfo | null> => {
    const info = await fetchSyncInfo();
    setSyncInfo(info);
    setSyncConnected(Boolean(info?.ok));
    if (info?.currentQuestionSummary) {
      setLastSyncedAt(info.currentQuestionSummary.updatedAt);
      setLastSyncedQuestionId(info.currentQuestionSummary.id);
    }
    return info;
  }, []);

  useEffect(() => {
    if (!ready) return;
    void refreshSyncInfo();
  }, [ready, refreshSyncInfo]);

  const reportActiveQuestion = useCallback(
    async (
      ctx: GeminiQuestionContext & {
        mode: string;
        submitted?: boolean;
        revealed?: boolean;
        immediate?: boolean;
      },
    ): Promise<boolean> => {
      if (!ctx.immediate && !syncConnectedRef.current) return false;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }

      const sendNow = async (): Promise<boolean> => {
        const prog = progressRef.current[ctx.question.id];
        const formattedPrompt = buildGeminiPrompt(ctx, ctx.defaultPreset ?? 'explain');
        const res = await syncCurrentQuestionToServer({
          question: {
            id: ctx.question.id,
            type: ctx.question.type,
            stem: ctx.question.stem,
            options: ctx.question.options,
            answer: ctx.question.answer,
            explanation: ctx.question.explanation,
            subject: ctx.question.subject,
            chapter: ctx.question.chapter,
            tags: ctx.question.tags,
            difficulty: ctx.question.difficulty,
          },
          mode: ctx.mode,
          userAnswer: ctx.userAnswer,
          submitted: ctx.submitted,
          revealed: ctx.revealed,
          includeAnswer: ctx.includeAnswer,
          preset: ctx.defaultPreset ?? 'explain',
          formattedPrompt,
          note: prog?.note || undefined,
          wrongCount: prog?.wrongCount || undefined,
        });
        if (res.ok) {
          setSyncConnected(true);
          setLastSyncedAt(res.updatedAt ?? Date.now());
          setLastSyncedQuestionId(ctx.question.id);
          return true;
        }
        return false;
      };

      if (ctx.immediate) {
        return sendNow();
      }
      return new Promise((resolve) => {
        syncTimerRef.current = window.setTimeout(() => {
          syncTimerRef.current = null;
          void sendNow().then(resolve);
        }, 300);
      });
    },
    [],
  );

  const buildBackupPayload = useCallback((): BackupPayload => {
    return {
      version: 1,
      exportedAt: Date.now(),
      app: 'drillbench',
      questions: questionsRef.current,
      progress: Object.values(progressRef.current),
      records: recordsRef.current,
      dailyLogs: Object.values(dailyRef.current),
      confusionPairs: confusionPairsRef.current,
      settings: {
        ...settingsRef.current,
        geminiApiKey: '',
        githubGistToken: '',
      },
    };
  }, []);

  const pushBankToServer = useCallback(async (): Promise<boolean> => {
    const payload = buildBackupPayload();
    const res = await pushBankSnapshot(payload);
    if (!res.ok) {
      notify('上传失败：未连接到本机同步服务', 'error');
      return false;
    }
    notify(`已上传题库快照至电脑端（共 ${res.questionCount ?? payload.questions.length} 题）`, 'success');
    await refreshSyncInfo();
    return true;
  }, [buildBackupPayload, notify, refreshSyncInfo]);

  const pullBankFromServer = useCallback(async (): Promise<boolean> => {
    const snapshot = await pullBankSnapshot();
    if (!snapshot || !Array.isArray(snapshot.questions)) {
      notify('本机服务器暂无已上传的题库快照', 'warning');
      return false;
    }
    await replaceAllData(snapshot);
    localStorage.setItem(INITIALIZED_STORAGE_KEY, '1');
    const pMap: Record<string, QuestionProgress> = {};
    for (const p of snapshot.progress ?? []) pMap[p.questionId] = p;
    const dMap: Record<string, DailyActivity> = {};
    for (const d of snapshot.dailyLogs ?? []) dMap[d.date] = d;
    setQuestions(snapshot.questions);
    setProgressMap(pMap);
    setRecords(snapshot.records ?? []);
    setDailyLogs(dMap);
    notify(`已拉取最新题库快照：共 ${snapshot.questions.length} 道题目`, 'success');
    await refreshSyncInfo();
    return true;
  }, [notify, refreshSyncInfo]);

  const addQuestions = useCallback(
    async (
      newQs: Array<Omit<Question, 'id' | 'createdAt' | 'updatedAt'>>,
      mode: boolean | ImportDuplicateStrategy = 'skip',
    ): Promise<{ added: number; updated: number; skipped: number }> => {
      const strategy: ImportDuplicateStrategy =
        typeof mode === 'boolean' ? (mode ? 'skip' : 'append') : mode;
      const { toInsert, toUpdate, added, updated, skipped } = planQuestionImport(
        questionsRef.current,
        newQs,
        strategy,
      );

      const toPersist = [...toUpdate, ...toInsert];
      if (toPersist.length > 0) {
        await putQuestions(toPersist);
        const updatedMap = new Map(toUpdate.map((q) => [q.id, q]));
        setQuestions((prev) => {
          const next = toUpdate.length > 0 ? prev.map((item) => updatedMap.get(item.id) ?? item) : prev;
          return toInsert.length > 0 ? [...next, ...toInsert] : next;
        });
      }
      return { added, updated, skipped };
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
        // Queue wrong question for immediate/today spaced review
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

      return { isCorrect, autoRemovedFromWrong };
    },
    [touchDailyLog],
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
        touchDailyLog(rating >= 3 ? 1 : 0, 1, 0);
      }
    },
    [touchDailyLog],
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
      const item: ConfusionPair = {
        id: generateId('cmp'),
        termA: termA.slice(0, 60),
        termB: termB.slice(0, 60),
        diffSummary: pair.diffSummary.trim().slice(0, 500),
        questionIds: Array.from(new Set(pair.questionIds.filter(Boolean))),
        createdAt: Date.now(),
      };
      setConfusionPairs((prev) => {
        const next = [item, ...prev];
        saveConfusionPairs(next);
        return next;
      });
      notify('已添加易混淆对照卡', 'success');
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

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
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

  const saveSessionRecord = useCallback(async (record: SessionRecord) => {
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
  }, [pushCloudBackup]);

  const deleteSessionRecord = useCallback(async (id: string) => {
    await dbDeleteRecord(id);
    setRecords((prev) => prev.filter((r) => r.id !== id));
    if (loadActivePracticeSession()?.sessionId === id) {
      clearActivePracticeSession();
    }
    if (loadActiveReviewSession()?.sessionId === id) {
      clearActiveReviewSession();
    }
  }, []);

  const clearSessionRecords = useCallback(async () => {
    await dbClearRecords();
    clearActivePracticeSession();
    clearActiveReviewSession();
    setRecords([]);
    notify('已清空全部历史答卷记录', 'info');
  }, [notify]);

  const clearPracticeHistory = useCallback(
    async (opts?: { alsoClearWrongBookAndSRS?: boolean }) => {
      const alsoClearWrongBookAndSRS = Boolean(opts?.alsoClearWrongBookAndSRS);
      await Promise.all([dbClearRecords(), dbClearDailyLogs()]);
      clearActivePracticeSession();
      clearActiveReviewSession();
      const nextMap = resetProgressAnswerHistory(progressRef.current, alsoClearWrongBookAndSRS);
      await putProgressBatch(Object.values(nextMap));
      progressRef.current = nextMap;
      setProgressMap(nextMap);
      setRecords([]);
      dailyRef.current = {};
      setDailyLogs({});
      notify(
        alsoClearWrongBookAndSRS
          ? '已清空全部历史记录、作答痕迹、错题本与复习计划（题库/收藏/笔记已保留）'
          : '已清空全部历史记录与作答痕迹（题库/错题本/复习计划/收藏/笔记已保留）',
        'info',
      );
    },
    [notify],
  );

  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        theme: prev.theme === 'dark' ? 'light' : 'dark',
      };
      saveSettings(next);
      return next;
    });
  }, []);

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
          '检测到这是云端分片索引文件，请刷新页面确认显示 SYNC v2.1 后直接点击「拉取并合并」自动重组',
        );
      }
      if (!parsed || !Array.isArray(parsed.questions)) {
        throw new Error('无效的备份文件格式');
      }
      const finalPayload =
        mode === 'merge' ? mergeBackupPayloads(buildBackupPayload(), parsed) : parsed;

      await replaceAllData(finalPayload);
      clearActivePracticeSession();
      clearActiveReviewSession();
      localStorage.setItem(INITIALIZED_STORAGE_KEY, '1');

      const sortedRecords = (finalPayload.records ?? [])
        .slice()
        .sort((a, b) => b.finishedAt - a.finishedAt);
      const pMap: Record<string, QuestionProgress> = {};
      for (const p of finalPayload.progress ?? []) pMap[p.questionId] = p;
      const dMap: Record<string, DailyActivity> = {};
      for (const d of finalPayload.dailyLogs ?? []) dMap[d.date] = d;

      // Sync refs immediately so back-to-back exports/uploads see restored data
      questionsRef.current = finalPayload.questions;
      progressRef.current = pMap;
      recordsRef.current = sortedRecords;
      dailyRef.current = dMap;

      setQuestions(finalPayload.questions);
      setProgressMap(pMap);
      setRecords(sortedRecords);
      setDailyLogs(dMap);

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

  const resetAllData = useCallback(async () => {
    await dbClearAllData();
    clearActivePracticeSession();
    clearActiveReviewSession();
    localStorage.setItem(INITIALIZED_STORAGE_KEY, '1');
    setQuestions([]);
    setProgressMap({});
    setRecords([]);
    setDailyLogs({});
    notify('已清空全部本地数据', 'info');
  }, [notify]);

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
  const todayActivity: DailyActivity = dailyLogs[todayKey] ?? {
    date: todayKey,
    attempts: 0,
    correct: 0,
    studySeconds: 0,
  };

  const demoCount = useMemo(
    () => questions.filter((q) => q.source === 'demo').length,
    [questions],
  );

  const value: AppContextValue = {
    ready,
    questions,
    progressMap,
    records,
    dailyLogs,
    settings,
    activeView,
    setActiveView,
    launchIntent,
    launchSession,
    clearLaunchIntent,
    subjects,
    allTags,
    dueQuestionIds,
    wrongCount,
    favoriteCount,
    todayActivity,
    demoCount,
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
    bootSplashOpen,
    replayBootSplash,
    dismissBootSplash,
    syncModalOpen,
    setSyncModalOpen,
    editingQuestion,
    editorOpen,
    openNewQuestionEditor,
    openEditQuestionEditor,
    closeQuestionEditor,
    geminiContext,
    askGemini,
    closeGemini,
    syncInfo,
    syncConnected,
    lastSyncedAt,
    lastSyncedQuestionId,
    refreshSyncInfo,
    reportActiveQuestion,
    pushBankToServer,
    pullBankFromServer,
    toasts,
    notify,
    dismissToast,
    addQuestions,
    updateQuestion,
    deleteQuestions,
    batchUpdateQuestions,
    recordAnswer,
    logStudySeconds,
    gradeSRS,
    toggleBookmark,
    setWrongBookStatus,
    setMistakeReason,
    confusionPairs,
    addConfusionPair,
    deleteConfusionPair,
    updateNote,
    enrollInSRS,
    saveSessionRecord,
    deleteSessionRecord,
    clearSessionRecords,
    clearPracticeHistory,
    updateSettings,
    toggleTheme,
    clearDemoQuestions,
    restoreDemoQuestions,
    exportFullBackup,
    importFullBackup,
    listCloudBackups,
    pushCloudBackup,
    pullCloudBackup,
    cloudStatus,
    backupOverdue,
    resetAllData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
