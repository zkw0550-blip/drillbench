import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import type { MistakeReason } from '../types';
import { useApp } from '../store/AppContext';
import {
  BUILTIN_CONFUSION_PAIRS,
  createSampleConfusionPair,
  findQuestionsForConfusionPair,
  findQuestionsForConfusionPairs,
  MISTAKE_REASON_LIST,
  MISTAKE_REASON_MAP,
} from '../lib/mistakeInsights';
import { extractTextbookRef, stripLeadingTextbookTag } from '../lib/textbookRef';
import { formatRelativeTime, stripMarkdownPreview } from '../lib/utils';
import {
  DifficultyBadge,
  formatAnswerDisplay,
  TypeBadge,
} from '../components/common/Badges';
import { RichContent } from '../components/common/RichContent';

export const WrongBookPage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    setWrongBookStatus,
    setMistakeReason,
    confusionPairs,
    addConfusionPair,
    deleteConfusionPair,
    enrollInSRS,
    launchSession,
    askGemini,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'active' | 'resolved' | 'contrast'>('active');
  const [subject, setSubject] = useState('all');
  const [reasonFilter, setReasonFilter] = useState<'all' | MistakeReason | 'untagged'>('all');
  const [onlyFrequent, setOnlyFrequent] = useState(false);
  const [sortBy, setSortBy] = useState<'wrongCount' | 'recent'>('wrongCount');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // New confusable concept contrast card form
  const [termA, setTermA] = useState('');
  const [termB, setTermB] = useState('');
  const [diffSummary, setDiffSummary] = useState('');
  const [linkedQuestionId, setLinkedQuestionId] = useState<string | null>(null);
  const [selectedPairIds, setSelectedPairIds] = useState<string[]>([]);

  const savedPairMatches = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const pair of confusionPairs) {
      map[pair.id] = findQuestionsForConfusionPair(pair, questions).map((q) => q.id);
    }
    return map;
  }, [confusionPairs, questions]);

  const activeTargetPairs = useMemo(
    () =>
      selectedPairIds.length > 0
        ? confusionPairs.filter((p) => selectedPairIds.includes(p.id))
        : confusionPairs,
    [confusionPairs, selectedPairIds],
  );

  const savedDrillSummary = useMemo(
    () => findQuestionsForConfusionPairs(activeTargetPairs, questions),
    [activeTargetPairs, questions],
  );

  const autoMatchedBuiltins = useMemo(() => {
    const savedKeys = new Set(
      confusionPairs.map((p) => `${p.termA.trim().toLowerCase()}||${p.termB.trim().toLowerCase()}`),
    );
    return BUILTIN_CONFUSION_PAIRS.filter(
      (bp) => !savedKeys.has(`${bp.termA.trim().toLowerCase()}||${bp.termB.trim().toLowerCase()}`),
    )
      .map((bp) => ({
        bp,
        matchedIds: findQuestionsForConfusionPair(
          { id: bp.id, termA: bp.termA, termB: bp.termB, questionIds: [] },
          questions,
        ).map((q) => q.id),
      }))
      .filter((x) => x.matchedIds.length > 0);
  }, [confusionPairs, questions]);

  const reasonCounts = useMemo(() => {
    const counts: Record<MistakeReason | 'untagged', number> = {
      concept: 0,
      memory: 0,
      careless: 0,
      trap: 0,
      untagged: 0,
    };
    for (const q of questions) {
      const p = progressMap[q.id];
      if (!p) continue;
      if (tab === 'active' && !p.inWrongBook) continue;
      if (tab === 'resolved' && !(p.wrongCount > 0 && !p.inWrongBook)) continue;
      if (tab === 'contrast') continue;
      if (p.mistakeReason) counts[p.mistakeReason] += 1;
      else counts.untagged += 1;
    }
    return counts;
  }, [questions, progressMap, tab]);

  const items = useMemo(() => {
    if (tab === 'contrast') return [];
    const list = questions.filter((q) => {
      const p = progressMap[q.id];
      if (!p) return false;
      if (tab === 'active' && !p.inWrongBook) return false;
      if (tab === 'resolved' && !(p.wrongCount > 0 && !p.inWrongBook)) return false;
      if (subject !== 'all' && q.subject !== subject) return false;
      if (onlyFrequent && p.wrongCount < 2) return false;
      if (reasonFilter === 'untagged' && p.mistakeReason) return false;
      if (reasonFilter !== 'all' && reasonFilter !== 'untagged' && p.mistakeReason !== reasonFilter) {
        return false;
      }
      return true;
    });
    list.sort((a, b) => {
      const pa = progressMap[a.id];
      const pb = progressMap[b.id];
      if (sortBy === 'wrongCount') {
        const diff = (pb?.wrongCount ?? 0) - (pa?.wrongCount ?? 0);
        if (diff !== 0) return diff;
      }
      return (pb?.lastAttemptAt ?? 0) - (pa?.lastAttemptAt ?? 0);
    });
    return list;
  }, [questions, progressMap, tab, subject, reasonFilter, onlyFrequent, sortBy]);

  const activeTotal = useMemo(
    () => questions.filter((q) => progressMap[q.id]?.inWrongBook).length,
    [questions, progressMap],
  );
  const resolvedTotal = useMemo(
    () =>
      questions.filter((q) => {
        const p = progressMap[q.id];
        return p && p.wrongCount > 0 && !p.inWrongBook;
      }).length,
    [questions, progressMap],
  );

  const handleCreateContrast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termA.trim() || !termB.trim()) {
      notify('请填写需要对比的两个易混淆概念', 'warning');
      return;
    }
    addConfusionPair({
      termA,
      termB,
      diffSummary,
      questionIds: linkedQuestionId ? [linkedQuestionId] : [],
    });
    setTermA('');
    setTermB('');
    setDiffSummary('');
    setLinkedQuestionId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">智能错题本</h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            支持错因标签筛选与易混淆概念对照卡；刷题与模拟考答错后自动收录
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0 || tab !== 'active'}
            onClick={async () => {
              const n = await enrollInSRS(items.map((q) => q.id));
              notify(`已将 ${n} 道错题加入今日间隔复习`, 'success');
            }}
            className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <BrainCircuit size={14} /> 加入今日复习
          </button>
          <button
            type="button"
            disabled={items.length === 0 || tab === 'contrast'}
            onClick={() =>
              launchSession({
                target: 'exam',
                questionIds: items.map((q) => q.id),
                onlyWrong: true,
                label: '错题专项模拟卷',
              })
            }
            className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Timer size={14} /> 生成错题模拟卷
          </button>
          <button
            type="button"
            disabled={items.length === 0 || tab === 'contrast'}
            onClick={() =>
              launchSession({
                target: 'practice',
                questionIds: items.map((q) => q.id),
                onlyWrong: true,
                autoStart: true,
                label: '错题专项重刷',
              })
            }
            className="db-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
          >
            <Play size={14} /> 重刷当前错题 ({items.length})
          </button>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="db-card space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('active')}
              className="rounded-[2px] px-3 py-1.5 text-xs font-semibold"
              style={{
                background: tab === 'active' ? 'var(--hard-soft)' : 'transparent',
                color: tab === 'active' ? 'var(--hard)' : 'var(--text-secondary)',
              }}
            >
              待攻克 ({activeTotal})
            </button>
            <button
              type="button"
              onClick={() => setTab('resolved')}
              className="rounded-[2px] px-3 py-1.5 text-xs font-semibold"
              style={{
                background: tab === 'resolved' ? 'var(--success-soft)' : 'transparent',
                color: tab === 'resolved' ? 'var(--success)' : 'var(--text-secondary)',
              }}
            >
              已掌握移出 ({resolvedTotal})
            </button>
            <button
              type="button"
              onClick={() => setTab('contrast')}
              className="flex items-center gap-1 rounded-[2px] px-3 py-1.5 text-xs font-semibold"
              style={{
                background: tab === 'contrast' ? 'var(--info-soft)' : 'transparent',
                color: tab === 'contrast' ? 'var(--info)' : 'var(--text-secondary)',
              }}
            >
              <ArrowLeftRight size={12} /> 易混淆对照卡 ({confusionPairs.length})
            </button>
          </div>

          {tab !== 'contrast' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="db-input px-2.5 py-1.5 text-xs"
              >
                <option value="all">全部科目</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={reasonFilter}
                onChange={(e) => setReasonFilter(e.target.value as typeof reasonFilter)}
                className="db-input px-2.5 py-1.5 text-xs"
              >
                <option value="all">全部错因</option>
                {MISTAKE_REASON_LIST.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
                <option value="untagged">未标记错因</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="db-input px-2.5 py-1.5 text-xs"
              >
                <option value="wrongCount">按错误次数排序</option>
                <option value="recent">按最近作答排序</option>
              </select>
              <label className="flex cursor-pointer items-center gap-1.5 px-1">
                <input
                  type="checkbox"
                  checked={onlyFrequent}
                  onChange={(e) => setOnlyFrequent(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                高频错题 (≥2)
              </label>
            </div>
          )}
        </div>

        {/* Mistake Reason Quick Pills */}
        {tab !== 'contrast' && (activeTotal > 0 || resolvedTotal > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5 text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
            <span style={{ color: 'var(--text-muted)' }}>按错因快筛：</span>
            <button
              type="button"
              onClick={() => setReasonFilter('all')}
              className="rounded-[2px] border px-2 py-0.5 font-medium"
              style={{
                borderColor: reasonFilter === 'all' ? 'var(--accent)' : 'var(--border)',
                background: reasonFilter === 'all' ? 'var(--accent-soft)' : 'transparent',
                color: reasonFilter === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              全部
            </button>
            {MISTAKE_REASON_LIST.map((r) => {
              const active = reasonFilter === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setReasonFilter(active ? 'all' : r.id)}
                  className="rounded-[2px] border px-2 py-0.5 font-medium"
                  style={{
                    borderColor: active ? r.color : 'var(--border)',
                    background: active ? r.bg : 'transparent',
                    color: active ? r.color : 'var(--text-secondary)',
                  }}
                >
                  {r.label} ({reasonCounts[r.id]})
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setReasonFilter(reasonFilter === 'untagged' ? 'all' : 'untagged')}
              className="rounded-[2px] border px-2 py-0.5 font-medium"
              style={{
                borderColor: reasonFilter === 'untagged' ? 'var(--text-primary)' : 'var(--border)',
                background: reasonFilter === 'untagged' ? 'var(--bg-hover)' : 'transparent',
                color: 'var(--text-muted)',
              }}
            >
              未标记 ({reasonCounts.untagged})
            </button>
          </div>
        )}
      </div>

      {/* Tab: Confusable Concept Contrast Cards */}
      {tab === 'contrast' ? (
        <div className="space-y-4">
          {confusionPairs.length > 0 && (
            <div
              className="db-card flex flex-wrap items-center justify-between gap-3 border-l-[3px] p-4"
              style={{ borderLeftColor: 'var(--info)', background: 'var(--info-soft)' }}
            >
              <div className="space-y-0.5 text-xs">
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  易混概念专项辨析训练
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  {selectedPairIds.length > 0
                    ? `已勾选 ${activeTargetPairs.length} 组对照卡`
                    : `已汇总全部 ${confusionPairs.length} 组已收录对照卡`}
                  ，在当前题库中自动匹配到{' '}
                  <strong className="font-mono-code" style={{ color: 'var(--info)' }}>
                    {savedDrillSummary.questionIds.length}
                  </strong>{' '}
                  道关联题
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedPairIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedPairIds([])}
                    className="db-btn-ghost px-2.5 py-1.5 text-xs"
                  >
                    取消勾选
                  </button>
                )}
                <button
                  type="button"
                  disabled={savedDrillSummary.questionIds.length === 0}
                  onClick={() =>
                    launchSession({
                      target: 'exam',
                      questionIds: savedDrillSummary.questionIds,
                      label: '易混概念专项模拟卷',
                    })
                  }
                  className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  style={{ background: 'var(--bg-surface)' }}
                >
                  <Timer size={13} /> 生成辨析模拟卷
                </button>
                <button
                  type="button"
                  disabled={savedDrillSummary.questionIds.length === 0}
                  onClick={() =>
                    launchSession({
                      target: 'practice',
                      questionIds: savedDrillSummary.questionIds,
                      order: 'random',
                      autoStart: true,
                      label: '易混概念专项辨析',
                    })
                  }
                  className="db-btn-primary flex items-center gap-1.5 px-4 py-1.5 text-xs"
                >
                  <Play size={13} /> 开始易混专项练习 ({savedDrillSummary.questionIds.length})
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleCreateContrast} className="db-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ArrowLeftRight size={15} style={{ color: 'var(--info)' }} />
                新建易混淆概念对照卡
                {linkedQuestionId && (
                  <span
                    className="rounded-[2px] border px-2 py-0.5 font-mono-code text-[10px]"
                    style={{ borderColor: 'var(--info)', background: 'var(--info-soft)', color: 'var(--info)' }}
                  >
                    已关联错题
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    let count = 0;
                    const existing = new Set(
                      confusionPairs.map(
                        (p) => `${p.termA.trim().toLowerCase()}||${p.termB.trim().toLowerCase()}`,
                      ),
                    );
                    for (const bp of BUILTIN_CONFUSION_PAIRS) {
                      const key = `${bp.termA.trim().toLowerCase()}||${bp.termB.trim().toLowerCase()}`;
                      if (existing.has(key)) continue;
                      existing.add(key);
                      addConfusionPair({
                        termA: bp.termA,
                        termB: bp.termB,
                        diffSummary: bp.diffSummary,
                        questionIds: [],
                      });
                      count += 1;
                    }
                    notify(
                      count > 0
                        ? `已导入 ${count} 组医学心理学高频对照卡`
                        : '高频对照卡已全部导入',
                      count > 0 ? 'success' : 'info',
                    );
                  }}
                  className="db-btn-ghost px-2.5 py-1 text-[11px]"
                  style={{ borderColor: 'var(--info)', color: 'var(--info)' }}
                >
                  导入医学心理学高频对照卡 ({BUILTIN_CONFUSION_PAIRS.length}组)
                </button>
                {confusionPairs.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const sample = createSampleConfusionPair();
                      addConfusionPair({
                        termA: sample.termA,
                        termB: sample.termB,
                        diffSummary: sample.diffSummary,
                        questionIds: [],
                      });
                    }}
                    className="db-btn-ghost px-2.5 py-1 text-[11px]"
                  >
                    加载示例（人格 vs 人格特征）
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                value={termA}
                onChange={(e) => setTermA(e.target.value)}
                placeholder="概念 A（例：人格 Personality）"
                className="db-input px-3 py-2 text-xs"
              />
              <input
                value={termB}
                onChange={(e) => setTermB(e.target.value)}
                placeholder="概念 B（例：人格特征 Traits）"
                className="db-input px-3 py-2 text-xs"
              />
            </div>
            <textarea
              value={diffSummary}
              onChange={(e) => setDiffSummary(e.target.value)}
              rows={2}
              placeholder="核心区分要点（例：整体结构 vs 构成维度，考题中看到……选 A）"
              className="db-input w-full p-2.5 text-xs leading-relaxed"
            />
            <div className="flex justify-end gap-2">
              {linkedQuestionId && (
                <button
                  type="button"
                  onClick={() => setLinkedQuestionId(null)}
                  className="db-btn-ghost px-3 py-1.5 text-xs"
                >
                  取消关联
                </button>
              )}
              <button type="submit" className="db-btn-primary flex items-center gap-1 px-4 py-1.5 text-xs">
                <Plus size={13} /> 保存对照卡
              </button>
            </div>
          </form>

          {confusionPairs.length === 0 ? (
            <div className="db-card py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              还没有易混淆对照卡。答错「概念混淆」类题目后，可在此把一对易混词归档对比，或直接从下方自动命中的内置概念开始专项练习。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {confusionPairs.map((pair) => {
                const matchedIds = savedPairMatches[pair.id] ?? [];
                const checked = selectedPairIds.includes(pair.id);
                return (
                  <div
                    key={pair.id}
                    className="db-card flex flex-col justify-between gap-3 p-4"
                    style={checked ? { borderColor: 'var(--info)' } : undefined}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <label className="mt-1 flex cursor-pointer items-center" title="纳入顶部批量专项练习">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedPairIds((prev) =>
                                prev.includes(pair.id)
                                  ? prev.filter((id) => id !== pair.id)
                                  : [...prev, pair.id],
                              )
                            }
                            className="h-3.5 w-3.5 accent-[var(--info)]"
                          />
                        </label>
                        <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs font-bold">
                          <span
                            className="truncate rounded-[2px] border px-2 py-1 text-center"
                            style={{
                              borderColor: 'var(--info)',
                              background: 'var(--info-soft)',
                              color: 'var(--info)',
                            }}
                          >
                            {pair.termA}
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>VS</span>
                          <span
                            className="truncate rounded-[2px] border px-2 py-1 text-center"
                            style={{
                              borderColor: 'var(--accent)',
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                            }}
                          >
                            {pair.termB}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPairIds((prev) => prev.filter((id) => id !== pair.id));
                            deleteConfusionPair(pair.id);
                          }}
                          className="rounded p-1 hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                          title="删除对照卡"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        {pair.diffSummary || '（未填写区分要点）'}
                      </p>
                    </div>
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        匹配 {matchedIds.length} 题
                      </span>
                      {matchedIds.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              launchSession({
                                target: 'recite',
                                questionIds: matchedIds,
                                label: `辨析速览：${pair.termA} vs ${pair.termB}`,
                              })
                            }
                            className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px]"
                          >
                            <BookOpen size={11} /> 速览
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              launchSession({
                                target: 'practice',
                                questionIds: matchedIds,
                                order: 'random',
                                autoStart: true,
                                label: `对照练习：${pair.termA} vs ${pair.termB}`,
                              })
                            }
                            className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                            style={{ borderColor: 'var(--info)', color: 'var(--info)' }}
                          >
                            <Play size={11} /> 专项练习 ({matchedIds.length})
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {autoMatchedBuiltins.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  题库自动命中的内置易混概念（{autoMatchedBuiltins.length} 组）
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  无需手动收录，可直接抽题辨析
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {autoMatchedBuiltins.map(({ bp, matchedIds }) => (
                  <div
                    key={bp.id}
                    className="db-card flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {bp.termA} <span style={{ color: 'var(--text-muted)' }}>vs</span> {bp.termB}
                      </div>
                      <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {bp.diffSummary}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          addConfusionPair({
                            termA: bp.termA,
                            termB: bp.termB,
                            diffSummary: bp.diffSummary,
                            questionIds: matchedIds,
                          });
                        }}
                        className="db-btn-ghost px-2 py-1 text-[11px]"
                      >
                        收录
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          launchSession({
                            target: 'practice',
                            questionIds: matchedIds,
                            order: 'random',
                            autoStart: true,
                            label: `易混辨析：${bp.termA} vs ${bp.termB}`,
                          })
                        }
                        className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                        style={{ borderColor: 'var(--info)', color: 'var(--info)' }}
                      >
                        <Play size={11} /> 直接练 ({matchedIds.length})
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : items.length === 0 ? (
        <div className="db-card py-14 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          {tab === 'active'
            ? reasonFilter === 'all'
              ? '太棒了，当前没有待攻克的错题！'
              : '当前错因筛选下暂无题目。'
            : '暂无已移出的历史错题记录。'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((q) => {
            const p = progressMap[q.id]!;
            const isExpanded = expandedId === q.id;
            const reasonMeta = p.mistakeReason ? MISTAKE_REASON_MAP[p.mistakeReason] : null;
            return (
              <div key={q.id} className="db-card overflow-hidden">
                <div
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-hover)]"
                  onClick={() => setExpandedId(isExpanded ? null : q.id)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <TypeBadge type={q.type} compact />
                      <DifficultyBadge difficulty={q.difficulty} compact />
                      <span
                        className="rounded px-1.5 py-0.5 font-mono-code text-[11px] font-semibold"
                        style={{ background: 'var(--hard-soft)', color: 'var(--hard)' }}
                      >
                        错 {p.wrongCount} 次
                      </span>
                      {reasonMeta && (
                        <span
                          className="rounded-[2px] border px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            borderColor: reasonMeta.color,
                            background: reasonMeta.bg,
                            color: reasonMeta.color,
                          }}
                        >
                          {reasonMeta.label}
                        </span>
                      )}
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {q.subject} · {formatRelativeTime(p.lastAttemptAt)}
                      </span>
                    </div>
                    <div className="mt-1.5 truncate text-sm font-medium">
                      {stripMarkdownPreview(q.stem)}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {tab === 'active' ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setWrongBookStatus(q.id, false);
                          notify('已标为掌握并移出错题本', 'success');
                        }}
                        className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
                        style={{ color: 'var(--success)' }}
                      >
                        <CheckCircle2 size={13} /> 已掌握
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setWrongBookStatus(q.id, true);
                          notify('已重新加入待攻克错题', 'info');
                        }}
                        className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
                      >
                        <RotateCcw size={13} /> 放回错题
                      </button>
                    )}
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </div>

                {isExpanded && (
                  <div
                    className="space-y-3 border-t p-4 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <div className="text-sm">
                      <RichContent content={q.stem} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-4 font-mono-code">
                        <span>
                          上次误选：
                          <strong style={{ color: 'var(--hard)' }}>
                            {p.lastUserAnswer?.length ? formatAnswerDisplay(q.type, p.lastUserAnswer) : '无记录'}
                          </strong>
                        </span>
                        <span>
                          正确答案：
                          <strong style={{ color: 'var(--success)' }}>
                            {formatAnswerDisplay(q.type, q.answer)}
                          </strong>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLinkedQuestionId(q.id);
                            setTab('contrast');
                          }}
                          className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
                        >
                          <ArrowLeftRight size={12} /> 建对照卡
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askGemini({
                              question: q,
                              userAnswer: p.lastUserAnswer,
                              mistakeReason: p.mistakeReason,
                              includeAnswer: true,
                              defaultPreset: 'mistake',
                            })
                          }
                          className="flex items-center gap-1 rounded-[2px] border px-2.5 py-1 text-xs font-medium transition-colors hover:opacity-90"
                          style={{
                            borderColor: 'var(--info)',
                            background: 'var(--info-soft)',
                            color: 'var(--info)',
                          }}
                        >
                          <Copy size={12} /> 复制 Good Learning 错因提示词
                        </button>
                      </div>
                    </div>

                    {/* Inline Mistake Reason Selector */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span style={{ color: 'var(--text-secondary)' }}>错因归类：</span>
                      {MISTAKE_REASON_LIST.map((r) => {
                        const active = p.mistakeReason === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setMistakeReason(q.id, active ? undefined : r.id)}
                            className="rounded-[2px] border px-2 py-0.5 text-[11px] font-semibold transition-colors"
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

                    {(() => {
                      const tbRef = extractTextbookRef(q);
                      const expText =
                        tbRef && q.explanation
                          ? stripLeadingTextbookTag(q.explanation) || q.explanation
                          : q.explanation;
                      if (!q.explanation && !tbRef) return null;
                      return (
                        <div className="space-y-1.5 rounded border p-3" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}>
                          {tbRef && (
                            <span
                              className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 font-mono-code text-[11px] font-semibold"
                              style={{
                                borderColor: 'var(--rhine-gold)',
                                background: 'var(--medium-soft)',
                                color: 'var(--rhine-gold)',
                              }}
                            >
                              <BookOpen size={11} />
                              {tbRef}
                            </span>
                          )}
                          {expText && <RichContent content={expText} />}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
