// scripts/backfill_word_images.mjs
// High-speed resumable local-Pixabay -> Cloudflare R2 + Supabase backfill for HiVocab concrete vocabulary words.
// Fetches Pixabay directly from local IP (avoids Pixabay WAF challenges on Cloudflare Edge IPs, ~90 req/min!),
// then uploads crisp image bytes to hivocab-images R2 & Supabase via POST /api/word-image.
//
// Usage:
//   $env:PIXABAY_API_KEY="..."
//   node scripts/backfill_word_images.mjs --category "Common Words" --delay 720

import { evaluateVisualizability } from '../src/utils/wordImageFilter.js';
import { SUPABASE_URL as DEFAULT_SB_URL, SUPABASE_ANON_KEY as DEFAULT_SB_ANON } from '../src/config/runtime.js';

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

const API_BASE = String(getArg('api', 'https://hivocab.site')).replace(/\/+$/, '');
const CATEGORY = String(getArg('category', '')).trim();
const LIMIT = Math.max(1, Number(getArg('limit', '2000')) || 2000);
const DELAY_MS = Math.max(650, Number(getArg('delay', '720')) || 720);
const PIXABAY_KEY = String(process.env.PIXABAY_API_KEY || '').trim();
const SUPABASE_URL = String(process.env.SUPABASE_URL || DEFAULT_SB_URL || '').replace(/\/+$/, '');
const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const READ_KEY = SERVICE_KEY || String(process.env.SUPABASE_ANON_KEY || DEFAULT_SB_ANON || '').trim();

const BAD_TAG_RE = /\b(logo|icon|symbol|vector|clipart|banner|watermark|text|font|letter|alphabet|diagram|chart|graph|flag|map|emblem|background pattern)\b/i;

if (!SUPABASE_URL || !READ_KEY || !SERVICE_KEY || !PIXABAY_KEY) {
  console.error('Missing required SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or PIXABAY_API_KEY.');
  process.exit(1);
}

const sbHeaders = {
  apikey: READ_KEY,
  Authorization: `Bearer ${READ_KEY}`,
  Accept: 'application/json',
};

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
    for (const tok of queryTokens) if (tags.includes(tok)) score += 30;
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

async function fetchCandidateWords() {
  if (CATEGORY) {
    const tRes = await fetch(
      `${SUPABASE_URL}/rest/v1/topics?select=id,name&category=eq.${encodeURIComponent(CATEGORY)}&limit=500`,
      { headers: sbHeaders }
    );
    if (!tRes.ok) throw new Error(`Supabase topics query failed (${tRes.status})`);
    const topics = await tRes.json();
    const topicIds = topics.map((t) => t.id).filter(Boolean);
    if (!topicIds.length) return [];
    const allWords = [];
    for (let i = 0; i < topicIds.length; i += 20) {
      const chunk = topicIds.slice(i, i + 20);
      const inClause = `(${chunk.join(',')})`;
      const wRes = await fetch(
        `${SUPABASE_URL}/rest/v1/words?select=word,pos,image_url&topic_id=in.${encodeURIComponent(inClause)}&image_url=is.null&limit=2000`,
        { headers: sbHeaders }
      );
      if (!wRes.ok) throw new Error(`Supabase words query failed (${wRes.status})`);
      const rows = await wRes.json();
      allWords.push(...rows);
    }
    return allWords;
  }

  const url = `${SUPABASE_URL}/rest/v1/words?select=word,pos&image_url=is.null&order=id.asc&limit=${LIMIT * 4}`;
  const res = await fetch(url, { headers: sbHeaders });
  if (!res.ok) throw new Error(`Supabase words query failed (${res.status})`);
  return res.json();
}

async function fetchCachedKeys() {
  const keys = new Set();
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/word_image_cache?select=word_key&offset=${offset}&limit=${pageSize}`,
      { headers: sbHeaders }
    );
    if (!res.ok) break;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const r of rows) if (r.word_key) keys.add(r.word_key);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }
  return keys;
}

async function fetchPixabayPhotoBytes(query) {
  const params = new URLSearchParams({
    key: PIXABAY_KEY,
    q: query,
    lang: 'en',
    image_type: 'photo',
    orientation: 'horizontal',
    safesearch: 'true',
    order: 'popular',
    per_page: '6',
    min_width: '400',
  });
  const res = await fetch(`https://pixabay.com/api/?${params.toString()}`);
  const remaining = Number(res.headers.get('X-RateLimit-Remaining'));
  if (res.status === 429) {
    return { rateLimited: true, retrySec: Math.max(10, Number(res.headers.get('X-RateLimit-Reset')) || 20) };
  }
  if (!res.ok) return { error: true, remaining };
  const data = await res.json();
  const chosen = pickBestPixabayHit(data?.hits, query);
  if (!chosen?.webformatURL) return { noMatch: true, remaining };

  const imgRes = await fetch(chosen.webformatURL);
  if (!imgRes.ok) return { error: true, remaining };
  const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
  const buf = Buffer.from(await imgRes.arrayBuffer());
  return { imageBase64: buf.toString('base64'), contentType, remaining };
}

async function main() {
  console.log(`[backfill] Local Pixabay -> R2 ingest (category="${CATEGORY || 'ALL'}", limit=${LIMIT}, delay=${DELAY_MS}ms)...`);
  const [cachedKeys, rawWords] = await Promise.all([fetchCachedKeys(), fetchCandidateWords()]);

  const uniqueQueue = [];
  const seen = new Set(cachedKeys);
  let skippedAbstract = 0;

  for (const row of rawWords) {
    const ev = evaluateVisualizability(row.word, row.pos || '');
    if (!ev.visualizable) {
      skippedAbstract++;
      continue;
    }
    if (seen.has(ev.key)) continue;
    seen.add(ev.key);
    uniqueQueue.push({ word: row.word, pos: row.pos || '', key: ev.key, query: ev.query });
    if (uniqueQueue.length >= LIMIT) break;
  }

  console.log(
    `[backfill] Queued ${uniqueQueue.length} concrete words (skipped ${skippedAbstract} abstract, ${cachedKeys.size} already cached).`
  );

  let ready = 0;
  let noMatch = 0;
  let errors = 0;

  for (let i = 0; i < uniqueQueue.length; i++) {
    const item = uniqueQueue[i];
    let pRes = await fetchPixabayPhotoBytes(item.query);
    if (pRes.rateLimited) {
      console.log(`[backfill] Pixabay 429 at #${i + 1}, sleeping ${pRes.retrySec}s...`);
      await new Promise((r) => setTimeout(r, pRes.retrySec * 1000));
      pRes = await fetchPixabayPhotoBytes(item.query);
    }

    if (pRes.error || pRes.rateLimited) {
      errors++;
    } else {
      const uploadRes = await fetch(`${API_BASE}/api/word-image`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SERVICE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          word: item.word,
          pos: item.pos,
          source: 'pixabay',
          status: pRes.imageBase64 ? 'ready' : 'no_match',
          contentType: pRes.contentType || 'image/jpeg',
          imageBase64: pRes.imageBase64 || '',
        }),
      });
      const upJson = await uploadRes.json().catch(() => null);
      if (uploadRes.ok && upJson?.ok) {
        if (upJson.imageUrl) ready++;
        else noMatch++;
      } else {
        errors++;
      }
    }

    if ((i + 1) % 25 === 0 || i === uniqueQueue.length - 1) {
      console.log(
        `[backfill] Progress ${i + 1}/${uniqueQueue.length} | ready=${ready} | no_match=${noMatch} | errors=${errors}`
      );
    }

    const extraPause = Number.isFinite(pRes.remaining) && pRes.remaining <= 3 ? 8000 : 0;
    if (i < uniqueQueue.length - 1) {
      await new Promise((r) => setTimeout(r, DELAY_MS + extraPause));
    }
  }

  console.log(`[backfill] DONE! ready=${ready}, no_match=${noMatch}, errors=${errors}`);
}

main().catch((err) => {
  console.error('[backfill] Fatal error:', err);
  process.exit(1);
});
