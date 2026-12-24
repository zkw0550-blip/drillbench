import React, { useEffect, useMemo, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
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
    enrollInSRS,
    updateNote,
    launchSession,
    askGemini,
    reportActiveQuestion,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'active' | 'resolved'>('active');
  const [subject, setSubject] = useState('all');
  const [onlyFrequent, setOnlyFrequent] = useState(false);
  const [sortBy, setSortBy] = useState<'wrongCount' | 'recent'>('wrongCount');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!expandedId) return;
    const q = questions.find((item) => item.id === expandedId);
    if (!q) return;
    const p = progressMap[q.id];
    void reportActiveQuestion({
      question: q,
      mode: 'wrong-book',
      userAnswer: p?.lastUserAnswer,
      revealed: true,
      includeAnswer: true,
      defaultPreset: 'mistake',
    });
  }, [expandedId, questions, progressMap, reportActiveQuestion]);

  const items = useMemo(() => {
    const list = questions.filter((q) => {
      const p = progressMap[q.id];
      if (!p) return false;
      if (tab === 'active' && !p.inWrongBook) return false;
      if (tab === 'resolved' && !(p.wrongCount > 0 && !p.inWrongBook)) return false;
      if (subject !== 'all' && q.subject !== subject) return false;
      if (onlyFrequent && p.wrongCount < 2) return false;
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
  }, [questions, progressMap, tab, subject, onlyFrequent, sortBy]);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">智能错题本</h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            刷题与模拟考答错后自动收录；连续答对指定次数会自动移出（可在设置调整）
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
            disabled={items.length === 0}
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
            disabled={items.length === 0}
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
      <div className="db-card flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('active')}
            className="rounded-md px-3 py-1.5 text-xs font-semibold"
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
            className="rounded-md px-3 py-1.5 text-xs font-semibold"
            style={{
              background: tab === 'resolved' ? 'var(--success-soft)' : 'transparent',
              color: tab === 'resolved' ? 'var(--success)' : 'var(--text-secondary)',
            }}
          >
            已掌握移出 ({resolvedTotal})
          </button>
        </div>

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
            仅高频错题 (≥2次)
          </label>
        </div>
      </div>

      {/* List */}
      {items.length === 0 ? (
        <div className="db-card py-14 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          {tab === 'active' ? '太棒了，当前没有待攻克的错题！' : '暂无已移出的历史错题记录。'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((q) => {
            const p = progressMap[q.id]!;
            const isExpanded = expandedId === q.id;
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
                      <button
                        type="button"
                        onClick={() =>
                          askGemini({
                            question: q,
                            userAnswer: p.lastUserAnswer,
                            includeAnswer: true,
                            defaultPreset: 'mistake',
                          })
                        }
                        className="flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:opacity-90"
                        style={{
                          borderColor: 'rgba(129, 140, 248, 0.45)',
                          background: 'rgba(99, 102, 241, 0.12)',
                          color: '#a5b4fc',
                        }}
                      >
                        <Sparkles size={12} /> 问 Gemini 剖析错因
                      </button>
                    </div>
                    {q.explanation && (
                      <div className="rounded border p-3" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}>
                        <RichContent content={q.explanation} />
                      </div>
                    )}
                    <div>
                      <div className="mb-1 text-[11px] font-semibold" style={{ color: 'var(--info)' }}>
                        错题复盘笔记（失焦自动保存）
                      </div>
                      <textarea
                        defaultValue={p.note}
                        onBlur={(e) => {
                          if (e.target.value !== p.note) {
                            updateNote(q.id, e.target.value);
                            notify('复盘笔记已保存', 'success');
                          }
                        }}
                        rows={2}
                        placeholder="写下当时为什么选错、关键考点是什么..."
                        className="db-input w-full p-2 text-xs"
                      />
                    </div>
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
