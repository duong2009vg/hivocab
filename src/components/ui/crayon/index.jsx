// src/components/ui/crayon/index.jsx
// Crayon One UI Design System — Core Reusable Primitives
// Palette: Primary #557A46 / #3D6130 · Secondary #DE5D53 · Ink #3D352E · Canvas #FAF5EB · Surface #FFFFFF
import React, { useEffect, useRef } from 'react';

const CARD_VARIANTS = {
  elevated:
    'bg-[#FFFDF9] border-2 border-[#382E2B] rounded-3xl shadow-[2px_3px_0px_#382E2B]',
  compact:
    'bg-[#FFFDF9] border-2 border-[#382E2B] rounded-2xl shadow-[2px_2px_0px_#382E2B]',
  grouped:
    'bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl',
  soft:
    'bg-[#FAF5EB] border border-[#E3D7C5] rounded-2xl',
  sheet:
    'bg-[#FFFDF9]/95 backdrop-blur-xl border-[1.5px] border-[#382E2B] rounded-3xl shadow-[0_8px_24px_rgba(56,46,43,0.12)]',
};

const CARD_PADDING = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5 sm:p-6',
};

export function CrayonCard({
  as: Component = 'div',
  variant = 'elevated',
  padding = 'md',
  className = '',
  children,
  ...rest
}) {
  return (
    <Component
      className={`${CARD_VARIANTS[variant] || CARD_VARIANTS.elevated} ${CARD_PADDING[padding] || ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </Component>
  );
}

const BTN_VARIANTS = {
  primary:
    'bg-[#557A46] hover:bg-[#496A3B] text-white border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]',
  primaryDark:
    'bg-[#3D6130] hover:bg-[#325126] text-white border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]',
  secondary:
    'bg-[#DE5D53] hover:bg-[#C84E45] text-white border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]',
  ink:
    'bg-[#3D352E] hover:bg-[#2C2520] text-white border-2 border-[#3D352E] shadow-[0_3px_0px_#211A14] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#211A14]',
  outline:
    'bg-white hover:bg-[#FAF5EB] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E]',
  ghost:
    'bg-transparent hover:bg-[#FAEBE1] text-[#3D352E] border-2 border-transparent',
};

const BTN_SIZES = {
  sm: 'min-h-[40px] sm:min-h-[38px] px-3.5 py-1.5 text-xs gap-1.5',
  md: 'min-h-[44px] px-5 py-2 text-sm gap-2',
  lg: 'min-h-[48px] px-6 py-2.5 text-sm sm:text-base gap-2',
  icon: 'w-11 h-11 min-w-[44px] min-h-[44px] sm:w-9 sm:h-9 sm:min-w-[36px] sm:min-h-[36px] p-0 text-sm gap-0',
};

export function CrayonButton({
  variant = 'primary',
  size = 'md',
  pill = true,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const effectiveSize =
    size === 'icon' || /\bp-0\b/.test(className) ? BTN_SIZES.icon : BTN_SIZES[size] || BTN_SIZES.md;
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-extrabold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
        pill ? 'rounded-full' : 'rounded-2xl'
      } ${BTN_VARIANTS[variant] || BTN_VARIANTS.primary} ${effectiveSize} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

const CHIP_TONES = {
  neutral: {
    active: 'bg-[#3D352E] text-white border-[#3D352E]',
    inactive: 'bg-white text-[#3D352E] border-[#3D352E]/35 hover:border-[#3D352E]',
  },
  primary: {
    active: 'bg-[#557A46] text-white border-[#3D352E]',
    inactive: 'bg-[#EAF3E7] text-[#2C4F20] border-[#557A46]/45',
  },
  coral: {
    active: 'bg-[#DE5D53] text-white border-[#3D352E]',
    inactive: 'bg-[#FFF0EE] text-[#A93630] border-[#DE5D53]/45',
  },
  sky: {
    active: 'bg-[#2A7BA0] text-white border-[#3D352E]',
    inactive: 'bg-[#EAF4FB] text-[#226493] border-[#9ECBE0]',
  },
};

export function CrayonChip({
  as: Component = 'span',
  active = false,
  tone = 'neutral',
  className = '',
  children,
  ...rest
}) {
  const palette = CHIP_TONES[tone] || CHIP_TONES.neutral;
  return (
    <Component
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] px-3 py-1 text-xs font-extrabold tabular-nums transition-colors ${
        active ? palette.active : palette.inactive
      } ${className}`.trim()}
      {...rest}
    >
      {children}
    </Component>
  );
}

export function CrayonTabs({
  tabs = [],
  value,
  onChange,
  ariaLabel = 'Chuyển chế độ',
  className = '',
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`grid gap-1 p-1 rounded-full bg-[#FAEBE1] border-2 border-[#3D352E] ${className}`.trim()}
      style={{ gridTemplateColumns: `repeat(${Math.max(tabs.length, 1)}, minmax(0, 1fr))` }}
    >
      {tabs.map((tab) => {
        const isActive = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange?.(tab.id)}
            className={`min-h-[38px] px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer truncate ${
              isActive
                ? 'bg-[#3D352E] text-white shadow-[0_2px_0px_#211A14]'
                : 'text-[#43493E] hover:text-[#211A14]'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function CrayonInput({
  className = '',
  pill = true,
  ...rest
}) {
  return (
    <input
      className={`w-full bg-white text-[#211A14] placeholder:text-[#73796D] border-[1.5px] border-[#3D352E] focus:border-2 focus:border-[#557A46] focus:outline-none focus:ring-2 focus:ring-[#557A46]/20 transition-all ${
        pill ? 'rounded-full' : 'rounded-2xl'
      } ${className}`.trim()}
      {...rest}
    />
  );
}

function hasScrolledAncestor(target, boundaryEl) {
  let node = target instanceof Element ? target : target?.parentElement;
  while (node && node !== boundaryEl) {
    if (node.scrollHeight > node.clientHeight + 2) {
      const overflowY = window.getComputedStyle(node).overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollTop > 2) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Attaches native touch swipe-down-to-dismiss physics to a mobile bottom-sheet container.
 * Allows normal inner scrolling when content is scrolled, and drags/dismisses cleanly
 * from the top handle bar or when scrolled to the top.
 */
export function attachSheetSwipeDismiss(el, { onDismiss, isEnabled } = {}) {
  if (!el || typeof window === 'undefined') return () => {};

  let active = false;
  let dragging = false;
  let aborted = false;
  let fromHandle = false;
  let touchTarget = null;
  let startX = 0;
  let startY = 0;
  let lastY = 0;
  let prevY = 0;
  let lastTime = 0;
  let prevTime = 0;
  let resetTimer = null;
  let dismissTimer = null;

  const clearTimers = () => {
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
  };

  const resetStyles = () => {
    el.style.transform = '';
    el.style.transition = '';
  };

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) {
      active = false;
      return;
    }
    if (typeof isEnabled === 'function' && !isEnabled()) return;
    if (window.innerWidth >= 640) return;

    const target = e.target;
    fromHandle = Boolean(target instanceof Element && target.closest('[data-sheet-handle="true"]'));
    if (
      !fromHandle &&
      target instanceof Element &&
      target.closest('input, textarea, select, [contenteditable="true"], [data-no-sheet-swipe="true"]')
    ) {
      return;
    }

    clearTimers();
    resetStyles();

    const t = e.touches[0];
    active = true;
    dragging = false;
    aborted = false;
    touchTarget = target;
    startX = t.clientX;
    startY = t.clientY;
    lastY = t.clientY;
    prevY = t.clientY;
    const now = performance.now();
    lastTime = now;
    prevTime = now;
  };

  const handleTouchMove = (e) => {
    if (!active || aborted || e.touches.length !== 1) return;

    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    if (!dragging) {
      if (dy < -4 || Math.abs(dx) > Math.max(8, Math.abs(dy) * 1.15)) {
        aborted = true;
        return;
      }
      if (dy < 8) return;
      if (!fromHandle && hasScrolledAncestor(touchTarget, el)) {
        aborted = true;
        return;
      }
      dragging = true;
      el.style.transition = 'none';
    }

    if (e.cancelable) {
      e.preventDefault();
    }

    const now = performance.now();
    if (now - lastTime >= 16) {
      prevY = lastY;
      prevTime = lastTime;
      lastY = t.clientY;
      lastTime = now;
    }

    const dragY = Math.max(0, dy);
    el.style.transform = `translate3d(0, ${dragY}px, 0)`;
  };

  const finishGesture = (e, isCancel) => {
    if (!active) return;
    const wasDragging = dragging;
    active = false;
    dragging = false;
    aborted = false;
    touchTarget = null;

    if (!wasDragging) return;

    const endTouch = e.changedTouches?.[0];
    const finalY = endTouch ? endTouch.clientY : lastY;
    const totalDy = Math.max(0, finalY - startY);
    const dt = Math.max(1, performance.now() - prevTime);
    const velocity = (finalY - prevY) / dt;
    const sheetHeight = el.offsetHeight || 400;
    const distanceThreshold = Math.min(115, Math.max(72, sheetHeight * 0.28));
    const shouldDismiss =
      !isCancel && (totalDy >= distanceThreshold || (velocity > 0.45 && totalDy >= 36));

    el.style.transition = 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)';

    if (shouldDismiss) {
      triggerHaptic(6);
      el.style.transform = 'translate3d(0, 100%, 0)';
      dismissTimer = setTimeout(() => {
        dismissTimer = null;
        resetStyles();
        onDismiss?.();
      }, 185);
    } else {
      el.style.transform = '';
      resetTimer = setTimeout(() => {
        resetTimer = null;
        el.style.transition = '';
      }, 220);
    }
  };

  const handleTouchEnd = (e) => finishGesture(e, false);
  const handleTouchCancel = (e) => finishGesture(e, true);

  el.addEventListener('touchstart', handleTouchStart, { passive: true });
  el.addEventListener('touchmove', handleTouchMove, { passive: false });
  el.addEventListener('touchend', handleTouchEnd, { passive: true });
  el.addEventListener('touchcancel', handleTouchCancel, { passive: true });

  return () => {
    clearTimers();
    resetStyles();
    el.removeEventListener('touchstart', handleTouchStart);
    el.removeEventListener('touchmove', handleTouchMove);
    el.removeEventListener('touchend', handleTouchEnd);
    el.removeEventListener('touchcancel', handleTouchCancel);
  };
}

/**
 * Native <dialog> modal primitive using showModal() (top-layer, focus containment,
 * Esc dismissal, inert background) with Safari fallback for closedby="any".
 */
export function CrayonDialog({
  open = false,
  onClose,
  closedBy = 'any',
  labelledBy,
  ariaLabel,
  id,
  sheetOnMobile = true,
  className = '',
  children,
}) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (open && !dialog.open) {
      dialog.style.transform = '';
      dialog.style.transition = '';
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }

    return () => {
      dialog.style.transform = '';
      dialog.style.transition = '';
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open || !sheetOnMobile || closedBy === 'none') return undefined;
    return attachSheetSwipeDismiss(dialog, {
      isEnabled: () => dialog.open,
      onDismiss: () => {
        if (dialog.open) {
          dialog.close();
        } else {
          onCloseRef.current?.();
        }
      },
    });
  }, [open, sheetOnMobile, closedBy]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const handleClose = () => {
      dialog.returnValue = '';
      onCloseRef.current?.();
    };
    dialog.addEventListener('close', handleClose);

    // Fallback for browsers without native <dialog closedby="any"> (e.g. Safari)
    const supportsClosedBy =
      typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

    if (!supportsClosedBy && closedBy === 'any') {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const handlePointerDown = (e) => {
        pressedOutside = e.target === dialog && isOutside(e);
      };
      const handlePointerUp = (e) => {
        if (pressedOutside && e.target === dialog && isOutside(e) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
      return () => {
        dialog.removeEventListener('close', handleClose);
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [open, closedBy]);

  if (!open) return null;

  // Split max-w-* / backdrop layout tokens onto <dialog> while keeping padding/spacing on inner scroll container
  // so WebKit/Safari <dialog> overflow & border-radius never clip content or force padding: 0 overrides.
  const tokens = className.split(/\s+/).filter(Boolean);
  const dialogWidthTokens = tokens.filter((t) => /^(?:sm:|md:|lg:|xl:)?max-w-/.test(t));
  const innerTokens = tokens.filter((t) => !/^(?:sm:|md:|lg:|xl:)?max-w-/.test(t));
  const dialogMaxWidthClass = dialogWidthTokens.length > 0 ? dialogWidthTokens.join(' ') : 'max-w-md';
  const innerClass = innerTokens.join(' ') || 'p-5 sm:p-6';

  return (
    <dialog
      ref={dialogRef}
      id={id}
      tabIndex={-1}
      {...(closedBy ? { closedby: closedBy } : {})}
      aria-labelledby={labelledBy}
      aria-label={!labelledBy ? ariaLabel : undefined}
      className={`hi-crayon-dialog ${sheetOnMobile ? 'hi-sheet-mobile' : ''} w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-2rem)] ${dialogMaxWidthClass} max-h-[90dvh] bg-[#FAF5EB] rounded-3xl border-2 border-[#382E2B] shadow-[0_6px_0px_#382E2B] text-[#382E2B] font-['Quicksand',sans-serif] overflow-hidden p-0`.trim()}
    >
      {sheetOnMobile && (
        <div
          aria-hidden="true"
          data-sheet-handle="true"
          style={{ touchAction: 'none' }}
          className="sm:hidden shrink-0 pt-2.5 pb-1.5 flex justify-center bg-transparent cursor-grab active:cursor-grabbing"
        >
          <span className="w-10 h-1.5 rounded-full bg-[#D5C7B2]" />
        </div>
      )}
      <div className={`w-full flex-1 min-h-0 overflow-y-auto overscroll-contain ${innerClass}`.trim()}>
        {children}
      </div>
    </dialog>
  );
}

export function CrayonSheet(props) {
  return <CrayonDialog sheetOnMobile {...props} />;
}

/**
 * Lightweight haptic pulse (safe no-op on iOS Safari / desktop / reduced-motion).
 */
export function triggerHaptic(pattern = 8) {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore browsers blocking vibrate before user gesture
  }
}

/**
 * Guided empty state with Bé Hổ Churbito + encouraging copy + 1 primary CTA.
 * Never leaves a screen blank or dead-ended.
 */
export function MobileEmptyState({
  title,
  description,
  ctaLabel,
  onCta,
  mascotSrc = '/mascot/mascot_cozy.png',
  className = '',
}) {
  return (
    <div
      className={`w-full rounded-3xl bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] px-5 py-7 flex flex-col items-center text-center gap-3 ${className}`.trim()}
    >
      <div className="w-20 h-20 rounded-full bg-[#FAF5EB] border border-dashed border-[#E3D7C5] flex items-center justify-center p-2">
        <img
          src={mascotSrc}
          alt="Bé Hổ Churbito"
          className="w-full h-full object-contain mix-blend-multiply select-none"
          loading="lazy"
        />
      </div>
      <div className="space-y-1 max-w-xs">
        <h3 className="text-[17px] font-bold text-[#382E2B] font-heading leading-snug">{title}</h3>
        {description && (
          <p className="text-[14px] font-semibold text-[#6E6259] leading-relaxed">{description}</p>
        )}
      </div>
      {ctaLabel && onCta && (
        <CrayonButton
          variant="primary"
          size="md"
          onClick={() => {
            triggerHaptic(10);
            onCta();
          }}
          className="mt-1 min-h-[44px] px-5"
        >
          {ctaLabel}
        </CrayonButton>
      )}
    </div>
  );
}

/**
 * Native Bottom Sheet confirmation drawer — replaces browser window.confirm() / alert().
 */
export function MobileConfirmSheet({
  open = false,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Để sau',
  tone = 'danger',
  loading = false,
}) {
  const titleId = 'hi-mobile-confirm-title';
  return (
    <CrayonSheet open={open} onClose={onClose} labelledBy={titleId} className="max-w-sm px-5 pt-2 pb-6">
      <div className="space-y-4">
        <div className="space-y-1.5 text-center sm:text-left">
          <h3 id={titleId} className="text-[17px] font-bold text-[#382E2B] font-heading">
            {title}
          </h3>
          {description && (
            <p className="text-[14px] font-semibold text-[#6E6259] leading-relaxed">{description}</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 pt-1">
          <CrayonButton
            variant="secondary"
            size="md"
            onClick={onClose}
            disabled={loading}
            className="min-h-[46px] justify-center"
          >
            {cancelLabel}
          </CrayonButton>
          <CrayonButton
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="md"
            onClick={() => {
              triggerHaptic(12);
              onConfirm?.();
            }}
            disabled={loading}
            className="min-h-[46px] justify-center"
          >
            {loading ? 'Đang xử lý...' : confirmLabel}
          </CrayonButton>
        </div>
      </div>
    </CrayonSheet>
  );
}
