import type { BackupPayload } from '../types';

export const GIST_BACKUP_FILENAME = 'drillbench-backup.json';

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

  try {
    const res = await fetch(url, {
      method: gistId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        description: `DrillBench Private Backup (${new Date().toISOString().slice(0, 10)})`,
        public: false,
        files: {
          [GIST_BACKUP_FILENAME]: {
            content: JSON.stringify(safePayload, null, 2),
          },
        },
      }),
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
      const rawRes = await fetch(file.raw_url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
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
