import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { needsHeavyRichText, renderBasicRichText, renderRichTextAsync } from '../../lib/richText';
import { cn } from '../../lib/utils';

interface RichContentProps {
  content: string;
  className?: string;
}

export const RichContent: React.FC<RichContentProps> = ({ content, className }) => {
  const basicHtml = useMemo(() => renderBasicRichText(content), [content]);
  const isHeavy = useMemo(() => needsHeavyRichText(content), [content]);
  const [enhanced, setEnhanced] = useState<{ source: string; html: string } | null>(null);

  useEffect(() => {
    if (!isHeavy) return;
    let cancelled = false;
    void renderRichTextAsync(content).then((rendered) => {
      if (!cancelled) {
        setEnhanced({ source: content, html: rendered });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [content, isHeavy]);

  const html = isHeavy && enhanced && enhanced.source === content ? enhanced.html : basicHtml;

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const btn = target.closest('.db-code-copy') as HTMLButtonElement | null;
    if (!btn) return;
    e.stopPropagation();
    const code = btn.getAttribute('data-copy-code') ?? '';
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(code)
        .then(() => {
          const orig = btn.textContent;
          btn.textContent = '已复制';
          setTimeout(() => {
            btn.textContent = orig || '复制代码';
          }, 1200);
        })
        .catch(() => {
          // ignore clipboard error
        });
    }
  }, []);

  return (
    <div
      className={cn('db-rich', className)}
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
