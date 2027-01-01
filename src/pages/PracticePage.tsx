import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, ChevronDown, Cpu, Flame, Gauge, History, Play, RotateCcw, Shuffle, Target, Trash2, Volume2, VolumeX, X, Zap } from 'lucide-react';
import type { CyberIntensity, Difficulty, QuestionType, SRSRating } from '../types';
import { useApp } from '../store/AppContext';
import { emitCyberFx, getCyberHeatTier, playCyberSfx } from '../lib/cyberFx';
import { computeChapterMastery, getWeakChapterQuestionIds } from '../lib/scoring';
import { BUILTIN_CONFUSION_PAIRS, findQuestionsForConfusionPairs } from '../lib/mistakeInsights';
import { getChaptersForScope } from '../lib/rhineArchive';
import {
  type ActivePracticeSession,
  type AttemptSnapshot,
  buildPracticeSessionRecord,
  clearActivePracticeSessionAsync,
  hydratePracticeSnapshots,
  loadActivePracticeSessionAsync,
  saveActivePracticeSessionAsync,
} from '../lib/sessionPersistence';
import { generateId, shuffleArray } from '../lib/utils';
import { AnswerSheet, type SheetItem } from '../components/practice/AnswerSheet';
import { MobileAnswerSheetBar } from '../components/practice/MobileAnswerSheetBar';
import { QuestionCard } from '../components/practice/QuestionCard';

export const PracticePage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    settings,
    launchIntent,
    clearLaunchIntent,
    recordAnswer,
    gradeSRS,
    toggleBookmark,
    setWrongBookStatus,
    setMistakeReason,
    confusionPairs,
    addConfusionPair,
    updateSketch,
    deleteQuestions,
    openEditQuestionEditor,
    saveSessionRecord,
    setActiveView,
    askGemini,
    geminiContext,
    updateSettings,
    notify,
  } = useApp();

  // Config filters
  const [subject, setSubject] = useState('all');
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [tag, setTag] = useState('all');
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'all'>('all');
  const [diffFilter, setDiffFilter] = useState<Difficulty | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'wrong' | 'bookmarked'>('all');
  const [order, setOrder] = useState<'sequential' | 'random' | 'unattempted'>('sequential');
  const [limit, setLimit] = useState<number>(0); // 0 = all

  // Session state
  const [active, setActive] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('专项刷题');
  const [sessionMode, setSessionMode] = useState<'practice' | 'wrong'>('practice');
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [snapshots, setSnapshots] = useState<Record<string, AttemptSnapshot>>({});
  const [pausedDraft, setPausedDraft] = useState<ActivePracticeSession | null>(null);
  const [sessionCombo, setSessionCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const sessionComboRef = useRef<number>(0);
  const sessionIdRef = useRef<string>(generateId('rec'));
  const snapshotsRef = useRef<Record<string, AttemptSnapshot>>({});
  const startedAtRef = useRef<number>(Date.now());
  const questionStartRef = useRef<number>(Date.now());
  const autoNextTimerRef = useRef<number | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const pendingPersistRef = useRef<ActivePracticeSession | null>(null);
  const restoredRef = useRef(false);

  snapshotsRef.current = snapshots;

  const cancelPendingPersist = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    pendingPersistRef.current = null;
  }, []);

  const flushPendingPersist = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (pendingPersistRef.current) {
      void saveActivePracticeSessionAsync(pendingPersistRef.current);
      pendingPersistRef.current = null;
    }
  }, []);

  useEffect(() => {
    const onBeforeUnload = () => flushPendingPersist();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      flushPendingPersist();
    };
  }, [flushPendingPersist]);

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAutoNextTimer();
  }, [clearAutoNextTimer]);

  useEffect(() => {
    if (geminiContext) clearAutoNextTimer();
  }, [geminiContext, clearAutoNextTimer]);

  const availableChapters = useMemo(
    () => (active ? [] : getChaptersForScope(questions, progressMap, subject)),
    [active, questions, progressMap, subject],
  );

  const candidateQuestions = useMemo(() => {
    if (active) return [];
    const chapterSet = selectedChapters.length > 0 ? new Set(selectedChapters) : null;
    return questions.filter((q) => {
      if (subject !== 'all' && q.subject !== subject) return false;
      if (chapterSet && !chapterSet.has(q.chapter.trim() || '未分章节')) return false;
      if (tag !== 'all' && !q.tags.includes(tag)) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
      const prog = progressMap[q.id];
      if (statusFilter === 'todo' && prog && prog.attempts > 0) return false;
      if (statusFilter === 'wrong' && !prog?.inWrongBook) return false;
      if (statusFilter === 'bookmarked' && !prog?.bookmarked) return false;
      return true;
    });
  }, [active, questions, progressMap, subject, selectedChapters, tag, typeFilter, diffFilter, statusFilter]);

  // Restore active practice session (or paused draft) when re-entering PracticePage
  useEffect(() => {
    if (restoredRef.current || questions.length === 0) return;
    if (launchIntent?.target === 'practice') {
      restoredRef.current = true;
      return;
    }
    restoredRef.current = true;
    const validIds = new Set(questions.map((q) => q.id));
    let cancelled = false;
    void loadActivePracticeSessionAsync(validIds).then((saved) => {
      if (cancelled || !saved) return;
      if (saved.paused) {
        setPausedDraft(saved);
        return;
      }
      sessionIdRef.current = saved.sessionId;
      snapshotsRef.current = saved.snapshots;
      startedAtRef.current = saved.startedAt;
      questionStartRef.current = Date.now();
      setQueueIds(saved.queueIds);
      setIndex(saved.index);
      setSnapshots(saved.snapshots);
      setSessionTitle(saved.title);
      setSessionMode(saved.mode);
      setActive(true);
    });
    return () => {
      cancelled = true;
    };
  }, [questions, launchIntent]);

  const startSessionWithIds = useCallback(
    (
      ids: string[],
      title: string,
      mode: 'practice' | 'wrong' = 'practice',
      opts?: { preserveHistory?: boolean },
    ) => {
      if (ids.length === 0) {
        notify('当前筛选条件下没有题目', 'warning');
        return;
      }
      clearAutoNextTimer();
      cancelPendingPersist();
      const shouldHydrate =
        opts?.preserveHistory ?? (mode === 'practice' && settings.preservePracticeHistory);
      const hydrated = hydratePracticeSnapshots(ids, progressMap, shouldHydrate);
      const now = Date.now();
      const nextSessionId = generateId('rec');

      sessionIdRef.current = nextSessionId;
      snapshotsRef.current = hydrated.snapshots;
      startedAtRef.current = now;
      questionStartRef.current = now;

      setPausedDraft(null);
      setQueueIds(ids);
      setIndex(hydrated.initialIndex);
      setSnapshots(hydrated.snapshots);
      setSessionTitle(title);
      setSessionMode(mode);
      setSessionCombo(0);
      setBestCombo(0);
      sessionComboRef.current = 0;
      setActive(true);

      void saveActivePracticeSessionAsync({
        version: 1,
        sessionId: nextSessionId,
        title,
        mode,
        queueIds: ids,
        index: hydrated.initialIndex,
        snapshots: hydrated.snapshots,
        startedAt: now,
        updatedAt: now,
        paused: false,
      });
    },
    [notify, clearAutoNextTimer, cancelPendingPersist, settings.preservePracticeHistory, progressMap],
  );

  // Handle cross-page launch intent (from Dashboard weak tags, Wrong Book, Bank, Search)
  useEffect(() => {
    if (!launchIntent || launchIntent.target !== 'practice') return;
    const intent = launchIntent;
    clearLaunchIntent();

    if (intent.fastMode === true) {
      updateSettings({ fastPracticeMode: true });
    }

    let list = questions;
    if (intent.questionIds && intent.questionIds.length > 0) {
      const idOrder = intent.questionIds;
      const available = new Set(questions.map((q) => q.id));
      let ids = idOrder.filter((id) => available.has(id));
      if (intent.order === 'random') {
        ids = shuffleArray(ids);
      }
      startSessionWithIds(
        ids,
        intent.label || '定向练习',
        intent.onlyWrong ? 'wrong' : 'practice',
      );
      return;
    }

    if (intent.subject) {
      setSubject(intent.subject);
      setSelectedChapters([]);
      list = list.filter((q) => q.subject === intent.subject);
    }
    if (intent.tag) {
      setTag(intent.tag);
      list = list.filter((q) => q.tags.includes(intent.tag!));
    }
    if (intent.onlyWrong) {
      setStatusFilter('wrong');
      list = list.filter((q) => progressMap[q.id]?.inWrongBook);
    }
    if (intent.onlyBookmarked) {
      setStatusFilter('bookmarked');
      list = list.filter((q) => progressMap[q.id]?.bookmarked);
    }
    if (intent.order) setOrder(intent.order);

    let ordered = list.slice();
    if (intent.order === 'random') {
      ordered = shuffleArray(ordered);
    } else if (intent.order === 'unattempted') {
      ordered.sort((a, b) => (progressMap[a.id]?.attempts ?? 0) - (progressMap[b.id]?.attempts ?? 0));
    }

    if (intent.autoStart) {
      startSessionWithIds(
        ordered.map((q) => q.id),
        intent.label || (intent.tag ? `专项：${intent.tag}` : intent.subject || '顺序刷题'),
        intent.onlyWrong ? 'wrong' : 'practice',
      );
    }
  }, [launchIntent, clearLaunchIntent, questions, progressMap, startSessionWithIds, updateSettings]);

  const handleStartFromConfig = () => {
    let ordered = candidateQuestions.slice();
    if (order === 'random') {
      ordered = shuffleArray(ordered);
    } else if (order === 'unattempted') {
      ordered.sort((a, b) => (progressMap[a.id]?.attempts ?? 0) - (progressMap[b.id]?.attempts ?? 0));
    }
    if (limit > 0) ordered = ordered.slice(0, limit);
    const titleParts = [
      subject !== 'all' ? subject : '全科',
      selectedChapters.length === 1
        ? selectedChapters[0]
        : selectedChapters.length > 1
          ? `${selectedChapters.length} 个单元`
          : '',
      tag !== 'all' ? `#${tag}` : '',
      statusFilter === 'wrong' ? '错题' : statusFilter === 'bookmarked' ? '收藏' : '',
    ].filter(Boolean);
    startSessionWithIds(
      ordered.map((q) => q.id),
      titleParts.join(' · ') || '综合刷题',
      statusFilter === 'wrong' ? 'wrong' : 'practice',
    );
  };

  const questionById = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  const sessionQuestions = useMemo(
    () =>
      queueIds
        .map((id) => questionById.get(id))
        .filter((q): q is NonNullable<typeof q> => Boolean(q)),
    [queueIds, questionById],
  );

  const currentQuestion = sessionQuestions[index];
  const currentSnap: AttemptSnapshot = currentQuestion
    ? (snapshots[currentQuestion.id] ?? { selected: [], submitted: false, revealed: false })
    : { selected: [], submitted: false, revealed: false };

  const handleJump = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= sessionQuestions.length) return;
      clearAutoNextTimer();
      setIndex(nextIdx);
      questionStartRef.current = Date.now();
    },
    [sessionQuestions.length, clearAutoNextTimer],
  );

  const scheduleAutoNextIfCorrect = useCallback(
    (isCorrect: boolean, currentIdx: number) => {
      clearAutoNextTimer();
      if (
        settings.fastPracticeMode &&
        settings.fastAutoNextOnCorrect &&
        isCorrect &&
        currentIdx < sessionQuestions.length - 1
      ) {
        autoNextTimerRef.current = window.setTimeout(() => {
          autoNextTimerRef.current = null;
          setIndex((cur) => (cur === currentIdx ? currentIdx + 1 : cur));
          questionStartRef.current = Date.now();
        }, 450);
      }
    },
    [
      clearAutoNextTimer,
      settings.fastPracticeMode,
      settings.fastAutoNextOnCorrect,
      sessionQuestions.length,
    ],
  );

  // Debounced sync of active practice draft to avoid double JSON.stringify on every answer
  useEffect(() => {
    if (!active || queueIds.length === 0) return;
    pendingPersistRef.current = {
      version: 1,
      sessionId: sessionIdRef.current,
      title: sessionTitle,
      mode: sessionMode,
      queueIds,
      index,
      snapshots,
      startedAt: startedAtRef.current,
      updatedAt: Date.now(),
      paused: false,
    };
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      flushPendingPersist();
    }, 250);
  }, [active, queueIds, index, snapshots, sessionTitle, sessionMode, flushPendingPersist]);

  const commitAnswerSnapshot = useCallback(
    (questionId: string, nextSnap: AttemptSnapshot) => {
      const prevSnapshots = snapshotsRef.current;
      const wasAllSubmitted =
        queueIds.length > 0 && queueIds.every((id) => Boolean(prevSnapshots[id]?.submitted));
      const nextSnapshots: Record<string, AttemptSnapshot> = {
        ...prevSnapshots,
        [questionId]: nextSnap,
      };
      snapshotsRef.current = nextSnapshots;
      setSnapshots(nextSnapshots);

      const now = Date.now();
      const rec = buildPracticeSessionRecord({
        sessionId: sessionIdRef.current,
        mode: sessionMode,
        title: sessionTitle,
        startedAt: startedAtRef.current,
        finishedAt: now,
        queueIds,
        snapshots: nextSnapshots,
      });
      if (rec) {
        void saveSessionRecord(rec);
      }

      const isNowAllSubmitted =
        queueIds.length > 0 && queueIds.every((id) => Boolean(nextSnapshots[id]?.submitted));
      if (!wasAllSubmitted && isNowAllSubmitted) {
        notify('本轮题目已全部完成，记录已自动保存至「历史」', 'success');
      }
    },
    [queueIds, sessionMode, sessionTitle, saveSessionRecord, notify],
  );

  const triggerCyberFeedback = useCallback(
    (isCorrect: boolean, nextCombo: number, completedAll: boolean) => {
      if (!settings.cyberPracticeMode) return;
      const fxKind = completedAll
        ? 'complete'
        : isCorrect
          ? nextCombo >= 3
            ? 'overdrive'
            : 'correct'
          : 'wrong';
      emitCyberFx({ kind: fxKind, combo: nextCombo });
      if (settings.cyberSoundEnabled) {
        playCyberSfx(fxKind, nextCombo);
      }
    },
    [settings.cyberPracticeMode, settings.cyberSoundEnabled],
  );

  const handleSelectOption = useCallback(
    (key: string) => {
      if (!currentQuestion || currentSnap.submitted || currentSnap.revealed) return;

      // Fast Drill Mode: single-choice & boolean submit immediately on tap/key
      if (
        settings.fastPracticeMode &&
        (currentQuestion.type === 'single' || currentQuestion.type === 'boolean')
      ) {
        const elapsedSec = Math.max(
          1,
          Math.min(300, Math.round((Date.now() - questionStartRef.current) / 1000)),
        );
        const res = recordAnswer(currentQuestion.id, [key], { studySeconds: elapsedSec });
        const nextCombo = res.isCorrect ? sessionComboRef.current + 1 : 0;
        sessionComboRef.current = nextCombo;
        setSessionCombo(nextCombo);
        if (nextCombo > 0) setBestCombo((best) => Math.max(best, nextCombo));
        const willComplete =
          queueIds.length > 0 &&
          queueIds.every(
            (id) => id === currentQuestion.id || Boolean(snapshotsRef.current[id]?.submitted),
          );
        triggerCyberFeedback(res.isCorrect, nextCombo, willComplete);
        commitAnswerSnapshot(currentQuestion.id, {
          selected: [key],
          submitted: true,
          isCorrect: res.isCorrect,
          revealed: true,
          autoRemovedHint: res.autoRemovedFromWrong,
          fromHistory: false,
        });
        scheduleAutoNextIfCorrect(res.isCorrect, index);
        return;
      }

      if (settings.cyberPracticeMode && settings.cyberSoundEnabled) {
        playCyberSfx('select');
      }

      setSnapshots((prev) => {
        const cur = prev[currentQuestion.id] ?? { selected: [], submitted: false, revealed: false };
        let nextSel: string[];
        if (currentQuestion.type === 'single' || currentQuestion.type === 'boolean') {
          nextSel = [key];
        } else {
          nextSel = cur.selected.includes(key)
            ? cur.selected.filter((k) => k !== key)
            : [...cur.selected, key].sort();
        }
        const next = { ...prev, [currentQuestion.id]: { ...cur, selected: nextSel } };
        snapshotsRef.current = next;
        return next;
      });
    },
    [
      currentQuestion,
      currentSnap.submitted,
      currentSnap.revealed,
      settings.fastPracticeMode,
      settings.cyberPracticeMode,
      settings.cyberSoundEnabled,
      recordAnswer,
      queueIds,
      triggerCyberFeedback,
      commitAnswerSnapshot,
      scheduleAutoNextIfCorrect,
      index,
    ],
  );

  const handleSubmit = useCallback(() => {
    if (!currentQuestion || currentSnap.submitted || currentSnap.selected.length === 0) return;
    const elapsedSec = Math.max(1, Math.min(300, Math.round((Date.now() - questionStartRef.current) / 1000)));
    const res = recordAnswer(currentQuestion.id, currentSnap.selected, { studySeconds: elapsedSec });
    const nextCombo = res.isCorrect ? sessionComboRef.current + 1 : 0;
    sessionComboRef.current = nextCombo;
    setSessionCombo(nextCombo);
    if (nextCombo > 0) setBestCombo((best) => Math.max(best, nextCombo));
    const willComplete =
      queueIds.length > 0 &&
      queueIds.every(
        (id) => id === currentQuestion.id || Boolean(snapshotsRef.current[id]?.submitted),
      );
    triggerCyberFeedback(res.isCorrect, nextCombo, willComplete);
    commitAnswerSnapshot(currentQuestion.id, {
      ...currentSnap,
      submitted: true,
      isCorrect: res.isCorrect,
      revealed: true,
      autoRemovedHint: res.autoRemovedFromWrong,
      fromHistory: false,
    });
    scheduleAutoNextIfCorrect(res.isCorrect, index);
  }, [
    currentQuestion,
    currentSnap,
    recordAnswer,
    queueIds,
    triggerCyberFeedback,
    commitAnswerSnapshot,
    scheduleAutoNextIfCorrect,
    index,
  ]);

  const handleRedoCurrentQuestion = useCallback(() => {
    if (!currentQuestion) return;
    clearAutoNextTimer();
    const next: Record<string, AttemptSnapshot> = {
      ...snapshotsRef.current,
      [currentQuestion.id]: {
        selected: [],
        submitted: false,
        revealed: false,
        fromHistory: false,
      },
    };
    snapshotsRef.current = next;
    setSnapshots(next);
    questionStartRef.current = Date.now();
  }, [currentQuestion, clearAutoNextTimer]);

  const handleResumeDraft = useCallback(() => {
    if (!pausedDraft) return;
    clearAutoNextTimer();
    sessionIdRef.current = pausedDraft.sessionId;
    snapshotsRef.current = pausedDraft.snapshots;
    startedAtRef.current = pausedDraft.startedAt;
    questionStartRef.current = Date.now();
    setQueueIds(pausedDraft.queueIds);
    setIndex(pausedDraft.index);
    setSnapshots(pausedDraft.snapshots);
    setSessionTitle(pausedDraft.title);
    setSessionMode(pausedDraft.mode);
    setSessionCombo(0);
    setBestCombo(0);
    sessionComboRef.current = 0;
    setPausedDraft(null);
    setActive(true);
    void saveActivePracticeSessionAsync({
      ...pausedDraft,
      paused: false,
      updatedAt: Date.now(),
    });
  }, [pausedDraft, clearAutoNextTimer]);

  const handleFinishSession = async () => {
    clearAutoNextTimer();
    cancelPendingPersist();
    const latestSnapshots = snapshotsRef.current;
    const now = Date.now();
    const rec = buildPracticeSessionRecord({
      sessionId: sessionIdRef.current,
      mode: sessionMode,
      title: sessionTitle,
      startedAt: startedAtRef.current,
      finishedAt: now,
      queueIds,
      snapshots: latestSnapshots,
    });
    if (rec) {
      await saveSessionRecord(rec);
      notify(`练习记录已自动保存：答对 ${rec.correctCount} / ${rec.answeredCount} 题`, 'success');
    }

    const totalSubmitted = sessionQuestions.filter((q) => latestSnapshots[q.id]?.submitted).length;
    const allSubmitted = sessionQuestions.length > 0 && totalSubmitted === sessionQuestions.length;

    if (allSubmitted || totalSubmitted === 0) {
      void clearActivePracticeSessionAsync();
      setPausedDraft(null);
    } else {
      const paused: ActivePracticeSession = {
        version: 1,
        sessionId: sessionIdRef.current,
        title: sessionTitle,
        mode: sessionMode,
        queueIds,
        index,
        snapshots: latestSnapshots,
        startedAt: startedAtRef.current,
        updatedAt: now,
        paused: true,
      };
      void saveActivePracticeSessionAsync(paused);
      setPausedDraft(paused);
    }
    setActive(false);
  };

  // Keyboard shortcuts during active practice
  useEffect(() => {
    if (!active || !currentQuestion || !settings.shortcutsEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '6') {
        const opt = currentQuestion.options[Number(k) - 1];
        if (opt && !currentSnap.submitted && !currentSnap.revealed) {
          e.preventDefault();
          handleSelectOption(opt.key);
        }
      } else if (['a', 'b', 'c', 'd', 'e', 'f'].includes(k)) {
        const upper = k.toUpperCase();
        if (
          currentQuestion.options.some((o) => o.key === upper) &&
          !currentSnap.submitted &&
          !currentSnap.revealed
        ) {
          e.preventDefault();
          handleSelectOption(upper);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (!currentSnap.submitted && currentSnap.selected.length > 0) {
          handleSubmit();
        } else if (currentSnap.submitted && index < sessionQuestions.length - 1) {
          handleJump(index + 1);
        }
      } else if (e.key === 'ArrowRight' || k === 'j') {
        e.preventDefault();
        handleJump(index + 1);
      } else if (e.key === 'ArrowLeft' || k === 'k') {
        e.preventDefault();
        handleJump(index - 1);
      } else if (k === 'f') {
        e.preventDefault();
        toggleBookmark(currentQuestion.id);
      } else if (k === 'w') {
        e.preventDefault();
        const inWrong = Boolean(progressMap[currentQuestion.id]?.inWrongBook);
        setWrongBookStatus(currentQuestion.id, !inWrong);
      } else if (k === 'g' && !geminiContext) {
        e.preventDefault();
        askGemini({
          question: currentQuestion,
          userAnswer: currentSnap.submitted ? currentSnap.selected : undefined,
          includeAnswer: currentSnap.submitted || currentSnap.revealed,
          defaultPreset: currentSnap.submitted && !currentSnap.isCorrect ? 'mistake' : 'explain',
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    active,
    currentQuestion,
    currentSnap,
    index,
    sessionQuestions.length,
    settings.shortcutsEnabled,
    handleSelectOption,
    handleSubmit,
    handleJump,
    toggleBookmark,
    setWrongBookStatus,
    progressMap,
    askGemini,
    geminiContext,
  ]);

  const chapterMastery = useMemo(
    () => (active ? [] : computeChapterMastery(questions, progressMap)),
    [active, questions, progressMap],
  );
  const weakChapterQuestionIds = useMemo(
    () => (active ? [] : getWeakChapterQuestionIds(chapterMastery, progressMap)),
    [active, chapterMastery, progressMap],
  );

  const isCyber = settings.cyberPracticeMode;
  const heatTier = getCyberHeatTier(sessionCombo);
  const handleToggleCyberHud = () => {
    const next = !settings.cyberPracticeMode;
    updateSettings({ cyberPracticeMode: next });
    notify(next ? '已切换至赛博朋克刷题 HUD' : '已切换回莱茵实验室刷题界面', 'info');
  };
  const handleCycleCyberIntensity = () => {
    const orderList: CyberIntensity[] = ['max', 'standard', 'calm'];
    const labels: Record<CyberIntensity, string> = {
      max: '炸裂 (MAX)',
      standard: '标准 (STD)',
      calm: '克制 (CALM)',
    };
    const next = orderList[(orderList.indexOf(settings.cyberIntensity) + 1) % orderList.length];
    updateSettings({ cyberIntensity: next });
    notify(`特效强度已切换为：${labels[next]}`, 'info');
  };
  const handleToggleCyberSfx = () => {
    const next = !settings.cyberSoundEnabled;
    updateSettings({ cyberSoundEnabled: next });
    if (next) playCyberSfx('select');
    notify(next ? '赛博朋克合成音效已开启' : '赛博朋克合成音效已静音', 'info');
  };

  const confusionDrillIds = useMemo(() => {
    if (active) return [];
    const sourcePairs =
      confusionPairs.length > 0
        ? confusionPairs
        : BUILTIN_CONFUSION_PAIRS.map((bp) => ({
            id: bp.id,
            termA: bp.termA,
            termB: bp.termB,
            questionIds: [] as string[],
          }));
    return findQuestionsForConfusionPairs(sourcePairs, questions).questionIds;
  }, [active, confusionPairs, questions]);

  if (!active) {
    const draftAnsweredCount = pausedDraft
      ? pausedDraft.queueIds.filter((id) => Boolean(pausedDraft.snapshots[id]?.submitted)).length
      : 0;
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {isCyber && (
              <div className="rhine-micro cyber-glitch-text mb-1" style={{ color: '#00f0ff' }}>
                NIGHT CITY // NEURAL DRILL BRIEFING
              </div>
            )}
            <h1 className="text-lg font-bold">顺序 / 专项 / 随机刷题</h1>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              选择练习范围后进入高密度沉浸刷题工作区，所有作答记录自动永久保存，除非手动删除历史
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isCyber && (
              <button
                type="button"
                onClick={handleToggleCyberSfx}
                className={`db-btn-ghost flex items-center gap-1 px-2.5 py-1.5 font-mono-code text-[11px] font-semibold ${
                  settings.cyberSoundEnabled ? 'cyber-hud-toggle-on' : ''
                }`}
                title="开关赛博朋克合成音效"
              >
                {settings.cyberSoundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                SFX
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleCyberHud}
              className={`db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 font-mono-code text-[11px] font-semibold ${
                isCyber ? 'cyber-hud-toggle-on' : ''
              }`}
              title="一键切换赛博朋克刷题 HUD / 莱茵实验室界面"
            >
              <Cpu size={13} />
              {isCyber ? 'CYBER HUD: ON' : '赛博 HUD'}
            </button>
          </div>
        </div>

        {pausedDraft && (
          <div
            className="db-card flex flex-wrap items-center justify-between gap-3 border-l-[3px] px-4 py-3"
            style={{ borderLeftColor: 'var(--accent)', background: 'var(--accent-soft)' }}
          >
            <div className="text-xs">
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                上次未完成的刷题进度：{pausedDraft.title}
              </div>
              <div className="mt-0.5 font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                已答 {draftAnsweredCount} / {pausedDraft.queueIds.length} 题 · 停留在第{' '}
                {pausedDraft.index + 1} 题
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResumeDraft}
                className="db-btn-primary flex items-center gap-1 px-3 py-1.5 text-xs"
              >
                <Play size={12} /> 继续刷题
              </button>
              <button
                type="button"
                onClick={() => {
                  void clearActivePracticeSessionAsync();
                  setPausedDraft(null);
                  notify('已清除暂存进度（既往历史记录已保留）', 'info');
                }}
                className="db-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs"
                title="仅清除未完成暂存，不会删除历史记录"
              >
                <Trash2 size={12} /> 清除暂存
              </button>
            </div>
          </div>
        )}

        <div className="db-card space-y-4 overflow-hidden p-5">
          {isCyber && <div className="cyber-hazard-strip -mx-5 -mt-5 mb-4" />}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                科目范围
              </label>
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setSelectedChapters([]);
                }}
                className="db-input w-full px-3 py-2 text-xs"
              >
                <option value="all">全部科目</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <label style={{ color: 'var(--text-secondary)' }}>单元范围</label>
                {selectedChapters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedChapters([])}
                    className="text-[11px] underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    清空已选
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label="单元范围"
                aria-expanded={unitPickerOpen}
                disabled={availableChapters.length === 0}
                onClick={() => setUnitPickerOpen((v) => !v)}
                className="db-input flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs disabled:opacity-50"
                style={
                  unitPickerOpen || selectedChapters.length > 0
                    ? { borderColor: 'var(--accent)' }
                    : undefined
                }
              >
                <span className="truncate">
                  {availableChapters.length === 0
                    ? '暂无单元数据'
                    : selectedChapters.length === 0
                      ? `全部单元（共 ${availableChapters.length} 个，点击可多选）`
                      : selectedChapters.length === 1
                        ? selectedChapters[0]
                        : `已选 ${selectedChapters.length} 个单元：${selectedChapters.slice(0, 2).join('、')}${selectedChapters.length > 2 ? '…' : ''}`}
                </span>
                <ChevronDown
                  size={14}
                  className={`shrink-0 transition-transform ${unitPickerOpen ? 'rotate-180' : ''}`}
                  style={{ color: 'var(--text-muted)' }}
                />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                题型
              </label>
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as QuestionType | 'all')} className="db-input w-full px-3 py-2 text-xs">
                <option value="all">全部题型</option>
                <option value="single">单选题</option>
                <option value="multiple">多选题</option>
                <option value="boolean">判断题</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                难度
              </label>
              <select value={diffFilter} onChange={(e) => setDiffFilter(e.target.value as Difficulty | 'all')} className="db-input w-full px-3 py-2 text-xs">
                <option value="all">全部难度</option>
                <option value="easy">简单</option>
                <option value="medium">中等</option>
                <option value="hard">困难</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                题目状态
              </label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="db-input w-full px-3 py-2 text-xs">
                <option value="all">全部题目</option>
                <option value="todo">仅未刷题目</option>
                <option value="wrong">仅错题本题目</option>
                <option value="bookmarked">仅收藏题目</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                出题顺序
              </label>
              <select value={order} onChange={(e) => setOrder(e.target.value as typeof order)} className="db-input w-full px-3 py-2 text-xs">
                <option value="sequential">按顺序刷题</option>
                <option value="random">随机抽题打乱</option>
                <option value="unattempted">未做/少做优先</option>
              </select>
            </div>
          </div>

          {tag !== 'all' && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
            >
              <span style={{ color: 'var(--text-primary)' }}>
                已从仪表盘带入薄弱标签筛选：<strong>#{tag}</strong>
              </span>
              <button
                type="button"
                onClick={() => setTag('all')}
                className="flex items-center gap-1 text-[11px] font-medium underline"
                style={{ color: 'var(--accent)' }}
              >
                <X size={12} />
                清除标签筛选
              </button>
            </div>
          )}

          {unitPickerOpen && availableChapters.length > 0 && (
            <div
              data-testid="practice-unit-panel"
              className="space-y-2 rounded-lg border p-3"
              style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                  选择单元范围（可多选不同单元）
                  {selectedChapters.length > 0 ? (
                    <strong className="ml-1.5" style={{ color: 'var(--accent)' }}>
                      已选 {selectedChapters.length} 个
                    </strong>
                  ) : (
                    <span className="ml-1.5 opacity-75">默认全部 {availableChapters.length} 个单元</span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedChapters(availableChapters.map((c) => c.chapter))}
                    className="text-[11px] underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    disabled={selectedChapters.length === 0}
                    onClick={() => setSelectedChapters([])}
                    className="text-[11px] underline disabled:opacity-40"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnitPickerOpen(false)}
                    className="text-[11px] underline"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    收起
                  </button>
                </div>
              </div>
              <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {availableChapters.map((ch) => {
                  const activeChip = selectedChapters.includes(ch.chapter);
                  return (
                    <button
                      key={ch.chapter}
                      type="button"
                      data-unit-chip="true"
                      onClick={() =>
                        setSelectedChapters((prev) =>
                          prev.includes(ch.chapter)
                            ? prev.filter((x) => x !== ch.chapter)
                            : [...prev, ch.chapter],
                        )
                      }
                      className="rounded-md border px-2.5 py-1 text-[11px] transition-colors"
                      style={{
                        borderColor: activeChip ? 'var(--accent)' : 'var(--border)',
                        background: activeChip ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: activeChip ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {ch.chapter}
                      <span className="ml-1 font-mono-code opacity-75">({ch.count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs" style={{ color: 'var(--text-secondary)' }}>
              本次题量上限
            </label>
            <div className="flex flex-wrap gap-2">
              {[0, 10, 20, 30, 50].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setLimit(num)}
                  className="rounded-md border px-3 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    borderColor: limit === num ? 'var(--accent)' : 'var(--border)',
                    background: limit === num ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    color: limit === num ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {num === 0 ? '全部' : `${num} 题`}
                </button>
              ))}
            </div>
          </div>

          {/* Fast Drill & History Persistence Options */}
          <div
            className="space-y-2.5 rounded-lg border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: settings.fastPracticeMode ? 'var(--accent)' : 'var(--border)',
              background: settings.fastPracticeMode ? 'var(--accent-soft)' : 'var(--bg-elevated)',
            }}
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="flex cursor-pointer items-center gap-2 font-medium" style={{ color: settings.fastPracticeMode ? 'var(--accent)' : 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={settings.fastPracticeMode}
                  onChange={(e) => {
                    clearAutoNextTimer();
                    updateSettings({ fastPracticeMode: e.target.checked });
                  }}
                  className="accent-[var(--accent)]"
                />
                <Zap size={13} />
                快刷模式（单选/判断点选即判分，无需确认）
              </label>
              <label
                className="flex cursor-pointer items-center gap-2"
                style={{ color: settings.fastPracticeMode ? 'var(--text-secondary)' : 'var(--text-muted)' }}
              >
                <input
                  type="checkbox"
                  disabled={!settings.fastPracticeMode}
                  checked={settings.fastAutoNextOnCorrect}
                  onChange={(e) => {
                    clearAutoNextTimer();
                    updateSettings({ fastAutoNextOnCorrect: e.target.checked });
                  }}
                  className="accent-[var(--accent)]"
                />
                答对自动跳下一题（答错停留看解析）
              </label>
            </div>
            <label
              className="flex cursor-pointer items-center gap-2 border-t pt-2"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <input
                type="checkbox"
                checked={settings.preservePracticeHistory}
                onChange={(e) => updateSettings({ preservePracticeHistory: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <History size={13} />
              保留既往作答记录（进入刷题自动显示上次作答与解析，除非手动删除历史）
            </label>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              匹配题目：
              <strong className="mx-1 font-mono-code text-base" style={{ color: 'var(--accent)' }}>
                {candidateQuestions.length}
              </strong>
              道{limit > 0 && candidateQuestions.length > limit ? `（抽取 ${limit} 道）` : ''}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {weakChapterQuestionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startSessionWithIds(weakChapterQuestionIds, '薄弱章节强化')
                  }
                  className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--hard)', color: 'var(--hard)' }}
                >
                  <Target size={14} /> 只刷薄弱章节 ({weakChapterQuestionIds.length})
                </button>
              )}
              {confusionDrillIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startSessionWithIds(
                      shuffleArray(confusionDrillIds),
                      '易混概念专项练习',
                    )
                  }
                  className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--info)', color: 'var(--info)' }}
                >
                  <ArrowLeftRight size={14} /> 易混概念专项 ({confusionDrillIds.length})
                </button>
              )}
              <button
                type="button"
                disabled={candidateQuestions.length === 0}
                onClick={() => {
                  updateSettings({ fastPracticeMode: true });
                  handleStartFromConfig();
                }}
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <Zap size={14} /> 快刷模式
              </button>
              <button
                type="button"
                disabled={candidateQuestions.length === 0}
                onClick={() => {
                  const ids = shuffleArray(candidateQuestions.map((q) => q.id));
                  startSessionWithIds(limit > 0 ? ids.slice(0, limit) : ids, '随机抽题练习');
                }}
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Shuffle size={14} /> 随机速刷
              </button>
              <button
                type="button"
                disabled={candidateQuestions.length === 0}
                onClick={handleStartFromConfig}
                className="db-btn-primary flex items-center gap-1.5 px-5 py-2 text-xs"
              >
                <Play size={14} /> 开始刷题
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Compute live session stats
  const sheetItems: SheetItem[] = sessionQuestions.map((q) => {
    const snap = snapshots[q.id];
    let state: SheetItem['state'] = 'unanswered';
    if (snap?.submitted) state = snap.isCorrect ? 'correct' : 'wrong';
    return { id: q.id, state };
  });
  const submittedCount = sessionQuestions.filter((q) => snapshots[q.id]?.submitted).length;
  const correctCount = sessionQuestions.filter((q) => snapshots[q.id]?.isCorrect).length;
  const accPct = submittedCount > 0 ? Math.round((correctCount / submittedCount) * 100) : 0;
  const progressPct =
    sessionQuestions.length > 0 ? Math.round((submittedCount / sessionQuestions.length) * 100) : 0;
  const allCompleted = sessionQuestions.length > 0 && submittedCount === sessionQuestions.length;

  return (
    <div className="space-y-4" data-cyber-heat={isCyber ? heatTier : undefined}>
      {/* Top Session Bar */}
      <div className="db-card overflow-hidden p-0">
        {isCyber && <div className="cyber-hazard-strip" />}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {isCyber && (
              <span
                className="rhine-micro cyber-glitch-text rounded-[2px] border px-1.5 py-0.5 text-[9px]"
                style={{
                  borderColor: sessionMode === 'wrong' ? 'rgba(255, 42, 109, 0.55)' : 'rgba(0, 240, 255, 0.55)',
                  background: sessionMode === 'wrong' ? 'rgba(255, 42, 109, 0.14)' : 'rgba(0, 240, 255, 0.1)',
                  color: sessionMode === 'wrong' ? '#ff2a6d' : '#00f0ff',
                }}
              >
                {sessionMode === 'wrong' ? 'WRONG PURGE // 2077' : 'NEURAL DRILL // 2077'}
              </span>
            )}
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              {sessionTitle}
            </span>
            <span className="font-mono-code" style={{ color: 'var(--text-secondary)' }}>
              已答 {submittedCount}/{sessionQuestions.length}
            </span>
            <span className="font-mono-code" style={{ color: accPct >= 70 ? 'var(--success)' : submittedCount > 0 ? 'var(--hard)' : 'var(--text-muted)' }}>
              正确率 {submittedCount > 0 ? `${accPct}%` : '--'}
            </span>
            {(isCyber || sessionCombo > 0) && (
              <div className="inline-flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 font-mono-code text-[10px] font-bold tracking-wider ${
                    sessionCombo >= 3
                      ? 'cyber-combo-overdrive cyber-glitch-text'
                      : isCyber
                        ? 'cyber-combo-badge'
                        : 'border'
                  }`}
                  style={
                    !isCyber
                      ? {
                          borderColor: 'var(--accent)',
                          background: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }
                      : undefined
                  }
                >
                  {sessionCombo >= 3 && <Flame size={11} />}
                  {sessionCombo >= 8
                    ? `CYBERPSYCHO ×${sessionCombo}`
                    : sessionCombo >= 3
                      ? `OVERDRIVE ×${sessionCombo}`
                      : `COMBO ×${sessionCombo}`}
                </span>
                {isCyber && (
                  <span className="hidden items-center gap-1 sm:inline-flex" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((level) => {
                      const lit =
                        sessionCombo >= 8
                          ? true
                          : level <= Math.min(5, sessionCombo);
                      const cellColor =
                        level >= 5 || sessionCombo >= 8
                          ? '#ff2a6d'
                          : level >= 3
                            ? '#fcee0a'
                            : '#00f0ff';
                      return (
                        <span
                          key={level}
                          className={`cyber-heat-cell ${lit ? 'cyber-heat-cell-lit' : ''}`}
                          style={
                            lit
                              ? {
                                  background: cellColor,
                                  boxShadow: `0 0 8px ${cellColor}`,
                                }
                              : undefined
                          }
                        />
                      );
                    })}
                  </span>
                )}
              </div>
            )}
            <span
              className="inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[10px] font-medium"
              style={{
                borderColor: 'var(--success)',
                background: 'var(--success-soft)',
                color: 'var(--success)',
              }}
              title="每答一题都会自动写入本地历史记录，除非你手动删除历史"
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--success)' }} />
              自动保存历史
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isCyber && (
              <button
                type="button"
                onClick={handleCycleCyberIntensity}
                className="db-btn-ghost flex items-center gap-1 px-2 py-1 font-mono-code text-[11px] font-semibold"
                style={{ borderColor: 'var(--info)', color: 'var(--info)' }}
                title="切换特效强度：炸裂 (MAX) / 标准 (STD) / 克制 (CALM)"
              >
                <Gauge size={12} />
                {settings.cyberIntensity === 'max'
                  ? 'MAX'
                  : settings.cyberIntensity === 'standard'
                    ? 'STD'
                    : 'CALM'}
              </button>
            )}
            {isCyber && (
              <button
                type="button"
                onClick={handleToggleCyberSfx}
                className={`db-btn-ghost flex items-center gap-1 px-2 py-1 font-mono-code text-[11px] font-semibold ${
                  settings.cyberSoundEnabled ? 'cyber-hud-toggle-on' : ''
                }`}
                title="开关赛博朋克合成音效"
              >
                {settings.cyberSoundEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
                SFX
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleCyberHud}
              className={`db-btn-ghost flex items-center gap-1 px-2.5 py-1 font-mono-code text-[11px] font-semibold ${
                isCyber ? 'cyber-hud-toggle-on' : ''
              }`}
              title="一键切换赛博朋克刷题 HUD / 莱茵实验室界面"
            >
              <Cpu size={12} /> CYBER
            </button>
            <button
              type="button"
              onClick={() => {
                clearAutoNextTimer();
                const next = !settings.fastPracticeMode;
                updateSettings({ fastPracticeMode: next });
                notify(
                  next ? '已开启快刷模式：单选/判断点选即判分' : '已关闭快刷模式',
                  'info',
                );
              }}
              className="flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors"
              style={{
                borderColor: settings.fastPracticeMode ? 'var(--accent)' : 'var(--border)',
                background: settings.fastPracticeMode ? 'var(--accent-soft)' : 'transparent',
                color: settings.fastPracticeMode ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="开启后单选/判断按下答案即刻判分，无需点击确认"
            >
              <Zap size={12} /> 快刷
            </button>
            {settings.fastPracticeMode && (
              <button
                type="button"
                onClick={() => {
                  clearAutoNextTimer();
                  const next = !settings.fastAutoNextOnCorrect;
                  updateSettings({ fastAutoNextOnCorrect: next });
                }}
                className="rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
                style={{
                  borderColor: settings.fastAutoNextOnCorrect ? 'var(--success)' : 'var(--border)',
                  background: settings.fastAutoNextOnCorrect ? 'var(--success-soft)' : 'transparent',
                  color: settings.fastAutoNextOnCorrect ? 'var(--success)' : 'var(--text-muted)',
                }}
                title="答对后 0.45 秒自动跳下一题，答错停留看解析"
              >
                {settings.fastAutoNextOnCorrect ? '答对自动跳题' : '手动切题'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearAutoNextTimer();
                const nextSessionId = generateId('rec');
                const now = Date.now();
                sessionIdRef.current = nextSessionId;
                snapshotsRef.current = {};
                startedAtRef.current = now;
                questionStartRef.current = now;
                setSnapshots({});
                setIndex(0);
                setSessionCombo(0);
                setBestCombo(0);
                sessionComboRef.current = 0;
                void saveActivePracticeSessionAsync({
                  version: 1,
                  sessionId: nextSessionId,
                  title: sessionTitle,
                  mode: sessionMode,
                  queueIds,
                  index: 0,
                  snapshots: {},
                  startedAt: now,
                  updatedAt: now,
                  paused: false,
                });
                notify('已开启新一轮作答（既往历史记录仍已保留）', 'info');
              }}
              className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
              title="开启新一轮重新作答，不会删除已保存的历史记录"
            >
              <RotateCcw size={13} /> 重置本轮
            </button>
            <button
              type="button"
              onClick={handleFinishSession}
              className="db-btn-primary flex items-center gap-1 px-3 py-1 text-xs"
            >
              <CheckCircle2 size={13} /> 完成 / 切换范围
            </button>
          </div>
        </div>
        {isCyber && (
          <div className="cyber-progress-track h-[3px]">
            <div className="cyber-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </div>

      {/* Completion Banner */}
      {allCompleted && (
        <div
          className="db-card flex flex-wrap items-center justify-between gap-3 border-l-[3px] px-4 py-3 text-xs"
          style={{ borderLeftColor: 'var(--success)', background: 'var(--success-soft)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 size={15} style={{ color: 'var(--success)' }} />
            <span className="font-semibold" style={{ color: 'var(--success)' }}>
              {isCyber
                ? `MISSION COMPLETE // 本轮全部 ${sessionQuestions.length} 题已完成`
                : `本轮全部 ${sessionQuestions.length} 题已完成`}
            </span>
            <span className="font-mono-code" style={{ color: 'var(--text-primary)' }}>
              答对 {correctCount} 题 · 正确率 {accPct}%{bestCombo >= 2 ? ` · 最高连击 ×${bestCombo}` : ''}
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>（既往记录已自动永久保存）</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('history')}
              className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
              style={{ background: 'var(--bg-surface)' }}
            >
              <History size={12} /> 去历史回看
            </button>
            <button
              type="button"
              onClick={handleFinishSession}
              className="db-btn-primary px-2.5 py-1 text-xs"
            >
              切换刷题范围
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      {currentQuestion ? (
        <div className="grid grid-cols-1 gap-4 pb-20 lg:grid-cols-[1fr_260px] lg:pb-0">
          <QuestionCard
            question={currentQuestion}
            progress={progressMap[currentQuestion.id]}
            index={index}
            total={sessionQuestions.length}
            mode="practice"
            selectedAnswer={currentSnap.selected}
            submitted={currentSnap.submitted}
            revealed={currentSnap.revealed}
            autoRemovedHint={currentSnap.autoRemovedHint}
            fastMode={settings.fastPracticeMode}
            isHistoricalTrace={currentSnap.fromHistory}
            onRedoQuestion={handleRedoCurrentQuestion}
            onSetMistakeReason={(reason) => setMistakeReason(currentQuestion.id, reason)}
            confusionPairs={confusionPairs}
            onSaveConfusionPair={addConfusionPair}
            onSaveSketch={(strokes) => updateSketch(currentQuestion.id, strokes)}
            swipeEnabled={settings.swipeNavEnabled}
            cyberMode={isCyber}
            onSelectOption={handleSelectOption}
            onSubmit={handleSubmit}
            onToggleReveal={() =>
              setSnapshots((prev) => {
                const next = {
                  ...prev,
                  [currentQuestion.id]: { ...currentSnap, revealed: !currentSnap.revealed },
                };
                snapshotsRef.current = next;
                return next;
              })
            }
            onToggleBookmark={() => toggleBookmark(currentQuestion.id)}
            onToggleWrongBook={() => {
              const cur = Boolean(progressMap[currentQuestion.id]?.inWrongBook);
              setWrongBookStatus(currentQuestion.id, !cur);
              notify(!cur ? '已加入错题本' : '已移出错题本', 'info');
            }}
            onEditQuestion={() => openEditQuestionEditor(currentQuestion)}
            onDeleteQuestion={async () => {
              const delId = currentQuestion.id;
              clearAutoNextTimer();
              cancelPendingPersist();
              await deleteQuestions([delId]);
              const nextQueue = queueIds.filter((id) => id !== delId);
              const nextSnaps = { ...snapshotsRef.current };
              delete nextSnaps[delId];
              snapshotsRef.current = nextSnaps;
              setSnapshots(nextSnaps);
              setQueueIds(nextQueue);
              if (nextQueue.length === 0) {
                void clearActivePracticeSessionAsync();
                setActive(false);
              } else {
                const nextIdx = Math.min(index, nextQueue.length - 1);
                setIndex(nextIdx);
                void saveActivePracticeSessionAsync({
                  version: 1,
                  sessionId: sessionIdRef.current,
                  title: sessionTitle,
                  mode: sessionMode,
                  queueIds: nextQueue,
                  index: nextIdx,
                  snapshots: nextSnaps,
                  startedAt: startedAtRef.current,
                  updatedAt: Date.now(),
                  paused: false,
                });
              }
              notify('已从题库删除该题', 'info');
            }}
            onGradeSRS={(rating: SRSRating) => {
              gradeSRS(currentQuestion.id, rating, false);
              notify('已安排间隔复习时间', 'success');
            }}
            onAskGemini={() =>
              askGemini({
                question: currentQuestion,
                userAnswer: currentSnap.submitted ? currentSnap.selected : undefined,
                includeAnswer: currentSnap.submitted || currentSnap.revealed,
                defaultPreset:
                  currentSnap.submitted && !currentSnap.isCorrect ? 'mistake' : 'explain',
              })
            }
            onPrev={() => handleJump(index - 1)}
            onNext={() => handleJump(index + 1)}
          />

          <div className="hidden lg:sticky lg:top-[70px] lg:block lg:self-start">
            <AnswerSheet
              items={sheetItems}
              currentIndex={index}
              onJump={handleJump}
              cyberMode={isCyber}
              subtitle={`${submittedCount}/${sessionQuestions.length}`}
            />
          </div>

          <MobileAnswerSheetBar
            items={sheetItems}
            currentIndex={index}
            onJump={handleJump}
            cyberMode={isCyber}
          />
        </div>
      ) : (
        <div className="db-card py-14 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          题目已被删除或为空。
          <button
            type="button"
            onClick={() => {
              setActive(false);
              setActiveView('bank');
            }}
            className="ml-2 underline"
            style={{ color: 'var(--accent)' }}
          >
            返回题库
          </button>
        </div>
      )}
    </div>
  );
};
