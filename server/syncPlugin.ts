import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const SYNC_DIR_NAME = '.drillbench';
const CURRENT_JSON_FILE = 'current-question.json';
const CURRENT_MD_FILE = 'current-question.md';
const REPLY_JSON_FILE = 'agent-reply.json';
const SNAPSHOT_JSON_FILE = 'bank-snapshot.json';

const MAX_CURRENT_BYTES = 2 * 1024 * 1024; // 2 MiB
const MAX_SNAPSHOT_BYTES = 50 * 1024 * 1024; // 50 MiB

export interface SyncOption {
  key: string;
  text: string;
}

export interface SyncQuestionData {
  id: string;
  type: 'single' | 'multiple' | 'boolean';
  stem: string;
  options: SyncOption[];
  answer: string[];
  explanation: string;
  subject: string;
  chapter: string;
  tags: string[];
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface CurrentQuestionSyncData {
  question: SyncQuestionData;
  mode: string;
  userAnswer?: string[];
  submitted?: boolean;
  revealed?: boolean;
  includeAnswer?: boolean;
  preset?: string;
  formattedPrompt?: string;
  note?: string;
  wrongCount?: number;
  clientLabel?: string;
  updatedAt: number;
}

export interface AgentReplyData {
  questionId: string;
  title?: string;
  markdown: string;
  updatedAt: number;
}

const TYPE_LABELS: Record<string, string> = {
  single: '单选题',
  multiple: '多选题',
  boolean: '判断题',
};

const DIFF_LABELS: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

const PRESET_LABELS: Record<string, string> = {
  explain: '深度解析',
  mistake: '错因剖析',
  similar: '举一反三',
  summary: '考点速记',
};

function formatAnswerText(type: string, ans: string[] | undefined): string {
  if (!ans || ans.length === 0) return '未作答';
  if (type === 'boolean') {
    const first = String(ans[0] ?? '').toUpperCase();
    if (first === 'A') return '正确';
    if (first === 'B') return '错误';
  }
  return ans.map((x) => String(x).toUpperCase()).sort().join('');
}

export function formatCurrentQuestionMarkdown(data: CurrentQuestionSyncData): string {
  const q = data.question;
  const typeLabel = TYPE_LABELS[q.type] ?? q.type;
  const diffLabel = DIFF_LABELS[q.difficulty] ?? q.difficulty;
  const presetLabel = PRESET_LABELS[data.preset ?? 'explain'] ?? '深度解析';
  const includeAnswer = data.includeAnswer !== false;
  const updatedIso = new Date(data.updatedAt || Date.now()).toLocaleString('zh-CN', {
    hour12: false,
  });

  const lines: string[] = [
    '# 当前正在作答的题目',
    '',
    `- **题目 ID**：\`${q.id}\``,
    `- **科目 / 章节**：${q.subject || '未分类'}${q.chapter ? ` · ${q.chapter}` : ''}`,
    `- **题型 / 难度**：${typeLabel} · ${diffLabel}`,
    `- **当前模式**：${data.mode || 'practice'}${data.clientLabel ? `（来源：${data.clientLabel}）` : ''}`,
    `- **同步时间**：${updatedIso}`,
    `- **建议讲解重点**：${presetLabel}`,
  ];

  if (q.tags && q.tags.length > 0) {
    lines.push(`- **标签**：${q.tags.map((t) => `#${t}`).join(' ')}`);
  }
  if (typeof data.wrongCount === 'number' && data.wrongCount > 0) {
    lines.push(`- **历史错题次数**：${data.wrongCount} 次`);
  }

  lines.push('', '## 题干', '', q.stem.trim(), '');

  if (q.options && q.options.length > 0) {
    lines.push('## 选项', '');
    for (const opt of q.options) {
      lines.push(`- **${opt.key}.** ${opt.text}`);
    }
    lines.push('');
  }

  if (data.userAnswer && data.userAnswer.length > 0) {
    lines.push('## 用户当前作答', '', formatAnswerText(q.type, data.userAnswer), '');
  }

  if (includeAnswer) {
    lines.push('## 参考答案', '', formatAnswerText(q.type, q.answer), '');
    if (q.explanation && q.explanation.trim()) {
      lines.push('## 题库原解析', '', q.explanation.trim(), '');
    }
  } else {
    lines.push(
      '> 注：当前用户尚未提交/展开答案，请尽量先引导思路，避免直接一上来剧透或可根据用户请求决定。',
      '',
    );
  }

  if (data.note && data.note.trim()) {
    lines.push('## 用户已有笔记', '', data.note.trim(), '');
  }

  return lines.join('\n');
}

export function sanitizeSnapshotForDisk(raw: Record<string, unknown>): Record<string, unknown> {
  const cloned: Record<string, unknown> = { ...raw };
  if (raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)) {
    cloned.settings = {
      ...(raw.settings as Record<string, unknown>),
      geminiApiKey: '',
    };
  }
  return cloned;
}

export function getLanUrls(port: number): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  const seen = new Set<string>();

  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const addr of list) {
      if (addr.internal) continue;
      if (addr.family !== 'IPv4') continue;
      if (!addr.address || addr.address.startsWith('169.254.')) continue;
      const url = `http://${addr.address}:${port}/`;
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
  }
  return urls;
}

function ensureSyncDir(rootDir: string): string {
  const dir = path.join(rootDir, SYNC_DIR_NAME);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeReadJson<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

function writeTextAtomic(filePath: string, content: string): void {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, content, 'utf-8');
  fs.renameSync(tmp, filePath);
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const raw = JSON.stringify(body);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(raw);
}

function readRequestBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function stripPreview(stem: string): string {
  return stem
    .replace(/```[\s\S]*?```/g, '[代码]')
    .replace(/\$\$[\s\S]*?\$\$/g, '[公式]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function createSyncRequestHandler(rootDir: string, port = 5173) {
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): Promise<void> => {
    const rawUrl = req.url || '/';
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const pathname = parsedUrl.pathname;

    if (!pathname.startsWith('/api/')) {
      next();
      return;
    }

    const method = (req.method || 'GET').toUpperCase();
    const syncDir = path.join(rootDir, SYNC_DIR_NAME);

    try {
      // GET /api/sync/info
      if (pathname === '/api/sync/info' && method === 'GET') {
        const current = safeReadJson<CurrentQuestionSyncData>(
          path.join(syncDir, CURRENT_JSON_FILE),
        );
        const snapshot = safeReadJson<Record<string, unknown>>(
          path.join(syncDir, SNAPSHOT_JSON_FILE),
        );
        const snapshotQs = Array.isArray(snapshot?.questions) ? snapshot.questions.length : 0;
        const snapshotUpdatedAt =
          typeof snapshot?.syncedAt === 'number'
            ? snapshot.syncedAt
            : typeof snapshot?.exportedAt === 'number'
              ? snapshot.exportedAt
              : null;

        sendJson(res, 200, {
          ok: true,
          lanUrls: getLanUrls(port),
          port,
          workspaceDir: rootDir,
          currentFile: `${SYNC_DIR_NAME}/${CURRENT_MD_FILE}`,
          currentQuestionSummary: current?.question
            ? {
                id: current.question.id,
                stemPreview: stripPreview(current.question.stem || ''),
                subject: current.question.subject || '',
                updatedAt: current.updatedAt,
                clientLabel: current.clientLabel,
              }
            : null,
          snapshotMeta:
            snapshot && snapshotUpdatedAt
              ? {
                  updatedAt: snapshotUpdatedAt,
                  questionCount: snapshotQs,
                }
              : null,
        });
        return;
      }

      // GET /api/antigravity/current
      if (pathname === '/api/antigravity/current' && method === 'GET') {
        const current = safeReadJson<CurrentQuestionSyncData>(
          path.join(syncDir, CURRENT_JSON_FILE),
        );
        sendJson(res, 200, current ? { ok: true, ...current } : { ok: true, question: null });
        return;
      }

      // POST /api/antigravity/current
      if (pathname === '/api/antigravity/current' && method === 'POST') {
        const rawBody = await readRequestBody(req, MAX_CURRENT_BYTES);
        const parsed = JSON.parse(rawBody) as Partial<CurrentQuestionSyncData>;
        if (!parsed.question || !parsed.question.id || typeof parsed.question.stem !== 'string') {
          sendJson(res, 400, { ok: false, error: '无效的题目数据' });
          return;
        }
        const now = Date.now();
        const payload: CurrentQuestionSyncData = {
          question: parsed.question,
          mode: typeof parsed.mode === 'string' ? parsed.mode : 'practice',
          userAnswer: Array.isArray(parsed.userAnswer) ? parsed.userAnswer : undefined,
          submitted: Boolean(parsed.submitted),
          revealed: Boolean(parsed.revealed),
          includeAnswer: parsed.includeAnswer !== false,
          preset: typeof parsed.preset === 'string' ? parsed.preset : 'explain',
          formattedPrompt:
            typeof parsed.formattedPrompt === 'string' ? parsed.formattedPrompt : undefined,
          note: typeof parsed.note === 'string' ? parsed.note : undefined,
          wrongCount: typeof parsed.wrongCount === 'number' ? parsed.wrongCount : undefined,
          clientLabel: typeof parsed.clientLabel === 'string' ? parsed.clientLabel : undefined,
          updatedAt: now,
        };

        ensureSyncDir(rootDir);
        writeJsonAtomic(path.join(syncDir, CURRENT_JSON_FILE), payload);
        writeTextAtomic(
          path.join(syncDir, CURRENT_MD_FILE),
          formatCurrentQuestionMarkdown(payload),
        );

        sendJson(res, 200, {
          ok: true,
          updatedAt: now,
          mdPath: `${SYNC_DIR_NAME}/${CURRENT_MD_FILE}`,
        });
        return;
      }

      // GET /api/antigravity/reply
      if (pathname === '/api/antigravity/reply' && method === 'GET') {
        const expectedQid = parsedUrl.searchParams.get('questionId') || '';
        const reply = safeReadJson<AgentReplyData>(path.join(syncDir, REPLY_JSON_FILE));
        const matchesCurrent =
          Boolean(reply && reply.markdown) &&
          (!expectedQid || reply?.questionId === expectedQid);
        sendJson(res, 200, {
          ok: true,
          reply: reply ?? null,
          matchesCurrent,
        });
        return;
      }

      // GET /api/sync/snapshot
      if (pathname === '/api/sync/snapshot' && method === 'GET') {
        const snapshot = safeReadJson<Record<string, unknown>>(
          path.join(syncDir, SNAPSHOT_JSON_FILE),
        );
        sendJson(res, 200, { ok: true, snapshot: snapshot ?? null });
        return;
      }

      // POST /api/sync/snapshot
      if (pathname === '/api/sync/snapshot' && method === 'POST') {
        const rawBody = await readRequestBody(req, MAX_SNAPSHOT_BYTES);
        const parsed = JSON.parse(rawBody) as Record<string, unknown>;
        if (!parsed || !Array.isArray(parsed.questions)) {
          sendJson(res, 400, { ok: false, error: '无效的题库快照格式' });
          return;
        }
        const now = Date.now();
        const sanitized = sanitizeSnapshotForDisk({
          ...parsed,
          syncedAt: now,
        });
        ensureSyncDir(rootDir);
        writeJsonAtomic(path.join(syncDir, SNAPSHOT_JSON_FILE), sanitized);
        sendJson(res, 200, {
          ok: true,
          syncedAt: now,
          questionCount: parsed.questions.length,
        });
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Not found' });
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { ok: false, error: '请求体过大' });
        return;
      }
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  };
}

export function drillbenchSyncPlugin(rootDir?: string): Plugin {
  let resolvedRoot = rootDir || process.cwd();
  let serverPort = 5173;
  let previewPort = 4173;

  return {
    name: 'drillbench-sync-plugin',
    configResolved(config) {
      resolvedRoot = rootDir || config.root;
      serverPort = config.server.port ?? 5173;
      previewPort = config.preview.port ?? 4173;
    },
    handleHotUpdate({ file }) {
      const normalized = file.replace(/\\/g, '/');
      if (normalized.includes(`/${SYNC_DIR_NAME}/`) || normalized.endsWith(`/${SYNC_DIR_NAME}`)) {
        return [];
      }
      return undefined;
    },
    configureServer(server) {
      server.watcher.unwatch(path.join(resolvedRoot, SYNC_DIR_NAME));
      const handler = createSyncRequestHandler(resolvedRoot, serverPort);
      server.middlewares.use((req, res, next) => {
        void handler(req, res, next);
      });
    },
    configurePreviewServer(server) {
      const handler = createSyncRequestHandler(resolvedRoot, previewPort);
      server.middlewares.use((req, res, next) => {
        void handler(req, res, next);
      });
    },
  };
}
