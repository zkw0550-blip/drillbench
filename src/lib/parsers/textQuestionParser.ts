import type { Difficulty, ParsedQuestionDraft, QuestionOption, QuestionType } from '../../types';
import { generateId } from '../utils';

export interface TextParseOptions {
  defaultSubject?: string;
  defaultChapter?: string;
  defaultDifficulty?: Difficulty;
  defaultTags?: string[];
  extractInlineStemAnswer?: boolean;
  stripHeadersFooters?: boolean;
  forcedType?: QuestionType | 'auto';
}

const TRUE_TOKENS = new Set(['对', '正确', '√', '✓', 'T', 'TRUE', 'YES', 'Y', '是', 'A']);
const FALSE_TOKENS = new Set(['错', '错误', '×', '✗', 'X', 'F', 'FALSE', 'NO', 'N', '否', 'B']);

const HEADER_FOOTER_PATTERNS: RegExp[] = [
  /^\s*[-—–·•]*\s*\d+\s*[-—–·•]*\s*$/,
  /^\s*第\s*\d+\s*页(?:\s*[/／]\s*共?\s*\d+\s*页|\s*共\s*\d+\s*页)?\s*$/,
  /^\s*page\s+\d+(?:\s*(?:of|\/)\s*\d+)?\s*$/i,
  /^\s*\d+\s*\/\s*\d+\s*$/,
];

const ANSWER_KEY_HEADING_RE =
  /^\s*(?:#{1,4}\s*)?(?:[一二三四五六七八九十]+[、.．\s]*)?(?:参考答案(?:与解析|及解析)?|标准答案(?:与解析|及解析)?|答案与解析|答案及解析|答案速查|答案解析|Answer\s*Key)\s*[:：]?\s*$/i;

const SECTION_HEADER_RE =
  /^\s*(?:#{1,4}\s*)?(?:([一二三四五六七八九十]+)[、.．\s]+|(?:第\s*[一二三四五六七八九十\d]+\s*[章节部分篇])[、.．\s:：]*)(.+)$/;

const QUESTION_START_RE =
  /^\s*(?:第\s*(\d+)\s*题\s*[:：.、)]?|Q\s*(\d+)\s*[:：.、)]|(\d{1,4})\s*(?:[\.．、\)）]|\s+(?=[^\d]))|[（(]\s*(\d{1,4})\s*[）)])\s*(.*)$/i;

const ANSWER_LINE_RE =
  /^\s*(?:【\s*(?:参考|标准|正确)?答案\s*】|(?:参考|标准|正确)?答案\s*[:：]|Answer\s*[:：])\s*(.*)$/i;

const EXPLANATION_LINE_RE =
  /^\s*(?:【\s*(?:答案)?(?:解析|详解|分析|解题思路|说明)\s*】|(?:答案)?(?:解析|详解|分析|Explanation)\s*[:：])\s*(.*)$/i;

const META_TAG_RE = /【\s*(知识点|标签|考点)\s*】\s*([^【\n]+)/;
const META_DIFF_RE = /【\s*难度\s*】\s*([^【\n]+)/;
const META_CHAP_RE = /【\s*章节\s*】\s*([^【\n]+)/;
const INLINE_TYPE_TAG_RE = /【\s*(单选(?:题)?|多选(?:题)?|不定项(?:选择)?(?:题)?|判断(?:题)?|是非(?:题)?)\s*】/;

function stripNoiseLines(raw: string, stripHeadersFooters: boolean): string[] {
  const lines = raw.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/\u3000/g, '  ').split('\n');
  if (!stripHeadersFooters) return lines;
  return lines.filter((line) => {
    const t = line.trim();
    if (!t) return true;
    return !HEADER_FOOTER_PATTERNS.some((re) => re.test(t));
  });
}

function detectSectionType(text: string): QuestionType | null {
  if (/多选|多项选择|不定项|双选/.test(text)) return 'multiple';
  if (/判断|是非|对错|True\s*\/?\s*False/i.test(text)) return 'boolean';
  if (/单选|单项选择/.test(text)) return 'single';
  return null;
}

function parseDifficulty(raw: string, fallback: Difficulty): Difficulty {
  const t = raw.trim().toLowerCase();
  if (/难|hard|困难|较难/.test(t)) return 'hard';
  if (/易|easy|简单|容易|基础/.test(t)) return 'easy';
  if (/中|medium|中等|一般/.test(t)) return 'medium';
  return fallback;
}

function parseAnswerTokens(raw: string, hintType: QuestionType | null): {
  answers: string[];
  detectedBoolean: boolean;
} {
  const cleaned = raw
    .trim()
    .replace(/^[【\[]?\s*(?:参考|标准|正确)?答案\s*[】\]]?\s*[:：]?\s*/i, '')
    .replace(/[（()）\[\]【】。.;；!！]/g, ' ')
    .trim();

  if (!cleaned) return { answers: [], detectedBoolean: false };

  const upper = cleaned.toUpperCase();

  // Pure boolean check first
  const compact = upper.replace(/\s+/g, '');
  if (
    compact === '对' ||
    compact === '正确' ||
    compact === '√' ||
    compact === '✓' ||
    compact === 'TRUE' ||
    compact === 'YES' ||
    compact === '是' ||
    compact === 'T'
  ) {
    return { answers: ['A'], detectedBoolean: true };
  }
  if (
    compact === '错' ||
    compact === '错误' ||
    compact === '×' ||
    compact === '✗' ||
    compact === 'FALSE' ||
    compact === 'NO' ||
    compact === '否' ||
    compact === 'F' ||
    compact === 'X'
  ) {
    return { answers: ['B'], detectedBoolean: true };
  }

  if (hintType === 'boolean') {
    if (TRUE_TOKENS.has(compact)) return { answers: ['A'], detectedBoolean: true };
    if (FALSE_TOKENS.has(compact)) return { answers: ['B'], detectedBoolean: true };
  }

  // Letter answers: e.g. "A", "ABC", "A, C, D", "A、B、D"
  const lettersOnly = upper.replace(/[,，、\s/]+/g, '');
  if (/^[A-H]{1,8}$/.test(lettersOnly)) {
    const uniq = Array.from(new Set(lettersOnly.split(''))).sort();
    return { answers: uniq, detectedBoolean: false };
  }

  const matchedLetters = upper.match(/\b[A-H]\b/g);
  if (matchedLetters && matchedLetters.length > 0) {
    const uniq = Array.from(new Set(matchedLetters)).sort();
    return { answers: uniq, detectedBoolean: false };
  }

  return { answers: [], detectedBoolean: false };
}

function splitInlineOptions(line: string): QuestionOption[] | null {
  // Match option markers like "A.", "B、", "C:", "（D）", "(A)" safely
  const markerRe =
    /(?:^|\s{1,})([（(]?\s*([A-H])\s*[）)\.．、:：])\s*/g;

  const matches: Array<{ index: number; end: number; key: string; marker: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(line)) !== null) {
    const marker = m[1];
    const key = m[2];
    const isParen = marker.startsWith('（') || marker.startsWith('(');
    const hasPunct = /[\.．、:：）)]/.test(marker);
    if (!hasPunct && !isParen) continue;

    // Avoid matching a single uppercase letter mid-sentence unless preceded by start or whitespace
    const leadingLen = m[0].length - m[0].trimStart().length;
    matches.push({
      index: m.index + leadingLen,
      end: m.index + m[0].length,
      key,
      marker,
    });
  }

  if (matches.length === 0) return null;

  // Must start near the beginning of the line with a valid sequential marker (or A/B/C/D/E/F)
  if (matches[0].index > 3) return null;

  // Filter valid ascending option sequence if there are false hits
  const filtered: typeof matches = [matches[0]];
  for (let i = 1; i < matches.length; i++) {
    const prevCode = filtered[filtered.length - 1].key.charCodeAt(0);
    const currCode = matches[i].key.charCodeAt(0);
    if (currCode > prevCode && currCode - prevCode <= 2) {
      filtered.push(matches[i]);
    }
  }

  // Require A.. or explicit start matching option marker with punctuation
  const firstCode = filtered[0].key.charCodeAt(0);
  if (filtered.length === 1 && firstCode > 'H'.charCodeAt(0)) return null;

  const options: QuestionOption[] = [];
  for (let i = 0; i < filtered.length; i++) {
    const start = filtered[i].end;
    const end = i + 1 < filtered.length ? filtered[i + 1].index : line.length;
    const text = line.slice(start, end).trim();
    options.push({ key: filtered[i].key, text });
  }
  return options;
}

interface AnswerKeyEntry {
  answer: string[];
  isBoolean: boolean;
  explanation?: string;
}

function parseAnswerKeySection(lines: string[]): {
  byNumber: Map<number, AnswerKeyEntry>;
  bySectionAndNumber: Map<string, AnswerKeyEntry>;
} {
  const byNumber = new Map<number, AnswerKeyEntry>();
  const bySectionAndNumber = new Map<string, AnswerKeyEntry>();

  let currentSectionType: QuestionType | null = null;
  let lastNum: number | null = null;
  let collectingExplanation = false;

  const saveEntry = (num: number, rawAns: string, exp?: string) => {
    const { answers, detectedBoolean } = parseAnswerTokens(rawAns, currentSectionType);
    if (answers.length === 0) return;
    const entry: AnswerKeyEntry = {
      answer: answers,
      isBoolean: detectedBoolean || currentSectionType === 'boolean',
      explanation: exp?.trim() || undefined,
    };
    if (!byNumber.has(num)) {
      byNumber.set(num, entry);
    }
    const secKey = `${currentSectionType ?? 'any'}:${num}`;
    bySectionAndNumber.set(secKey, entry);
    lastNum = num;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Check section header inside answer key (e.g. "一、单选题答案")
    const secMatch = line.match(SECTION_HEADER_RE);
    if (secMatch) {
      const detected = detectSectionType(line);
      if (detected) {
        currentSectionType = detected;
        collectingExplanation = false;
        lastNum = null;
        continue;
      }
    }

    // Pattern 1: Range lines like "1-5 ABCDA" or "1~5：A B C D A" or "1—5 √×√√×"
    const rangeRe = /(\d{1,4})\s*[-~—–至]\s*(\d{1,4})\s*[:：.、\s]\s*([A-H对错√×✓✗TF,\s、]+)/gi;
    let rangeHit = false;
    let rm: RegExpExecArray | null;
    while ((rm = rangeRe.exec(line)) !== null) {
      const start = Number(rm[1]);
      const end = Number(rm[2]);
      const count = end - start + 1;
      if (count >= 2 && count <= 50) {
        const rawTokens = rm[3].trim();
        const tokens = /[,、\s]/.test(rawTokens)
          ? rawTokens.split(/[,，、\s]+/).filter(Boolean)
          : rawTokens.split('');
        if (tokens.length === count) {
          for (let i = 0; i < count; i++) {
            saveEntry(start + i, tokens[i]);
          }
          rangeHit = true;
        }
      }
    }
    if (rangeHit) {
      collectingExplanation = false;
      continue;
    }

    // Pattern 2: Detailed single line "1. 【答案】B 【解析】..." or "1、答案：AC 解析：..."
    const detailedMatch = line.match(
      /^(?:第\s*)?(\d{1,4})(?:\s*题)?\s*[\.．、\)）:：\s]*(?:【\s*(?:参考|标准|正确)?答案\s*】|(?:参考|标准|正确)?答案\s*[:：])\s*([A-Ha-h,，、\s对错正确错误√×✓✗TrueFalseTF]+?)(?:\s*(?:【\s*(?:答案)?(?:解析|详解|分析)\s*】|(?:答案)?(?:解析|详解|分析)\s*[:：])\s*(.*))?$/i,
    );
    if (detailedMatch) {
      const num = Number(detailedMatch[1]);
      saveEntry(num, detailedMatch[2], detailedMatch[3]);
      collectingExplanation = true;
      continue;
    }

    // Pattern 3: Compact pairs "1.A  2.BC  3.√  4.×" or "(1)A (2)C"
    const pairRe =
      /(?:^|\s+)(?:[（(]?(\d{1,4})[）)\.．、:：]?\s*)([A-H]{1,6}|正确|错误|对|错|√|×|✓|✗|True|False|T|F)(?=\s|$|[,，;；])/gi;
    const pairs: Array<{ num: number; ans: string }> = [];
    let pm: RegExpExecArray | null;
    while ((pm = pairRe.exec(line)) !== null) {
      const hasPunct = /[\.．、:：）)]/.test(pm[0].slice(0, pm[0].indexOf(pm[2])));
      if (!hasPunct && pm[2].length === 1 && !/[A-H对错√×✓✗TF]/i.test(pm[2])) continue;
      const num = Number(pm[1]);
      if (num >= 1 && num <= 9999) {
        pairs.push({ num, ans: pm[2] });
      }
    }
    if (pairs.length >= 1 && pairs.every((p) => p.num > 0)) {
      // Check the whole line isn't just prose starting with a number
      const isCompactLine =
        pairs.length >= 2 ||
        /^\s*[（(]?\d{1,4}[）)\.．、:：]?\s*(?:[A-H]{1,6}|正确|错误|对|错|√|×|✓|✗|True|False|T|F)\s*$/i.test(
          line,
        );
      if (isCompactLine) {
        for (const p of pairs) {
          saveEntry(p.num, p.ans);
        }
        collectingExplanation = false;
        continue;
      }
    }

    // Continuation explanation line after detailed entry
    if (collectingExplanation && lastNum !== null) {
      const prev =
        bySectionAndNumber.get(`${currentSectionType ?? 'any'}:${lastNum}`) ?? byNumber.get(lastNum);
      if (prev) {
        prev.explanation = prev.explanation ? `${prev.explanation}\n${line}` : line;
      }
    }
  }

  return { byNumber, bySectionAndNumber };
}

function extractStemEmbeddedAnswer(
  stem: string,
  sectionType: QuestionType | null,
): { cleanedStem: string; answer: string[]; detectedBoolean: boolean } {
  // Prefer parentheses near the end or standalone answer blanks: （ B ）, (AC), （√）
  const re = /[（(]\s*([A-H]{1,6}(?:\s*[,，、]\s*[A-H])*|正确|错误|对|错|√|×|✓|✗)\s*[）)]/gi;
  const matches: Array<{ index: number; length: number; raw: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(stem)) !== null) {
    matches.push({ index: m.index, length: m[0].length, raw: m[1] });
  }

  if (matches.length === 0) {
    return { cleanedStem: stem, answer: [], detectedBoolean: false };
  }

  // Pick the last plausible match (avoid stripping e.g. "(A)" mentioned early in a code comment)
  for (let i = matches.length - 1; i >= 0; i--) {
    const candidate = matches[i];
    const parsed = parseAnswerTokens(candidate.raw, sectionType);
    if (parsed.answers.length > 0) {
      const cleanedStem =
        stem.slice(0, candidate.index) +
        '（   ）' +
        stem.slice(candidate.index + candidate.length);
      return {
        cleanedStem,
        answer: parsed.answers,
        detectedBoolean: parsed.detectedBoolean,
      };
    }
  }

  return { cleanedStem: stem, answer: [], detectedBoolean: false };
}

interface RawQuestionBlock {
  number: number;
  sectionType: QuestionType | null;
  chapter: string;
  lines: string[];
}

export function parseQuestionsFromText(
  rawText: string,
  options: TextParseOptions = {},
): ParsedQuestionDraft[] {
  const defaultSubject = options.defaultSubject?.trim() || '未分类题库';
  const defaultChapter = options.defaultChapter?.trim() || '';
  const defaultDifficulty: Difficulty = options.defaultDifficulty || 'medium';
  const defaultTags = (options.defaultTags ?? []).filter(Boolean);
  const extractInlineStemAnswer = options.extractInlineStemAnswer ?? true;
  const stripHeadersFooters = options.stripHeadersFooters ?? true;
  const forcedType = options.forcedType ?? 'auto';

  const allLines = stripNoiseLines(rawText, stripHeadersFooters);

  // Split document into question body vs trailing answer key if heading exists
  let bodyLines = allLines;
  let answerKeyLines: string[] = [];
  for (let i = 0; i < allLines.length; i++) {
    const t = allLines[i].trim();
    if (ANSWER_KEY_HEADING_RE.test(t) && i >= Math.min(3, Math.floor(allLines.length * 0.2))) {
      bodyLines = allLines.slice(0, i);
      answerKeyLines = allLines.slice(i + 1);
      break;
    }
  }

  const answerKey =
    answerKeyLines.length > 0
      ? parseAnswerKeySection(answerKeyLines)
      : { byNumber: new Map<number, AnswerKeyEntry>(), bySectionAndNumber: new Map<string, AnswerKeyEntry>() };

  // Segment body into question blocks while tracking section headers and chapters
  const blocks: RawQuestionBlock[] = [];
  let currentSectionType: QuestionType | null = null;
  let currentChapter = defaultChapter;
  let currentBlock: RawQuestionBlock | null = null;
  let inCodeFence = false;

  for (const rawLine of bodyLines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      if (currentBlock) currentBlock.lines.push(rawLine);
      continue;
    }

    if (inCodeFence) {
      if (currentBlock) currentBlock.lines.push(rawLine);
      continue;
    }

    if (!trimmed) {
      if (currentBlock) currentBlock.lines.push('');
      continue;
    }

    // Markdown horizontal separator between questions
    if (/^---+$/.test(trimmed)) {
      if (currentBlock) {
        blocks.push(currentBlock);
        currentBlock = null;
      }
      continue;
    }

    // Check section header (only if not an option line or question line)
    if (
      /^#{1,4}\s+/.test(trimmed) ||
      (/^[一二三四五六七八九十]+[、.．\s]/.test(trimmed) && !/^\d/.test(trimmed)) ||
      /^第\s*[一二三四五六七八九十\d]+\s*[章节部分篇]/.test(trimmed)
    ) {
      const secMatch = trimmed.match(SECTION_HEADER_RE);
      const headerText = secMatch ? secMatch[2].trim() : trimmed.replace(/^#{1,4}\s+/, '').trim();
      const detectedType = detectSectionType(headerText);
      if (detectedType) {
        if (currentBlock) {
          blocks.push(currentBlock);
          currentBlock = null;
        }
        currentSectionType = detectedType;
        continue;
      }
      if (/^#{1,4}\s+|^第\s*[一二三四五六七八九十\d]+\s*[章节部分篇]/.test(trimmed)) {
        if (currentBlock) {
          blocks.push(currentBlock);
          currentBlock = null;
        }
        currentChapter = headerText.replace(/^#+\s*/, '').trim();
        continue;
      }
    }

    // Check question start
    const qMatch = rawLine.match(QUESTION_START_RE);
    if (qMatch) {
      const numStr = qMatch[1] || qMatch[2] || qMatch[3] || qMatch[4];
      const num = Number(numStr);
      const rest = qMatch[5] ?? '';
      // Guard against year lines like "2026年..." or decimal "3.14"
      const isDecimalOrYear =
        /^\d+\s*\.\s*\d/.test(trimmed) ||
        /^(19|20)\d{2}\s*[年./-]/.test(trimmed);
      if (!isDecimalOrYear && num >= 1 && num <= 9999 && rest.trim().length > 0) {
        // Also avoid misclassifying short numbered explanation bullets inside explanation section
        const prevLooksLikeExplanation =
          currentBlock &&
          currentBlock.lines.some((l) => EXPLANATION_LINE_RE.test(l.trim())) &&
          rest.length < 18 &&
          !rest.includes('？') &&
          !rest.includes('?') &&
          !rest.includes('（') &&
          !rest.includes('(');
        if (!prevLooksLikeExplanation) {
          if (currentBlock) blocks.push(currentBlock);
          currentBlock = {
            number: num,
            sectionType: currentSectionType,
            chapter: currentChapter,
            lines: [rest],
          };
          continue;
        }
      }
    }

    if (currentBlock) {
      currentBlock.lines.push(rawLine);
    }
  }

  if (currentBlock) blocks.push(currentBlock);

  // Convert raw blocks into ParsedQuestionDraft[]
  const drafts: ParsedQuestionDraft[] = [];

  for (const block of blocks) {
    const stemLines: string[] = [];
    const optionsMap = new Map<string, string>();
    const optionsOrder: string[] = [];
    let currentOptionKey: string | null = null;
    let rawAnswer = '';
    const explanationLines: string[] = [];
    let mode: 'stem' | 'options' | 'explanation' = 'stem';
    let inlineTypeHint: QuestionType | null = null;
    let chapter = block.chapter;
    let difficulty: Difficulty = defaultDifficulty;
    const tags = defaultTags.slice();

    for (const rawLine of block.lines) {
      const trimmed = rawLine.trim();

      if (!trimmed) {
        if (mode === 'stem') stemLines.push('');
        if (mode === 'explanation') explanationLines.push('');
        continue;
      }

      // Extract inline metadata tags like 【知识点】 【难度】 【章节】
      const metaTagMatch = trimmed.match(META_TAG_RE);
      if (metaTagMatch) {
        const parsedTags = metaTagMatch[2]
          .split(/[,，、;；\s]+/)
          .map((t) => t.trim())
          .filter(Boolean);
        for (const t of parsedTags) {
          if (!tags.includes(t)) tags.push(t);
        }
        const stripped = trimmed.replace(META_TAG_RE, '').trim();
        if (!stripped) continue;
      }
      const metaDiffMatch = trimmed.match(META_DIFF_RE);
      if (metaDiffMatch) {
        difficulty = parseDifficulty(metaDiffMatch[1], defaultDifficulty);
        const stripped = trimmed.replace(META_DIFF_RE, '').trim();
        if (!stripped) continue;
      }
      const metaChapMatch = trimmed.match(META_CHAP_RE);
      if (metaChapMatch) {
        chapter = metaChapMatch[1].trim();
        const stripped = trimmed.replace(META_CHAP_RE, '').trim();
        if (!stripped) continue;
      }

      // Inline type label e.g. 【多选题】
      const inlineTypeMatch = trimmed.match(INLINE_TYPE_TAG_RE);
      if (inlineTypeMatch && mode === 'stem') {
        inlineTypeHint = detectSectionType(inlineTypeMatch[1]);
      }

      // Check answer line (can also contain trailing explanation on the same line!)
      const ansMatch = trimmed.match(ANSWER_LINE_RE);
      if (ansMatch) {
        const remainder = ansMatch[1].trim();
        const inlineExpSplit = remainder.match(
          /^(.+?)\s*(?:【\s*(?:答案)?(?:解析|详解|分析)\s*】|(?:答案)?(?:解析|详解|分析|Explanation)\s*[:：])\s*(.*)$/i,
        );
        if (inlineExpSplit) {
          rawAnswer = inlineExpSplit[1].trim();
          if (inlineExpSplit[2].trim()) explanationLines.push(inlineExpSplit[2].trim());
          mode = 'explanation';
        } else {
          rawAnswer = remainder;
          if (mode === 'options') mode = 'explanation';
        }
        currentOptionKey = null;
        continue;
      }

      // Check explanation line
      const expMatch = trimmed.match(EXPLANATION_LINE_RE);
      if (expMatch) {
        mode = 'explanation';
        currentOptionKey = null;
        if (expMatch[1].trim()) explanationLines.push(expMatch[1].trim());
        continue;
      }

      if (mode === 'explanation') {
        explanationLines.push(rawLine);
        continue;
      }

      // Check if line starts one or more options
      const parsedOpts = splitInlineOptions(trimmed);
      if (
        parsedOpts &&
        parsedOpts.length > 0 &&
        (mode === 'options' ||
          parsedOpts[0].key === 'A' ||
          parsedOpts.length >= 2)
      ) {
        mode = 'options';
        for (const opt of parsedOpts) {
          if (!optionsMap.has(opt.key)) optionsOrder.push(opt.key);
          optionsMap.set(opt.key, opt.text);
          currentOptionKey = opt.key;
        }
        continue;
      }

      if (mode === 'options' && currentOptionKey) {
        // Multi-line option continuation
        const prev = optionsMap.get(currentOptionKey) ?? '';
        optionsMap.set(currentOptionKey, `${prev} ${trimmed}`.trim());
        continue;
      }

      // Otherwise belongs to stem
      stemLines.push(rawLine);
    }

    let stem = stemLines.join('\n').replace(/^\n+|\n+$/g, '').trim();
    if (!stem && optionsOrder.length === 0) continue;

    // Clean inline type marker like 【单选题】 from front of stem
    stem = stem.replace(INLINE_TYPE_TAG_RE, '').trim();

    let explanation = explanationLines.join('\n').trim();
    const effectiveHint = inlineTypeHint ?? block.sectionType;

    // Parse answer from inline line
    let parsedAns = rawAnswer
      ? parseAnswerTokens(rawAnswer, effectiveHint)
      : { answers: [] as string[], detectedBoolean: false };

    // Fallback 1: look up in end-of-document answer key
    if (parsedAns.answers.length === 0) {
      const keyed =
        answerKey.bySectionAndNumber.get(`${block.sectionType ?? 'any'}:${block.number}`) ??
        answerKey.byNumber.get(block.number);
      if (keyed) {
        parsedAns = { answers: keyed.answer.slice(), detectedBoolean: keyed.isBoolean };
        if (!explanation && keyed.explanation) {
          explanation = keyed.explanation;
        }
      }
    }

    // Fallback 2: extract inline stem answer like "正确的是（ B ）"
    if (parsedAns.answers.length === 0 && extractInlineStemAnswer) {
      const embedded = extractStemEmbeddedAnswer(stem, effectiveHint);
      if (embedded.answer.length > 0) {
        stem = embedded.cleanedStem;
        parsedAns = {
          answers: embedded.answer,
          detectedBoolean: embedded.detectedBoolean,
        };
      }
    }

    // Assemble options
    let finalOptions: QuestionOption[] = optionsOrder.map((key) => ({
      key,
      text: optionsMap.get(key) ?? '',
    }));

    // Infer final question type
    let finalType: QuestionType;
    if (forcedType !== 'auto') {
      finalType = forcedType;
    } else if (
      parsedAns.detectedBoolean ||
      effectiveHint === 'boolean' ||
      (finalOptions.length === 0 && /正确|错误|对|错|（\s*）/.test(stem) && parsedAns.answers.length <= 1 && !finalOptions.length && effectiveHint !== 'single' && effectiveHint !== 'multiple')
    ) {
      finalType =
        finalOptions.length >= 3
          ? parsedAns.answers.length >= 2
            ? 'multiple'
            : 'single'
          : 'boolean';
    } else if (parsedAns.answers.length >= 2 || effectiveHint === 'multiple') {
      finalType = 'multiple';
    } else {
      finalType = 'single';
    }

    // Auto-populate boolean options
    if (finalType === 'boolean') {
      if (finalOptions.length < 2) {
        finalOptions = [
          { key: 'A', text: '正确' },
          { key: 'B', text: '错误' },
        ];
      }
    }

    // Validation warnings
    const warnings: string[] = [];
    if (!stem) warnings.push('题干为空');
    if (finalOptions.length < 2) warnings.push('选项数量少于 2 个');
    if (parsedAns.answers.length === 0) {
      warnings.push('未识别到答案');
    } else if (finalOptions.length >= 2) {
      const validKeys = new Set(finalOptions.map((o) => o.key));
      const invalid = parsedAns.answers.filter((a) => !validKeys.has(a));
      if (invalid.length > 0) {
        warnings.push(`答案 ${invalid.join(',')} 不在选项列表中`);
      }
    }

    drafts.push({
      tempId: generateId('draft'),
      type: finalType,
      stem,
      options: finalOptions,
      answer: parsedAns.answers,
      explanation,
      subject: defaultSubject,
      chapter,
      tags,
      difficulty,
      warnings,
      rawSnippet: block.lines.join('\n').slice(0, 260),
    });
  }

  return drafts;
}
