import React from 'react';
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

export const AnswerSheet: React.FC<AnswerSheetProps> = ({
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
  const doneCount = items.filter((it) => it.state !== 'unanswered').length;
  const donePct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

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

      <div className="grid max-h-[56vh] grid-cols-5 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-6 lg:grid-cols-5">
        {items.map((item, idx) => {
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
};
