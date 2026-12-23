import React, { useCallback, useMemo } from 'react';
import { renderRichText } from '../../lib/richText';
import { cn } from '../../lib/utils';

interface RichContentProps {
  content: string;
  className?: string;
}

export const RichContent: React.FC<RichContentProps> = ({ content, className }) => {
  const html = useMemo(() => renderRichText(content), [content]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const btn = target.closest('.db-code-copy') as HTMLButtonElement | null;
    if (!btn) return;
    e.stopPropagation();
    const code = btn.getAttribute('data-copy-code') ?? '';
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(() => {
        const orig = btn.textContent;
        btn.textContent = '已复制';
        setTimeout(() => {
          btn.textContent = orig || '复制代码';
        }, 1200);
      }).catch(() => {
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
