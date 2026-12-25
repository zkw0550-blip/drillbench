import * as XLSX from 'xlsx';
import type {
  Difficulty,
  ParsedQuestionDraft,
  Question,
  QuestionOption,
  QuestionType,
} from '../../types';
import { formatDateKey, generateId, triggerDownload } from '../utils';
import { parseQuestionsFromText } from './textQuestionParser';

export interface StructuredImportDefaults {
  defaultSubject?: string;
  defaultChapter?: string;
  defaultDifficulty?: Difficulty;
  defaultTags?: string[];
}

function normalizeType(raw: unknown, answer: string[]): QuestionType {
  const s = String(raw ?? '').trim().toLowerCase();
  if (/多|multi/.test(s)) return 'multiple';
  if (/判|是非|bool|true|false|t\/f/.test(s)) return 'boolean';
  if (/单|single/.test(s)) return 'single';
  return answer.length >= 2 ? 'multiple' : 'single';
}

function normalizeDifficulty(raw: unknown, fallback: Difficulty): Difficulty {
  const s = String(raw ?? '').trim().toLowerCase();
  if (/难|hard|困难|较难/.test(s)) return 'hard';
  if (/易|easy|简单|容易|基础/.test(s)) return 'easy';
  if (/中|medium|中等|一般/.test(s)) return 'medium';
  return fallback;
}

function normalizeAnswerList(raw: unknown, typeHint?: QuestionType): string[] {
  if (Array.isArray(raw)) {
    const tokens = raw.map((x) => String(x).trim().toUpperCase()).filter(Boolean);
    if (tokens.length === 1 && /^[A-H]{2,}$/.test(tokens[0])) {
      return Array.from(new Set(tokens[0].split(''))).sort();
    }
    return Array.from(new Set(tokens.map((t) => {
      if (['对', '正确', '√', 'TRUE', 'T', 'YES', '是'].includes(t)) return 'A';
      if (['错', '错误', '×', 'FALSE', 'F', 'NO', '否'].includes(t)) return 'B';
      return t;
    }))).sort();
  }

  const str = String(raw ?? '').trim().toUpperCase();
  if (!str) return [];

  if (['对', '正确', '√', '✓', 'TRUE', 'T', 'YES', '是'].includes(str)) return ['A'];
  if (['错', '错误', '×', '✗', 'FALSE', 'F', 'NO', '否', 'X'].includes(str)) return ['B'];
  if (typeHint === 'boolean') {
    if (str === 'A') return ['A'];
    if (str === 'B') return ['B'];
  }

  const compact = str.replace(/[,，、;；\s/]+/g, '');
  if (/^[A-H]{1,8}$/.test(compact)) {
    return Array.from(new Set(compact.split(''))).sort();
  }
  const letters = str.match(/[A-H]/g);
  return letters ? Array.from(new Set(letters)).sort() : [];
}

function finalizeDraft(draft: Omit<ParsedQuestionDraft, 'tempId' | 'warnings'>): ParsedQuestionDraft {
  let options = draft.options.filter((o) => o.text.trim().length > 0 || draft.type === 'boolean');
  if (draft.type === 'boolean' && options.length < 2) {
    options = [
      { key: 'A', text: '正确' },
      { key: 'B', text: '错误' },
    ];
  }
  const warnings: string[] = [];
  if (!draft.stem.trim()) warnings.push('题干为空');
  if (options.length < 2) warnings.push('选项数量少于 2 个');
  if (draft.answer.length === 0) {
    warnings.push('未识别到答案');
  } else if (options.length >= 2) {
    const keys = new Set(options.map((o) => o.key));
    const missing = draft.answer.filter((a) => !keys.has(a));
    if (missing.length > 0) warnings.push(`答案 ${missing.join(',')} 不在选项列表中`);
  }
  return {
    ...draft,
    options,
    tempId: generateId('draft'),
    warnings,
  };
}

function pickField(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const exact = keys.find((k) => k.trim().toLowerCase() === cand.toLowerCase());
    if (exact !== undefined && row[exact] !== undefined && row[exact] !== '') {
      return row[exact];
    }
  }
  for (const cand of candidates) {
    const fuzzy = keys.find((k) => k.trim().toLowerCase().includes(cand.toLowerCase()));
    if (fuzzy !== undefined && row[fuzzy] !== undefined && row[fuzzy] !== '') {
      return row[fuzzy];
    }
  }
  return undefined;
}

function parseTabularRows(
  rows: Array<Record<string, unknown>>,
  defaults: StructuredImportDefaults = {},
): ParsedQuestionDraft[] {
  const defaultSubject = defaults.defaultSubject?.trim() || '未分类题库';
  const defaultChapter = defaults.defaultChapter?.trim() || '';
  const defaultDifficulty = defaults.defaultDifficulty || 'medium';
  const defaultTags = (defaults.defaultTags ?? []).filter(Boolean);

  const drafts: ParsedQuestionDraft[] = [];
  for (const row of rows) {
    const stem = String(
      pickField(row, ['题干', '题目', '问题', 'stem', 'question', 'title']) ?? '',
    ).trim();
    if (!stem) continue;

    const rawType = pickField(row, ['题型', '类型', 'type']);
    const rawAnswer = pickField(row, ['答案', '正确答案', '标准答案', 'answer']);
    const tentativeType = normalizeType(rawType, []);
    const answer = normalizeAnswerList(rawAnswer, tentativeType);
    const type = rawType !== undefined ? normalizeType(rawType, answer) : answer.length >= 2 ? 'multiple' : 'single';

    const options: QuestionOption[] = [];
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
      const val = pickField(row, [
        `选项${letter}`,
        `选项 ${letter}`,
        `option${letter}`,
        `option_${letter}`,
        `opt${letter}`,
        letter,
      ]);
      // Avoid matching single-letter key against unrelated column containing letter via fuzzy hit:
      const exactKey = Object.keys(row).find((k) => {
        const clean = k.trim().toUpperCase().replace(/\s+/g, '');
        return (
          clean === `选项${letter}` ||
          clean === `OPTION${letter}` ||
          clean === `OPTION_${letter}` ||
          clean === `OPT${letter}` ||
          clean === letter
        );
      });
      const text = exactKey !== undefined ? row[exactKey] : letter.length > 1 ? val : undefined;
      if (text !== undefined && String(text).trim() !== '') {
        options.push({ key: letter, text: String(text).trim() });
      }
    }

    const explanation = String(
      pickField(row, ['解析', '答案解析', '详解', '说明', 'explanation', 'analysis']) ?? '',
    ).trim();
    const subject =
      String(pickField(row, ['科目', '学科', '分类', 'subject', 'category']) ?? '').trim() ||
      defaultSubject;
    const chapter =
      String(pickField(row, ['章节', '模块', 'chapter', 'section']) ?? '').trim() ||
      defaultChapter;
    const tagsRaw = String(pickField(row, ['标签', '知识点', 'tags', 'tag']) ?? '').trim();
    const tags = Array.from(
      new Set([
        ...defaultTags,
        ...tagsRaw
          .split(/[,，、;；|]/)
          .map((t) => t.trim())
          .filter(Boolean),
      ]),
    );
    const difficulty = normalizeDifficulty(
      pickField(row, ['难度', 'difficulty', 'level']),
      defaultDifficulty,
    );
    const textbookRefRaw = String(
      pickField(row, ['教材页码', '页码', '教材引用', 'textbookRef', 'textbook_ref', 'ref']) ?? '',
    ).trim();

    drafts.push(
      finalizeDraft({
        type,
        stem,
        options,
        answer,
        explanation,
        subject,
        chapter,
        tags,
        difficulty,
        ...(textbookRefRaw ? { textbookRef: textbookRefRaw } : {}),
      }),
    );
  }

  return drafts;
}

export function parseCsvText(csvText: string): Array<Record<string, string>> {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  const nonEmptyRows = rows.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmptyRows.length < 2) return [];

  const headers = nonEmptyRows[0].map((h) => h.trim());
  return nonEmptyRows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (r[idx] ?? '').trim();
    });
    return obj;
  });
}

export function parseJsonQuestions(
  jsonText: string,
  defaults: StructuredImportDefaults = {},
): ParsedQuestionDraft[] {
  const data = JSON.parse(jsonText) as unknown;
  let items: unknown[] = [];
  if (Array.isArray(data)) {
    items = data;
  } else if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.questions)) items = record.questions;
    else if (Array.isArray(record.data)) items = record.data;
    else if (Array.isArray(record.items)) items = record.items;
  }

  const defaultSubject = defaults.defaultSubject?.trim() || '未分类题库';
  const defaultChapter = defaults.defaultChapter?.trim() || '';
  const defaultDifficulty = defaults.defaultDifficulty || 'medium';
  const defaultTags = (defaults.defaultTags ?? []).filter(Boolean);

  const drafts: ParsedQuestionDraft[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const stem = String(obj.stem ?? obj.question ?? obj.title ?? '').trim();
    if (!stem) continue;

    const rawType = obj.type;
    const rawOptions = obj.options ?? obj.choices;
    const options: QuestionOption[] = [];

    if (Array.isArray(rawOptions)) {
      rawOptions.forEach((opt, idx) => {
        const defaultKey = String.fromCharCode(65 + idx);
        if (typeof opt === 'string') {
          const m = opt.match(/^\s*([A-H])[\.、:：\s)]+(.*)$/);
          if (m) options.push({ key: m[1], text: m[2].trim() });
          else options.push({ key: defaultKey, text: opt.trim() });
        } else if (opt && typeof opt === 'object') {
          const o = opt as Record<string, unknown>;
          options.push({
            key: String(o.key ?? o.label ?? defaultKey).trim().toUpperCase(),
            text: String(o.text ?? o.content ?? o.value ?? '').trim(),
          });
        }
      });
    } else if (rawOptions && typeof rawOptions === 'object') {
      for (const [k, v] of Object.entries(rawOptions as Record<string, unknown>)) {
        if (v !== undefined && String(v).trim() !== '') {
          options.push({ key: k.trim().toUpperCase(), text: String(v).trim() });
        }
      }
      options.sort((a, b) => a.key.localeCompare(b.key));
    }

    const tentativeType = normalizeType(rawType, []);
    const answer = normalizeAnswerList(obj.answer ?? obj.correctAnswer, tentativeType);
    const type =
      rawType !== undefined
        ? normalizeType(rawType, answer)
        : options.length === 2 &&
            options.some((o) => o.text === '正确') &&
            options.some((o) => o.text === '错误')
          ? 'boolean'
          : answer.length >= 2
            ? 'multiple'
            : 'single';

    const rawTags = obj.tags;
    const tagsList = Array.isArray(rawTags)
      ? rawTags.map((t) => String(t).trim()).filter(Boolean)
      : typeof rawTags === 'string'
        ? rawTags
            .split(/[,，、;；]/)
            .map((t) => t.trim())
            .filter(Boolean)
        : [];

    drafts.push(
      finalizeDraft({
        type,
        stem,
        options,
        answer,
        explanation: String(obj.explanation ?? obj.analysis ?? '').trim(),
        subject: String(obj.subject ?? obj.category ?? '').trim() || defaultSubject,
        chapter: String(obj.chapter ?? '').trim() || defaultChapter,
        tags: Array.from(new Set([...defaultTags, ...tagsList])),
        difficulty: normalizeDifficulty(obj.difficulty, defaultDifficulty),
      }),
    );
  }
  return drafts;
}

export function parseCsvQuestions(
  csvText: string,
  defaults: StructuredImportDefaults = {},
): ParsedQuestionDraft[] {
  return parseTabularRows(parseCsvText(csvText), defaults);
}

export function parseExcelBuffer(
  buffer: ArrayBuffer,
  defaults: StructuredImportDefaults = {},
): ParsedQuestionDraft[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  return parseTabularRows(rows, defaults);
}

export function parseMarkdownQuestions(
  mdText: string,
  defaults: StructuredImportDefaults = {},
): ParsedQuestionDraft[] {
  return parseQuestionsFromText(mdText, {
    defaultSubject: defaults.defaultSubject,
    defaultChapter: defaults.defaultChapter,
    defaultDifficulty: defaults.defaultDifficulty,
    defaultTags: defaults.defaultTags,
    extractInlineStemAnswer: true,
    stripHeadersFooters: false,
  });
}

// ==================== Exporters ====================

const TYPE_LABEL_MAP: Record<QuestionType, string> = {
  single: '单选',
  multiple: '多选',
  boolean: '判断',
};

const DIFF_LABEL_MAP: Record<Difficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

function questionToFlatRow(q: Question): Record<string, string> {
  const optMap = new Map(q.options.map((o) => [o.key, o.text]));
  return {
    题型: TYPE_LABEL_MAP[q.type],
    科目: q.subject,
    章节: q.chapter,
    难度: DIFF_LABEL_MAP[q.difficulty],
    标签: q.tags.join(','),
    题干: q.stem,
    选项A: optMap.get('A') ?? '',
    选项B: optMap.get('B') ?? '',
    选项C: optMap.get('C') ?? '',
    选项D: optMap.get('D') ?? '',
    选项E: optMap.get('E') ?? '',
    选项F: optMap.get('F') ?? '',
    答案: q.type === 'boolean' ? (q.answer[0] === 'A' ? '正确' : '错误') : q.answer.join(''),
    解析: q.explanation,
    教材页码: q.textbookRef ?? '',
  };
}

function escapeCsvCell(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function buildCsvString(questions: Question[]): string {
  const headers = [
    '题型',
    '科目',
    '章节',
    '难度',
    '标签',
    '题干',
    '选项A',
    '选项B',
    '选项C',
    '选项D',
    '选项E',
    '选项F',
    '答案',
    '解析',
    '教材页码',
  ];
  const lines = [headers.join(',')];
  for (const q of questions) {
    const row = questionToFlatRow(q);
    lines.push(headers.map((h) => escapeCsvCell(row[h] ?? '')).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function buildMarkdownString(questions: Question[]): string {
  const sections: Record<QuestionType, Question[]> = {
    single: [],
    multiple: [],
    boolean: [],
  };
  for (const q of questions) sections[q.type].push(q);

  const out: string[] = [];
  const meta: Array<[QuestionType, string]> = [
    ['single', '一、单项选择题'],
    ['multiple', '二、多项选择题'],
    ['boolean', '三、判断题'],
  ];

  for (const [type, heading] of meta) {
    const list = sections[type];
    if (list.length === 0) continue;
    out.push(`## ${heading}\n`);
    list.forEach((q, idx) => {
      out.push(`${idx + 1}. ${q.stem}`);
      if (type !== 'boolean') {
        for (const opt of q.options) {
          out.push(`${opt.key}. ${opt.text}`);
        }
      }
      const ansText =
        type === 'boolean' ? (q.answer[0] === 'A' ? '正确' : '错误') : q.answer.join('');
      out.push(`答案：${ansText}`);
      if (q.explanation) out.push(`解析：${q.explanation}`);
      if (q.chapter) out.push(`【章节】${q.chapter}`);
      if (q.textbookRef) out.push(`【教材页码】${q.textbookRef}`);
      if (q.tags.length > 0) out.push(`【标签】${q.tags.join(',')}`);
      out.push(`【难度】${DIFF_LABEL_MAP[q.difficulty]}`);
      out.push('');
    });
  }

  return out.join('\n');
}

export function exportToJson(questions: Question[], filename?: string): void {
  const blob = new Blob([JSON.stringify(questions, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, filename || `drillbench_questions_${formatDateKey()}.json`);
}

export function exportToCsv(questions: Question[], filename?: string): void {
  const csv = buildCsvString(questions);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, filename || `drillbench_questions_${formatDateKey()}.csv`);
}

export function exportToExcel(questions: Question[], filename?: string): void {
  const rows = questions.map(questionToFlatRow);
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '题库');
  XLSX.writeFile(wb, filename || `drillbench_questions_${formatDateKey()}.xlsx`);
}

export function exportToMarkdown(questions: Question[], filename?: string): void {
  const md = buildMarkdownString(questions);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, filename || `drillbench_questions_${formatDateKey()}.md`);
}

const TEMPLATE_QUESTIONS: Question[] = [
  {
    id: 'tpl_1',
    type: 'single',
    subject: '示例科目',
    chapter: '第一章',
    difficulty: 'easy',
    tags: ['标签1', '基础'],
    stem: 'HTTP 状态码中表示“资源未找到”的是哪一个？',
    options: [
      { key: 'A', text: '200' },
      { key: 'B', text: '301' },
      { key: 'C', text: '404' },
      { key: 'D', text: '500' },
    ],
    answer: ['C'],
    explanation: '404 Not Found 表示服务器找不到请求的资源。',
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'tpl_2',
    type: 'multiple',
    subject: '示例科目',
    chapter: '第一章',
    difficulty: 'medium',
    tags: ['标签2'],
    stem: '以下哪些属于前端常用状态管理或构建工具？',
    options: [
      { key: 'A', text: 'Vite' },
      { key: 'B', text: 'React' },
      { key: 'C', text: 'MySQL' },
      { key: 'D', text: 'TypeScript' },
    ],
    answer: ['A', 'B', 'D'],
    explanation: 'MySQL 是关系型数据库，其余均为前端生态工具。',
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'tpl_3',
    type: 'boolean',
    subject: '示例科目',
    chapter: '第二章',
    difficulty: 'easy',
    tags: ['判断'],
    stem: '二分查找算法要求目标序列必须是有序的。',
    options: [
      { key: 'A', text: '正确' },
      { key: 'B', text: '错误' },
    ],
    answer: ['A'],
    explanation: '二分查找依赖单调有序性来每次舍弃一半搜索空间。',
    createdAt: 0,
    updatedAt: 0,
  },
];

export function downloadTemplate(format: 'xlsx' | 'csv' | 'json' | 'md'): void {
  if (format === 'xlsx') exportToExcel(TEMPLATE_QUESTIONS, 'drillbench_import_template.xlsx');
  else if (format === 'csv') exportToCsv(TEMPLATE_QUESTIONS, 'drillbench_import_template.csv');
  else if (format === 'json') exportToJson(TEMPLATE_QUESTIONS, 'drillbench_import_template.json');
  else exportToMarkdown(TEMPLATE_QUESTIONS, 'drillbench_import_template.md');
}
