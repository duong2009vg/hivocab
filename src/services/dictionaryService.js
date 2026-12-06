// src/services/dictionaryService.js
// Dịch vụ tra cứu từ điển:
// Layer 0: Chuẩn hóa từ + Memory / localStorage LRU Cache (0ms)
// Layer 1: Database chính của web (Supabase public.words ~81k bản ghi — exact + lemmatization)
// Layer 2: Database AI Cache tự mở rộng (Supabase public.dictionary_ai_cache)
// Layer 3 (Fallback cuối): DeepSeek AI API (/api/dictionary -> tự lưu ngược vào DB cache)
import { supabase } from '../lib/supabaseClient.js';
import { HiAudio } from './audioService.js';

const RECENT_KEY = 'hi_dict_recent_searches';
const ENTRY_CACHE_KEY = 'hi_dict_entry_cache_v1';
const ENTRY_CACHE_MAX = 150;
const ENTRY_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

const memoryCache = new Map();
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

function readPersistentCache(cacheKey) {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ENTRY_CACHE_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    const now = Date.now();
    const hit = list.find((item) => item?.k === cacheKey && item?.v && (!item.t || now - item.t < ENTRY_CACHE_TTL_MS));
    return hit ? hit.v : null;
  } catch (_) {
    return null;
  }
}

function writePersistentCache(cacheKey, value) {
  if (!cacheKey || !value?.meaning || typeof localStorage === 'undefined') return;
  try {
    let list = [];
    const raw = localStorage.getItem(ENTRY_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    }
    const now = Date.now();
    const filtered = list.filter(
      (item) => item?.k && item.k !== cacheKey && (!item.t || now - item.t < ENTRY_CACHE_TTL_MS)
    );
    filtered.push({ k: cacheKey, v: value, t: now });
    localStorage.setItem(ENTRY_CACHE_KEY, JSON.stringify(filtered.slice(-ENTRY_CACHE_MAX)));
  } catch (_) {}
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
      .from('words')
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
 * Luồng tra cứu từ điển chuẩn xác (Database-First -> DeepSeek AI Final Fallback):
 * 0. Chuẩn hóa từ + Memory / localStorage LRU Cache (0ms)
 * 1. Supabase public.words (exact match -> lemmatization)
 * 2. Supabase public.dictionary_ai_cache (từ đã từng tra DeepSeek -> dùng lại 0đ)
 * 3. Fallback cuối: DeepSeek AI API (/api/dictionary -> tự lưu ngược vào DB cache)
 */
export async function lookupWord(rawWord) {
  const cleanWord = normalizeLookupTerm(rawWord);
  if (!cleanWord) return null;
  const cacheKey = cleanWord.toLowerCase();

  // 0. Memory Cache & Persistent localStorage Cache
  if (memoryCache.has(cacheKey)) {
    const cached = memoryCache.get(cacheKey);
    addRecentSearch(cached.word || cleanWord);
    return cached;
  }
  const persisted = readPersistentCache(cacheKey);
  if (persisted && persisted.meaning) {
    memoryCache.set(cacheKey, persisted);
    addRecentSearch(persisted.word || cleanWord);
    return persisted;
  }

  const candidates = getLemmaCandidates(cleanWord);

  // 1. Tra cứu trực tiếp trong Database chính của web (public.words: exact -> lemma)
  try {
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      const dbWords = await querySupabaseWordsOnce(candidate);
      if (Array.isArray(dbWords) && dbWords.length > 0) {
        const isLemmaMatch = candidate.toLowerCase() !== cacheKey;
        const result = formatDbRowsToResult(dbWords, candidate, isLemmaMatch ? cleanWord : null);
        memoryCache.set(cacheKey, result);
        writePersistentCache(cacheKey, result);
        addRecentSearch(result.word);
        return result;
      }
    }
  } catch (err) {
    console.warn('[dictionaryService] Supabase words lookup error:', err);
  }

  // 2. Tra cứu trong bảng cache AI của web (public.dictionary_ai_cache)
  try {
    const cachedHit = await querySupabaseAiCache(candidates, cacheKey);
    if (cachedHit?.row) {
      const matchedFrom = cachedHit.isExact ? null : cleanWord;
      const result = formatAiCacheRowToResult(cachedHit.row, cleanWord, matchedFrom);
      memoryCache.set(cacheKey, result);
      writePersistentCache(cacheKey, result);
      addRecentSearch(result.word);
      return result;
    }
  } catch (err) {
    console.warn('[dictionaryService] Supabase AI cache lookup error:', err);
  }

  // 3. Fallback cuối: Gọi DeepSeek AI API (/api/dictionary — yêu cầu đăng nhập)
  const authHeaders = await getApiAuthHeaders();
  if (!authHeaders) {
    throw new Error(`Từ "${cleanWord}" chưa có trong kho từ điển của web. Vui lòng đăng nhập để tra cứu bằng DeepSeek AI.`);
  }

  let aiErrorMessage = '';
  let shouldFallbackAiLookup = false;

  try {
    const cfRes = await fetch('/api/dictionary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ word: cleanWord }),
    });
    if (cfRes.ok) {
      const cfJson = await cfRes.json();
      if (cfJson.ok && cfJson.data) {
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
          source: cfJson.source || 'deepseek_ai',
          viSummary: fallbackMeaning,
          senses,
        };
        memoryCache.set(cacheKey, result);
        writePersistentCache(cacheKey, result);
        addRecentSearch(result.word);
        return result;
      }
      if (cfJson.error) aiErrorMessage = cfJson.error;
      shouldFallbackAiLookup = true;
    } else {
      let errJson = null;
      try {
        errJson = await cfRes.json();
      } catch (_) {}
      if (cfRes.status === 401) {
        throw new Error(errJson?.error || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tra bằng DeepSeek AI.');
      }
      if (cfRes.status === 429) {
        throw new Error(errJson?.error || 'Bạn tra cứu AI quá nhanh. Vui lòng đợi vài giây rồi thử lại.');
      }
      if (cfRes.status === 400) {
        throw new Error(errJson?.error || `Từ "${cleanWord}" không hợp lệ để tra cứu.`);
      }
      aiErrorMessage = errJson?.error || '';
      shouldFallbackAiLookup = cfRes.status >= 500;
    }
  } catch (err) {
    if (err instanceof Error && /đăng nhập|quá nhanh|không hợp lệ/i.test(err.message)) {
      throw err;
    }
    shouldFallbackAiLookup = true;
  }

  // 4. Dự phòng thứ cấp qua /api/ai-lookup (chỉ khi /api/dictionary lỗi 5xx hoặc rớt mạng)
  if (shouldFallbackAiLookup) {
    try {
      const aiRes = await fetch('/api/ai-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ word: cleanWord }),
      });
      if (aiRes.ok) {
        const aiJson = await aiRes.json();
        if (aiJson.ok && (aiJson.meaning || aiJson.phonetic)) {
          const fallbackPos = extractPos(aiJson.pos, aiJson.meaning);
          const fallbackMeaning = aiJson.meaning || '';
          const fallbackEnglishMeaning = aiJson.english_meaning || aiJson.data?.english_meaning || '';
          const fallbackExample = aiJson.example || '';
          const entries = fallbackMeaning
            ? [{ meaning: fallbackMeaning, english_meaning: fallbackEnglishMeaning, pos: fallbackPos, example: fallbackExample, example_vi: '' }]
            : [];
          const result = {
            word: cleanWord,
            phonetic: aiJson.phonetic || '',
            pos: fallbackPos,
            meaning: fallbackMeaning,
            english_meaning: fallbackEnglishMeaning,
            example: fallbackExample,
            example_vi: '',
            entries,
            source: 'deepseek_ai',
            viSummary: fallbackMeaning,
            senses: entries.map((e, idx) => ({
              id: idx + 1,
              grammar: e.pos ? `[ ${e.pos} ]` : '',
              definition_vi: e.meaning,
              definition_en: e.english_meaning || '',
              examples: e.example ? [{ en: e.example, vi: '' }] : [],
            })),
          };
          memoryCache.set(cacheKey, result);
          writePersistentCache(cacheKey, result);
          addRecentSearch(result.word);
          return result;
        }
      }
    } catch (_) {}
  }

  if (aiErrorMessage) {
    throw new Error(aiErrorMessage);
  }
  return null;
}

/**
 * Điền tự động thông tin từ vựng: ưu tiên Database của web trước, fallback DeepSeek AI (/api/ai-lookup)
 */
export async function autofillWordWithAI(rawWord) {
  const cleanWord = normalizeLookupTerm(rawWord);
  if (!cleanWord) return null;

  // 1. Kiểm tra nhanh trong Database của web (hoặc cache) trước để tiết kiệm & tức thì
  try {
    const candidates = getLemmaCandidates(cleanWord);
    const dbWords = await querySupabaseWordsOnce(candidates[0]);
    if (Array.isArray(dbWords) && dbWords.length > 0) {
      const formatted = formatDbRowsToResult(dbWords, cleanWord);
      if (formatted.meaning && formatted.phonetic) {
        return {
          word: formatted.word || cleanWord,
          phonetic: formatted.phonetic || '',
          meaning: formatted.meaning || '',
          english_meaning: formatted.english_meaning || '',
          englishMeaning: formatted.english_meaning || '',
          example: formatted.example || '',
          pos: formatted.pos || 'từ vựng',
          source: 'database',
        };
      }
    }
  } catch (_) {}

  // 2. Fallback: Gọi DeepSeek AI API (/api/ai-lookup)
  const authHeaders = await getApiAuthHeaders();
  if (authHeaders) {
    try {
      const res = await fetch('/api/ai-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ word: cleanWord }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          return {
            word: cleanWord,
            phonetic: data.phonetic || data.data?.phonetic || '',
            meaning: data.meaning || data.data?.meaning || '',
            english_meaning: data.english_meaning || data.data?.english_meaning || '',
            englishMeaning: data.english_meaning || data.data?.english_meaning || '',
            example: data.example || data.data?.example || '',
            pos: data.pos || data.data?.pos || 'từ vựng',
            source: 'deepseek_ai',
          };
        }
      }
    } catch (err) {
      console.warn('[autofillWordWithAI] DeepSeek API error:', err);
    }
  }

  // 3. Dự phòng cuối: lookupWord đầy đủ (bao gồm lemma + dictionary_ai_cache)
  const dbEntry = await lookupWord(cleanWord).catch(() => null);
  if (dbEntry) {
    return {
      word: dbEntry.word || cleanWord,
      phonetic: dbEntry.phonetic || '',
      meaning: dbEntry.meaning || '',
      english_meaning: dbEntry.english_meaning || '',
      englishMeaning: dbEntry.english_meaning || '',
      example: dbEntry.example || '',
      pos: dbEntry.pos || 'từ vựng',
      source: dbEntry.source || 'database',
    };
  }

  return null;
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
