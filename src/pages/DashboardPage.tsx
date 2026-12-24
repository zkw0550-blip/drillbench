import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  Check,
  FileUp,
  Flame,
  PenLine,
  Play,
  SlidersHorizontal,
  Timer,
  Zap,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { computeStreak, computeWeaknessStats } from '../lib/scoring';
import {
  buildArchiveSectors,
  buildRecentArchiveMatrix,
  buildThirtyDayBars,
  formatStudyHours,
  type ArchiveSectorNode,
} from '../lib/rhineArchive';
import { formatDateTime, formatDurationHuman, formatRelativeTime } from '../lib/utils';
import { ActivityHeatmap } from '../components/charts/ActivityHeatmap';
import { DifficultyBreakdownCard, TrendChart } from '../components/charts/AnalyticsCharts';
import { RhineMobiusStage } from '../components/theme/RhineMobiusStage';
import { RhinePillarMatrix } from '../components/theme/RhinePillarMatrix';

const SegmentedDashBar: React.FC<{
  pct: number;
  count?: number;
  activeColor?: string;
  trackColor?: string;
}> = ({ pct, count = 6, activeColor = 'var(--rhine-lime)', trackColor = 'var(--border)' }) => {
  const clamped = Math.max(0, Math.min(100, pct));
  const lit = clamped <= 0 ? 0 : Math.min(count, Math.ceil((clamped / 100) * count));
  return (
    <div className="flex items-center gap-[3px]">
      {Array.from({ length: count }, (_, idx) => (
        <span
          key={idx}
          className="h-[4px] flex-1 transition-colors duration-200"
          style={{
            background: idx < lit ? activeColor : trackColor,
            minWidth: '8px',
          }}
        />
      ))}
    </div>
  );
};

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

  const [consoleView, setConsoleView] = useState<'archive' | 'analysis'>('archive');
  const [sectorFilter, setSectorFilter] = useState<'all' | 'incomplete'>('all');
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const [hoveredBarDate, setHoveredBarDate] = useState<string | null>(null);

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
    let totalStudySeconds = 0;
    for (const log of Object.values(dailyLogs)) {
      totalStudySeconds += log.studySeconds || 0;
    }
    const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
    const coveragePct = questions.length > 0 ? Math.round((attemptedQ / questions.length) * 100) : 0;
    const streak = computeStreak(dailyLogs);
    const weakness = computeWeaknessStats(questions, progressMap);
    return {
      totalQ: questions.length,
      attemptedQ,
      totalAttempts,
      totalStudySeconds,
      accuracy,
      coveragePct,
      streak,
      weakness,
    };
  }, [questions, progressMap, dailyLogs]);

  const allSectors = useMemo(
    () => buildArchiveSectors(questions, progressMap, 'all', 24),
    [questions, progressMap],
  );

  const sectors = useMemo(
    () => buildArchiveSectors(questions, progressMap, sectorFilter, 6),
    [questions, progressMap, sectorFilter],
  );

  const activeSector: ArchiveSectorNode | null = useMemo(() => {
    if (sectors.length === 0) return null;
    return sectors.find((s) => s.id === selectedSectorId) ?? sectors[0];
  }, [sectors, selectedSectorId]);

  const activeSectorRank = useMemo(() => {
    if (!activeSector) return { rank: 0, total: 0 };
    const ranked = allSectors
      .slice()
      .sort((a, b) => b.totalAttempts - a.totalAttempts || b.coveragePct - a.coveragePct);
    const idx = ranked.findIndex((s) => s.id === activeSector.id);
    return { rank: idx >= 0 ? idx + 1 : 1, total: ranked.length || 1 };
  }, [activeSector, allSectors]);

  const recentRows = useMemo(
    () => buildRecentArchiveMatrix(dailyLogs, settings.dailyGoal, 5),
    [dailyLogs, settings.dailyGoal],
  );

  const thirtyDayBars = useMemo(() => buildThirtyDayBars(dailyLogs), [dailyLogs]);
  const maxBarAttempts = useMemo(
    () => Math.max(1, ...thirtyDayBars.map((b) => b.attempts)),
    [thirtyDayBars],
  );
  const selectedBar = useMemo(() => {
    if (hoveredBarDate) {
      return thirtyDayBars.find((b) => b.date === hoveredBarDate) ?? null;
    }
    const latestActive = thirtyDayBars
      .slice()
      .reverse()
      .find((b) => b.attempts > 0);
    return latestActive ?? thirtyDayBars[thirtyDayBars.length - 1] ?? null;
  }, [hoveredBarDate, thirtyDayBars]);

  const studyHours = useMemo(
    () => formatStudyHours(summary.totalStudySeconds),
    [summary.totalStudySeconds],
  );

  const goalPct = Math.min(
    100,
    Math.round((todayActivity.attempts / Math.max(1, settings.dailyGoal)) * 100),
  );

  const weakTagsToShow = useMemo(
    () => summary.weakness.weakTags.slice(0, 6),
    [summary.weakness.weakTags],
  );

  const launchSector = (sector: ArchiveSectorNode, fast = false) => {
    launchSession({
      target: 'practice',
      questionIds: sector.questionIds,
      order: 'unattempted',
      autoStart: true,
      fastMode: fast ? true : undefined,
      label: sector.title,
    });
  };

  const completedSectorsCount = allSectors.filter((s) => s.completed).length;
  const coveredSectorsCount = allSectors.filter((s) => s.attemptedQuestions > 0).length;
  const coveredSharePct =
    allSectors.length > 0 ? Math.round((coveredSectorsCount / allSectors.length) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Top Telemetry Command Header (Rhine Terminal 2.0) */}
      <div className="db-card overflow-hidden">
        <div className="rhine-stripe" />
        <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between lg:px-5">
          {/* Left Brand & Module Title */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rhine-badge-dark">RHINE LAB</span>
              <span className="rhine-micro" style={{ color: 'var(--text-muted)' }}>
                PERSONAL TERMINAL / 01 · {settings.operatorId || 'LAB-01'}+
              </span>
              <span
                className="rhine-micro inline-flex items-center gap-1"
                style={{ color: 'var(--rhine-lime)' }}
              >
                <span
                  className="h-1.5 w-1.5 animate-pulse rounded-full"
                  style={{ background: 'var(--rhine-lime)' }}
                />
                ONLINE
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px] leading-none">
              {consoleView === 'archive' ? 'Study Archive' : 'Time Analysis'}
              <span className="rhine-dot-period">.</span>
            </h1>
          </div>

          {/* Center 3 Segmented KPI Strips */}
          <div className="grid grid-cols-3 gap-4 sm:gap-6 lg:min-w-[360px]">
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span style={{ color: 'var(--text-muted)' }}>今日目标</span>
                <span className="font-mono-code font-bold">
                  {todayActivity.attempts}
                  <span style={{ color: 'var(--text-muted)' }}>/{settings.dailyGoal}</span>
                </span>
              </div>
              <SegmentedDashBar pct={goalPct} count={6} activeColor="var(--rhine-lime)" />
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span style={{ color: 'var(--text-muted)' }}>题库覆盖</span>
                <span className="font-mono-code font-bold">
                  {summary.attemptedQ}
                  <span style={{ color: 'var(--text-muted)' }}>/{summary.totalQ}</span>
                </span>
              </div>
              <SegmentedDashBar pct={summary.coveragePct} count={6} activeColor="var(--ink-invert-bg)" />
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span style={{ color: 'var(--text-muted)' }}>综合正确</span>
                <span className="font-mono-code font-bold" style={{ color: summary.totalAttempts > 0 ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {summary.totalAttempts > 0 ? `${summary.accuracy}%` : '--'}
                </span>
              </div>
              <SegmentedDashBar
                pct={summary.totalAttempts > 0 ? summary.accuracy : 0}
                count={6}
                activeColor="var(--accent)"
              />
            </div>
          </div>

          {/* Right Mode Switch & Core Actions */}
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                className="flex overflow-hidden rounded-[2px] border"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setConsoleView('archive')}
                  className="px-2.5 py-1 font-mono-code text-[10px] font-bold tracking-wider transition-colors"
                  style={{
                    background: consoleView === 'archive' ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                    color: consoleView === 'archive' ? 'var(--ink-invert-fg)' : 'var(--text-secondary)',
                  }}
                >
                  01 ARCHIVE
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleView('analysis')}
                  className="px-2.5 py-1 font-mono-code text-[10px] font-bold tracking-wider transition-colors"
                  style={{
                    background: consoleView === 'analysis' ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                    color: consoleView === 'analysis' ? 'var(--ink-invert-fg)' : 'var(--text-secondary)',
                  }}
                >
                  02 ANALYSIS
                </button>
              </div>
              <button
                type="button"
                onClick={() => launchSession({ target: 'practice', order: 'unattempted', autoStart: true })}
                className="db-btn-primary flex items-center gap-1 px-3 py-1.5 text-xs"
              >
                <PenLine size={13} /> 开始刷题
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
                className="db-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <Zap size={13} /> 快刷
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveView('review')}
                className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <BrainCircuit size={12} /> 复习 ({dueQuestionIds.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveView('exam')}
                className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <Timer size={12} /> 模拟考
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <FileUp size={12} /> 导入
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* VIEW 01: Study Archive. (3-Column Spatial Bento HUD) */}
      {consoleView === 'archive' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[276px_1fr_296px]">
            {/* Left Sidebar: Numbered Sector Archive Cards */}
            <aside className="db-card flex flex-col overflow-hidden">
              <div
                className="grid grid-cols-2 border-b"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setSectorFilter('all')}
                  className="py-2 text-xs font-semibold transition-colors"
                  style={{
                    background: sectorFilter === 'all' ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                    color: sectorFilter === 'all' ? 'var(--ink-invert-fg)' : 'var(--text-secondary)',
                  }}
                >
                  全部扇区
                </button>
                <button
                  type="button"
                  onClick={() => setSectorFilter('incomplete')}
                  className="border-l py-2 text-xs font-semibold transition-colors"
                  style={{
                    borderColor: 'var(--border)',
                    background: sectorFilter === 'incomplete' ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                    color: sectorFilter === 'incomplete' ? 'var(--ink-invert-fg)' : 'var(--text-secondary)',
                  }}
                >
                  待攻克
                </button>
              </div>

              <div
                className="flex items-center justify-between border-b px-3 py-2"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <span className="text-[11px] font-semibold">题库档案</span>
                <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  NODES // {String(sectors.length).padStart(2, '0')} ACTIVE
                </span>
              </div>

              <div className="flex-1 space-y-1.5 p-2">
                {sectors.length === 0 ? (
                  <div className="px-2 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {sectorFilter === 'incomplete' ? '当前所有扇区均已攻克！' : '暂无题库扇区，请先导入题目。'}
                  </div>
                ) : (
                  sectors.map((sec) => {
                    const isSelected = activeSector?.id === sec.id;
                    return (
                      <div
                        key={sec.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedSectorId(sec.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedSectorId(sec.id);
                          }
                        }}
                        className="group relative flex cursor-pointer items-center gap-2.5 rounded-[1px] border px-2.5 py-2 transition-colors"
                        style={{
                          borderColor: isSelected ? 'var(--ink-invert-bg)' : 'var(--border-subtle)',
                          borderLeftWidth: '3px',
                          borderLeftColor: isSelected
                            ? 'var(--rhine-lime)'
                            : sec.wrongBookCount > 0
                              ? 'var(--accent)'
                              : sec.completed
                                ? 'var(--rhine-lime)'
                                : 'var(--border)',
                          background: isSelected ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                          color: isSelected ? 'var(--ink-invert-fg)' : 'var(--text-primary)',
                        }}
                      >
                        <span
                          className="font-mono-code text-lg font-light leading-none"
                          style={{
                            color: isSelected ? 'var(--rhine-lime)' : 'var(--text-muted)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {sec.indexLabel}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold">{sec.title}</div>
                          <div
                            className="mt-0.5 flex items-center gap-1.5 font-mono-code text-[10px]"
                            style={{ color: isSelected ? 'rgba(250,249,245,0.68)' : 'var(--text-muted)' }}
                          >
                            <span>
                              {sec.attemptedQuestions}/{sec.totalQuestions}
                            </span>
                            {sec.accuracy >= 0 && <span>· {sec.accuracy}%</span>}
                            {sec.wrongBookCount > 0 && (
                              <span style={{ color: 'var(--accent)' }}>· 错{sec.wrongBookCount}</span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            launchSector(sec);
                          }}
                          className="flex shrink-0 items-center gap-1 rounded-[1px] border px-2 py-1 text-[10px] font-semibold transition-opacity hover:opacity-90"
                          style={{
                            borderColor: sec.completed ? 'var(--rhine-lime)' : isSelected ? 'rgba(250,249,245,0.35)' : 'var(--border)',
                            background: sec.completed
                              ? 'var(--rhine-lime)'
                              : isSelected
                                ? 'var(--accent)'
                                : 'var(--bg-elevated)',
                            color: sec.completed
                              ? '#141618'
                              : isSelected
                                ? '#fff'
                                : 'var(--text-primary)',
                          }}
                          title={`开始刷「${sec.title}」`}
                        >
                          {sec.completed ? (
                            <>
                              <Check size={10} /> 已完成
                            </>
                          ) : (
                            <>
                              <Play size={9} /> 刷题
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Pinned Bottom Utility Pair */}
              <div
                className="grid grid-cols-2 gap-1.5 border-t p-2"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => setThemeConsoleOpen(true)}
                  className="flex items-center justify-center gap-1 rounded-[1px] py-1.5 text-[11px] font-semibold transition-opacity hover:opacity-90"
                  style={{ background: 'var(--ink-invert-bg)', color: 'var(--ink-invert-fg)' }}
                >
                  <SlidersHorizontal size={11} /> 主题设置
                </button>
                <button
                  type="button"
                  onClick={replayBootSplash}
                  className="flex items-center justify-center gap-1 rounded-[1px] border py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--accent-soft)]"
                  style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                >
                  <Play size={11} /> 重放动画
                </button>
              </div>
              <div
                className="px-3 pb-2 text-center font-mono-code text-[9px]"
                style={{ color: 'var(--text-muted)', background: 'var(--bg-elevated)' }}
              >
                LOCAL-DB // AUTO-SAVE ENABLED
              </div>
            </aside>

            {/* Center 3D Möbius Sculpture Stage */}
            <section className="db-card relative flex min-h-[340px] flex-col overflow-hidden sm:min-h-[420px]">
              <div
                className="flex items-center justify-between border-b px-4 py-2"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  03 / MOBIUS · 240 — INTERACTIVE STAGE
                </span>
                <span className="font-mono-code text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  {activeSector ? `${activeSector.code} · ${activeSector.title}` : 'READY'}
                </span>
              </div>
              <div className="relative flex-1">
                <RhineMobiusStage
                  variant="dashboard"
                  theme={settings.theme}
                  sectors={sectors}
                  selectedId={activeSector?.id ?? null}
                  onSelectSector={(sec) => setSelectedSectorId(sec.id)}
                  onStartPrimary={() => {
                    if (activeSector) launchSector(activeSector);
                    else launchSession({ target: 'practice', order: 'unattempted', autoStart: true });
                  }}
                  onToggleAnalysis={() => setConsoleView('analysis')}
                />
              </div>
            </section>

            {/* Right Sidebar: 2×3 Circular Trackers + 5-Day Matrix */}
            <aside className="flex flex-col gap-3">
              {/* 2×3 Circular Sector Gauges */}
              <div className="db-card overflow-hidden">
                <div
                  className="flex items-center justify-between px-3 py-2"
                  style={{ background: 'var(--ink-invert-bg)', color: 'var(--ink-invert-fg)' }}
                >
                  <span className="text-xs font-semibold">专项追踪</span>
                  <span className="rhine-micro text-[9px] opacity-75">
                    {completedSectorsCount}/{allSectors.length || 0} 完成
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 p-3">
                  {sectors.slice(0, 6).map((sec) => {
                    const isSelected = sec.id === activeSector?.id;
                    const r = 19;
                    const circ = 2 * Math.PI * r;
                    const covDash = (sec.coveragePct / 100) * circ;
                    const accDash = sec.accuracy >= 0 ? (sec.accuracy / 100) * (2 * Math.PI * 13) : 0;
                    return (
                      <button
                        key={`ring-${sec.id}`}
                        type="button"
                        onClick={() => setSelectedSectorId(sec.id)}
                        onDoubleClick={() => launchSector(sec)}
                        className="flex flex-col items-center gap-1 rounded-[2px] border p-1.5 text-center transition-colors hover:bg-[var(--bg-hover)]"
                        style={{
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                          background: isSelected ? 'var(--accent-soft)' : 'transparent',
                        }}
                        title={`${sec.title}：已刷 ${sec.attemptedQuestions}/${sec.totalQuestions}（双击直接刷题）`}
                      >
                        <div className="relative h-12 w-12">
                          <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
                            <circle cx="24" cy="24" r={r} fill="none" stroke="var(--border)" strokeWidth="2.5" />
                            <circle
                              cx="24"
                              cy="24"
                              r={r}
                              fill="none"
                              stroke="var(--rhine-lime)"
                              strokeWidth="2.8"
                              strokeDasharray={`${covDash} ${circ}`}
                            />
                            <circle cx="24" cy="24" r="13" fill="none" stroke="var(--border-subtle)" strokeWidth="2" />
                            <circle
                              cx="24"
                              cy="24"
                              r="13"
                              fill="none"
                              stroke="var(--accent)"
                              strokeWidth="2.2"
                              strokeDasharray={`${accDash} ${2 * Math.PI * 13}`}
                            />
                          </svg>
                          <span className="absolute inset-0 flex items-center justify-center font-mono-code text-[9px] font-bold">
                            {sec.indexLabel}
                          </span>
                        </div>
                        <span className="w-full truncate text-[10px] font-medium">
                          {sec.title.replace(/^第[0-9零一二三四五六七八九十]+章\s*/, '')}
                        </span>
                        <span className="font-mono-code text-[9px]" style={{ color: sec.wrongBookCount > 0 ? 'var(--accent)' : 'var(--text-muted)' }}>
                          {sec.attemptedQuestions}/{sec.totalQuestions}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recent 5-Day Archive Matrix */}
              <div className="db-card overflow-hidden">
                <div
                  className="flex items-center justify-between px-3 py-2"
                  style={{ background: 'var(--ink-invert-bg)', color: 'var(--ink-invert-fg)' }}
                >
                  <span className="text-xs font-semibold">近五日归档</span>
                  <span className="rhine-micro text-[9px] opacity-75">STREAK {summary.streak.current}D</span>
                </div>
                <div className="space-y-2 p-3">
                  <div className="grid grid-cols-5 gap-1.5 text-center">
                    {recentRows.map((row) => (
                      <div key={row.date} className="flex flex-col items-center gap-1">
                        <div
                          className="flex h-7 w-7 items-center justify-center rounded-[1px] border font-mono-code text-[10px] font-bold"
                          style={{
                            borderColor: row.goalMet
                              ? 'var(--rhine-lime)'
                              : row.active
                                ? 'var(--ink-invert-bg)'
                                : 'var(--border)',
                            background: row.goalMet
                              ? 'var(--rhine-lime)'
                              : row.active
                                ? 'var(--ink-invert-bg)'
                                : 'var(--bg-elevated)',
                            color: row.goalMet
                              ? '#141618'
                              : row.active
                                ? 'var(--ink-invert-fg)'
                                : 'var(--text-muted)',
                          }}
                          title={`${row.date}：作答 ${row.attempts} 次，正确率 ${row.accuracy}%`}
                        >
                          {row.active ? <Check size={12} /> : '·'}
                        </div>
                        <span className="font-mono-code text-[9px]" style={{ color: 'var(--text-muted)' }}>
                          {row.shortDate}
                        </span>
                        <span className="font-mono-code text-[9px] font-semibold">
                          {row.attempts}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Quick Task Queue Counters */}
                  <div
                    className="grid grid-cols-3 gap-1.5 border-t pt-2.5 text-center"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveView('review')}
                      className="rounded-[2px] border py-1.5 transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <div className="font-mono-code text-sm font-bold" style={{ color: 'var(--accent)' }}>
                        {dueQuestionIds.length}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>待复习</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('wrong')}
                      className="rounded-[2px] border py-1.5 transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <div className="font-mono-code text-sm font-bold" style={{ color: 'var(--hard)' }}>
                        {wrongCount}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>错题本</div>
                    </button>
                    <div
                      className="rounded-[2px] border py-1.5"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <div className="flex items-center justify-center gap-0.5 font-mono-code text-sm font-bold" style={{ color: 'var(--rhine-lime)' }}>
                        <Flame size={12} /> {summary.streak.longest}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>最长连击</div>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>

          {/* Bottom Terminal Log Bar */}
          <div className="db-card flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rhine-badge-dark">ALL</span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  历史记录 // 每次刷题自动保存，除非手动删除。
                </span>
              </div>
              <div className="space-y-0.5 font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {records.length === 0 ? (
                  <div>[STANDBY] 尚未产生会话日志，开始刷题后自动归档。</div>
                ) : (
                  records.slice(0, 2).map((rec) => {
                    const pct =
                      rec.answeredCount > 0
                        ? Math.round((rec.correctCount / rec.answeredCount) * 100)
                        : 0;
                    return (
                      <div key={rec.id} className="truncate">
                        [{formatDateTime(rec.finishedAt).slice(5)}] {rec.mode.toUpperCase()} · {rec.title} — 对 {rec.correctCount}/{rec.answeredCount} ({pct}%)
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveView('history')}
                className="font-mono-code font-semibold hover:text-[var(--accent)]"
                style={{ color: 'var(--text-primary)' }}
              >
                全部历史 +
              </button>
              <span className="rhine-micro hidden text-[9px] md:inline" style={{ color: 'var(--text-muted)' }}>
                已保存 · POWERED BY RHINE LAB
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW 02: Time Analysis. (Matte Obsidian 3D Pillar Stage) */
        <section
          className="relative overflow-hidden rounded-[2px] border"
          style={{
            background: '#0d0f12',
            borderColor: '#272c33',
            color: '#efebe2',
          }}
        >
          <div className="rhine-stripe" />

          {/* Top centered giant tabular duration readout */}
          <div className="flex flex-col items-center gap-1 px-5 pt-6 pb-2 text-center">
            <div className="rhine-micro text-[10px]" style={{ color: '#9fa6b0' }}>
              累计研习时长 · {summary.totalAttempts} 次作答 · 连续打卡 {summary.streak.current} 天
            </div>
            <div className="font-mono-code text-4xl font-light tracking-tight sm:text-6xl" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {studyHours.value}
              <span className="ml-1 text-2xl font-semibold sm:text-3xl" style={{ color: 'var(--accent)' }}>
                {studyHours.unit}
              </span>
            </div>
            <div className="font-mono-code text-[11px]" style={{ color: '#707882' }}>
              {studyHours.breakdown}
            </div>
          </div>

          {/* 3-Column Dark Isometric Stage */}
          <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[200px_1fr_310px] lg:p-6">
            {/* Left Flanking Breakdown */}
            <div className="space-y-3 border-t pt-3 lg:border-t-0 lg:border-r lg:pt-0 lg:pr-4" style={{ borderColor: '#232830' }}>
              <div>
                <div className="rhine-micro text-[9px]" style={{ color: '#707882' }}>
                  COVERED // 已覆盖扇区
                </div>
                <div className="mt-1 font-mono-code text-xl font-semibold">
                  {coveredSectorsCount}
                  <span className="ml-1 text-xs" style={{ color: '#707882' }}>
                    / {allSectors.length}
                  </span>
                </div>
                <div className="mt-1.5">
                  <SegmentedDashBar pct={coveredSharePct} count={8} activeColor="#efebe2" trackColor="#232830" />
                </div>
                <div className="mt-1 font-mono-code text-[10px]" style={{ color: '#9fa6b0' }}>
                  占全部扇区 {coveredSharePct}%
                </div>
              </div>

              <div className="space-y-1.5 border-t pt-3" style={{ borderColor: '#232830' }}>
                {allSectors.slice(0, 4).map((sec) => (
                  <button
                    key={`dark-l-${sec.id}`}
                    type="button"
                    onClick={() => setSelectedSectorId(sec.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-[1px] px-2 py-1 text-left text-[11px] transition-colors hover:bg-[#1a1f26]"
                    style={{
                      color: activeSector?.id === sec.id ? '#f07436' : '#c6ccd4',
                    }}
                  >
                    <span className="truncate">{sec.title}</span>
                    <span className="shrink-0 font-mono-code text-[10px]">{sec.coveragePct}%</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Center 3D Isometric Dark Metal Pillars */}
            <div className="relative min-h-[260px] sm:min-h-[320px]">
              <RhinePillarMatrix
                sectors={sectors}
                selectedId={activeSector?.id ?? null}
                onSelectSector={(sec) => setSelectedSectorId(sec.id)}
              />
            </div>

            {/* Right Telemetry Inspector Panel */}
            <div
              className="flex flex-col justify-between space-y-4 rounded-[2px] border p-4"
              style={{ borderColor: '#2a2f37', background: '#14171b' }}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 border-b pb-2.5" style={{ borderColor: '#242932' }}>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: '#707882' }}>
                      TITLE // 档案标题
                    </div>
                    <div className="mt-1 text-sm font-semibold">
                      {activeSector?.title ?? '全部题库'}
                    </div>
                  </div>
                  <span className="inline-block h-3.5 w-3.5 shrink-0" style={{ background: 'var(--accent)' }} />
                </div>

                <div className="grid grid-cols-2 gap-3 font-mono-code text-xs">
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: '#707882' }}>
                      COVERAGE // 覆盖率
                    </div>
                    <div className="mt-1 text-base font-bold">
                      {activeSector ? `${activeSector.coveragePct}%` : `${summary.coveragePct}%`}
                    </div>
                  </div>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: '#707882' }}>
                      SECTOR_RANK // 排名
                    </div>
                    <div className="mt-1 text-base font-bold">
                      #{String(activeSectorRank.rank).padStart(2, '0')} / {String(activeSectorRank.total).padStart(2, '0')}
                    </div>
                  </div>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: '#707882' }}>
                      ACCURACY // 正确率
                    </div>
                    <div className="mt-1 font-bold" style={{ color: 'var(--rhine-lime)' }}>
                      {activeSector && activeSector.accuracy >= 0 ? `${activeSector.accuracy}%` : '--'}
                    </div>
                  </div>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: '#707882' }}>
                      WRONG // 错题数
                    </div>
                    <div className="mt-1 font-bold" style={{ color: 'var(--accent)' }}>
                      {activeSector ? activeSector.wrongBookCount : wrongCount} 题
                    </div>
                  </div>
                </div>

                {/* Clickable 30-Day Mini Bar Histogram */}
                <div className="space-y-1.5 border-t pt-3" style={{ borderColor: '#242932' }}>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="rhine-micro text-[9px]" style={{ color: '#9fa6b0' }}>
                      近 30 日
                    </span>
                    <span className="font-mono-code" style={{ color: 'var(--accent)' }}>
                      {selectedBar ? `${selectedBar.date} / ${selectedBar.attempts} 题` : '--'}
                    </span>
                  </div>
                  <div className="flex h-12 items-end gap-[2px]">
                    {thirtyDayBars.map((bar) => {
                      const isSel = selectedBar?.date === bar.date;
                      const hPct =
                        bar.attempts > 0 ? Math.max(12, Math.round((bar.attempts / maxBarAttempts) * 100)) : 5;
                      return (
                        <button
                          key={bar.date}
                          type="button"
                          onMouseEnter={() => setHoveredBarDate(bar.date)}
                          onClick={() => setHoveredBarDate(bar.date)}
                          className="flex-1 transition-all"
                          style={{
                            height: `${hPct}%`,
                            background: isSel
                              ? 'var(--accent)'
                              : bar.attempts > 0
                                ? '#efebe2'
                                : '#242932',
                          }}
                          title={`${bar.date}：${bar.attempts} 题 · ${bar.minutes} 分钟`}
                          aria-label={`${bar.date} 刷题 ${bar.attempts} 题`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex justify-between font-mono-code text-[9px]" style={{ color: '#707882' }}>
                    <span>30D AGO</span>
                    <span>TODAY</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConsoleView('archive')}
                  className="rounded-[1px] border py-1.5 font-mono-code text-[11px] font-semibold transition-colors hover:bg-[#1f242c]"
                  style={{ borderColor: '#353c47', color: '#efebe2' }}
                >
                  返回 / ARCHIVE
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeSector) launchSector(activeSector);
                    else launchSession({ target: 'practice', order: 'unattempted', autoStart: true });
                  }}
                  className="rounded-[1px] py-1.5 font-mono-code text-[11px] font-bold transition-opacity hover:opacity-90"
                  style={{ background: '#efebe2', color: '#141618' }}
                >
                  刷题 / DRILL
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Detailed Analytics Below Both Views */}
      <ActivityHeatmap dailyLogs={dailyLogs} weeks={26} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendChart dailyLogs={dailyLogs} />
        </div>
        <DifficultyBreakdownCard stats={summary.weakness.difficultyStats} />
      </div>

      {/* Bottom: Weak Tags & Recent History */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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
                      : 'var(--rhine-lime)';
                return (
                  <div
                    key={tag.name}
                    className="flex items-center gap-3 rounded-[2px] border px-3 py-2.5"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium">#{tag.name}</span>
                        <span className="shrink-0 font-mono-code text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {attempted ? `${tag.accuracy}% (${tag.attemptedQuestions}/${tag.totalQuestions})` : `未刷 (0/${tag.totalQuestions})`}
                        </span>
                      </div>
                      <SegmentedDashBar pct={attempted ? tag.accuracy : 0} count={10} activeColor={barColor} />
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
              完成一次刷题、间隔复习或模拟考试后，记录会自动永久保存在这里供回看。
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
                    className="flex w-full items-center justify-between gap-3 rounded-[2px] border px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded-[1px] px-1.5 py-0.5 text-[10px] font-semibold"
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
                        <div className="text-xs font-bold" style={{ color: pct >= 70 ? 'var(--rhine-lime)' : 'var(--hard)' }}>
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

      {/* Silent icon reference to keep AlertTriangle available if needed */}
      {wrongCount > 0 && (
        <div className="flex items-center justify-end gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <AlertTriangle size={12} style={{ color: 'var(--accent)' }} />
          <span>
            当前错题本待攻克 <strong className="font-mono-code" style={{ color: 'var(--accent)' }}>{wrongCount}</strong> 题
          </span>
          <button
            type="button"
            onClick={() => setActiveView('wrong')}
            className="font-semibold underline hover:text-[var(--accent)]"
          >
            前往清理
          </button>
        </div>
      )}
    </div>
  );
};
