import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  bodyClassName?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-2xl',
  footer,
  bodyClassName,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      style={{ background: 'rgba(6, 8, 12, 0.72)', backdropFilter: 'blur(3px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex w-full flex-col overflow-hidden rounded-xl border',
          maxWidthClass,
        )}
        style={{
          maxHeight: '90vh',
          background: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {(title || subtitle) && (
          <div
            className="flex items-start justify-between gap-3 border-b px-5 py-3.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0">
              {title && (
                <div className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {title}
                </div>
              )}
              {subtitle && (
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {subtitle}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="关闭"
            >
              <X size={17} />
            </button>
          </div>
        )}
        <div className={cn('flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>{children}</div>
        {footer && (
          <div
            className="flex flex-wrap items-center justify-end gap-2.5 border-t px-5 py-3"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
