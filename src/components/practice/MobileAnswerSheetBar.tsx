import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Grid3X3, X } from 'lucide-react';
import { AnswerSheet, type SheetItem } from './AnswerSheet';

interface MobileAnswerSheetBarProps {
  items: SheetItem[];
  currentIndex: number;
  onJump: (index: number) => void;
  title?: string;
  isExam?: boolean;
  cyberMode?: boolean;
  drawerFooter?: React.ReactNode;
}

export const MobileAnswerSheetBar: React.FC<MobileAnswerSheetBarProps> = ({
  items,
  currentIndex,
  onJump,
  title = '答题卡',
  isExam = false,
  cyberMode = false,
  drawerFooter,
}) => {
  const [open, setOpen] = useState(false);

  const doneCount = useMemo(() => {
    let count = 0;
    for (const it of items) {
      if (it.state !== 'unanswered') count += 1;
    }
    return count;
  }, [items]);

  return (
    <div className="lg:hidden">
      {/* Fixed Bottom Thumb Bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
        style={{
          borderColor: 'var(--border)',
          background: 'var(--bg-surface)',
          boxShadow: '0 -6px 24px rgba(0, 0, 0, 0.2)',
        }}
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentIndex <= 0}
            onClick={() => onJump(Math.max(0, currentIndex - 1))}
            className="db-btn-ghost touch-target-opt flex min-h-[42px] items-center gap-1 px-3 text-xs font-semibold"
          >
            <ChevronLeft size={16} /> 上一题
          </button>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="touch-target-opt flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[3px] border px-3 font-mono-code text-xs font-bold transition-colors"
            style={{
              borderColor: 'var(--accent)',
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
            aria-label="打开答题卡抽屉"
          >
            <Grid3X3 size={14} />
            <span>
              {title} {currentIndex + 1}/{items.length}
            </span>
            <span className="opacity-75">· 已答 {doneCount}</span>
          </button>

          <button
            type="button"
            disabled={currentIndex >= items.length - 1}
            onClick={() => onJump(Math.min(items.length - 1, currentIndex + 1))}
            className="db-btn-ghost touch-target-opt flex min-h-[42px] items-center gap-1 px-3 text-xs font-semibold"
          >
            下一题 <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Slide-up Bottom Sheet Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/55"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            className="relative z-10 flex max-h-[80vh] flex-col rounded-t-xl border-t pb-[env(safe-area-inset-bottom)] shadow-2xl"
            style={{
              borderColor: 'var(--border)',
              background: 'var(--bg-surface)',
            }}
          >
            <div className="flex items-center justify-between border-b px-4 py-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Grid3X3 size={14} style={{ color: 'var(--accent)' }} />
                <span>
                  {title}（已完成 {doneCount}/{items.length}）
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="touch-target-opt flex h-8 w-8 items-center justify-center rounded-md border"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                aria-label="关闭答题卡"
              >
                <X size={15} />
              </button>
            </div>
            <div className="overflow-y-auto p-3">
              <AnswerSheet
                items={items}
                currentIndex={currentIndex}
                onJump={(idx) => {
                  onJump(idx);
                  setOpen(false);
                }}
                title={title}
                isExam={isExam}
                cyberMode={cyberMode}
                subtitle={`${doneCount}/${items.length}`}
                footer={drawerFooter}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
