import { describe, expect, it } from 'vitest';
import {
  BUILTIN_CONFUSION_PAIRS,
  createSampleConfusionPair,
  extractSearchTerms,
  findQuestionsForConfusionPair,
  findQuestionsForConfusionPairs,
  matchConfusionPairsForQuestion,
  MISTAKE_REASON_LIST,
  MISTAKE_REASON_MAP,
  sanitizeConfusionPairs,
} from '../src/lib/mistakeInsights';
import type { Question } from '../src/types';

describe('mistakeInsights', () => {
  it('defines four distinct mistake causes with metadata', () => {
    expect(MISTAKE_REASON_LIST.map((r) => r.id)).toEqual([
      'concept',
      'memory',
      'careless',
      'trap',
    ]);
    expect(MISTAKE_REASON_MAP.concept.label).toBe('概念混淆');
    expect(MISTAKE_REASON_MAP.trap.label).toBe('干扰陷阱');
  });

  it('creates valid sample confusion pair and sanitizes untrusted arrays', () => {
    const sample = createSampleConfusionPair();
    expect(sample.termA).toContain('人格');
    expect(sample.termB).toContain('人格特征');
    expect(sample.diffSummary.length).toBeGreaterThan(10);

    const cleaned = sanitizeConfusionPairs([
      null,
      { termA: '  ', termB: 'B' },
      {
        id: 'p1',
        termA: ' 应激 ',
        termB: ' 应激源 ',
        diffSummary: ' 过程 vs 刺激 ',
        questionIds: ['q1', 'q1', '', 42],
        createdAt: 1234,
      },
    ]);
    expect(cleaned).toEqual([
      {
        id: 'p1',
        termA: '应激',
        termB: '应激源',
        diffSummary: '过程 vs 刺激',
        questionIds: ['q1'],
        createdAt: 1234,
      },
    ]);
  });

  it('auto-recommends built-in and user-saved confusable concept cards for questions', () => {
    expect(BUILTIN_CONFUSION_PAIRS.length).toBeGreaterThanOrEqual(12);

    const question = {
      id: 'q_pers',
      stem: '以下关于人格和人格特征的说法正确的是？',
      options: [{ key: 'A', text: '人格特征是稳定维度' }],
      explanation: '区分人格与人格特征。',
      tags: ['心理学基础'],
    };

    const builtInHits = matchConfusionPairsForQuestion(question, [], 2);
    expect(builtInHits.length).toBeGreaterThanOrEqual(1);
    expect(builtInHits[0].isUserSaved).toBe(false);
    expect(builtInHits[0].pair.termA).toContain('人格');

    const userSaved = [
      {
        id: 'u1',
        termA: '人格（Personality）',
        termB: '人格特征（Traits）',
        diffSummary: '自定义区分笔记',
        questionIds: ['q_pers'],
        createdAt: 1,
      },
    ];
    const userHits = matchConfusionPairsForQuestion(question, userSaved, 2);
    expect(userHits[0].isUserSaved).toBe(true);
    expect(userHits[0].pair.id).toBe('u1');
    // Built-in duplicate should not also appear
    expect(userHits.filter((h) => h.pair.termA.includes('人格'))).toHaveLength(1);
  });

  it('finds and deduplicates questions matching saved or split confusable concept pairs', () => {
    expect(extractSearchTerms('正强化 / 负强化（Reinforcement）')).toEqual([
      '正强化',
      '负强化',
    ]);

    const bank: Question[] = [
      {
        id: 'q1',
        type: 'single',
        subject: '医学心理学',
        chapter: '学习理论',
        tags: [],
        difficulty: 'easy',
        stem: '撤除厌恶刺激以增加行为频率属于？',
        options: [{ key: 'A', text: '负强化' }],
        answer: ['A'],
        explanation: '',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'q2',
        type: 'single',
        subject: '医学心理学',
        chapter: '人格',
        tags: [],
        difficulty: 'medium',
        stem: '以下哪项体现了惩罚与消退的区别？',
        options: [{ key: 'A', text: '减少行为' }],
        answer: ['A'],
        explanation: '',
        createdAt: 2,
        updatedAt: 2,
      },
      {
        id: 'q3',
        type: 'single',
        subject: '算法',
        chapter: '查找',
        tags: [],
        difficulty: 'easy',
        stem: '无关题目',
        options: [{ key: 'A', text: '无关' }],
        answer: ['A'],
        explanation: '',
        createdAt: 3,
        updatedAt: 3,
      },
    ];

    const pairA = {
      id: 'p_reinf',
      termA: '正强化 / 负强化',
      termB: '惩罚（Punishment）',
      questionIds: [],
    };
    const pairB = {
      id: 'p_manual',
      termA: '特殊词甲',
      termB: '特殊词乙',
      questionIds: ['q1', 'q3'],
    };

    const matchedA = findQuestionsForConfusionPair(pairA, bank);
    expect(matchedA.map((q) => q.id)).toEqual(['q1', 'q2']);

    const summary = findQuestionsForConfusionPairs([pairA, pairB], bank);
    expect(summary.perPairCount.p_reinf).toBe(2);
    expect(summary.perPairCount.p_manual).toBe(2);
    expect(summary.questionIds.sort()).toEqual(['q1', 'q2', 'q3']);
  });
});
