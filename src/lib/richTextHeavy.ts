import katex from 'katex';
import 'katex/dist/katex.min.css';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import cpp from 'highlight.js/lib/languages/cpp';
import c from 'highlight.js/lib/languages/c';
import java from 'highlight.js/lib/languages/java';
import sql from 'highlight.js/lib/languages/sql';
import go from 'highlight.js/lib/languages/go';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import { encodeAttr, escapeHtml, formatInlineMarkdownToHtml } from './richText';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('c++', cpp);
hljs.registerLanguage('c', c);
hljs.registerLanguage('java', java);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('go', go);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('css', css);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('html', xml);

function renderMath(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return escapeHtml(displayMode ? `$$${tex}$$` : `$${tex}$`);
  }
}

export function renderHeavyRichText(input: string): string {
  if (!input) return '';

  const placeholders: string[] = [];
  const stash = (html: string): string => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000DBPH_${idx}\u0000`;
  };

  let text = input.replace(/\r\n?/g, '\n');

  // 1. Fenced code blocks ```lang\n...\n```
  text = text.replace(
    /```([a-zA-Z0-9_+#-]*)\n?([\s\S]*?)```/g,
    (_, langRaw: string, codeRaw: string) => {
      const lang = (langRaw || '').trim().toLowerCase();
      const code = codeRaw.replace(/\n$/, '');
      const highlighted =
        lang && hljs.getLanguage(lang)
          ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
          : hljs.highlightAuto(code).value;
      const label = lang ? escapeHtml(lang) : 'code';
      const html =
        `<div class="db-code-block">` +
        `<div class="db-code-header">` +
        `<span class="db-code-lang">${label}</span>` +
        `<button type="button" class="db-code-copy" data-copy-code="${encodeAttr(code)}">复制代码</button>` +
        `</div>` +
        `<pre><code class="hljs">${highlighted}</code></pre>` +
        `</div>`;
      return stash(html);
    },
  );

  // 2. Display math $$...$$ and \[...\]
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) =>
    stash(`<div class="db-math-block">${renderMath(tex, true)}</div>`),
  );
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex: string) =>
    stash(`<div class="db-math-block">${renderMath(tex, true)}</div>`),
  );

  // 3. Inline code `...`
  text = text.replace(/`([^`\n]+)`/g, (_, code: string) =>
    stash(`<code class="db-inline-code">${escapeHtml(code)}</code>`),
  );

  // 4. Inline math \(...\) and $...$
  text = text.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex: string) => stash(renderMath(tex, false)));
  text = text.replace(/(?<!\\)\$([^\$\n]+?)(?<!\\)\$/g, (match, tex: string) => {
    if (/^\d+(?:\.\d+)?$/.test(tex.trim()) && match.includes(' ')) return match;
    if (/^\s|\s$/.test(tex) && !/[\\^_{}=+\-*/]/.test(tex)) return match;
    return stash(renderMath(tex, false));
  });

  return formatInlineMarkdownToHtml(text, placeholders);
}
