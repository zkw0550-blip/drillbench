import { describe, expect, it } from 'vitest';
import type { DailyActivity, Question, QuestionProgress } from '../src/types';
import {
  buildArchiveSectors,
  buildMatrixBreakdown,
  buildRecentArchiveMatrix,
  buildThirtyDayBars,
  computeMobiusArcIntensity,
  formatStudyHours,
  getChaptersForScope,
  MOBIUS_SECTOR_ANGLES,
} from '../src/lib/rhineArchive';

function makeQuestion(id: string, overrides: Partial<Question> = {}): Question {
  return {
    id,
    type: 'single',
    stem: `Question ${id}`,
    options: [
      { key: 'A', text: 'opt A' },
      { key: 'B', text: 'opt B' },
    ],
    answer: ['A'],
    explanation: '',
    subject: '医学心理学',
    chapter: '第1章 绪论',
    tags: [],
    difficulty: 'medium',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeProgress(
  questionId: string,
  overrides: Partial<QuestionProgress> = {},
): QuestionProgress {
  return {
    questionId,
    attempts: 0,
    correctCount: 0,
    wrongCount: 0,
    consecutiveCorrect: 0,
    inWrongBook: false,
    bookmarked: false,
    note: '',
    ...overrides,
  };
}

describe('rhineArchive', () => {
  describe('buildArchiveSectors', () => {
    it('sorts Chinese chapters in natural numeric order (第2章 before 第10章) and assigns SEC labels', () => {
      const questions = [
        makeQuestion('q10', { chapter: '第10章 心理治疗' }),
        makeQuestion('q2', { chapter: '第2章 心理学基础' }),
        makeQuestion('q1', { chapter: '第1章 绪论' }),
        makeQuestion('q11', { chapter: '第11章 心理咨询' }),
      ];
      const sectors = buildArchiveSectors(questions, {}, 'all', 6);
      expect(sectors.map((s) => s.title)).toEqual([
        '第1章 绪论',
        '第2章 心理学基础',
        '第10章 心理治疗',
        '第11章 心理咨询',
      ]);
      expect(sectors.map((s) => s.code)).toEqual(['SEC.01', 'SEC.02', 'SEC.03', 'SEC.04']);
      expect(sectors.map((s) => s.indexLabel)).toEqual(['01', '02', '03', '04']);
    });

    it('filters incomplete sectors and orders by wrongBookCount desc then accuracy asc', () => {
      const questions = [
        makeQuestion('q1', { chapter: '第1章' }),
        makeQuestion('q2', { chapter: '第2章' }),
        makeQuestion('q3', { chapter: '第3章' }),
      ];
      const progress: Record<string, QuestionProgress> = {
        q1: makeProgress('q1', { attempts: 1, correctCount: 1, lastResult: 'correct', inWrongBook: false }),
        q2: makeProgress('q2', { attempts: 2, correctCount: 1, wrongCount: 1, lastResult: 'wrong', inWrongBook: true }),
        q3: makeProgress('q3', { attempts: 2, correctCount: 0, wrongCount: 2, lastResult: 'wrong', inWrongBook: true }),
      };
      const all = buildArchiveSectors(questions, progress, 'all', 6);
      expect(all[0].completed).toBe(true);
      expect(all[1].completed).toBe(false);

      const incomplete = buildArchiveSectors(questions, progress, 'incomplete', 6);
      expect(incomplete.map((s) => s.title)).toEqual(['第3章', '第2章']);
    });

    it('falls back to subject and tag grouping when chapters are missing or single', () => {
      const subjectQs = [
        makeQuestion('s1', { chapter: '', subject: '科目B' }),
        makeQuestion('s2', { chapter: '', subject: '科目A' }),
      ];
      const subjectSectors = buildArchiveSectors(subjectQs, {}, 'all', 6);
      expect(subjectSectors.every((s) => s.kind === 'subject')).toBe(true);
      expect(subjectSectors.map((s) => s.title)).toEqual(['科目A', '科目B']);

      const tagQs = [
        makeQuestion('t1', { chapter: '', subject: '单科', tags: ['人格'] }),
        makeQuestion('t2', { chapter: '', subject: '单科', tags: ['应激'] }),
      ];
      const tagSectors = buildArchiveSectors(tagQs, {}, 'all', 6);
      expect(tagSectors.every((s) => s.kind === 'tag')).toBe(true);
      expect(tagSectors.map((s) => s.title)).toEqual(['人格', '应激']);
    });
  });

  describe('buildRecentArchiveMatrix & buildThirtyDayBars', () => {
    const today = new Date(2026, 11, 25); // 2026-12-25
    const logs: Record<string, DailyActivity> = {
      '2026-12-25': { date: '2026-12-25', attempts: 25, correct: 20, studySeconds: 900 },
      '2026-12-24': { date: '2026-12-24', attempts: 8, correct: 6, studySeconds: 240 },
    };

    it('builds exact 5-day archive rows with goalMet and active flags', () => {
      const rows = buildRecentArchiveMatrix(logs, 20, 5, today);
      expect(rows).toHaveLength(5);
      expect(rows[0]).toMatchObject({
        date: '2026-12-25',
        shortDate: '12/25',
        attempts: 25,
        accuracy: 80,
        goalMet: true,
        active: true,
      });
      expect(rows[1]).toMatchObject({
        date: '2026-12-24',
        shortDate: '12/24',
        attempts: 8,
        accuracy: 75,
        goalMet: false,
        active: true,
      });
      expect(rows[2]).toMatchObject({
        date: '2026-12-23',
        attempts: 0,
        active: false,
        goalMet: false,
      });
    });

    it('builds exact 30-day bars ending today with zero-filled gaps', () => {
      const bars = buildThirtyDayBars(logs, today);
      expect(bars).toHaveLength(30);
      expect(bars[29]).toMatchObject({
        date: '2026-12-25',
        attempts: 25,
        minutes: 15,
        accuracy: 80,
      });
      expect(bars[0].attempts).toBe(0);
      expect(bars[0].accuracy).toBeNull();
    });
  });

  describe('formatStudyHours', () => {
    it('formats seconds under 1 hour as minutes and >= 1 hour as hours', () => {
      expect(formatStudyHours(900)).toEqual({
        value: '15.0',
        unit: 'm',
        breakdown: '0 小时 15 分钟',
      });
      expect(formatStudyHours(5400)).toEqual({
        value: '1.50',
        unit: 'h',
        breakdown: '1 小时 30 分钟',
      });
      expect(formatStudyHours(90000)).toEqual({
        value: '25.00',
        unit: 'h',
        breakdown: '1 天 01 小时 00 分钟',
      });
    });
  });

  describe('buildMatrixBreakdown', () => {
    const questions = [
      makeQuestion('q1', { chapter: '第1章', type: 'single', difficulty: 'easy' }),
      makeQuestion('q2', { chapter: '第1章', type: 'multiple', difficulty: 'medium' }),
      makeQuestion('q3', { chapter: '第2章', type: 'boolean', difficulty: 'hard' }),
      makeQuestion('q4', { chapter: '第3章', type: 'single', difficulty: 'medium' }),
    ];
    const progress: Record<string, QuestionProgress> = {
      q1: makeProgress('q1', { attempts: 1, correctCount: 1, lastResult: 'correct' }),
      q2: makeProgress('q2', { attempts: 2, correctCount: 1, wrongCount: 1, lastResult: 'wrong', inWrongBook: true }),
      q3: makeProgress('q3', { attempts: 1, correctCount: 0, wrongCount: 1, lastResult: 'wrong', inWrongBook: true }),
    };

    it('groups by chapter with accurate totals and mastery', () => {
      const res = buildMatrixBreakdown(questions, progress, 'chapter');
      expect(res.total).toBe(4);
      expect(res.mastered).toBe(1);
      expect(res.wrongTotal).toBe(2);
      expect(res.slices[0]).toMatchObject({ label: '第1章', count: 2, pct: 50, mastered: 1, wrongCount: 1 });
    });

    it('groups by difficulty and question type', () => {
      const diff = buildMatrixBreakdown(questions, progress, 'difficulty');
      expect(diff.slices.map((s) => ({ label: s.label, count: s.count }))).toEqual([
        { label: '简单', count: 1 },
        { label: '中等', count: 2 },
        { label: '困难', count: 1 },
      ]);

      const typ = buildMatrixBreakdown(questions, progress, 'type');
      expect(typ.slices.map((s) => ({ label: s.label, count: s.count }))).toEqual([
        { label: '单选题', count: 2 },
        { label: '多选题', count: 1 },
        { label: '判断题', count: 1 },
      ]);
    });

    it('filters wrong-book items when mode is wrong and returns empty when none exist', () => {
      const wrong = buildMatrixBreakdown(questions, progress, 'wrong');
      expect(wrong.total).toBe(2);
      expect(wrong.wrongTotal).toBe(2);
      expect(wrong.slices.map((s) => s.label)).toEqual(['第1章', '第2章']);

      const none = buildMatrixBreakdown(questions, {}, 'wrong');
      expect(none.total).toBe(0);
      expect(none.slices).toEqual([]);
    });
  });

  describe('computeMobiusArcIntensity', () => {
    it('peaks at 1.0 on each sector center, returns 0 out of range, and wraps around 2π', () => {
      MOBIUS_SECTOR_ANGLES.forEach((angle, idx) => {
        expect(computeMobiusArcIntensity(angle, idx)).toBeCloseTo(1, 5);
      });
      expect(computeMobiusArcIntensity(MOBIUS_SECTOR_ANGLES[0], -1)).toBe(0);
      expect(computeMobiusArcIntensity(MOBIUS_SECTOR_ANGLES[0], 6)).toBe(0);
      // Opposite wing should have zero intensity
      expect(computeMobiusArcIntensity(MOBIUS_SECTOR_ANGLES[3], 0)).toBe(0);
      expect(computeMobiusArcIntensity(MOBIUS_SECTOR_ANGLES[5], 1)).toBe(0);
      // Wrap-around across 0 / 2π
      expect(computeMobiusArcIntensity(Math.PI * 2 + MOBIUS_SECTOR_ANGLES[5], 5)).toBeCloseTo(1, 5);
      expect(computeMobiusArcIntensity(-Math.PI * 2 + MOBIUS_SECTOR_ANGLES[0], 0)).toBeCloseTo(1, 5);
    });
  });

  describe('all-units and multi-subject helpers', () => {
    it('returns all chapters when maxCount is 0 and sorts Chinese numerals naturally', () => {
      const qs = Array.from({ length: 10 }, (_, idx) =>
        makeQuestion(`u${idx + 1}`, { chapter: `第${idx + 1}章 单元${idx + 1}` }),
      ).reverse();
      const sectors = buildArchiveSectors(qs, {}, 'all', 0);
      expect(sectors).toHaveLength(10);
      expect(sectors[0].title).toBe('第1章 单元1');
      expect(sectors[9].title).toBe('第10章 单元10');
    });

    it('disambiguates identical chapter titles across different subjects', () => {
      const qs = [
        makeQuestion('r1', { subject: '内科学-呼吸系统', chapter: '第一章 总论' }),
        makeQuestion('e1', { subject: '内科学-内分泌系统', chapter: '第一章 总论' }),
        makeQuestion('r2', { subject: '内科学-呼吸系统', chapter: '第二章 哮喘' }),
      ];
      const sectors = buildArchiveSectors(qs, {}, 'all', 0);
      expect(sectors.map((s) => s.title)).toContain('内科学-呼吸系统 · 第一章 总论');
      expect(sectors.map((s) => s.title)).toContain('内科学-内分泌系统 · 第一章 总论');
      expect(sectors.map((s) => s.title)).toContain('第二章 哮喘');
    });

    it('getChaptersForScope filters by subject, tracks unattempted, and sorts naturally', () => {
      const qs = [
        makeQuestion('a1', { subject: '外科', chapter: '第十章 乙' }),
        makeQuestion('a2', { subject: '外科', chapter: '第二章 甲' }),
        makeQuestion('a3', { subject: '外科', chapter: '第二章 甲' }),
        makeQuestion('b1', { subject: '内科', chapter: '第一章 丙' }),
      ];
      const prog: Record<string, QuestionProgress> = {
        a2: makeProgress('a2', { attempts: 1, correctCount: 1, lastResult: 'correct' }),
      };
      const surf = getChaptersForScope(qs, prog, '外科');
      expect(surf).toEqual([
        { chapter: '第二章 甲', count: 2, unattempted: 1 },
        { chapter: '第十章 乙', count: 1, unattempted: 1 },
      ]);
    });
  });
});
