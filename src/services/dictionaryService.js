// src/services/dictionaryService.js
// Dịch vụ tra cứu từ điển tối ưu hit-cache:
// Layer 0: In-flight dedupe + Hydrated Memory / localStorage LRU Cache (0ms, 300 từ, TTL 14 ngày)
// Layer 1: Database chính của web (Supabase public.words ~83k bản ghi — exact -> song song lemma)
// Layer 2: Database AI Cache tự mở rộng (Supabase public.dictionary_ai_cache)
// Layer 3 (Fallback AI duy nhất): /api/dictionary (Edge Cache -> Cloudflare KV -> CKEY deepseek-v4.1-flash)
import { supabase } from '../lib/supabaseClient.js';
import { HiAudio } from './audioService.js';

const RECENT_KEY = 'hi_dict_recent_searches';
const ENTRY_CACHE_KEY = 'hi_dict_entry_cache_v2';
const LEGACY_ENTRY_CACHE_KEY = 'hi_dict_entry_cache_v1';
const ENTRY_CACHE_MAX = 300;
const ENTRY_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 ngày

const memoryCache = new Map();
const inFlightLookups = new Map();
let _cacheHydrated = false;
let _aiCacheTableUnavailable = false;

const IRREGULAR_LEMMAS = {
  children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse', geese: 'goose',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad', farther: 'far', further: 'far', farthest: 'far', furthest: 'far',
  went: 'go', gone: 'go', did: 'do', done: 'do', had: 'have', made: 'make', took: 'take', taken: 'take',
  came: 'come', saw: 'see', seen: 'see', knew: 'know', known: 'know', got: 'get', gotten: 'get',
  gave: 'give', given: 'give', found: 'find', thought: 'think', told: 'tell', became: 'become',
  shown: 'show', left: 'leave', felt: 'feel', brought: 'bring', began: 'begin', begun: 'begin',
  kept: 'keep', held: 'hold', wrote: 'write', written: 'write', stood: 'stand', heard: 'hear',
  meant: 'mean', met: 'meet', ran: 'run', paid: 'pay', sat: 'sit', spoke: 'speak', spoken: 'speak',
  led: 'lead', grew: 'grow', grown: 'grow', lost: 'lose', fell: 'fall', fallen: 'fall', sent: 'send',
  built: 'build', understood: 'understand', drew: 'draw', drawn: 'draw', broke: 'break', broken: 'break',
  spent: 'spend', rose: 'rise', risen: 'rise', drove: 'drive', driven: 'drive', bought: 'buy',
  wore: 'wear', worn: 'wear', chose: 'choose', chosen: 'choose', taught: 'teach', caught: 'catch',
  ate: 'eat', eaten: 'eat', drank: 'drink', drunk: 'drink', sang: 'sing', sung: 'sing', swam: 'swim', swum: 'swim',
  flew: 'fly', flown: 'fly', threw: 'throw', thrown: 'throw', blew: 'blow', blown: 'blow',
  forgot: 'forget', forgotten: 'forget', forgave: 'forgive', forgiven: 'forgive',
  slept: 'sleep', swept: 'sweep', wept: 'weep', bent: 'bend', lent: 'lend',
  sold: 'sell', fought: 'fight', sought: 'seek', dealt: 'deal', dreamed: 'dream', dreamt: 'dream',
  learned: 'learn', learnt: 'learn', burned: 'burn', burnt: 'burn', hung: 'hang', dug: 'dig',
  stuck: 'stick', struck: 'strike', won: 'win', spun: 'spin', hid: 'hide', hidden: 'hide',
  bit: 'bite', bitten: 'bite', rode: 'ride', ridden: 'ride', shook: 'shake', shaken: 'shake',
  stole: 'steal', stolen: 'steal', woke: 'wake', woken: 'wake', froze: 'freeze', frozen: 'freeze',
  torn: 'tear', tore: 'tear', swore: 'swear', sworn: 'swear', bore: 'bear', borne: 'bear',
  laid: 'lay', lain: 'lie', lit: 'light', fed: 'feed', fled: 'flee', bred: 'breed',
  clung: 'cling', flung: 'fling', slung: 'sling', stung: 'sting', swung: 'swing', wrung: 'wring',
  shrank: 'shrink', shrunk: 'shrink', sank: 'sink', sunk: 'sink', sprang: 'spring', sprung: 'spring',
  stank: 'stink', stunk: 'stink', bled: 'bleed', sped: 'speed', crept: 'creep', knelt: 'kneel',
};

export function normalizeLookupTerm(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const collapsed = raw
    .replace(/[\u2018\u2019\u201B\u0060]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
  const stripped = collapsed.replace(/^[^A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF]+|[^A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF']+$/g, '').trim();
  return (stripped || collapsed).slice(0, 80);
}

export function getLemmaCandidates(word) {
  const clean = normalizeLookupTerm(word);
  if (!clean) return [];
  const lower = clean.toLowerCase();
  const out = [clean];
  const seen = new Set([lower]);

  const add = (candidate) => {
    const c = String(candidate || '').trim();
    const lc = c.toLowerCase();
    if (c && c.length >= 2 && !seen.has(lc)) {
      seen.add(lc);
      out.push(c);
    }
  };

  // Multi-word phrase: only try basic possessive / plural trim on last word
  if (lower.includes(' ')) {
    if (lower.endsWith("'s") && lower.length > 4) add(lower.slice(0, -2));
    return out;
  }

  if (lower.length < 3) return out;
  if (lower.endsWith("'s") && lower.length > 3) add(lower.slice(0, -2));

  if (IRREGULAR_LEMMAS[lower]) add(IRREGULAR_LEMMAS[lower]);

  if (lower.endsWith('ies') && lower.length > 4) add(lower.slice(0, -3) + 'y');
  if (lower.endsWith('ied') && lower.length > 4) add(lower.slice(0, -3) + 'y');
  if (lower.endsWith('ier') && lower.length > 4) add(lower.slice(0, -3) + 'y');
  if (lower.endsWith('iest') && lower.length > 5) add(lower.slice(0, -4) + 'y');
  if (lower.endsWith('ves') && lower.length > 4) {
    add(lower.slice(0, -3) + 'f');
    add(lower.slice(0, -3) + 'fe');
  }
  if (lower.endsWith('ing') && lower.length > 5) {
    const stem = lower.slice(0, -3);
    add(stem);
    add(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
    if (stem.endsWith('y') && stem.length >= 2) {
      add(stem.slice(0, -1) + 'ie');
    }
  }
  if (lower.endsWith('ed') && lower.length > 4) {
    const stem = lower.slice(0, -2);
    add(stem);
    add(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
  }
  if (lower.endsWith('es') && lower.length > 4) {
    add(lower.slice(0, -2));
    add(lower.slice(0, -1));
  }
  if (lower.endsWith('s') && !lower.endsWith('ss') && !lower.endsWith('us') && !lower.endsWith('is') && lower.length > 3) {
    add(lower.slice(0, -1));
  }
  if (lower.endsWith('er') && lower.length > 4) {
    const stem = lower.slice(0, -2);
    add(stem);
    add(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
  }
  if (lower.endsWith('est') && lower.length > 5) {
    const stem = lower.slice(0, -3);
    add(stem);
    add(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
  }

  return out.slice(0, 5);
}

function hydratePersistentCache() {
  if (_cacheHydrated || typeof localStorage === 'undefined') return;
  _cacheHydrated = true;
  const now = Date.now();
  const keysToRead = [LEGACY_ENTRY_CACHE_KEY, ENTRY_CACHE_KEY];
  for (const storageKey of keysToRead) {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) continue;
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (item?.k && item?.v?.meaning && (!item.t || now - item.t < ENTRY_CACHE_TTL_MS)) {
          memoryCache.set(item.k, { value: item.v, ts: item.t || now });
        }
      }
    } catch {
      // Ignore corrupt local cache
    }
  }
}

function readClientCache(cacheKey) {
  hydratePersistentCache();
  const entry = memoryCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.ts >= ENTRY_CACHE_TTL_MS) {
    memoryCache.delete(cacheKey);
    return null;
  }
  // Refresh LRU order
  memoryCache.delete(cacheKey);
  memoryCache.set(cacheKey, entry);
  return entry.value;
}

function flushPersistentCache() {
  if (typeof localStorage === 'undefined') return;
  try {
    const now = Date.now();
    const entries = [];
    for (const [k, entry] of memoryCache.entries()) {
      if (entry?.value?.meaning && now - entry.ts < ENTRY_CACHE_TTL_MS) {
        entries.push({ k, v: entry.value, t: entry.ts });
      }
    }
    const trimmed = entries.slice(-ENTRY_CACHE_MAX);
    if (memoryCache.size > ENTRY_CACHE_MAX) {
      memoryCache.clear();
      for (const item of trimmed) {
        memoryCache.set(item.k, { value: item.v, ts: item.t });
      }
    }
    localStorage.setItem(ENTRY_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function writeClientCache(cacheKey, value) {
  if (!cacheKey || !value?.meaning) return;
  hydratePersistentCache();
  const now = Date.now();
  memoryCache.delete(cacheKey);
  memoryCache.set(cacheKey, { value, ts: now });

  // Lưu thêm khóa chuẩn hóa theo từ gốc (VD: tra "running" -> cache luôn "run" nếu khớp lemma)
  const canonicalKey = String(value.word || '').trim().toLowerCase();
  if (canonicalKey && canonicalKey !== cacheKey && !memoryCache.has(canonicalKey)) {
    const canonicalValue = value.matchedFrom ? { ...value, matchedFrom: undefined } : value;
    memoryCache.set(canonicalKey, { value: canonicalValue, ts: now });
  }

  flushPersistentCache();
}

function cleanMeaning(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/^(\([a-zA-Z\s.]+\)|\[[a-zA-Z\s.]+\])\s*/, '').trim();
}

function extractPos(rawPos, rawMeaning) {
  if (rawPos && typeof rawPos === 'string' && rawPos.trim()) {
    const tag = rawPos.trim().toLowerCase().replace(/\.$/, '');
    if (tag === 'v') return 'verb';
    if (tag === 'n') return 'noun';
    if (tag === 'adj') return 'adjective';
    if (tag === 'adv') return 'adverb';
    if (tag === 'prep') return 'preposition';
    if (tag === 'conj') return 'conjunction';
    return tag;
  }
  if (!rawMeaning || typeof rawMeaning !== 'string') return 'từ vựng';
  const m = rawMeaning.match(/^\(([a-zA-Z\s.]+)\)/);
  if (m && m[1]) {
    const tag = m[1].toLowerCase().trim().replace(/\.$/, '');
    if (tag === 'v') return 'verb';
    if (tag === 'n') return 'noun';
    if (tag === 'adj') return 'adjective';
    if (tag === 'adv') return 'adverb';
    if (tag === 'prep') return 'preposition';
    if (tag === 'conj') return 'conjunction';
    return tag;
  }
  return 'từ vựng';
}

function formatDbRowsToResult(dbWords, fallbackWord, matchedFrom = null) {
  const main = dbWords.find((w) => w.english_meaning && w.phonetic && w.example_sentence)
    || dbWords.find((w) => w.phonetic && w.example_sentence)
    || dbWords.find((w) => w.meaning)
    || dbWords[0];
  const phonetic = main.phonetic || dbWords.find((w) => w.phonetic)?.phonetic || '';
  const pos = extractPos(main.pos, main.meaning);
  const meaning = cleanMeaning(main.meaning);
  const englishMeaning = main.english_meaning || dbWords.find((w) => w.english_meaning)?.english_meaning || '';
  const example = main.example_sentence || dbWords.find((w) => w.example_sentence)?.example_sentence || '';

  const entries = [];
  const seen = new Set();
  for (const item of dbWords) {
    const cMean = cleanMeaning(item.meaning);
    const cEnMean = String(item.english_meaning || '').trim();
    if (cMean && !seen.has(`${cMean.toLowerCase()}::${cEnMean.toLowerCase()}`)) {
      seen.add(`${cMean.toLowerCase()}::${cEnMean.toLowerCase()}`);
      entries.push({
        meaning: cMean,
        english_meaning: cEnMean,
        pos: extractPos(item.pos, item.meaning),
        example: item.example_sentence || '',
        example_vi: '',
      });
    }
  }

  const finalEntries = entries.length > 0
    ? entries
    : [{ meaning, english_meaning: englishMeaning, pos, example, example_vi: '' }];

  return {
    word: main.word || fallbackWord,
    ...(matchedFrom ? { matchedFrom } : {}),
    phonetic,
    pos,
    meaning,
    english_meaning: englishMeaning,
    example,
    example_vi: '',
    entries: finalEntries,
    source: 'database',
    viSummary: meaning,
    senses: finalEntries.map((e, idx) => ({
      id: idx + 1,
      grammar: e.pos ? `[ ${e.pos} ]` : '',
      definition_vi: e.meaning,
      definition_en: e.english_meaning || '',
      examples: e.example ? [{ en: e.example, vi: '' }] : [],
    })),
  };
}

function formatAiCacheRowToResult(row, fallbackWord, matchedFrom = null) {
  const pos = extractPos(row.pos, row.meaning);
  const meaning = cleanMeaning(row.meaning) || String(row.meaning || '').trim();
  const englishMeaning = String(row.english_meaning || '').trim();
  const example = String(row.example || '').trim();
  const exampleVi = String(row.example_vi || '').trim();
  const rawEntries = Array.isArray(row.entries) && row.entries.length > 0
    ? row.entries
    : [{ meaning, english_meaning: englishMeaning, pos, example, example_vi: exampleVi }];
  const rawSenses = Array.isArray(row.senses) && row.senses.length > 0
    ? row.senses
    : rawEntries.map((e, idx) => ({
        id: idx + 1,
        grammar: e.pos ? `[ ${e.pos} ]` : '',
        definition_vi: e.meaning,
        definition_en: e.english_meaning || '',
        examples: e.example ? [{ en: e.example, vi: e.example_vi || '' }] : [],
      }));

  return {
    word: row.word || fallbackWord,
    ...(matchedFrom ? { matchedFrom } : {}),
    phonetic: row.phonetic || '',
    pos,
    ...(row.cefr ? { cefr: row.cefr } : {}),
    meaning,
    english_meaning: englishMeaning,
    example,
    example_vi: exampleVi,
    entries: rawEntries,
    source: 'database_cache',
    viSummary: meaning,
    senses: rawSenses,
  };
}

async function querySupabaseWordsOnce(candidate) {
  const rpcRes = await supabase.rpc('lookup_dictionary_word_v2', { p_word: candidate });
  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    return rpcRes.data;
  }
  if (rpcRes.error) {
    const tableRes = await supabase
      .from('lexicon')
      .select('id, word, meaning, english_meaning, pos, phonetic, example_sentence')
      .ilike('word', candidate)
      .limit(6);
    if (!tableRes.error && Array.isArray(tableRes.data)) {
      return tableRes.data;
    }
  }
  return [];
}

async function querySupabaseAiCache(candidates, exactLower) {
  if (_aiCacheTableUnavailable || !candidates.length) return null;
  const lowerCandidates = [...new Set(candidates.map((c) => c.toLowerCase()))];
  try {
    const { data, error } = await supabase
      .from('dictionary_ai_cache')
      .select('word_lower, word, phonetic, pos, cefr, meaning, english_meaning, example, example_vi, entries, senses, provider')
      .in('word_lower', lowerCandidates)
      .limit(lowerCandidates.length);
    if (error) {
      const code = String(error.code || '');
      const msg = String(error.message || '');
      if (code === '42P01' || code === 'PGRST205' || /does not exist|schema cache/i.test(msg)) {
        _aiCacheTableUnavailable = true;
      }
      return null;
    }
    if (!Array.isArray(data) || data.length === 0) return null;
    const exactHit = data.find((r) => r.word_lower === exactLower && r.meaning);
    if (exactHit) return { row: exactHit, isExact: true };
    for (const lc of lowerCandidates) {
      const hit = data.find((r) => r.word_lower === lc && r.meaning);
      if (hit) return { row: hit, isExact: hit.word_lower === exactLower };
    }
    return null;
  } catch (_) {
    return null;
  }
}

export function getRecentSearches() {
  if (typeof localStorage === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch (_) {
    return [];
  }
}

export function addRecentSearch(word) {
  if (!word || typeof localStorage === 'undefined') return;
  const clean = word.trim();
  if (!clean) return;
  try {
    const current = getRecentSearches().filter((w) => w.toLowerCase() !== clean.toLowerCase());
    current.unshift(clean);
    localStorage.setItem(RECENT_KEY, JSON.stringify(current.slice(0, 15)));
  } catch (_) {}
}

export function removeRecentSearch(word) {
  if (!word || typeof localStorage === 'undefined') return;
  try {
    const current = getRecentSearches().filter((w) => w.toLowerCase() !== word.toLowerCase());
    localStorage.setItem(RECENT_KEY, JSON.stringify(current));
  } catch (_) {}
}

export function clearRecentSearches() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch (_) {}
}

export function getRecentSearchDetails() {
  const words = getRecentSearches();
  if (!words.length) return [];
  hydratePersistentCache();
  return words.map((word) => {
    const cached = readClientCache(String(word || '').trim().toLowerCase());
    return {
      word,
      phonetic: cached?.phonetic || '',
      pos: cached?.pos || '',
      meaning: cached?.meaning || cached?.viSummary || '',
    };
  });
}

export function playWordAudio(word, rate = 0.9, lang = 'en') {
  if (!word || typeof window === 'undefined') return;
  try {
    return HiAudio.playWord(word, rate, lang);
  } catch (err) {
    console.warn('[dictionaryService] Audio error:', err);
  }
}

async function getApiAuthHeaders() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : null;
  } catch {
    return null;
  }
}

/**
 * Tìm gợi ý chính tả gần đúng từ kho từ điển khi từ nhập vào không khớp.
 */
export async function findSpellingSuggestions(rawWord) {
  const clean = normalizeLookupTerm(rawWord).toLowerCase();
  if (!clean || clean.length < 2) return [];
  const prefixes = [];
  if (clean.length >= 5) prefixes.push(clean.slice(0, clean.length - 1));
  if (clean.length >= 4) prefixes.push(clean.slice(0, Math.max(3, clean.length - 2)));
  if (clean.length >= 3) prefixes.push(clean.slice(0, 3));
  prefixes.push(clean.slice(0, 2));

  const seenPrefixes = new Set();
  for (const prefix of prefixes) {
    if (!prefix || prefix.length < 2 || seenPrefixes.has(prefix)) continue;
    seenPrefixes.add(prefix);
    try {
      const rpcRes = await supabase.rpc('search_dictionary_suggestions', { p_prefix: prefix });
      if (!rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length > 0) {
        const seen = new Set();
        const unique = [];
        for (const row of rpcRes.data) {
          const w = String(row?.word || '').trim();
          const lw = w.toLowerCase();
          if (w && lw !== clean && !seen.has(lw)) {
            seen.add(lw);
            unique.push({ word: w, meaning: cleanMeaning(row.meaning) });
          }
          if (unique.length >= 5) break;
        }
        if (unique.length > 0) return unique;
      }
    } catch (_) {}
  }
  return [];
}

/**
 * Luồng tra cứu từ điển chuẩn xác (App DB First -> CKEY deepseek-v4.1-flash Final Fallback):
 * 0. In-flight dedupe + Hydrated Memory / localStorage LRU Cache (0ms)
 * 1. Supabase public.words (exact match -> song song lemmatization)
 * 2. Supabase public.dictionary_ai_cache (từ đã từng tra AI -> dùng lại 0đ)
 * 3. Fallback AI duy nhất: /api/dictionary (Edge Cache -> Cloudflare KV -> CKEY deepseek-v4.1-flash)
 */
export async function lookupWord(rawWord) {
  const cleanWord = normalizeLookupTerm(rawWord);
  if (!cleanWord) return null;
  const cacheKey = cleanWord.toLowerCase();

  // 0. Hydrated Memory & Persistent localStorage LRU Cache (0ms)
  const cached = readClientCache(cacheKey);
  if (cached) {
    addRecentSearch(cached.word || cleanWord);
    return cached;
  }

  // Dedupe concurrent lookups for the same word
  if (inFlightLookups.has(cacheKey)) {
    return inFlightLookups.get(cacheKey);
  }

  const lookupPromise = (async () => {
    const candidates = getLemmaCandidates(cleanWord);

    // 1. Tra cứu trực tiếp trong Database chính của web (public.words: exact -> song song lemma)
    try {
      const exactRows = await querySupabaseWordsOnce(candidates[0]);
      if (Array.isArray(exactRows) && exactRows.length > 0) {
        const result = formatDbRowsToResult(exactRows, candidates[0], null);
        writeClientCache(cacheKey, result);
        addRecentSearch(result.word);
        return result;
      }

      if (candidates.length > 1) {
        const lemmaCandidates = candidates.slice(1);
        const lemmaResults = await Promise.all(
          lemmaCandidates.map((cand) => querySupabaseWordsOnce(cand).catch(() => []))
        );
        for (let i = 0; i < lemmaCandidates.length; i++) {
          const rows = lemmaResults[i];
          if (Array.isArray(rows) && rows.length > 0) {
            const matchedCandidate = lemmaCandidates[i];
            const result = formatDbRowsToResult(rows, matchedCandidate, cleanWord);
            writeClientCache(cacheKey, result);
            addRecentSearch(result.word);
            return result;
          }
        }
      }
    } catch (err) {
      console.warn('[dictionaryService] Supabase words lookup error:', err);
    }

    // 2. Tra cứu trong bảng cache AI của web (public.dictionary_ai_cache — 1 query cho tất cả candidates)
    try {
      const cachedHit = await querySupabaseAiCache(candidates, cacheKey);
      if (cachedHit?.row) {
        const matchedFrom = cachedHit.isExact ? null : cleanWord;
        const result = formatAiCacheRowToResult(cachedHit.row, cleanWord, matchedFrom);
        writeClientCache(cacheKey, result);
        addRecentSearch(result.word);
        return result;
      }
    } catch (err) {
      console.warn('[dictionaryService] Supabase AI cache lookup error:', err);
    }

    // 3. Fallback AI duy nhất: /api/dictionary (Edge Cache -> KV -> CKEY deepseek-v4.1-flash)
    const authHeaders = await getApiAuthHeaders();
    if (!authHeaders) {
      throw new Error(`Từ "${cleanWord}" chưa có trong kho từ điển của web. Vui lòng đăng nhập để tra cứu bằng AI.`);
    }

    const cfRes = await fetch('/api/dictionary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ word: cleanWord }),
    });

    let cfJson = null;
    try {
      cfJson = await cfRes.json();
    } catch {
      cfJson = null;
    }

    if (!cfRes.ok) {
      if (cfRes.status === 401) {
        throw new Error(cfJson?.error || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tra bằng AI.');
      }
      if (cfRes.status === 429) {
        throw new Error(cfJson?.error || 'Bạn tra cứu AI quá nhanh. Vui lòng đợi vài giây rồi thử lại.');
      }
      if (cfRes.status === 400) {
        throw new Error(cfJson?.error || `Từ "${cleanWord}" không hợp lệ để tra cứu.`);
      }
      throw new Error(cfJson?.error || 'Không thể tra cứu bằng AI lúc này. Vui lòng thử lại sau.');
    }

    if (!cfJson?.ok || !cfJson?.data) {
      throw new Error(cfJson?.error || 'Không nhận được kết quả hợp lệ từ dịch vụ tra cứu AI.');
    }

    const d = cfJson.data;
    const fallbackPos = extractPos(d.pos, d.meaning);
    const fallbackMeaning = d.meaning || d.viSummary || '';
    const fallbackEnglishMeaning = d.english_meaning || d.englishMeaning || d.entries?.[0]?.english_meaning || '';
    const fallbackExample = d.example || '';
    const fallbackExampleVi = d.example_vi || '';
    const entries =
      Array.isArray(d.entries) && d.entries.length > 0
        ? d.entries
        : fallbackMeaning
          ? [{ meaning: fallbackMeaning, english_meaning: fallbackEnglishMeaning, pos: fallbackPos, example: fallbackExample, example_vi: fallbackExampleVi }]
          : [];
    const senses =
      Array.isArray(d.senses) && d.senses.length > 0
        ? d.senses
        : entries.map((e, idx) => ({
            id: idx + 1,
            grammar: e.pos ? `[ ${e.pos} ]` : '',
            definition_vi: e.meaning,
            definition_en: e.english_meaning || '',
            examples: e.example ? [{ en: e.example, vi: e.example_vi || '' }] : [],
          }));
    const result = {
      word: d.word || cleanWord,
      phonetic: d.phonetic || '',
      pos: fallbackPos,
      ...(d.cefr ? { cefr: d.cefr } : {}),
      meaning: fallbackMeaning,
      english_meaning: fallbackEnglishMeaning,
      example: fallbackExample,
      example_vi: fallbackExampleVi,
      entries,
      source: cfJson.source || 'ckey_deepseek',
      viSummary: fallbackMeaning,
      senses,
    };

    writeClientCache(cacheKey, result);
    addRecentSearch(result.word);
    return result;
  })();

  inFlightLookups.set(cacheKey, lookupPromise);
  try {
    return await lookupPromise;
  } finally {
    inFlightLookups.delete(cacheKey);
  }
}

/**
 * Điền tự động thông tin từ vựng: tái sử dụng toàn bộ luồng cache + App DB + CKEY AI của lookupWord
 */
export async function autofillWordWithAI(rawWord) {
  const cleanWord = normalizeLookupTerm(rawWord);
  if (!cleanWord) return null;

  const entry = await lookupWord(cleanWord).catch(() => null);
  if (!entry) return null;

  return {
    word: entry.word || cleanWord,
    phonetic: entry.phonetic || '',
    meaning: entry.meaning || '',
    english_meaning: entry.english_meaning || '',
    englishMeaning: entry.english_meaning || '',
    example: entry.example || '',
    pos: entry.pos || 'từ vựng',
    source: entry.source || 'database',
  };
}

// Gắn vào window.HiDict cho tương thích ngược
if (typeof window !== 'undefined') {
  window.HiDict = {
    lookupWord,
    autofillWordWithAI,
    normalizeLookupTerm,
    getLemmaCandidates,
    findSpellingSuggestions,
    getRecentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    playWordAudio,
  };
}

export default {
  lookupWord,
  autofillWordWithAI,
  normalizeLookupTerm,
  getLemmaCandidates,
  findSpellingSuggestions,
  getRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
  playWordAudio,
};
