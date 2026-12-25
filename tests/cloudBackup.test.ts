import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GIST_BACKUP_FILENAME,
  pullBackupFromGitHubGist,
  pushBackupToGitHubGist,
  shouldRemindBackup,
} from '../src/lib/cloudBackup';
import type { BackupPayload } from '../src/types';

function makePayload(): BackupPayload {
  return {
    version: 1,
    exportedAt: 1000,
    app: 'drillbench',
    questions: [
      {
        id: 'q1',
        type: 'single',
        stem: 'Test',
        options: [{ key: 'A', text: '1' }],
        answer: ['A'],
        explanation: '',
        subject: '医学心理学',
        chapter: '第1章',
        tags: [],
        difficulty: 'easy',
        createdAt: 0,
        updatedAt: 0,
      },
    ],
    progress: [],
    records: [],
    dailyLogs: [],
    settings: {
      geminiApiKey: 'secret-gemini',
      githubGistToken: 'ghp_secret',
    } as BackupPayload['settings'],
  };
}

describe('cloudBackup', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('evaluates backup reminder thresholds accurately', () => {
    const day = 86_400_000;
    const now = 100 * day;

    expect(shouldRemindBackup({ lastBackupAt: 0, reminderDays: 0, questionCount: 100, recordCount: 5, now })).toBe(false);
    expect(shouldRemindBackup({ lastBackupAt: 0, reminderDays: 7, questionCount: 0, recordCount: 0, now })).toBe(false);
    expect(shouldRemindBackup({ lastBackupAt: 0, reminderDays: 7, questionCount: 5, recordCount: 0, now })).toBe(false);
    expect(shouldRemindBackup({ lastBackupAt: 0, reminderDays: 7, questionCount: 5, recordCount: 1, now })).toBe(true);
    expect(shouldRemindBackup({ lastBackupAt: 0, reminderDays: 7, questionCount: 25, recordCount: 0, now })).toBe(true);
    expect(shouldRemindBackup({ lastBackupAt: now - 3 * day, reminderDays: 7, questionCount: 50, recordCount: 3, now })).toBe(false);
    expect(shouldRemindBackup({ lastBackupAt: now - 7 * day, reminderDays: 7, questionCount: 50, recordCount: 3, now })).toBe(true);
  });

  it('strips API keys/tokens before pushing private Gist backup and handles PATCH', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'gist_123',
        html_url: 'https://gist.github.com/gist_123',
        updated_at: '2026-12-25T00:00:00Z',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const missingToken = await pushBackupToGitHubGist({ token: '  ', payload: makePayload() });
    expect(missingToken.ok).toBe(false);

    const res = await pushBackupToGitHubGist({
      token: 'ghp_abc',
      gistId: 'gist_123',
      payload: makePayload(),
    });
    expect(res.ok).toBe(true);
    expect(res.gistId).toBe('gist_123');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/gists/gist_123');
    expect(init.method).toBe('PATCH');
    const body = JSON.parse(init.body as string);
    expect(body.public).toBe(false);
    const inner = JSON.parse(body.files[GIST_BACKUP_FILENAME].content) as BackupPayload;
    expect(inner.settings?.geminiApiKey).toBe('');
    expect(inner.settings?.githubGistToken).toBe('');
  });

  it('pulls and validates Gist backup JSON including truncated raw_url fallback', async () => {
    const validJson = JSON.stringify(makePayload());
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          updated_at: '2026-12-25T01:00:00Z',
          files: {
            [GIST_BACKUP_FILENAME]: {
              truncated: true,
              raw_url: 'https://gist.githubusercontent.com/raw/backup.json',
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => validJson,
      });
    vi.stubGlobal('fetch', fetchMock);

    const res = await pullBackupFromGitHubGist({ token: 'ghp_abc', gistId: 'gist_123' });
    expect(res.ok).toBe(true);
    expect(res.jsonText).toBe(validJson);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
