import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  buildCsvString,
  buildMarkdownString,
  parseCsvQuestions,
  parseExcelBuffer,
  parseJsonQuestions,
  parseMarkdownQuestions,
} from '../src/lib/parsers/structuredParser';
import type { Question } from '../src/types';

const SAMPLE_QS: Question[] = [
  {
    id: 'q1',
    type: 'single',
    subject: '算法',
    chapter: '第一章',
    difficulty: 'easy',
    tags: ['复杂度', '基础'],
    stem: '含有"引号"和,逗号的题干是什么？',
    options: [
      { key: 'A', text: '选项A,含逗号' },
      { key: 'B', text: '选项B' },
    ],
    answer: ['A'],
    explanation: '第一行解析\n第二行解析',
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'q2',
    type: 'multiple',
    subject: '网络',
    chapter: '第二章',
    difficulty: 'hard',
    tags: ['TCP'],
    stem: '多选题示例？',
    options: [
      { key: 'A', text: 'X' },
      { key: 'B', text: 'Y' },
      { key: 'C', text: 'Z' },
    ],
    answer: ['A', 'C'],
    explanation: '多选解析',
    createdAt: 2,
    updatedAt: 2,
  },
  {
    id: 'q3',
    type: 'boolean',
    subject: '基础',
    chapter: '第三章',
    difficulty: 'medium',
    tags: [],
    stem: '判断题示例。',
    options: [
      { key: 'A', text: '正确' },
      { key: 'B', text: '错误' },
    ],
    answer: ['B'],
    explanation: '判断解析',
    createdAt: 3,
    updatedAt: 3,
  },
];

describe('structuredParser', () => {
  it('round-trips CSV with BOM, quoted commas, quotes, and multiline explanations', () => {
    const csv = buildCsvString(SAMPLE_QS);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const drafts = parseCsvQuestions(csv);
    expect(drafts).toHaveLength(3);
    expect(drafts[0].stem).toBe('含有"引号"和,逗号的题干是什么？');
    expect(drafts[0].options[0].text).toBe('选项A,含逗号');
    expect(drafts[0].explanation).toContain('第二行解析');
    expect(drafts[1].type).toBe('multiple');
    expect(drafts[1].answer).toEqual(['A', 'C']);
    expect(drafts[2].type).toBe('boolean');
    expect(drafts[2].answer).toEqual(['B']);
  });

  it('parses native JSON and external JSON schemas', () => {
    const native = parseJsonQuestions(JSON.stringify(SAMPLE_QS));
    expect(native).toHaveLength(3);
    expect(native[1].answer).toEqual(['A', 'C']);

    const external = parseJsonQuestions(
      JSON.stringify({
        questions: [
          {
            question: 'External Q?',
            options: { A: 'foo', B: 'bar', C: 'baz' },
            correctAnswer: 'BC',
            analysis: 'because',
            tags: 't1,t2',
            difficulty: '困难',
          },
        ],
      }),
    );
    expect(external).toHaveLength(1);
    expect(external[0].type).toBe('multiple');
    expect(external[0].answer).toEqual(['B', 'C']);
    expect(external[0].difficulty).toBe('hard');
    expect(external[0].tags).toEqual(['t1', 't2']);
  });

  it('parses Excel buffers cleanly', () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        题型: '单选',
        科目: '数学',
        题干: '1 + 1 = ?',
        选项A: '1',
        选项B: '2',
        选项C: '3',
        答案: 'B',
        难度: '简单',
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const drafts = parseExcelBuffer(out);
    expect(drafts).toHaveLength(1);
    expect(drafts[0].answer).toEqual(['B']);
    expect(drafts[0].subject).toBe('数学');
    expect(drafts[0].difficulty).toBe('easy');
  });

  it('round-trips Markdown export/import cleanly', () => {
    const md = buildMarkdownString(SAMPLE_QS);
    const drafts = parseMarkdownQuestions(md);
    expect(drafts).toHaveLength(3);
    expect(drafts[0].type).toBe('single');
    expect(drafts[0].answer).toEqual(['A']);
    expect(drafts[1].type).toBe('multiple');
    expect(drafts[1].answer).toEqual(['A', 'C']);
    expect(drafts[2].type).toBe('boolean');
    expect(drafts[2].answer).toEqual(['B']);
  });
});
