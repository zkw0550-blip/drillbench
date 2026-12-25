import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GIST_BACKUP_FILENAME,
  listDrillBenchGists,
  mergeBackupPayloads,
  pullBackupFromGitHubGist,
  pushBackupToGitHubGist,
  shouldRemindBackup,
} from '../src/lib/cloudBackup';
import type { BackupPayload } from '../src/types';

function makePayload(overrides: Partial<BackupPayload> = {}): BackupPayload {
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
    ...overrides,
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

  it('strips API keys/tokens before pushing private Gist, sets public:false only on POST, omits public on PATCH', async () => {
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

    // POST creates private Gist
    await pushBackupToGitHubGist({ token: 'ghp_abc', payload: makePayload() });
    const postInit = fetchMock.mock.calls[0][1];
    expect(postInit.method).toBe('POST');
    expect(postInit.cache).toBe('no-store');
    const postBody = JSON.parse(postInit.body as string);
    expect(postBody.public).toBe(false);
    expect(postBody.description).toContain('DrillBench Backup');
    const innerPost = JSON.parse(postBody.files[GIST_BACKUP_FILENAME].content) as BackupPayload;
    expect(innerPost.settings?.geminiApiKey).toBe('');
    expect(innerPost.settings?.githubGistToken).toBe('');

    // PATCH updates existing Gist without sending public
    const res = await pushBackupToGitHubGist({
      token: 'ghp_abc',
      gistId: 'gist_123',
      payload: makePayload(),
    });
    expect(res.ok).toBe(true);
    expect(res.gistId).toBe('gist_123');
    const [url, patchInit] = fetchMock.mock.calls[1];
    expect(url).toBe('https://api.github.com/gists/gist_123');
    expect(patchInit.method).toBe('PATCH');
    const patchBody = JSON.parse(patchInit.body as string);
    expect('public' in patchBody).toBe(false);
  });

  it('lists only DrillBench Gists sorted newest first', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'other',
          description: 'random gist',
          updated_at: '2026-12-26T00:00:00Z',
          files: { 'notes.txt': { size: 10 } },
        },
        {
          id: 'pc_gist',
          description: 'DrillBench Backup [Windows · 24题 · 1记录]',
          updated_at: '2026-12-24T10:00:00Z',
          files: { [GIST_BACKUP_FILENAME]: { size: 20480 } },
        },
        {
          id: 'pad_gist',
          description: 'DrillBench Backup [Android/平板 · 784题 · 15记录]',
          updated_at: '2026-12-25T10:00:00Z',
          files: { [GIST_BACKUP_FILENAME]: { size: 420000 } },
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await listDrillBenchGists('ghp_abc');
    expect(res.ok).toBe(true);
    expect(res.gists.map((g) => g.id)).toEqual(['pad_gist', 'pc_gist']);
    expect(res.gists[0].sizeBytes).toBe(420000);
  });

  it('pulls and validates Gist backup JSON with cache no-store and raw_url fallback', async () => {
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
    expect(fetchMock.mock.calls[0][1].cache).toBe('no-store');
    expect(fetchMock.mock.calls[1][1].cache).toBe('no-store');
  });

  it('smartly merges local (PC) and remote (Tablet) backups without losing either side', () => {
    const local = makePayload({
      progress: [
        {
          questionId: 'q1',
          attempts: 2,
          correctCount: 1,
          wrongCount: 1,
          consecutiveCorrect: 0,
          lastResult: 'wrong',
          lastAttemptAt: 100,
          inWrongBook: true,
          bookmarked: true,
          note: '',
        },
      ],
      records: [
        {
          id: 'rec_pc',
          mode: 'practice',
          title: 'PC practice',
          startedAt: 10,
          finishedAt: 100,
          durationSec: 90,
          totalQuestions: 5,
          answeredCount: 5,
          correctCount: 4,
          items: [],
        },
      ],
      dailyLogs: [{ date: '2026-12-25', attempts: 5, correct: 4, studySeconds: 90 }],
      confusionPairs: [
        { id: 'c1', termA: '人格', termB: '人格特征', diffSummary: '整体 vs 维度', questionIds: [], createdAt: 100 },
      ],
    });

    const remote = makePayload({
      questions: [
        ...makePayload().questions,
        {
          id: 'q2',
          type: 'single',
          stem: 'Tablet Q2',
          options: [{ key: 'A', text: '1' }],
          answer: ['A'],
          explanation: '',
          subject: '医学心理学',
          chapter: '第2章',
          tags: [],
          difficulty: 'medium',
          createdAt: 10,
          updatedAt: 20,
        },
      ],
      progress: [
        {
          questionId: 'q1',
          attempts: 3,
          correctCount: 2,
          wrongCount: 1,
          consecutiveCorrect: 1,
          lastResult: 'correct',
          lastAttemptAt: 500,
          inWrongBook: false,
          mistakeReason: 'concept',
          bookmarked: false,
          note: '平板复盘笔记',
        },
      ],
      records: [
        {
          id: 'rec_pad',
          mode: 'practice',
          title: 'Tablet practice',
          startedAt: 200,
          finishedAt: 500,
          durationSec: 300,
          totalQuestions: 20,
          answeredCount: 20,
          correctCount: 18,
          items: [],
        },
      ],
      dailyLogs: [{ date: '2026-12-25', attempts: 20, correct: 18, studySeconds: 300 }],
      confusionPairs: [
        { id: 'c1_dup', termA: '人格', termB: '人格特征', diffSummary: 'dup', questionIds: [], createdAt: 200 },
        { id: 'c2', termA: '应激', termB: '应激源', diffSummary: '过程 vs 刺激', questionIds: [], createdAt: 300 },
      ],
    });

    const merged = mergeBackupPayloads(local, remote);
    expect(merged.questions.map((q) => q.id)).toEqual(['q1', 'q2']);
    expect(merged.records.map((r) => r.id)).toEqual(['rec_pad', 'rec_pc']);
    expect(merged.dailyLogs[0]).toEqual({
      date: '2026-12-25',
      attempts: 20,
      correct: 18,
      studySeconds: 300,
    });
    expect(merged.progress[0]).toMatchObject({
      questionId: 'q1',
      attempts: 3,
      correctCount: 2,
      wrongCount: 1,
      lastResult: 'correct',
      inWrongBook: false,
      mistakeReason: 'concept',
      bookmarked: true,
      note: '平板复盘笔记',
    });
    expect(merged.confusionPairs?.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(merged.settings?.geminiApiKey).toBe('');
    expect(merged.settings?.githubGistToken).toBe('');
  });
});
