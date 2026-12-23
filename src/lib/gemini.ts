import type { Question, QuestionType } from '../types';

export type GeminiPromptPreset = 'explain' | 'mistake' | 'similar' | 'summary';

export interface GeminiQuestionContext {
  question: Question;
  userAnswer?: string[];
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
