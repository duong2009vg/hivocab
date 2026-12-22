// functions/api/word-image.js
// Cloudflare Pages Function: GET /api/word-image?word=...&pos=...
// 3-Layer Pipeline:
//   1) Cloudflare Edge Cache (7 days)
//   2) Supabase public.word_image_cache (0ms deduplicated lookup by normalized word_key)
//   3) Pixabay API (https://pixabay.com/api/docs/) -> download webformatURL -> cache into Cloudflare R2 (hivocab-images/words/<slug>.jpg)
//      -> upsert public.word_image_cache & backfill matching public.words.image_url asynchronously.

import { checkRateLimit, rateLimitResponse } from '../_rateLimit.js';
import { getCorsHeaders } from '../_security.js';
import { evaluateVisualizability } from '../../src/utils/wordImageFilter.js';

const R2_PUBLIC_BASE_DEFAULT = 'https://pub-d574cb0773d248b29827bfc428bb1f81.r2.dev';
const EDGE_CACHE_PREFIX = 'https://hivocab.internal/edge-cache/word-image/v1/';
const EDGE_TTL_SECONDS = 7 * 24 * 60 * 60;

const BAD_TAG_RE = /\b(logo|icon|symbol|vector|clipart|banner|watermark|text|font|letter|alphabet|diagram|chart|graph|flag|map|emblem|background pattern)\b/i;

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

  // Also backfill matching rows in public.words so future topic loads get image_url directly from DB
  if (imageUrl && rawWord) {
    try {
      await fetch(
        `${url}/rest/v1/words?word=ilike.${encodeURIComponent(rawWord)}&image_url=is.null`,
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

    // Prefer horizontal landscape aspect ratio (ideal for ergonomic flashcard frame)
    const ratio = w / Math.max(1, h);
    if (ratio >= 1.15 && ratio <= 1.9) score += 25;
    else if (ratio >= 0.9 && ratio <= 2.2) score += 10;
    else score -= 15;

    // Prefer strong tag match with target English word
    for (const tok of queryTokens) {
      if (tags.includes(tok)) score += 30;
    }

    // Penalize generic stock graphics/watermarks/charts
    if (BAD_TAG_RE.test(tags)) score -= 40;

    // Gentle popularity tie-breaker
    score += Math.min(15, Math.log10(Math.max(10, Number(hit.likes || 10))) * 4);

    if (score > bestScore) {
      bestScore = score;
      best = hit;
    }
  }

  // Require at least mild tag/ratio quality when multi-token or obscure
  if (best && bestScore >= 0) return best;
  return hits[0]?.webformatURL ? hits[0] : null;
}

async function fetchFromPixabayAndCacheR2(env, { query, slug }) {
  const apiKey = String(env?.PIXABAY_API_KEY || '').trim();
  if (!apiKey) return { imageUrl: null, source: 'missing_key', status: 'no_match' };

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
    return { imageUrl: null, source: 'pixabay_error', status: 'no_match' };
  }

  const data = await apiRes.json();
  const chosen = pickBestPixabayHit(data?.hits, query);
  if (!chosen?.webformatURL) {
    return { imageUrl: null, source: 'pixabay', status: 'no_match' };
  }

  // Per Pixabay API docs, webformatURL expires in 24h -> cache permanently into our Cloudflare R2 bucket!
  if (env?.WORD_IMAGES_R2) {
    try {
      const imgRes = await fetch(chosen.webformatURL);
      if (imgRes.ok) {
        const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
        const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
        const r2Key = `words/${slug}.${ext}`;
        const bytes = await imgRes.arrayBuffer();
        if (bytes.byteLength > 1024 && bytes.byteLength < 2 * 1024 * 1024) {
          await env.WORD_IMAGES_R2.put(r2Key, bytes, {
            httpMetadata: {
              contentType,
              cacheControl: 'public, max-age=31536000, immutable',
            },
            customMetadata: {
              source: 'pixabay',
              pixabayId: String(chosen.id || ''),
              query,
            },
          });
          const publicBase = String(env?.R2_PUBLIC_BASE_URL || R2_PUBLIC_BASE_DEFAULT).replace(/\/+$/, '');
          return {
            imageUrl: `${publicBase}/${r2Key}`,
            source: 'pixabay',
            status: 'ready',
          };
        }
      }
    } catch (_) {}
  }

  // Fallback if R2 binding unavailable in local dev
  return {
    imageUrl: chosen.webformatURL,
    source: 'pixabay_temp',
    status: 'ready',
  };
}

export async function onRequestOptions(context) {
  return new Response(null, { status: 204, headers: getCorsHeaders(context.request, 'GET, OPTIONS') });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'GET, OPTIONS');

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

  // 3. Query Pixabay API & persist into R2 + Supabase cache
  const fetched = await fetchFromPixabayAndCacheR2(env, {
    query: evalRes.query,
    slug: evalRes.slug,
  });

  const payload = {
    ok: true,
    wordKey: evalRes.key,
    imageUrl: fetched.imageUrl,
    status: fetched.status,
    source: fetched.source,
  };

  if (fetched.source !== 'missing_key' && fetched.source !== 'pixabay_error') {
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

  const cacheControl =
    fetched.source === 'pixabay_error' || fetched.source === 'missing_key'
      ? 'no-store'
      : `public, max-age=${EDGE_TTL_SECONDS}`;

  const resp = jsonResponse(payload, 200, { ...corsHeaders, 'Cache-Control': cacheControl });
  if (cacheControl !== 'no-store') {
    try {
      context.waitUntil(caches.default.put(edgeCacheKey, resp.clone()));
    } catch (_) {}
  }
  return resp;
}
