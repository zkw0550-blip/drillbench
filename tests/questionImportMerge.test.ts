import { describe, expect, it } from 'vitest';
import type { Question } from '../src/types';
import { planQuestionImport, type IncomingQuestion } from '../src/lib/questionImportMerge';

function makeExisting(overrides: Partial<Question> = {}): Question {
  return {
    id: 'old_1',
    type: 'single',
    stem: '世界上第一个心理学实验室建立于（ ）',
    options: [
      { key: 'A', text: '1789年' },
      { key: 'B', text: '1869年' },
      { key: 'C', text: '1879年' },
      { key: 'D', text: '1897年' },
    ],
    answer: ['B'],
    explanation: '',
    subject: '医学心理学',
    chapter: '第一章 绪论',
    tags: ['绪论'],
    difficulty: 'medium',
    source: 'old.json',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeIncoming(overrides: Partial<IncomingQuestion> = {}): IncomingQuestion {
  return {
    type: 'single',
    stem: '世界上第一个心理学实验室建立于（ ）',
    options: [
      { key: 'A', text: '1789年' },
      { key: 'B', text: '1869年' },
      { key: 'C', text: '1879年' },
      { key: 'D', text: '1897年' },
    ],
    answer: ['C'],
    explanation: '【教材P21】冯特于1879年在莱比锡大学建立第一个心理学实验室。',
    subject: '医学心理学',
    chapter: '第一章 绪论',
    tags: ['绪论', '重点'],
    difficulty: 'easy',
    source: 'new.json',
    ...overrides,
  };
}

describe('planQuestionImport', () => {
  it('updates matching questions in place while preserving id and createdAt', () => {
    const existing = [makeExisting()];
    const incoming = [makeIncoming()];
    const plan = planQuestionImport(existing, incoming, 'update', 5000);

    expect(plan.added).toBe(0);
    expect(plan.updated).toBe(1);
    expect(plan.skipped).toBe(0);
    expect(plan.toUpdate[0].id).toBe('old_1');
    expect(plan.toUpdate[0].createdAt).toBe(1000);
    expect(plan.toUpdate[0].updatedAt).toBe(5000);
    expect(plan.toUpdate[0].answer).toEqual(['C']);
    expect(plan.toUpdate[0].explanation).toContain('1879年');
    expect(plan.toUpdate[0].tags).toEqual(['绪论', '重点']);
  });

  it('keeps existing explanation when incoming explanation is empty', () => {
    const existing = [makeExisting({ explanation: '旧解析保留' })];
    const incoming = [makeIncoming({ explanation: '   ' })];
    const plan = planQuestionImport(existing, incoming, 'update', 5000);

    expect(plan.toUpdate[0].explanation).toBe('旧解析保留');
  });

  it('does not collide distinct questions sharing the same stem with different options', () => {
    const existing = [
      makeExisting({
        id: 'when_q',
        options: [
          { key: 'A', text: '1789年' },
          { key: 'B', text: '1879年' },
          { key: 'C', text: '1905年' },
          { key: 'D', text: '1917年' },
        ],
        answer: ['B'],
      }),
    ];
    const incoming = [
      makeIncoming({
        options: [
          { key: 'A', text: '莱比锡大学' },
          { key: 'B', text: '剑桥大学' },
          { key: 'C', text: '牛津大学' },
          { key: 'D', text: '哈佛大学' },
        ],
        answer: ['A'],
        explanation: '地点是德国莱比锡大学。',
      }),
    ];

    const updatePlan = planQuestionImport(existing, incoming, 'update', 5000);
    expect(updatePlan.updated).toBe(0);
    expect(updatePlan.added).toBe(1);

    const skipPlan = planQuestionImport(existing, incoming, 'skip', 5000);
    expect(skipPlan.skipped).toBe(0);
    expect(skipPlan.added).toBe(1);
  });

  it('matches unique stem fallback when option text has minor edits', () => {
    const existing = [
      makeExisting({
        id: 'minor_opt',
        stem: '关于注意的特征，正确的是（ ）',
        options: [
          { key: 'A', text: '指向性与集中性' },
          { key: 'B', text: '指向性与稳定性' },
          { key: 'C', text: '广度与分配' },
          { key: 'D', text: '稳定性与转移' },
        ],
        answer: ['B'],
      }),
    ];
    const incoming = [
      makeIncoming({
        stem: '关于注意的特征，正确的是（ ）',
        options: [
          { key: 'A', text: '指向性和集中性' }, // minor wording change
          { key: 'B', text: '指向性与稳定性' },
          { key: 'C', text: '广度与分配' },
          { key: 'D', text: '稳定性与转移' },
        ],
        answer: ['A'],
        explanation: '【教材P39】指向性和集中性是注意的基本特征。',
      }),
    ];

    const plan = planQuestionImport(existing, incoming, 'update', 5000);
    expect(plan.updated).toBe(1);
    expect(plan.added).toBe(0);
    expect(plan.toUpdate[0].id).toBe('minor_opt');
    expect(plan.toUpdate[0].answer).toEqual(['A']);
  });

  it('skips duplicates in skip mode and inserts all in append mode', () => {
    const existing = [makeExisting()];
    const incoming = [
      makeIncoming(),
      makeIncoming({ stem: '全新的一道医学心理学题目（ ）', answer: ['A'] }),
    ];

    const skipPlan = planQuestionImport(existing, incoming, 'skip', 5000);
    expect(skipPlan.added).toBe(1);
    expect(skipPlan.updated).toBe(0);
    expect(skipPlan.skipped).toBe(1);

    const appendPlan = planQuestionImport(existing, incoming, 'append', 5000);
    expect(appendPlan.added).toBe(2);
    expect(appendPlan.updated).toBe(0);
    expect(appendPlan.skipped).toBe(0);
    expect(appendPlan.toInsert[0].id).not.toBe('old_1');
  });

  it('skips intra-batch exact duplicates in update and skip modes', () => {
    const incoming = [makeIncoming(), makeIncoming()];
    const plan = planQuestionImport([], incoming, 'update', 5000);
    expect(plan.added).toBe(1);
    expect(plan.updated).toBe(0);
    expect(plan.skipped).toBe(1);
  });

  it('detects extra old questions in same subject and prunes only when enabled', () => {
    const existing = [
      makeExisting({ id: 'keep_1', subject: '医学心理学', stem: '保留题目一（ ）' }),
      makeExisting({ id: 'extra_1', subject: '医学心理学', stem: '旧版多余题目二（ ）' }),
      makeExisting({ id: 'other_subj', subject: '外科学', stem: '其他学科保留题目（ ）' }),
    ];
    const incoming = [
      makeIncoming({ subject: '医学心理学', stem: '保留题目一（ ）', answer: ['C'] }),
      makeIncoming({ subject: '医学心理学', stem: '新版新增题目三（ ）', answer: ['A'] }),
    ];

    const preview = planQuestionImport(existing, incoming, 'update', { now: 5000 });
    expect(preview.affectedSubjects).toEqual(['医学心理学']);
    expect(preview.missingInSameSubject.map((q) => q.id)).toEqual(['extra_1']);
    expect(preview.toDeleteIds).toEqual([]);
    expect(preview.deleted).toBe(0);

    const pruned = planQuestionImport(existing, incoming, 'update', {
      now: 5000,
      pruneMissingInSameSubject: true,
    });
    expect(pruned.updated).toBe(1);
    expect(pruned.toUpdate[0].id).toBe('keep_1');
    expect(pruned.added).toBe(1);
    expect(pruned.toDeleteIds).toEqual(['extra_1']);
    expect(pruned.deleted).toBe(1);
  });

  it('prefers matching same-subject question when identical stem exists across subjects', () => {
    const existing = [
      makeExisting({ id: 'other_1', subject: '外科学', stem: '重名题干（ ）' }),
      makeExisting({ id: 'same_1', subject: '医学心理学', stem: '重名题干（ ）' }),
    ];
    const incoming = [makeIncoming({ subject: '医学心理学', stem: '重名题干（ ）' })];

    const plan = planQuestionImport(existing, incoming, 'update', {
      now: 5000,
      pruneMissingInSameSubject: true,
    });
    expect(plan.toUpdate[0].id).toBe('same_1');
    expect(plan.missingInSameSubject).toEqual([]);
    expect(plan.toDeleteIds).toEqual([]);
  });

  it('allows skip mode with pruning and disables pruning in append mode', () => {
    const existing = [
      makeExisting({ id: 'keep_1', subject: '医学心理学', stem: '相同题干（ ）' }),
      makeExisting({ id: 'extra_1', subject: '医学心理学', stem: '多余旧题（ ）' }),
    ];
    const incoming = [makeIncoming({ subject: '医学心理学', stem: '相同题干（ ）' })];

    const skipPlan = planQuestionImport(existing, incoming, 'skip', {
      now: 5000,
      pruneMissingInSameSubject: true,
    });
    expect(skipPlan.added).toBe(0);
    expect(skipPlan.updated).toBe(0);
    expect(skipPlan.skipped).toBe(1);
    expect(skipPlan.toDeleteIds).toEqual(['extra_1']);

    const appendPlan = planQuestionImport(existing, incoming, 'append', {
      now: 5000,
      pruneMissingInSameSubject: true,
    });
    expect(appendPlan.missingInSameSubject).toEqual([]);
    expect(appendPlan.toDeleteIds).toEqual([]);
  });
});
