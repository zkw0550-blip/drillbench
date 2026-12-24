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
      style={{ background: 'rgba(10, 12, 16, 0.72)', backdropFilter: 'blur(3px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex w-full flex-col overflow-hidden rounded-[2px] border',
          maxWidthClass,
        )}
        style={{
          maxHeight: '90vh',
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Top signature accent hairline */}
        <div className="h-[2px] w-full shrink-0" style={{ background: 'var(--accent)' }} />

        {(title || subtitle) && (
          <div
            className="flex flex-col gap-2 border-b px-5 py-3.5"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2">
                  <span className="rhine-badge-dark px-1.5 py-[1px] text-[8px]">RHINE LAB</span>
                  <span className="rhine-micro text-[9px]" style={{ color: 'var(--text-muted)' }}>
                    SYSTEM MODULE
                  </span>
                </div>
                {title && (
                  <div className="text-base font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                    {title}
                    <span className="rhine-dot-period">.</span>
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
                className="flex shrink-0 items-center gap-1 rounded-[1px] border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                aria-label="关闭"
              >
                <span>关闭</span>
                <X size={13} />
              </button>
            </div>
            <div className="rhine-tick-strip" aria-hidden="true" />
          </div>
        )}
        <div className={cn('flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>{children}</div>
        {footer && (
          <div
            className="flex flex-wrap items-center justify-center gap-2.5 border-t px-5 py-3"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-elevated)' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
