import React from 'react';
import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import type { Difficulty, QuestionProgress, QuestionType } from '../../types';

export const TYPE_LABELS: Record<QuestionType, string> = {
  single: '单选',
  multiple: '多选',
  boolean: '判断',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

export const DifficultyBadge: React.FC<{ difficulty: Difficulty; compact?: boolean }> = ({
  difficulty,
  compact,
}) => {
  const styles: Record<Difficulty, { color: string; bg: string }> = {
    easy: { color: 'var(--easy)', bg: 'var(--easy-soft)' },
    medium: { color: 'var(--medium)', bg: 'var(--medium-soft)' },
    hard: { color: 'var(--hard)', bg: 'var(--hard-soft)' },
  };
  const s = styles[difficulty];
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{ color: s.color, background: s.bg, fontSize: compact ? '11px' : '12px' }}
    >
      {DIFFICULTY_LABELS[difficulty]}
    </span>
  );
};

export const TypeBadge: React.FC<{ type: QuestionType; compact?: boolean }> = ({
  type,
  compact,
}) => {
  const colors: Record<QuestionType, { color: string; bg: string }> = {
    single: { color: 'var(--info)', bg: 'var(--info-soft)' },
    multiple: { color: 'var(--accent)', bg: 'var(--accent-soft)' },
    boolean: { color: 'var(--easy)', bg: 'var(--easy-soft)' },
  };
  const c = colors[type];
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{ color: c.color, background: c.bg, fontSize: compact ? '11px' : '12px' }}
    >
      {TYPE_LABELS[type]}
    </span>
  );
};

export const StatusIcon: React.FC<{ progress?: QuestionProgress; size?: number }> = ({
  progress,
  size = 16,
}) => {
  if (!progress || progress.attempts === 0) {
    return <Circle size={size} style={{ color: 'var(--text-muted)', opacity: 0.45 }} />;
  }
  if (progress.lastResult === 'correct') {
    return <CheckCircle2 size={size} style={{ color: 'var(--success)' }} />;
  }
  return <XCircle size={size} style={{ color: 'var(--hard)' }} />;
};

export function formatAnswerDisplay(type: QuestionType, answer: string[]): string {
  if (answer.length === 0) return '未设置';
  if (type === 'boolean') {
    return answer[0] === 'A' ? '正确' : '错误';
  }
  return answer.slice().sort().join('');
}
