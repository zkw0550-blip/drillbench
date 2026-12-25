import type {
  BackupPayload,
  ConfusionPair,
  DailyActivity,
  Question,
  QuestionProgress,
  SessionRecord,
} from '../types';

export const GIST_BACKUP_FILENAME = 'drillbench-backup.json';

export function detectDeviceLabel(): string {
  try {
    if (typeof navigator === 'undefined') return 'Web';
    const ua = navigator.userAgent || '';
    if (/HarmonyOS|MatePad/i.test(ua)) return 'HarmonyOS/平板';
    if (/iPad/i.test(ua)) return 'iPadOS';
    if (/Android/i.test(ua)) return 'Android/平板';
    if (/iPhone|iPod/i.test(ua)) return 'iOS';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'Web';
  } catch {
    return 'Web';
  }
}

export function shouldRemindBackup(opts: {
  lastBackupAt: number;
  reminderDays: number;
  questionCount: number;
  recordCount: number;
  now?: number;
}): boolean {
  const { lastBackupAt, reminderDays, questionCount, recordCount } = opts;
  if (!Number.isFinite(reminderDays) || reminderDays <= 0) return false;
  if (questionCount <= 0 && recordCount <= 0) return false;
  const now = opts.now ?? Date.now();
  if (lastBackupAt <= 0) {
    return recordCount >= 1 || questionCount >= 20;
  }
  return now - lastBackupAt >= reminderDays * 86_400_000;
}

export interface GistPushResult {
  ok: boolean;
  gistId?: string;
  htmlUrl?: string;
  updatedAt?: number;
  error?: string;
}

export interface GistPullResult {
  ok: boolean;
  jsonText?: string;
  updatedAt?: number;
  error?: string;
}

export interface CloudGistSummary {
  id: string;
  description: string;
  updatedAt: number;
  sizeBytes: number;
  htmlUrl?: string;
}

export interface GistListResult {
  ok: boolean;
  gists: CloudGistSummary[];
  error?: string;
}

function mapGitHubError(status: number): string {
  if (status === 401) return 'Token 无效或已过期，请检查 GitHub Personal Access Token';
  if (status === 403) return '权限不足或触发限流，请确认 Token 已勾选 gist 权限';
  if (status === 404) return '未找到对应的 Gist ID，请检查 ID 或留空新建私有备份';
  return `云端同步失败（HTTP ${status}）`;
}

export async function pushBackupToGitHubGist(opts: {
  token: string;
  gistId?: string;
  payload: BackupPayload;
}): Promise<GistPushResult> {
  const token = opts.token.trim();
  if (!token) {
    return { ok: false, error: '请先填写具有 gist 权限的 GitHub Token' };
  }
  const gistId = (opts.gistId ?? '').trim();
  const url = gistId
    ? `https://api.github.com/gists/${encodeURIComponent(gistId)}`
    : 'https://api.github.com/gists';

  const safePayload: BackupPayload = {
    ...opts.payload,
    settings: opts.payload.settings
      ? {
          ...opts.payload.settings,
          geminiApiKey: '',
          githubGistToken: '',
        }
      : undefined,
  };

  const deviceLabel = detectDeviceLabel();
  const description = `DrillBench Backup [${deviceLabel} · ${safePayload.questions.length}题 · ${safePayload.records.length}记录]`;

  const body: Record<string, unknown> = {
    description,
    files: {
      [GIST_BACKUP_FILENAME]: {
        content: JSON.stringify(safePayload, null, 2),
      },
    },
  };
  if (!gistId) {
    body.public = false;
  }

  try {
    const res = await fetch(url, {
      method: gistId ? 'PATCH' : 'POST',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      return { ok: false, error: mapGitHubError(res.status) };
    }

    const data = (await res.json()) as {
      id?: string;
      html_url?: string;
      updated_at?: string;
    };

    return {
      ok: true,
      gistId: data.id || gistId,
      htmlUrl: data.html_url,
      updatedAt: data.updated_at ? Date.parse(data.updated_at) || Date.now() : Date.now(),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `网络错误：${err.message}` : '无法连接 GitHub API，请检查网络',
    };
  }
}

export async function listDrillBenchGists(tokenInput: string): Promise<GistListResult> {
  const token = tokenInput.trim();
  if (!token) {
    return { ok: false, gists: [], error: '请先填写具有 gist 权限的 GitHub Token' };
  }
  try {
    const res = await fetch('https://api.github.com/gists?per_page=30', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      return { ok: false, gists: [], error: mapGitHubError(res.status) };
    }
    const items = (await res.json()) as Array<{
      id?: string;
      description?: string | null;
      updated_at?: string;
      html_url?: string;
      files?: Record<string, { size?: number }>;
    }>;

    const gists: CloudGistSummary[] = [];
    for (const item of Array.isArray(items) ? items : []) {
      const file = item.files?.[GIST_BACKUP_FILENAME];
      if (!item.id || !file) continue;
      gists.push({
        id: item.id,
        description: (item.description ?? '').trim() || 'DrillBench 私有云备份',
        updatedAt: item.updated_at ? Date.parse(item.updated_at) || 0 : 0,
        sizeBytes: typeof file.size === 'number' ? file.size : 0,
        htmlUrl: item.html_url,
      });
    }
    gists.sort((a, b) => b.updatedAt - a.updatedAt);
    return { ok: true, gists };
  } catch (err) {
    return {
      ok: false,
      gists: [],
      error: err instanceof Error ? `查询失败：${err.message}` : '无法连接 GitHub API',
    };
  }
}

export async function pullBackupFromGitHubGist(opts: {
  token?: string;
  gistId: string;
}): Promise<GistPullResult> {
  const gistId = opts.gistId.trim();
  if (!gistId) {
    return { ok: false, error: '请先填写 Gist ID' };
  }
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  const token = (opts.token ?? '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'GET',
      cache: 'no-store',
      headers,
    });
    if (!res.ok) {
      return { ok: false, error: mapGitHubError(res.status) };
    }
    const data = (await res.json()) as {
      updated_at?: string;
      files?: Record<string, { content?: string; truncated?: boolean; raw_url?: string }>;
    };
    const file =
      data.files?.[GIST_BACKUP_FILENAME] ??
      (data.files ? Object.values(data.files).find((f) => f) : undefined);
    if (!file) {
      return { ok: false, error: `Gist 中未找到 ${GIST_BACKUP_FILENAME}` };
    }

    let content = file.content ?? '';
    if ((!content || file.truncated) && file.raw_url) {
      const rawRes = await fetch(file.raw_url, {
        cache: 'no-store',
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      });
      if (!rawRes.ok) {
        return { ok: false, error: `读取大文件备份失败（HTTP ${rawRes.status}）` };
      }
      content = await rawRes.text();
    }

    const parsed = JSON.parse(content) as Partial<BackupPayload>;
    if (!parsed || !Array.isArray(parsed.questions)) {
      return { ok: false, error: '云端文件不是有效的 DrillBench 备份格式' };
    }

    return {
      ok: true,
      jsonText: content,
      updatedAt: data.updated_at ? Date.parse(data.updated_at) || Date.now() : Date.now(),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `拉取失败：${err.message}` : '无法连接 GitHub API',
    };
  }
}

export function mergeBackupPayloads(
  local: BackupPayload,
  remote: BackupPayload,
): BackupPayload {
  // 1. Questions: union by id, prefer newer updatedAt
  const qMap = new Map<string, Question>();
  for (const q of local.questions ?? []) qMap.set(q.id, q);
  for (const q of remote.questions ?? []) {
    const existing = qMap.get(q.id);
    if (!existing || (q.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      qMap.set(q.id, q);
    }
  }
  const questions = Array.from(qMap.values()).sort((a, b) => a.createdAt - b.createdAt);

  // 2. Progress: union by questionId, merge counts & keep latest attempt metadata
  const pMap = new Map<string, QuestionProgress>();
  for (const p of local.progress ?? []) pMap.set(p.questionId, p);
  for (const b of remote.progress ?? []) {
    const a = pMap.get(b.questionId);
    if (!a) {
      pMap.set(b.questionId, b);
      continue;
    }
    const newer = (b.lastAttemptAt ?? 0) >= (a.lastAttemptAt ?? 0) ? b : a;
    const older = newer === b ? a : b;
    const aSrsTime = a.srs?.lastReviewedAt ?? a.srs?.nextReviewAt ?? 0;
    const bSrsTime = b.srs?.lastReviewedAt ?? b.srs?.nextReviewAt ?? 0;
    const note = newer.note?.trim() ? newer.note : older.note || '';

    pMap.set(b.questionId, {
      questionId: b.questionId,
      attempts: Math.max(a.attempts ?? 0, b.attempts ?? 0),
      correctCount: Math.max(a.correctCount ?? 0, b.correctCount ?? 0),
      wrongCount: Math.max(a.wrongCount ?? 0, b.wrongCount ?? 0),
      consecutiveCorrect: newer.consecutiveCorrect ?? 0,
      lastResult: newer.lastResult ?? older.lastResult,
      lastUserAnswer: newer.lastUserAnswer ?? older.lastUserAnswer,
      lastAttemptAt: Math.max(a.lastAttemptAt ?? 0, b.lastAttemptAt ?? 0) || undefined,
      inWrongBook: Boolean(newer.inWrongBook),
      mistakeReason: newer.mistakeReason ?? older.mistakeReason,
      bookmarked: Boolean(a.bookmarked || b.bookmarked),
      note,
      srs: bSrsTime >= aSrsTime ? (b.srs ?? a.srs) : (a.srs ?? b.srs),
    });
  }
  const progress = Array.from(pMap.values());

  // 3. Session records: union by id, prefer more answered items or newer finishedAt
  const rMap = new Map<string, SessionRecord>();
  for (const r of local.records ?? []) rMap.set(r.id, r);
  for (const r of remote.records ?? []) {
    const existing = rMap.get(r.id);
    if (
      !existing ||
      r.answeredCount > existing.answeredCount ||
      (r.answeredCount === existing.answeredCount && r.finishedAt >= existing.finishedAt)
    ) {
      rMap.set(r.id, r);
    }
  }
  const records = Array.from(rMap.values()).sort((a, b) => b.finishedAt - a.finishedAt);

  // 4. Daily logs: union by date, take max counts per day
  const dMap = new Map<string, DailyActivity>();
  for (const d of local.dailyLogs ?? []) dMap.set(d.date, d);
  for (const d of remote.dailyLogs ?? []) {
    const existing = dMap.get(d.date);
    if (!existing) {
      dMap.set(d.date, d);
    } else {
      dMap.set(d.date, {
        date: d.date,
        attempts: Math.max(existing.attempts ?? 0, d.attempts ?? 0),
        correct: Math.max(existing.correct ?? 0, d.correct ?? 0),
        studySeconds: Math.max(existing.studySeconds ?? 0, d.studySeconds ?? 0),
      });
    }
  }
  const dailyLogs = Array.from(dMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // 5. Confusion pairs: union by id and deduplicate identical termA/termB
  const cMap = new Map<string, ConfusionPair>();
  const termKeys = new Set<string>();
  const addPair = (pair: ConfusionPair) => {
    const tk = `${pair.termA.trim().toLowerCase()}||${pair.termB.trim().toLowerCase()}`;
    if (cMap.has(pair.id) || termKeys.has(tk)) return;
    cMap.set(pair.id, pair);
    termKeys.add(tk);
  };
  for (const p of local.confusionPairs ?? []) addPair(p);
  for (const p of remote.confusionPairs ?? []) addPair(p);

  return {
    version: 1,
    exportedAt: Date.now(),
    app: 'drillbench',
    questions,
    progress,
    records,
    dailyLogs,
    confusionPairs: Array.from(cMap.values()),
    settings: local.settings
      ? {
          ...local.settings,
          geminiApiKey: '',
          githubGistToken: '',
        }
      : undefined,
  };
}
