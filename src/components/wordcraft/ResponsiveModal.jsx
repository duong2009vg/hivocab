// src/components/wordcraft/ResponsiveModal.jsx
// Guaranteed viewport-fitting modal shell for both PC (13-14" @ 125%) and Mobile (360-430px).
// Uses dvh + sticky header/footer + internal scrollable body so buttons never clip off-screen.
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'max-w-[min(92vw,400px)]',
  md: 'max-w-[min(92vw,500px)]',
  lg: 'max-w-[min(94vw,680px)]',
};

export function ResponsiveModal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  size = 'md',
  footer = null,
  children,
  testId = 'wc-modal',
}) {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const content = (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Hộp thoại Xếp Từ'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-2 sm:p-4 bg-[#211A14]/55 backdrop-blur-[2px]"
    >
      <div
        className={`wc-modal-enter w-full ${SIZE_CLASSES[size] || SIZE_CLASSES.md} max-h-[min(86dvh,640px)] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[3px_5px_0px_#382E2B,0_16px_36px_rgba(56,46,43,0.24)] text-[#382E2B]`}
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[#E3D7C5] bg-[#FAF5EB]">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2 className="font-extrabold text-base sm:text-lg leading-tight truncate text-[#382E2B]">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs font-semibold text-[#6E6259] truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            data-testid={`${testId}-close`}
            className="shrink-0 w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] border-2 border-[#382E2B] flex items-center justify-center text-[#382E2B] shadow-[0_2px_0_#382E2B] active:translate-y-0.5 active:shadow-none transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body (auto-fits remaining viewport height) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4">
          {children}
        </div>

        {/* Sticky Footer */}
        {footer && (
          <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#E3D7C5] bg-[#FAF5EB] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(content, document.body);
}

export default ResponsiveModal;
