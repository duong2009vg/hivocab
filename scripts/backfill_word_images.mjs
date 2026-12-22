// scripts/backfill_word_images.mjs
// Resumable batch image backfill for HiVocab concrete vocabulary words.
// Uses the shared evaluateVisualizability() filter and populates R2 (hivocab-images/words/*) + Supabase word_image_cache
// via the live /api/word-image endpoint (respecting Pixabay 100 req/min rate limit).
//
// Usage:
//   $env:SUPABASE_URL="https://swehdtrqjyklmsefkjdf.supabase.co"
//   $env:SUPABASE_ANON_KEY="..."
//   node scripts/backfill_word_images.mjs --limit 500 --delay 750

import { evaluateVisualizability } from '../src/utils/wordImageFilter.js';

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

const API_BASE = String(getArg('api', 'https://hivocab.site')).replace(/\/+$/, '');
const LIMIT = Math.max(1, Number(getArg('limit', '300')) || 300);
const DELAY_MS = Math.max(650, Number(getArg('delay', '750')) || 750);
const SUPABASE_URL = String(process.env.SUPABASE_URL || 'https://swehdtrqjyklmsefkjdf.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

if (!SUPABASE_KEY) {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY env var.');
  process.exit(1);
}

async function fetchCandidateWords(batchSize = 2000) {
  const url = `${SUPABASE_URL}/rest/v1/words?select=word,pos&image_url=is.null&order=id.asc&limit=${batchSize}`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Accept: 'application/json',
    },
  });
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
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          Accept: 'application/json',
        },
      }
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

async function main() {
  console.log(`[backfill] Fetching existing cache keys and candidate words (limit=${LIMIT}, delay=${DELAY_MS}ms)...`);
  const [cachedKeys, rawWords] = await Promise.all([fetchCachedKeys(), fetchCandidateWords(LIMIT * 4)]);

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
    uniqueQueue.push({ word: row.word, pos: row.pos || '', key: ev.key });
    if (uniqueQueue.length >= LIMIT) break;
  }

  console.log(
    `[backfill] Queued ${uniqueQueue.length} concrete words (skipped ${skippedAbstract} abstract/function words, ${cachedKeys.size} already cached).`
  );

  let ready = 0;
  let noMatch = 0;
  let errors = 0;

  for (let i = 0; i < uniqueQueue.length; i++) {
    const item = uniqueQueue[i];
    const qs = new URLSearchParams({ word: item.word, ...(item.pos ? { pos: item.pos } : {}) });
    try {
      const res = await fetch(`${API_BASE}/api/word-image?${qs.toString()}`);
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        if (data.imageUrl) ready++;
        else noMatch++;
      } else {
        errors++;
      }
    } catch {
      errors++;
    }

    if ((i + 1) % 25 === 0 || i === uniqueQueue.length - 1) {
      console.log(
        `[backfill] Progress ${i + 1}/${uniqueQueue.length} | ready=${ready} | no_match=${noMatch} | errors=${errors}`
      );
    }

    if (i < uniqueQueue.length - 1) {
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
  }
}

main().catch((err) => {
  console.error('[backfill] Fatal error:', err);
  process.exit(1);
});
