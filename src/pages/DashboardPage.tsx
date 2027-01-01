import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  Check,
  ChevronRight,
  FileUp,
  Flame,
  PenLine,
  Play,
  SlidersHorizontal,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { computeChapterMastery, computeStreak, computeWeaknessStats, getWeakChapterQuestionIds } from '../lib/scoring';
import {
  buildArchiveSectors,
  buildMatrixBreakdown,
  buildRecentArchiveMatrix,
  buildThirtyDayBars,
  formatStudyHours,
  type ArchiveSectorNode,
  type MatrixBreakdownMode,
  type MatrixSlice,
} from '../lib/rhineArchive';
import { formatDateTime } from '../lib/utils';
import { Modal } from '../components/common/Modal';
import { RhineMobiusStage } from '../components/theme/RhineMobiusStage';

const ActivityHeatmap = React.lazy(() =>
  import('../components/charts/ActivityHeatmap').then((m) => ({ default: m.ActivityHeatmap })),
);
const ChapterMasteryRadar = React.lazy(() =>
  import('../components/charts/ChapterMasteryRadar').then((m) => ({ default: m.ChapterMasteryRadar })),
);
const DifficultyBreakdownCard = React.lazy(() =>
  import('../components/charts/AnalyticsCharts').then((m) => ({ default: m.DifficultyBreakdownCard })),
);
const TrendChart = React.lazy(() =>
  import('../components/charts/AnalyticsCharts').then((m) => ({ default: m.TrendChart })),
);
const RhineDnaHelixStage = React.lazy(() =>
  import('../components/theme/RhineDnaHelixStage').then((m) => ({ default: m.RhineDnaHelixStage })),
);
const RhinePillarMatrix = React.lazy(() =>
  import('../components/theme/RhinePillarMatrix').then((m) => ({ default: m.RhinePillarMatrix })),
);

type DashboardAct = 'archive' | 'matrix' | 'analysis';
type EntryDrillMode = 'sequential' | 'fast' | 'unattempted' | 'wrong';

const MATRIX_MODES: Array<{ id: MatrixBreakdownMode; label: string }> = [
  { id: 'chapter', label: '按章节' },
  { id: 'difficulty', label: '按难度' },
  { id: 'type', label: '按题型' },
  { id: 'wrong', label: '按错题' },
];

const ENTRY_MODES: Array<{ id: EntryDrillMode; code: string; label: string }> = [
  { id: 'sequential', code: 'A', label: '顺序刷题' },
  { id: 'fast', code: 'B', label: '极速快刷' },
  { id: 'unattempted', code: 'C', label: '仅未做题' },
  { id: 'wrong', code: 'D', label: '仅错题本' },
];

const RADIAL_TICKS_96 = Array.from({ length: 96 }, (_, i) => i * 3.75);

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
          style={{ background: idx < lit ? activeColor : trackColor, minWidth: '6px' }}
        />
      ))}
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    dailyLogs,
    records,
    settings,
    dueQuestionIds,
    wrongCount,
    todayActivity,
    setActiveView,
    setImportOpen,
    setThemeConsoleOpen,
    launchSession,
    importOpen,
    searchOpen,
    shortcutsOpen,
    settingsOpen,
    editorOpen,
    geminiContext,
    themeConsoleOpen,
  } = useApp();

  const [act, setAct] = useState<DashboardAct>('archive');
  const [dashboardSubject, setDashboardSubject] = useState('all');
  const [sectorFilter, setSectorFilter] = useState<'all' | 'incomplete'>('all');
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const [hoveredBarDate, setHoveredBarDate] = useState<string | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);

  useEffect(() => {
    if (dashboardSubject !== 'all' && !subjects.includes(dashboardSubject)) {
      setDashboardSubject('all');
    }
  }, [dashboardSubject, subjects]);

  const scopedQuestions = useMemo(
    () =>
      dashboardSubject === 'all'
        ? questions
        : questions.filter((q) => q.subject === dashboardSubject),
    [questions, dashboardSubject],
  );

  // Act 02 Matrix state
  const [matrixMode, setMatrixMode] = useState<MatrixBreakdownMode>('chapter');
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<EntryDrillMode>('sequential');
  const [entryLimit, setEntryLimit] = useState<number>(0);

  const anyModalOpen =
    statsOpen ||
    importOpen ||
    searchOpen ||
    shortcutsOpen ||
    settingsOpen ||
    editorOpen ||
    Boolean(geminiContext) ||
    themeConsoleOpen;

  // Keyboard 1 / 2 / 3 to switch acts seamlessly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen || e.ctrlKey || e.metaKey || e.altKey) return;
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
      if (e.key === '1') setAct('archive');
      else if (e.key === '2') setAct('matrix');
      else if (e.key === '3') setAct('analysis');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen]);

  const summary = useMemo(() => {
    let attemptedQ = 0;
    let masteredQ = 0;
    let totalAttempts = 0;
    let totalCorrect = 0;
    for (const q of questions) {
      const p = progressMap[q.id];
      if (p && p.attempts > 0) {
        attemptedQ += 1;
        totalAttempts += p.attempts;
        totalCorrect += p.correctCount;
        if (p.lastResult === 'correct') masteredQ += 1;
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
      masteredQ,
      totalAttempts,
      totalStudySeconds,
      accuracy,
      coveragePct,
      streak,
      weakness,
    };
  }, [questions, progressMap, dailyLogs]);

  const allSectors = useMemo(
    () => buildArchiveSectors(scopedQuestions, progressMap, 'all', 0),
    [scopedQuestions, progressMap],
  );

  const sectors = useMemo(
    () => buildArchiveSectors(scopedQuestions, progressMap, sectorFilter, 0),
    [scopedQuestions, progressMap, sectorFilter],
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

  const matrix = useMemo(
    () => buildMatrixBreakdown(scopedQuestions, progressMap, matrixMode),
    [scopedQuestions, progressMap, matrixMode],
  );

  const activeSlice: MatrixSlice | null = useMemo(() => {
    if (matrix.slices.length === 0) return null;
    return matrix.slices.find((s) => s.id === selectedSliceId) ?? matrix.slices[0];
  }, [matrix.slices, selectedSliceId]);

  const recentRows = useMemo(
    () => buildRecentArchiveMatrix(dailyLogs, settings.dailyGoal, 5),
    [dailyLogs, settings.dailyGoal],
  );

  const thirtyDayBars = useMemo(() => buildThirtyDayBars(dailyLogs), [dailyLogs]);
  const maxBarAttempts = useMemo(
    () => Math.max(1, ...thirtyDayBars.map((b) => b.attempts)),
    [thirtyDayBars],
  );
  const last7Days = useMemo(() => thirtyDayBars.slice(-7), [thirtyDayBars]);
  const selectedBar = useMemo(() => {
    if (hoveredBarDate) {
      return thirtyDayBars.find((b) => b.date === hoveredBarDate) ?? null;
    }
    const latestActive = thirtyDayBars.slice().reverse().find((b) => b.attempts > 0);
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

  const completedSectorsCount = allSectors.filter((s) => s.completed).length;
  const coveredSectorsCount = allSectors.filter((s) => s.attemptedQuestions > 0).length;
  const coveredSharePct =
    allSectors.length > 0 ? Math.round((coveredSectorsCount / allSectors.length) * 100) : 0;

  const isCyber = settings.cyberPracticeMode;
  const isAnalysis = act === 'analysis';
  const darkAnalysis = isAnalysis && !isCyber;
  const weakTagsToShow = useMemo(
    () => summary.weakness.weakTags.slice(0, 8),
    [summary.weakness.weakTags],
  );
  const chapterMastery = useMemo(
    () => computeChapterMastery(questions, progressMap),
    [questions, progressMap],
  );
  const weakChapterQuestionIds = useMemo(
    () => getWeakChapterQuestionIds(chapterMastery, progressMap),
    [chapterMastery, progressMap],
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

  const handleLaunchFromDrawer = () => {
    if (!activeSlice) return;
    let pool = activeSlice.questionIds.slice();
    if (entryMode === 'unattempted') {
      pool = pool.filter((id) => (progressMap[id]?.attempts ?? 0) === 0);
    } else if (entryMode === 'wrong') {
      pool = pool.filter((id) => Boolean(progressMap[id]?.inWrongBook));
    }
    if (entryLimit > 0) pool = pool.slice(0, entryLimit);
    setDrawerOpen(false);
    launchSession({
      target: 'practice',
      questionIds: pool.length > 0 ? pool : activeSlice.questionIds,
      order: entryMode === 'unattempted' ? 'unattempted' : 'sequential',
      onlyWrong: entryMode === 'wrong',
      fastMode: entryMode === 'fast' ? true : undefined,
      autoStart: true,
      label: `${activeSlice.label}${entryMode === 'wrong' ? ' · 错题' : entryMode === 'fast' ? ' · 快刷' : ''}`,
    });
  };

  // Donut arcs for Act 02 (96-tick radial chart)
  const donutRadius = 64;
  const donutCirc = 2 * Math.PI * donutRadius;
  let donutOffset = 0;

  const actTitle =
    act === 'archive' ? 'Study Archive' : act === 'matrix' ? 'Knowledge Matrix' : 'Time Analysis';
  const actNum = act === 'archive' ? '01' : act === 'matrix' ? '02' : '03';

  return (
    <div
      className="flex min-h-0 flex-1 flex-col transition-colors duration-300 lg:h-full lg:overflow-hidden"
      style={{
        background: darkAnalysis ? '#0d0f12' : 'transparent',
        color: darkAnalysis ? '#efebe2' : 'var(--text-primary)',
      }}
    >
      {/* COMPACT SHARED TOP TELEMETRY BAR (~68px) */}
      <header
        className={`flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-3 py-2.5 sm:px-5 ${
          isCyber ? 'cyber-glass-panel' : ''
        }`}
        style={{
          borderColor: darkAnalysis ? '#232830' : 'var(--border)',
          background: darkAnalysis ? '#0f1216' : 'var(--bg-surface)',
        }}
      >
        {/* Left Brand & Act Title */}
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center px-1.5 py-[1px] font-mono-code text-[9px] font-bold tracking-[0.1em] uppercase"
              style={{
                background: darkAnalysis ? '#efebe2' : 'var(--ink-invert-bg)',
                color: darkAnalysis ? '#141618' : 'var(--ink-invert-fg)',
              }}
            >
              {isCyber ? 'NIGHT CITY' : 'RHINE LAB'}
            </span>
            <span
              className="rhine-micro text-[9px]"
              style={{ color: darkAnalysis ? '#7f8792' : 'var(--text-muted)' }}
            >
              {isCyber ? `CYBER TERMINAL / ${actNum}` : `PERSONAL TERMINAL / ${actNum}`}
            </span>
          </div>
          <h1
            className={`text-xl font-bold leading-none tracking-tight sm:text-2xl ${
              isCyber ? 'cyber-glitch-text' : ''
            }`}
          >
            {actTitle}
            <span className="rhine-dot-period">.</span>
          </h1>
        </div>

        {/* Center KPI / Giant Tabular Time */}
        {isAnalysis ? (
          <div className="flex items-baseline gap-3">
            <div className="font-mono-code text-2xl font-light tracking-tight sm:text-4xl" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {studyHours.value}
              <span className="ml-0.5 text-lg font-bold sm:text-2xl" style={{ color: 'var(--accent)' }}>
                {studyHours.unit}
              </span>
            </div>
            <div
              className="hidden text-left font-mono-code text-[10px] leading-tight sm:block"
              style={{ color: darkAnalysis ? '#8a929d' : 'var(--text-secondary)' }}
            >
              <div>{studyHours.breakdown}</div>
              <div>
                累计 {summary.totalAttempts} 次 · 连击 {summary.streak.current} 天
              </div>
            </div>
          </div>
        ) : (
          <div className="hidden grid-cols-3 gap-5 md:grid md:min-w-[330px]">
            {act === 'archive' ? (
              <>
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>今日目标</span>
                    <span className="font-mono-code font-bold">
                      {todayActivity.attempts}/{settings.dailyGoal}
                    </span>
                  </div>
                  <SegmentedDashBar pct={goalPct} count={6} activeColor="var(--rhine-lime)" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>题库覆盖</span>
                    <span className="font-mono-code font-bold">
                      {summary.attemptedQ}/{summary.totalQ}
                    </span>
                  </div>
                  <SegmentedDashBar pct={summary.coveragePct} count={6} activeColor="var(--ink-invert-bg)" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[10px]">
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
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>当前样本</span>
                    <span className="font-mono-code font-bold">{matrix.total} 题</span>
                  </div>
                  <SegmentedDashBar pct={summary.totalQ > 0 ? (matrix.total / summary.totalQ) * 100 : 0} count={6} activeColor="var(--ink-invert-bg)" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>已掌握</span>
                    <span className="font-mono-code font-bold" style={{ color: 'var(--rhine-lime)' }}>
                      {matrix.mastered}
                    </span>
                  </div>
                  <SegmentedDashBar pct={matrix.total > 0 ? (matrix.mastered / matrix.total) * 100 : 0} count={6} activeColor="var(--rhine-lime)" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>待清错题</span>
                    <span className="font-mono-code font-bold" style={{ color: 'var(--accent)' }}>
                      {wrongCount}
                    </span>
                  </div>
                  <SegmentedDashBar pct={summary.totalQ > 0 ? (wrongCount / summary.totalQ) * 100 : 0} count={6} activeColor="var(--accent)" />
                </div>
              </>
            )}
          </div>
        )}

        {/* Right 3-Act Switcher & Quick Action Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="flex overflow-hidden rounded-[2px] border"
            style={{ borderColor: darkAnalysis ? '#2c323b' : 'var(--border)' }}
          >
            {(
              [
                { id: 'archive', label: '01 ARCHIVE' },
                { id: 'matrix', label: '02 MATRIX' },
                { id: 'analysis', label: '03 ANALYSIS' },
              ] as const
            ).map((item, idx) => {
              const active = act === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setAct(item.id);
                    if (item.id !== 'matrix') setDrawerOpen(false);
                  }}
                  className="px-2.5 py-1.5 font-mono-code text-[10px] font-bold tracking-wider transition-colors"
                  style={{
                    borderLeft: idx > 0 ? `1px solid ${darkAnalysis ? '#2c323b' : 'var(--border)'}` : undefined,
                    background: active
                      ? darkAnalysis
                        ? '#efebe2'
                        : 'var(--ink-invert-bg)'
                      : darkAnalysis
                        ? '#14171b'
                        : 'var(--bg-surface)',
                    color: active
                      ? darkAnalysis
                        ? '#141618'
                        : 'var(--ink-invert-fg)'
                      : darkAnalysis
                        ? '#8f97a3'
                        : 'var(--text-secondary)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => launchSession({ target: 'practice', order: 'unattempted', autoStart: true })}
            className="db-btn-primary flex items-center gap-1 px-3 py-1.5 text-xs"
          >
            <PenLine size={12} /> 刷题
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
            className="flex items-center gap-1 rounded-[2px] border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:opacity-90"
            style={{
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
              background: darkAnalysis ? 'rgba(240,116,54,0.12)' : 'transparent',
            }}
          >
            <Zap size={12} /> 快刷
          </button>
          <button
            type="button"
            onClick={() => setActiveView('review')}
            className="hidden items-center gap-1 rounded-[2px] border px-2 py-1.5 text-[11px] sm:flex"
            style={{
              borderColor: darkAnalysis ? '#2c323b' : 'var(--border)',
              color: darkAnalysis ? '#c6ccd4' : 'var(--text-secondary)',
            }}
            title="间隔重复复习"
          >
            <BrainCircuit size={12} /> {dueQuestionIds.length}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('exam')}
            className="hidden items-center gap-1 rounded-[2px] border px-2 py-1.5 text-[11px] xl:flex"
            style={{
              borderColor: darkAnalysis ? '#2c323b' : 'var(--border)',
              color: darkAnalysis ? '#c6ccd4' : 'var(--text-secondary)',
            }}
            title="模拟考试"
          >
            <Timer size={12} />
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="hidden items-center gap-1 rounded-[2px] border px-2 py-1.5 text-[11px] xl:flex"
            style={{
              borderColor: darkAnalysis ? '#2c323b' : 'var(--border)',
              color: darkAnalysis ? '#c6ccd4' : 'var(--text-secondary)',
            }}
            title="导入题库"
          >
            <FileUp size={12} />
          </button>
        </div>
      </header>

      {/* MAIN FULL-VIEWPORT 3-ACT STAGE */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
        {/* ACT 01: STUDY ARCHIVE (3D Möbius Bento Spatial HUD) */}
        {act === 'archive' && (
          <div className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[268px_1fr_284px]">
            {/* Left Sidebar: Numbered Sector Cards */}
            <aside
              className={`flex min-h-0 flex-col border-b lg:border-r lg:border-b-0 ${
                isCyber ? 'cyber-glass-panel' : ''
              }`}
              style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
            >
              <div className="grid shrink-0 grid-cols-2 border-b" style={{ borderColor: 'var(--border)' }}>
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

              {subjects.length >= 2 && (
                <div className="shrink-0 border-b px-2 py-1.5" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}>
                  <select
                    value={dashboardSubject}
                    onChange={(e) => {
                      setDashboardSubject(e.target.value);
                      setSelectedSectorId(null);
                    }}
                    className="db-input w-full px-2 py-1 text-[11px]"
                    aria-label="筛选首页科目题库"
                  >
                    <option value="all">全部科目（全部题库 · {questions.length} 题）</option>
                    {subjects.map((s) => (
                      <option key={s} value={s}>
                        {s}（{questions.filter((q) => q.subject === s).length} 题）
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div
                className="flex shrink-0 items-center justify-between border-b px-3 py-1.5"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <span className="text-[11px] font-semibold">题库档案</span>
                <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  NODES // {String(sectors.length).padStart(2, '0')} UNITS
                </span>
              </div>

              <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
                {sectors.length === 0 ? (
                  <div className="px-2 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {sectorFilter === 'incomplete' ? '所有扇区均已攻克！' : '暂无题库，请先导入题目。'}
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
                        className="flex cursor-pointer items-center gap-2.5 rounded-[1px] border px-2.5 py-2 transition-colors"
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
                            color: isSelected
                              ? isCyber
                                ? '#050811'
                                : 'var(--rhine-lime)'
                              : 'var(--text-muted)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {sec.indexLabel}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold">{sec.title}</div>
                          <div
                            className="mt-0.5 flex items-center gap-1.5 font-mono-code text-[10px]"
                            style={{
                              color: isSelected
                                ? isCyber
                                  ? 'rgba(5, 8, 17, 0.72)'
                                  : 'rgba(250,249,245,0.68)'
                                : 'var(--text-muted)',
                            }}
                          >
                            <span>
                              {sec.attemptedQuestions}/{sec.totalQuestions}
                            </span>
                            {sec.accuracy >= 0 && <span>· {sec.accuracy}%</span>}
                            {sec.wrongBookCount > 0 && (
                              <span style={{ color: isSelected && isCyber ? '#9e0037' : 'var(--accent)' }}>
                                · 错{sec.wrongBookCount}
                              </span>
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
                            borderColor: sec.completed
                              ? 'var(--rhine-lime)'
                              : isSelected
                                ? isCyber
                                  ? '#050811'
                                  : 'rgba(250,249,245,0.35)'
                                : 'var(--border)',
                            background: sec.completed
                              ? 'var(--rhine-lime)'
                              : isSelected
                                ? isCyber
                                  ? '#050811'
                                  : 'var(--accent)'
                                : 'var(--bg-elevated)',
                            color: sec.completed
                              ? '#050811'
                              : isSelected
                                ? isCyber
                                  ? '#fcee0a'
                                  : '#fff'
                                : 'var(--text-primary)',
                          }}
                        >
                          {sec.completed ? <Check size={10} /> : <Play size={9} />}
                          {sec.completed ? '完成' : '刷题'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div
                className="shrink-0 border-t p-2"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => setThemeConsoleOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-[1px] py-1.5 text-[11px] font-semibold hover:opacity-90"
                  style={{ background: 'var(--ink-invert-bg)', color: 'var(--ink-invert-fg)' }}
                >
                  <SlidersHorizontal size={11} /> 主题控制台
                </button>
              </div>
            </aside>

            {/* Center Frameless 3D Möbius Stage */}
            <section className="relative flex min-h-[340px] flex-1 flex-col lg:min-h-0">
              <div className="pointer-events-none flex items-center justify-between px-4 pt-2.5 text-[10px]">
                <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  03 / MOBIUS · 240 — SECTOR MAP
                </span>
                <span className="font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                  {activeSector ? `${activeSector.code} · ${activeSector.title}` : 'STANDBY'}
                </span>
              </div>
              <div className="relative flex-1 min-h-0">
                <RhineMobiusStage
                  variant="dashboard"
                  theme={settings.theme === 'dark' || settings.theme === 'night-warm' ? 'dark' : 'light'}
                  cyberMode={isCyber}
                  sectors={sectors}
                  selectedId={activeSector?.id ?? null}
                  onSelectSector={(sec) => setSelectedSectorId(sec.id)}
                  onStartPrimary={() => {
                    if (activeSector) launchSector(activeSector);
                    else launchSession({ target: 'practice', order: 'unattempted', autoStart: true });
                  }}
                  onToggleMatrix={() => setAct('matrix')}
                  onToggleAnalysis={() => setAct('analysis')}
                />
              </div>
            </section>

            {/* Right Sidebar: 2×3 Dual-Ring Trackers + 5-Day Matrix */}
            <aside
              className={`flex min-h-0 flex-col gap-3 overflow-y-auto border-t p-3 lg:border-t-0 lg:border-l ${
                isCyber ? 'cyber-glass-panel' : ''
              }`}
              style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
            >
              <div className="rounded-[2px] border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                <div
                  className="flex items-center justify-between px-3 py-1.5"
                  style={{ background: 'var(--ink-invert-bg)', color: 'var(--ink-invert-fg)' }}
                >
                  <span className="text-xs font-semibold">专项追踪</span>
                  <span className="rhine-micro text-[9px] opacity-75">
                    {completedSectorsCount}/{allSectors.length} 完成
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-2">
                  {sectors.slice(0, 6).map((sec) => {
                    const isSelected = sec.id === activeSector?.id;
                    const r = 18;
                    const circ = 2 * Math.PI * r;
                    const covDash = (sec.coveragePct / 100) * circ;
                    const accDash = sec.accuracy >= 0 ? (sec.accuracy / 100) * (2 * Math.PI * 12) : 0;
                    return (
                      <button
                        key={`ring-${sec.id}`}
                        type="button"
                        onClick={() => setSelectedSectorId(sec.id)}
                        onDoubleClick={() => launchSector(sec)}
                        className="flex flex-col items-center gap-1 rounded-[1px] border p-1.5 text-center transition-colors hover:bg-[var(--bg-hover)]"
                        style={{
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                          background: isSelected ? 'var(--accent-soft)' : 'transparent',
                        }}
                        title={`${sec.title}（双击刷题）`}
                      >
                        <div className="relative h-11 w-11">
                          <svg viewBox="0 0 46 46" className="h-full w-full -rotate-90">
                            <circle cx="23" cy="23" r={r} fill="none" stroke="var(--border)" strokeWidth="2.4" />
                            <circle
                              cx="23"
                              cy="23"
                              r={r}
                              fill="none"
                              stroke="var(--rhine-lime)"
                              strokeWidth="2.6"
                              strokeDasharray={`${covDash} ${circ}`}
                            />
                            <circle cx="23" cy="23" r="12" fill="none" stroke="var(--border-subtle)" strokeWidth="2" />
                            <circle
                              cx="23"
                              cy="23"
                              r="12"
                              fill="none"
                              stroke="var(--accent)"
                              strokeWidth="2.2"
                              strokeDasharray={`${accDash} ${2 * Math.PI * 12}`}
                            />
                          </svg>
                          <span className="absolute inset-0 flex items-center justify-center font-mono-code text-[9px] font-bold">
                            {sec.indexLabel}
                          </span>
                        </div>
                        <span className="w-full truncate text-[9.5px] font-medium">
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

              <div className="rounded-[2px] border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                <div
                  className="flex items-center justify-between px-3 py-1.5"
                  style={{ background: 'var(--ink-invert-bg)', color: 'var(--ink-invert-fg)' }}
                >
                  <span className="text-xs font-semibold">近五日归档</span>
                  <span className="rhine-micro text-[9px] opacity-75">STREAK {summary.streak.current}D</span>
                </div>
                <div className="space-y-2.5 p-2.5">
                  <div className="grid grid-cols-5 gap-1 text-center">
                    {recentRows.map((row) => (
                      <div key={row.date} className="flex flex-col items-center gap-1">
                        <div
                          className="flex h-7 w-7 items-center justify-center rounded-[1px] border"
                          style={{
                            borderColor: row.goalMet ? 'var(--rhine-lime)' : row.active ? 'var(--ink-invert-bg)' : 'var(--border)',
                            background: row.goalMet ? 'var(--rhine-lime)' : row.active ? 'var(--ink-invert-bg)' : 'var(--bg-elevated)',
                            color: row.goalMet ? '#141618' : row.active ? 'var(--ink-invert-fg)' : 'var(--text-muted)',
                          }}
                          title={`${row.date}：${row.attempts} 题 · 正确率 ${row.accuracy}%`}
                        >
                          {row.active ? <Check size={12} /> : '·'}
                        </div>
                        <span className="font-mono-code text-[9px]" style={{ color: 'var(--text-muted)' }}>
                          {row.shortDate}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 border-t pt-2 text-center" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => setActiveView('review')}
                      className="rounded-[1px] border py-1.5 hover:bg-[var(--bg-hover)]"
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
                      className="rounded-[1px] border py-1.5 hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <div className="font-mono-code text-sm font-bold" style={{ color: 'var(--hard)' }}>
                        {wrongCount}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>错题本</div>
                    </button>
                    <div
                      className="rounded-[1px] border py-1.5"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <div className="flex items-center justify-center gap-0.5 font-mono-code text-sm font-bold" style={{ color: 'var(--rhine-lime)' }}>
                        <Flame size={12} /> {summary.streak.longest}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>最长连击</div>
                    </div>
                  </div>

                  {weakChapterQuestionIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        launchSession({
                          target: 'practice',
                          questionIds: weakChapterQuestionIds,
                          autoStart: true,
                          label: '薄弱章节强化',
                        })
                      }
                      className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border py-2 text-xs font-semibold transition-opacity hover:opacity-90"
                      style={{
                        borderColor: 'var(--hard)',
                        background: 'var(--hard-soft)',
                        color: 'var(--hard)',
                      }}
                    >
                      <Zap size={13} /> 只刷薄弱章节 ({weakChapterQuestionIds.length} 题)
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* ACT 02: KNOWLEDGE MATRIX (3D DNA Helix + 96-Tick Donut + Dashed Orange Leader Drawer) */}
        {act === 'matrix' && (
          <div className="relative grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[1.12fr_0.88fr]">
            {/* Left 3D DNA Double Helix Stage */}
            <section className="relative flex min-h-[320px] flex-1 flex-col lg:min-h-0">
              <div className="pointer-events-none flex items-center justify-between px-5 pt-3">
                <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  DNA HELIX // {matrixMode.toUpperCase()} STRUCTURE
                </span>
                <span className="font-mono-code text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  点击任意螺旋节点展开定向刷题抽屉
                </span>
              </div>
              <div className="relative flex-1 min-h-0">
                <Suspense fallback={null}>
                  <RhineDnaHelixStage
                    theme={settings.theme === 'dark' || settings.theme === 'night-warm' ? 'dark' : 'light'}
                    cyberMode={isCyber}
                    nodes={matrix.slices}
                    selectedId={activeSlice?.id ?? null}
                    drawerOpen={drawerOpen}
                    onSelectNode={(node) => {
                      setSelectedSliceId(node.id);
                      setDrawerOpen(true);
                    }}
                  />
                </Suspense>
              </div>
              <div className="flex items-center justify-between px-5 pb-3 font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                <span>
                  ACTIVE NODE:{' '}
                  <strong style={{ color: 'var(--accent)' }}>
                    {activeSlice?.label ?? '--'}
                  </strong>
                </span>
                <span>{matrix.slices.length} SECTORS MAPPED</span>
              </div>
            </section>

            {/* Right Column: 96-Tick Radial Donut OR Slide-Over Entry Drawer */}
            <aside
              className={`relative flex min-h-0 flex-col border-t lg:border-t-0 lg:border-l ${
                isCyber ? 'cyber-glass-panel' : ''
              }`}
              style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
            >
              {/* 4-Dimension Segmented Tabs */}
              <div className="grid shrink-0 grid-cols-4 border-b" style={{ borderColor: 'var(--border)' }}>
                {MATRIX_MODES.map((m, idx) => {
                  const active = matrixMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMatrixMode(m.id);
                        setSelectedSliceId(null);
                      }}
                      className="py-2.5 text-xs font-semibold transition-colors"
                      style={{
                        borderLeft: idx > 0 ? '1px solid var(--border)' : undefined,
                        background: active ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                        color: active ? 'var(--ink-invert-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {!drawerOpen ? (
                <div className="flex flex-1 flex-col justify-between overflow-y-auto p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold">知识构成分布</div>
                      <div className="rhine-micro mt-0.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                        COMPOSITION // {matrix.total} ITEMS
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!activeSlice}
                      onClick={() => setDrawerOpen(true)}
                      className="flex items-center gap-1 rounded-[1px] border px-2.5 py-1 font-mono-code text-[10px] font-semibold transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-40"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    >
                      定向刷题抽屉 <ChevronRight size={12} />
                    </button>
                  </div>

                  {/* Giant 96-Tick Radial Donut */}
                  {matrix.slices.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-xs" style={{ color: 'var(--text-muted)' }}>
                      <div>当前维度下暂无题目数据</div>
                    </div>
                  ) : (
                    <div className="my-2 flex flex-col items-center justify-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
                      <div className="relative h-52 w-52 shrink-0 sm:h-60 sm:w-60">
                        <svg viewBox="0 0 180 180" className="h-full w-full">
                          {RADIAL_TICKS_96.map((deg) => {
                            const rad = (deg * Math.PI) / 180;
                            const isMajor = deg % 30 === 0;
                            const r1 = isMajor ? 77 : 80;
                            const r2 = 85;
                            return (
                              <line
                                key={deg}
                                x1={90 + Math.cos(rad) * r1}
                                y1={90 + Math.sin(rad) * r1}
                                x2={90 + Math.cos(rad) * r2}
                                y2={90 + Math.sin(rad) * r2}
                                stroke="var(--text-muted)"
                                strokeOpacity={isMajor ? 0.55 : 0.25}
                                strokeWidth={isMajor ? 1.2 : 0.75}
                              />
                            );
                          })}
                          <circle
                            cx={90}
                            cy={90}
                            r={50}
                            fill="none"
                            stroke="var(--border)"
                            strokeWidth={1}
                            strokeDasharray="2 4"
                          />
                          <g transform="rotate(-90 90 90)">
                            <circle
                              cx={90}
                              cy={90}
                              r={donutRadius}
                              fill="none"
                              stroke="var(--bg-elevated)"
                              strokeWidth={12}
                            />
                            {matrix.slices.map((sl) => {
                              const seg = (sl.count / Math.max(1, matrix.total)) * donutCirc;
                              const dash = `${Math.max(0, seg - 1.5)} ${donutCirc}`;
                              const offset = -donutOffset;
                              donutOffset += seg;
                              const isSel = activeSlice?.id === sl.id;
                              return (
                                <circle
                                  key={sl.id}
                                  cx={90}
                                  cy={90}
                                  r={donutRadius}
                                  fill="none"
                                  stroke={sl.color}
                                  strokeWidth={isSel ? 16 : 12}
                                  strokeDasharray={dash}
                                  strokeDashoffset={offset}
                                  className="cursor-pointer transition-all"
                                  style={isSel ? { filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.6))' } : undefined}
                                  onClick={() => {
                                    setSelectedSliceId(sl.id);
                                    setDrawerOpen(true);
                                  }}
                                />
                              );
                            })}
                          </g>
                        </svg>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            已掌握小计
                          </span>
                          <span className="font-mono-code text-3xl font-bold leading-tight">
                            {matrix.mastered}
                          </span>
                          <span className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            / {matrix.total} 题
                          </span>
                        </div>
                      </div>

                      <div className="w-full max-w-[260px] space-y-1.5">
                        {matrix.slices.map((sl) => {
                          const isSel = activeSlice?.id === sl.id;
                          return (
                            <button
                              key={`legend-${sl.id}`}
                              type="button"
                              onClick={() => {
                                setSelectedSliceId(sl.id);
                                setDrawerOpen(true);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-[1px] border px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)]"
                              style={{
                                borderColor: isSel ? 'var(--accent)' : 'var(--border-subtle)',
                                background: isSel ? 'var(--accent-soft)' : 'transparent',
                              }}
                            >
                              <span
                                className="h-2.5 w-2.5 shrink-0"
                                style={{ background: sl.color }}
                              />
                              <span className="min-w-0 flex-1 truncate font-medium">{sl.label}</span>
                              <span className="shrink-0 font-mono-code text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                                {sl.count} ({sl.pct}%)
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="border-t pt-3 text-[11px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    提示：点击左侧 DNA 双螺旋节点或右侧环形扇区，将通过橙色虚线引线联动滑出「定向刷题配置」抽屉。
                  </div>
                </div>
              ) : (
                /* Slide-over Entry Drawer matching step_28_shot_1.png */
                <div className="rhine-anim-slide-up flex flex-1 flex-col justify-between overflow-y-auto">
                  <div>
                    <div className="h-[2px] w-full" style={{ background: 'var(--accent)' }} />
                    <div
                      className="flex items-start justify-between gap-2 border-b px-5 py-3.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div>
                        <div className="rhine-micro text-[9px]" style={{ color: 'var(--accent)' }}>
                          MATRIX // ENTRY
                        </div>
                        <div className="mt-0.5 text-base font-bold">定向刷题配置</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerOpen(false)}
                        className="flex items-center gap-1 rounded-[1px] border px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                      >
                        关闭 <X size={12} />
                      </button>
                    </div>

                    {activeSlice && (
                      <div className="space-y-4 p-5">
                        {/* Summary callout box */}
                        <div
                          className="rounded-[1px] border-l-[3px] px-3.5 py-2.5 text-xs"
                          style={{
                            borderLeftColor: 'var(--accent)',
                            background: 'var(--accent-soft)',
                          }}
                        >
                          <div className="font-mono-code text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                            {matrixMode.toUpperCase()} · {activeSlice.count} ITEMS
                          </div>
                          <div className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {activeSlice.label}
                          </div>
                          <div className="mt-1 font-mono-code text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                            已刷 {activeSlice.attempted} / 已掌握 {activeSlice.mastered} / 错题 {activeSlice.wrongCount}
                            {activeSlice.accuracy >= 0 ? ` · 正确率 ${activeSlice.accuracy}%` : ''}
                          </div>
                        </div>

                        {/* Practice Mode 2×2 Grid */}
                        <div className="space-y-1.5">
                          <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                            练习模式 // MODE
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {ENTRY_MODES.map((em) => {
                              const active = entryMode === em.id;
                              return (
                                <button
                                  key={em.id}
                                  type="button"
                                  onClick={() => setEntryMode(em.id)}
                                  className="flex items-center gap-2 rounded-[1px] border px-3 py-2.5 text-left text-xs font-semibold transition-colors"
                                  style={{
                                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                                    background: active ? 'var(--ink-invert-bg)' : 'var(--bg-surface)',
                                    color: active ? 'var(--ink-invert-fg)' : 'var(--text-primary)',
                                  }}
                                >
                                  <span
                                    className="font-mono-code text-[10px] font-bold"
                                    style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                                  >
                                    {em.code}
                                  </span>
                                  <span>{em.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Limit Chips */}
                        <div className="space-y-1.5">
                          <div className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                            题量上限 // LIMIT
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[0, 10, 20, 50].map((num) => {
                              const active = entryLimit === num;
                              return (
                                <button
                                  key={num}
                                  type="button"
                                  onClick={() => setEntryLimit(num)}
                                  className="rounded-[1px] border px-3 py-1 font-mono-code text-xs font-semibold transition-colors"
                                  style={{
                                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                                    background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                                  }}
                                >
                                  {num === 0 ? '全部' : `${num} 题`}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div
                    className="grid grid-cols-[1fr_1.6fr] gap-2 border-t p-4"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="db-btn-ghost py-2 text-xs font-semibold"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={!activeSlice}
                      onClick={handleLaunchFromDrawer}
                      className="rounded-[1px] py-2 text-xs font-bold transition-opacity hover:opacity-90 disabled:opacity-40"
                      style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      确认开始刷题
                    </button>
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* ACT 03: TIME ANALYSIS (Matte Obsidian OR Cyberpunk Neon 3D Pillar Matrix + Tilted LIVE OPS Card) */}
        {act === 'analysis' && (
          <div className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[208px_1fr_316px]">
            {/* Left Flanking Coverage List */}
            <aside
              className={`flex min-h-0 flex-col gap-3 overflow-y-auto border-b p-4 lg:border-r lg:border-b-0 ${
                isCyber ? 'cyber-glass-panel' : ''
              }`}
              style={{
                borderColor: isCyber ? 'rgba(0, 240, 255, 0.26)' : '#232830',
                background: isCyber ? 'rgba(7, 11, 22, 0.86)' : '#0f1216',
              }}
            >
              <div>
                <div className="rhine-micro text-[9px]" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
                  COVERED // 已覆盖扇区
                </div>
                <div className="mt-1 font-mono-code text-2xl font-light" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {coveredSectorsCount}
                  <span className="ml-1 text-xs" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
                    / {allSectors.length}
                  </span>
                </div>
                <div className="mt-2">
                  <SegmentedDashBar
                    pct={coveredSharePct}
                    count={8}
                    activeColor={isCyber ? '#00f0ff' : '#efebe2'}
                    trackColor={isCyber ? 'rgba(0, 240, 255, 0.16)' : '#232830'}
                  />
                </div>
                <div className="mt-1 font-mono-code text-[10px]" style={{ color: isCyber ? 'var(--text-secondary)' : '#9fa6b0' }}>
                  占全部扇区 {coveredSharePct}%
                </div>
              </div>

              <div
                className="space-y-1 border-t pt-3"
                style={{ borderColor: isCyber ? 'rgba(0, 240, 255, 0.16)' : '#232830' }}
              >
                {allSectors.slice(0, 8).map((sec) => {
                  const isSel = activeSector?.id === sec.id;
                  return (
                    <button
                      key={`dark-l-${sec.id}`}
                      type="button"
                      onClick={() => setSelectedSectorId(sec.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-[1px] px-2 py-1.5 text-left text-[11px] transition-colors ${
                        isCyber ? 'hover:bg-[rgba(0,240,255,0.1)]' : 'hover:bg-[#191e24]'
                      }`}
                      style={{
                        color: isSel ? (isCyber ? 'var(--accent)' : '#f07436') : isCyber ? 'var(--text-primary)' : '#c6ccd4',
                        background: isSel ? (isCyber ? 'var(--accent-soft)' : 'rgba(240,116,54,0.1)') : 'transparent',
                      }}
                    >
                      <span className="truncate">{sec.title}</span>
                      <span className="shrink-0 font-mono-code text-[10px]">{sec.coveragePct}%</span>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Center 3D Isometric Pillar Matrix + Tilted LIVE OPS Card */}
            <section className="relative flex min-h-[340px] flex-1 flex-col lg:min-h-0">
              <div className="relative flex-1 min-h-0">
                <Suspense fallback={null}>
                  <RhinePillarMatrix
                    sectors={sectors}
                    selectedId={activeSector?.id ?? null}
                    cyberMode={isCyber}
                    onSelectSector={(sec) => setSelectedSectorId(sec.id)}
                  />
                </Suspense>

                {/* Tilted Floating LIVE OPS Card */}
                <div
                  className="pointer-events-none absolute bottom-5 left-5 hidden w-[252px] rounded-[2px] border p-3.5 shadow-2xl sm:block"
                  style={{
                    borderColor: isCyber ? '#00f0ff' : 'var(--accent)',
                    background: isCyber ? 'rgba(6, 12, 26, 0.9)' : 'rgba(15, 18, 22, 0.9)',
                    boxShadow: isCyber ? '0 0 24px rgba(0, 240, 255, 0.22)' : undefined,
                    backdropFilter: 'blur(6px)',
                    transform: 'rotate(-2deg)',
                  }}
                >
                  <div className="flex items-start justify-between">
                    <span className="rhine-micro text-[9px]" style={{ color: isCyber ? '#00f0ff' : '#efebe2' }}>
                      TIME ANALYSIS
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="rhine-micro text-[8px]" style={{ color: isCyber ? 'var(--text-secondary)' : '#9fa6b0' }}>
                        LIVE OPS
                      </span>
                      <span className="h-3 w-3" style={{ background: 'var(--accent)' }} />
                    </div>
                  </div>
                  <div className="mt-2 truncate text-xs font-semibold" style={{ color: isCyber ? 'var(--text-primary)' : '#efebe2' }}>
                    {activeSector?.title ?? '全部题库'}
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono-code">
                    <span className="text-xl font-bold" style={{ color: isCyber ? 'var(--text-primary)' : '#efebe2' }}>
                      {activeSector ? `${activeSector.coveragePct}%` : `${summary.coveragePct}%`}
                    </span>
                    <span className="text-[11px]" style={{ color: isCyber ? 'var(--text-secondary)' : '#9fa6b0' }}>
                      #{String(activeSectorRank.rank).padStart(2, '0')} / {String(activeSectorRank.total).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="mt-2 flex h-7 items-end gap-1">
                    {last7Days.map((b, i) => {
                      const h = b.attempts > 0 ? Math.max(16, Math.round((b.attempts / maxBarAttempts) * 100)) : 8;
                      return (
                        <span
                          key={b.date}
                          className="flex-1"
                          style={{
                            height: `${h}%`,
                            background: i >= 5
                              ? 'var(--accent)'
                              : b.attempts > 0
                                ? isCyber
                                  ? '#00f0ff'
                                  : '#efebe2'
                                : isCyber
                                  ? 'rgba(0, 240, 255, 0.16)'
                                  : '#242932',
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Right Telemetry Inspector Drawer */}
            <aside
              className={`flex min-h-0 flex-col justify-between gap-4 overflow-y-auto border-t p-4 lg:border-t-0 lg:border-l ${
                isCyber ? 'cyber-glass-panel' : ''
              }`}
              style={{
                borderColor: isCyber ? 'rgba(0, 240, 255, 0.26)' : '#2a2f37',
                background: isCyber ? 'rgba(7, 11, 22, 0.88)' : '#14171b',
              }}
            >
              <div className="space-y-3.5">
                <div
                  className="flex items-start justify-between gap-2 border-b pb-2.5"
                  style={{ borderColor: isCyber ? 'rgba(0, 240, 255, 0.18)' : '#242932' }}
                >
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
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
                    <div className="rhine-micro text-[9px]" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
                      COVERAGE // 覆盖率
                    </div>
                    <div className="mt-1 text-lg font-bold">
                      {activeSector ? `${activeSector.coveragePct}%` : `${summary.coveragePct}%`}
                    </div>
                  </div>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
                      SECTOR_RANK // 排名
                    </div>
                    <div className="mt-1 text-lg font-bold">
                      #{String(activeSectorRank.rank).padStart(2, '0')} / {String(activeSectorRank.total).padStart(2, '0')}
                    </div>
                  </div>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
                      ACCURACY // 正确率
                    </div>
                    <div className="mt-1 text-sm font-bold" style={{ color: 'var(--rhine-lime)' }}>
                      {activeSector && activeSector.accuracy >= 0 ? `${activeSector.accuracy}%` : '--'}
                    </div>
                  </div>
                  <div>
                    <div className="rhine-micro text-[9px]" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
                      WRONG // 错题数
                    </div>
                    <div className="mt-1 text-sm font-bold" style={{ color: 'var(--accent)' }}>
                      {activeSector ? activeSector.wrongBookCount : wrongCount} 题
                    </div>
                  </div>
                </div>

                {/* Clickable 30-day mini histogram */}
                <div
                  className="space-y-1.5 border-t pt-3"
                  style={{ borderColor: isCyber ? 'rgba(0, 240, 255, 0.18)' : '#242932' }}
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="rhine-micro text-[9px]" style={{ color: isCyber ? 'var(--text-secondary)' : '#9fa6b0' }}>
                      近 30 日
                    </span>
                    <span className="font-mono-code" style={{ color: 'var(--accent)' }}>
                      {selectedBar ? `${selectedBar.date} / ${selectedBar.attempts} 题` : '--'}
                    </span>
                  </div>
                  <div className="flex h-14 items-end gap-[2px]">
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
                                ? isCyber
                                  ? '#00f0ff'
                                  : '#efebe2'
                                : isCyber
                                  ? 'rgba(0, 240, 255, 0.16)'
                                  : '#242932',
                          }}
                          title={`${bar.date}：${bar.attempts} 题 · ${bar.minutes} 分钟`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex justify-between font-mono-code text-[9px]" style={{ color: isCyber ? 'var(--text-muted)' : '#707882' }}>
                    <span>30D AGO</span>
                    <span>TODAY</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAct('archive')}
                  className={`rounded-[1px] border py-2 font-mono-code text-[11px] font-semibold transition-colors ${
                    isCyber ? 'hover:bg-[rgba(0,240,255,0.1)]' : 'hover:bg-[#1f242c]'
                  }`}
                  style={{
                    borderColor: isCyber ? 'rgba(0, 240, 255, 0.36)' : '#353c47',
                    color: isCyber ? 'var(--text-primary)' : '#efebe2',
                  }}
                >
                  返回 / ARCHIVE
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeSector) launchSector(activeSector);
                    else launchSession({ target: 'practice', order: 'unattempted', autoStart: true });
                  }}
                  className="rounded-[1px] py-2 font-mono-code text-[11px] font-bold transition-opacity hover:opacity-90"
                  style={{
                    background: isCyber ? 'var(--accent)' : '#efebe2',
                    color: '#050811',
                  }}
                >
                  刷题 / DRILL
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* PINNED SINGLE-LINE BOTTOM TERMINAL LOG BAR */}
      <footer
        className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-[11px] sm:px-5 ${
          isCyber ? 'cyber-glass-panel' : ''
        }`}
        style={{
          borderColor: darkAnalysis ? '#232830' : 'var(--border)',
          background: darkAnalysis ? '#0f1216' : 'var(--bg-surface)',
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className="shrink-0 px-1.5 py-[1px] font-mono-code text-[9px] font-bold uppercase"
            style={{
              background: darkAnalysis ? '#efebe2' : 'var(--ink-invert-bg)',
              color: darkAnalysis ? '#141618' : 'var(--ink-invert-fg)',
            }}
          >
            ALL
          </span>
          <span className="truncate font-mono-code text-[10px]" style={{ color: darkAnalysis ? '#8f97a3' : 'var(--text-secondary)' }}>
            {records.length === 0
              ? '[STANDBY] 历史记录 // 每次刷题自动保存，除非手动删除。'
              : `[${formatDateTime(records[0].finishedAt).slice(5)}] ${records[0].mode.toUpperCase()} · ${records[0].title} — 对 ${records[0].correctCount}/${records[0].answeredCount}`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-3 font-mono-code text-[10px]">
          <button
            type="button"
            onClick={() => setStatsOpen(true)}
            className="font-semibold transition-colors hover:text-[var(--accent)]"
            style={{ color: darkAnalysis ? '#efebe2' : 'var(--text-primary)' }}
          >
            展开详细统计 +
          </button>
          <button
            type="button"
            onClick={() => setActiveView('history')}
            className="font-semibold transition-colors hover:text-[var(--accent)]"
            style={{ color: darkAnalysis ? '#c6ccd4' : 'var(--text-secondary)' }}
          >
            全部历史 +
          </button>
          <span className="hidden text-[9px] md:inline" style={{ color: darkAnalysis ? '#5f6670' : 'var(--text-muted)' }}>
            {isCyber ? '已保存 · NIGHT CITY OVERDRIVE' : '已保存 · POWERED BY RHINE LAB'}
          </span>
        </div>
      </footer>

      {/* Detailed Statistics Modal (Zero Feature Loss) */}
      <Modal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        title="详细研习统计"
        subtitle="26 周刷题打卡热力图 · 14 天趋势 · 难度掌握分布 · 薄弱知识点攻克榜"
        maxWidthClass="max-w-5xl"
      >
        <div className="space-y-4">
          <Suspense fallback={null}>
            <ChapterMasteryRadar
              chapters={chapterMastery}
              weakQuestionCount={weakChapterQuestionIds.length}
              onDrillWeakChapters={() => {
                setStatsOpen(false);
                launchSession({
                  target: 'practice',
                  questionIds: weakChapterQuestionIds,
                  autoStart: true,
                  label: '薄弱章节强化',
                });
              }}
              onDrillChapter={(ch) => {
                setStatsOpen(false);
                launchSession({
                  target: 'practice',
                  questionIds: ch.questionIds,
                  order: 'unattempted',
                  autoStart: true,
                  label: ch.name,
                });
              }}
            />

            <ActivityHeatmap dailyLogs={dailyLogs} weeks={26} />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <TrendChart dailyLogs={dailyLogs} />
              </div>
              <DifficultyBreakdownCard stats={summary.weakness.difficultyStats} />
            </div>
          </Suspense>

          <div className="db-card p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">薄弱知识点攻克榜</h3>
              <button
                type="button"
                onClick={() => {
                  setStatsOpen(false);
                  setActiveView('bank');
                }}
                className="flex items-center gap-1 text-xs hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                查看全部题库 <ArrowRight size={12} />
              </button>
            </div>
            {weakTagsToShow.length === 0 ? (
              <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                暂无标签统计，开始刷题后自动生成薄弱知识点分析。
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                      className="flex items-center gap-3 rounded-[2px] border px-3 py-2"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium">#{tag.name}</span>
                          <span className="shrink-0 font-mono-code text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                            {attempted ? `${tag.accuracy}% (${tag.attemptedQuestions}/${tag.totalQuestions})` : `0/${tag.totalQuestions}`}
                          </span>
                        </div>
                        <SegmentedDashBar pct={attempted ? tag.accuracy : 0} count={8} activeColor={barColor} />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStatsOpen(false);
                          launchSession({
                            target: 'practice',
                            tag: tag.name,
                            autoStart: true,
                            label: `标签专项：${tag.name}`,
                          });
                        }}
                        className="db-btn-ghost shrink-0 px-2.5 py-1 text-[11px]"
                      >
                        攻克
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
