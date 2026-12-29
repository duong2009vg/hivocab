// src/utils/chunkRecovery.js
// Unified, loop-proof recovery from stale Vite dynamic-import chunks after a new deploy.
// All callers (bootstrap.js, lazyWithRetry.js, main.jsx, ErrorBoundary.jsx) share ONE
// sessionStorage state key so multiple handlers can never cascade into a reload loop.

export const RECOVERY_STATE_KEY = 'hi_app_recovery_state_v2';
const LEGACY_THROTTLE_KEYS = [
  'hi_lazy_retried',
  'hi_vite_preload_reload',
  'hi_chunk_autoreload_ts',
  'hi_preboot_reload_ts',
];
const PRESERVED_CACHE_PREFIXES = ['hivocab-arena-assets'];

const DEFAULT_COOLDOWN_MS = 90 * 1000; // Max 1 automatic reload per 90 seconds
const MAX_AUTO_RELOADS_PER_SESSION = 2; // Hard ceiling per tab session until a stable boot resets it

let reloadInFlight = false;
let stabilityTimer = null;

/**
 * Detect genuine Vite / browser dynamic-import and MIME-type chunk mismatch errors.
 * Intentionally excludes generic "Failed to fetch" / runtime property errors so transient
 * network blips or app bugs never masquerade as deploy updates and cause reload loops.
 */
export function isChunkLoadError(error) {
  if (!error) return false;
  const msg = String(error?.message || error || '');
  return (
    error?.name === 'ChunkLoadError' ||
    msg.includes('dynamically imported module') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('ChunkLoadError') ||
    msg.includes('missing default export') ||
    msg.includes('MIME type') ||
    msg.includes('Unable to preload CSS')
  );
}

function readRecoveryState() {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
    return { lastTs: 0, count: 0 };
  }
  try {
    const raw = sessionStorage.getItem(RECOVERY_STATE_KEY);
    if (!raw) return { lastTs: 0, count: 0 };
    const parsed = JSON.parse(raw);
    return {
      lastTs: Number(parsed?.lastTs) || 0,
      count: Number(parsed?.count) || 0,
    };
  } catch {
    return { lastTs: 0, count: 0 };
  }
}

function writeRecoveryState(state) {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(RECOVERY_STATE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

/**
 * Clear session reload throttles (used after a confirmed stable boot or explicit reset).
 */
export function clearChunkRecoveryThrottles() {
  if (typeof window === 'undefined') return;
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(RECOVERY_STATE_KEY);
    for (const key of LEGACY_THROTTLE_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
}

/**
 * Reset the auto-reload counter once the app has booted cleanly and stayed healthy.
 * Keeps `lastTs` untouched for the cooldown window if needed, but clears `count` so
 * a real deploy hours later can smoothly recover again.
 */
export function scheduleRecoveryStabilityReset(delayMs = 15000) {
  if (typeof window === 'undefined') return;
  if (stabilityTimer) clearTimeout(stabilityTimer);
  stabilityTimer = setTimeout(() => {
    const state = readRecoveryState();
    if (state.count > 0) {
      writeRecoveryState({ lastTs: state.lastTs, count: 0 });
    }
  }, delayMs);
}

/**
 * Remove internal `_cb` cache-busting query param from browser address bar after recovery reload.
 */
export function stripCacheBustParam() {
  if (typeof window === 'undefined' || !window.location?.search) return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_cb')) return;
    url.searchParams.delete('_cb');
    const cleanSearch = url.searchParams.toString();
    const cleanUrl = `${url.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${url.hash || ''}`;
    window.history?.replaceState?.(null, '', cleanUrl);
  } catch {
    /* ignore */
  }
}

/**
 * Build a cache-busted URL preserving path, query params, and hash route.
 */
export function buildCacheBustedUrl(targetHref = null, cacheBustToken = Date.now()) {
  const baseHref =
    targetHref ||
    (typeof window !== 'undefined' && window.location?.href ? window.location.href : 'https://hivocab.site/');
  const url = new URL(baseHref, typeof window !== 'undefined' ? window.location.origin : 'https://hivocab.site');
  url.searchParams.set('_cb', String(cacheBustToken));
  return url.toString();
}

/**
 * Clear shell caches (preserving Arena R2 sprite cache so game assets stay instant),
 * ask any waiting Service Worker to update cleanly, then perform a single cache-busted navigation.
 * Records lastTs so a still-broken deploy cannot immediately re-loop after manual click.
 */
export async function forceHardReload(targetHref = null, { clearThrottles = false, isManual = false } = {}) {
  if (typeof window === 'undefined') return;
  if (reloadInFlight) return;
  reloadInFlight = true;

  if (clearThrottles && !isManual) {
    clearChunkRecoveryThrottles();
  } else if (isManual) {
    const prev = readRecoveryState();
    writeRecoveryState({ lastTs: Date.now(), count: prev.count });
  }

  const cleanup = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => !PRESERVED_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix)))
            .map((k) => caches.delete(k).catch(() => false))
        );
      }
    } catch {
      /* ignore */
    }

    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker?.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map((r) =>
            r.update().catch(() => {
              // If updating fails during a broken SW state, only then unregister
              return r.unregister().catch(() => false);
            })
          )
        );
      }
    } catch {
      /* ignore */
    }
  };

  try {
    await Promise.race([
      cleanup(),
      new Promise((resolve) => setTimeout(resolve, 1200)),
    ]);
  } catch {
    /* ignore */
  }

  try {
    const nextUrl = buildCacheBustedUrl(targetHref);
    window.location.replace(nextUrl);
  } catch {
    window.location.reload();
  }
}

/**
 * Attempt an automatic hard reload using the single unified session throttle & cap.
 * Returns true if a reload was initiated, false if within cooldown or session cap reached.
 */
export function tryAutoChunkReload(_legacyKey = 'unified', cooldownMs = DEFAULT_COOLDOWN_MS) {
  if (typeof window === 'undefined') return false;
  if (reloadInFlight) return true;

  const now = Date.now();
  const state = readRecoveryState();

  if (state.lastTs > 0 && now - state.lastTs < cooldownMs) {
    return false;
  }
  if (state.count >= MAX_AUTO_RELOADS_PER_SESSION) {
    return false;
  }

  writeRecoveryState({ lastTs: now, count: state.count + 1 });
  void forceHardReload(null, { clearThrottles: false });
  return true;
}

export default {
  RECOVERY_STATE_KEY,
  isChunkLoadError,
  clearChunkRecoveryThrottles,
  scheduleRecoveryStabilityReset,
  stripCacheBustParam,
  buildCacheBustedUrl,
  forceHardReload,
  tryAutoChunkReload,
};
