import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Eye, EyeOff, FileText, Layers, X } from 'lucide-react';
import type { Difficulty, QuestionType } from '../types';
import { useApp } from '../store/AppContext';
import { getChaptersForScope } from '../lib/rhineArchive';
import { AnswerSheet, type SheetItem } from '../components/practice/AnswerSheet';
import { MobileAnswerSheetBar } from '../components/practice/MobileAnswerSheetBar';
import { QuestionCard } from '../components/practice/QuestionCard';
import { KnowledgeFlashcardDeck } from '../components/recite/KnowledgeFlashcardDeck';

export const RecitePage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    settings,
    launchIntent,
    clearLaunchIntent,
    toggleBookmark,
    setWrongBookStatus,
    confusionPairs,
    addConfusionPair,
    updateSketch,
    deleteQuestions,
    openEditQuestionEditor,
    askGemini,
    geminiContext,
    notify,
  } = useApp();

  const [subject, setSubject] = useState('all');
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [tag, setTag] = useState('all');
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'all'>('all');
  const [diffFilter, setDiffFilter] = useState<Difficulty | 'all'>('all');
  const [scope, setScope] = useState<'all' | 'wrong' | 'bookmarked'>('all');
  const [customIds, setCustomIds] = useState<string[] | null>(null);

  const [viewMode, setViewMode] = useState<'recite' | 'flashcard'>('recite');
  const [maskAnswers, setMaskAnswers] = useState(settings.reciteMaskByDefault);
  const [onlyExplain, setOnlyExplain] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!launchIntent || launchIntent.target !== 'recite') return;
    const intent = launchIntent;
    clearLaunchIntent();
    if (intent.questionIds?.length) {
      setCustomIds(intent.questionIds);
      setIndex(0);
      return;
    }
    setCustomIds(null);
    if (intent.subject) {
      setSubject(intent.subject);
      setSelectedChapters([]);
    }
    if (intent.tag) setTag(intent.tag);
    if (intent.onlyBookmarked) setScope('bookmarked');
    else if (intent.onlyWrong) setScope('wrong');
    setIndex(0);
  }, [launchIntent, clearLaunchIntent]);

  const availableChapters = useMemo(
    () => getChaptersForScope(questions, progressMap, subject),
    [questions, progressMap, subject],
  );

  const list = useMemo(() => {
    if (customIds) {
      return customIds
        .map((id) => questions.find((q) => q.id === id))
        .filter((q): q is NonNullable<typeof q> => Boolean(q));
    }
    const chSet = selectedChapters.length > 0 ? new Set(selectedChapters) : null;
    return questions.filter((q) => {
      if (subject !== 'all' && q.subject !== subject) return false;
      if (chSet && !chSet.has(q.chapter.trim() || '未分章节')) return false;
      if (tag !== 'all' && !q.tags.includes(tag)) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
      const prog = progressMap[q.id];
      if (scope === 'wrong' && !prog?.inWrongBook) return false;
      if (scope === 'bookmarked' && !prog?.bookmarked) return false;
      return true;
    });
  }, [questions, progressMap, customIds, subject, selectedChapters, tag, typeFilter, diffFilter, scope]);

  const safeIdx = Math.min(index, Math.max(0, list.length - 1));
  const currentQ = list[safeIdx];
  const isRevealed = !maskAnswers || (currentQ ? revealedIds.has(currentQ.id) : false);

  const toggleRevealCurrent = () => {
    if (!currentQ) return;
    if (!maskAnswers) {
      setMaskAnswers(true);
      setRevealedIds((prev) => {
        const next = new Set(prev);
        next.delete(currentQ.id);
        return next;
      });
      return;
    }
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(currentQ.id)) next.delete(currentQ.id);
      else next.add(currentQ.id);
      return next;
    });
  };

  // Keyboard shortcuts (recite mode only; flashcard deck handles its own shortcuts)
  useEffect(() => {
    if (viewMode !== 'recite' || !currentQ || !settings.shortcutsEnabled) return;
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
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setIndex((i) => Math.min(list.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        toggleRevealCurrent();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleBookmark(currentQ.id);
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        const cur = Boolean(progressMap[currentQ.id]?.inWrongBook);
        setWrongBookStatus(currentQ.id, !cur);
      } else if (e.key.toLowerCase() === 'g' && !geminiContext) {
        e.preventDefault();
        askGemini({
          question: currentQ,
          includeAnswer: isRevealed,
          defaultPreset: 'explain',
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const sheetItems: SheetItem[] = list.map((q) => ({
    id: q.id,
    state: progressMap[q.id]?.inWrongBook
      ? 'wrong'
      : progressMap[q.id]?.bookmarked
        ? 'answered'
        : 'unanswered',
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">
            {viewMode === 'flashcard' ? '知识点卡片模式' : '背题 / 考前速刷模式'}
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {viewMode === 'flashcard'
              ? '自动提炼解析核心要点为正反面卡片，点击翻转 / Space 翻面 / 全屏左右滑动切卡'
              : (
                <>
                  直接展示答案与解析，按 <kbd>Space</kbd> 遮罩自检，<kbd>←</kbd>/<kbd>→</kbd> 快速翻阅
                </>
              )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center rounded-md border p-0.5 text-xs"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('recite')}
              className="rounded px-2.5 py-1 font-medium transition-colors"
              style={{
                background: viewMode === 'recite' ? 'var(--bg-surface)' : 'transparent',
                color: viewMode === 'recite' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              逐题背诵
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flashcard')}
              className="flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors"
              style={{
                background: viewMode === 'flashcard' ? 'var(--bg-surface)' : 'transparent',
                color: viewMode === 'flashcard' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Layers size={12} /> 知识点卡片
            </button>
          </div>
          {viewMode === 'recite' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMaskAnswers((v) => !v);
                  setRevealedIds(new Set());
                }}
                className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={maskAnswers ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
              >
                {maskAnswers ? <EyeOff size={14} /> : <Eye size={14} />}
                {maskAnswers ? '遮罩自检中' : '遮罩答案'}
              </button>
              <button
                type="button"
                onClick={() => setOnlyExplain((v) => !v)}
                className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={onlyExplain ? { borderColor: 'var(--info)', color: 'var(--info)' } : undefined}
              >
                <FileText size={14} />
                {onlyExplain ? '恢复显示选项' : '仅看题干与解析'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="db-card grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 lg:grid-cols-5">
        <select
          value={scope}
          onChange={(e) => {
            setCustomIds(null);
            setScope(e.target.value as typeof scope);
            setIndex(0);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部范围</option>
          <option value="wrong">仅错题本</option>
          <option value="bookmarked">仅收藏夹</option>
        </select>
        <select
          value={subject}
          onChange={(e) => {
            setCustomIds(null);
            setSubject(e.target.value);
            setSelectedChapters([]);
            setIndex(0);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部科目</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button
          type="button"
          aria-label="单元范围"
          aria-expanded={unitPickerOpen}
          disabled={availableChapters.length === 0}
          onClick={() => {
            setCustomIds(null);
            setUnitPickerOpen((v) => !v);
          }}
          className="db-input flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-left text-xs disabled:opacity-50"
          style={
            unitPickerOpen || selectedChapters.length > 0
              ? { borderColor: 'var(--accent)' }
              : undefined
          }
        >
          <span className="truncate">
            {availableChapters.length === 0
              ? '暂无单元'
              : selectedChapters.length === 0
                ? `全部单元（${availableChapters.length}）`
                : selectedChapters.length === 1
                  ? selectedChapters[0]
                  : `已选 ${selectedChapters.length} 个单元`}
          </span>
          <ChevronDown
            size={13}
            className={`shrink-0 transition-transform ${unitPickerOpen ? 'rotate-180' : ''}`}
            style={{ color: 'var(--text-muted)' }}
          />
        </button>
        <select
          value={typeFilter}
          onChange={(e) => {
            setCustomIds(null);
            setTypeFilter(e.target.value as QuestionType | 'all');
            setIndex(0);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部题型</option>
          <option value="single">单选</option>
          <option value="multiple">多选</option>
          <option value="boolean">判断</option>
        </select>
        <select
          value={diffFilter}
          onChange={(e) => {
            setCustomIds(null);
            setDiffFilter(e.target.value as Difficulty | 'all');
            setIndex(0);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部难度</option>
          <option value="easy">简单</option>
          <option value="medium">中等</option>
          <option value="hard">困难</option>
        </select>
      </div>

      {tag !== 'all' && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
          style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
        >
          <span style={{ color: 'var(--text-primary)' }}>
            已从仪表盘带入薄弱标签筛选：<strong>#{tag}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setTag('all');
              setIndex(0);
            }}
            className="flex items-center gap-1 text-[11px] font-medium underline"
            style={{ color: 'var(--accent)' }}
          >
            <X size={12} />
            清除标签筛选
          </button>
        </div>
      )}

      {unitPickerOpen && !customIds && availableChapters.length > 0 && (
        <div data-testid="recite-unit-panel" className="db-card space-y-2 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--text-secondary)' }}>
              单元范围（可多选不同单元）
              {selectedChapters.length > 0 ? (
                <strong className="ml-1.5" style={{ color: 'var(--accent)' }}>
                  已选 {selectedChapters.length} 个
                </strong>
              ) : (
                <span className="ml-1.5 opacity-75">默认全部 {availableChapters.length} 个</span>
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCustomIds(null);
                  setSelectedChapters(availableChapters.map((c) => c.chapter));
                  setIndex(0);
                }}
                className="text-[11px] underline"
                style={{ color: 'var(--accent)' }}
              >
                全选
              </button>
              <button
                type="button"
                disabled={selectedChapters.length === 0}
                onClick={() => {
                  setCustomIds(null);
                  setSelectedChapters([]);
                  setIndex(0);
                }}
                className="text-[11px] underline disabled:opacity-40"
                style={{ color: 'var(--text-muted)' }}
              >
                清空
              </button>
              <button
                type="button"
                onClick={() => setUnitPickerOpen(false)}
                className="text-[11px] underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                收起
              </button>
            </div>
          </div>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
            {availableChapters.map((ch) => {
              const activeChip = selectedChapters.includes(ch.chapter);
              return (
                <button
                  key={ch.chapter}
                  type="button"
                  data-unit-chip="true"
                  onClick={() => {
                    setCustomIds(null);
                    setSelectedChapters((prev) =>
                      prev.includes(ch.chapter)
                        ? prev.filter((x) => x !== ch.chapter)
                        : [...prev, ch.chapter],
                    );
                    setIndex(0);
                  }}
                  className="rounded-md border px-2 py-1 text-[11px] transition-colors"
                  style={{
                    borderColor: activeChip ? 'var(--accent)' : 'var(--border)',
                    background: activeChip ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    color: activeChip ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {ch.chapter}
                  <span className="ml-1 font-mono-code opacity-75">({ch.count})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'flashcard' ? (
        <KnowledgeFlashcardDeck
          questions={list}
          progressMap={progressMap}
          swipeEnabled={settings.swipeNavEnabled}
          shortcutsEnabled={settings.shortcutsEnabled}
          onToggleBookmark={toggleBookmark}
          onToggleWrongBook={(id) => {
            const cur = Boolean(progressMap[id]?.inWrongBook);
            setWrongBookStatus(id, !cur);
            notify(!cur ? '已加入错题本' : '已移出错题本', 'info');
          }}
          onAskGoodLearning={(q, includeAnswer) =>
            askGemini({
              question: q,
              includeAnswer,
              defaultPreset: 'explain',
            })
          }
          notify={notify}
        />
      ) : currentQ ? (
        <div className="grid grid-cols-1 gap-4 pb-20 lg:grid-cols-[1fr_250px] lg:pb-0">
          <QuestionCard
            question={currentQ}
            progress={progressMap[currentQ.id]}
            index={safeIdx}
            total={list.length}
            mode="recite"
            cyberMode={settings.cyberPracticeMode}
            swipeEnabled={settings.swipeNavEnabled}
            selectedAnswer={[]}
            revealed={isRevealed}
            onlyExplainMode={onlyExplain}
            onSelectOption={() => {}}
            onToggleReveal={toggleRevealCurrent}
            onToggleBookmark={() => toggleBookmark(currentQ.id)}
            onToggleWrongBook={() => {
              const cur = Boolean(progressMap[currentQ.id]?.inWrongBook);
              setWrongBookStatus(currentQ.id, !cur);
              notify(!cur ? '已加入错题本' : '已移出错题本', 'info');
            }}
            onEditQuestion={() => openEditQuestionEditor(currentQ)}
            onDeleteQuestion={async () => {
              const delId = currentQ.id;
              await deleteQuestions([delId]);
              if (customIds) {
                setCustomIds((prev) => (prev ? prev.filter((id) => id !== delId) : null));
              }
              setIndex((i) => Math.max(0, Math.min(i, list.length - 2)));
              notify('已从题库删除该题', 'info');
            }}
            confusionPairs={confusionPairs}
            onSaveConfusionPair={addConfusionPair}
            onSaveSketch={(strokes) => updateSketch(currentQ.id, strokes)}
            onAskGemini={() =>
              askGemini({
                question: currentQ,
                includeAnswer: isRevealed,
                defaultPreset: 'explain',
              })
            }
            onPrev={() => setIndex((i) => Math.max(0, i - 1))}
            onNext={() => setIndex((i) => Math.min(list.length - 1, i + 1))}
          />

          <div className="hidden lg:sticky lg:top-[70px] lg:block lg:self-start">
            <AnswerSheet
              items={sheetItems}
              currentIndex={safeIdx}
              onJump={setIndex}
              title="题目速览"
              cyberMode={settings.cyberPracticeMode}
              subtitle={`${safeIdx + 1}/${list.length}`}
              showLegend={false}
            />
          </div>

          <MobileAnswerSheetBar
            items={sheetItems}
            currentIndex={safeIdx}
            onJump={setIndex}
            title="题目速览"
            cyberMode={settings.cyberPracticeMode}
          />
        </div>
      ) : (
        <div className="db-card py-14 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          当前筛选下没有可背诵的题目。
          {customIds && (
            <button
              type="button"
              onClick={() => setCustomIds(null)}
              className="ml-2 underline"
              style={{ color: 'var(--accent)' }}
            >
              返回全部
            </button>
          )}
        </div>
      )}
    </div>
  );
};
