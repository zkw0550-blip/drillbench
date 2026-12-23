import type { ParsedQuestionDraft } from '../../types';
import { extractTextFromPdf } from './pdfParser';
import { parseQuestionsFromText, type TextParseOptions } from './textQuestionParser';
import {
  parseCsvQuestions,
  parseExcelBuffer,
  parseJsonQuestions,
  parseMarkdownQuestions,
} from './structuredParser';

export interface UnifiedImportResult {
  fileName: string;
  extension: string;
  drafts: ParsedQuestionDraft[];
  rawText?: string;
  pageCount?: number;
  isLikelyScanned?: boolean;
  supportsRawReparse: boolean;
}

export async function parseQuestionFile(
  file: File,
  options: TextParseOptions = {},
  onProgress?: (current: number, total: number) => void,
): Promise<UnifiedImportResult> {
  const fileName = file.name;
  const dotIdx = fileName.lastIndexOf('.');
  const extension = dotIdx >= 0 ? fileName.slice(dotIdx + 1).toLowerCase() : '';
  const baseName = dotIdx >= 0 ? fileName.slice(0, dotIdx) : fileName;

  const effectiveOptions: TextParseOptions = {
    ...options,
    defaultSubject: options.defaultSubject?.trim() || baseName || '导入题库',
  };

  if (extension === 'pdf') {
    const pdfRes = await extractTextFromPdf(file, onProgress);
    const drafts = parseQuestionsFromText(pdfRes.text, effectiveOptions);
    return {
      fileName,
      extension,
      drafts,
      rawText: pdfRes.text,
      pageCount: pdfRes.pageCount,
      isLikelyScanned: pdfRes.isLikelyScanned,
      supportsRawReparse: true,
    };
  }

  if (extension === 'xlsx' || extension === 'xls') {
    const buf = await file.arrayBuffer();
    const drafts = parseExcelBuffer(buf, effectiveOptions);
    return {
      fileName,
      extension,
      drafts,
      supportsRawReparse: false,
    };
  }

  const text = await file.text();

  if (extension === 'json') {
    const drafts = parseJsonQuestions(text, effectiveOptions);
    return {
      fileName,
      extension,
      drafts,
      rawText: text,
      supportsRawReparse: false,
    };
  }

  if (extension === 'csv') {
    const drafts = parseCsvQuestions(text, effectiveOptions);
    return {
      fileName,
      extension,
      drafts,
      rawText: text,
      supportsRawReparse: false,
    };
  }

  // .md / .txt / fallback text
  const drafts =
    extension === 'md'
      ? parseMarkdownQuestions(text, effectiveOptions)
      : parseQuestionsFromText(text, effectiveOptions);

  return {
    fileName,
    extension,
    drafts,
    rawText: text,
    supportsRawReparse: true,
  };
}

export {
  parseQuestionsFromText,
  extractTextFromPdf,
  parseJsonQuestions,
  parseCsvQuestions,
  parseExcelBuffer,
  parseMarkdownQuestions,
};
export type { TextParseOptions };
