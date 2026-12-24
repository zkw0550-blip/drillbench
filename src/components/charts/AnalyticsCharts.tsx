import React, { useMemo, useState } from 'react';
import type { DailyActivity } from '../../types';
import type { DifficultyStat } from '../../lib/scoring';
import { formatDateKey } from '../../lib/utils';

export const TrendChart: React.FC<{ dailyLogs: Record<string, DailyActivity> }> = ({
  dailyLogs,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const days = useMemo(() => {
    const out: Array<{ label: string; attempts: number; accuracy: number | null; date: string }> = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = formatDateKey(d);
      const log = dailyLogs[key];
      const attempts = log?.attempts ?? 0;
      const accuracy = attempts > 0 ? Math.round(((log?.correct ?? 0) / attempts) * 100) : null;
      out.push({
        date: key,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        attempts,
        accuracy,
      });
    }
    return out;
  }, [dailyLogs]);

  const activeDay = selectedIdx !== null ? days[selectedIdx] : days[days.length - 1];
  const maxAttempts = Math.max(10, ...days.map((d) => d.attempts));
  const width = 560;
  const height = 190;
  const padL = 32;
  const padR = 36;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const step = plotW / days.length;
  const barW = Math.min(20, step * 0.56);

  const linePoints = days
    .map((d, i) => {
      if (d.accuracy === null) return null;
      const x = padL + i * step + step / 2;
      const y = padT + plotH - (d.accuracy / 100) * plotH;
      return `${x},${y}`;
    })
    .filter(Boolean)
    .join(' ');

  return (
    <div className="db-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">近 14 天刷题量与正确率趋势</h3>
          <div className="mt-0.5 font-mono-code text-[10px]" style={{ color: 'var(--accent)' }}>
            {activeDay
              ? `${activeDay.date} / ${activeDay.attempts} 题${activeDay.accuracy !== null ? ` · 正确率 ${activeDay.accuracy}%` : ''}`
              : '--'}
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-[1px]" style={{ background: 'var(--ink-invert-bg)' }} />
            刷题量
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3.5" style={{ background: 'var(--accent)' }} />
            正确率 %
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="block w-full min-w-[360px]">
          {[0, 0.5, 1].map((r) => {
            const y = padT + plotH - r * plotH;
            return (
              <g key={r}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                />
                <text x={padL - 6} y={y + 3} fontSize={9.5} textAnchor="end" fill="var(--text-muted)">
                  {Math.round(maxAttempts * r)}
                </text>
                <text x={width - padR + 6} y={y + 3} fontSize={9.5} fill="var(--text-muted)">
                  {Math.round(r * 100)}%
                </text>
              </g>
            );
          })}

          {days.map((d, i) => {
            const x = padL + i * step + (step - barW) / 2;
            const barH = (d.attempts / maxAttempts) * plotH;
            const y = padT + plotH - barH;
            const isHighlighted = selectedIdx !== null ? i === selectedIdx : i === days.length - 1;
            return (
              <g
                key={d.date}
                className="cursor-pointer"
                onMouseEnter={() => setSelectedIdx(i)}
                onClick={() => setSelectedIdx(i)}
              >
                <rect
                  x={x}
                  y={d.attempts > 0 ? y : padT + plotH - 2}
                  width={barW}
                  height={d.attempts > 0 ? Math.max(3, barH) : 2}
                  rx={1}
                  fill={
                    isHighlighted
                      ? 'var(--accent)'
                      : d.attempts > 0
                        ? 'var(--ink-invert-bg)'
                        : 'var(--border)'
                  }
                  opacity={isHighlighted ? 0.95 : d.attempts > 0 ? 0.78 : 0.45}
                >
                  <title>
                    {d.date}：刷题 {d.attempts} 次
                    {d.accuracy !== null ? `，正确率 ${d.accuracy}%` : ''}
                  </title>
                </rect>
                {(i % 2 === 0 || i === days.length - 1) && (
                  <text
                    x={padL + i * step + step / 2}
                    y={height - 10}
                    fontSize={9.5}
                    textAnchor="middle"
                    fill={isHighlighted ? 'var(--accent)' : 'var(--text-muted)'}
                    fontWeight={isHighlighted ? 700 : 400}
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}

          {linePoints && (
            <polyline
              fill="none"
              stroke="var(--accent)"
              strokeWidth={1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={linePoints}
            />
          )}

          {days.map((d, i) => {
            if (d.accuracy === null) return null;
            const x = padL + i * step + step / 2;
            const y = padT + plotH - (d.accuracy / 100) * plotH;
            return (
              <circle
                key={`pt-${d.date}`}
                cx={x}
                cy={y}
                r={3}
                fill="var(--bg-surface)"
                stroke="var(--accent)"
                strokeWidth={2}
              >
                <title>{d.date}：正确率 {d.accuracy}%</title>
              </circle>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

const RADIAL_TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

export const DifficultyBreakdownCard: React.FC<{ stats: DifficultyStat[] }> = ({ stats }) => {
  const totalQ = stats.reduce((s, x) => s + x.total, 0);
  const totalMastered = stats.reduce((s, x) => s + x.mastered, 0);
  const radius = 44;
  const circ = 2 * Math.PI * radius;

  const meta: Record<'easy' | 'medium' | 'hard', { label: string; color: string }> = {
    easy: { label: '简单', color: 'var(--rhine-lime)' },
    medium: { label: '中等', color: 'var(--rhine-taupe)' },
    hard: { label: '困难', color: 'var(--ink-invert-bg)' },
  };

  let offsetAcc = 0;

  return (
    <div className="db-card flex flex-col p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">难度掌握分布</h3>
        <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
          {totalQ} Q
        </span>
      </div>
      <div className="flex flex-1 flex-wrap items-center justify-center gap-5 sm:flex-nowrap">
        <div className="relative h-36 w-36 shrink-0">
          <svg viewBox="0 0 140 140" className="h-full w-full">
            {/* 72 outer radial tick marks inspired by Rhine Terminal 2.0 Ledger Donut */}
            {RADIAL_TICKS.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const isMajor = deg % 30 === 0;
              const r1 = isMajor ? 58 : 60;
              const r2 = 64;
              return (
                <line
                  key={deg}
                  x1={70 + Math.cos(rad) * r1}
                  y1={70 + Math.sin(rad) * r1}
                  x2={70 + Math.cos(rad) * r2}
                  y2={70 + Math.sin(rad) * r2}
                  stroke="var(--text-muted)"
                  strokeOpacity={isMajor ? 0.55 : 0.25}
                  strokeWidth={isMajor ? 1.2 : 0.8}
                />
              );
            })}
            <circle
              cx={70}
              cy={70}
              r={54}
              fill="none"
              stroke="var(--border)"
              strokeWidth={1}
              strokeDasharray="2 3"
            />
            <g transform="rotate(-90 70 70)">
              <circle
                cx={70}
                cy={70}
                r={radius}
                fill="none"
                stroke="var(--bg-elevated)"
                strokeWidth={9}
              />
              {totalQ > 0 &&
                stats.map((s) => {
                  const seg = (s.mastered / totalQ) * circ;
                  const dashArray = `${Math.max(0, seg - 1.2)} ${circ - Math.max(0, seg - 1.2)}`;
                  const dashOffset = -offsetAcc;
                  offsetAcc += seg;
                  if (seg <= 0) return null;
                  return (
                    <circle
                      key={s.difficulty}
                      cx={70}
                      cy={70}
                      r={radius}
                      fill="none"
                      stroke={meta[s.difficulty].color}
                      strokeWidth={9}
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
            </g>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
              已掌握
            </span>
            <span className="font-mono-code text-xl font-bold leading-tight">{totalMastered}</span>
            <span className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
              / {totalQ}
            </span>
          </div>
        </div>

        <div className="w-full min-w-[146px] space-y-3">
          {stats.map((s) => {
            const pct = s.total > 0 ? Math.round((s.mastered / s.total) * 100) : 0;
            const info = meta[s.difficulty];
            const litCount = pct <= 0 ? 0 : Math.min(8, Math.ceil((pct / 100) * 8));
            return (
              <div key={s.difficulty}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    <span className="h-2 w-2 rounded-[1px]" style={{ background: info.color }} />
                    {info.label}
                  </span>
                  <span className="font-mono-code text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>{s.mastered}</strong>/{s.total}
                    {s.attempts > 0 ? ` · ${s.accuracy}%` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-8 gap-[3px]">
                  {Array.from({ length: 8 }, (_, idx) => (
                    <span
                      key={idx}
                      className="h-[4px]"
                      style={{
                        background: idx < litCount ? info.color : 'var(--border)',
                      }}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
