// src/utils/chunkRecovery.js
// Reliable recovery from stale Vite dynamic-import chunks after a new deploy.
// Clears Service Workers + CacheStorage (bounded by timeout) and forces a cache-busted navigation.

const RETRY_THROTTLE_KEYS = [
  'hi_lazy_retried',
  'hi_vite_preload_reload',
  'hi_chunk_autoreload_ts',
];

let reloadInFlight = false;

/**
 * Detect Vite / browser dynamic-import and MIME-type chunk mismatch errors.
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
    msg.includes('MIME type') ||
    msg.includes('Failed to fetch') ||
    msg.includes('Unable to preload CSS') ||
    msg.includes("reading 'default'")
  );
}

/**
 * Clear session reload throttles so manual user reset always triggers immediately.
 */
export function clearChunkRecoveryThrottles() {
  if (typeof window === 'undefined') return;
  try {
    if (typeof sessionStorage === 'undefined') return;
    for (const key of RETRY_THROTTLE_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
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
 * Clear CacheStorage + unregister Service Workers (never hangs beyond 1200ms),
 * then perform a cache-busted location.replace so stale index.html / /app cannot persist.
 */
export async function forceHardReload(targetHref = null, { clearThrottles = false } = {}) {
  if (typeof window === 'undefined') return;
  if (reloadInFlight) return;
  reloadInFlight = true;

  if (clearThrottles) {
    clearChunkRecoveryThrottles();
  }

  const cleanup = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
    } catch {
      /* ignore */
    }

    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker?.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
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
 * Attempt an automatic hard reload once per cooldown window to prevent infinite loops.
 * Returns true if a reload was initiated, false if within cooldown.
 */
export function tryAutoChunkReload(throttleKey = 'hi_lazy_retried', cooldownMs = 20000) {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(throttleKey) : null;
    const lastTs = raw ? parseInt(raw, 10) : 0;
    if (Number.isFinite(lastTs) && lastTs > 0 && now - lastTs <= cooldownMs) {
      return false;
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(throttleKey, String(now));
    }
  } catch {
    /* ignore */
  }

  void forceHardReload(null, { clearThrottles: false });
  return true;
}

export default {
  isChunkLoadError,
  clearChunkRecoveryThrottles,
  stripCacheBustParam,
  buildCacheBustedUrl,
  forceHardReload,
  tryAutoChunkReload,
};
