import { describe, expect, it } from 'vitest';
import { parseQuestionsFromText } from '../src/lib/parsers/textQuestionParser';

describe('parseQuestionsFromText', () => {
  it('parses sections, inline multi-column options, stem-embedded answers, and boolean questions', () => {
    const sample = `
第 1 页 共 3 页
一、单项选择题
1. 下列排序算法中，平均时间复杂度为 O(n log n) 的是（ B ）。
A. 冒泡排序    B. 快速排序    C. 插入排序    D. 选择排序
解析：快排平均为 O(n log n)。

二、多项选择题
2. 以下属于 HTTP 请求方法的有？
A、GET   B、POST
C、PUT   D、SELECT
答案：ABC
【知识点】HTTP,Web基础
【难度】简单

三、判断题
3. 栈是先进先出的线性表。（ × ）
解析：栈遵循后进先出（LIFO）原则。
- 2 -
`;

    const drafts = parseQuestionsFromText(sample);
    expect(drafts).toHaveLength(3);

    expect(drafts[0].type).toBe('single');
    expect(drafts[0].answer).toEqual(['B']);
    expect(drafts[0].stem).not.toContain('（ B ）');
    expect(drafts[0].options).toHaveLength(4);
    expect(drafts[0].options[1].text).toBe('快速排序');
    expect(drafts[0].explanation).toContain('快排平均');
    expect(drafts[0].warnings).toEqual([]);

    expect(drafts[1].type).toBe('multiple');
    expect(drafts[1].answer).toEqual(['A', 'B', 'C']);
    expect(drafts[1].options).toHaveLength(4);
    expect(drafts[1].tags).toEqual(['HTTP', 'Web基础']);
    expect(drafts[1].difficulty).toBe('easy');

    expect(drafts[2].type).toBe('boolean');
    expect(drafts[2].answer).toEqual(['B']);
    expect(drafts[2].options).toEqual([
      { key: 'A', text: '正确' },
      { key: 'B', text: '错误' },
    ]);
    expect(drafts[2].warnings).toEqual([]);
  });

  it('backfills compact and ranged end-of-document answer keys', () => {
    const sample = `
1. 第一题题干内容是什么？
A. 甲   B. 乙   C. 丙   D. 丁

2. 第二题题干内容是什么？
A. 一   B. 二   C. 三   D. 四

3. 第三题是判断题。

4. 第四题多选题。
A. X   B. Y   C. Z

参考答案
1.A  2.C  3.√  4.AC
`;
    const drafts = parseQuestionsFromText(sample);
    expect(drafts).toHaveLength(4);
    expect(drafts[0].answer).toEqual(['A']);
    expect(drafts[1].answer).toEqual(['C']);
    expect(drafts[2].type).toBe('boolean');
    expect(drafts[2].answer).toEqual(['A']);
    expect(drafts[3].type).toBe('multiple');
    expect(drafts[3].answer).toEqual(['A', 'C']);
  });

  it('supports ranged answer keys like 1-5 ABCDA and detailed blocks', () => {
    const rangedSample = `
1. Q1
A. 1  B. 2  C. 3  D. 4
2. Q2
A. 1  B. 2  C. 3  D. 4
3. Q3
A. 1  B. 2  C. 3  D. 4
4. Q4
A. 1  B. 2  C. 3  D. 4
5. Q5
A. 1  B. 2  C. 3  D. 4

参考答案
1-5: ABCDA
`;
    const ranged = parseQuestionsFromText(rangedSample);
    expect(ranged.map((d) => d.answer[0])).toEqual(['A', 'B', 'C', 'D', 'A']);

    const detailedSample = `
1. 某题目？
A. 选项一  B. 选项二  C. 选项三
2. 第二题？
A. X  B. Y  C. Z

答案与解析
1.【答案】B【解析】这里是详细解析一。
2. 答案：AC 解析：这里是解析二。
`;
    const detailed = parseQuestionsFromText(detailedSample);
    expect(detailed[0].answer).toEqual(['B']);
    expect(detailed[0].explanation).toBe('这里是详细解析一。');
    expect(detailed[1].answer).toEqual(['A', 'C']);
    expect(detailed[1].type).toBe('multiple');
    expect(detailed[1].explanation).toBe('这里是解析二。');
  });

  it('flags warnings for missing answers and invalid option keys', () => {
    const broken = `
1. 这道题没有写答案
A. 选项一
B. 选项二

2. 这道题答案越界了
A. 选项一
B. 选项二
答案：D
`;
    const drafts = parseQuestionsFromText(broken);
    expect(drafts[0].warnings).toContain('未识别到答案');
    expect(drafts[1].warnings.some((w) => w.includes('不在选项列表中'))).toBe(true);
  });
});
