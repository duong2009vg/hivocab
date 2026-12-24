// functions/api/word-image.js
// Cloudflare Pages Function:
//   GET  /api/word-image?word=...&pos=...  -> Edge Cache -> Supabase word_image_cache -> Pixabay -> Wikimedia Commons -> R2
//   POST /api/word-image (Service Role auth) -> Direct R2 upload & Supabase cache/lexicon sync for local Pixabay batch backfill

import { checkRateLimit, rateLimitResponse } from '../_rateLimit.js';
import { getCorsHeaders, isAllowedOrigin, timingSafeEqual } from '../_security.js';
import { evaluateVisualizability } from '../../src/utils/wordImageFilter.js';

const R2_PUBLIC_BASE_DEFAULT = 'https://pub-d574cb0773d248b29827bfc428bb1f81.r2.dev';
const EDGE_CACHE_PREFIX = 'https://hivocab.internal/edge-cache/word-image/v2/';
const EDGE_TTL_SECONDS = 7 * 24 * 60 * 60;

const BAD_TAG_RE = /\b(logo|icon|symbol|vector|clipart|banner|watermark|text|font|letter|alphabet|diagram|chart|graph|flag|map|emblem|background pattern|coat of arms|seal of)\b/i;

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function getSupabaseCreds(env) {
  const url = String(env?.SUPABASE_URL || env?.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = String(env?.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = String(env?.SUPABASE_ANON_KEY || env?.VITE_SUPABASE_ANON_KEY || '').trim();
  return { url, serviceKey, anonKey };
}

async function readSupabaseImageCache(env, wordKey) {
  const { url, serviceKey, anonKey } = getSupabaseCreds(env);
  const key = serviceKey || anonKey;
  if (!url || !key) return null;
  try {
    const res = await fetch(
      `${url}/rest/v1/word_image_cache?word_key=eq.${encodeURIComponent(wordKey)}&select=word_key,image_url,source,status&limit=1`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  } catch {
    return null;
  }
}

async function persistWordImageToSupabase(env, { wordKey, imageUrl, source, status, rawWord }) {
  const { url, serviceKey } = getSupabaseCreds(env);
  if (!url || !serviceKey) return;

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal',
  };

  try {
    await fetch(`${url}/rest/v1/word_image_cache`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        word_key: wordKey,
        image_url: imageUrl || null,
        source: source || 'pixabay',
        status: status || (imageUrl ? 'ready' : 'no_match'),
        updated_at: new Date().toISOString(),
      }),
    });
  } catch (_) {}

  // Update deduplicated base lexicon table directly so every topic sharing this word gets the image
  if (imageUrl && rawWord) {
    try {
      await fetch(
        `${url}/rest/v1/lexicon?word=ilike.${encodeURIComponent(rawWord)}&image_url=is.null`,
        {
          method: 'PATCH',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ image_url: imageUrl }),
        }
      );
    } catch (_) {}
  }
}

function pickBestPixabayHit(hits, query) {
  if (!Array.isArray(hits) || hits.length === 0) return null;
  const queryTokens = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);

  let best = null;
  let bestScore = -Infinity;

  for (const hit of hits) {
    if (!hit?.webformatURL) continue;
    const w = Number(hit.webformatWidth || hit.imageWidth || 0);
    const h = Number(hit.webformatHeight || hit.imageHeight || 0);
    if (w < 300 || h < 200) continue;

    const tags = String(hit.tags || '').toLowerCase();
    let score = 0;

    const ratio = w / Math.max(1, h);
    if (ratio >= 1.15 && ratio <= 1.9) score += 25;
    else if (ratio >= 0.9 && ratio <= 2.2) score += 10;
    else score -= 15;

    for (const tok of queryTokens) {
      if (tags.includes(tok)) score += 30;
    }

    if (BAD_TAG_RE.test(tags)) score -= 40;
    score += Math.min(15, Math.log10(Math.max(10, Number(hit.likes || 10))) * 4);

    if (score > bestScore) {
      bestScore = score;
      best = hit;
    }
  }

  if (best && bestScore >= 0) return best;
  return hits[0]?.webformatURL ? hits[0] : null;
}

async function storeBytesToR2(env, { slug, bytes, contentType, source, query }) {
  if (!env?.WORD_IMAGES_R2 || !bytes || bytes.byteLength < 1024 || bytes.byteLength > 2 * 1024 * 1024) {
    return null;
  }
  const ct = String(contentType || 'image/jpeg').toLowerCase();
  const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
  const r2Key = `words/${slug}.${ext}`;
  await env.WORD_IMAGES_R2.put(r2Key, bytes, {
    httpMetadata: {
      contentType: ct,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      source: String(source || 'pixabay'),
      query: String(query || slug).slice(0, 100),
    },
  });
  const publicBase = String(env?.R2_PUBLIC_BASE_URL || R2_PUBLIC_BASE_DEFAULT).replace(/\/+$/, '');
  return `${publicBase}/${r2Key}`;
}

async function fetchFromPixabay(env, { query, slug }) {
  const apiKey = String(env?.PIXABAY_API_KEY || '').trim();
  if (!apiKey) return { ok: false, imageUrl: null, source: 'missing_key', status: 'no_match' };

  const params = new URLSearchParams({
    key: apiKey,
    q: query,
    lang: 'en',
    image_type: 'photo',
    orientation: 'horizontal',
    safesearch: 'true',
    order: 'popular',
    per_page: '6',
    min_width: '400',
  });

  const apiRes = await fetch(`https://pixabay.com/api/?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!apiRes.ok) {
    return { ok: false, imageUrl: null, source: 'pixabay_error', status: 'no_match' };
  }

  const data = await apiRes.json();
  const chosen = pickBestPixabayHit(data?.hits, query);
  if (!chosen?.webformatURL) {
    return { ok: true, imageUrl: null, source: 'pixabay', status: 'no_match' };
  }

  try {
    const imgRes = await fetch(chosen.webformatURL);
    if (imgRes.ok) {
      const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
      const bytes = await imgRes.arrayBuffer();
      const r2Url = await storeBytesToR2(env, { slug, bytes, contentType, source: 'pixabay', query });
      if (r2Url) return { ok: true, imageUrl: r2Url, source: 'pixabay', status: 'ready' };
    }
  } catch (_) {}

  return { ok: true, imageUrl: chosen.webformatURL, source: 'pixabay_temp', status: 'ready' };
}

async function fetchFromWikimedia(env, { query, slug }) {
  try {
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${query} filetype:bitmap`,
      gsrlimit: '6',
      prop: 'imageinfo',
      iiprop: 'url|mime|size',
      iiurlwidth: '560',
      format: 'json',
    });
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      headers: {
        'User-Agent': 'HiVocabEducationalApp/1.0 (https://hivocab.site)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { ok: false, imageUrl: null, source: 'wikimedia_error', status: 'no_match' };
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    let bestUrl = '';
    for (const p of pages) {
      const title = String(p?.title || '').toLowerCase();
      if (BAD_TAG_RE.test(title)) continue;
      const info = p?.imageinfo?.[0];
      if (!info?.thumburl) continue;
      const mime = String(info.mime || '').toLowerCase();
      if (!mime.includes('jpeg') && !mime.includes('jpg') && !mime.includes('png') && !mime.includes('webp')) continue;
      const w = Number(info.thumbwidth || info.width || 0);
      const h = Number(info.thumbheight || info.height || 0);
      if (w >= 300 && h >= 180 && w / Math.max(1, h) >= 0.9) {
        bestUrl = info.thumburl;
        break;
      }
    }

    if (!bestUrl) {
      return { ok: true, imageUrl: null, source: 'wikimedia', status: 'no_match' };
    }

    const imgRes = await fetch(bestUrl, {
      headers: { 'User-Agent': 'HiVocabEducationalApp/1.0 (https://hivocab.site)' },
    });
    if (imgRes.ok) {
      const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
      const bytes = await imgRes.arrayBuffer();
      const r2Url = await storeBytesToR2(env, { slug, bytes, contentType, source: 'wikimedia', query });
      if (r2Url) return { ok: true, imageUrl: r2Url, source: 'wikimedia', status: 'ready' };
    }
    return { ok: true, imageUrl: bestUrl, source: 'wikimedia_temp', status: 'ready' };
  } catch {
    return { ok: false, imageUrl: null, source: 'wikimedia_error', status: 'no_match' };
  }
}

export async function onRequestOptions(context) {
  return new Response(null, { status: 204, headers: getCorsHeaders(context.request, 'GET, POST, OPTIONS') });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'GET, POST, OPTIONS');

  const expectedKey = String(env?.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const authHeader = String(request.headers.get('Authorization') || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!expectedKey || !token || !timingSafeEqual(token, expectedKey)) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, corsHeaders);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400, corsHeaders);
  }

  const rawWord = String(body?.word || '').trim().slice(0, 80);
  const rawPos = String(body?.pos || '').trim().slice(0, 40);
  const source = String(body?.source || 'pixabay').trim().slice(0, 32);
  const status = String(body?.status || 'ready').trim();
  const contentType = String(body?.contentType || 'image/jpeg').trim();
  const imageBase64 = String(body?.imageBase64 || '').trim();

  const evalRes = evaluateVisualizability(rawWord, rawPos);
  if (!evalRes.key || !evalRes.slug) {
    return jsonResponse({ ok: false, error: 'Invalid word' }, 400, corsHeaders);
  }

  let r2Url = null;
  if (status === 'ready' && imageBase64) {
    try {
      const binaryStr = atob(imageBase64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
      r2Url = await storeBytesToR2(env, {
        slug: evalRes.slug,
        bytes: bytes.buffer,
        contentType,
        source,
        query: evalRes.query || evalRes.key,
      });
    } catch {
      return jsonResponse({ ok: false, error: 'Failed to decode or store image' }, 400, corsHeaders);
    }
  }

  const finalStatus = r2Url ? 'ready' : status === 'abstract_skip' ? 'abstract_skip' : 'no_match';
  await persistWordImageToSupabase(env, {
    wordKey: evalRes.key,
    imageUrl: r2Url,
    source,
    status: finalStatus,
    rawWord,
  });

  return jsonResponse(
    { ok: true, wordKey: evalRes.key, imageUrl: r2Url, status: finalStatus, source },
    200,
    corsHeaders
  );
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'GET, POST, OPTIONS');

  const secFetchSite = String(request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  const origin = request.headers.get('Origin') || '';
  if (
    secFetchSite === 'cross-site' &&
    !isAllowedOrigin(origin) &&
    !/^chrome-extension:\/\/[a-p]{32}$/i.test(origin)
  ) {
    return jsonResponse({ ok: false, error: 'Forbidden hotlink' }, 403, corsHeaders);
  }

  const rateLimit = await checkRateLimit({
    request,
    env,
    ruleName: 'dictionary',
  });
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit, corsHeaders);

  const url = new URL(request.url);
  const rawWord = String(url.searchParams.get('word') || '').trim().slice(0, 80);
  const rawPos = String(url.searchParams.get('pos') || '').trim().slice(0, 40);

  if (!rawWord) {
    return jsonResponse({ ok: false, imageUrl: null, status: 'invalid' }, 400, corsHeaders);
  }

  const evalRes = evaluateVisualizability(rawWord, rawPos);
  if (!evalRes.visualizable) {
    return jsonResponse(
      { ok: true, wordKey: evalRes.key, imageUrl: null, status: 'abstract_skip', reason: evalRes.reason },
      200,
      { ...corsHeaders, 'Cache-Control': 'public, max-age=86400' }
    );
  }

  // 1. Check Cloudflare Edge Cache
  const edgeCacheKey = new Request(`${EDGE_CACHE_PREFIX}${encodeURIComponent(evalRes.key)}`, { method: 'GET' });
  try {
    const edgeHit = await caches.default.match(edgeCacheKey);
    if (edgeHit) {
      const cloned = new Response(edgeHit.body, edgeHit);
      Object.entries(corsHeaders).forEach(([k, v]) => cloned.headers.set(k, v));
      return cloned;
    }
  } catch (_) {}

  // 2. Check Supabase word_image_cache
  const dbHit = await readSupabaseImageCache(env, evalRes.key);
  if (dbHit) {
    const payload = {
      ok: true,
      wordKey: evalRes.key,
      imageUrl: dbHit.status === 'ready' ? dbHit.image_url : null,
      status: dbHit.status,
      source: dbHit.source || 'cache',
    };
    const resp = jsonResponse(payload, 200, {
      ...corsHeaders,
      'Cache-Control': `public, max-age=${EDGE_TTL_SECONDS}`,
    });
    try {
      context.waitUntil(caches.default.put(edgeCacheKey, resp.clone()));
    } catch (_) {}
    return resp;
  }

  // 3. Query Pixabay API -> fallback to Wikimedia Commons if Pixabay WAF-blocks Cloudflare Edge IP
  let fetched = await fetchFromPixabay(env, { query: evalRes.query, slug: evalRes.slug });
  if (!fetched.ok || !fetched.imageUrl) {
    const wiki = await fetchFromWikimedia(env, { query: evalRes.query, slug: evalRes.slug });
    if (wiki.ok && wiki.imageUrl) {
      fetched = wiki;
    } else if (!fetched.ok && wiki.ok) {
      fetched = wiki;
    }
  }

  const payload = {
    ok: true,
    wordKey: evalRes.key,
    imageUrl: fetched.imageUrl,
    status: fetched.status,
    source: fetched.source,
  };

  if (fetched.ok) {
    context.waitUntil(
      persistWordImageToSupabase(env, {
        wordKey: evalRes.key,
        imageUrl: fetched.imageUrl,
        source: fetched.source,
        status: fetched.status,
        rawWord,
      })
    );
  }

  const cacheControl = !fetched.ok ? 'no-store' : `public, max-age=${EDGE_TTL_SECONDS}`;
  const resp = jsonResponse(payload, 200, { ...corsHeaders, 'Cache-Control': cacheControl });
  if (fetched.ok) {
    try {
      context.waitUntil(caches.default.put(edgeCacheKey, resp.clone()));
    } catch (_) {}
  }
  return resp;
}
