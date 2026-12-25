import React, { useEffect, useMemo, useState } from 'react';
import { Flag } from 'lucide-react';
import { cn } from '../../lib/utils';

export type SheetCellState =
  | 'unanswered'
  | 'answered'
  | 'correct'
  | 'wrong'
  | 'partial';

export interface SheetItem {
  id: string;
  state: SheetCellState;
  flagged?: boolean;
}

interface AnswerSheetProps {
  items: SheetItem[];
  currentIndex: number;
  onJump: (index: number) => void;
  title?: string;
  subtitle?: string;
  showLegend?: boolean;
  isExam?: boolean;
  cyberMode?: boolean;
  footer?: React.ReactNode;
}

const SHEET_PAGE_SIZE = 100;

export const AnswerSheet: React.FC<AnswerSheetProps> = React.memo(({
  items,
  currentIndex,
  onJump,
  title = '答题卡',
  subtitle,
  showLegend = true,
  isExam = false,
  cyberMode = false,
  footer,
}) => {
  const { doneCount, donePct } = useMemo(() => {
    let count = 0;
    for (const it of items) {
      if (it.state !== 'unanswered') count += 1;
    }
    return {
      doneCount: count,
      donePct: items.length > 0 ? Math.round((count / items.length) * 100) : 0,
    };
  }, [items]);

  const totalPages = Math.max(1, Math.ceil(items.length / SHEET_PAGE_SIZE));
  const currentPageForIdx = Math.min(
    totalPages - 1,
    Math.max(0, Math.floor(currentIndex / SHEET_PAGE_SIZE)),
  );
  const [page, setPage] = useState(currentPageForIdx);

  useEffect(() => {
    setPage(currentPageForIdx);
  }, [currentPageForIdx]);

  const safePage = Math.min(page, totalPages - 1);
  const startIdx = items.length > SHEET_PAGE_SIZE ? safePage * SHEET_PAGE_SIZE : 0;
  const endIdx =
    items.length > SHEET_PAGE_SIZE
      ? Math.min(items.length, startIdx + SHEET_PAGE_SIZE)
      : items.length;
  const visibleItems = useMemo(() => items.slice(startIdx, endIdx), [items, startIdx, endIdx]);

  return (
    <aside className="db-card flex flex-col overflow-hidden p-4">
      {cyberMode && <div className="cyber-card-topbar -mx-4 -mt-4 mb-3" />}
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
          {cyberMode && (
            <span className="rhine-micro cyber-glitch-text" style={{ color: '#00f0ff' }}>
              MATRIX //
            </span>
          )}
          {title}
        </span>
        <div className="flex items-center gap-2">
          {cyberMode && (
            <span
              className="font-mono-code text-[10px] font-bold"
              style={{ color: '#00f0ff' }}
              title={`已完成 ${doneCount} / ${items.length}`}
            >
              SYNC {donePct}%
            </span>
          )}
          {subtitle && (
            <span className="font-mono-code text-xs" style={{ color: 'var(--text-secondary)' }}>
              {subtitle}
            </span>
          )}
        </div>
      </div>

      {cyberMode && (
        <div className="cyber-progress-track mb-3 h-[3px]">
          <div className="cyber-progress-fill" style={{ width: `${donePct}%` }} />
        </div>
      )}

      {totalPages > 1 && (
        <div className="mb-2.5 flex flex-wrap gap-1">
          {Array.from({ length: totalPages }, (_, pIdx) => {
            const from = pIdx * SHEET_PAGE_SIZE + 1;
            const to = Math.min(items.length, (pIdx + 1) * SHEET_PAGE_SIZE);
            const active = pIdx === safePage;
            return (
              <button
                key={`sheet-p-${pIdx}`}
                type="button"
                onClick={() => setPage(pIdx)}
                className="rounded-[2px] border px-1.5 py-0.5 font-mono-code text-[10px] font-semibold transition-colors"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {from}-{to}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid max-h-[56vh] grid-cols-5 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-6 lg:grid-cols-5">
        {visibleItems.map((item, localIdx) => {
          const idx = startIdx + localIdx;
          const isCurrent = idx === currentIndex;
          let bg = 'var(--bg-elevated)';
          let color = 'var(--text-secondary)';
          let border = 'var(--border)';

          if (item.state === 'answered') {
            bg = 'var(--info-soft)';
            color = 'var(--info)';
            border = 'var(--info)';
          } else if (item.state === 'correct') {
            bg = 'var(--success-soft)';
            color = 'var(--success)';
            border = 'var(--success)';
          } else if (item.state === 'wrong') {
            bg = 'var(--hard-soft)';
            color = 'var(--hard)';
            border = 'var(--hard)';
          } else if (item.state === 'partial') {
            bg = 'var(--medium-soft)';
            color = 'var(--medium)';
            border = 'var(--medium)';
          }

          return (
            <button
              key={item.id + '_' + idx}
              type="button"
              onClick={() => onJump(idx)}
              className={cn(
                'relative flex h-9 items-center justify-center border font-mono-code text-xs font-semibold transition-transform hover:scale-105',
                cyberMode ? 'cyber-cell rounded-[2px]' : 'rounded-md',
                cyberMode && isCurrent && 'cyber-cell-current',
              )}
              style={{
                background: bg,
                color,
                borderColor: isCurrent ? 'var(--accent)' : border,
                boxShadow: !cyberMode && isCurrent ? '0 0 0 2px var(--accent-soft)' : undefined,
              }}
            >
              {idx + 1}
              {item.flagged && (
                <Flag
                  size={10}
                  className="absolute top-0.5 right-0.5"
                  style={{ color: 'var(--accent)', fill: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      {showLegend && (
        <div
          className="mt-4 flex flex-wrap gap-x-3 gap-y-1.5 border-t pt-3 text-[11px]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)' }} />
            未答
          </span>
          {isExam ? (
            <>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm border" style={{ background: 'var(--info-soft)', borderColor: 'var(--info)' }} />
                已答
              </span>
              <span className="flex items-center gap-1">
                <Flag size={11} style={{ color: 'var(--accent)', fill: 'var(--accent)' }} />
                待查
              </span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm border" style={{ background: 'var(--success-soft)', borderColor: 'var(--success)' }} />
                正确
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm border" style={{ background: 'var(--hard-soft)', borderColor: 'var(--hard)' }} />
                错误
              </span>
            </>
          )}
        </div>
      )}

      {footer && <div className="mt-4">{footer}</div>}
    </aside>
  );
});
