// src/context/ToastContext.jsx
// 100% Pure React Toast Notification System
// Mobile: Top Dynamic Pill Toast (Cozy Crayon, never overlaps MobileBottomNav) · Desktop: Bottom Floating Toast
import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounter = useRef(0);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'info', duration = 3200) => {
    if (!message) return;
    const id = ++idCounter.current;
    const newToast = { id, message, type, duration };

    // Giữ tối đa 3 toast đồng thời để không tràn màn hình
    setToasts((prev) => [...prev.slice(-2), newToast]);

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
    return id;
  }, [removeToast]);

  const success = useCallback((msg, duration) => showToast(msg, 'success', duration), [showToast]);
  const error = useCallback((msg, duration) => showToast(msg, 'error', duration), [showToast]);
  const info = useCallback((msg, duration) => showToast(msg, 'info', duration), [showToast]);
  const warning = useCallback((msg, duration) => showToast(msg, 'warning', duration), [showToast]);

  // Backward-compatibility: expose to window.showHiToast so legacy code and external callbacks still work
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.showHiToast = (msg, type = 'info') => showToast(msg, type);
    }
    return () => {
      if (typeof window !== 'undefined' && window.showHiToast) {
        delete window.showHiToast;
      }
    };
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, success, error, info, warning, removeToast }}>
      {children}

      {/* Floating Toast Container — Top Dynamic Pill on Mobile, Bottom on Desktop */}
      <div
        style={{ top: undefined }}
        className="fixed top-[max(12px,env(safe-area-inset-top,0px))] lg:top-auto lg:bottom-8 left-1/2 -translate-x-1/2 z-[99999] pointer-events-none flex flex-col items-center gap-2 max-w-[92vw] sm:max-w-md w-full px-3"
        aria-live="polite"
      >
        {toasts.map((t) => {
          let pillClass =
            'bg-[#FFFDF9]/95 text-[#382E2B] border-[#382E2B] lg:bg-slate-900/90 lg:text-white lg:border-white/10';
          let IconComp = Info;
          let iconBadgeClass = 'bg-[#EAF4FB] text-[#2A7BA0] lg:bg-transparent lg:text-blue-400';

          if (t.type === 'success') {
            pillClass =
              'bg-[#FFFDF9]/95 text-[#382E2B] border-[#382E2B] lg:bg-emerald-700/95 lg:text-white lg:border-emerald-500/30';
            IconComp = CheckCircle2;
            iconBadgeClass = 'bg-[#E8F1E8] text-[#4D6B53] lg:bg-transparent lg:text-emerald-300';
          } else if (t.type === 'error') {
            pillClass =
              'bg-[#FFFDF9]/95 text-[#382E2B] border-[#D95D39] lg:bg-rose-700/95 lg:text-white lg:border-rose-500/30';
            IconComp = AlertCircle;
            iconBadgeClass = 'bg-[#FBECE7] text-[#C84437] lg:bg-transparent lg:text-rose-200';
          } else if (t.type === 'warning') {
            pillClass =
              'bg-[#FFFDF9]/95 text-[#382E2B] border-[#D98A1C] lg:bg-amber-600/95 lg:text-white lg:border-amber-400/30';
            IconComp = AlertTriangle;
            iconBadgeClass = 'bg-[#FEF3C7] text-[#B45309] lg:bg-transparent lg:text-amber-200';
          }

          return (
            <div
              key={t.id}
              className={`hi-pill-toast-in pointer-events-auto inline-flex items-center gap-2.5 pl-2.5 pr-3 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-2xl shadow-[0_6px_20px_rgba(56,46,43,0.16),0_2px_0px_#382E2B] lg:shadow-xl backdrop-blur-md border-2 lg:border text-xs sm:text-sm font-extrabold lg:font-semibold max-w-full ${pillClass}`}
              role="alert"
            >
              <span
                className={`w-7 h-7 lg:w-auto lg:h-auto rounded-full flex items-center justify-center shrink-0 ${iconBadgeClass}`}
              >
                <IconComp className="w-4 h-4 lg:w-5 lg:h-5 shrink-0" strokeWidth={2.4} />
              </span>
              <span className="flex-1 leading-snug break-words">{t.message}</span>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="ml-0.5 w-7 h-7 lg:w-auto lg:h-auto lg:p-0.5 rounded-full flex items-center justify-center hover:bg-[#F5EFE3] lg:hover:bg-white/20 text-[#6E6259] hover:text-[#382E2B] lg:text-white/70 lg:hover:text-white transition-colors cursor-pointer shrink-0"
                aria-label="Đóng thông báo"
              >
                <X className="w-3.5 h-3.5 lg:w-4 lg:h-4" strokeWidth={2.4} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Graceful fallback nếu gọi ngoài ToastProvider
    return {
      showToast: (msg, type) => (typeof window !== 'undefined' ? window.alert?.(msg) : null),
      success: (msg) => (typeof window !== 'undefined' ? window.alert?.(msg) : null),
      error: (msg) => (typeof window !== 'undefined' ? window.alert?.(msg) : null),
      info: (msg) => (typeof window !== 'undefined' ? window.alert?.(msg) : null),
      warning: (msg) => (typeof window !== 'undefined' ? window.alert?.(msg) : null),
      removeToast: () => {},
    };
  }
  return ctx;
}

export default ToastContext;
