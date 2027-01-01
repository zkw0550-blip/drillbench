import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  RotateCcw,
  Shuffle,
  Star,
} from 'lucide-react';
import type { Question, QuestionProgress } from '../../types';
import { extractKnowledgeFlashcard } from '../../lib/flashcards';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { shuffleArray } from '../../lib/utils';
import { DifficultyBadge, TypeBadge } from '../common/Badges';
import { RichContent } from '../common/RichContent';

export interface KnowledgeFlashcardDeckProps {
  questions: Question[];
  progressMap: Record<string, QuestionProgress>;
  swipeEnabled: boolean;
  shortcutsEnabled: boolean;
  onToggleBookmark: (id: string) => void;
  onToggleWrongBook: (id: string) => void;
  onAskGoodLearning: (q: Question, includeAnswer: boolean) => void | Promise<boolean>;
  notify: (text: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const KnowledgeFlashcardDeck: React.FC<KnowledgeFlashcardDeckProps> = ({
  questions,
  progressMap,
  swipeEnabled,
  shortcutsEnabled,
  onToggleBookmark,
  onToggleWrongBook,
  onAskGoodLearning,
  notify,
}) => {
  const [orderIds, setOrderIds] = useState<string[]>(() => questions.map((q) => q.id));
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<string>>(() => new Set());
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [showOptionsOnFront, setShowOptionsOnFront] = useState(false);
  const [showFullExplanation, setShowFullExplanation] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const qById = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  // Sync deck order when filtered question list changes
  const questionSig = useMemo(() => questions.map((q) => q.id).join(','), [questions]);
  useEffect(() => {
    setOrderIds(questions.map((q) => q.id));
    setCurrentIdx(0);
    setFlipped(false);
    setShowFullExplanation(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionSig]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const visibleIds = useMemo(() => {
    const valid = orderIds.filter((id) => qById.has(id));
    return onlyUnmastered ? valid.filter((id) => !masteredIds.has(id)) : valid;
  }, [orderIds, qById, onlyUnmastered, masteredIds]);

  const safeIdx = visibleIds.length > 0 ? Math.min(currentIdx, visibleIds.length - 1) : 0;
  const currentQ = visibleIds.length > 0 ? qById.get(visibleIds[safeIdx]) : undefined;
  const card = useMemo(
    () => (currentQ ? extractKnowledgeFlashcard(currentQ) : null),
    [currentQ],
  );
  const masteredCountInPool = useMemo(
    () => questions.filter((q) => masteredIds.has(q.id)).length,
    [questions, masteredIds],
  );
  const prog = currentQ ? progressMap[currentQ.id] : undefined;

  const goPrev = useCallback(() => {
    if (safeIdx <= 0) return;
    setCurrentIdx(safeIdx - 1);
    setFlipped(false);
    setShowFullExplanation(false);
    setCopiedPrompt(false);
  }, [safeIdx]);

  const goNext = useCallback(() => {
    if (safeIdx >= visibleIds.length - 1) return;
    setCurrentIdx(safeIdx + 1);
    setFlipped(false);
    setShowFullExplanation(false);
    setCopiedPrompt(false);
  }, [safeIdx, visibleIds.length]);

  const handleMarkAgain = useCallback(() => {
    if (!currentQ) return;
    // Remove from mastered if previously marked, and re-queue 3 cards later if possible
    setMasteredIds((prev) => {
      if (!prev.has(currentQ.id)) return prev;
      const next = new Set(prev);
      next.delete(currentQ.id);
      return next;
    });
    setOrderIds((prev) => {
      const idx = prev.indexOf(currentQ.id);
      if (idx === -1 || idx >= prev.length - 1) return prev;
      const next = prev.slice();
      next.splice(idx, 1);
      const insertAt = Math.min(next.length, idx + 3);
      next.splice(insertAt, 0, currentQ.id);
      return next;
    });
    setFlipped(false);
    setShowFullExplanation(false);
    setCopiedPrompt(false);
    notify('已安排稍后再次出现该卡片', 'info');
  }, [currentQ, notify]);

  const handleMarkMastered = useCallback(() => {
    if (!currentQ) return;
    setMasteredIds((prev) => {
      const next = new Set(prev);
      next.add(currentQ.id);
      return next;
    });
    setFlipped(false);
    setShowFullExplanation(false);
    setCopiedPrompt(false);
    if (!onlyUnmastered && safeIdx < visibleIds.length - 1) {
      setCurrentIdx(safeIdx + 1);
    }
  }, [currentQ, onlyUnmastered, safeIdx, visibleIds.length]);

  const handleShuffle = () => {
    setOrderIds((prev) => shuffleArray(prev.filter((id) => qById.has(id))));
    setCurrentIdx(0);
    setFlipped(false);
    setShowFullExplanation(false);
    notify('已打乱知识点卡片顺序', 'info');
  };

  const handleResetDeck = () => {
    setMasteredIds(new Set());
    setOnlyUnmastered(false);
    setOrderIds(questions.map((q) => q.id));
    setCurrentIdx(0);
    setFlipped(false);
    setShowFullExplanation(false);
    notify('已重置本轮卡片进度', 'info');
  };

  const handleCopyPrompt = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentQ) return;
    const ok = await onAskGoodLearning(currentQ, flipped);
    if (ok !== false) {
      setCopiedPrompt(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPrompt(false);
        copyTimerRef.current = null;
      }, 2000);
    }
  };

  useHorizontalSwipe({
    enabled: Boolean(swipeEnabled && visibleIds.length > 1),
    global: true,
    onSwipeLeft: goNext,
    onSwipeRight: goPrev,
  });

  useEffect(() => {
    if (!currentQ || !shortcutsEnabled) return;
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
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        goPrev();
      } else if (e.key === '1' && flipped) {
        e.preventDefault();
        handleMarkAgain();
      } else if (e.key === '2' && flipped) {
        e.preventDefault();
        handleMarkMastered();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onToggleBookmark(currentQ.id);
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        onToggleWrongBook(currentQ.id);
      } else if (e.key.toLowerCase() === 'g') {
        e.preventDefault();
        void onAskGoodLearning(currentQ, flipped);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    currentQ,
    shortcutsEnabled,
    flipped,
    goNext,
    goPrev,
    handleMarkAgain,
    handleMarkMastered,
    onToggleBookmark,
    onToggleWrongBook,
    onAskGoodLearning,
  ]);

  if (questions.length === 0) {
    return (
      <div className="db-card py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        当前筛选条件下没有可生成的知识点卡片，请调整科目或单元范围。
      </div>
    );
  }

  const pct = Math.round((masteredCountInPool / Math.max(1, questions.length)) * 100);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Deck Controls */}
      <div className="db-card flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-mono-code font-semibold" style={{ color: 'var(--text-primary)' }}>
            已标熟{' '}
            <strong style={{ color: 'var(--success)' }}>{masteredCountInPool}</strong> /{' '}
            {questions.length}
          </span>
          <div
            className="hidden h-1.5 w-24 overflow-hidden rounded-full sm:block"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${pct}%`, background: 'var(--success)' }}
            />
          </div>
          <span className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {pct}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowOptionsOnFront((v) => !v)}
            className="db-btn-ghost px-2.5 py-1 text-[11px]"
            style={
              showOptionsOnFront
                ? { borderColor: 'var(--info)', background: 'var(--info-soft)', color: 'var(--info)' }
                : undefined
            }
          >
            {showOptionsOnFront ? '隐藏正面选项' : '正面显示选项'}
          </button>
          <button
            type="button"
            onClick={() => {
              setOnlyUnmastered((v) => !v);
              setCurrentIdx(0);
              setFlipped(false);
            }}
            className="db-btn-ghost px-2.5 py-1 text-[11px]"
            style={
              onlyUnmastered
                ? {
                    borderColor: 'var(--accent)',
                    background: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }
                : undefined
            }
          >
            仅看未标熟
          </button>
          <button
            type="button"
            onClick={handleShuffle}
            className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px]"
          >
            <Shuffle size={12} /> 洗牌
          </button>
          <button
            type="button"
            onClick={handleResetDeck}
            className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px]"
          >
            <RotateCcw size={12} /> 重置
          </button>
        </div>
      </div>

      {/* Main Flashcard Surface */}
      {!currentQ || !card ? (
        <div className="db-card space-y-3 py-14 text-center">
          <CheckCircle2 size={32} className="mx-auto" style={{ color: 'var(--success)' }} />
          <div className="text-sm font-semibold">太棒了，当前筛选卡片已全部标熟！</div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOnlyUnmastered(false);
                setCurrentIdx(0);
              }}
              className="db-btn-ghost px-3.5 py-1.5 text-xs"
            >
              查看全部卡片
            </button>
            <button
              type="button"
              onClick={handleResetDeck}
              className="db-btn-primary px-3.5 py-1.5 text-xs"
            >
              再过一遍
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            role="button"
            tabIndex={0}
            data-testid="flashcard-surface"
            onClick={() => setFlipped((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setFlipped((v) => !v);
              }
            }}
            className="db-card flex min-h-[340px] cursor-pointer flex-col justify-between overflow-hidden transition-colors select-none"
            style={{
              borderColor: flipped ? 'var(--accent)' : 'var(--border)',
            }}
          >
            {/* Card Header */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 sm:px-5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-[2px] px-2 py-0.5 font-mono-code text-[10px] font-bold"
                  style={{
                    background: flipped ? 'var(--accent-soft)' : 'var(--info-soft)',
                    color: flipped ? 'var(--accent)' : 'var(--info)',
                  }}
                >
                  {flipped ? '背面 · 核心要点' : '正面 · 问题'}
                </span>
                <TypeBadge type={card.type} compact />
                <DifficultyBadge difficulty={card.difficulty} compact />
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {card.subject}
                  {card.chapter ? ` · ${card.chapter}` : ''}
                </span>
                {masteredIds.has(currentQ.id) && (
                  <span
                    className="rounded-[2px] px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
                  >
                    已标熟
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="mr-1 font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {safeIdx + 1} / {visibleIds.length}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(currentQ.id);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded border hover:bg-[var(--bg-hover)]"
                  style={{
                    borderColor: prog?.bookmarked ? 'var(--accent)' : 'var(--border)',
                    color: prog?.bookmarked ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                  title="收藏 (F)"
                >
                  <Star size={13} style={prog?.bookmarked ? { fill: 'var(--accent)' } : undefined} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleWrongBook(currentQ.id);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded border hover:bg-[var(--bg-hover)]"
                  style={{
                    borderColor: prog?.inWrongBook ? 'var(--hard)' : 'var(--border)',
                    color: prog?.inWrongBook ? 'var(--hard)' : 'var(--text-secondary)',
                  }}
                  title="加入/移出错题本 (W)"
                >
                  <AlertTriangle size={13} />
                </button>
              </div>
            </div>

            {/* Card Body */}
            <div className="flex-1 space-y-4 p-5 sm:p-7">
              {!flipped ? (
                <div className="space-y-4">
                  <div className="q-stem-text leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    <RichContent content={card.frontPrompt} />
                  </div>
                  {showOptionsOnFront && currentQ.options.length > 0 && (
                    <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                      {currentQ.options.map((opt) => (
                        <div
                          key={opt.key}
                          className="q-opt-text flex items-start gap-2 rounded border px-3 py-2 text-xs"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            background: 'var(--bg-elevated)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <span className="font-mono-code font-bold">{opt.key}.</span>
                          <div className="min-w-0 flex-1">
                            <RichContent content={opt.text} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Answer Summary Highlight */}
                  <div
                    className="space-y-1.5 rounded-lg border p-3.5"
                    style={{ borderColor: 'var(--success)', background: 'var(--success-soft)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold" style={{ color: 'var(--success)' }}>
                        核心结论 / 正确答案
                      </span>
                      {card.textbookRef && (
                        <span
                          className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 font-mono-code text-[10px] font-semibold"
                          style={{
                            borderColor: 'var(--rhine-gold)',
                            background: 'var(--medium-soft)',
                            color: 'var(--rhine-gold)',
                          }}
                        >
                          <BookOpen size={10} />
                          {card.textbookRef}
                        </span>
                      )}
                    </div>
                    <div
                      className="q-stem-text whitespace-pre-line font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <RichContent content={card.answerSummary} />
                    </div>
                  </div>

                  {/* Extracted Key Takeaways */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      解析要点
                    </div>
                    <ul className="space-y-1.5 pl-4 text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                      {card.keyTakeaways.map((point, i) => (
                        <li key={i} className="q-exp-text list-disc">
                          <RichContent content={point} />
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Optional Full Explanation Toggle */}
                  {card.fullExplanation && card.fullExplanation.length > 60 && (
                    <div className="border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowFullExplanation((v) => !v);
                        }}
                        className="text-[11px] font-medium underline"
                        style={{ color: 'var(--info)' }}
                      >
                        {showFullExplanation ? '收起完整原解析' : '查看完整原解析'}
                      </button>
                      {showFullExplanation && (
                        <div
                          className="q-exp-text mt-2 rounded border p-3 text-xs"
                          style={{
                            borderColor: 'var(--border)',
                            background: 'var(--bg-elevated)',
                          }}
                        >
                          <RichContent content={card.fullExplanation} />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={(e) => void handleCopyPrompt(e)}
                      className="flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1 text-[11px] font-medium"
                      style={{
                        borderColor: copiedPrompt ? 'var(--success)' : 'var(--info)',
                        background: copiedPrompt ? 'var(--success-soft)' : 'var(--info-soft)',
                        color: copiedPrompt ? 'var(--success)' : 'var(--info)',
                      }}
                    >
                      {copiedPrompt ? <Check size={12} /> : <Copy size={12} />}
                      {copiedPrompt ? '已复制，去 Antigravity 粘贴' : '复制 Good Learning 解析提示词'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Card Footer Hint */}
            <div
              className="flex items-center justify-between border-t px-4 py-2 text-[11px] sm:px-5"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Eye size={12} />
                {flipped ? '点击卡片翻回正面 · 按 1 稍后再看 / 2 标熟' : '点击卡片或按 Space 翻转查看核心要点'}
              </span>
              <span className="hidden sm:inline">← 全屏左右滑动切卡 →</span>
            </div>
          </div>

          {/* Bottom Navigation & Self-Rating Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={goPrev}
              className="db-btn-ghost flex min-h-[42px] items-center gap-1 px-4 text-xs disabled:opacity-40"
            >
              <ChevronLeft size={14} /> 上一张
            </button>

            <div className="flex items-center gap-2">
              {!flipped ? (
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="db-btn-primary min-h-[42px] px-6 text-xs font-semibold"
                >
                  显示要点 (Space)
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleMarkAgain}
                    className="min-h-[42px] rounded-md border px-4 text-xs font-semibold"
                    style={{
                      borderColor: 'var(--hard)',
                      background: 'var(--hard-soft)',
                      color: 'var(--hard)',
                    }}
                  >
                    没记住 (1)
                  </button>
                  <button
                    type="button"
                    onClick={handleMarkMastered}
                    className="min-h-[42px] rounded-md border px-4 text-xs font-semibold"
                    style={{
                      borderColor: 'var(--success)',
                      background: 'var(--success-soft)',
                      color: 'var(--success)',
                    }}
                  >
                    记住了（标熟） (2)
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={safeIdx >= visibleIds.length - 1}
              onClick={goNext}
              className="db-btn-ghost flex min-h-[42px] items-center gap-1 px-4 text-xs disabled:opacity-40"
            >
              下一张 <ChevronRight size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
};
