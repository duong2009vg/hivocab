// src/components/common/AppUpdateBanner.jsx
// Calm, non-blocking update pill driven by /version.json buildId comparison.
// Never auto-reloads and stays hidden during active exams/learning/arena matches.
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useRoute } from '../../router/RouteContext.jsx';
import { forceHardReload } from '../../utils/chunkRecovery.js';

const SNOOZE_KEY = 'hi_update_snoozed_build';
const CHECK_INTERVAL_MS = 5 * 60 * 1000; // Every 5 min while tab is open
const MIN_REFOCUS_GAP_MS = 2 * 60 * 1000; // Max 1 check per 2 min on tab refocus
const INITIAL_DELAY_MS = 20 * 1000; // Wait 20s after boot before checking

const QUIET_ROUTES = new Set([
  'landing',
  'features',
  'reviews',
  'faq',
  'support',
  'login',
  'admin',
  'thpt-room',
  'learning',
  'arena',
]);

function getCurrentBuildId() {
  try {
    // Injected by Vite define at build time
    // eslint-disable-next-line no-undef
    return typeof __HIVOCAB_BUILD__ === 'object' ? __HIVOCAB_BUILD__?.buildId || '' : '';
  } catch {
    return '';
  }
}

export function AppUpdateBanner() {
  const { currentRoute } = useRoute();
  const [availableBuildId, setAvailableBuildId] = useState(null);
  const [updating, setUpdating] = useState(false);
  const lastCheckRef = useRef(0);

  const currentBuildId = getCurrentBuildId();

  const checkForUpdate = useCallback(
    async ({ force = false } = {}) => {
      if (typeof window === 'undefined' || typeof fetch !== 'function') return;
      if (!import.meta.env.PROD || !currentBuildId) return;
      if (document.visibilityState === 'hidden') return;

      const now = Date.now();
      if (!force && now - lastCheckRef.current < MIN_REFOCUS_GAP_MS) return;
      lastCheckRef.current = now;

      try {
        const res = await fetch(`/version.json?_t=${now}`, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const ct = String(res.headers.get('content-type') || '');
        if (!ct.includes('application/json')) return;

        const remote = await res.json().catch(() => null);
        const remoteBuildId = String(remote?.buildId || '').trim();
        if (!remoteBuildId || remoteBuildId === currentBuildId) return;

        try {
          if (sessionStorage.getItem(SNOOZE_KEY) === remoteBuildId) return;
        } catch {
          // ignore
        }

        setAvailableBuildId(remoteBuildId);
      } catch {
        // Ignore network errors — never disrupt the user
      }
    },
    [currentBuildId]
  );

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void checkForUpdate({ force: true });
    }, INITIAL_DELAY_MS);

    const interval = setInterval(() => {
      void checkForUpdate({ force: false });
    }, CHECK_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate({ force: false });
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [checkForUpdate]);

  if (!availableBuildId || QUIET_ROUTES.has(currentRoute)) return null;

  const handleUpdateNow = () => {
    if (updating) return;
    setUpdating(true);
    void forceHardReload(null, { clearThrottles: false, isManual: true });
  };

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(SNOOZE_KEY, availableBuildId);
    } catch {
      // ignore
    }
    setAvailableBuildId(null);
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-[9980] max-w-[92vw] animate-in fade-in slide-in-from-bottom-2 duration-200"
    >
      <div className="flex items-center gap-2.5 pl-3.5 pr-2 py-2 rounded-full bg-[#2F4F3E] text-[#FFFDF9] border border-[#233A2E] shadow-lg text-xs font-semibold">
        <RefreshCw className={`w-3.5 h-3.5 text-[#FDE068] shrink-0 ${updating ? 'animate-spin' : ''}`} />
        <span className="whitespace-nowrap">Đã có phiên bản mới</span>
        <button
          type="button"
          onClick={handleUpdateNow}
          disabled={updating}
          className="px-3 py-1 rounded-full bg-[#FDE068] hover:bg-[#FCD34D] disabled:opacity-70 text-[#2F4F3E] font-extrabold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
        >
          {updating ? 'Đang cập nhật…' : 'Cập nhật ngay'}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          disabled={updating}
          aria-label="Để sau"
          title="Để sau"
          className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-white/80 hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
}

export default AppUpdateBanner;
