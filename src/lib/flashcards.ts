import type { Difficulty, Question, QuestionType } from '../types';
import { extractTextbookRef, stripLeadingTextbookTag } from './textbookRef';

export interface KnowledgeFlashcard {
  questionId: string;
  subject: string;
  chapter: string;
  difficulty: Difficulty;
  type: QuestionType;
  tags: string[];
  textbookRef: string | null;
  frontPrompt: string;
  answerSummary: string;
  keyTakeaways: string[];
  fullExplanation: string;
}

export function buildAnswerSummary(question: Question): string {
  const ansKeys = question.answer
    .map((k) => k.trim().toUpperCase())
    .filter(Boolean);
  if (ansKeys.length === 0) return '（未设置参考答案）';

  if (question.type === 'boolean') {
    const first = ansKeys[0];
    if (first === 'A') return '正确';
    if (first === 'B') return '错误';
    return first;
  }

  const optMap = new Map(
    question.options.map((o) => [o.key.trim().toUpperCase(), o.text.trim()]),
  );
  const parts = ansKeys.map((k) => {
    const txt = optMap.get(k);
    return txt ? `${k}. ${txt}` : k;
  });
  return question.type === 'multiple' ? parts.join('\n') : parts.join('；');
}

function protectStructuredSpans(text: string): {
  masked: string;
  tokens: string[];
} {
  const tokens: string[] = [];
  const stash = (match: string) => {
    const idx = tokens.length;
    tokens.push(match);
    return `\u0000SPAN${idx}\u0000`;
  };
  let masked = text.replace(/```[\s\S]*?```/g, stash);
  masked = masked.replace(/\$\$[\s\S]*?\$\$/g, stash);
  masked = masked.replace(/\$[^$\n]+\$/g, stash);
  return { masked, tokens };
}

function restoreStructuredSpans(text: string, tokens: string[]): string {
  return text.replace(/\u0000SPAN(\d+)\u0000/g, (_, rawIdx) => tokens[Number(rawIdx)] ?? '');
}

function cleanBulletPrefix(line: string): string {
  return line
    .replace(/^[-*•·]\s+/, '')
    .replace(/^\d+[.、）)]\s*/, '')
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩]\s*/, '')
    .trim();
}

export function extractKeyTakeaways(
  explanation: string,
  fallbackSummary: string,
  maxItems = 4,
): string[] {
  const stripped = stripLeadingTextbookTag(explanation ?? '').trim();
  if (!stripped) {
    return fallbackSummary
      ? [`核心结论：${fallbackSummary.replace(/\n/g, '；')}`]
      : ['暂无原解析，建议结合教材或复制 Good Learning 提示词补充要点。'];
  }

  const { masked, tokens } = protectStructuredSpans(stripped);

  // First split by explicit lines, then split dense paragraphs by Chinese terminators
  const rawSegments: string[] = [];
  for (const line of masked.split(/\r?\n+/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip fenced code block standalone placeholder if very long, keep as its own segment
    const sentences = trimmed
      .split(/(?<=[。；！？;!?])\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length > 1) {
      rawSegments.push(...sentences);
    } else {
      rawSegments.push(trimmed);
    }
  }

  const seen = new Set<string>();
  const takeaways: string[] = [];

  for (const seg of rawSegments) {
    if (takeaways.length >= maxItems) break;
    const restored = restoreStructuredSpans(cleanBulletPrefix(seg), tokens).trim();
    if (restored.length < 2) continue;
    // Ignore trivial "答案选B。" / "故选A。" lead-ins when there are richer lines available
    if (
      rawSegments.length > 1 &&
      /^(?:答案(?:选|为|是)?|本题选|故选|选)\s*[A-F正确错误]{1,6}[。；.!]?$/i.test(restored)
    ) {
      continue;
    }
    const key = restored.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    takeaways.push(restored);
  }

  if (takeaways.length === 0) {
    const fullClean = restoreStructuredSpans(masked.trim(), tokens);
    if (fullClean) return [fullClean];
    return fallbackSummary ? [`核心结论：${fallbackSummary.replace(/\n/g, '；')}`] : [];
  }

  return takeaways;
}

export function extractKnowledgeFlashcard(question: Question): KnowledgeFlashcard {
  const textbookRef = extractTextbookRef(question);
  const answerSummary = buildAnswerSummary(question);
  const fullExplanation = textbookRef
    ? stripLeadingTextbookTag(question.explanation ?? '').trim() || (question.explanation ?? '').trim()
    : (question.explanation ?? '').trim();
  const keyTakeaways = extractKeyTakeaways(question.explanation ?? '', answerSummary, 4);

  return {
    questionId: question.id,
    subject: question.subject,
    chapter: question.chapter,
    difficulty: question.difficulty,
    type: question.type,
    tags: question.tags,
    textbookRef,
    frontPrompt: question.stem.trim(),
    answerSummary,
    keyTakeaways,
    fullExplanation,
  };
}
