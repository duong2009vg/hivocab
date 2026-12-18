// src/components/ui/crayon/CrayonMotion.jsx
// 60fps GPU-composited Mobile Motion Primitives (Stringers Motion Track × Cozy Crayon)
// Only animates transform & opacity; fully respects prefers-reduced-motion.
import React, { useEffect, useRef, useState } from 'react';
import { Square, Sparkles } from 'lucide-react';
import { prefersReducedMotion, CRAYON_MOTION, triggerHaptic } from '../../../theme/crayonTokens.js';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * 3D-style rolling drum counter for Streak, FSRS-6 Due Words, Total Words & EXP.
 * Formats integer with optional locale (e.g. 'vi-VN') and rolls each digit smoothly on GPU.
 */
export function CrayonRollNumber({
  value = 0,
  locale = 'vi-VN',
  className = '',
}) {
  const num = Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0;
  const formatted = locale ? num.toLocaleString(locale) : String(num);
  const [reduced] = useState(() => prefersReducedMotion());

  if (reduced) {
    return <span className={`tabular-nums ${className}`.trim()}>{formatted}</span>;
  }

  return (
    <span
      className={`inline-flex items-baseline tabular-nums leading-none ${className}`.trim()}
      aria-label={formatted}
    >
      {formatted.split('').map((ch, idx) => {
        if (ch < '0' || ch > '9') {
          return (
            <span key={`sep-${idx}-${ch}`} aria-hidden="true">
              {ch}
            </span>
          );
        }
        const digit = Number(ch);
        return (
          <span
            key={`d-${formatted.length - idx}`}
            aria-hidden="true"
            className="inline-block overflow-hidden h-[1.12em] align-bottom"
          >
            <span
              className="flex flex-col will-change-transform"
              style={{
                transform: `translate3d(0, -${digit * 10}%, 0)`,
                transition: `transform ${CRAYON_MOTION.drumRollMs}ms ${CRAYON_MOTION.springOut}`,
              }}
            >
              {DIGITS.map((d) => (
                <span key={d} className="h-[1.12em] leading-[1.12em] flex items-center justify-center">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Living Cozy Crayon Voice Orb for mobile Shadowing / IPA recording & AI scoring states.
 * Pure GPU transform/opacity concentric rings — zero canvas overhead.
 */
export function CrayonVoiceOrb({
  mode = 'recording', // 'recording' | 'scoring'
  seconds = 0,
  progress = 0,
  label,
  subLabel,
  onStop,
  className = '',
}) {
  const isRecording = mode === 'recording';
  const ringTone = isRecording ? 'bg-[#D95D39]/25' : 'bg-[#4D6B53]/25';
  const coreBg = isRecording ? 'bg-[#D95D39]' : 'bg-[#4D6B53]';

  const content = (
    <div
      className={`w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[2px_3px_0px_#382E2B] ${className}`.trim()}
    >
      <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
        <span
          aria-hidden="true"
          className={`hi-voice-orb-ring-outer absolute inset-0 rounded-full ${ringTone}`}
        />
        <span
          aria-hidden="true"
          className={`hi-voice-orb-ring-inner absolute inset-1 rounded-full ${ringTone}`}
        />
        <span
          className={`relative z-10 w-9 h-9 rounded-full ${coreBg} border-2 border-[#382E2B] text-white flex items-center justify-center shadow-[0_2px_0px_#382E2B]`}
        >
          {isRecording ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
        </span>
      </div>

      <div className="min-w-0 flex-1 text-left">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-black text-[#382E2B] truncate">
            {label || (isRecording ? 'Đang thu giọng nói...' : 'AI đang phân tích từng âm vị...')}
          </span>
          <span className="text-xs font-extrabold tabular-nums text-[#D95D39] shrink-0">
            {isRecording ? `${seconds}s` : `${progress}%`}
          </span>
        </div>
        {subLabel && (
          <p className="text-[11px] font-semibold text-[#6E6259] truncate mt-0.5">{subLabel}</p>
        )}
      </div>
    </div>
  );

  if (isRecording && typeof onStop === 'function') {
    return (
      <button
        type="button"
        onClick={() => {
          triggerHaptic(10);
          onStop();
        }}
        className="w-full text-left active:scale-[0.99] transition-transform cursor-pointer focus:outline-none"
        aria-label="Dừng ghi âm"
      >
        {content}
      </button>
    );
  }

  return content;
}

/**
 * Touch-safe long-press hook that cancels cleanly on scroll/drag so list scrolling stays smooth.
 */
export function useLongPress(onLongPress, { delay = CRAYON_MOTION.longPressMs, moveThreshold = 10 } = {}) {
  const timerRef = useRef(null);
  const startRef = useRef({ x: 0, y: 0 });
  const triggeredRef = useRef(false);

  const clear = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clear, []);

  return {
    onTouchStart: (e) => {
      if (e.touches.length !== 1) return;
      triggeredRef.current = false;
      const t = e.touches[0];
      startRef.current = { x: t.clientX, y: t.clientY };
      clear();
      timerRef.current = setTimeout(() => {
        triggeredRef.current = true;
        triggerHaptic(12);
        onLongPress?.(e);
      }, delay);
    },
    onTouchMove: (e) => {
      if (!timerRef.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = Math.abs(t.clientX - startRef.current.x);
      const dy = Math.abs(t.clientY - startRef.current.y);
      if (dx > moveThreshold || dy > moveThreshold) {
        clear();
      }
    },
    onTouchEnd: () => {
      clear();
    },
    onTouchCancel: () => {
      clear();
    },
    wasLongPressed: () => {
      const val = triggeredRef.current;
      triggeredRef.current = false;
      return val;
    },
  };
}

/**
 * Contextual quick-action popover sheet for mobile long-press / "..." trigger on word rows.
 */
export function CrayonQuickPopover({
  open = false,
  title = '',
  subtitle = '',
  actions = [],
  onClose,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9990] flex items-end justify-center bg-[#382E2B]/40 backdrop-blur-[2px] p-3 pb-[max(14px,env(safe-area-inset-bottom,0px))] sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Thao tác nhanh'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="hi-quick-pop w-full max-w-sm bg-[#FFFDF9] border-2 border-[#382E2B] rounded-3xl shadow-[0_6px_0px_#382E2B] overflow-hidden"
      >
        {(title || subtitle) && (
          <div className="px-4 py-3 bg-[#FAF5EB] border-b border-dashed border-[#E3D7C5]">
            {title && <div className="text-[15px] font-black text-[#382E2B] truncate">{title}</div>}
            {subtitle && (
              <div className="text-xs font-semibold text-[#6E6259] truncate mt-0.5">{subtitle}</div>
            )}
          </div>
        )}
        <div className="divide-y divide-dashed divide-[#E3D7C5]">
          {actions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onClose?.();
                  act.onSelect?.();
                }}
                className={`w-full min-h-[50px] px-4 py-2.5 flex items-center gap-3 text-left text-[14px] font-extrabold transition-colors active:bg-[#F5EFE3] cursor-pointer ${
                  act.danger ? 'text-[#B9382C]' : 'text-[#382E2B]'
                }`}
              >
                {Icon && <Icon className="w-4.5 h-4.5 shrink-0" />}
                <span className="flex-1 truncate">{act.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
