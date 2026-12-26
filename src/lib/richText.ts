export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function encodeAttr(raw: string): string {
  return escapeHtml(raw).replace(/\n/g, '&#10;');
}

const HEAVY_PATTERN = /```|\$\$|\\\[|\\\(|(?<!\\)\$([^\$\n]+?)(?<!\\)\$/;

export function needsHeavyRichText(input: string): boolean {
  if (!input) return false;
  return HEAVY_PATTERN.test(input);
}

export function formatInlineMarkdownToHtml(textInput: string, placeholders: string[]): string {
  let text = escapeHtml(textInput);

  // Basic inline markdown formatting
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');

  const lines = text.split('\n');
  const out: string[] = [];
  let inList = false;

  for (const line of lines) {
    const bulletMatch = line.match(/^\s*[-•*]\s+(.+)$/);
    if (bulletMatch) {
      if (!inList) {
        out.push('<ul class="db-list">');
        inList = true;
      }
      out.push(`<li>${bulletMatch[1]}</li>`);
      continue;
    }

    if (inList) {
      out.push('</ul>');
      inList = false;
    }

    if (line.trim() === '') {
      out.push('<div class="db-spacer"></div>');
    } else if (/^\u0000DBPH_\d+\u0000$/.test(line.trim())) {
      out.push(line.trim());
    } else {
      out.push(`<p class="db-p">${line}</p>`);
    }
  }
  if (inList) out.push('</ul>');

  let result = out.join('');
  result = result.replace(/\u0000DBPH_(\d+)\u0000/g, (_, idx: string) => placeholders[Number(idx)] ?? '');
  return result;
}

/**
 * Lightweight synchronous renderer with zero KaTeX / Highlight.js bundle cost.
 * Plain text and basic markdown (bold, italic, inline code, lists) render immediately.
 */
export function renderBasicRichText(input: string): string {
  if (!input) return '';
  const placeholders: string[] = [];
  const stash = (html: string): string => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000DBPH_${idx}\u0000`;
  };

  let text = input.replace(/\r\n?/g, '\n');
  text = text.replace(/`([^`\n]+)`/g, (_, code: string) =>
    stash(`<code class="db-inline-code">${escapeHtml(code)}</code>`),
  );

  return formatInlineMarkdownToHtml(text, placeholders);
}

/**
 * Lazily loads KaTeX + Highlight.js only when input actually contains math or fenced code blocks.
 */
export async function renderRichTextAsync(input: string): Promise<string> {
  if (!input) return '';
  if (!needsHeavyRichText(input)) return renderBasicRichText(input);
  const { renderHeavyRichText } = await import('./richTextHeavy');
  return renderHeavyRichText(input);
}
