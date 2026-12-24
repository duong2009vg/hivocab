// src/services/wordCraftPackLoader.js
// Lazy-loads verified CEFR A1–C2 Word Craft packs from /data/wordcraft/*.json
// with in-memory caching & in-flight deduplication to keep the main JS bundle lean.

let manifestCache = null;
let manifestPromise = null;
const stageCache = new Map();
const stagePromises = new Map();

export async function loadWordCraftManifest() {
  if (manifestCache) return manifestCache;
  if (manifestPromise) return manifestPromise;

  // Always revalidate manifest.json (ETag/304) so updated stage hashes take effect immediately after deploy
  manifestPromise = fetch('/data/wordcraft/manifest.json', { cache: 'no-cache' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Không tải được manifest Word Craft (HTTP ${res.status})`);
      const data = await res.json();
      manifestCache = data;
      return data;
    })
    .finally(() => {
      manifestPromise = null;
    });

  return manifestPromise;
}

export async function loadWordCraftStagePack(stageId, hash = '') {
  const safeId = String(stageId || 'a1').toLowerCase();
  if (stageCache.has(safeId)) return stageCache.get(safeId);
  if (stagePromises.has(safeId)) return stagePromises.get(safeId);

  const qs = hash ? `?v=${encodeURIComponent(hash)}` : '';
  const url = `/data/wordcraft/stage-${safeId}.json${qs}`;
  const req = fetch(url, { cache: 'force-cache' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Không tải được chặng ${safeId.toUpperCase()} (HTTP ${res.status})`);
      const data = await res.json();
      stageCache.set(safeId, data);
      return data;
    })
    .finally(() => {
      stagePromises.delete(safeId);
    });

  stagePromises.set(safeId, req);
  return req;
}

export function getCachedStagePack(stageId) {
  return stageCache.get(String(stageId || '').toLowerCase()) || null;
}

export function getAllLoadedStagePacks() {
  return Array.from(stageCache.values());
}

export const SOURCE_LABELS = {
  'oewn-2026': 'Open English WordNet 2026',
  'morphynet-en': 'MorphyNet (SIGMORPHON)',
  'unimorph-eng': 'UniMorph English',
  'cefrj-octanove': 'CEFR-J / Octanove',
  'ipa-dict': 'Open IPA Dict',
  'hivocab-curated': 'HiVocab Curated',
};
