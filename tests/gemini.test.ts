import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildGeminiPrompt, callGeminiApi } from '../src/lib/gemini';
import type { Question } from '../src/types';

const SINGLE_Q: Question = {
  id: 'q1',
  type: 'single',
  subject: '计算机网络',
  chapter: '传输层',
  tags: ['TCP'],
  difficulty: 'medium',
  stem: 'TCP 三次握手最后一次报文标志位是？',
  options: [
    { key: 'A', text: 'SYN' },
    { key: 'B', text: 'ACK' },
    { key: 'C', text: 'FIN' },
  ],
  answer: ['B'],
  explanation: '客户端发送 ACK 确认服务端的 SYN+ACK。',
  createdAt: 1,
  updatedAt: 1,
};

const BOOL_Q: Question = {
  id: 'q2',
  type: 'boolean',
  subject: '数据结构',
  chapter: '栈和队列',
  tags: ['栈'],
  difficulty: 'easy',
  stem: '栈遵循先进先出（FIFO）原则。',
  options: [
    { key: 'A', text: '正确' },
    { key: 'B', text: '错误' },
  ],
  answer: ['B'],
  explanation: '栈是后进先出（LIFO）。',
  createdAt: 2,
  updatedAt: 2,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildGeminiPrompt', () => {
  it('formats presets with answer, explanation, and user answer', () => {
    const prompt = buildGeminiPrompt(
      {
        question: SINGLE_Q,
        userAnswer: ['A'],
        includeAnswer: true,
        defaultPreset: 'mistake',
      },
      'mistake',
    );
    expect(prompt).toContain('单选题 · 计算机网络 · 传输层');
    expect(prompt).toContain('TCP 三次握手最后一次报文标志位是？');
    expect(prompt).toContain('A. SYN');
    expect(prompt).toContain('【我的作答】A');
    expect(prompt).toContain('【参考答案】B');
    expect(prompt).toContain('【题库原解析】');
    expect(prompt).toContain('剖析我可能踩中的概念误区');
  });

  it('omits reference answer and explanation when includeAnswer is false', () => {
    const prompt = buildGeminiPrompt({
      question: SINGLE_Q,
      includeAnswer: false,
      defaultPreset: 'explain',
    });
    expect(prompt).not.toContain('【参考答案】');
    expect(prompt).not.toContain('【题库原解析】');
    expect(prompt).not.toContain('客户端发送 ACK');
    expect(prompt).toContain('一步步拆解本题');
  });

  it('formats boolean answers in Chinese and supports similar/summary presets', () => {
    const similar = buildGeminiPrompt(
      { question: BOOL_Q, userAnswer: ['A'], includeAnswer: true },
      'similar',
    );
    expect(similar).toContain('判断题 · 数据结构 · 栈和队列');
    expect(similar).toContain('【我的作答】正确');
    expect(similar).toContain('【参考答案】错误');
    expect(similar).toContain('2 道难度相近的同类变式题');

    const summary = buildGeminiPrompt({ question: BOOL_Q, includeAnswer: true }, 'summary');
    expect(summary).toContain('核心结论');
  });
});

describe('callGeminiApi', () => {
  it('calls default and custom proxy baseUrl endpoints and extracts text', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '核心结论：选 **B**。\n' }, { text: '解析如下。' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const text = await callGeminiApi({
      apiKey: 'AIza_test_key',
      model: 'gemini-2.5-flash',
      messages: [{ role: 'user', text: 'hello' }],
    });
    expect(text).toBe('核心结论：选 **B**。\n解析如下。');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=AIza_test_key',
    );
    const body = JSON.parse(String(calledInit?.body)) as {
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      systemInstruction: { parts: Array<{ text: string }> };
    };
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'hello' }] }]);
    expect(body.systemInstruction.parts[0].text).toContain('LaTeX');

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    await callGeminiApi({
      apiKey: 'k2',
      model: 'gemini-2.5-pro',
      baseUrl: 'https://proxy.example.com///',
      messages: [{ role: 'user', text: 'hi' }],
    });
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://proxy.example.com/v1beta/models/gemini-2.5-pro:generateContent?key=k2',
    );
  });

  it('throws clear Chinese errors on missing key and HTTP errors', async () => {
    await expect(
      callGeminiApi({ apiKey: '   ', messages: [{ role: 'user', text: 'hi' }] }),
    ).rejects.toThrow('请先配置 Gemini API Key');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'API key not valid' } }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await expect(
      callGeminiApi({ apiKey: 'bad', messages: [{ role: 'user', text: 'hi' }] }),
    ).rejects.toThrow('Gemini API Key 无效或无访问权限 (403)');
  });
});
