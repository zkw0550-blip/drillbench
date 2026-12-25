/**
 * Helpers for extracting and normalizing textbook page references (e.g. "见教材 P.35、P.51").
 */

const TEXTBOOK_EXPLANATION_RE =
  /(?:【\s*)?(?:第\s*\d+\s*版\s*)?(?:见)?教材\s*P\.?\s*([0-9]+(?:\s*[-–~、,，/]\s*P?\.?\s*[0-9]+)*)(?:\s*】)?/i;

const LEADING_TEXTBOOK_TAG_RE =
  /^\s*【\s*(?:第\s*\d+\s*版\s*)?教材\s*P\.?\s*[0-9]+(?:\s*[-–~、,，/]\s*P?\.?\s*[0-9]+)*\s*】\s*/i;

function normalizePageList(raw: string): string {
  return raw
    .replace(/\s+/g, '')
    .replace(/P\.?/gi, '')
    .replace(/[–~]/g, '-')
    .replace(/[,，]/g, '、');
}

export function extractTextbookRef(q: {
  textbookRef?: string;
  explanation?: string;
}): string | null {
  const explicit = q.textbookRef?.trim();
  if (explicit) {
    if (explicit.startsWith('见教材') || explicit.startsWith('第')) {
      return explicit;
    }
    const clean = explicit.replace(/^教材\s*/i, '').trim();
    if (/^P\.?\s*\d/i.test(clean)) {
      return `见教材 P.${normalizePageList(clean)}`;
    }
    if (/^\d/.test(clean)) {
      return `见教材 P.${normalizePageList(clean)}`;
    }
    return `见教材 ${clean}`;
  }

  const explanation = q.explanation?.trim();
  if (!explanation) return null;
  const match = explanation.match(TEXTBOOK_EXPLANATION_RE);
  if (!match || !match[1]) return null;
  const pages = normalizePageList(match[1]);
  if (!pages) return null;
  return `见教材 P.${pages}`;
}

export function stripLeadingTextbookTag(explanation: string): string {
  if (!explanation) return '';
  return explanation.replace(LEADING_TEXTBOOK_TAG_RE, '').trim();
}
