import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Timer,
  XCircle,
} from 'lucide-react';
import type {
  ExamScoringRule,
  Question,
  QuestionType,
  SessionItemResult,
} from '../types';
import { useApp } from '../store/AppContext';
import { evaluateAnswer } from '../lib/scoring';
import { getChaptersForScope } from '../lib/rhineArchive';
import { formatDuration, generateId, shuffleArray } from '../lib/utils';
import { AnswerSheet, type SheetItem } from '../components/practice/AnswerSheet';
import { MobileAnswerSheetBar } from '../components/practice/MobileAnswerSheetBar';
import { QuestionCard } from '../components/practice/QuestionCard';
import { formatAnswerDisplay, TypeBadge } from '../components/common/Badges';
import { RichContent } from '../components/common/RichContent';
import { Modal } from '../components/common/Modal';

interface ExamPaperItem {
  question: Question;
  displayOptions: Question['options'];
  maxPoints: number;
}

interface ExamResultSummary {
  score: number;
  maxScore: number;
  durationSec: number;
  items: SessionItemResult[];
}

export const ExamPage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    allTags,
    settings,
    launchIntent,
    clearLaunchIntent,
    recordAnswer,
    enrollInSRS,
    toggleBookmark,
    setWrongBookStatus,
    saveSessionRecord,
    askGemini,
    notify,
  } = useApp();

  const [phase, setPhase] = useState<'config' | 'running' | 'result'>('config');

  // Config state
  const [title, setTitle] = useState('全真模拟测试');
  const [scope, setScope] = useState<'all' | 'subject' | 'chapter' | 'tag' | 'wrong' | 'custom'>('all');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [chapterSubject, setChapterSubject] = useState('all');
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [selectedTag, setSelectedTag] = useState('');
  const [customIds, setCustomIds] = useState<string[]>([]);

  const [singleCount, setSingleCount] = useState(10);
  const [singlePoints, setSinglePoints] = useState(2);
  const [multipleCount, setMultipleCount] = useState(5);
  const [multiplePoints, setMultiplePoints] = useState(4);
  const [booleanCount, setBooleanCount] = useState(5);
  const [booleanPoints, setBooleanPoints] = useState(2);
  const [scoringRule, setScoringRule] = useState<ExamScoringRule>('partial');
  const [durationMin, setDurationMin] = useState(30);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(false);

  // Running state
  const [paper, setPaper] = useState<ExamPaperItem[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paused, setPaused] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const startedAtRef = useRef<number>(Date.now());
  const submittedGuardRef = useRef(false);

  // Result state
  const [result, setResult] = useState<ExamResultSummary | null>(null);
  const [resultFilter, setResultFilter] = useState<'all' | 'wrong' | 'flagged'>('all');

  useEffect(() => {
    if (!launchIntent || launchIntent.target !== 'exam') return;
    const intent = launchIntent;
    clearLaunchIntent();
    if (intent.questionIds?.length) {
      setScope('custom');
      setCustomIds(intent.questionIds);
      setTitle(intent.label || '自定义模拟试卷');
      const pool = questions.filter((q) => intent.questionIds!.includes(q.id));
      setSingleCount(pool.filter((q) => q.type === 'single').length);
      setMultipleCount(pool.filter((q) => q.type === 'multiple').length);
      setBooleanCount(pool.filter((q) => q.type === 'boolean').length);
    } else if (intent.onlyWrong) {
      setScope('wrong');
      setTitle(intent.label || '错题重测模拟卷');
      const pool = questions.filter((q) => progressMap[q.id]?.inWrongBook);
      setSingleCount(pool.filter((q) => q.type === 'single').length);
      setMultipleCount(pool.filter((q) => q.type === 'multiple').length);
      setBooleanCount(pool.filter((q) => q.type === 'boolean').length);
    }
    setPhase('config');
  }, [launchIntent, clearLaunchIntent, questions, progressMap]);

  const availableChapters = useMemo(
    () => (scope === 'chapter' ? getChaptersForScope(questions, progressMap, chapterSubject) : []),
    [scope, questions, progressMap, chapterSubject],
  );

  const pool = useMemo(() => {
    if (scope === 'custom') return questions.filter((q) => customIds.includes(q.id));
    if (scope === 'wrong') return questions.filter((q) => progressMap[q.id]?.inWrongBook);
    if (scope === 'subject' && selectedSubject) {
      return questions.filter((q) => q.subject === selectedSubject);
    }
    if (scope === 'chapter') {
      const chSet = selectedChapters.length > 0 ? new Set(selectedChapters) : null;
      return questions.filter((q) => {
        if (chapterSubject !== 'all' && q.subject !== chapterSubject) return false;
        if (chSet && !chSet.has(q.chapter.trim() || '未分章节')) return false;
        return true;
      });
    }
    if (scope === 'tag' && selectedTag) {
      return questions.filter((q) => q.tags.includes(selectedTag));
    }
    return questions;
  }, [questions, progressMap, scope, customIds, selectedSubject, chapterSubject, selectedChapters, selectedTag]);

  const available = useMemo(
    () => ({
      single: pool.filter((q) => q.type === 'single'),
      multiple: pool.filter((q) => q.type === 'multiple'),
      boolean: pool.filter((q) => q.type === 'boolean'),
    }),
    [pool],
  );

  const effectiveCounts = {
    single: Math.min(Math.max(0, singleCount), available.single.length),
    multiple: Math.min(Math.max(0, multipleCount), available.multiple.length),
    boolean: Math.min(Math.max(0, booleanCount), available.boolean.length),
  };
  const totalExamQ = effectiveCounts.single + effectiveCounts.multiple + effectiveCounts.boolean;
  const totalExamScore =
    effectiveCounts.single * singlePoints +
    effectiveCounts.multiple * multiplePoints +
    effectiveCounts.boolean * booleanPoints;

  const startExam = () => {
    if (totalExamQ === 0) {
      notify('请至少配置 1 道题目', 'warning');
      return;
    }
    const pick = (list: Question[], n: number) =>
      (shuffleQuestions ? shuffleArray(list) : list).slice(0, n);

    const buildItems = (list: Question[], maxPoints: number): ExamPaperItem[] =>
      list.map((q) => {
        if (!shuffleOptions || q.type === 'boolean') {
          return { question: q, displayOptions: q.options, maxPoints };
        }
        return { question: q, displayOptions: shuffleArray(q.options), maxPoints };
      });

    const chosen: ExamPaperItem[] = [
      ...buildItems(pick(available.single, effectiveCounts.single), singlePoints),
      ...buildItems(pick(available.multiple, effectiveCounts.multiple), multiplePoints),
      ...buildItems(pick(available.boolean, effectiveCounts.boolean), booleanPoints),
    ];

    setPaper(chosen);
    setIndex(0);
    setAnswers({});
    setFlagged(new Set());
    setSecondsLeft(Math.max(1, durationMin) * 60);
    setPaused(false);
    setResult(null);
    submittedGuardRef.current = false;
    startedAtRef.current = Date.now();
    setPhase('running');
  };

  const finalizeExam = useCallback(async () => {
    if (submittedGuardRef.current) return;
    submittedGuardRef.current = true;
    setConfirmSubmitOpen(false);
    setPaused(false);

    const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    let totalScore = 0;
    let maxScore = 0;
    let correctCount = 0;
    let answeredCount = 0;

    const items: SessionItemResult[] = paper.map((item) => {
      const userAns = answers[item.question.id] ?? [];
      if (userAns.length > 0) answeredCount += 1;
      const evalRes = evaluateAnswer(item.question, userAns, scoringRule, item.maxPoints);
      totalScore += evalRes.points;
      maxScore += item.maxPoints;
      if (evalRes.isCorrect) correctCount += 1;

      if (userAns.length > 0) {
        recordAnswer(item.question.id, userAns, { studySeconds: 0 });
      }

      return {
        questionId: item.question.id,
        userAnswer: userAns,
        isCorrect: evalRes.isCorrect,
        isPartial: evalRes.isPartial,
        pointsEarned: evalRes.points,
        maxPoints: item.maxPoints,
        flagged: flagged.has(item.question.id),
      };
    });

    totalScore = Math.round(totalScore * 100) / 100;
    await saveSessionRecord({
      id: generateId('exam'),
      mode: 'exam',
      title: title.trim() || '模拟考试',
      startedAt: startedAtRef.current,
      finishedAt: Date.now(),
      durationSec,
      totalQuestions: paper.length,
      answeredCount,
      correctCount,
      score: totalScore,
      maxScore,
      scoringRule,
      items,
    });

    setResult({ score: totalScore, maxScore, durationSec, items });
    setResultFilter('all');
    setPhase('result');
    notify(`交卷成功！得分 ${totalScore} / ${maxScore}`, 'success');
  }, [paper, answers, scoringRule, flagged, title, recordAnswer, saveSessionRecord, notify]);

  // Countdown timer
  useEffect(() => {
    if (phase !== 'running' || paused) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void finalizeExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, paused, finalizeExam]);

  const currentItem = paper[index];
  const currentSelected = currentItem ? (answers[currentItem.question.id] ?? []) : [];

  const handleSelectOption = useCallback(
    (key: string) => {
      if (!currentItem) return;
      setAnswers((prev) => {
        const cur = prev[currentItem.question.id] ?? [];
        const next =
          currentItem.question.type === 'single' || currentItem.question.type === 'boolean'
            ? [key]
            : cur.includes(key)
              ? cur.filter((k) => k !== key)
              : [...cur, key].sort();
        return { ...prev, [currentItem.question.id]: next };
      });
    },
    [currentItem],
  );

  // Keyboard shortcuts during running exam
  useEffect(() => {
    if (phase !== 'running' || paused || !currentItem || !settings.shortcutsEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '6') {
        const opt = currentItem.displayOptions[Number(k) - 1];
        if (opt) {
          e.preventDefault();
          handleSelectOption(opt.key);
        }
      } else if (['a', 'b', 'c', 'd', 'e', 'f'].includes(k)) {
        const upper = k.toUpperCase();
        if (currentItem.displayOptions.some((o) => o.key === upper)) {
          e.preventDefault();
          handleSelectOption(upper);
        }
      } else if (e.key === 'ArrowRight' || k === 'j') {
        e.preventDefault();
        setIndex((i) => Math.min(paper.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || k === 'k') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (k === 'm') {
        e.preventDefault();
        setFlagged((prev) => {
          const next = new Set(prev);
          if (next.has(currentItem.question.id)) next.delete(currentItem.question.id);
          else next.add(currentItem.question.id);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, paused, currentItem, paper.length, settings.shortcutsEnabled, handleSelectOption]);

  // ==================== PHASE 1: CONFIG ====================
  if (phase === 'config') {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <h1 className="text-lg font-bold">全真模拟考试</h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            自定义题量、分值、多选判分规则与倒计时，交卷后生成详细成绩报告并自动存档
          </p>
        </div>

        <div className="db-card space-y-5 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                试卷名称
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="db-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                抽题范围
              </label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as typeof scope)}
                className="db-input w-full px-3 py-2 text-xs"
              >
                <option value="all">全部题库（{questions.length} 题）</option>
                <option value="subject">按科目抽取</option>
                <option value="chapter">按单元/章节多选抽取</option>
                <option value="tag">按标签抽取</option>
                <option value="wrong">仅从错题本组卷</option>
                {customIds.length > 0 && (
                  <option value="custom">自定义选题（{customIds.length} 题）</option>
                )}
              </select>
            </div>
            {scope === 'subject' && (
              <div className="sm:col-span-2">
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="db-input w-full px-3 py-2 text-xs"
                >
                  <option value="">请选择科目...</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
            {scope === 'chapter' && (
              <div className="space-y-2 rounded-lg border p-3 sm:col-span-2" style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <select
                    value={chapterSubject}
                    onChange={(e) => {
                      setChapterSubject(e.target.value);
                      setSelectedChapters([]);
                    }}
                    className="db-input px-2.5 py-1 text-xs"
                  >
                    <option value="all">全部科目</option>
                    {subjects.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {selectedChapters.length > 0 ? `已选 ${selectedChapters.length} 个单元` : `默认全部 ${availableChapters.length} 个单元`}
                    </span>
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
                  </div>
                </div>
                <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {availableChapters.map((ch) => {
                    const activeChip = selectedChapters.includes(ch.chapter);
                    return (
                      <button
                        key={ch.chapter}
                        type="button"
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
            {scope === 'tag' && (
              <div className="sm:col-span-2">
                <select
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  className="db-input w-full px-3 py-2 text-xs"
                >
                  <option value="">请选择标签...</option>
                  {allTags.map((t) => (
                    <option key={t} value={t}>#{t}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Question Type Counts & Points */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              题型题量与分值设置
            </div>
            {(
              [
                {
                  type: 'single' as QuestionType,
                  avail: available.single.length,
                  count: singleCount,
                  setCount: setSingleCount,
                  pts: singlePoints,
                  setPts: setSinglePoints,
                },
                {
                  type: 'multiple' as QuestionType,
                  avail: available.multiple.length,
                  count: multipleCount,
                  setCount: setMultipleCount,
                  pts: multiplePoints,
                  setPts: setMultiplePoints,
                },
                {
                  type: 'boolean' as QuestionType,
                  avail: available.boolean.length,
                  count: booleanCount,
                  setCount: setBooleanCount,
                  pts: booleanPoints,
                  setPts: setBooleanPoints,
                },
              ]
            ).map((row) => (
              <div
                key={row.type}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs"
                style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
              >
                <div className="flex items-center gap-2.5">
                  <TypeBadge type={row.type} />
                  <span style={{ color: 'var(--text-muted)' }}>可用 {row.avail} 题</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5">
                    <span style={{ color: 'var(--text-secondary)' }}>抽取</span>
                    <input
                      type="number"
                      min={0}
                      max={row.avail}
                      value={row.count}
                      onChange={(e) => row.setCount(Math.max(0, Number(e.target.value) || 0))}
                      className="db-input w-16 px-2 py-1 text-center font-mono-code text-xs"
                    />
                    <span>题</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span style={{ color: 'var(--text-secondary)' }}>每题</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={row.pts}
                      onChange={(e) => row.setPts(Math.max(0.5, Number(e.target.value) || 1))}
                      className="db-input w-16 px-2 py-1 text-center font-mono-code text-xs"
                    />
                    <span>分</span>
                  </label>
                </div>
              </div>
            ))}
          </div>

          {/* Timing & Rules */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                考试时长（分钟）
              </label>
              <input
                type="number"
                min={1}
                max={300}
                value={durationMin}
                onChange={(e) => setDurationMin(Math.max(1, Number(e.target.value) || 30))}
                className="db-input w-full px-3 py-2 font-mono-code text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                多选题判分规则
              </label>
              <select
                value={scoringRule}
                onChange={(e) => setScoringRule(e.target.value as ExamScoringRule)}
                className="db-input w-full px-3 py-2 text-xs"
              >
                <option value="partial">少选得半分（错选不得分）</option>
                <option value="strict">严格模式（全对才得分）</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              随机打乱题目顺序
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              随机打乱选项顺序（非判断题）
            </label>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              共 <strong className="font-mono-code text-base" style={{ color: 'var(--text-primary)' }}>{totalExamQ}</strong> 题 · 总分{' '}
              <strong className="font-mono-code text-base" style={{ color: 'var(--accent)' }}>{totalExamScore}</strong> 分
            </div>
            <button
              type="button"
              disabled={totalExamQ === 0}
              onClick={startExam}
              className="db-btn-primary flex items-center gap-1.5 px-6 py-2 text-xs"
            >
              <Play size={14} /> 开始考试
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== PHASE 2: RUNNING ====================
  if (phase === 'running') {
    const timerColor =
      secondsLeft <= 60
        ? 'var(--hard)'
        : secondsLeft <= 300
          ? 'var(--medium)'
          : 'var(--text-primary)';
    const answeredCount = paper.filter((p) => (answers[p.question.id]?.length ?? 0) > 0).length;
    const unansweredCount = paper.length - answeredCount;
    const sheetItems: SheetItem[] = paper.map((p) => ({
      id: p.question.id,
      state: (answers[p.question.id]?.length ?? 0) > 0 ? 'answered' : 'unanswered',
      flagged: flagged.has(p.question.id),
    }));

    return (
      <div className="space-y-4">
        {/* Sticky Exam Header */}
        <div
          className="db-card sticky top-[62px] z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
        >
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold">{title}</span>
            <span className="font-mono-code text-xs" style={{ color: 'var(--text-secondary)' }}>
              已答 {answeredCount}/{paper.length}
              {flagged.size > 0 && ` · 待查 ${flagged.size}`}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className="flex items-center gap-1.5 rounded-md border px-3 py-1 font-mono-code text-sm font-bold"
              style={{ borderColor: timerColor, color: timerColor, background: 'var(--bg-elevated)' }}
            >
              <Timer size={15} />
              {formatDuration(secondsLeft)}
            </div>
            <button
              type="button"
              onClick={() => setPaused(true)}
              className="db-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs"
            >
              <Pause size={13} /> 暂停
            </button>
            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="db-btn-primary flex items-center gap-1 px-3.5 py-1.5 text-xs"
            >
              <Send size={13} /> 交卷
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 pb-20 lg:grid-cols-[1fr_260px] lg:pb-0">
          {currentItem && (
            <QuestionCard
              question={{ ...currentItem.question, options: currentItem.displayOptions }}
              progress={progressMap[currentItem.question.id]}
              index={index}
              total={paper.length}
              mode="exam"
              cyberMode={settings.cyberPracticeMode}
              selectedAnswer={currentSelected}
              flagged={flagged.has(currentItem.question.id)}
              onToggleFlag={() =>
                setFlagged((prev) => {
                  const next = new Set(prev);
                  if (next.has(currentItem.question.id)) next.delete(currentItem.question.id);
                  else next.add(currentItem.question.id);
                  return next;
                })
              }
              onSelectOption={handleSelectOption}
              onToggleBookmark={() => toggleBookmark(currentItem.question.id)}
              onToggleWrongBook={() => {}}
              onPrev={() => setIndex((i) => Math.max(0, i - 1))}
              onNext={() => setIndex((i) => Math.min(paper.length - 1, i + 1))}
              extraFooter={
                <span className="font-mono-code text-xs" style={{ color: 'var(--text-muted)' }}>
                  本题 {currentItem.maxPoints} 分
                </span>
              }
            />
          )}

          <div className="hidden lg:sticky lg:top-[126px] lg:block lg:self-start">
            <AnswerSheet
              items={sheetItems}
              currentIndex={index}
              onJump={setIndex}
              isExam
              cyberMode={settings.cyberPracticeMode}
              subtitle={`${answeredCount}/${paper.length}`}
              footer={
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="db-btn-primary w-full py-2 text-xs"
                >
                  提交试卷
                </button>
              }
            />
          </div>

          <MobileAnswerSheetBar
            items={sheetItems}
            currentIndex={index}
            onJump={setIndex}
            isExam
            cyberMode={settings.cyberPracticeMode}
            drawerFooter={
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="db-btn-primary w-full py-2 text-xs"
              >
                提交试卷
              </button>
            }
          />
        </div>

        {/* Pause Modal */}
        <Modal
          open={paused}
          onClose={() => setPaused(false)}
          title="考试已暂停"
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-4 py-2 text-center">
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              倒计时已暂停，题目暂时隐藏。剩余时间{' '}
              <strong className="font-mono-code" style={{ color: 'var(--accent)' }}>
                {formatDuration(secondsLeft)}
              </strong>
            </p>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="db-btn-primary px-6 py-2 text-xs"
            >
              继续作答
            </button>
          </div>
        </Modal>

        {/* Confirm Submit Modal */}
        <Modal
          open={confirmSubmitOpen}
          onClose={() => setConfirmSubmitOpen(false)}
          title="确认交卷？"
          maxWidthClass="max-w-sm"
          footer={
            <>
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="db-btn-ghost px-3 py-1.5 text-xs"
              >
                继续检查
              </button>
              <button
                type="button"
                onClick={() => void finalizeExam()}
                className="db-btn-primary px-4 py-1.5 text-xs"
              >
                确认交卷评分
              </button>
            </>
          }
        >
          <div className="space-y-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <p>
              共 {paper.length} 道题，已答 <strong style={{ color: 'var(--text-primary)' }}>{answeredCount}</strong> 道
              {unansweredCount > 0 && (
                <>
                  ，仍有 <strong style={{ color: 'var(--hard)' }}>{unansweredCount}</strong> 道未作答
                </>
              )}
              。
            </p>
            {flagged.size > 0 && (
              <p>
                你标记了 <strong style={{ color: 'var(--accent)' }}>{flagged.size}</strong> 道待查题目。
              </p>
            )}
          </div>
        </Modal>
      </div>
    );
  }

  // ==================== PHASE 3: RESULT ====================
  if (!result) return null;
  const pct = result.maxScore > 0 ? Math.round((result.score / result.maxScore) * 100) : 0;
  const gradeColor =
    pct >= 85 ? 'var(--success)' : pct >= 60 ? 'var(--medium)' : 'var(--hard)';
  const wrongIds = result.items.filter((i) => !i.isCorrect).map((i) => i.questionId);
  const filteredResults = result.items.filter((i) => {
    if (resultFilter === 'wrong') return !i.isCorrect;
    if (resultFilter === 'flagged') return i.flagged;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="db-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            模拟考成绩报告 · {title}
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono-code text-4xl font-bold" style={{ color: gradeColor }}>
              {result.score}
            </span>
            <span className="font-mono-code text-lg" style={{ color: 'var(--text-muted)' }}>
              / {result.maxScore} 分
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{ background: 'var(--bg-elevated)', color: gradeColor }}
            >
              得分率 {pct}%
            </span>
          </div>
          <div className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            用时 {formatDuration(result.durationSec)} · 全对 {result.items.filter((i) => i.isCorrect).length}/{result.items.length} 题 ·{' '}
            {scoringRule === 'partial' ? '多选少选得半分' : '多选严格判分'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {wrongIds.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                const n = await enrollInSRS(wrongIds);
                notify(`已将 ${n} 道错题加入今日间隔复习`, 'success');
              }}
              className="db-btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs"
            >
              <BrainCircuit size={14} /> 错题加入复习
            </button>
          )}
          <button
            type="button"
            onClick={() => setPhase('config')}
            className="db-btn-primary flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <RotateCcw size={14} /> 再考一次
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `全部题目 (${result.items.length})` },
            { id: 'wrong', label: `仅看错题/未满分 (${wrongIds.length})` },
            { id: 'flagged', label: `标记题目 (${result.items.filter((i) => i.flagged).length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setResultFilter(tab.id)}
            className="rounded-md border px-3 py-1.5 text-xs font-medium"
            style={{
              borderColor: resultFilter === tab.id ? 'var(--accent)' : 'var(--border)',
              background: resultFilter === tab.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
              color: resultFilter === tab.id ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filteredResults.map((item) => {
          const pItem = paper.find((p) => p.question.id === item.questionId);
          if (!pItem) return null;
          const q = pItem.question;
          return (
            <div
              key={item.questionId}
              className="db-card space-y-3 p-4"
              style={{
                borderLeftWidth: 3,
                borderLeftColor: item.isCorrect
                  ? 'var(--success)'
                  : item.isPartial
                    ? 'var(--medium)'
                    : 'var(--hard)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  {item.isCorrect ? (
                    <CheckCircle2 size={16} style={{ color: 'var(--success)' }} />
                  ) : (
                    <XCircle size={16} style={{ color: item.isPartial ? 'var(--medium)' : 'var(--hard)' }} />
                  )}
                  <TypeBadge type={q.type} compact />
                  <span className="font-mono-code font-semibold">
                    {item.pointsEarned} / {item.maxPoints} 分
                  </span>
                  {item.isPartial && (
                    <span className="rounded px-1.5 py-0.5 text-[10px]" style={{ background: 'var(--medium-soft)', color: 'var(--medium)' }}>
                      少选得分
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 font-mono-code">
                  <span>
                    你的答案：
                    <strong style={{ color: item.isCorrect ? 'var(--success)' : 'var(--hard)' }}>
                      {item.userAnswer.length > 0 ? formatAnswerDisplay(q.type, item.userAnswer) : '未答'}
                    </strong>
                  </span>
                  <span>
                    正确答案：
                    <strong style={{ color: 'var(--success)' }}>
                      {formatAnswerDisplay(q.type, q.answer)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="text-sm">
                <RichContent content={q.stem} />
              </div>

              {q.explanation && (
                <div
                  className="rounded-md border p-3 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <RichContent content={q.explanation} />
                </div>
              )}

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() =>
                    askGemini({
                      question: q,
                      userAnswer: item.userAnswer,
                      includeAnswer: true,
                      defaultPreset: item.isCorrect ? 'explain' : 'mistake',
                    })
                  }
                  className="flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:opacity-90"
                  style={{
                    borderColor: 'var(--info)',
                    background: 'var(--info-soft)',
                    color: 'var(--info)',
                  }}
                >
                  <Sparkles size={12} /> 问 Gemini
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cur = Boolean(progressMap[q.id]?.inWrongBook);
                    setWrongBookStatus(q.id, !cur);
                    notify(!cur ? '已加入错题本' : '已移出错题本', 'info');
                  }}
                  className="text-xs underline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {progressMap[q.id]?.inWrongBook ? '移出错题本' : '加入错题本'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
