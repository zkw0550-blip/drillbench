import { describe, expect, it } from 'vitest';
import {
  needsHeavyRichText,
  renderBasicRichText,
  renderRichTextAsync,
} from '../src/lib/richText';

describe('richText lazy pipeline', () => {
  it('detects whether input requires KaTeX or fenced code blocks', () => {
    expect(needsHeavyRichText('医学心理学是交叉学科。')).toBe(false);
    expect(needsHeavyRichText('**重点** 和 `inline` 无需重型渲染')).toBe(false);
    expect(needsHeavyRichText('公式 $E = mc^2$ 需要 KaTeX')).toBe(true);
    expect(needsHeavyRichText('块公式 $$a+b=c$$')).toBe(true);
    expect(needsHeavyRichText('```js\nconst x = 1;\n```')).toBe(true);
  });

  it('renders plain text and basic markdown synchronously without heavy deps', () => {
    const html = renderBasicRichText('**人格** 与 `traits`\n- 条目1\n- 条目2');
    expect(html).toContain('<strong>人格</strong>');
    expect(html).toContain('<code class="db-inline-code">traits</code>');
    expect(html).toContain('<ul class="db-list"><li>条目1</li><li>条目2</li></ul>');
  });

  it('lazily loads KaTeX and Highlight.js when math or code is present', async () => {
    const mathHtml = await renderRichTextAsync('能量公式 $E = mc^2$');
    expect(mathHtml).toContain('katex');

    const codeHtml = await renderRichTextAsync('```js\nconst ok = true;\n```');
    expect(codeHtml).toContain('db-code-block');
    expect(codeHtml).toContain('hljs');
  });
});
