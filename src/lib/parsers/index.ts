import type { ParsedQuestionDraft } from '../../types';
import { parseQuestionsFromText, type TextParseOptions } from './textQuestionParser';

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
    const { extractTextFromPdf } = await import('./pdfParser');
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
    const { parseExcelBuffer } = await import('./structuredParser');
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
    const { parseJsonQuestions } = await import('./structuredParser');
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
    const { parseCsvQuestions } = await import('./structuredParser');
    const drafts = parseCsvQuestions(text, effectiveOptions);
    return {
      fileName,
      extension,
      drafts,
      rawText: text,
      supportsRawReparse: false,
    };
  }

  if (extension === 'md') {
    const { parseMarkdownQuestions } = await import('./structuredParser');
    const drafts = parseMarkdownQuestions(text, effectiveOptions);
    return {
      fileName,
      extension,
      drafts,
      rawText: text,
      supportsRawReparse: true,
    };
  }

  const drafts = parseQuestionsFromText(text, effectiveOptions);
  return {
    fileName,
    extension,
    drafts,
    rawText: text,
    supportsRawReparse: true,
  };
}

export { parseQuestionsFromText };
export type { TextParseOptions };
