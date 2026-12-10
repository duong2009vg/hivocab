// Apply security headers consistently on Cloudflare Pages, including routes
// served by Functions where dashboard-level headers may override _headers.
export async function onRequest(context) {
  const response = await context.next();

  // Never clone or wrap a WebSocket 101 Switching Protocols response;
  // doing so strips response.webSocket and breaks the handshake.
  if (
    response.status === 101 ||
    response.webSocket ||
    context.request.headers.get('Upgrade')?.toLowerCase() === 'websocket'
  ) {
    return response;
  }

  const url = new URL(context.request.url);
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();

  // Never serve SPA HTML fallback (or cache stale 404 HTML as immutable) for missing Vite /assets/* bundles.
  if (url.pathname.startsWith('/assets/') && (response.status >= 400 || contentType.includes('text/html'))) {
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

  if (url.pathname === '/sw.js') {
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    headers.set('Pragma', 'no-cache');
  } else if (url.pathname.startsWith('/api/') && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    headers.set('Pragma', 'no-cache');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
