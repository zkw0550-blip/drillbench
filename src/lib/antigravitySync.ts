import type { BackupPayload, Question } from '../types';
import { copyTextToClipboard, type GeminiPromptPreset } from './gemini';

export const ANTIGRAVITY_WEB_URL = 'https://antigravity.google';

export interface SyncServerInfo {
  ok: boolean;
  lanUrls: string[];
  port: number;
  workspaceDir: string;
  currentFile: string;
  currentQuestionSummary: {
    id: string;
    stemPreview: string;
    subject: string;
    updatedAt: number;
    clientLabel?: string;
  } | null;
  snapshotMeta: {
    updatedAt: number;
    questionCount: number;
  } | null;
}

export interface CurrentQuestionSyncPayload {
  question: Pick<
    Question,
    'id' | 'type' | 'stem' | 'options' | 'answer' | 'explanation' | 'subject' | 'chapter' | 'tags' | 'difficulty'
  >;
  mode: string;
  userAnswer?: string[];
  submitted?: boolean;
  revealed?: boolean;
  includeAnswer?: boolean;
  preset?: GeminiPromptPreset;
  formattedPrompt?: string;
  note?: string;
  wrongCount?: number;
  clientLabel?: string;
}

export interface AgentReplyPayload {
  questionId: string;
  title?: string;
  markdown: string;
  updatedAt: number;
}

const PRESET_LABEL_MAP: Record<GeminiPromptPreset, string> = {
  explain: '深度解析',
  mistake: '错因剖析',
  similar: '举一反三',
  summary: '考点速记',
};

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return '未知设备';
  const ua = navigator.userAgent || '';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) {
    return 'iPad / 平板';
  }
  if (/Android/i.test(ua)) {
    return /Mobile/i.test(ua) ? 'Android 手机' : 'Android 平板';
  }
  if (/iPhone/i.test(ua)) {
    return 'iPhone';
  }
  return '桌面端';
}

export function buildAntigravityQuickCommand(
  _question?: Pick<Question, 'id'>,
  preset: GeminiPromptPreset = 'explain',
): string {
  const focus = PRESET_LABEL_MAP[preset] ?? '深度解析';
  return `请读取 .drillbench/current-question.md 中我当前正在看的题目，帮我做「${focus}」，并把解析同步写入 .drillbench/agent-reply.json。`;
}

export async function copyAndOpenAntigravityWeb(prompt: string): Promise<{ copied: boolean }> {
  const copied = await copyTextToClipboard(prompt);
  if (typeof window !== 'undefined') {
    window.open(ANTIGRAVITY_WEB_URL, '_blank', 'noopener,noreferrer');
  }
  return { copied };
}

export async function fetchSyncInfo(): Promise<SyncServerInfo | null> {
  try {
    const res = await fetch('/api/sync/info', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as SyncServerInfo;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function syncCurrentQuestionToServer(
  payload: CurrentQuestionSyncPayload,
): Promise<{ ok: boolean; updatedAt?: number; mdPath?: string }> {
  try {
    const res = await fetch('/api/antigravity/current', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        clientLabel: payload.clientLabel || detectDeviceLabel(),
      }),
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as { ok: boolean; updatedAt?: number; mdPath?: string };
  } catch {
    return { ok: false };
  }
}

export async function fetchAgentReply(
  questionId: string,
): Promise<{ reply: AgentReplyPayload | null; matchesCurrent: boolean }> {
  try {
    const res = await fetch(
      `/api/antigravity/reply?questionId=${encodeURIComponent(questionId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return { reply: null, matchesCurrent: false };
    const data = (await res.json()) as {
      ok: boolean;
      reply: AgentReplyPayload | null;
      matchesCurrent: boolean;
    };
    return {
      reply: data.reply ?? null,
      matchesCurrent: Boolean(data.matchesCurrent),
    };
  } catch {
    return { reply: null, matchesCurrent: false };
  }
}

export async function pushBankSnapshot(
  payload: BackupPayload,
): Promise<{ ok: boolean; syncedAt?: number; questionCount?: number }> {
  try {
    const res = await fetch('/api/sync/snapshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as { ok: boolean; syncedAt?: number; questionCount?: number };
  } catch {
    return { ok: false };
  }
}

export async function pullBankSnapshot(): Promise<BackupPayload | null> {
  try {
    const res = await fetch('/api/sync/snapshot', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok: boolean; snapshot: BackupPayload | null };
    return data?.snapshot ?? null;
  } catch {
    return null;
  }
}
