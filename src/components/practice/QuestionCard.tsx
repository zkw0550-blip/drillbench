import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  PenTool,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  ConfusionPair,
  MistakeReason,
  Question,
  QuestionProgress,
  ReaderFontScale,
  ReaderLineHeight,
  SketchStroke,
  SRSRating,
} from '../../types';
import { useSettings } from '../../store/AppContext';
import { previewIntervals } from '../../lib/srs';
import { evaluateAnswer } from '../../lib/scoring';
import { questionHexTag } from '../../lib/cyberFx';
import {
  matchConfusionPairsForQuestion,
  MISTAKE_REASON_LIST,
} from '../../lib/mistakeInsights';
import { extractTextbookRef, stripLeadingTextbookTag } from '../../lib/textbookRef';
import { RHINE_THEME_MODES } from '../../lib/rhineTheme';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { cn } from '../../lib/utils';
import { DifficultyBadge, formatAnswerDisplay, TypeBadge } from '../common/Badges';
import { Modal } from '../common/Modal';
import { RichContent } from '../common/RichContent';
import { QuestionSketchPad } from './QuestionSketchPad';

export interface QuestionCardProps {
  question: Question;
  progress?: QuestionProgress;
  index: number;
  total: number;
  mode: 'practice' | 'exam' | 'recite' | 'review';
  selectedAnswer: string[];
  submitted?: boolean;
  revealed?: boolean;
  flagged?: boolean;
  onSelectOption: (key: string) => void;
  onSubmit?: () => void;
  onToggleReveal?: () => void;
  onToggleFlag?: () => void;
  onToggleBookmark: () => void;
  onToggleWrongBook: () => void;
  onEditQuestion?: () => void;
  onDeleteQuestion?: () => void | Promise<void>;
  onGradeSRS?: (rating: SRSRating) => void;
  onAskGemini?: () => void | Promise<boolean>;
  onPrev?: () => void;
  onNext?: () => void;
  onlyExplainMode?: boolean;
  autoRemovedHint?: boolean;
  fastMode?: boolean;
  isHistoricalTrace?: boolean;
  onRedoQuestion?: () => void;
  onSetMistakeReason?: (reason: MistakeReason | undefined) => void;
  confusionPairs?: ConfusionPair[];
  onSaveConfusionPair?: (pair: Omit<ConfusionPair, 'id' | 'createdAt'>) => void;
  onSaveSketch?: (strokes: SketchStroke[]) => void;
  swipeEnabled?: boolean;
  cyberMode?: boolean;
  extraFooter?: React.ReactNode;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  progress,
  index,
  total,
  mode,
  selectedAnswer,
  submitted = false,
  revealed = false,
  flagged = false,
  onSelectOption,
  onSubmit,
  onToggleReveal,
  onToggleFlag,
  onToggleBookmark,
  onToggleWrongBook,
  onEditQuestion,
  onDeleteQuestion,
  onGradeSRS,
  onAskGemini,
  onPrev,
  onNext,
  onlyExplainMode = false,
  autoRemovedHint = false,
  fastMode = false,
  isHistoricalTrace = false,
  onRedoQuestion,
  onSetMistakeReason,
  confusionPairs,
  onSaveConfusionPair,
  onSaveSketch,
  swipeEnabled = false,
  cyberMode = false,
  extraFooter,
}) => {
  const { settings: readerSettings, updateSettings } = useSettings();
  const [showContrastManual, setShowContrastManual] = useState(false);
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [sketchEditing, setSketchEditing] = useState(false);
  const [sketchVisible, setSketchVisible] = useState(true);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  const handleAskGoodLearning = async () => {
    if (!onAskGemini) return;
    const ok = await onAskGemini();
    if (ok !== false) {
      setPromptCopied(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => {
        setPromptCopied(false);
        copiedTimerRef.current = null;
      }, 2000);
    }
  };

  useEffect(() => {
    setShowContrastManual(false);
    setSketchEditing(false);
    setFontMenuOpen(false);
    setDeleteConfirmOpen(false);
    setPromptCopied(false);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
    if (
      document.activeElement instanceof HTMLElement &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
    ) {
      document.activeElement.blur();
    }
  }, [question.id]);

  const showResult =
    mode === 'recite'
      ? revealed
      : mode === 'practice' || mode === 'review'
        ? submitted || revealed
        : false;

  const evalRes = submitted ? evaluateAnswer(question, selectedAnswer) : null;
  const srsPreview = mode === 'practice' || mode === 'review' ? previewIntervals(progress?.srs) : null;
  const textbookRef = useMemo(
    () => extractTextbookRef(question),
    [question],
  );
  const explanationDisplay = useMemo(
    () =>
      textbookRef && question.explanation
        ? stripLeadingTextbookTag(question.explanation) || question.explanation
        : question.explanation,
    [textbookRef, question.explanation],
  );
  const matchedConfusion = useMemo(
    () =>
      showResult
        ? matchConfusionPairsForQuestion(question, confusionPairs ?? [], 2)
        : [],
    [showResult, question, confusionPairs],
  );
  const autoExpandConfusion = Boolean(evalRes && !evalRes.isCorrect && matchedConfusion.length > 0);
  const showConfusionPanel = autoExpandConfusion || showContrastManual;
  const swipeHandlers = useHorizontalSwipe({
    enabled: Boolean(
      swipeEnabled && !sketchEditing && !deleteConfirmOpen && !fontMenuOpen && (onPrev || onNext),
    ),
    global: true,
    onSwipeLeft: () => {
      if (onNext && index < total - 1) onNext();
    },
    onSwipeRight: () => {
      if (onPrev && index > 0) onPrev();
    },
  });
  void swipeHandlers;

  return (
    <div
      className="db-card flex flex-col overflow-hidden"
      data-sketch-editing={sketchEditing ? 'true' : undefined}
    >
      {cyberMode && <div className="cyber-card-topbar" />}
      {/* Header Meta */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center font-mono-code text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {cyberMode && (
              <span
                className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: '#00f0ff', boxShadow: '0 0 8px #00f0ff' }}
              />
            )}
            <span
              className="rhine-micro mr-1"
              style={{ color: cyberMode ? '#00f0ff' : 'var(--text-muted)' }}
            >
              {cyberMode ? 'NODE //' : 'SPECIMEN //'}
            </span>
            {index + 1} / {total}
            {cyberMode && (
              <span
                className="ml-2 rounded-[2px] border px-1.5 py-0.5 font-mono-code text-[9px] tracking-wider"
                style={{
                  borderColor: 'rgba(0, 240, 255, 0.28)',
                  background: 'rgba(0, 240, 255, 0.06)',
                  color: 'rgba(0, 240, 255, 0.78)',
                }}
              >
                {questionHexTag(question.id)}
              </span>
            )}
          </span>
          <TypeBadge type={question.type} />
          <DifficultyBadge difficulty={question.difficulty} />
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {question.subject}
            {question.chapter ? ` · ${question.chapter}` : ''}
          </span>
          {progress && progress.attempts > 0 && mode !== 'exam' && (
            <span className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
              已刷 {progress.attempts} 次（错 {progress.wrongCount}）
            </span>
          )}
        </div>

        <div className="relative flex items-center gap-1">
          {/* Reader Typography Aa Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setFontMenuOpen((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-md border font-mono-code text-[11px] font-bold transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: fontMenuOpen ? 'var(--accent)' : 'var(--border)',
                background: fontMenuOpen ? 'var(--accent-soft)' : 'transparent',
                color: fontMenuOpen ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="调节字号与行距"
              aria-label="调节字号与行距"
            >
              Aa
            </button>
            {fontMenuOpen && (
              <div
                className="absolute top-9 left-0 z-30 w-52 space-y-2.5 rounded-md border p-3 shadow-xl lg:right-0 lg:left-auto"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              >
                <div>
                  <div className="mb-1 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    字号大小
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'sm', label: '小' },
                        { id: 'md', label: '标' },
                        { id: 'lg', label: '大' },
                        { id: 'xl', label: '特' },
                      ] as Array<{ id: ReaderFontScale; label: string }>
                    ).map((opt) => {
                      const active = readerSettings.readerFontScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettings({ readerFontScale: opt.id })}
                          className="rounded-[2px] border py-1 text-[11px] font-semibold"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    行距密度
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'compact', label: '紧凑' },
                        { id: 'normal', label: '舒适' },
                        { id: 'relaxed', label: '宽松' },
                      ] as Array<{ id: ReaderLineHeight; label: string }>
                    ).map((opt) => {
                      const active = readerSettings.readerLineHeight === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettings({ readerLineHeight: opt.id })}
                          className="rounded-[2px] border py-1 text-[11px] font-semibold"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="mb-1 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    阅读主题（含护眼）
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {RHINE_THEME_MODES.map((m) => {
                      const active = readerSettings.theme === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            updateSettings({
                              theme: m.id,
                              ...(m.eyeCare ? { cyberPracticeMode: false } : {}),
                            })
                          }
                          title={m.description}
                          className="rounded-[2px] border py-1 text-[11px] font-semibold"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {m.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {onSaveSketch && (
            <button
              type="button"
              onClick={() => {
                if (sketchEditing) {
                  setSketchEditing(false);
                } else {
                  setSketchVisible(true);
                  setSketchEditing(true);
                }
              }}
              className="relative flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: sketchEditing
                  ? 'var(--accent)'
                  : progress?.sketch?.length
                    ? 'var(--info)'
                    : 'var(--border)',
                background: sketchEditing ? 'var(--accent-soft)' : 'transparent',
                color: sketchEditing
                  ? 'var(--accent)'
                  : progress?.sketch?.length
                    ? 'var(--info)'
                    : 'var(--text-secondary)',
              }}
              title={sketchEditing ? '完成手写批注' : '手写笔 / 荧光笔批注'}
              aria-label="手写批注"
            >
              <PenTool size={14} />
              {Boolean(progress?.sketch?.length) && !sketchEditing && (
                <span
                  className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full"
                  style={{ background: 'var(--info)' }}
                />
              )}
            </button>
          )}
          {onSaveSketch && Boolean(progress?.sketch?.length) && !sketchEditing && (
            <button
              type="button"
              onClick={() => setSketchVisible((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)]"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              title={sketchVisible ? '隐藏手写批注' : '显示手写批注'}
            >
              {sketchVisible ? <Eye size={13} /> : <EyeOff size={13} />}
            </button>
          )}

          {mode !== 'exam' && onAskGemini && (
            <button
              type="button"
              onClick={() => void handleAskGoodLearning()}
              className={cn(
                'flex h-8 items-center gap-1 rounded-[3px] border px-2 text-xs font-medium transition-colors hover:opacity-90',
                cyberMode && 'cyber-ai-btn',
              )}
              style={{
                borderColor: promptCopied ? 'var(--success)' : 'var(--info)',
                background: promptCopied ? 'var(--success-soft)' : 'var(--info-soft)',
                color: promptCopied ? 'var(--success)' : 'var(--info)',
              }}
              title="复制 Good Learning 提示词，粘贴到 Antigravity 分析本题 (G)"
            >
              {promptCopied ? <Check size={13} /> : <Copy size={13} />}
              <span className="hidden sm:inline">{promptCopied ? '已复制' : 'Good Learning'}</span>
            </button>
          )}
          {mode === 'exam' && onToggleFlag && (
            <button
              type="button"
              onClick={onToggleFlag}
              className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors"
              style={{
                borderColor: flagged ? 'var(--accent)' : 'var(--border)',
                background: flagged ? 'var(--accent-soft)' : 'transparent',
                color: flagged ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title="标记待查 (M)"
            >
              <Flag size={13} style={flagged ? { fill: 'var(--accent)' } : undefined} />
              <span>{flagged ? '已标记' : '标记'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleBookmark}
            className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: progress?.bookmarked ? 'var(--accent)' : 'var(--border)',
              background: progress?.bookmarked ? 'var(--accent-soft)' : 'transparent',
              color: progress?.bookmarked ? 'var(--accent)' : 'var(--text-secondary)',
            }}
            title={progress?.bookmarked ? '取消收藏 (F)' : '收藏题目 (F)'}
          >
            <Star size={14} style={progress?.bookmarked ? { fill: 'var(--accent)' } : undefined} />
          </button>
          {mode !== 'exam' && (
            <button
              type="button"
              onClick={onToggleWrongBook}
              className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: progress?.inWrongBook ? 'var(--hard)' : 'var(--border)',
                background: progress?.inWrongBook ? 'var(--hard-soft)' : 'transparent',
                color: progress?.inWrongBook ? 'var(--hard)' : 'var(--text-secondary)',
              }}
              title={progress?.inWrongBook ? '移出错题本 (W)' : '加入错题本 (W)'}
            >
              <AlertTriangle size={14} />
            </button>
          )}
          {onEditQuestion && (
            <button
              type="button"
              onClick={onEditQuestion}
              className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)]"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              title="编辑题目"
            >
              <Edit3 size={14} />
            </button>
          )}
          {mode !== 'exam' && onDeleteQuestion && (
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors hover:bg-[var(--hard-soft)]"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              title="从题库删去本题"
              aria-label="从题库删去本题"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="relative space-y-5 p-4 sm:p-6">
        {onSaveSketch && (
          <QuestionSketchPad
            strokes={progress?.sketch ?? []}
            editing={sketchEditing}
            visible={sketchVisible}
            onChange={onSaveSketch}
            onCloseEditing={() => setSketchEditing(false)}
          />
        )}

        {/* Stem */}
        <div
          className={cn('q-stem-text', cyberMode && 'cyber-stem-box')}
          style={{ color: 'var(--text-primary)' }}
        >
          <RichContent content={question.stem} />
        </div>

        {/* Tags */}
        {question.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {question.tags.map((tag) => (
              <span
                key={tag}
                className="rounded px-2 py-0.5 text-[11px]"
                style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Options */}
        {!(mode === 'recite' && onlyExplainMode) && (
          <div key={question.id} className="space-y-2.5">
            {question.options.map((opt, idx) => {
              const isSelected = selectedAnswer.includes(opt.key);
              const isCorrectOpt = question.answer.includes(opt.key);

              let borderColor = 'var(--border)';
              let background = 'var(--bg-elevated)';
              let keyBg = 'var(--bg-surface)';
              let keyColor = 'var(--text-secondary)';
              let keyBorder = 'var(--border)';

              if (showResult) {
                if (isCorrectOpt) {
                  borderColor = 'var(--success)';
                  background = 'var(--success-soft)';
                  keyBg = 'var(--success)';
                  keyColor = cyberMode ? '#050811' : '#ffffff';
                  keyBorder = 'var(--success)';
                } else if (isSelected && !isCorrectOpt) {
                  borderColor = 'var(--hard)';
                  background = 'var(--hard-soft)';
                  keyBg = 'var(--hard)';
                  keyColor = '#fff';
                  keyBorder = 'var(--hard)';
                }
              } else if (isSelected) {
                borderColor = 'var(--accent)';
                background = 'var(--accent-soft)';
                keyBg = 'var(--accent)';
                keyColor = 'var(--accent-fg)';
                keyBorder = 'var(--accent)';
              }

              const clickable = mode === 'exam' || (!showResult && mode !== 'recite');

              return (
                <button
                  key={`${question.id}-${opt.key}`}
                  type="button"
                  disabled={!clickable}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (clickable) onSelectOption(opt.key);
                  }}
                  className={cn(
                    'touch-target-opt flex min-h-[54px] w-full items-start gap-3 rounded-[3px] border px-4 py-3.5 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] lg:min-h-[46px] lg:px-3.5 lg:py-3',
                    clickable && 'cursor-pointer opt-hoverable',
                    cyberMode && 'cyber-option',
                    cyberMode && showResult && isCorrectOpt && 'cyber-option-correct',
                    cyberMode && showResult && isSelected && !isCorrectOpt && 'cyber-option-wrong',
                    cyberMode && !showResult && isSelected && 'cyber-option-selected',
                  )}
                  style={{ borderColor, background }}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] font-mono-code text-xs font-bold transition-colors lg:h-6 lg:w-6',
                      cyberMode && 'cyber-keycap',
                    )}
                    style={{
                      background: keyBg,
                      color: keyColor,
                      border: `1px solid ${keyBorder}`,
                    }}
                  >
                    {opt.key}
                  </span>
                  <div className="q-opt-text min-w-0 flex-1" style={{ color: 'var(--text-primary)' }}>
                    <RichContent content={opt.text} />
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 self-center">
                    {showResult && isCorrectOpt && (
                      <CheckCircle2 size={17} style={{ color: 'var(--success)' }} />
                    )}
                    {showResult && isSelected && !isCorrectOpt && (
                      <XCircle size={17} style={{ color: 'var(--hard)' }} />
                    )}
                    {!showResult && mode !== 'recite' && (
                      <span className="hidden text-[10px] font-mono-code sm:inline" style={{ color: 'var(--text-muted)' }}>
                        {cyberMode ? `[${idx + 1}]` : idx + 1}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Primary Action Row (Submit / Reveal) */}
        {mode === 'practice' && !showResult && (
          <div className="flex flex-wrap items-center gap-2.5">
            {fastMode && question.type !== 'multiple' ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-2 text-xs font-semibold',
                  cyberMode && 'cyber-hyper-armed font-mono-code tracking-wider',
                )}
                style={{
                  borderColor: 'var(--accent)',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Zap size={13} />
                {cyberMode ? 'HYPER-DRILL ARMED // 点选即刻判分' : '快刷模式：点选答案即刻判分'}
              </span>
            ) : (
              <button
                type="button"
                disabled={selectedAnswer.length === 0}
                onClick={onSubmit}
                className="db-btn-primary px-5 py-2 text-sm"
              >
                提交答案 <span className="ml-1 text-xs opacity-75">(Enter)</span>
              </button>
            )}
            {fastMode && question.type === 'multiple' && (
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                多选题需点提交确认
              </span>
            )}
            {onToggleReveal && (
              <button
                type="button"
                onClick={onToggleReveal}
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Eye size={14} /> 直接看解析
              </button>
            )}
          </div>
        )}

        {mode === 'review' && !showResult && (
          <div className="flex flex-wrap items-center gap-2.5">
            {fastMode && question.type !== 'multiple' ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-2 text-xs font-semibold"
                style={{
                  borderColor: 'var(--accent)',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Zap size={13} /> 快刷模式：点选即核对
              </span>
            ) : (
              <button
                type="button"
                disabled={selectedAnswer.length === 0}
                onClick={onSubmit}
                className="db-btn-primary px-5 py-2 text-sm"
              >
                核对答案
              </button>
            )}
            {onToggleReveal && (
              <button
                type="button"
                onClick={onToggleReveal}
                className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Eye size={14} /> 显示答案与评分 (Space)
              </button>
            )}
          </div>
        )}

        {mode === 'recite' && onToggleReveal && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleReveal}
              className="db-btn-ghost flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
            >
              {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
              {revealed ? '隐藏答案与解析 (Space)' : '显示答案与解析 (Space)'}
            </button>
          </div>
        )}

        {/* Result & Explanation Box */}
        {showResult && (
          <div
            className={cn('space-y-3 rounded-lg border p-4', cyberMode && 'cyber-result-box')}
            style={{
              borderColor: evalRes
                ? evalRes.isCorrect
                  ? 'var(--success)'
                  : 'var(--hard)'
                : 'var(--border)',
              background: evalRes
                ? evalRes.isCorrect
                  ? 'var(--success-soft)'
                  : 'var(--hard-soft)'
                : 'var(--bg-elevated)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              <div className="flex items-center gap-2">
                {evalRes ? (
                  evalRes.isCorrect ? (
                    <>
                      <CheckCircle2 size={18} style={{ color: 'var(--success)' }} />
                      <span style={{ color: 'var(--success)' }}>
                        {cyberMode ? (
                          <>
                            <span className="cyber-glitch-text font-mono-code tracking-wide">
                              ACCESS GRANTED //
                            </span>{' '}
                            回答正确
                          </>
                        ) : (
                          '回答正确'
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle size={18} style={{ color: 'var(--hard)' }} />
                      <span style={{ color: 'var(--hard)' }}>
                        {cyberMode ? (
                          <>
                            <span className="cyber-glitch-text font-mono-code tracking-wide">
                              BREACH DETECTED //
                            </span>{' '}
                            回答错误（已自动收录错题本与复习队列）
                          </>
                        ) : (
                          '回答错误（已自动收录错题本与复习队列）'
                        )}
                      </span>
                    </>
                  )
                ) : (
                  <span className={cyberMode ? 'font-mono-code tracking-wide' : undefined} style={{ color: 'var(--accent)' }}>
                    {cyberMode ? 'DECRYPTED // 答案与解析' : '答案与解析'}
                  </span>
                )}
                {autoRemovedHint && (
                  <span
                    className="rounded px-2 py-0.5 text-[11px]"
                    style={{ background: 'var(--success)', color: '#0b140d' }}
                  >
                    已连续答对，自动移出错题本
                  </span>
                )}
                {isHistoricalTrace && (
                  <span
                    className="rounded-[2px] border px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      borderColor: 'var(--info)',
                      background: 'var(--info-soft)',
                      color: 'var(--info)',
                    }}
                  >
                    上次作答记录
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono-code text-xs">
                <span>
                  正确答案：
                  <strong style={{ color: 'var(--success)' }}>
                    {formatAnswerDisplay(question.type, question.answer)}
                  </strong>
                </span>
                {submitted && selectedAnswer.length > 0 && (
                  <span style={{ color: 'var(--text-secondary)' }}>
                    你的选择：{formatAnswerDisplay(question.type, selectedAnswer)}
                  </span>
                )}
                {mode === 'practice' && showResult && onRedoQuestion && (
                  <button
                    type="button"
                    onClick={onRedoQuestion}
                    className="db-btn-ghost flex items-center gap-1 px-2 py-0.5 font-sans text-[11px] font-medium"
                    title="仅重做本题，不影响其他题目的既往记录"
                  >
                    <RotateCcw size={12} /> 重做本题
                  </button>
                )}
              </div>
            </div>

            {question.explanation ? (
              <div
                className={cn(
                  'q-exp-text border-t pt-3',
                  cyberMode && 'cyber-explanation-panel',
                )}
                style={{
                  borderColor: cyberMode ? 'rgba(0, 240, 255, 0.16)' : 'rgba(148, 163, 184, 0.2)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div
                    className={cn('text-xs font-semibold', cyberMode && 'rhine-micro')}
                    style={{ color: cyberMode ? '#00f0ff' : 'var(--text-secondary)' }}
                  >
                    {cyberMode ? 'ANALYSIS // 解析' : '解析'}
                  </div>
                  {textbookRef && (
                    <span
                      className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 font-mono-code text-[11px] font-semibold"
                      style={{
                        borderColor: 'var(--rhine-gold)',
                        background: 'var(--medium-soft)',
                        color: 'var(--rhine-gold)',
                      }}
                    >
                      <BookOpen size={11} />
                      {textbookRef}
                    </span>
                  )}
                </div>
                <RichContent content={explanationDisplay} />
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <span>暂无解析，可点击右上角编辑按钮补充解析。</span>
                {textbookRef && (
                  <span
                    className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 font-mono-code text-[11px] font-semibold"
                    style={{
                      borderColor: 'var(--rhine-gold)',
                      background: 'var(--medium-soft)',
                      color: 'var(--rhine-gold)',
                    }}
                  >
                    <BookOpen size={11} />
                    {textbookRef}
                  </span>
                )}
              </div>
            )}

            {/* Auto-recommended Confusable Concept Contrast Cards */}
            {matchedConfusion.length > 0 && (
              <div
                className="space-y-2 border-t pt-2.5"
                style={{ borderColor: 'rgba(148, 163, 184, 0.2)' }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--info)' }}>
                    <ArrowLeftRight size={13} />
                    易混概念对照推荐（{matchedConfusion.length}）
                  </span>
                  {!autoExpandConfusion && (
                    <button
                      type="button"
                      onClick={() => setShowContrastManual((v) => !v)}
                      className="text-[11px] underline"
                      style={{ color: 'var(--info)' }}
                    >
                      {showConfusionPanel ? '收起' : '展开辨析'}
                    </button>
                  )}
                </div>
                {showConfusionPanel && (
                  <div className="space-y-2">
                    {matchedConfusion.map(({ pair, isUserSaved }) => (
                      <div
                        key={pair.id}
                        className="rounded-[3px] border p-3 text-xs"
                        style={{
                          borderColor: isUserSaved ? 'var(--info)' : 'var(--border)',
                          background: 'var(--bg-surface)',
                        }}
                      >
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                            <span>{pair.termA}</span>
                            <span style={{ color: 'var(--info)' }}>vs</span>
                            <span>{pair.termB}</span>
                            <span
                              className="rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium"
                              style={{
                                background: isUserSaved ? 'var(--info-soft)' : 'var(--accent-soft)',
                                color: isUserSaved ? 'var(--info)' : 'var(--accent)',
                              }}
                            >
                              {isUserSaved ? '我的对照卡' : '高频推荐'}
                            </span>
                          </div>
                          {!isUserSaved && onSaveConfusionPair && (
                            <button
                              type="button"
                              onClick={() =>
                                onSaveConfusionPair({
                                  termA: pair.termA,
                                  termB: pair.termB,
                                  diffSummary: pair.diffSummary,
                                  questionIds: [question.id],
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
                              style={{ borderColor: 'var(--info)', color: 'var(--info)' }}
                            >
                              <Plus size={11} /> 收录到我的对照卡
                            </button>
                          )}
                        </div>
                        <div className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {pair.diffSummary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Mistake Cause Quick Tag Strip */}
            {evalRes && !evalRes.isCorrect && onSetMistakeReason && (
              <div
                className="flex flex-wrap items-center gap-1.5 border-t pt-2.5 text-[11px]"
                style={{ borderColor: 'rgba(148, 163, 184, 0.2)' }}
              >
                <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                  标记错因：
                </span>
                {MISTAKE_REASON_LIST.map((r) => {
                  const active = progress?.mistakeReason === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onSetMistakeReason(active ? undefined : r.id)}
                      className="touch-target-opt rounded-[2px] border px-2.5 py-1 text-[11px] font-semibold transition-colors"
                      style={{
                        borderColor: active ? r.color : 'var(--border)',
                        background: active ? r.bg : 'transparent',
                        color: active ? r.color : 'var(--text-secondary)',
                      }}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            )}

            {mode !== 'exam' && onAskGemini && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleAskGoodLearning()}
                  className="flex items-center gap-1.5 rounded-[3px] border px-3 py-1.5 text-xs font-medium transition-colors hover:opacity-90"
                  style={{
                    borderColor: promptCopied ? 'var(--success)' : 'var(--info)',
                    background: promptCopied ? 'var(--success-soft)' : 'var(--info-soft)',
                    color: promptCopied ? 'var(--success)' : 'var(--info)',
                  }}
                  title="复制提示词，粘贴到 Antigravity 使用 good-learning skill 深度分析本题 (G)"
                >
                  {promptCopied ? <Check size={13} /> : <Copy size={13} />}{' '}
                  {promptCopied ? '已复制，去 Antigravity 粘贴' : '复制 Good Learning 解析提示词'}
                </button>
              </div>
            )}

            {/* SM-2 Rating Strip */}
            {onGradeSRS && srsPreview && (
              <div
                className="border-t pt-3"
                style={{ borderColor: 'rgba(148, 163, 184, 0.2)' }}
              >
                <div className="mb-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {mode === 'review' ? '请根据记忆清晰度评分（按 1-4 快捷评分）：' : '同步安排间隔重复复习：'}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { rating: 1, label: '忘记', color: 'var(--hard)', bg: 'var(--hard-soft)' },
                      { rating: 2, label: '困难', color: 'var(--medium)', bg: 'var(--medium-soft)' },
                      { rating: 3, label: '良好', color: 'var(--info)', bg: 'var(--info-soft)' },
                      { rating: 4, label: '简单', color: 'var(--success)', bg: 'var(--success-soft)' },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      onClick={() => onGradeSRS(btn.rating)}
                      className="flex flex-col items-center rounded-lg border px-2 py-2 text-xs transition-transform hover:-translate-y-0.5"
                      style={{
                        borderColor: btn.color,
                        background: btn.bg,
                        color: btn.color,
                      }}
                    >
                      <span className="font-bold">
                        {btn.rating}. {btn.label}
                      </span>
                      <span className="mt-0.5 font-mono-code text-[11px] opacity-85">
                        {srsPreview[btn.rating]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Nav */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:px-5"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
      >
        <button
          type="button"
          disabled={!onPrev || index <= 0}
          onClick={onPrev}
          className="db-btn-ghost touch-target-opt flex min-h-[42px] items-center gap-1 px-4 py-1.5 text-xs lg:min-h-[38px] lg:px-3.5"
        >
          <ChevronLeft size={14} /> 上一题
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {extraFooter ??
            (swipeEnabled ? (
              <span
                className="rhine-micro text-[9px] lg:hidden"
                style={{ color: 'var(--text-muted)' }}
              >
                ← 全屏左右滑动切题 →
              </span>
            ) : cyberMode ? (
              <span
                className="rhine-micro hidden text-[9px] sm:inline"
                style={{ color: 'rgba(0, 240, 255, 0.5)' }}
              >
                LINK: STABLE // {questionHexTag(question.id)}
              </span>
            ) : null)}
        </div>

        <button
          type="button"
          disabled={!onNext || index >= total - 1}
          onClick={onNext}
          className="db-btn-ghost touch-target-opt flex min-h-[42px] items-center gap-1 px-4 py-1.5 text-xs lg:min-h-[38px] lg:px-3.5"
        >
          下一题 <ChevronRight size={14} />
        </button>
      </div>

      {onDeleteQuestion && (
        <Modal
          open={deleteConfirmOpen}
          onClose={() => setDeleteConfirmOpen(false)}
          title="确认从题库删去本题"
          subtitle={`${question.subject}${question.chapter ? ` · ${question.chapter}` : ''}`}
          maxWidthClass="max-w-md"
          footer={
            <div className="flex w-full justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="db-btn-ghost px-3 py-1.5 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  setDeleteConfirmOpen(false);
                  await onDeleteQuestion();
                }}
                className="rounded-md px-3.5 py-1.5 text-xs font-semibold text-white"
                style={{ background: 'var(--hard)' }}
              >
                确认删除
              </button>
            </div>
          }
        >
          <div className="space-y-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            <p>删除后该题目将从本地题库中移除（不影响同题库其他题目）。</p>
            <div
              className="rounded border p-2.5"
              style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
            >
              {question.stem.length > 140 ? `${question.stem.slice(0, 140)}…` : question.stem}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
