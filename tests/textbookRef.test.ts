import { describe, expect, it } from 'vitest';
import { extractTextbookRef, stripLeadingTextbookTag } from '../src/lib/textbookRef';

describe('textbookRef', () => {
  it('extracts and normalizes textbook page citations from explanations', () => {
    expect(extractTextbookRef({ explanation: '【教材P35、P51】心理现象包括心理过程和人格。' })).toBe(
      '见教材 P.35、51',
    );
    expect(extractTextbookRef({ explanation: '【教材P52-53,P128】艾森克理论。' })).toBe(
      '见教材 P.52-53、128',
    );
    expect(extractTextbookRef({ explanation: '依据第8版教材 P.143 说明。' })).toBe(
      '见教材 P.143',
    );
    expect(extractTextbookRef({ explanation: '没有页码的普通解析。' })).toBeNull();
  });

  it('prefers explicit textbookRef field over explanation extraction', () => {
    expect(
      extractTextbookRef({ textbookRef: 'P.160', explanation: '【教材P1】旧注释' }),
    ).toBe('见教材 P.160');
    expect(
      extractTextbookRef({ textbookRef: '194', explanation: '' }),
    ).toBe('见教材 P.194');
    expect(
      extractTextbookRef({ textbookRef: '见教材 P.12-13', explanation: '' }),
    ).toBe('见教材 P.12-13');
  });

  it('strips leading 【教材Pxx】 tag only for clean display alongside badge', () => {
    expect(stripLeadingTextbookTag('【教材P35、P51】心理现象包括心理过程和人格。')).toBe(
      '心理现象包括心理过程和人格。',
    );
    expect(stripLeadingTextbookTag('普通解析 【教材P35】 保持原样。')).toBe(
      '普通解析 【教材P35】 保持原样。',
    );
  });
});
