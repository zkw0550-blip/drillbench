import React, { useMemo, useState } from 'react';
import {
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileUp,
  Plus,
  Search,
  Star,
  Timer,
  Trash2,
} from 'lucide-react';
import type { Difficulty, QuestionType } from '../types';
import { useApp } from '../store/AppContext';
import { stripMarkdownPreview } from '../lib/utils';
import { getChaptersForScope } from '../lib/rhineArchive';
import { DifficultyBadge, StatusIcon, TypeBadge } from '../components/common/Badges';
import { Modal } from '../components/common/Modal';

const PAGE_SIZE = 25;

export const BankPage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    allTags,
    setImportOpen,
    openNewQuestionEditor,
    openEditQuestionEditor,
    deleteQuestions,
    batchUpdateQuestions,
    enrollInSRS,
    toggleBookmark,
    launchSession,
    notify,
  } = useApp();

  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [chapterFilter, setChapterFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'all'>('all');
  const [diffFilter, setDiffFilter] = useState<Difficulty | 'all'>('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'correct' | 'wrong'>('all');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [batchDiff, setBatchDiff] = useState<Difficulty | ''>('');
  const [batchTag, setBatchTag] = useState('');

  // Same-bank pruning panel & unified confirmation modal
  const [prunePanelOpen, setPrunePanelOpen] = useState(false);
  const [pruneSubject, setPruneSubject] = useState('');
  const [pruneSelectedChapters, setPruneSelectedChapters] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    title: string;
    description: string;
    ids: string[];
  } | null>(null);

  const availableFilterChapters = useMemo(
    () => getChaptersForScope(questions, progressMap, subjectFilter),
    [questions, progressMap, subjectFilter],
  );

  const effectivePruneSubject =
    pruneSubject && subjects.includes(pruneSubject) ? pruneSubject : (subjects[0] ?? '');

  const pruneChapters = useMemo(
    () =>
      effectivePruneSubject
        ? getChaptersForScope(questions, progressMap, effectivePruneSubject)
        : [],
    [questions, progressMap, effectivePruneSubject],
  );

  const pruneSubjectIds = useMemo(
    () =>
      effectivePruneSubject
        ? questions.filter((q) => q.subject === effectivePruneSubject).map((q) => q.id)
        : [],
    [questions, effectivePruneSubject],
  );

  const pruneSelectedIds = useMemo(() => {
    if (!effectivePruneSubject || pruneSelectedChapters.length === 0) return [];
    const set = new Set(pruneSelectedChapters);
    return questions
      .filter((q) => q.subject === effectivePruneSubject && set.has(q.chapter.trim() || '未分章节'))
      .map((q) => q.id);
  }, [questions, effectivePruneSubject, pruneSelectedChapters]);

  const filtered = useMemo(() => {
    const qLower = query.trim().toLowerCase();
    return questions.filter((item) => {
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      if (chapterFilter !== 'all' && (item.chapter.trim() || '未分章节') !== chapterFilter) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (diffFilter !== 'all' && item.difficulty !== diffFilter) return false;
      if (tagFilter !== 'all' && !item.tags.includes(tagFilter)) return false;

      const prog = progressMap[item.id];
      if (statusFilter === 'todo' && prog && prog.attempts > 0) return false;
      if (statusFilter === 'correct' && prog?.lastResult !== 'correct') return false;
      if (statusFilter === 'wrong' && prog?.lastResult !== 'wrong' && !prog?.inWrongBook) return false;

      if (qLower) {
        const text = `${item.stem} ${item.subject} ${item.chapter} ${item.tags.join(' ')} ${item.options.map((o) => o.text).join(' ')}`.toLowerCase();
        if (!text.includes(qLower)) return false;
      }
      return true;
    });
  }, [questions, progressMap, query, subjectFilter, chapterFilter, typeFilter, diffFilter, tagFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const allPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.id));

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageItems.forEach((i) => next.delete(i.id));
      } else {
        pageItems.forEach((i) => next.add(i.id));
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((item) => selectedIds.has(item.id));

  const selectedArray = useMemo(
    () => Array.from(selectedIds).filter((id) => questions.some((q) => q.id === id)),
    [selectedIds, questions],
  );

  const exportTarget =
    selectedArray.length > 0
      ? questions.filter((q) => selectedIds.has(q.id))
      : filtered;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">题库管理</h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            共 {questions.length} 题 · 当前筛选匹配 {filtered.length} 题
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => {
              if (!prunePanelOpen && subjectFilter !== 'all') {
                setPruneSubject(subjectFilter);
                setPruneSelectedChapters([]);
              }
              setPrunePanelOpen((v) => !v);
            }}
            className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
            style={
              prunePanelOpen
                ? { borderColor: 'var(--hard)', color: 'var(--hard)', background: 'var(--hard-soft)' }
                : undefined
            }
          >
            <Trash2 size={14} /> 题库删减
          </button>

          <button
            type="button"
            onClick={openNewQuestionEditor}
            className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus size={14} /> 手动新建
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              disabled={exportTarget.length === 0}
              className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Download size={14} />
              导出 {selectedArray.length > 0 ? `(${selectedArray.length})` : `(${exportTarget.length})`}
            </button>
            {exportMenuOpen && (
              <div
                className="absolute right-0 z-20 mt-1.5 w-36 overflow-hidden rounded-lg border py-1 shadow-lg"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                onMouseLeave={() => setExportMenuOpen(false)}
              >
                {[
                  { label: '导出 JSON', format: 'json' as const },
                  { label: '导出 Excel (.xlsx)', format: 'xlsx' as const },
                  { label: '导出 CSV', format: 'csv' as const },
                  { label: '导出 Markdown', format: 'md' as const },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      void import('../lib/parsers/structuredParser').then((m) => {
                        if (opt.format === 'json') m.exportToJson(exportTarget);
                        else if (opt.format === 'xlsx') m.exportToExcel(exportTarget);
                        else if (opt.format === 'csv') m.exportToCsv(exportTarget);
                        else m.exportToMarkdown(exportTarget);
                        notify(`已导出 ${exportTarget.length} 道题目`, 'success');
                      });
                    }}
                    className="block w-full px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="db-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
          >
            <FileUp size={14} /> 导入 PDF / 题库
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="db-card grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-7">
        <div className="relative lg:col-span-2">
          <Search
            size={14}
            className="absolute top-1/2 left-2.5 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="搜索题干、选项、章节、标签..."
            className="db-input w-full py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => {
            setSubjectFilter(e.target.value);
            setChapterFilter('all');
            setPage(1);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部科目</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={chapterFilter}
          onChange={(e) => {
            setChapterFilter(e.target.value);
            setPage(1);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部单元/章节</option>
          {availableFilterChapters.map((c) => (
            <option key={c.chapter} value={c.chapter}>
              {c.chapter} ({c.count})
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as QuestionType | 'all');
            setPage(1);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部题型</option>
          <option value="single">单选题</option>
          <option value="multiple">多选题</option>
          <option value="boolean">判断题</option>
        </select>
        <select
          value={diffFilter}
          onChange={(e) => {
            setDiffFilter(e.target.value as Difficulty | 'all');
            setPage(1);
          }}
          className="db-input px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部难度</option>
          <option value="easy">简单</option>
          <option value="medium">中等</option>
          <option value="hard">困难</option>
        </select>
        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'todo' | 'correct' | 'wrong');
              setPage(1);
            }}
            className="db-input min-w-0 flex-1 px-2 py-1.5 text-xs"
          >
            <option value="all">全部状态</option>
            <option value="todo">未刷</option>
            <option value="correct">答对</option>
            <option value="wrong">答错/错题</option>
          </select>
          <select
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
              setPage(1);
            }}
            className="db-input min-w-0 flex-1 px-2 py-1.5 text-xs"
          >
            <option value="all">标签</option>
            {allTags.map((t) => (
              <option key={t} value={t}>#{t}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Same-Bank Prune Panel */}
      {prunePanelOpen && effectivePruneSubject && (
        <div
          className="db-card space-y-3 border p-4 text-xs"
          style={{ borderColor: 'var(--hard)', background: 'var(--bg-surface)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold" style={{ color: 'var(--hard)' }}>
                题库删减管理
              </span>
              <select
                value={effectivePruneSubject}
                onChange={(e) => {
                  setPruneSubject(e.target.value);
                  setPruneSelectedChapters([]);
                }}
                className="db-input px-2.5 py-1 text-xs"
              >
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}（{questions.filter((q) => q.subject === s).length} 题）
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPruneSelectedChapters(pruneChapters.map((c) => c.chapter))}
                className="text-[11px] underline"
                style={{ color: 'var(--accent)' }}
              >
                全选所有单元
              </button>
              <button
                type="button"
                disabled={pruneSelectedChapters.length === 0}
                onClick={() => setPruneSelectedChapters([])}
                className="text-[11px] underline disabled:opacity-40"
                style={{ color: 'var(--text-muted)' }}
              >
                取消全选
              </button>
            </div>
          </div>

          <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto pr-1">
            {pruneChapters.map((ch) => {
              const checked = pruneSelectedChapters.includes(ch.chapter);
              return (
                <label
                  key={ch.chapter}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 transition-colors"
                  style={{
                    borderColor: checked ? 'var(--hard)' : 'var(--border)',
                    background: checked ? 'var(--hard-soft)' : 'var(--bg-elevated)',
                    color: checked ? 'var(--hard)' : 'var(--text-primary)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setPruneSelectedChapters((prev) =>
                        prev.includes(ch.chapter)
                          ? prev.filter((x) => x !== ch.chapter)
                          : [...prev, ch.chapter],
                      )
                    }
                    className="accent-[var(--hard)]"
                  />
                  <span>{ch.chapter}</span>
                  <span className="font-mono-code opacity-75">· {ch.count} 题</span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              disabled={pruneSelectedIds.length === 0}
              onClick={() =>
                setDeleteConfirm({
                  title: '确认删减已选单元',
                  description: `即将从题库「${effectivePruneSubject}」删除 ${pruneSelectedChapters.length} 个单元，共 ${pruneSelectedIds.length} 道题目（同题库其他单元将完整保留）。`,
                  ids: pruneSelectedIds,
                })
              }
              className="db-btn-ghost px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              style={{ borderColor: 'var(--hard)', color: 'var(--hard)' }}
            >
              删减已选单元（{pruneSelectedIds.length} 题）
            </button>
            <button
              type="button"
              disabled={pruneSubjectIds.length === 0}
              onClick={() =>
                setDeleteConfirm({
                  title: `确认删除整个题库「${effectivePruneSubject}」`,
                  description: `即将删除题库「${effectivePruneSubject}」下的全部 ${pruneSubjectIds.length} 道题目，此操作不可撤销（其他科目题库不受影响）。`,
                  ids: pruneSubjectIds,
                })
              }
              className="rounded-md px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
              style={{ background: 'var(--hard)' }}
            >
              删除整个题库「{effectivePruneSubject}」（{pruneSubjectIds.length} 题）
            </button>
          </div>
        </div>
      )}

      {/* Batch Action Bar */}
      {selectedArray.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs"
          style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold" style={{ color: 'var(--accent)' }}>
              已选 {selectedArray.length} 题
            </span>
            {filtered.length > 0 && !allFilteredSelected && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(filtered.map((q) => q.id)))}
                className="underline"
                style={{ color: 'var(--accent)' }}
              >
                全选筛选全部 {filtered.length} 题
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              清空选择
            </button>
            <select
              value={batchDiff}
              onChange={(e) => setBatchDiff(e.target.value as Difficulty | '')}
              className="db-input px-2 py-1 text-xs"
            >
              <option value="">改难度...</option>
              <option value="easy">简单</option>
              <option value="medium">中等</option>
              <option value="hard">困难</option>
            </select>
            <input
              value={batchTag}
              onChange={(e) => setBatchTag(e.target.value)}
              placeholder="批量追加标签"
              className="db-input w-28 px-2 py-1 text-xs"
            />
            {(batchDiff || batchTag.trim()) && (
              <button
                type="button"
                onClick={async () => {
                  await batchUpdateQuestions(selectedArray, {
                    difficulty: batchDiff || undefined,
                    addTags: batchTag.trim() ? [batchTag.trim()] : undefined,
                  });
                  setBatchDiff('');
                  setBatchTag('');
                  notify('已批量更新选中题目', 'success');
                }}
                className="db-btn-primary px-2.5 py-1 text-xs"
              >
                应用
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const n = await enrollInSRS(selectedArray);
                notify(`已将 ${n} 道题加入今日复习计划`, 'success');
              }}
              className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
              style={{ background: 'var(--bg-surface)' }}
            >
              <BrainCircuit size={13} /> 加入复习
            </button>
            <button
              type="button"
              onClick={() =>
                launchSession({
                  target: 'exam',
                  questionIds: selectedArray,
                  label: `自定义选题组卷（${selectedArray.length}题）`,
                })
              }
              className="db-btn-ghost flex items-center gap-1 px-2.5 py-1 text-xs"
              style={{ background: 'var(--bg-surface)' }}
            >
              <Timer size={13} /> 生成模拟卷
            </button>
            <button
              type="button"
              onClick={() =>
                setDeleteConfirm({
                  title: '确认批量删除选中题目',
                  description: `即将删除当前勾选的 ${selectedArray.length} 道题目，此操作不可撤销。`,
                  ids: selectedArray,
                })
              }
              className="rounded-md px-2.5 py-1 font-semibold text-white"
              style={{ background: 'var(--hard)' }}
            >
              <Trash2 size={12} className="mr-1 inline" /> 删除
            </button>
          </div>
        </div>
      )}

      {/* High-density LeetCode-style Table */}
      <div className="db-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: 'var(--border)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAllPage}
                    className="accent-[var(--accent)]"
                  />
                </th>
                <th className="w-12 px-2 py-2.5">状态</th>
                <th className="px-3 py-2.5">题目</th>
                <th className="w-20 px-2 py-2.5">题型</th>
                <th className="w-36 px-2 py-2.5">科目 / 章节</th>
                <th className="w-16 px-2 py-2.5">难度</th>
                <th className="w-20 px-2 py-2.5 text-center">正确率</th>
                <th className="w-24 px-3 py-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center" style={{ color: 'var(--text-muted)' }}>
                    没有匹配的题目。试试调整筛选条件，或点击右上角「导入 PDF / 题库」。
                  </td>
                </tr>
              ) : (
                pageItems.map((q, idx) => {
                  const prog = progressMap[q.id];
                  const acc =
                    prog && prog.attempts > 0
                      ? `${Math.round((prog.correctCount / prog.attempts) * 100)}%`
                      : '--';
                  return (
                    <tr
                      key={q.id}
                      className="border-b transition-colors hover:bg-[var(--bg-hover)]"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: idx % 2 === 1 ? 'rgba(128,128,128,0.03)' : 'transparent',
                      }}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(q.id)}
                          onChange={() => toggleSelectOne(q.id)}
                          className="accent-[var(--accent)]"
                        />
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusIcon progress={prog} size={15} />
                      </td>
                      <td className="max-w-[380px] px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            launchSession({
                              target: 'practice',
                              questionIds: [q.id],
                              autoStart: true,
                              label: '单题练习',
                            })
                          }
                          className="block w-full truncate text-left text-[13px] font-medium hover:text-[var(--accent)]"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {stripMarkdownPreview(q.stem)}
                        </button>
                        {q.tags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {q.tags.slice(0, 4).map((t) => (
                              <span
                                key={t}
                                className="rounded px-1.5 py-[1px] text-[10px]"
                                style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2.5">
                        <TypeBadge type={q.type} compact />
                      </td>
                      <td className="px-2 py-2.5" style={{ color: 'var(--text-secondary)' }}>
                        <div className="truncate">{q.subject}</div>
                        {q.chapter && (
                          <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {q.chapter}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2.5">
                        <DifficultyBadge difficulty={q.difficulty} compact />
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                        {acc}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => toggleBookmark(q.id)}
                            className="rounded p-1 hover:bg-[var(--bg-elevated)]"
                            style={{ color: prog?.bookmarked ? 'var(--accent)' : 'var(--text-muted)' }}
                            title="收藏"
                          >
                            <Star size={14} style={prog?.bookmarked ? { fill: 'var(--accent)' } : undefined} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditQuestionEditor(q)}
                            className="rounded p-1 hover:bg-[var(--bg-elevated)]"
                            style={{ color: 'var(--text-secondary)' }}
                            title="编辑"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteConfirm({
                                title: '确认删除该题目',
                                description: `即将删除：${stripMarkdownPreview(q.stem).slice(0, 80)}${q.stem.length > 80 ? '…' : ''}`,
                                ids: [q.id],
                              })
                            }
                            className="rounded p-1 hover:bg-[var(--bg-elevated)]"
                            style={{ color: 'var(--text-muted)' }}
                            title="删除"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              第 {safePage} / {totalPages} 页 · 共 {filtered.length} 条
            </span>
            {filtered.length > pageItems.length && !allFilteredSelected && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(filtered.map((q) => q.id)))}
                className="underline"
                style={{ color: 'var(--accent)' }}
              >
                全选筛选全部 {filtered.length} 题
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="db-btn-ghost flex items-center px-2 py-1 text-xs"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="db-btn-ghost flex items-center px-2 py-1 text-xs"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Unified Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteConfirm)}
        onClose={() => setDeleteConfirm(null)}
        title={deleteConfirm?.title ?? '确认删除'}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex w-full justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteConfirm(null)}
              className="db-btn-ghost px-3 py-1.5 text-xs"
            >
              取消
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!deleteConfirm) return;
                const { ids } = deleteConfirm;
                setDeleteConfirm(null);
                await deleteQuestions(ids);
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  ids.forEach((id) => next.delete(id));
                  return next;
                });
                setPruneSelectedChapters([]);
                notify(`已删除 ${ids.length} 道题目`, 'info');
              }}
              className="rounded-md px-3.5 py-1.5 text-xs font-semibold text-white"
              style={{ background: 'var(--hard)' }}
            >
              确认删除（{deleteConfirm?.ids.length ?? 0} 题）
            </button>
          </div>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {deleteConfirm?.description}
        </p>
      </Modal>
    </div>
  );
};
