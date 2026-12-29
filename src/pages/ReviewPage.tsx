import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BrainCircuit, CheckCircle2, Play, Plus } from 'lucide-react';
import type { SessionItemResult, SRSRating } from '../types';
import { useApp } from '../store/AppContext';
import { getSevenDayForecast } from '../lib/srs';
import { evaluateAnswer } from '../lib/scoring';
import { emitCyberFx, playCyberSfx } from '../lib/cyberFx';
import {
  buildReviewSessionRecord,
  clearActiveReviewSessionAsync,
  loadActiveReviewSessionAsync,
  saveActiveReviewSessionAsync,
} from '../lib/sessionPersistence';
import { generateId } from '../lib/utils';
import { QuestionCard } from '../components/practice/QuestionCard';

export const ReviewPage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    settings,
    dueQuestionIds,
    gradeSRS,
    enrollInSRS,
    saveSessionRecord,
    toggleBookmark,
    setWrongBookStatus,
    setMistakeReason,
    confusionPairs,
    addConfusionPair,
    updateSketch,
    deleteQuestions,
    openEditQuestionEditor,
    askGemini,
    geminiContext,
    notify,
  } = useApp();

  const [reviewing, setReviewing] = useState(false);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [reviewedTodayInSession, setReviewedTodayInSession] = useState(0);
  const [enrollSubject, setEnrollSubject] = useState('all');

  const sessionIdRef = useRef<string>(generateId('rev'));
  const startedAtRef = useRef<number>(Date.now());
  const initialTotalRef = useRef<number>(0);
  const gradedItemsRef = useRef<Record<string, SessionItemResult>>({});
  const queueIdsRef = useRef<string[]>([]);
  const restoredRef = useRef(false);

  queueIdsRef.current = queueIds;

  // Restore unfinished review queue across tab switches / refreshes
  useEffect(() => {
    if (restoredRef.current || questions.length === 0) return;
    restoredRef.current = true;
    const validIds = new Set(questions.map((q) => q.id));
    let cancelled = false;
    void loadActiveReviewSessionAsync(validIds).then((saved) => {
      if (cancelled || !saved) return;
      sessionIdRef.current = saved.sessionId;
      startedAtRef.current = saved.startedAt;
      initialTotalRef.current = saved.initialTotal;
      gradedItemsRef.current = saved.items;
      queueIdsRef.current = saved.queueIds;
      setQueueIds(saved.queueIds);
      setReviewedTodayInSession(saved.reviewedCount);
      setReviewing(true);
    });
    return () => {
      cancelled = true;
    };
  }, [questions]);

  const forecast = useMemo(
    () => getSevenDayForecast(questions, progressMap),
    [questions, progressMap],
  );
  const enrolledCount = useMemo(
    () => questions.filter((q) => Boolean(progressMap[q.id]?.srs)).length,
    [questions, progressMap],
  );
  const unenrolledQuestions = useMemo(
    () =>
      questions.filter(
        (q) =>
          !progressMap[q.id]?.srs &&
          (enrollSubject === 'all' || q.subject === enrollSubject),
      ),
    [questions, progressMap, enrollSubject],
  );

  const startReview = () => {
    if (dueQuestionIds.length === 0) {
      notify('今天暂无待复习卡片，可先从题库加入新题目', 'info');
      return;
    }
    const ids = dueQuestionIds.slice();
    const now = Date.now();
    const nextSessionId = generateId('rev');
    sessionIdRef.current = nextSessionId;
    startedAtRef.current = now;
    initialTotalRef.current = ids.length;
    gradedItemsRef.current = {};
    queueIdsRef.current = ids;

    setQueueIds(ids);
    setSelected([]);
    setSubmitted(false);
    setRevealed(false);
    setReviewedTodayInSession(0);
    setReviewing(true);

    void saveActiveReviewSessionAsync({
      version: 1,
      sessionId: nextSessionId,
      title: '间隔重复复习',
      queueIds: ids,
      initialTotal: ids.length,
      startedAt: now,
      updatedAt: now,
      reviewedCount: 0,
      items: {},
    });
  };

  const currentQuestion = reviewing
    ? questions.find((q) => q.id === queueIds[0])
    : undefined;

  const handleGrade = (rating: SRSRating) => {
    if (!currentQuestion) return;
    gradeSRS(currentQuestion.id, rating, true);

    const userAnswer = submitted ? selected.slice() : [];
    const isCorrect = submitted
      ? evaluateAnswer(currentQuestion, selected).isCorrect
      : rating >= 3;
    const nextItems: Record<string, SessionItemResult> = {
      ...gradedItemsRef.current,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        userAnswer,
        isCorrect,
      },
    };
    gradedItemsRef.current = nextItems;

    const now = Date.now();
    const rec = buildReviewSessionRecord({
      sessionId: sessionIdRef.current,
      title: '间隔重复复习',
      startedAt: startedAtRef.current,
      finishedAt: now,
      initialTotal: initialTotalRef.current,
      itemsMap: nextItems,
    });
    if (rec) {
      void saveSessionRecord(rec);
    }

    const rest = queueIdsRef.current.slice(1);
    // If rated Again (1), re-append near end of current session queue
    if (rating === 1) {
      const insertAt = Math.min(2, rest.length);
      rest.splice(insertAt, 0, currentQuestion.id);
    }
    const nextReviewed = reviewedTodayInSession + 1;
    queueIdsRef.current = rest;
    setQueueIds(rest);
    setReviewedTodayInSession(nextReviewed);
    setSelected([]);
    setSubmitted(false);
    setRevealed(false);

    if (rest.length === 0) {
      void clearActiveReviewSessionAsync();
      notify('今日复习已完成，记录已自动保存至「历史」', 'success');
    } else {
      void saveActiveReviewSessionAsync({
        version: 1,
        sessionId: sessionIdRef.current,
        title: '间隔重复复习',
        queueIds: rest,
        initialTotal: initialTotalRef.current,
        startedAt: startedAtRef.current,
        updatedAt: now,
        reviewedCount: nextReviewed,
        items: nextItems,
      });
    }
  };

  // Keyboard shortcuts during review
  useEffect(() => {
    if (!reviewing || !currentQuestion || !settings.shortcutsEnabled) return;
    const onKey = (e: KeyboardEvent) => {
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
      const k = e.key.toLowerCase();
      if (k === 'g' && !geminiContext) {
        e.preventDefault();
        askGemini({
          question: currentQuestion,
          userAnswer: submitted ? selected : undefined,
          includeAnswer: submitted || revealed,
          defaultPreset: 'explain',
        });
        return;
      }
      if (!submitted && !revealed) {
        if (k === ' ') {
          e.preventDefault();
          setRevealed(true);
        } else if (k >= '1' && k <= '6') {
          const opt = currentQuestion.options[Number(k) - 1];
          if (opt) {
            e.preventDefault();
            if (settings.fastPracticeMode && currentQuestion.type !== 'multiple') {
              setSelected([opt.key]);
              setSubmitted(true);
              setRevealed(true);
            } else {
              setSelected((prev) =>
                currentQuestion.type === 'multiple'
                  ? prev.includes(opt.key)
                    ? prev.filter((x) => x !== opt.key)
                    : [...prev, opt.key].sort()
                  : [opt.key],
              );
            }
          }
        } else if (['a', 'b', 'c', 'd', 'e', 'f'].includes(k)) {
          const upper = k.toUpperCase();
          if (currentQuestion.options.some((o) => o.key === upper)) {
            e.preventDefault();
            if (settings.fastPracticeMode && currentQuestion.type !== 'multiple') {
              setSelected([upper]);
              setSubmitted(true);
              setRevealed(true);
            } else {
              setSelected((prev) =>
                currentQuestion.type === 'multiple'
                  ? prev.includes(upper)
                    ? prev.filter((x) => x !== upper)
                    : [...prev, upper].sort()
                  : [upper],
              );
            }
          }
        } else if (k === 'enter' && selected.length > 0) {
          e.preventDefault();
          setSubmitted(true);
          setRevealed(true);
        }
      } else {
        if (['1', '2', '3', '4'].includes(k)) {
          e.preventDefault();
          handleGrade(Number(k) as SRSRating);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (reviewing && currentQuestion) {
    const evalHint = submitted ? evaluateAnswer(currentQuestion, selected).isCorrect : null;
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="db-card flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-3">
            <BrainCircuit size={15} style={{ color: 'var(--accent)' }} />
            <span className="font-semibold">间隔重复复习中</span>
            <span className="font-mono-code" style={{ color: 'var(--text-secondary)' }}>
              剩余 {queueIds.length} 题 · 本轮已评 {reviewedTodayInSession} 次
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              void clearActiveReviewSessionAsync();
              setReviewing(false);
            }}
            className="db-btn-ghost px-3 py-1 text-xs"
          >
            退出复习
          </button>
        </div>

        <QuestionCard
          question={currentQuestion}
          progress={progressMap[currentQuestion.id]}
          index={0}
          total={queueIds.length}
          mode="review"
          cyberMode={settings.cyberPracticeMode}
          swipeEnabled={settings.swipeNavEnabled}
          onSetMistakeReason={(reason) => setMistakeReason(currentQuestion.id, reason)}
          confusionPairs={confusionPairs}
          onSaveConfusionPair={addConfusionPair}
          onSaveSketch={(strokes) => updateSketch(currentQuestion.id, strokes)}
          selectedAnswer={selected}
          submitted={submitted}
          revealed={revealed}
          fastMode={settings.fastPracticeMode}
          onSelectOption={(key) => {
            if (submitted || revealed) return;
            if (settings.fastPracticeMode && currentQuestion.type !== 'multiple') {
              const ok = evaluateAnswer(currentQuestion, [key]).isCorrect;
              if (settings.cyberPracticeMode) {
                emitCyberFx({ kind: ok ? 'correct' : 'wrong', combo: ok ? 1 : 0 });
                if (settings.cyberSoundEnabled) playCyberSfx(ok ? 'correct' : 'wrong', ok ? 1 : 0);
              }
              setSelected([key]);
              setSubmitted(true);
              setRevealed(true);
              return;
            }
            if (settings.cyberPracticeMode && settings.cyberSoundEnabled) {
              playCyberSfx('select');
            }
            setSelected((prev) =>
              currentQuestion.type === 'multiple'
                ? prev.includes(key)
                  ? prev.filter((x) => x !== key)
                  : [...prev, key].sort()
                : [key],
            );
          }}
          onSubmit={() => {
            const ok = evaluateAnswer(currentQuestion, selected).isCorrect;
            if (settings.cyberPracticeMode) {
              emitCyberFx({ kind: ok ? 'correct' : 'wrong', combo: ok ? 1 : 0 });
              if (settings.cyberSoundEnabled) playCyberSfx(ok ? 'correct' : 'wrong', ok ? 1 : 0);
            }
            setSubmitted(true);
            setRevealed(true);
          }}
          onToggleReveal={() => setRevealed(true)}
          onToggleBookmark={() => toggleBookmark(currentQuestion.id)}
          onToggleWrongBook={() => {
            const cur = Boolean(progressMap[currentQuestion.id]?.inWrongBook);
            setWrongBookStatus(currentQuestion.id, !cur);
          }}
          onEditQuestion={() => openEditQuestionEditor(currentQuestion)}
          onDeleteQuestion={async () => {
            const delId = currentQuestion.id;
            await deleteQuestions([delId]);
            const nextQueue = queueIds.filter((id) => id !== delId);
            queueIdsRef.current = nextQueue;
            setQueueIds(nextQueue);
            setSelected([]);
            setSubmitted(false);
            setRevealed(false);
            if (nextQueue.length === 0) {
              void clearActiveReviewSessionAsync();
            } else {
              void saveActiveReviewSessionAsync({
                version: 1,
                sessionId: sessionIdRef.current,
                title: '间隔重复复习',
                queueIds: nextQueue,
                initialTotal: Math.max(1, initialTotalRef.current - 1),
                startedAt: startedAtRef.current,
                updatedAt: Date.now(),
                reviewedCount: reviewedTodayInSession,
                items: gradedItemsRef.current,
              });
            }
            notify('已从题库删除该题', 'info');
          }}
          onAskGemini={() =>
            askGemini({
              question: currentQuestion,
              userAnswer: submitted ? selected : undefined,
              includeAnswer: submitted || revealed,
              defaultPreset: 'explain',
            })
          }
          onGradeSRS={handleGrade}
          extraFooter={
            evalHint !== null ? (
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                建议：答错选 1，不确定选 2，清晰选 3，秒答选 4
              </span>
            ) : undefined
          }
        />
      </div>
    );
  }

  if (reviewing && queueIds.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="db-card space-y-4 p-8">
          <CheckCircle2 size={44} className="mx-auto" style={{ color: 'var(--success)' }} />
          <h2 className="text-lg font-bold">今日待复习已全部清空</h2>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            本轮共完成 {reviewedTodayInSession} 次记忆评估，遗忘曲线已自动更新下次复习日期，本轮复习记录已自动保存至「历史」。
          </p>
          <button
            type="button"
            onClick={() => {
              void clearActiveReviewSessionAsync();
              setReviewing(false);
            }}
            className="db-btn-primary px-5 py-2 text-xs"
          >
            返回复习概览
          </button>
        </div>
      </div>
    );
  }

  const maxForecast = Math.max(4, ...forecast.map((d) => d.count));

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-lg font-bold">间隔重复复习（SM-2 遗忘曲线）</h1>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          错题会自动加入今日复习队列；每次评分自动动态调整间隔天数（忘记 / 困难 / 良好 / 简单）
        </p>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="db-card p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            今日待复习
          </div>
          <div className="mt-2 font-mono-code text-3xl font-bold" style={{ color: 'var(--accent)' }}>
            {dueQuestionIds.length}
          </div>
        </div>
        <div className="db-card p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            已纳入复习计划
          </div>
          <div className="mt-2 font-mono-code text-3xl font-bold" style={{ color: 'var(--info)' }}>
            {enrolledCount}
          </div>
        </div>
        <div className="db-card p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            尚未加入的新题
          </div>
          <div className="mt-2 font-mono-code text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {questions.length - enrolledCount}
          </div>
        </div>
      </div>

      {/* Action Hero */}
      <div className="db-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="text-sm font-semibold">
            {dueQuestionIds.length > 0
              ? `现在有 ${dueQuestionIds.length} 道到期题目等待巩固`
              : '今日复习任务已完成，可批量添加新题目到复习计划'}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            支持先作答核对，或按 <kbd>Space</kbd> 直接显示答案，再按 <kbd>1</kbd>-<kbd>4</kbd> 快速评分
          </div>
        </div>
        <button
          type="button"
          disabled={dueQuestionIds.length === 0}
          onClick={startReview}
          className="db-btn-primary flex items-center gap-1.5 px-5 py-2.5 text-xs"
        >
          <Play size={14} /> 开始今日复习 ({dueQuestionIds.length})
        </button>
      </div>

      {/* 7-Day Forecast Bar Chart */}
      <div className="db-card p-5">
        <h3 className="mb-4 text-sm font-semibold">未来 7 天复习负荷预测</h3>
        <div className="grid grid-cols-7 gap-2">
          {forecast.map((day) => {
            const pct = Math.round((day.count / maxForecast) * 100);
            return (
              <div key={day.date} className="flex flex-col items-center gap-2">
                <span className="font-mono-code text-xs font-semibold" style={{ color: day.count > 0 ? (day.isToday ? 'var(--accent)' : 'var(--text-primary)') : 'var(--text-muted)' }}>
                  {day.count}
                </span>
                <div
                  className="flex h-28 w-full max-w-[44px] items-end rounded-md p-1"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  <div
                    className="w-full rounded-sm transition-all duration-300"
                    style={{
                      height: `${day.count > 0 ? Math.max(8, pct) : 0}%`,
                      background: day.isToday ? 'var(--accent)' : 'var(--info)',
                    }}
                  />
                </div>
                <span className="text-[11px]" style={{ color: day.isToday ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Batch Enroll New Cards */}
      <div className="db-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold">批量加入复习计划：</span>
          <select
            value={enrollSubject}
            onChange={(e) => setEnrollSubject(e.target.value)}
            className="db-input px-2.5 py-1.5 text-xs"
          >
            <option value="all">全部科目</option>
            {subjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <span style={{ color: 'var(--text-muted)' }}>
            可选新题 {unenrolledQuestions.length} 道
          </span>
        </div>
        <div className="flex items-center gap-2">
          {[10, 25].map((cnt) => (
            <button
              key={cnt}
              type="button"
              disabled={unenrolledQuestions.length === 0}
              onClick={async () => {
                const ids = unenrolledQuestions.slice(0, cnt).map((q) => q.id);
                const added = await enrollInSRS(ids);
                notify(`已将 ${added} 道新题加入今日复习计划`, 'success');
              }}
              className="db-btn-ghost flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <Plus size={13} /> 加入 {Math.min(cnt, unenrolledQuestions.length)} 题
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
