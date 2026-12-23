import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createSyncRequestHandler,
  formatCurrentQuestionMarkdown,
  sanitizeSnapshotForDisk,
} from '../server/syncPlugin.ts';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drillbench-sync-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    fs.rmSync(d, { recursive: true, force: true });
  }
});

async function invokeHandler(handler, method, url, body) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.destroy = () => {};

  const headers = {};
  let statusCode = 200;
  let endedText = '';
  let nextCalled = false;

  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(val) {
      statusCode = val;
    },
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    end(chunk) {
      endedText = chunk ? String(chunk) : '';
    },
  };

  const promise = handler(req, res, () => {
    nextCalled = true;
  });

  if (body !== undefined) {
    const buf = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf-8');
    req.emit('data', buf);
  }
  req.emit('end');
  await promise;

  return {
    statusCode,
    headers,
    nextCalled,
    json: endedText ? JSON.parse(endedText) : null,
  };
}

describe('syncPlugin helpers', () => {
  it('formats current-question markdown and respects includeAnswer=false', () => {
    const base = {
      question: {
        id: 'q_test_1',
        type: 'single',
        stem: '二分查找时间复杂度是？',
        options: [
          { key: 'A', text: 'O(n)' },
          { key: 'B', text: 'O(log n)' },
        ],
        answer: ['B'],
        explanation: '每次区间减半。',
        subject: '算法',
        chapter: '查找',
        tags: ['二分'],
        difficulty: 'easy',
      },
      mode: 'practice',
      userAnswer: ['A'],
      includeAnswer: false,
      preset: 'mistake',
      clientLabel: 'iPad / 平板',
      updatedAt: 1760000000000,
    };

    const hiddenMd = formatCurrentQuestionMarkdown(base);
    expect(hiddenMd).toContain('二分查找时间复杂度是？');
    expect(hiddenMd).toContain('**A.** O(n)');
    expect(hiddenMd).toContain('iPad / 平板');
    expect(hiddenMd).toContain('错因剖析');
    expect(hiddenMd).not.toContain('## 参考答案');
    expect(hiddenMd).not.toContain('每次区间减半');

    const shownMd = formatCurrentQuestionMarkdown({ ...base, includeAnswer: true });
    expect(shownMd).toContain('## 参考答案');
    expect(shownMd).toContain('每次区间减半');
  });

  it('strips geminiApiKey in sanitizeSnapshotForDisk', () => {
    const sanitized = sanitizeSnapshotForDisk({
      questions: [],
      settings: { theme: 'dark', geminiApiKey: 'AIza_SECRET', geminiModel: 'gemini-2.5-flash' },
    });
    expect(sanitized.settings.geminiApiKey).toBe('');
    expect(sanitized.settings.theme).toBe('dark');
  });
});

describe('createSyncRequestHandler', () => {
  it('handles sync info, current question read/write, reply lookup, and sanitized snapshots', async () => {
    const dir = makeTempDir();
    const handler = createSyncRequestHandler(dir, 5173);

    // Non-API routes pass through
    const pass = await invokeHandler(handler, 'GET', '/index.html');
    expect(pass.nextCalled).toBe(true);

    // GET /api/sync/info
    const info0 = await invokeHandler(handler, 'GET', '/api/sync/info');
    expect(info0.statusCode).toBe(200);
    expect(info0.json.ok).toBe(true);
    expect(Array.isArray(info0.json.lanUrls)).toBe(true);
    expect(info0.json.currentQuestionSummary).toBeNull();

    // POST /api/antigravity/current
    const postCur = await invokeHandler(handler, 'POST', '/api/antigravity/current', {
      question: {
        id: 'q42',
        type: 'boolean',
        stem: '栈是 FIFO 结构。',
        options: [
          { key: 'A', text: '正确' },
          { key: 'B', text: '错误' },
        ],
        answer: ['B'],
        explanation: '栈是 LIFO。',
        subject: '数据结构',
        chapter: '栈',
        tags: ['基础'],
        difficulty: 'easy',
      },
      mode: 'practice',
      userAnswer: ['A'],
      includeAnswer: true,
      preset: 'mistake',
      clientLabel: 'Android 平板',
    });
    expect(postCur.statusCode).toBe(200);
    expect(postCur.json.ok).toBe(true);
    expect(fs.existsSync(path.join(dir, '.drillbench', 'current-question.md'))).toBe(true);

    const mdContent = fs.readFileSync(
      path.join(dir, '.drillbench', 'current-question.md'),
      'utf-8',
    );
    expect(mdContent).toContain('栈是 FIFO 结构。');
    expect(mdContent).toContain('错误');

    // GET /api/antigravity/current
    const getCur = await invokeHandler(handler, 'GET', '/api/antigravity/current');
    expect(getCur.json.question.id).toBe('q42');

    // GET /api/antigravity/reply
    fs.writeFileSync(
      path.join(dir, '.drillbench', 'agent-reply.json'),
      JSON.stringify({
        questionId: 'q42',
        title: 'Antigravity 解析',
        markdown: '选 **错误**，因为栈是 LIFO。',
        updatedAt: Date.now(),
      }),
      'utf-8',
    );
    const matchReply = await invokeHandler(handler, 'GET', '/api/antigravity/reply?questionId=q42');
    expect(matchReply.json.matchesCurrent).toBe(true);
    expect(matchReply.json.reply.markdown).toContain('LIFO');

    const missReply = await invokeHandler(handler, 'GET', '/api/antigravity/reply?questionId=other');
    expect(missReply.json.matchesCurrent).toBe(false);

    // POST /api/sync/snapshot strips API key
    const postSnap = await invokeHandler(handler, 'POST', '/api/sync/snapshot', {
      version: 1,
      questions: [{ id: 'q42' }],
      progress: [],
      records: [],
      dailyLogs: [],
      settings: { theme: 'dark', geminiApiKey: 'AIza_SHOULD_BE_REMOVED' },
    });
    expect(postSnap.statusCode).toBe(200);
    expect(postSnap.json.questionCount).toBe(1);

    const getSnap = await invokeHandler(handler, 'GET', '/api/sync/snapshot');
    expect(getSnap.json.snapshot.questions).toHaveLength(1);
    expect(getSnap.json.snapshot.settings.geminiApiKey).toBe('');
  });
});
