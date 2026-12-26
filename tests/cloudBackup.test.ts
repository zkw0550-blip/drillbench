import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkGitHubGistUpdate,
  GIST_BACKUP_FILENAME,
  GIST_CHUNK_SIZE,
  GIST_CHUNK_THRESHOLD,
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
    const innerPostText = postBody.files[GIST_BACKUP_FILENAME].content as string;
    expect(innerPostText).not.toContain('\n  ');
    const innerPost = JSON.parse(innerPostText) as BackupPayload;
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

  it('lists only DrillBench Gists sorted newest first and sums chunk part sizes', async () => {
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
          files: {
            [GIST_BACKUP_FILENAME]: { size: 58 },
            'drillbench-backup.part0.txt': { size: 600000 },
            'drillbench-backup.part1.txt': { size: 320000 },
            'unrelated.txt': { size: 9999 },
          },
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await listDrillBenchGists('ghp_abc');
    expect(res.ok).toBe(true);
    expect(res.gists.map((g) => g.id)).toEqual(['pad_gist', 'pc_gist']);
    expect(res.gists[0].sizeBytes).toBe(920058);
  });

  it('pulls and validates Gist backup JSON with cache no-store and headerless raw_url fallback', async () => {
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
    expect(fetchMock.mock.calls[1][1].headers).toBeUndefined();
  });

  it('chunks large backups (> threshold) on upload and reassembles them inline on pull', async () => {
    const bigText = 'x'.repeat(GIST_CHUNK_THRESHOLD + 50_000);
    const bigPayload = makePayload({
      questions: [
        {
          ...makePayload().questions[0],
          explanation: bigText,
        },
      ],
    });

    let capturedFiles: Record<string, { content: string }> = {};
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        const parsedBody = JSON.parse(init.body as string) as {
          files: Record<string, { content: string }>;
        };
        capturedFiles = parsedBody.files;
        return {
          ok: true,
          json: async () => ({
            id: 'chunked_gist',
            html_url: 'https://gist.github.com/chunked_gist',
            updated_at: '2026-12-25T02:00:00Z',
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          updated_at: '2026-12-25T02:00:00Z',
          files: capturedFiles,
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const pushRes = await pushBackupToGitHubGist({ token: 'ghp_abc', payload: bigPayload });
    expect(pushRes.ok).toBe(true);

    const manifest = JSON.parse(capturedFiles[GIST_BACKUP_FILENAME].content) as {
      __drillbenchChunks: boolean;
      count: number;
    };
    expect(manifest.__drillbenchChunks).toBe(true);
    expect(manifest.count).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < manifest.count; i += 1) {
      expect(capturedFiles[`drillbench-backup.part${i}.txt`].content.length).toBeLessThanOrEqual(
        GIST_CHUNK_SIZE,
      );
    }

    const pullRes = await pullBackupFromGitHubGist({ token: 'ghp_abc', gistId: 'chunked_gist' });
    expect(pullRes.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const roundTrip = JSON.parse(pullRes.jsonText!) as BackupPayload;
    expect(roundTrip.questions[0].explanation).toBe(bigText);
    expect(roundTrip.settings?.geminiApiKey).toBe('');
    expect(roundTrip.settings?.githubGistToken).toBe('');
  });

  it('reports filename and diagnostic shape when Gist JSON is not a valid backup', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        updated_at: '2026-12-25T03:00:00Z',
        files: {
          'unexpected.json': {
            content: JSON.stringify({ foo: 1, bar: 'baz' }),
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await pullBackupFromGitHubGist({ token: 'ghp_abc', gistId: 'bad_gist' });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('unexpected.json');
    expect(res.error).toContain('keys: foo, bar');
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

  it('merges independent PC + Tablet attempt events additively and idempotently', () => {
    const local = makePayload({
      progress: [
        {
          questionId: 'q1',
          attempts: 2,
          correctCount: 1,
          wrongCount: 1,
          consecutiveCorrect: 1,
          lastResult: 'correct',
          lastAttemptAt: 200,
          inWrongBook: false,
          bookmarked: false,
          note: '',
        },
      ],
      dailyLogs: [{ date: '2026-12-25', attempts: 2, correct: 1, studySeconds: 40 }],
      attemptEvents: [
        { id: 'pc_1', questionId: 'q1', isCorrect: false, at: 100, date: '2026-12-25', studySeconds: 20 },
        { id: 'pc_2', questionId: 'q1', isCorrect: true, at: 200, date: '2026-12-25', studySeconds: 20 },
      ],
    });

    const remote = makePayload({
      progress: [
        {
          questionId: 'q1',
          attempts: 2,
          correctCount: 2,
          wrongCount: 0,
          consecutiveCorrect: 2,
          lastResult: 'correct',
          lastAttemptAt: 400,
          inWrongBook: false,
          bookmarked: false,
          note: '',
        },
      ],
      dailyLogs: [{ date: '2026-12-25', attempts: 2, correct: 2, studySeconds: 30 }],
      attemptEvents: [
        { id: 'pad_1', questionId: 'q1', isCorrect: true, at: 300, date: '2026-12-25', studySeconds: 15 },
        { id: 'pad_2', questionId: 'q1', isCorrect: true, at: 400, date: '2026-12-25', studySeconds: 15 },
      ],
    });

    const merged = mergeBackupPayloads(local, remote);
    expect(merged.attemptEvents).toHaveLength(4);
    expect(merged.progress[0]).toMatchObject({
      attempts: 4,
      correctCount: 3,
      wrongCount: 1,
    });
    expect(merged.dailyLogs[0]).toEqual({
      date: '2026-12-25',
      attempts: 4,
      correct: 3,
      studySeconds: 70,
    });

    // Re-merging merged result with remote must be completely idempotent (no double-counting)
    const reMerged = mergeBackupPayloads(merged, remote);
    expect(reMerged.attemptEvents).toHaveLength(4);
    expect(reMerged.progress[0]).toMatchObject({
      attempts: 4,
      correctCount: 3,
      wrongCount: 1,
    });
    expect(reMerged.dailyLogs[0]).toEqual({
      date: '2026-12-25',
      attempts: 4,
      correct: 3,
      studySeconds: 70,
    });
  });

  it('checks lightweight cloud Gist update metadata matching bound gistId', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'newer_other',
          description: 'DrillBench Backup [Windows]',
          updated_at: '2026-12-25T12:00:00Z',
          files: { [GIST_BACKUP_FILENAME]: { size: 1000 } },
        },
        {
          id: 'bound_gist',
          description: 'DrillBench Backup [Android/平板]',
          updated_at: '2026-12-25T11:30:00Z',
          files: { [GIST_BACKUP_FILENAME]: { size: 2000 } },
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await checkGitHubGistUpdate({ token: 'ghp_abc', gistId: 'bound_gist' });
    expect(res.ok).toBe(true);
    expect(res.gistId).toBe('bound_gist');
    expect(res.description).toContain('Android/平板');
    expect(res.updatedAt).toBe(Date.parse('2026-12-25T11:30:00Z'));
  });

  it('preserves stylus sketch strokes when merging progress', () => {
    const strokes = [
      { tool: 'pen' as const, color: '#ef4444', width: 2.5, points: [[0.1, 0.2], [0.3, 0.4]] as Array<[number, number]> },
    ];
    const local = makePayload({
      progress: [
        {
          questionId: 'q1',
          attempts: 1,
          correctCount: 1,
          wrongCount: 0,
          consecutiveCorrect: 1,
          lastAttemptAt: 100,
          inWrongBook: false,
          bookmarked: false,
          note: '',
          sketch: strokes,
        },
      ],
    });
    const remote = makePayload({
      progress: [
        {
          questionId: 'q1',
          attempts: 1,
          correctCount: 1,
          wrongCount: 0,
          consecutiveCorrect: 1,
          lastAttemptAt: 200,
          inWrongBook: false,
          bookmarked: false,
          note: '',
        },
      ],
    });
    const merged = mergeBackupPayloads(local, remote);
    expect(merged.progress[0].sketch).toEqual(strokes);
  });
});
