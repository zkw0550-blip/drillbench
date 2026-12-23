import React, { useMemo, useState } from 'react';
import type { DailyActivity } from '../../types';
import { formatDateKey } from '../../lib/utils';

interface ActivityHeatmapProps {
  dailyLogs: Record<string, DailyActivity>;
  weeks?: number;
}

interface DayCell {
  date: string;
  attempts: number;
  correct: number;
  level: 0 | 1 | 2 | 3 | 4;
  future: boolean;
}

function getLevel(attempts: number): 0 | 1 | 2 | 3 | 4 {
  if (attempts <= 0) return 0;
  if (attempts <= 5) return 1;
  if (attempts <= 15) return 2;
  if (attempts <= 30) return 3;
  return 4;
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({ dailyLogs, weeks = 26 }) => {
  const [hovered, setHovered] = useState<{
    cell: DayCell;
    x: number;
    y: number;
  } | null>(null);

  const { columns, monthLabels, totalAttempts, activeDays } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTime = today.getTime();
    const endDow = today.getDay(); // 0=Sun..6=Sat
    const start = new Date(today);
    start.setDate(start.getDate() - (weeks - 1) * 7 - endDow);

    const cols: DayCell[][] = [];
    const labels: Array<{ colIdx: number; label: string }> = [];
    let lastMonth = -1;
    let lastLabelCol = -4;
    let total = 0;
    let active = 0;

    for (let w = 0; w < weeks; w++) {
      const col: DayCell[] = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + d);
        const key = formatDateKey(cur);
        const log = dailyLogs[key];
        const attempts = log?.attempts ?? 0;
        const correct = log?.correct ?? 0;
        const future = cur.getTime() > todayTime;
        if (!future) {
          total += attempts;
          if (attempts > 0) active += 1;
        }
        if (d === 0 && cur.getMonth() !== lastMonth && !future) {
          lastMonth = cur.getMonth();
          if (w - lastLabelCol >= 3) {
            labels.push({ colIdx: w, label: `${cur.getMonth() + 1}月` });
            lastLabelCol = w;
          }
        }
        col.push({ date: key, attempts, correct, level: getLevel(attempts), future });
      }
      cols.push(col);
    }

    return { columns: cols, monthLabels: labels, totalAttempts: total, activeDays: active };
  }, [dailyLogs, weeks]);

  const cellSize = 13;
  const gap = 3;
  const labelWidth = 22;
  const topOffset = 18;
  const svgWidth = labelWidth + columns.length * (cellSize + gap);
  const svgHeight = topOffset + 7 * (cellSize + gap);

  const levelColor: Record<number, string> = {
    0: 'var(--heat-0)',
    1: 'var(--heat-1)',
    2: 'var(--heat-2)',
    3: 'var(--heat-3)',
    4: 'var(--heat-4)',
  };

  return (
    <div className="db-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">刷题打卡热力图</h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            近 {weeks} 周累计刷题{' '}
            <span className="font-mono-code font-semibold" style={{ color: 'var(--text-primary)' }}>
              {totalAttempts}
            </span>{' '}
            次 · 活跃{' '}
            <span className="font-mono-code font-semibold" style={{ color: 'var(--text-primary)' }}>
              {activeDays}
            </span>{' '}
            天
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span>少</span>
          {[0, 1, 2, 3, 4].map((lv) => (
            <span
              key={lv}
              className="h-3 w-3 rounded-[2px]"
              style={{ background: levelColor[lv] }}
            />
          ))}
          <span>多</span>
        </div>
      </div>

      <div className="relative overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="block w-full min-w-[420px]"
          style={{ maxWidth: `${svgWidth * 1.4}px` }}
          onMouseLeave={() => setHovered(null)}
        >
          {monthLabels.map((m) => (
            <text
              key={`${m.colIdx}-${m.label}`}
              x={labelWidth + m.colIdx * (cellSize + gap)}
              y={11}
              fontSize={10}
              fill="var(--text-muted)"
            >
              {m.label}
            </text>
          ))}

          {[
            { row: 1, text: '一' },
            { row: 3, text: '三' },
            { row: 5, text: '五' },
          ].map((item) => (
            <text
              key={item.text}
              x={2}
              y={topOffset + item.row * (cellSize + gap) + 10}
              fontSize={10}
              fill="var(--text-muted)"
            >
              {item.text}
            </text>
          ))}

          {columns.map((col, wIdx) =>
            col.map((cell, dIdx) => {
              if (cell.future) return null;
              const x = labelWidth + wIdx * (cellSize + gap);
              const y = topOffset + dIdx * (cellSize + gap);
              return (
                <rect
                  key={cell.date}
                  x={x}
                  y={y}
                  width={cellSize}
                  height={cellSize}
                  rx={2.5}
                  fill={levelColor[cell.level]}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    const cr = e.currentTarget.getBoundingClientRect();
                    if (rect) {
                      setHovered({
                        cell,
                        x: cr.left - rect.left + cr.width / 2,
                        y: cr.top - rect.top,
                      });
                    }
                  }}
                />
              );
            }),
          )}
        </svg>

        {hovered && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border px-2.5 py-1.5 text-[11px] whitespace-nowrap shadow-lg"
            style={{
              left: Math.max(70, hovered.x),
              top: Math.max(24, hovered.y - 6),
              background: 'var(--bg-surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="font-mono-code font-semibold">{hovered.cell.date}</div>
            <div style={{ color: 'var(--text-secondary)' }}>
              {hovered.cell.attempts > 0
                ? `刷题 ${hovered.cell.attempts} 次 · 正确率 ${Math.round((hovered.cell.correct / hovered.cell.attempts) * 100)}%`
                : '当日暂无记录'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
