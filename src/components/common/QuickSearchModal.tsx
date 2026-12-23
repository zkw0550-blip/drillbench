import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, PenLine, Search } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { stripMarkdownPreview } from '../../lib/utils';
import { DifficultyBadge, StatusIcon, TypeBadge } from './Badges';

export const QuickSearchModal: React.FC = () => {
  const { searchOpen, setSearchOpen, questions, progressMap, launchSession } = useApp();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [searchOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? questions.slice(0, 20)
      : questions.filter((item) => {
          const prog = progressMap[item.id];
          const haystack = [
            item.stem,
            item.subject,
            item.chapter,
            item.explanation,
            ...item.tags,
            ...item.options.map((o) => o.text),
            prog?.note ?? '',
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
    return list.slice(0, 30);
  }, [questions, progressMap, query]);

  useEffect(() => {
    if (activeIdx >= results.length) setActiveIdx(0);
  }, [results.length, activeIdx]);

  if (!searchOpen) return null;

  const openQuestion = (id: string, target: 'practice' | 'recite') => {
    setSearchOpen(false);
    launchSession({
      target,
      questionIds: [id],
      autoStart: true,
      label: '搜索跳转',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[10vh]"
      style={{ background: 'rgba(6, 8, 12, 0.72)', backdropFilter: 'blur(3px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setSearchOpen(false);
      }}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div
          className="flex items-center gap-3 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search size={17} style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchOpen(false);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && results[activeIdx]) {
                e.preventDefault();
                openQuestion(results[activeIdx].id, e.shiftKey ? 'recite' : 'practice');
              }
            }}
            placeholder="搜索题干、选项、科目、标签、解析或个人笔记..."
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <kbd>ESC</kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              没有找到匹配 “{query}” 的题目
            </div>
          ) : (
            results.map((q, idx) => {
              const selected = idx === activeIdx;
              return (
                <div
                  key={q.id}
                  onMouseEnter={() => setActiveIdx(idx)}
                  className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition-colors"
                  style={{
                    background: selected ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => openQuestion(q.id, 'practice')}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span className="mt-0.5 shrink-0">
                      <StatusIcon progress={progressMap[q.id]} size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate text-sm font-medium"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {stripMarkdownPreview(q.stem)}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <TypeBadge type={q.type} compact />
                        <DifficultyBadge difficulty={q.difficulty} compact />
                        <span style={{ color: 'var(--text-muted)' }}>
                          {q.subject}
                          {q.chapter ? ` · ${q.chapter}` : ''}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openQuestion(q.id, 'practice')}
                      className="rounded p-1.5 text-xs hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--text-secondary)' }}
                      title="刷题模式打开"
                    >
                      <PenLine size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openQuestion(q.id, 'recite')}
                      className="rounded p-1.5 text-xs hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--text-secondary)' }}
                      title="背题模式打开"
                    >
                      <BookOpen size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div
          className="flex items-center justify-between border-t px-4 py-2 text-[11px]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          <span>共匹配 {results.length} 条结果</span>
          <div className="flex items-center gap-3">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> 选择
            </span>
            <span>
              <kbd>Enter</kbd> 刷题
            </span>
            <span>
              <kbd>Shift</kbd>+<kbd>Enter</kbd> 背题
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
