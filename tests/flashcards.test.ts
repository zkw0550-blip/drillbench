import { describe, expect, it } from 'vitest';
import {
  buildAnswerSummary,
  extractKeyTakeaways,
  extractKnowledgeFlashcard,
} from '../src/lib/flashcards';
import type { Question } from '../src/types';

const SAMPLE_SINGLE: Question = {
  id: 'q_fc_1',
  type: 'single',
  subject: '医学心理学',
  chapter: '第一章',
  tags: ['基础'],
  difficulty: 'medium',
  stem: '以下哪项最准确描述了时间复杂度为 $O(\\log n)$ 的查找算法？',
  options: [
    { key: 'A', text: '顺序查找' },
    { key: 'B', text: '二分查找' },
  ],
  answer: ['B'],
  explanation: '【教材 P.12】1. 答案选B。二分查找每次将区间折半，时间复杂度为 $O(\\log n)$；空间复杂度为 $O(1)$。顺序查找需要遍历，复杂度为 $O(n)$。',
  createdAt: 1,
  updatedAt: 1,
};

const SAMPLE_BOOL: Question = {
  id: 'q_fc_2',
  type: 'boolean',
  subject: '医学心理学',
  chapter: '第二章',
  tags: ['情绪'],
  difficulty: 'easy',
  stem: '情绪通常比情感更稳定持久。',
  options: [
    { key: 'A', text: '正确' },
    { key: 'B', text: '错误' },
  ],
  answer: ['B'],
  explanation: '',
  createdAt: 2,
  updatedAt: 2,
};

describe('flashcards', () => {
  it('builds readable answer summaries for single, multiple, and boolean questions', () => {
    expect(buildAnswerSummary(SAMPLE_SINGLE)).toBe('B. 二分查找');
    expect(buildAnswerSummary(SAMPLE_BOOL)).toBe('错误');
    expect(
      buildAnswerSummary({
        ...SAMPLE_SINGLE,
        type: 'multiple',
        answer: ['A', 'B'],
      }),
    ).toBe('A. 顺序查找\nB. 二分查找');
  });

  it('extracts concise key takeaways while preserving LaTeX and stripping textbook badges', () => {
    const card = extractKnowledgeFlashcard(SAMPLE_SINGLE);
    expect(card.textbookRef).toContain('12');
    expect(card.keyTakeaways.length).toBeGreaterThanOrEqual(2);
    expect(card.keyTakeaways.join(' ')).toContain('$O(\\log n)$');
    expect(card.keyTakeaways.join(' ')).toContain('$O(1)$');
    expect(card.keyTakeaways.some((t) => /^答案选B/.test(t))).toBe(false);
  });

  it('falls back cleanly when explanation is empty', () => {
    const points = extractKeyTakeaways('', '错误');
    expect(points).toEqual(['核心结论：错误']);
  });
});
