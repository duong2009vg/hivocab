// src/utils/browserLogger.js
// Lightweight client-side Flight Recorder for HiVocab bug reports:
// Captures uncaught JS errors, unhandled rejections, console.error/warn, failed/slow fetch calls,
// last 30 sanitized UI/route/IME breadcrumbs, live screen state snapshots, and environment capabilities.

const MAX_SAVED_ERRORS = 15;
const MAX_SAVED_WARNINGS = 12;
const MAX_NETWORK_ISSUES = 15;
const MAX_BREADCRUMBS = 30;
const SLOW_FETCH_MS = 4000;
const SESSION_STARTED_AT = Date.now();

const SENSITIVE_QUERY_RE = /(token|apikey|api_key|key|secret|password|passwd|auth|code|session|signature|sig)/i;

const contextRegistry = new Map();

function nowTimeStr() {
  try {
    return new Date().toLocaleTimeString('vi-VN', { hour12: false });
  } catch {
    return new Date().toISOString().slice(11, 19);
  }
}

function clampText(val, max = 260) {
  if (val === undefined || val === null) return '';
  const str = String(val).replace(/\s+/g, ' ').trim();
  return str.length > max ? `${str.slice(0, max)}…` : str;
}

function serializeConsoleArg(arg) {
  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'number' || typeof arg === 'boolean') return String(arg);
  if (arg === null || arg === undefined) return String(arg);
  try {
    return JSON.stringify(arg).slice(0, 180);
  } catch {
    return Object.prototype.toString.call(arg);
  }
}

export function sanitizeUrlForLog(rawUrl) {
  if (!rawUrl) return 'unknown';
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://hivocab.site';
    const parsed = new URL(String(rawUrl), base);
    const cleanParams = new URLSearchParams();
    parsed.searchParams.forEach((v, k) => {
      if (SENSITIVE_QUERY_RE.test(k)) {
        cleanParams.set(k, '[REDACTED]');
      } else {
        cleanParams.set(k, v.slice(0, 60));
      }
    });
    const qs = cleanParams.toString();
    const isSameOrigin = typeof window !== 'undefined' && parsed.origin === window.location.origin;
    const prefix = isSameOrigin ? '' : parsed.origin;
    return `${prefix}${parsed.pathname}${qs ? `?${qs}` : ''}`.slice(0, 220);
  } catch {
    return clampText(rawUrl, 160);
  }
}

function getRecorderState() {
  if (typeof window === 'undefined') return null;
  if (!window.__hivocab_flight_recorder) {
    window.__hivocab_flight_recorder = {
      errors: window.__hivocab_recent_errors || [],
      warnings: [],
      networkIssues: [],
      breadcrumbs: [],
      ime: {
        hadComposition: false,
        compositionCount: 0,
        lastCompositionAt: null,
      },
    };
    window.__hivocab_recent_errors = window.__hivocab_flight_recorder.errors;
  }
  return window.__hivocab_flight_recorder;
}

function pushBounded(list, item, maxLen) {
  list.unshift(item);
  if (list.length > maxLen) {
    list.length = maxLen;
  }
}

export function pushBreadcrumb(category, message, meta = null) {
  const state = getRecorderState();
  if (!state) return;
  try {
    const entry = {
      t: nowTimeStr(),
      cat: clampText(category || 'event', 24),
      msg: clampText(message, 160),
    };
    if (meta && typeof meta === 'object') {
      const cleanMeta = {};
      let hasKeys = false;
      for (const [k, v] of Object.entries(meta)) {
        if (v === undefined || v === null || v === '') continue;
        cleanMeta[k] = typeof v === 'string' ? clampText(v, 90) : v;
        hasKeys = true;
      }
      if (hasKeys) entry.meta = cleanMeta;
    }
    pushBounded(state.breadcrumbs, entry, MAX_BREADCRUMBS);
  } catch {
    // never throw from telemetry
  }
}

export function describeDomElement(el) {
  if (!el || typeof el !== 'object' || el.nodeType !== 1) return null;
  try {
    const tag = String(el.tagName || '').toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const testId = el.getAttribute?.('data-testid') || el.getAttribute?.('data-hi-id') || '';
    const aria = el.getAttribute?.('aria-label') || el.getAttribute?.('title') || '';
    const isSensitiveInput =
      tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    const rawText = isSensitiveInput ? '' : (el.innerText || el.textContent || '');
    const text = clampText(aria || rawText, 70);

    // Build compact CSS selector path (up to 4 ancestors)
    const pathParts = [];
    let curr = el;
    for (let depth = 0; depth < 4 && curr && curr.nodeType === 1; depth += 1) {
      const cTag = String(curr.tagName || '').toLowerCase();
      if (cTag === 'html' || cTag === 'body') break;
      let seg = cTag;
      if (curr.id) {
        seg += `#${curr.id}`;
        pathParts.unshift(seg);
        break;
      }
      const dt = curr.getAttribute?.('data-testid');
      if (dt) {
        seg += `[data-testid="${dt}"]`;
      } else if (typeof curr.className === 'string' && curr.className.trim()) {
        const cls = curr.className
          .trim()
          .split(/\s+/)
          .filter((c) => c && !c.includes(':') && !c.includes('[') && c.length <= 28)
          .slice(0, 2);
        if (cls.length) seg += `.${cls.join('.')}`;
      }
      pathParts.unshift(seg);
      curr = curr.parentElement;
    }

    const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    const cs = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(el)
      : null;

    return {
      tag,
      id: id || null,
      testId: testId || null,
      text: text || null,
      selector: pathParts.join(' > ') || tag,
      role: el.getAttribute?.('role') || null,
      type: tag === 'input' || tag === 'button' ? (el.getAttribute?.('type') || null) : null,
      disabled: Boolean(el.disabled || el.getAttribute?.('aria-disabled') === 'true'),
      rect: rect
        ? {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            w: Math.round(rect.width),
            h: Math.round(rect.height),
          }
        : null,
      computed: cs
        ? {
            display: cs.display,
            visibility: cs.visibility,
            opacity: cs.opacity,
            pointerEvents: cs.pointerEvents,
            zIndex: cs.zIndex,
          }
        : null,
    };
  } catch {
    return null;
  }
}

/**
 * Register a live state snapshot getter for a screen/feature (e.g. 'learning', 'arena', 'studio').
 * Returns an unsubscribe function suitable for useEffect cleanup.
 */
export function registerReportContext(key, getter) {
  if (!key || typeof getter !== 'function') return () => {};
  contextRegistry.set(key, getter);
  return () => {
    if (contextRegistry.get(key) === getter) {
      contextRegistry.delete(key);
    }
  };
}

export function getActiveReportContexts() {
  const snapshot = {};
  for (const [key, getter] of contextRegistry.entries()) {
    try {
      const value = getter();
      if (value && typeof value === 'object') {
        snapshot[key] = value;
      }
    } catch {
      // ignore broken context getter
    }
  }
  return snapshot;
}

if (typeof window !== 'undefined' && !window.__hivocab_logger_initialized) {
  window.__hivocab_logger_initialized = true;
  const state = getRecorderState();

  // 1. Uncaught JavaScript errors
  window.addEventListener('error', (event) => {
    try {
      const errItem = {
        type: 'uncaught_error',
        message: clampText(event.message || String(event), 320),
        source: sanitizeUrlForLog(event.filename || 'unknown'),
        line: event.lineno || null,
        column: event.colno || null,
        stack: event.error?.stack ? String(event.error.stack).slice(0, 700) : null,
        time: nowTimeStr(),
      };
      pushBounded(state.errors, errItem, MAX_SAVED_ERRORS);
      pushBreadcrumb('error', errItem.message, { src: errItem.source, line: errItem.line });
    } catch {
      // ignore
    }
  });

  // 2. Unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    try {
      const reason = event.reason;
      const errItem = {
        type: 'unhandled_rejection',
        message: clampText(reason?.message || String(reason), 320),
        stack: reason?.stack ? String(reason.stack).slice(0, 700) : null,
        time: nowTimeStr(),
      };
      pushBounded(state.errors, errItem, MAX_SAVED_ERRORS);
      pushBreadcrumb('rejection', errItem.message);
    } catch {
      // ignore
    }
  });

  // 3. Intercept console.error & console.warn (always pass through to native console)
  try {
    const origError = console.error.bind(console);
    const origWarn = console.warn.bind(console);

    console.error = (...args) => {
      try {
        const msg = clampText(args.map(serializeConsoleArg).join(' '), 320);
        const firstErr = args.find((a) => a instanceof Error);
        if (msg) {
          pushBounded(
            state.errors,
            {
              type: 'console_error',
              message: msg,
              stack: firstErr?.stack ? String(firstErr.stack).slice(0, 600) : null,
              time: nowTimeStr(),
            },
            MAX_SAVED_ERRORS
          );
        }
      } catch {
        // ignore
      }
      origError(...args);
    };

    console.warn = (...args) => {
      try {
        const msg = clampText(args.map(serializeConsoleArg).join(' '), 240);
        if (msg) {
          pushBounded(state.warnings, { message: msg, time: nowTimeStr() }, MAX_SAVED_WARNINGS);
        }
      } catch {
        // ignore
      }
      origWarn(...args);
    };
  } catch {
    // ignore if console is non-writable
  }

  // 4. Intercept window.fetch for failed (>=400 / network error) or very slow (>=4s) requests
  try {
    if (typeof window.fetch === 'function' && !window.fetch.__hivocab_wrapped) {
      const origFetch = window.fetch.bind(window);
      const wrappedFetch = async (input, init) => {
        const startedAt = Date.now();
        const method = String(init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();
        const rawUrl = typeof input === 'string' ? input : (input?.url || '');
        const safeUrl = sanitizeUrlForLog(rawUrl);

        try {
          const res = await origFetch(input, init);
          const durationMs = Date.now() - startedAt;

          // Only inspect error responses or slow calls; never touch body on fast 2xx/3xx
          if (!res.ok || durationMs >= SLOW_FETCH_MS) {
            let errorPreview = null;
            if (!res.ok) {
              try {
                const cloned = res.clone();
                const ct = cloned.headers.get('content-type') || '';
                if (ct.includes('json') || ct.includes('text')) {
                  errorPreview = clampText(await cloned.text(), 220);
                }
              } catch {
                errorPreview = null;
              }
            }
            const issue = {
              method,
              url: safeUrl,
              status: res.status,
              slow: res.ok && durationMs >= SLOW_FETCH_MS ? true : undefined,
              durationMs,
              errorPreview,
              time: nowTimeStr(),
            };
            pushBounded(state.networkIssues, issue, MAX_NETWORK_ISSUES);
            if (!res.ok) {
              pushBreadcrumb('http_err', `${method} ${res.status} ${safeUrl}`, { ms: durationMs });
            }
          }
          return res;
        } catch (err) {
          const durationMs = Date.now() - startedAt;
          const isAbort = err?.name === 'AbortError';
          if (!isAbort) {
            pushBounded(
              state.networkIssues,
              {
                method,
                url: safeUrl,
                status: 0,
                durationMs,
                errorPreview: clampText(err?.message || String(err), 220),
                time: nowTimeStr(),
              },
              MAX_NETWORK_ISSUES
            );
            pushBreadcrumb('net_err', `${method} FAIL ${safeUrl}`, {
              ms: durationMs,
              err: err?.name || 'Error',
            });
          }
          throw err;
        }
      };
      wrappedFetch.__hivocab_wrapped = true;
      window.fetch = wrappedFetch;
    }
  } catch {
    // ignore fetch wrap errors
  }

  // 5. UI Click, Route, Online/Offline, Visibility & IME Composition Breadcrumbs
  try {
    let lastClickKey = '';
    let lastClickAt = 0;
    document.addEventListener(
      'click',
      (e) => {
        try {
          const target = e.target?.closest?.('button, a, [role="button"], [role="tab"], input[type="checkbox"], input[type="radio"], select') || e.target;
          if (!target || target.nodeType !== 1) return;
          // Skip clicks inside the bug report modal itself so breadcrumbs end right where the user had trouble
          if (target.closest?.('#modal-bug-report') || target.closest?.('#hi-bug-dom-picker-bar')) return;
          const desc = describeDomElement(target);
          if (!desc) return;
          const label = desc.text ? `"${desc.text}"` : desc.selector;
          const key = `${desc.tag}:${label}`;
          const now = Date.now();
          if (key === lastClickKey && now - lastClickAt < 400) return;
          lastClickKey = key;
          lastClickAt = now;
          pushBreadcrumb('click', `${desc.tag} ${label}`, desc.disabled ? { disabled: true } : null);
        } catch {
          // ignore
        }
      },
      true
    );

    window.addEventListener('hashchange', () => {
      pushBreadcrumb('route', `hash → ${getSanitizedHash() || '/'}`);
    });
    window.addEventListener('popstate', () => {
      pushBreadcrumb('route', `popstate → ${window.location.pathname}${getSanitizedHash()}`);
    });
    window.addEventListener('offline', () => pushBreadcrumb('network', 'Browser went OFFLINE'));
    window.addEventListener('online', () => pushBreadcrumb('network', 'Browser back ONLINE'));

    document.addEventListener(
      'compositionstart',
      () => {
        state.ime.hadComposition = true;
        state.ime.compositionCount += 1;
        state.ime.lastCompositionAt = nowTimeStr();
        if (state.ime.compositionCount <= 3 || state.ime.compositionCount % 10 === 0) {
          pushBreadcrumb('ime', `IME composition active (#${state.ime.compositionCount})`);
        }
      },
      true
    );
  } catch {
    // ignore listener failures
  }
}

function detectOS() {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent;
  if (/windows/i.test(ua)) return 'Windows';
  if (/macintosh|mac os x/i.test(ua)) return 'macOS';
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Khác';
}

function detectBrowser() {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent;
  if (/edg\//i.test(ua)) return 'Microsoft Edge';
  if (/coc_coc_browser/i.test(ua)) return 'Cốc Cốc';
  if (/chrome|crios/i.test(ua) && !/opr|opera/i.test(ua)) return 'Google Chrome';
  if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) return 'Apple Safari';
  if (/firefox|fxios/i.test(ua)) return 'Mozilla Firefox';
  if (/opr|opera/i.test(ua)) return 'Opera';
  return 'Trình duyệt khác';
}

function detectInAppWebView() {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/Zalo/i.test(ua)) return 'Zalo WebView';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook WebView';
  if (/Messenger/i.test(ua)) return 'Messenger WebView';
  if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) return 'TikTok WebView';
  if (/Instagram/i.test(ua)) return 'Instagram WebView';
  if (/Line\//i.test(ua)) return 'LINE WebView';
  if (/\bwv\b/.test(ua)) return 'Android WebView';
  return null;
}

function probeCapabilities() {
  const caps = {
    localStorage: false,
    sessionStorage: false,
    cookies: false,
    speechVoices: 0,
    webgl: false,
    swControlled: false,
    pwaStandalone: false,
  };
  try {
    caps.cookies = Boolean(navigator?.cookieEnabled);
  } catch {
    // ignore
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const k = '__hi_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      caps.localStorage = true;
    }
  } catch {
    caps.localStorage = false;
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      const k = '__hi_probe__';
      sessionStorage.setItem(k, '1');
      sessionStorage.removeItem(k);
      caps.sessionStorage = true;
    }
  } catch {
    caps.sessionStorage = false;
  }
  try {
    caps.speechVoices = window.speechSynthesis?.getVoices?.()?.length || 0;
  } catch {
    caps.speechVoices = 0;
  }
  try {
    const c = document.createElement('canvas');
    caps.webgl = Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    caps.webgl = false;
  }
  try {
    caps.swControlled = Boolean(navigator?.serviceWorker?.controller);
  } catch {
    caps.swControlled = false;
  }
  try {
    caps.pwaStandalone = Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches || navigator?.standalone === true
    );
  } catch {
    caps.pwaStandalone = false;
  }
  return caps;
}

export function getAppBuildInfo() {
  try {
    // eslint-disable-next-line no-undef
    if (typeof __HIVOCAB_BUILD__ !== 'undefined' && __HIVOCAB_BUILD__) {
      // eslint-disable-next-line no-undef
      return __HIVOCAB_BUILD__;
    }
  } catch {
    // ignore
  }
  return { version: '0.2.0', commit: 'dev', builtAt: null };
}

export function getSanitizedCurrentUrl() {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = new URL(window.location.href);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return window.location.pathname || '/';
  }
}

export function getSanitizedHash() {
  if (typeof window === 'undefined') return '';
  const raw = String(window.location.hash || '');
  if (!raw || /(access_token|refresh_token|provider_token|token_hash|code=|type=recovery)/i.test(raw)) {
    return '';
  }
  return raw.split('?')[0];
}

export function getBrowserDiagnosticLogs() {
  if (typeof window === 'undefined') return {};

  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const scr = typeof window.screen !== 'undefined' ? window.screen : {};
  const rec = getRecorderState();

  return {
    appBuild: getAppBuildInfo(),
    url: getSanitizedCurrentUrl(),
    pathname: window.location.pathname,
    hash: getSanitizedHash(),
    os: detectOS(),
    browser: detectBrowser(),
    webView: detectInAppWebView(),
    userAgent: nav.userAgent || 'Unknown',
    screenResolution: scr.width && scr.height ? `${scr.width}x${scr.height}` : 'N/A',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    devicePixelRatio: window.devicePixelRatio || 1,
    isTouchDevice: 'ontouchstart' in window || (nav.maxTouchPoints || 0) > 0,
    language: nav.language || 'vi',
    timeZone: Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || 'Asia/Ho_Chi_Minh',
    sessionDurationSec: Math.max(0, Math.round((Date.now() - SESSION_STARTED_AT) / 1000)),
    capabilities: probeCapabilities(),
    imeActivity: rec?.ime || { hadComposition: false, compositionCount: 0, lastCompositionAt: null },
    network: {
      online: nav.onLine ?? true,
      effectiveType: nav.connection?.effectiveType || 'N/A',
      downlink: nav.connection?.downlink ? `${nav.connection.downlink} Mbps` : undefined,
    },
    memory: window.performance?.memory
      ? {
          usedJSHeap: `${Math.round(window.performance.memory.usedJSHeapSize / 1048576)} MB`,
          totalJSHeap: `${Math.round(window.performance.memory.totalJSHeapSize / 1048576)} MB`,
        }
      : null,
    appContext: getActiveReportContexts(),
    recentErrors: rec?.errors ? rec.errors.slice(0, MAX_SAVED_ERRORS) : [],
    recentWarnings: rec?.warnings ? rec.warnings.slice(0, MAX_SAVED_WARNINGS) : [],
    networkIssues: rec?.networkIssues ? rec.networkIssues.slice(0, MAX_NETWORK_ISSUES) : [],
    breadcrumbs: rec?.breadcrumbs ? rec.breadcrumbs.slice(0, MAX_BREADCRUMBS) : [],
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Compress an uploaded/pasted image File or Blob client-side to WebP (or JPEG fallback)
 * max 1080px on the longest edge so Storage stays tiny and uploads finish in < 300ms.
 */
export async function compressReportImage(file) {
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error('Vui lòng chọn file ảnh hợp lệ (PNG, JPG, WebP).');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc file ảnh này.'));
      el.src = bitmapUrl;
    });

    const maxSide = 1080;
    let w = img.naturalWidth || img.width || 1;
    let h = img.naturalHeight || img.height || 1;
    if (w > maxSide || h > maxSide) {
      const ratio = Math.min(maxSide / w, maxSide / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const toBlob = (mime, quality) =>
      new Promise((res) => {
        try {
          canvas.toBlob((b) => res(b), mime, quality);
        } catch {
          res(null);
        }
      });

    let blob = await toBlob('image/webp', 0.78);
    let ext = 'webp';
    let mime = 'image/webp';
    if (!blob || blob.type !== 'image/webp') {
      blob = await toBlob('image/jpeg', 0.8);
      ext = 'jpg';
      mime = 'image/jpeg';
    }
    if (!blob) throw new Error('Trình duyệt không hỗ trợ nén ảnh.');

    // If still > 400KB, re-encode slightly lower quality
    if (blob.size > 400 * 1024) {
      const smaller = await toBlob(mime, 0.58);
      if (smaller) blob = smaller;
    }
    if (blob.size > 500 * 1024) {
      throw new Error('Ảnh quá lớn ngay cả sau khi nén (tối đa 500KB).');
    }

    return { blob, ext, mime, width: w, height: h, sizeBytes: blob.size };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
