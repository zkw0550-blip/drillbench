import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  FileUp,
  Flame,
  PenLine,
  Play,
  SlidersHorizontal,
  Target,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { computeStreak, computeWeaknessStats } from '../lib/scoring';
import { formatDurationHuman, formatRelativeTime } from '../lib/utils';
import { ActivityHeatmap } from '../components/charts/ActivityHeatmap';
import { DifficultyBreakdownCard, TrendChart } from '../components/charts/AnalyticsCharts';

export const DashboardPage: React.FC = () => {
  const {
    questions,
    progressMap,
    dailyLogs,
    records,
    settings,
    dueQuestionIds,
    wrongCount,
    todayActivity,
    setActiveView,
    setImportOpen,
    setThemeConsoleOpen,
    replayBootSplash,
    launchSession,
  } = useApp();

  const summary = useMemo(() => {
    let attemptedQ = 0;
    let totalAttempts = 0;
    let totalCorrect = 0;
    for (const q of questions) {
      const p = progressMap[q.id];
      if (p && p.attempts > 0) {
        attemptedQ += 1;
        totalAttempts += p.attempts;
        totalCorrect += p.correctCount;
      }
    }
    const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
    const streak = computeStreak(dailyLogs);
    const weakness = computeWeaknessStats(questions, progressMap);
    return {
      totalQ: questions.length,
      attemptedQ,
      totalAttempts,
      accuracy,
      streak,
      weakness,
    };
  }, [questions, progressMap, dailyLogs]);

  const goalPct = Math.min(
    100,
    Math.round((todayActivity.attempts / Math.max(1, settings.dailyGoal)) * 100),
  );

  const weakTagsToShow = useMemo(
    () => summary.weakness.weakTags.slice(0, 6),
    [summary.weakness.weakTags],
  );

  return (
    <div className="space-y-5">
      {/* Hero / Rhine Lab Research Terminal Banner */}
      <div
        className="db-card overflow-hidden"
        style={{
          background:
            'linear-gradient(125deg, var(--bg-surface) 0%, var(--bg-elevated) 100%)',
        }}
      >
        <div className="rhine-stripe" />
        <div className="relative flex flex-col justify-between gap-5 p-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3 pb-0.5">
              <span className="rhine-micro inline-flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
                ACCESS LEVEL: 03 INTERNAL // {settings.operatorId || 'LAB-01'}+
              </span>
              <span
                className="rhine-micro inline-flex items-center gap-1.5"
                style={{ color: 'var(--easy)' }}
              >
                <span
                  className="h-1.5 w-1.5 animate-pulse rounded-full"
                  style={{ background: 'var(--easy)' }}
                />
                LOCAL-DB ONLINE
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono-code text-sm font-bold tracking-[0.14em]" style={{ color: 'var(--text-secondary)' }}>
                WELCOME TO
              </span>
              <h1
                className="inline-block px-2.5 py-0.5 font-mono-code text-xl font-bold tracking-[0.1em] sm:text-2xl"
                style={{
                  background: 'var(--ink-invert-bg)',
                  color: 'var(--ink-invert-fg)',
                }}
              >
                DRILLBENCH
              </h1>
              <span className="rhine-micro" style={{ color: 'var(--text-muted)' }}>
                {settings.welcomeSubtitle || 'INTERNAL TERMINAL'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span className="font-mono-code">
                OPERATOR: <strong style={{ color: 'var(--text-secondary)' }}>{settings.operatorName || 'RESEARCHER'}</strong>
              </span>
              <svg width="68" height="10" viewBox="0 0 68 10" aria-hidden="true" className="opacity-55">
                {[0, 4, 7, 12, 15, 21, 24, 29, 34, 38, 43, 47, 52, 56, 61, 65].map((x, idx) => (
                  <rect
                    key={x}
                    x={x}
                    y={0}
                    width={idx % 3 === 0 ? 2.4 : 1.2}
                    height={10}
                    fill="var(--text-primary)"
                  />
                ))}
              </svg>
            </div>

            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              今日已完成{' '}
              <strong className="font-mono-code" style={{ color: 'var(--text-primary)' }}>
                {todayActivity.attempts}
              </strong>{' '}
              / {settings.dailyGoal} 题（学习 {formatDurationHuman(todayActivity.studySeconds)}）
              {dueQuestionIds.length > 0 && ` · 有 ${dueQuestionIds.length} 道待间隔复习`}
            </p>
            <div className="flex max-w-md items-center gap-2.5 pt-0.5">
              <div className="h-2 flex-1 overflow-hidden rounded-[2px]" style={{ background: 'var(--border)' }}>
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${goalPct}%`,
                    background: goalPct >= 100 ? 'var(--success)' : 'var(--accent)',
                  }}
                />
              </div>
              <span
                className="font-mono-code text-xs font-semibold"
                style={{ color: goalPct >= 100 ? 'var(--success)' : 'var(--accent)' }}
              >
                {goalPct}%
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => launchSession({ target: 'practice', order: 'unattempted', autoStart: true })}
                className="db-btn-primary flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <PenLine size={14} /> 开始刷题
              </button>
              <button
                type="button"
                onClick={() =>
                  launchSession({
                    target: 'practice',
                    order: 'unattempted',
                    autoStart: true,
                    fastMode: true,
                    label: '极速快刷',
                  })
                }
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <Zap size={14} /> 快刷模式
              </button>
              <button
                type="button"
                onClick={() => setActiveView('review')}
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <BrainCircuit size={14} /> 今日复习 ({dueQuestionIds.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveView('exam')}
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Timer size={14} /> 模拟考试
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <FileUp size={14} /> 导入 PDF
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={replayBootSplash}
                className="flex items-center gap-1 rounded-[2px] px-2 py-1 font-mono-code text-[10px] font-semibold tracking-wider transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <Play size={11} /> 重放启动动画
              </button>
              <button
                type="button"
                onClick={() => setThemeConsoleOpen(true)}
                className="flex items-center gap-1 rounded-[2px] px-2 py-1 font-mono-code text-[10px] font-semibold tracking-wider transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--accent)' }}
              >
                <SlidersHorizontal size={11} /> 主题控制台
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="db-card p-4">
          <div className="rhine-micro mb-1" style={{ color: 'var(--text-muted)' }}>01 // COVERAGE</div>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span>题库覆盖进度</span>
            <Target size={15} style={{ color: 'var(--info)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono-code text-2xl font-bold">{summary.attemptedQ}</span>
            <span className="font-mono-code text-xs" style={{ color: 'var(--text-muted)' }}>
              / {summary.totalQ} 题
            </span>
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            累计作答 {summary.totalAttempts} 次
          </div>
        </div>

        <div className="db-card p-4">
          <div className="rhine-micro mb-1" style={{ color: 'var(--text-muted)' }}>02 // ACCURACY</div>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span>综合正确率</span>
            <TrendingUp size={15} style={{ color: 'var(--success)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-mono-code text-2xl font-bold" style={{ color: summary.accuracy >= 80 ? 'var(--success)' : summary.accuracy >= 60 ? 'var(--medium)' : 'var(--text-primary)' }}>
              {summary.totalAttempts > 0 ? `${summary.accuracy}%` : '--'}
            </span>
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            今日正确率{' '}
            {todayActivity.attempts > 0
              ? `${Math.round((todayActivity.correct / todayActivity.attempts) * 100)}%`
              : '--'}
          </div>
        </div>

        <div className="db-card p-4">
          <div className="rhine-micro mb-1" style={{ color: 'var(--text-muted)' }}>04 // STREAK</div>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span>连续打卡</span>
            <Flame size={15} style={{ color: 'var(--accent)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono-code text-2xl font-bold" style={{ color: 'var(--accent)' }}>
              {summary.streak.current}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>天</span>
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            历史最长 {summary.streak.longest} 天
          </div>
        </div>

        <div className="db-card p-4">
          <div className="rhine-micro mb-1" style={{ color: 'var(--text-muted)' }}>03 // WRONG LOG</div>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span>待攻克任务</span>
            <AlertTriangle size={15} style={{ color: 'var(--hard)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <button
              type="button"
              onClick={() => setActiveView('review')}
              className="text-left hover:opacity-80"
            >
              <span className="font-mono-code text-2xl font-bold" style={{ color: 'var(--accent)' }}>
                {dueQuestionIds.length}
              </span>
              <span className="ml-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>复习</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('wrong')}
              className="text-left hover:opacity-80"
            >
              <span className="font-mono-code text-2xl font-bold" style={{ color: 'var(--hard)' }}>
                {wrongCount}
              </span>
              <span className="ml-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>错题</span>
            </button>
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            点击数字直达对应队列
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <ActivityHeatmap dailyLogs={dailyLogs} weeks={26} />

      {/* Trend & Difficulty Donut */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendChart dailyLogs={dailyLogs} />
        </div>
        <DifficultyBreakdownCard stats={summary.weakness.difficultyStats} />
      </div>

      {/* Bottom: Weak Tags & Recent History */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Weak Knowledge Points */}
        <div className="db-card p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">薄弱知识点攻克榜</h3>
            <button
              type="button"
              onClick={() => setActiveView('bank')}
              className="flex items-center gap-1 text-xs hover:underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              查看全部题库 <ArrowRight size={12} />
            </button>
          </div>
          {weakTagsToShow.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              暂无标签统计，导入带标签的题目或开始刷题后自动生成分析。
            </div>
          ) : (
            <div className="space-y-2.5">
              {weakTagsToShow.map((tag) => {
                const attempted = tag.accuracy >= 0;
                const barColor = !attempted
                  ? 'var(--border)'
                  : tag.accuracy < 60
                    ? 'var(--hard)'
                    : tag.accuracy < 80
                      ? 'var(--medium)'
                      : 'var(--success)';
                return (
                  <div
                    key={tag.name}
                    className="flex items-center gap-3 rounded-lg border px-3 py-2.5"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium">#{tag.name}</span>
                        <span className="shrink-0 font-mono-code text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {attempted ? `${tag.accuracy}% (${tag.attemptedQuestions}/${tag.totalQuestions})` : `未刷 (0/${tag.totalQuestions})`}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--bg-surface)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${attempted ? Math.max(4, tag.accuracy) : 0}%`,
                            background: barColor,
                          }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        launchSession({
                          target: 'practice',
                          tag: tag.name,
                          autoStart: true,
                          label: `标签专项：${tag.name}`,
                        })
                      }
                      className="db-btn-ghost shrink-0 px-2.5 py-1 text-[11px]"
                    >
                      立即攻克
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Records */}
        <div className="db-card p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">最近练习与答卷记录</h3>
            <button
              type="button"
              onClick={() => setActiveView('history')}
              className="flex items-center gap-1 text-xs hover:underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              全部历史 <ArrowRight size={12} />
            </button>
          </div>
          {records.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              完成一次刷题或模拟考试后，记录会自动保存在这里供回看。
            </div>
          ) : (
            <div className="space-y-2">
              {records.slice(0, 6).map((rec) => {
                const pct =
                  rec.answeredCount > 0
                    ? Math.round((rec.correctCount / rec.answeredCount) * 100)
                    : 0;
                const modeLabel =
                  rec.mode === 'exam'
                    ? '模拟考'
                    : rec.mode === 'review'
                      ? '间隔复习'
                      : rec.mode === 'wrong'
                        ? '错题重刷'
                        : '刷题';
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setActiveView('history')}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            background: rec.mode === 'exam' ? 'var(--accent-soft)' : 'var(--info-soft)',
                            color: rec.mode === 'exam' ? 'var(--accent)' : 'var(--info)',
                          }}
                        >
                          {modeLabel}
                        </span>
                        <span className="truncate text-xs font-medium">{rec.title}</span>
                      </div>
                      <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {formatRelativeTime(rec.finishedAt)} · 用时 {formatDurationHuman(rec.durationSec)}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono-code">
                      {rec.mode === 'exam' && rec.maxScore !== undefined ? (
                        <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                          {rec.score}/{rec.maxScore}分
                        </div>
                      ) : (
                        <div className="text-xs font-bold" style={{ color: pct >= 70 ? 'var(--success)' : 'var(--hard)' }}>
                          {pct}%
                        </div>
                      )}
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {rec.correctCount}/{rec.totalQuestions}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
