import katex from 'katex';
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

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function encodeAttr(raw: string): string {
  return escapeHtml(raw).replace(/\n/g, '&#10;');
}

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

export function renderRichText(input: string): string {
  if (!input) return '';

  const placeholders: string[] = [];
  const stash = (html: string): string => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000DBPH_${idx}\u0000`;
  };

  let text = input.replace(/\r\n?/g, '\n');

  // 1. Fenced code blocks ```lang\n...\n```
  text = text.replace(/```([a-zA-Z0-9_+#-]*)\n?([\s\S]*?)```/g, (_, langRaw: string, codeRaw: string) => {
    const lang = (langRaw || '').trim().toLowerCase();
    const code = codeRaw.replace(/\n$/, '');
    let highlighted: string;
    if (lang && hljs.getLanguage(lang)) {
      highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } else {
      highlighted = hljs.highlightAuto(code).value;
    }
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
  });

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
    // Avoid turning currency ranges like "$10 and $20" into math blindly
    if (/^\d+(?:\.\d+)?$/.test(tex.trim()) && match.includes(' ')) return match;
    if (/^\s|\s$/.test(tex) && !/[\\^_{}=+\-*/]/.test(tex)) return match;
    return stash(renderMath(tex, false));
  });

  // 5. Escape all remaining HTML
  text = escapeHtml(text);

  // 6. Basic inline markdown formatting
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');

  // 7. Convert lines into paragraphs / bullet lists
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
  // 8. Restore placeholders
  result = result.replace(/\u0000DBPH_(\d+)\u0000/g, (_, idx: string) => placeholders[Number(idx)] ?? '');

  return result;
}
