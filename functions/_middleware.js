// Global edge security middleware for Cloudflare Pages Functions.
// Enforces scanner probe blocking, cross-site mutation protection, payload ceiling,
// security headers, and automatic Telegram attack-spike telemetry on 429/403 floods.
import { isAllowedOrigin } from './_security.js';
import { recordSecurityBlock } from './_rateLimit.js';

const SCANNER_PROBE_RE =
  /(\/\.env(\.|$)|\/\.git(\/|$)|\/wp-(admin|login|content|includes)|\.php($|\/)|\/(cgi-bin|xmlrpc|phpmyadmin|phpinfo|\.DS_Store|actuator|server-status|telescope|debug\/vars)(\/|$)|\.\.(%2f|\/|\\))/i;

const WEBHOOK_EXEMPT_PATHS = new Set([
  '/api/payment/webhook',
  '/api/telegram/webhook',
  '/api/bot/create-order',
  '/api/keepalive',
]);

const MAX_API_BODY_BYTES = 1024 * 1024; // 1 MB global edge ceiling
const MAX_STUDIO_AUDIO_BODY_BYTES = 6 * 1024 * 1024; // 6 MB for WAV/WebM pronunciation upload

function isAllowedApiOriginOrExtension(origin) {
  if (!origin) return true;
  if (isAllowedOrigin(origin)) return true;
  return /^chrome-extension:\/\/[a-p]{32}$/i.test(origin);
}

function scheduleTelemetry(context, task) {
  if (typeof context.waitUntil === 'function') {
    context.waitUntil(task);
  } else {
    task.catch(() => {});
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  // 1. Block automated vulnerability scanner & recon probes at the edge (0ms)
  if (SCANNER_PROBE_RE.test(pathname) || SCANNER_PROBE_RE.test(url.search)) {
    scheduleTelemetry(context, recordSecurityBlock({ request, env, reason: 'scanner_probe', path: pathname }));
    return new Response('Not found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  // 2. Edge defenses for /api/* routes (exempting signed webhooks)
  if (pathname.startsWith('/api/')) {
    const method = request.method.toUpperCase();
    const isMutation = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

    if (isMutation && !WEBHOOK_EXEMPT_PATHS.has(pathname)) {
      const origin = request.headers.get('Origin') || '';
      const secFetchSite = String(request.headers.get('Sec-Fetch-Site') || '').toLowerCase();

      if (origin && !isAllowedApiOriginOrExtension(origin)) {
        scheduleTelemetry(context, recordSecurityBlock({ request, env, reason: 'bad_origin', path: pathname }));
        return new Response(JSON.stringify({ ok: false, error: 'Forbidden origin' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }

      if (secFetchSite === 'cross-site' && !origin) {
        scheduleTelemetry(context, recordSecurityBlock({ request, env, reason: 'cross_site_csrf', path: pathname }));
        return new Response(JSON.stringify({ ok: false, error: 'Cross-site request blocked' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }

      const maxAllowedBody =
        pathname === '/api/studio-ai/pronunciation' ? MAX_STUDIO_AUDIO_BODY_BYTES : MAX_API_BODY_BYTES;
      const contentLength = Number(request.headers.get('content-length') || 0);
      if (Number.isFinite(contentLength) && contentLength > maxAllowedBody) {
        return new Response(JSON.stringify({ ok: false, error: 'Payload too large' }), {
          status: 413,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }
    }
  }

  const response = await context.next();

  // Never clone or wrap a WebSocket 101 Switching Protocols response;
  // doing so strips response.webSocket and breaks the handshake.
  if (
    response.status === 101 ||
    response.webSocket ||
    request.headers.get('Upgrade')?.toLowerCase() === 'websocket'
  ) {
    return response;
  }

  // Track rate-limit floods on /api/* and notify Telegram Admin when a wave spikes
  if (pathname.startsWith('/api/') && response.status === 429) {
    scheduleTelemetry(context, recordSecurityBlock({ request, env, reason: 'api_429', path: pathname }));
  }

  const contentType = String(response.headers.get('content-type') || '').toLowerCase();

  // Never serve SPA HTML fallback (or cache stale 404 HTML as immutable) for missing Vite /assets/* bundles.
  if (pathname.startsWith('/assets/') && (response.status >= 400 || contentType.includes('text/html'))) {
    return new Response('Asset not found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const headers = new Headers(response.headers);
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Permitted-Cross-Domain-Policies', 'none');

  if (pathname === '/sw.js') {
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    headers.set('Pragma', 'no-cache');
  } else if (pathname.startsWith('/api/') && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    headers.set('Pragma', 'no-cache');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
