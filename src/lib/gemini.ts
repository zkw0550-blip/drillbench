import type { Difficulty, MistakeReason, Question, QuestionType } from '../types';
import { MISTAKE_REASON_MAP } from './mistakeInsights';

export type GeminiPromptPreset = 'explain' | 'mistake' | 'similar' | 'summary';

export interface GeminiQuestionContext {
  question: Question;
  userAnswer?: string[];
  mistakeReason?: MistakeReason;
  includeAnswer?: boolean;
  defaultPreset?: GeminiPromptPreset;
}

export interface GeminiChatMessage {
  role: 'user' | 'model';
  text: string;
}

export interface GeminiPresetMeta {
  id: GeminiPromptPreset;
  label: string;
  instruction: string;
}

export const GEMINI_WEB_URL = 'https://gemini.google.com/app';

export const GEMINI_MODEL_OPTIONS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
];

export const GEMINI_PRESETS: GeminiPresetMeta[] = [
  {
    id: 'explain',
    label: '深度解析',
    instruction:
      '请先给出明确结论，再一步步拆解本题的解题思路、核心知识点，并逐项说明为什么正确选项对、其他干扰项为什么错。',
  },
  {
    id: 'mistake',
    label: '错因剖析',
    instruction:
      '请重点结合我的作答，剖析我可能踩中的概念误区或审题陷阱，对比正确思路与我的错误思路，并给出一条防止再犯的检查口诀。',
  },
  {
    id: 'similar',
    label: '举一反三',
    instruction:
      '请先简要总结本题考察的核心考点，再出 2 道难度相近的同类变式题（含选项、答案和简短解析），帮我巩固迁移。',
  },
  {
    id: 'summary',
    label: '考点速记',
    instruction:
      '请用简洁结构化的清单提炼本题背后必须记住的核心结论、公式/易混对比点和高频考法，方便我直接保存到复习笔记中。',
  },
];

const TYPE_LABEL_MAP: Record<QuestionType, string> = {
  single: '单选题',
  multiple: '多选题',
  boolean: '判断题',
};

const DIFFICULTY_LABEL_MAP: Record<Difficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

function normalizeAnswerSet(ans: string[]): string[] {
  return Array.from(new Set(ans.map((x) => x.trim().toUpperCase()).filter(Boolean))).sort();
}

function isSameAnswer(a: string[], b: string[]): boolean {
  const na = normalizeAnswerSet(a);
  const nb = normalizeAnswerSet(b);
  return na.length > 0 && na.length === nb.length && na.every((v, idx) => v === nb[idx]);
}

function formatAnswerText(type: QuestionType, ans: string[]): string {
  if (ans.length === 0) return '未作答';
  if (type === 'boolean') {
    const first = ans[0]?.toUpperCase();
    if (first === 'A') return '正确';
    if (first === 'B') return '错误';
  }
  return ans.slice().map((x) => x.toUpperCase()).sort().join('');
}

export function buildGeminiPrompt(
  ctx: GeminiQuestionContext,
  preset: GeminiPromptPreset = ctx.defaultPreset ?? 'explain',
): string {
  const { question, userAnswer, includeAnswer = true } = ctx;
  const presetMeta = GEMINI_PRESETS.find((p) => p.id === preset) ?? GEMINI_PRESETS[0];

  const metaParts = [TYPE_LABEL_MAP[question.type]];
  if (question.subject) metaParts.push(question.subject);
  if (question.chapter) metaParts.push(question.chapter);

  const lines: string[] = [
    `请作为我的专属学习助教，帮我分析下面这道题目（${metaParts.join(' · ')}）：`,
    '',
    '【题干】',
    question.stem.trim(),
  ];

  if (question.options.length > 0) {
    lines.push('', '【选项】');
    for (const opt of question.options) {
      lines.push(`${opt.key}. ${opt.text}`);
    }
  }

  if (userAnswer && userAnswer.length > 0) {
    lines.push('', `【我的作答】${formatAnswerText(question.type, userAnswer)}`);
  }

  if (includeAnswer) {
    if (question.answer.length > 0) {
      lines.push('', `【参考答案】${formatAnswerText(question.type, question.answer)}`);
    }
    if (question.explanation.trim()) {
      lines.push('', '【题库原解析】', question.explanation.trim());
    }
  }

  lines.push('', `【请帮我】${presetMeta.instruction}`);

  return lines.join('\n');
}

export function buildGoodLearningPrompt(
  ctx: GeminiQuestionContext,
  preset: GeminiPromptPreset = ctx.defaultPreset ?? 'explain',
): string {
  const { question, userAnswer, mistakeReason, includeAnswer = true } = ctx;

  const metaLines: string[] = [`- 题型：${TYPE_LABEL_MAP[question.type]}`];
  if (question.subject) metaLines.push(`- 科目：${question.subject}`);
  if (question.chapter) metaLines.push(`- 单元/章节：${question.chapter}`);
  metaLines.push(`- 难度：${DIFFICULTY_LABEL_MAP[question.difficulty]}`);
  if (question.tags.length > 0) {
    metaLines.push(`- 标签：${question.tags.map((t) => `#${t}`).join(' ')}`);
  }

  const hasUserAnswer = Boolean(userAnswer && userAnswer.length > 0);
  const hasRefAnswer = includeAnswer && question.answer.length > 0;
  const isAnsweredWrong =
    hasUserAnswer && hasRefAnswer && !isSameAnswer(userAnswer!, question.answer);

  const lines: string[] = [
    '请使用 good-learning skill（good-learning 技能），按「答疑与错题」流程帮我深度分析下面这道题目。',
    '（请直接在对话中输出清晰文字解析，无需先询问整套备考计划，也暂不导出 PDF。）',
    '',
    '【题目信息】',
    ...metaLines,
    '',
    '【题干】',
    question.stem.trim(),
  ];

  if (question.options.length > 0) {
    lines.push('', '【选项】');
    for (const opt of question.options) {
      lines.push(`${opt.key}. ${opt.text}`);
    }
  }

  if (hasUserAnswer) {
    const statusSuffix = hasRefAnswer
      ? isAnsweredWrong
        ? '（作答错误）'
        : '（作答正确）'
      : '';
    lines.push('', `【我的作答】${formatAnswerText(question.type, userAnswer!)}${statusSuffix}`);
  }

  if (mistakeReason && MISTAKE_REASON_MAP[mistakeReason]) {
    lines.push('', `【我标记的错因】${MISTAKE_REASON_MAP[mistakeReason].label}`);
  }

  if (includeAnswer) {
    if (question.answer.length > 0) {
      lines.push('', `【参考答案】${formatAnswerText(question.type, question.answer)}`);
    }
    if (question.explanation.trim()) {
      lines.push('', '【题库原解析】', question.explanation.trim());
    }
  }

  const focusMistake = preset === 'mistake' || isAnsweredWrong;
  lines.push('', '【分析要求（按 good-learning 规范）】');
  if (!includeAnswer) {
    lines.push('（我尚未查看参考答案，请先引导我定位关键思路与判断依据，最后再给出完整答案与逐项解析。）');
  }
  lines.push(
    '1. 考点与前置条件：点明核心知识点、必要前置概念、适用条件与易错边界条件。',
    '2. 分步剖析与干扰项辨析：先给明确结论与正确的第一步，再一步步讲清理由，并逐项说明正确项为何对、其余干扰项为何错及易混概念对比。',
    focusMistake
      ? '3. 错因定位（据实不编造）：结合我的作答定位具体错步；若缺少我的真实思路，请只用 1 个简短问题追问确认，不要替我编造错因。'
      : '3. 审题与易错提醒：指出本题最常见的审题陷阱或概念混淆点，并总结一条 1 句话核对规则。',
    '4. 举一反三（复做验证）：按 good-learning 变式训练法出 1 道改变条件的「新编题」（先给题干和选项，将参考答案与简短解析放在最后供我自检），并说明变式改变了什么条件。',
    focusMistake
      ? '5. 错题本精炼摘要：按 good-learning 错题本字段（原题出处：、考点：、作答原貌：、具体错步与错因：、完整订正：、复做核对点：）输出一段可直接归档的记录。'
      : preset === 'summary'
        ? '5. 考点速记卡片：最后用精炼条目汇总必须背牢的核心结论、对比表/公式与高频考法。'
        : '5. 复习结论：最后用 1～2 句话归纳可复用的判断口诀或核对清单。',
  );

  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.contentEditable = 'true';
    textarea.readOnly = false;
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.fontSize = '16px';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function copyAndOpenGeminiWeb(prompt: string): Promise<{ copied: boolean }> {
  const copied = await copyTextToClipboard(prompt);
  if (typeof window !== 'undefined') {
    window.open(GEMINI_WEB_URL, '_blank', 'noopener,noreferrer');
  }
  return { copied };
}

export interface CallGeminiApiOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  messages: GeminiChatMessage[];
  signal?: AbortSignal;
}

const GEMINI_SYSTEM_PROMPT =
  '你是一名专业、清晰、耐心的高效刷题助教。请用简洁易懂的中文回答；遇到数学公式请使用 LaTeX（行内 `$...$` 或块级 `$$...$$`），遇到代码请使用 Markdown 代码块（如 ```python）。';

export async function callGeminiApi(options: CallGeminiApiOptions): Promise<string> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new Error('请先配置 Gemini API Key');
  }

  const model = (options.model || 'gemini-2.5-flash').trim();
  const base = (options.baseUrl?.trim() || 'https://generativelanguage.googleapis.com').replace(
    /\/+$/,
    '',
  );
  const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    systemInstruction: {
      parts: [{ text: GEMINI_SYSTEM_PROMPT }],
    },
    contents: options.messages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    generationConfig: {
      temperature: 0.4,
    },
  };

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error('网络请求失败，请检查网络连接或自定义 API 代理地址是否正确');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson.error?.message ? `：${errJson.error.message}` : '';
    } catch {
      // ignore json parse error
    }
    if (res.status === 400) throw new Error(`请求参数或 API Key 格式有误 (400)${detail}`);
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Gemini API Key 无效或无访问权限 (${res.status})${detail}`);
    }
    if (res.status === 404) throw new Error(`模型 ${model} 不存在或不可用 (404)${detail}`);
    if (res.status === 429) throw new Error(`请求频率超限或配额已用尽 (429)${detail}`);
    throw new Error(`Gemini API 调用失败 (${res.status})${detail}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini 未返回有效文本内容，请重试或更换提示词');
  }
  return text;
}
