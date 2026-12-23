import React, { useMemo, useState } from 'react';
import { BookOpen, Play, Sparkles, Star } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { DifficultyBadge, formatAnswerDisplay, TypeBadge } from '../components/common/Badges';
import { RichContent } from '../components/common/RichContent';

export const FavoritesPage: React.FC = () => {
  const {
    questions,
    progressMap,
    subjects,
    toggleBookmark,
    updateNote,
    launchSession,
    askGemini,
    notify,
  } = useApp();

  const [subject, setSubject] = useState('all');

  const items = useMemo(
    () =>
      questions.filter(
        (q) =>
          Boolean(progressMap[q.id]?.bookmarked) &&
          (subject === 'all' || q.subject === subject),
      ),
    [questions, progressMap, subject],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">收藏夹</h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            共收藏 {items.length} 道重点题目，可一键开启刷题或考前背题
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() =>
              launchSession({
                target: 'recite',
                questionIds: items.map((q) => q.id),
                onlyBookmarked: true,
                label: '收藏夹背题',
              })
            }
            className="db-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <BookOpen size={14} /> 收藏背题
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() =>
              launchSession({
                target: 'practice',
                questionIds: items.map((q) => q.id),
                onlyBookmarked: true,
                autoStart: true,
                label: '收藏夹重刷',
              })
            }
            className="db-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
          >
            <Play size={14} /> 刷收藏题 ({items.length})
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="db-card py-14 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          暂无收藏题目。刷题或背题时按 <kbd>F</kbd> 或点击星标即可收藏。
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((q) => {
            const p = progressMap[q.id];
            return (
              <div key={q.id} className="db-card space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <TypeBadge type={q.type} compact />
                    <DifficultyBadge difficulty={q.difficulty} compact />
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {q.subject}
                      {q.chapter ? ` · ${q.chapter}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-xs" style={{ color: 'var(--success)' }}>
                      答案：{formatAnswerDisplay(q.type, q.answer)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        askGemini({
                          question: q,
                          includeAnswer: true,
                          defaultPreset: 'explain',
                        })
                      }
                      className="flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors hover:opacity-90"
                      style={{
                        borderColor: 'rgba(129, 140, 248, 0.45)',
                        background: 'rgba(99, 102, 241, 0.12)',
                        color: '#a5b4fc',
                      }}
                    >
                      <Sparkles size={11} /> 问 Gemini
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleBookmark(q.id);
                        notify('已取消收藏', 'info');
                      }}
                      className="rounded p-1 hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--accent)' }}
                      title="取消收藏"
                    >
                      <Star size={16} style={{ fill: 'var(--accent)' }} />
                    </button>
                  </div>
                </div>

                <div className="text-sm">
                  <RichContent content={q.stem} />
                </div>

                {q.explanation && (
                  <div
                    className="rounded-md border p-3 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <RichContent content={q.explanation} />
                  </div>
                )}

                <textarea
                  defaultValue={p?.note ?? ''}
                  onBlur={(e) => {
                    if (e.target.value !== (p?.note ?? '')) {
                      updateNote(q.id, e.target.value);
                      notify('笔记已保存', 'success');
                    }
                  }}
                  rows={2}
                  placeholder="添加个人重点笔记（失焦自动保存）..."
                  className="db-input w-full p-2 text-xs"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
