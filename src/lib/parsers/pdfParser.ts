import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  isLikelyScanned: boolean;
}

function reconstructPageLines(items: PositionedTextItem[]): string[] {
  if (items.length === 0) return [];

  // Sort roughly top-to-bottom first so we can cluster by vertical baseline
  const sorted = items.slice().sort((a, b) => {
    if (Math.abs(a.y - b.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{ y: number; items: PositionedTextItem[] }> = [];
  for (const item of sorted) {
    let targetRow = rows.find((r) => Math.abs(r.y - item.y) <= Math.max(3.5, item.height * 0.45));
    if (!targetRow) {
      targetRow = { y: item.y, items: [] };
      rows.push(targetRow);
    }
    targetRow.items.push(item);
  }

  rows.sort((a, b) => b.y - a.y);

  const lines: string[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    let line = '';
    let prevEnd: number | null = null;
    let avgCharWidth = 6;

    for (const seg of row.items) {
      const piece = seg.str;
      if (!piece) continue;

      if (prevEnd !== null) {
        const gap = seg.x - prevEnd;
        if (gap > avgCharWidth * 2.4) {
          // Large horizontal gap: preserve separation for multi-column options (A. xx   B. yy)
          line += '    ';
        } else if (gap > avgCharWidth * 0.45 && !line.endsWith(' ') && !piece.startsWith(' ')) {
          line += ' ';
        }
      }

      line += piece;
      const estimatedWidth = seg.width > 0 ? seg.width : piece.length * avgCharWidth;
      prevEnd = seg.x + estimatedWidth;
      if (seg.width > 0 && piece.trim().length > 0) {
        const charW = seg.width / Math.max(1, piece.trim().length);
        if (charW >= 2 && charW <= 30) {
          avgCharWidth = avgCharWidth * 0.6 + charW * 0.4;
        }
      }
    }

    const cleaned = line.replace(/\s+$/g, '');
    if (cleaned.trim().length > 0) {
      lines.push(cleaned);
    }
  }

  return lines;
}

export async function extractTextFromPdf(
  file: File,
  onProgress?: (current: number, total: number) => void,
): Promise<PdfExtractionResult> {
  const buffer = await file.arrayBuffer();
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    cMapUrl: `${normalizedBase}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${normalizedBase}standard_fonts/`,
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    onProgress?.(pageNum, pageCount);
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items: PositionedTextItem[] = [];

    for (const rawItem of content.items) {
      if ('str' in rawItem && rawItem.str) {
        const t = rawItem.transform;
        items.push({
          str: rawItem.str,
          x: typeof t?.[4] === 'number' ? t[4] : 0,
          y: typeof t?.[5] === 'number' ? t[5] : 0,
          width: typeof rawItem.width === 'number' ? rawItem.width : 0,
          height: typeof rawItem.height === 'number' ? Math.abs(rawItem.height) : 10,
        });
      }
    }

    const lines = reconstructPageLines(items);
    pageTexts.push(lines.join('\n'));
  }

  const fullText = pageTexts.join('\n\n');
  const denseChars = fullText.replace(/\s+/g, '').length;
  const isLikelyScanned = pageCount > 0 && denseChars < pageCount * 15;

  await pdf.destroy();

  return {
    text: fullText,
    pageCount,
    isLikelyScanned,
  };
}
