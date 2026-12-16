// functions/assets/[[path]].js
// Missing hashed Vite asset safeguard:
// Existing files under dist/assets/* are served directly by Cloudflare Pages CDN.
// Only missing/stale hashed filenames (e.g. old main-XXXXX.css after a new deploy) reach this function.
// Return a non-cacheable 404 instead of SPA index.html (200 text/html) so strict MIME checks
// trigger clean client recovery and browsers never cache an HTML error under /assets/*.

export async function onRequest(context) {
  const response = await context.env.ASSETS.fetch(context.request);
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (response.status === 404 || contentType.includes('text/html')) {
    return new Response('Asset not found (stale build hash). Reload to fetch latest version.', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  return response;
}
