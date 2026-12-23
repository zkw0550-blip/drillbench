import React, { useMemo } from 'react';
import type { DailyActivity } from '../../types';
import type { DifficultyStat } from '../../lib/scoring';
import { formatDateKey } from '../../lib/utils';

export const TrendChart: React.FC<{ dailyLogs: Record<string, DailyActivity> }> = ({
  dailyLogs,
}) => {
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
        <h3 className="text-sm font-semibold">近 14 天刷题量与正确率趋势</h3>
        <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--info)' }} />
            刷题量
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3.5 rounded-full" style={{ background: 'var(--accent)' }} />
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
            return (
              <g key={d.date}>
                <rect
                  x={x}
                  y={d.attempts > 0 ? y : padT + plotH - 2}
                  width={barW}
                  height={d.attempts > 0 ? Math.max(3, barH) : 2}
                  rx={3}
                  fill={d.attempts > 0 ? 'var(--info)' : 'var(--border)'}
                  opacity={d.attempts > 0 ? 0.8 : 0.45}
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
                    fill="var(--text-muted)"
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
              strokeWidth={2}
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
                r={3.2}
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

export const DifficultyBreakdownCard: React.FC<{ stats: DifficultyStat[] }> = ({ stats }) => {
  const totalQ = stats.reduce((s, x) => s + x.total, 0);
  const totalMastered = stats.reduce((s, x) => s + x.mastered, 0);
  const radius = 44;
  const circ = 2 * Math.PI * radius;

  const meta: Record<'easy' | 'medium' | 'hard', { label: string; color: string }> = {
    easy: { label: '简单', color: 'var(--easy)' },
    medium: { label: '中等', color: 'var(--medium)' },
    hard: { label: '困难', color: 'var(--hard)' },
  };

  let offsetAcc = 0;

  return (
    <div className="db-card flex flex-col p-4 sm:p-5">
      <h3 className="mb-3 text-sm font-semibold">难度掌握分布</h3>
      <div className="flex flex-1 flex-wrap items-center justify-center gap-5 sm:flex-nowrap">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
            <circle
              cx={55}
              cy={55}
              r={radius}
              fill="none"
              stroke="var(--bg-elevated)"
              strokeWidth={10}
            />
            {totalQ > 0 &&
              stats.map((s) => {
                const seg = (s.mastered / totalQ) * circ;
                const dashArray = `${seg} ${circ - seg}`;
                const dashOffset = -offsetAcc;
                offsetAcc += seg;
                if (seg <= 0) return null;
                return (
                  <circle
                    key={s.difficulty}
                    cx={55}
                    cy={55}
                    r={radius}
                    fill="none"
                    stroke={meta[s.difficulty].color}
                    strokeWidth={10}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono-code text-xl font-bold">{totalMastered}</span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              / {totalQ} 已掌握
            </span>
          </div>
        </div>

        <div className="w-full min-w-[150px] space-y-2.5">
          {stats.map((s) => {
            const pct = s.total > 0 ? Math.round((s.mastered / s.total) * 100) : 0;
            const info = meta[s.difficulty];
            return (
              <div key={s.difficulty}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium" style={{ color: info.color }}>
                    {info.label}
                  </span>
                  <span className="font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>{s.mastered}</strong>/{s.total}
                    {s.attempts > 0 ? ` · ${s.accuracy}%` : ''}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, background: info.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
