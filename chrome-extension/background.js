const APP_URL           = 'https://hivocab.site';
const API_BASE_URL      = 'https://hivocab.site/api';
const SUPABASE_URL      = 'https://swehdtrqjyklmsefkjdf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3ZWhkdHJxanlrbG1zZWZramRmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgzOTc4MDcsImV4cCI6MjA5Mzk3MzgwN30.dXRhEmvS8J21aJ3dwZ4jHaWuKbhNw2yys90YTIop2EU';

const SESSION_KEY         = 'hivocab_session';
const CACHE_STORAGE_KEY   = 'hivocab_lookup_cache_v2';
const HISTORY_STORAGE_KEY = 'hivocab_lookup_history_v1';
const CACHE_MAX_ITEMS     = 400;
const HISTORY_MAX_ITEMS   = 60;
const CACHE_TTL_MS        = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_INPUT_LEN       = 1200;

// ── Persistent Session storage (survives browser restart, migrates from session) ──

async function saveSession(session) {
    await Promise.allSettled([
        chrome.storage.local.set({ [SESSION_KEY]: session }),
        chrome.storage.session?.set({ [SESSION_KEY]: session }),
    ]);
}

async function clearSession() {
    await Promise.allSettled([
        chrome.storage.local.remove(SESSION_KEY),
        chrome.storage.session?.remove(SESSION_KEY),
    ]);
}

async function getSession() {
    const localData = await chrome.storage.local.get(SESSION_KEY).catch(() => ({}));
    if (localData?.[SESSION_KEY]?.access_token) {
        return localData[SESSION_KEY];
    }
    const sessData = await chrome.storage.session?.get(SESSION_KEY).catch(() => ({}));
    if (sessData?.[SESSION_KEY]?.access_token) {
        await chrome.storage.local.set({ [SESSION_KEY]: sessData[SESSION_KEY] }).catch(() => {});
        return sessData[SESSION_KEY];
    }
    return null;
}

// ── Persistent LRU Lookup Cache (0ms instant hits across all tabs & restarts) ──

let _cacheMap = null;
let _cachePersistTimer = null;

async function ensureCacheLoaded() {
    if (_cacheMap) return _cacheMap;
    _cacheMap = new Map();
    try {
        const stored = await chrome.storage.local.get(CACHE_STORAGE_KEY);
        const list = Array.isArray(stored?.[CACHE_STORAGE_KEY]) ? stored[CACHE_STORAGE_KEY] : [];
        const now = Date.now();
        for (const entry of list) {
            if (entry?.k && entry?.v && (!entry.t || now - entry.t < CACHE_TTL_MS)) {
                _cacheMap.set(entry.k, { v: entry.v, t: entry.t || now });
            }
        }
    } catch (_) {}
    return _cacheMap;
}

function scheduleCachePersist() {
    if (_cachePersistTimer) return;
    _cachePersistTimer = setTimeout(async () => {
        _cachePersistTimer = null;
        if (!_cacheMap) return;
        try {
            const arr = [];
            for (const [k, item] of _cacheMap.entries()) {
                arr.push({ k, v: item.v, t: item.t });
            }
            const trimmed = arr.slice(-CACHE_MAX_ITEMS);
            await chrome.storage.local.set({ [CACHE_STORAGE_KEY]: trimmed });
        } catch (_) {}
    }, 800);
}

async function getCachedLookup(cacheKey) {
    const map = await ensureCacheLoaded();
    const item = map.get(cacheKey);
    if (!item) return null;
    if (Date.now() - item.t > CACHE_TTL_MS) {
        map.delete(cacheKey);
        return null;
    }
    // Refresh LRU recency
    map.delete(cacheKey);
    map.set(cacheKey, item);
    return item.v;
}

async function setCachedLookup(cacheKey, value) {
    if (!cacheKey || !value?.meaning) return;
    const map = await ensureCacheLoaded();
    map.delete(cacheKey);
    map.set(cacheKey, { v: value, t: Date.now() });
    if (map.size > CACHE_MAX_ITEMS) {
        const oldestKey = map.keys().next().value;
        if (oldestKey) map.delete(oldestKey);
    }
    scheduleCachePersist();
}

// ── Login window ID ──────────────────────────────────────────────────────────

async function getLoginWindowId() {
    const data = await chrome.storage.session?.get('loginWindowId').catch(() => ({}));
    return data?.loginWindowId ?? null;
}

async function setLoginWindowId(id) {
    if (id === null) {
        await chrome.storage.session?.remove('loginWindowId').catch(() => {});
    } else {
        await chrome.storage.session?.set({ loginWindowId: id }).catch(() => {});
    }
}

chrome.windows.onRemoved.addListener(async (removedWinId) => {
    const currentId = await getLoginWindowId();
    if (currentId === removedWinId) {
        await setLoginWindowId(null);
    }
});

// ── Token management (auto-refresh, tab sync & Supabase fallback) ─────────────

async function refreshSessionToken(session) {
    if (!session?.refresh_token) return null;

    // 1. Try backend API
    try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: session.refresh_token }),
        }, 3500);
        if (res?.ok) {
            const data = await res.json().catch(() => null);
            if (data?.ok && data?.access_token) {
                await saveSession({
                    access_token:  data.access_token,
                    refresh_token: data.refresh_token || session.refresh_token,
                    expires_at:    data.expires_at,
                });
                return data.access_token;
            }
        }
    } catch (_) {}

    // 2. Direct Supabase Auth REST fallback
    try {
        const sbRes = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({ refresh_token: session.refresh_token }),
        }, 3500);
        if (sbRes?.ok) {
            const data = await sbRes.json().catch(() => null);
            if (data?.access_token) {
                await saveSession({
                    access_token:  data.access_token,
                    refresh_token: data.refresh_token || session.refresh_token,
                    expires_at:    data.expires_at,
                });
                return data.access_token;
            }
        } else if (sbRes && (sbRes.status === 400 || sbRes.status === 401)) {
            await clearSession();
            return null;
        }
    } catch (_) {}

    return null;
}

async function getValidToken({ forceRefresh = false, syncTabs = true } = {}) {
    let session = await getSession();
    if (!session?.access_token && syncTabs) {
        await trySyncFromOpenTabs();
        session = await getSession();
    }
    if (!session?.access_token) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const isExpiringSoon = session.expires_at && (session.expires_at - nowSec) < 300;

    if (!forceRefresh && !isExpiringSoon) return session.access_token;

    if (session.refresh_token) {
        const refreshed = await refreshSessionToken(session);
        if (refreshed) return refreshed;
    }

    if (!forceRefresh && session.expires_at && (session.expires_at - nowSec) > 0) {
        return session.access_token;
    }

    if (syncTabs) {
        const synced = await trySyncFromOpenTabs();
        if (synced && synced !== session.access_token) return synced;
    }

    await clearSession();
    return null;
}

function getUserIdFromToken(token) {
    try {
        const parts = String(token || '').split('.');
        if (parts.length < 2) return null;
        let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        const json = atob(b64);
        const payload = JSON.parse(json);
        return typeof payload?.sub === 'string' && payload.sub.trim() ? payload.sub.trim() : null;
    } catch (_) {
        return null;
    }
}

async function resolveCurrentUserId(token) {
    const sub = getUserIdFromToken(token);
    if (sub) return sub;
    try {
        const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/user`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'apikey': SUPABASE_ANON_KEY,
            },
            cache: 'no-store',
        }, 4000);
        if (res?.ok) {
            const u = await res.json().catch(() => null);
            if (u?.id) return String(u.id).trim();
        }
    } catch (_) {}
    return null;
}

// Fast non-blocking peek for lookup path (never scans all tabs when not needed!)
async function peekCachedToken() {
    const session = await getSession();
    if (!session?.access_token) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at && (session.expires_at - nowSec) <= 30) {
        return refreshSessionToken(session);
    }
    return session.access_token;
}

async function trySyncFromOpenTabs() {
    try {
        const tabs = await chrome.tabs.query({});
        for (const tab of tabs) {
            if (!tab.id || !tab.url) continue;
            let isHiVocab = false;
            try {
                const parsedUrl = new URL(tab.url);
                const protocol = parsedUrl.protocol;
                const hostname = parsedUrl.hostname.toLowerCase();
                const isHttps = protocol === 'https:';

                if (isHttps && (hostname === 'hivocab.site' || hostname.endsWith('.hivocab.site'))) {
                    isHiVocab = true;
                }
            } catch (_) {
                continue;
            }
            if (!isHiVocab) continue;

            try {
                const results = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: () => {
                        try {
                            const sbKey = 'sb-swehdtrqjyklmsefkjdf-auth-token';
                            const raw = localStorage.getItem(sbKey);
                            if (!raw) return null;
                            const parsed = JSON.parse(raw);
                            return parsed?.access_token ? {
                                access_token:  parsed.access_token,
                                refresh_token: parsed.refresh_token || null,
                                expires_at:    parsed.expires_at    || null,
                            } : null;
                        } catch (_) {
                            return null;
                        }
                    }
                });
                const session = results?.[0]?.result;
                if (session?.access_token) {
                    await saveSession(session);
                    return session.access_token;
                }
            } catch (_) {}
        }
    } catch (_) {}
    return null;
}

// ── Network & Abort helpers ──────────────────────────────────────────────────

const VALID_DICT_WORD_RE = /^[A-Za-z0-9][A-Za-z0-9\s\-'.]{0,79}$/;
const VIETNAMESE_CHAR_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

async function fetchWithTimeout(url, options = {}, timeoutMs = 3500, parentSignal = null) {
    if (parentSignal?.aborted) return null;
    const ctrl = new AbortController();
    const onParentAbort = () => ctrl.abort();
    if (parentSignal) parentSignal.addEventListener('abort', onParentAbort, { once: true });
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: ctrl.signal });
    } catch (_) {
        return null;
    } finally {
        clearTimeout(timer);
        if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
    }
}

async function apiGet(path, token) {
    const res = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
        headers: { 'Authorization': `Bearer ${token}` },
        cache: 'no-store',
    }, 5500);
    if (!res) return null;
    return res.json().catch(() => null);
}

async function apiPost(path, token, body, timeoutMs = 7500, signal = null) {
    const res = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
    }, timeoutMs, signal);
    if (!res) return null;
    return res.json().catch(() => null);
}

async function apiPostWithAuthRetry(path, body, timeoutMs = 7500, signal = null) {
    let token = await getValidToken({ syncTabs: true });
    if (!token) return { status: 401, ok: false, data: null };

    const sendReq = async (bearer) => {
        const res = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${bearer}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        }, timeoutMs, signal);
        if (!res) return { status: 0, ok: false, data: null };
        const data = await res.json().catch(() => null);
        return { status: res.status, ok: res.ok, data };
    };

    let result = await sendReq(token);
    if (result.status === 401) {
        const freshToken = await getValidToken({ forceRefresh: true, syncTabs: true });
        if (freshToken && freshToken !== token) {
            result = await sendReq(freshToken);
        }
        if (result.status === 401) {
            await clearSession();
        }
    }
    return result;
}

// ── Smart Input Classifier & English Lemmatizer ──────────────────────────────

function sanitizeSentenceText(raw) {
    return String(raw || '').trim().replace(/\s+/g, ' ').slice(0, MAX_INPUT_LEN);
}

function sanitizeWordTerm(raw) {
    const collapsed = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const trimmedPunct = collapsed.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '').trim();
    return (trimmedPunct || collapsed).slice(0, 80);
}

function classifyInput(rawText) {
    const text = sanitizeSentenceText(rawText);
    if (!text) return { mode: 'word', text: '', cleanWord: '', isVietnamese: false };

    const isVietnamese = VIETNAMESE_CHAR_RE.test(text);
    const words = text.split(/\s+/).filter(Boolean);
    const hasSentencePunct = /[.!?;:,\n()[\]""«»]/.test(text);
    const cleanWord = sanitizeWordTerm(text);

    // Sentence/paragraph mode: >= 4 words, > 42 chars, sentence punctuation with multiple words, or Vietnamese text
    const isSentence =
        isVietnamese ||
        words.length >= 4 ||
        text.length > 42 ||
        (hasSentencePunct && (words.length >= 2 || text.length > 22)) ||
        !/[A-Za-z]/.test(cleanWord);

    return {
        mode: isSentence ? 'sentence' : 'word',
        text,
        cleanWord: isSentence ? text : cleanWord,
        isVietnamese,
        wordCount: words.length,
    };
}

const IRREGULAR_LEMMAS = {
    children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse',
    better: 'good', best: 'good', worse: 'bad', worst: 'bad',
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
};

function getLemmaCandidates(word) {
    const lower = String(word || '').trim().toLowerCase();
    if (!lower || lower.includes(' ') || lower.length < 3) return [lower].filter(Boolean);

    const out = [lower];
    const add = (c) => {
        if (c && c.length >= 2 && !out.includes(c)) out.push(c);
    };

    if (IRREGULAR_LEMMAS[lower]) add(IRREGULAR_LEMMAS[lower]);

    if (lower.endsWith('ies') && lower.length > 4) add(lower.slice(0, -3) + 'y');
    if (lower.endsWith('ied') && lower.length > 4) add(lower.slice(0, -3) + 'y');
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
    }
    if (lower.endsWith('ed') && lower.length > 4) {
        const stem = lower.slice(0, -2);
        add(stem);
        add(stem + 'e');
        if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
            add(stem.slice(0, -1));
        }
    }
    if (lower.endsWith('es') && lower.length > 4) add(lower.slice(0, -2));
    if (lower.endsWith('s') && !lower.endsWith('ss') && lower.length > 3) add(lower.slice(0, -1));
    if (lower.endsWith('er') && lower.length > 4) {
        add(lower.slice(0, -2));
        add(lower.slice(0, -1));
    }
    if (lower.endsWith('est') && lower.length > 5) {
        add(lower.slice(0, -3));
        add(lower.slice(0, -2));
    }
    return out.slice(0, 4);
}

function isEnglishExample(value) {
    const text = String(value || '').trim();
    if (!text || !/[a-z]/i.test(text)) return false;
    if (VIETNAMESE_CHAR_RE.test(text)) return false;
    if (/\b(và|là|của|cho|trong|một|những|các|được|không|với|khi|từ|người|này|đó)\b/i.test(text)) return false;
    return true;
}

function cleanMeaningText(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    return s.replace(/^(\([a-zA-Z\s.]+\)|\[[a-zA-Z\s.]+\])\s*/, '').trim() || s;
}

function pickValidIpa(rows) {
    for (const row of rows || []) {
        const p = String(row?.phonetic || '').trim();
        if (p && (p.includes('/') || p.includes('[')) && !/^\([a-z]+\)$/i.test(p)) {
            return p;
        }
    }
    return '';
}

// ── Fast Parallel Providers ──────────────────────────────────────────────────

async function lookupFromSupabaseRpcOnce(term, token, signal) {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/rpc/lookup_dictionary_word`, {
        method: 'POST',
        headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${token || SUPABASE_ANON_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_word: term }),
    }, 2600, signal);
    if (!res || !res.ok) return null;
    const rows = await res.json().catch(() => null);
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const main = rows.find((r) => r.phonetic && String(r.phonetic).includes('/') && r.example_sentence)
        || rows.find((r) => r.meaning)
        || rows[0];

    const meanings = [];
    const seen = new Set();
    for (const r of rows) {
        const m = cleanMeaningText(r.meaning);
        if (m && !seen.has(m.toLowerCase())) {
            seen.add(m.toLowerCase());
            meanings.push(m);
        }
        if (meanings.length >= 2) break;
    }

    const exampleRow = rows.find((r) => isEnglishExample(r.example_sentence));
    return {
        word: main?.word || term,
        pos: String(main?.pos || '').trim(),
        phonetic: pickValidIpa(rows),
        meaning: meanings.join('; '),
        example: exampleRow ? String(exampleRow.example_sentence).trim() : '',
    };
}

async function lookupFromSupabaseRpc(term, token, signal) {
    try {
        const candidates = getLemmaCandidates(term);
        // Check exact term first; only try top lemma if exact missed (max 2 requests)
        const exact = await lookupFromSupabaseRpcOnce(candidates[0], token, signal);
        if (exact) return exact;
        if (candidates[1] && !signal?.aborted) {
            return await lookupFromSupabaseRpcOnce(candidates[1], token, signal);
        }
        return null;
    } catch (_) {
        return null;
    }
}

async function lookupFromFreeDictOnce(word, signal) {
    const res = await fetchWithTimeout(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
        {},
        2400,
        signal
    );
    if (!res || !res.ok) return null;
    const dictData = await res.json().catch(() => null);
    if (!Array.isArray(dictData) || dictData.length === 0) return null;

    const entry = dictData[0];
    const phonetic = entry.phonetic || entry.phonetics?.find((p) => p.text)?.text || '';
    const pos = entry.meanings?.[0]?.partOfSpeech || '';
    let audioUrl = null;
    if (Array.isArray(entry.phonetics)) {
        const withAudio = entry.phonetics.filter((p) => p.audio);
        const us = withAudio.find((p) => p.audio.includes('-us.'));
        audioUrl = (us || withAudio[0])?.audio || null;
    }

    let foundExample = '';
    outer: for (const e of dictData) {
        for (const m of (e.meanings || [])) {
            for (const d of (m.definitions || [])) {
                if (d.example && isEnglishExample(d.example)) {
                    foundExample = d.example;
                    break outer;
                }
            }
        }
    }

    return {
        word: entry.word || word,
        pos,
        phonetic,
        audioUrl,
        example: foundExample,
    };
}

async function lookupFromFreeDict(word, signal) {
    try {
        const candidates = getLemmaCandidates(word);
        const exact = await lookupFromFreeDictOnce(candidates[0], signal);
        if (exact) return exact;
        if (candidates[1] && !signal?.aborted) {
            return await lookupFromFreeDictOnce(candidates[1], signal);
        }
        return null;
    } catch (_) {
        return null;
    }
}

async function translateGoogleRich(text, from = 'auto', to = 'vi', signal = null) {
    try {
        const sl = encodeURIComponent(from || 'auto');
        const tl = encodeURIComponent(to || 'vi');
        const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
        const gRes = await fetchWithTimeout(gUrl, {}, 3000, signal);
        if (!gRes || !gRes.ok) return null;
        const gData = await gRes.json().catch(() => null);
        if (!Array.isArray(gData)) return null;

        const detectedLang = typeof gData[2] === 'string' ? gData[2].toLowerCase() : '';
        const trans = Array.isArray(gData[0])
            ? gData[0].map((seg) => (Array.isArray(seg) ? seg[0] : '')).join('').trim()
            : '';

        // Parse structured dictionary senses (gData[1]) for words
        const senses = [];
        let primaryPos = '';
        if (Array.isArray(gData[1])) {
            for (const group of gData[1].slice(0, 3)) {
                const pos = String(group?.[0] || '').trim().toLowerCase();
                const terms = Array.isArray(group?.[1]) ? group[1].filter(Boolean).slice(0, 3) : [];
                if (pos && terms.length) {
                    if (!primaryPos) primaryPos = pos;
                    senses.push({ pos, terms });
                }
            }
        }

        if (!trans && senses.length === 0) return null;
        return {
            text: trans || senses[0]?.terms?.join(', ') || '',
            detectedLang,
            pos: primaryPos,
            senses,
            source: 'google',
        };
    } catch (_) {
        return null;
    }
}

async function translateMyMemory(text, from = 'en', to = 'vi', signal = null) {
    try {
        const langPair = `${encodeURIComponent(from || 'en')}|${encodeURIComponent(to || 'vi')}`;
        const mUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 500))}&langpair=${langPair}`;
        const mRes = await fetchWithTimeout(mUrl, {}, 3500, signal);
        if (!mRes || !mRes.ok) return null;
        const mData = await mRes.json().catch(() => null);
        const trans = String(mData?.responseData?.translatedText || '').trim();
        if (trans && mData?.responseStatus === 200 && !/MYMEMORY WARNING/i.test(trans)) {
            return { text: trans, source: 'mymemory' };
        }
        return null;
    } catch (_) {
        return null;
    }
}

async function translateFallbackFree(text, from = 'en', to = 'vi', signal = null) {
    const g = await translateGoogleRich(text, from, to, signal);
    if (g?.text) return g;
    const m = await translateMyMemory(text, from === 'auto' ? 'en' : from, to, signal);
    if (m?.text) return m;
    return null;
}

// ── Persistent Lookup History (Popup + Webpage Highlighting) ─────────────────

function normalizeHistoryOrigin(rawOrigin) {
    if (rawOrigin === 'selection') return 'selection';
    if (rawOrigin === 'history') return 'history';
    return 'popup';
}

function buildHistoryItem(data, origin = 'popup', existingItem = null) {
    const word = String(data?.word || '').trim().replace(/\s+/g, ' ').slice(0, 240);
    const meaning = String(data?.meaning || '').trim().replace(/\s+/g, ' ').slice(0, 240);
    if (!word || !meaning) return null;
    const mode = data?.mode === 'sentence' ? 'sentence' : 'word';
    const id = `${mode}:${word.toLowerCase()}`;
    const normalizedOrigin = normalizeHistoryOrigin(origin);
    const resolvedOrigin = normalizedOrigin === 'history'
        ? (existingItem?.origin === 'selection' ? 'selection' : 'popup')
        : normalizedOrigin;

    return {
        id,
        word,
        meaning,
        phonetic: String(data?.phonetic || existingItem?.phonetic || '').trim().slice(0, 80),
        pos: String(data?.pos || existingItem?.pos || '').trim().slice(0, 40),
        mode,
        origin: resolvedOrigin,
        source: String(data?.source || existingItem?.source || '').trim().slice(0, 40),
        targetLang: data?.targetLang === 'en' ? 'en' : 'vi',
        timestamp: Date.now(),
    };
}

async function getLookupHistory() {
    try {
        const stored = await chrome.storage.local.get(HISTORY_STORAGE_KEY);
        const list = stored?.[HISTORY_STORAGE_KEY];
        if (!Array.isArray(list)) return [];
        return list
            .filter(item => item && typeof item.word === 'string' && item.word.trim() && typeof item.meaning === 'string' && item.meaning.trim())
            .slice(0, HISTORY_MAX_ITEMS);
    } catch (_) {
        return [];
    }
}

let _historyWriteQueue = Promise.resolve();

function recordLookupHistory(data, origin = 'popup') {
    if (!data?.word || !data?.meaning) return Promise.resolve();
    const snapshot = {
        word: data.word,
        meaning: data.meaning,
        phonetic: data.phonetic || '',
        pos: data.pos || '',
        mode: data.mode,
        source: data.source || '',
        targetLang: data.targetLang,
    };
    const task = async () => {
        try {
            const list = await getLookupHistory();
            const mode = snapshot.mode === 'sentence' ? 'sentence' : 'word';
            const wordKey = String(snapshot.word).trim().replace(/\s+/g, ' ').slice(0, 240).toLowerCase();
            const targetId = `${mode}:${wordKey}`;
            const existing = list.find(item => item.id === targetId || (item.mode === mode && item.word.toLowerCase() === wordKey)) || null;
            const entry = buildHistoryItem(snapshot, origin, existing);
            if (!entry) return;

            const next = [
                entry,
                ...list.filter(item => item.id !== entry.id && !(item.mode === entry.mode && item.word.toLowerCase() === wordKey)),
            ].slice(0, HISTORY_MAX_ITEMS);

            await chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: next });
        } catch (_) {}
    };
    _historyWriteQueue = _historyWriteQueue.then(task, task);
    return _historyWriteQueue;
}

async function removeLookupHistoryItem(id) {
    const cleanId = String(id || '').trim();
    if (!cleanId) return getLookupHistory();
    try {
        const list = await getLookupHistory();
        const next = list.filter(item => item.id !== cleanId);
        await chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: next });
        return next;
    } catch (_) {
        return [];
    }
}

async function clearLookupHistory() {
    try {
        await chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: [] });
    } catch (_) {}
    return [];
}

// ── Fast Parallel + Progressive Lookup Engine (Word & Sentence) ──────────────

async function runSmartLookup(rawInput, { onUpdate = null, signal = null, forceAi = false, origin = 'popup', recordHistory = true } = {}) {
    const info = classifyInput(rawInput);
    if (!info.text) {
        return { ok: false, error: 'Nội dung cần tra không hợp lệ.' };
    }

    const cacheKey = `${info.mode}:${info.cleanWord.toLowerCase()}`;

    if (!forceAi) {
        const cached = await getCachedLookup(cacheKey);
        if (cached) {
            if (recordHistory && cached.meaning) {
                await recordLookupHistory(cached, origin);
            }
            return { ok: true, data: { ...cached, fromCache: true } };
        }
    }

    // ── BRANCH A: SENTENCE / PARAGRAPH MODE (~350-650ms, skips DB & dictionary!) ──
    if (info.mode === 'sentence') {
        const targetLang = info.isVietnamese ? 'en' : 'vi';
        const sourceLang = info.isVietnamese ? 'vi' : 'auto';
        const result = {
            mode: 'sentence',
            word: info.text,
            phonetic: '',
            pos: '',
            meaning: '',
            senses: [],
            example: '',
            audioUrl: null,
            hasRealExample: false,
            isPhrase: true,
            source: '',
            targetLang,
        };

        // 1. Google GTX fast path (~400-650ms)
        let trans = await translateGoogleRich(info.text, sourceLang, targetLang, signal);

        // If auto-detected Vietnamese when user wanted translation, auto-flip to English!
        if (trans && !info.isVietnamese && trans.detectedLang === 'vi') {
            const flipped = await translateGoogleRich(info.text, 'vi', 'en', signal);
            if (flipped?.text) {
                trans = flipped;
                result.targetLang = 'en';
            }
        }

        if (trans?.text) {
            result.meaning = trans.text;
            result.source = trans.source || 'google';
        }

        // 2. Fallback to HiVocab /api/translate (if logged in) or MyMemory if Google failed
        if (!result.meaning && !signal?.aborted) {
            const token = await peekCachedToken();
            if (token) {
                const apiRes = await apiPostWithAuthRetry(
                    '/translate',
                    { text: info.text.slice(0, 900), from: info.isVietnamese ? 'vi' : 'en', to: targetLang },
                    4500,
                    signal
                );
                if (apiRes?.ok && apiRes?.data?.ok && apiRes?.data?.text) {
                    result.meaning = apiRes.data.text;
                    result.source = apiRes.data.source || 'deepl';
                }
            }
        }

        if (!result.meaning && !signal?.aborted) {
            const mm = await translateMyMemory(info.text, info.isVietnamese ? 'vi' : 'en', targetLang, signal);
            if (mm?.text) {
                result.meaning = mm.text;
                result.source = 'mymemory';
            }
        }

        if (result.meaning) {
            await setCachedLookup(cacheKey, result);
            if (recordHistory) await recordLookupHistory(result, origin);
        }
        return { ok: Boolean(result.meaning), data: result };
    }

    // ── BRANCH B: WORD / SHORT PHRASE MODE (Parallel + Progressive!) ─────────────
    const cleanTerm = info.cleanWord;
    const isPhrase = cleanTerm.includes(' ');
    const state = {
        mode: 'word',
        word: cleanTerm,
        phonetic: '',
        pos: '',
        cefr: '',
        meaning: '',
        senses: [],
        example: '',
        exampleVi: '',
        audioUrl: null,
        hasRealExample: false,
        isPhrase,
        source: '',
        targetLang: 'vi',
    };

    let partialHistorySaved = false;
    const emitPartial = () => {
        if (recordHistory && state.meaning && !partialHistorySaved) {
            partialHistorySaved = true;
            recordLookupHistory(state, origin);
        }
        if (typeof onUpdate === 'function' && !signal?.aborted) {
            try {
                onUpdate({ ...state, senses: [...state.senses] });
            } catch (_) {}
        }
    };

    // Fast non-blocking token read (never stalls scanning open tabs!)
    const token = await peekCachedToken();

    // If user explicitly requested Deep AI Analysis ("✨ AI"), hit /api/dictionary directly!
    if (forceAi) {
        const aiResult = await runAiDeepLookup(cleanTerm, state, signal);
        if (aiResult?.meaning) {
            await setCachedLookup(cacheKey, aiResult);
            if (recordHistory) await recordLookupHistory(aiResult, origin);
            return { ok: true, data: aiResult };
        }
    }

    // Fire ALL 3 fast sources in parallel — push UI update the instant EACH resolves!
    const googleTask = translateGoogleRich(cleanTerm, 'en', 'vi', signal).then((gHit) => {
        if (!gHit || signal?.aborted) return;
        let changed = false;
        if (!state.meaning && gHit.text) {
            state.meaning = gHit.text;
            state.source = state.source || 'google';
            changed = true;
        }
        if (!state.pos && gHit.pos) {
            state.pos = gHit.pos;
            changed = true;
        }
        if (!state.senses.length && Array.isArray(gHit.senses) && gHit.senses.length) {
            state.senses = gHit.senses;
            changed = true;
        }
        if (changed) emitPartial();
    });

    const freeDictTask = isPhrase
        ? Promise.resolve()
        : lookupFromFreeDict(cleanTerm, signal).then((freeHit) => {
            if (!freeHit || signal?.aborted) return;
            let changed = false;
            if (!state.phonetic && freeHit.phonetic) {
                state.phonetic = freeHit.phonetic;
                changed = true;
            }
            if (!state.pos && freeHit.pos) {
                state.pos = freeHit.pos;
                changed = true;
            }
            if (freeHit.audioUrl && !state.audioUrl) {
                state.audioUrl = freeHit.audioUrl;
                changed = true;
            }
            if (!state.example && freeHit.example) {
                state.example = freeHit.example;
                state.hasRealExample = true;
                changed = true;
            }
            if (changed) emitPartial();
        });

    const dbTask = lookupFromSupabaseRpc(cleanTerm, token, signal).then((dbHit) => {
        if (!dbHit || signal?.aborted) return;
        let changed = false;
        if (dbHit.word) state.word = dbHit.word;
        if (dbHit.phonetic) {
            state.phonetic = dbHit.phonetic;
            changed = true;
        }
        if (dbHit.pos && !state.pos) {
            state.pos = dbHit.pos;
            changed = true;
        }
        if (dbHit.meaning) {
            // Curated 70k HiVocab DB meaning takes precedence over raw machine translation!
            state.meaning = dbHit.meaning;
            state.source = 'database';
            changed = true;
        }
        if (dbHit.example) {
            state.example = dbHit.example;
            state.hasRealExample = true;
            changed = true;
        }
        if (changed) emitPartial();
    });

    await Promise.allSettled([googleTask, freeDictTask, dbTask]);

    // Last-resort fallbacks ONLY if all 3 fast sources returned no meaning
    if (!state.meaning && !signal?.aborted) {
        const mm = await translateMyMemory(cleanTerm, 'en', 'vi', signal);
        if (mm?.text) {
            state.meaning = mm.text;
            state.source = 'mymemory';
            emitPartial();
        }
    }

    if (!state.meaning && !signal?.aborted && token && VALID_DICT_WORD_RE.test(cleanTerm)) {
        await runAiDeepLookup(cleanTerm, state, signal);
    }

    if (state.meaning) {
        await setCachedLookup(cacheKey, state);
        if (recordHistory) await recordLookupHistory(state, origin);
    }

    return {
        ok: Boolean(state.meaning || state.phonetic || state.example),
        data: state,
    };
}

async function runAiDeepLookup(cleanTerm, baseState, signal = null) {
    if (!VALID_DICT_WORD_RE.test(cleanTerm)) return null;
    const dictRes = await apiPostWithAuthRetry('/dictionary', { word: cleanTerm }, 9000, signal);
    const d = dictRes?.data?.data;
    if (!dictRes?.ok || !dictRes?.data?.ok || !d) return null;

    const merged = { ...baseState };
    if (d.word) merged.word = d.word;
    if (d.phonetic) merged.phonetic = d.phonetic;
    if (d.pos) merged.pos = d.pos;
    if (d.cefr) merged.cefr = d.cefr;
    if (d.meaning || d.viSummary) {
        merged.meaning = d.meaning || d.viSummary;
        merged.source = dictRes.data.source || 'ai';
    }
    if (Array.isArray(d.entries) && d.entries.length) {
        merged.senses = d.entries.slice(0, 3).map((e) => ({
            pos: e.pos || merged.pos || '',
            terms: [e.meaning].filter(Boolean),
        }));
    }
    if (d.example && isEnglishExample(d.example)) {
        merged.example = d.example;
        merged.hasRealExample = true;
    }
    if (d.example_vi) merged.exampleVi = d.example_vi;
    Object.assign(baseState, merged);
    return merged;
}

// ── Streaming Port Listener (Progressive UI updates + instant cancel on disconnect) ──

chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'lookup-stream') return;
    let activeCtrl = null;

    port.onDisconnect.addListener(() => {
        if (activeCtrl) activeCtrl.abort();
        activeCtrl = null;
    });

    port.onMessage.addListener((msg) => {
        if (msg?.type !== 'start-lookup') return;
        if (activeCtrl) activeCtrl.abort();
        activeCtrl = new AbortController();
        const ctrl = activeCtrl;
        const reqId = msg.requestId;

        const lookupOrigin = msg.origin || (port.sender?.tab ? 'selection' : 'popup');

        runSmartLookup(msg.term, {
            signal: ctrl.signal,
            forceAi: Boolean(msg.forceAi),
            origin: lookupOrigin,
            onUpdate: (partialData) => {
                if (ctrl.signal.aborted) return;
                try {
                    port.postMessage({ type: 'partial', requestId: reqId, data: partialData });
                } catch (_) {}
            },
        })
            .then((res) => {
                if (ctrl.signal.aborted) return;
                try {
                    port.postMessage({ type: 'done', requestId: reqId, ok: res.ok, data: res.data, error: res.error });
                } catch (_) {}
            })
            .catch((err) => {
                if (ctrl.signal.aborted) return;
                try {
                    port.postMessage({ type: 'done', requestId: reqId, ok: false, error: err?.message || 'Lỗi tra từ.' });
                } catch (_) {}
            });
    });
});

// ── Login popup window ────────────────────────────────────────────────────────

async function openLoginWindow() {
    const existingId = await getLoginWindowId();
    if (existingId !== null) {
        try {
            const existingWin = await chrome.windows.get(existingId).catch(() => null);
            if (existingWin) {
                await chrome.windows.update(existingId, { focused: true });
                return;
            }
        } catch (_) {}
        await setLoginWindowId(null);
    }

    const loginUrl = `${APP_URL}/#login`;
    const win = await chrome.windows.create({
        url:     loginUrl,
        type:    'popup',
        width:   520,
        height:  720,
        focused: true,
    });
    await setLoginWindowId(win.id);
}

async function closeLoginWindowIfOpen() {
    const id = await getLoginWindowId();
    if (id === null) return;
    try { await chrome.windows.remove(id); } catch (_) {}
    await setLoginWindowId(null);
    chrome.runtime.sendMessage({ type: 'login-success' }).catch(() => {});
}

// ── Sender Validation Helpers ─────────────────────────────────────────────────
const VALID_TOPIC_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function isTrustedAppUrl(rawUrl) {
    if (!rawUrl) return false;
    try {
        const parsed = new URL(rawUrl);
        const p = parsed.protocol;
        const h = parsed.hostname.toLowerCase();
        return p === 'https:' && (h === 'hivocab.site' || h.endsWith('.hivocab.site'));
    } catch {
        return false;
    }
}

function isExtensionPageSender(sender) {
    if (!sender || sender.id !== chrome.runtime.id || sender.tab) return false;
    const extOrigin = chrome.runtime.getURL('');
    return Boolean(sender.url && sender.url.startsWith(extOrigin));
}

function isTrustedAppSender(sender) {
    if (!sender || sender.id !== chrome.runtime.id) return false;
    if (isExtensionPageSender(sender)) return true;
    return isTrustedAppUrl(sender.url || sender.origin || sender.tab?.url);
}

// ── Message handler ───────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!sender || sender.id !== chrome.runtime.id) return;

    if (message?.type === 'store-auth-token') {
        if (!isTrustedAppSender(sender)) {
            return sendResponse({ ok: false, error: 'Unauthorized sender' });
        }
        const session = message.session;
        if (session?.access_token) {
            saveSession(session).then(async () => {
                sendResponse({ ok: true });
                await closeLoginWindowIfOpen();
                chrome.runtime.sendMessage({ type: 'login-success' }).catch(() => {});
            });
        } else {
            clearSession().then(() => {
                sendResponse({ ok: true });
                chrome.runtime.sendMessage({ type: 'logout-success' }).catch(() => {});
            });
        }
        return true;
    }

    if (message?.type === 'logout') {
        if (!isExtensionPageSender(sender)) {
            return sendResponse({ ok: false, error: 'Unauthorized sender' });
        }
        clearSession().then(() => {
            sendResponse({ ok: true });
            chrome.runtime.sendMessage({ type: 'logout-success' }).catch(() => {});
        });
        return true;
    }

    if (message?.type === 'open-app') {
        if (!isExtensionPageSender(sender)) {
            return sendResponse({ ok: false, error: 'Unauthorized sender' });
        }
        openLoginWindow()
            .then(() => sendResponse({ ok: true }))
            .catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }

    if (message?.type === 'topics-updated') {
        if (!isTrustedAppSender(sender)) {
            return sendResponse({ ok: false, error: 'Unauthorized sender' });
        }
        chrome.tabs.query({}, (tabs) => {
            (tabs || []).forEach(tab => {
                if (tab.id) {
                    chrome.tabs.sendMessage(tab.id, { type: 'topics-updated' }).catch(() => {});
                }
            });
        });
        chrome.runtime.sendMessage({ type: 'topics-updated' }).catch(() => {});
        sendResponse({ ok: true });
        return true;
    }

    // One-shot fast lookup (backward compatible)
    if (message?.type === 'lookup-word') {
        const lookupOrigin = message.payload?.origin || (sender?.tab ? 'selection' : 'popup');
        runSmartLookup(message.payload?.term, { origin: lookupOrigin })
            .then(res => sendResponse(res))
            .catch(err => sendResponse({ ok: false, error: err?.message || 'Lỗi tra từ.' }));
        return true;
    }

    // Lookup history management (persisted in chrome.storage.local)
    if (message?.type === 'get-lookup-history') {
        if (!isExtensionPageSender(sender)) {
            return sendResponse({ ok: false, error: 'Unauthorized sender' });
        }
        getLookupHistory()
            .then(items => sendResponse({ ok: true, items }))
            .catch(() => sendResponse({ ok: true, items: [] }));
        return true;
    }

    if (message?.type === 'record-lookup-history') {
        const lookupOrigin = message.payload?.origin || (sender?.tab ? 'selection' : 'popup');
        recordLookupHistory(message.payload?.data, lookupOrigin)
            .then(() => sendResponse({ ok: true }))
            .catch(() => sendResponse({ ok: false }));
        return true;
    }

    if (message?.type === 'remove-lookup-history') {
        if (!isExtensionPageSender(sender)) {
            return sendResponse({ ok: false, error: 'Unauthorized sender' });
        }
        removeLookupHistoryItem(message.payload?.id)
            .then(items => sendResponse({ ok: true, items }))
            .catch(() => sendResponse({ ok: false, items: [] }));
        return true;
    }

    if (message?.type === 'clear-lookup-history') {
        if (!isExtensionPageSender(sender)) {
            return sendResponse({ ok: false, error: 'Unauthorized sender' });
        }
        clearLookupHistory()
            .then(items => sendResponse({ ok: true, items }))
            .catch(() => sendResponse({ ok: false, items: [] }));
        return true;
    }

    // Direct fast sentence/text translation (works with or without login!)
    if (message?.type === 'translate-text') {
        (async () => {
            const text = sanitizeSentenceText(message.payload?.text);
            if (!text) return sendResponse({ ok: false });
            const from = message.payload?.from || 'auto';
            const to = message.payload?.to || 'vi';
            const freeTrans = await translateFallbackFree(text, from, to);
            if (freeTrans?.text) return sendResponse({ ok: true, text: freeTrans.text, source: freeTrans.source });
            const apiRes = await apiPostWithAuthRetry('/translate', { text: text.slice(0, 900), from: from === 'auto' ? 'en' : from, to }, 4500);
            if (apiRes?.ok && apiRes?.data?.ok && apiRes?.data?.text) {
                return sendResponse({ ok: true, text: apiRes.data.text, source: apiRes.data.source || 'deepl' });
            }
            sendResponse({ ok: false });
        })().catch(() => sendResponse({ ok: false }));
        return true;
    }

    // Generate example sentence (only when logged in, fast-raced backend)
    if (message?.type === 'generate-example') {
        (async () => {
            const term = sanitizeWordTerm(message.payload?.term);
            if (!term) return sendResponse({ ok: false });
            const token = await peekCachedToken();
            if (!token) return sendResponse({ ok: false });
            const apiRes = await apiPostWithAuthRetry('/example', {
                term,
                isPhrase: Boolean(message.payload?.isPhrase),
            }, 6500);
            if (apiRes?.ok && apiRes?.data?.ok && apiRes?.data?.sentence) {
                return sendResponse({ ok: true, sentence: apiRes.data.sentence });
            }
            sendResponse({ ok: false });
        })().catch(() => sendResponse({ ok: false }));
        return true;
    }

    if (message?.type === 'check-auth') {
        (async () => {
            let token = await getValidToken();
            if (!token) {
                token = await trySyncFromOpenTabs();
            }
            sendResponse({ ok: true, loggedIn: !!token });
        })().catch(() => sendResponse({ ok: true, loggedIn: false }));
        return true;
    }

    if (message?.type === 'get-app-topics') {
        (async () => {
            const fetchOwnTopics = async (bearer, uid) => {
                const encodedUid = encodeURIComponent(uid);
                let sawUnauthorized = false;

                // 1. Try Supabase REST directly (never append arbitrary query params like _t — PostgREST rejects unknown params with 400 PGRST100)
                try {
                    const sbRes = await fetchWithTimeout(
                        `${SUPABASE_URL}/rest/v1/topics?select=id,name,icon,category,user_id,created_at&user_id=eq.${encodedUid}&order=created_at.asc`,
                        {
                            headers: {
                                'Authorization': `Bearer ${bearer}`,
                                'apikey': SUPABASE_ANON_KEY,
                                'Cache-Control': 'no-store',
                            },
                            cache: 'no-store',
                        },
                        5000
                    );
                    if (sbRes?.status === 401) {
                        sawUnauthorized = true;
                    } else if (sbRes?.ok) {
                        const sbData = await sbRes.json().catch(() => null);
                        if (Array.isArray(sbData)) {
                            return {
                                ok: true,
                                topics: sbData
                                    .filter(t => t && t.user_id === uid)
                                    .map(t => ({
                                        id:       t.id,
                                        name:     t.name,
                                        icon:     t.icon || 'folder',
                                        category: t.category || 'Từ vựng của tôi',
                                        user_id:  t.user_id,
                                    })),
                            };
                        }
                    }
                } catch (_) {}

                // 2. Fallback to backend /api/topics only if direct REST didn't resolve cleanly
                try {
                    const apiRes = await fetchWithTimeout(
                        `${API_BASE_URL}/topics?mine=1&_t=${Date.now()}`,
                        {
                            headers: { 'Authorization': `Bearer ${bearer}` },
                            cache: 'no-store',
                        },
                        5500
                    );
                    if (apiRes?.status === 401) {
                        sawUnauthorized = true;
                    } else if (apiRes?.ok) {
                        const data = await apiRes.json().catch(() => null);
                        if (data?.ok && data?.mineOnly === true && Array.isArray(data.topics)) {
                            return {
                                ok: true,
                                topics: data.topics
                                    .filter(t => t && t.user_id === uid)
                                    .map(t => ({
                                        id:       t.id,
                                        name:     t.name,
                                        icon:     t.icon || 'folder',
                                        category: t.category || 'Từ vựng của tôi',
                                        user_id:  t.user_id,
                                    })),
                            };
                        }
                    }
                } catch (_) {}

                return { ok: false, unauthorized: sawUnauthorized };
            };

            let token = await getValidToken({ syncTabs: true });
            if (!token) return sendResponse({ ok: false, error: 'Chưa đăng nhập. Vui lòng đăng nhập lại.' });

            let userId = await resolveCurrentUserId(token);
            if (!userId) {
                const freshToken = await getValidToken({ forceRefresh: true, syncTabs: true });
                if (freshToken && freshToken !== token) {
                    token = freshToken;
                    userId = await resolveCurrentUserId(token);
                }
            }
            if (!userId) {
                await clearSession();
                return sendResponse({ ok: false, error: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.' });
            }

            let attempt = await fetchOwnTopics(token, userId);

            // If token was rejected with 401, force refresh / re-sync from open HiVocab tabs and retry once
            if (!attempt.ok && attempt.unauthorized) {
                const freshToken = await getValidToken({ forceRefresh: true, syncTabs: true });
                if (freshToken && freshToken !== token) {
                    const freshUserId = await resolveCurrentUserId(freshToken);
                    if (freshUserId) {
                        attempt = await fetchOwnTopics(freshToken, freshUserId);
                    }
                }
                if (!attempt.ok && attempt.unauthorized) {
                    await clearSession();
                    return sendResponse({ ok: false, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
                }
            }

            if (!attempt.ok) {
                return sendResponse({ ok: false, error: 'Không tải được danh sách chủ đề cá nhân.' });
            }

            sendResponse({ ok: true, data: attempt.topics });
        })().catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }

    if (message?.type === 'create-app-topic') {
        (async () => {
            const token = await getValidToken();
            if (!token) return sendResponse({ ok: false, error: 'Chưa đăng nhập. Vui lòng đăng nhập lại.' });

            const userId = await resolveCurrentUserId(token);
            if (!userId) return sendResponse({ ok: false, error: 'Phiên đăng nhập không hợp lệ.' });

            const name = String(message.payload?.name || '').trim().slice(0, 80);
            const category = String(message.payload?.category || '').trim().slice(0, 60) || 'Từ vựng của tôi';
            if (!name) {
                return sendResponse({ ok: false, error: 'Vui lòng nhập tên chủ đề.' });
            }

            const sbRes = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/topics`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'apikey': SUPABASE_ANON_KEY,
                    'Content-Type': 'application/json',
                    'Prefer': 'return=representation',
                },
                body: JSON.stringify({
                    user_id:   userId,
                    name,
                    icon:      'folder',
                    category,
                    is_public: false,
                }),
            }, 6000);

            if (!sbRes?.ok) {
                const errText = sbRes ? await sbRes.text().catch(() => '') : 'Network error';
                return sendResponse({ ok: false, error: `Không thể tạo chủ đề: ${errText || sbRes?.status || 'Lỗi mạng'}` });
            }

            const createdRows = await sbRes.json().catch(() => null);
            const created = Array.isArray(createdRows) ? createdRows[0] : createdRows;
            if (!created?.id) {
                return sendResponse({ ok: false, error: 'Không nhận được dữ liệu chủ đề vừa tạo.' });
            }

            chrome.tabs.query({}, (tabs) => {
                (tabs || []).forEach(tab => {
                    if (tab.id) {
                        chrome.tabs.sendMessage(tab.id, { type: 'topics-updated' }).catch(() => {});
                    }
                });
            });
            chrome.runtime.sendMessage({ type: 'topics-updated' }).catch(() => {});

            sendResponse({
                ok: true,
                topic: {
                    id:       created.id,
                    name:     created.name,
                    icon:     created.icon || 'folder',
                    category: created.category || category,
                    user_id:  created.user_id || userId,
                },
            });
        })().catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }

    if (message?.type === 'get-topic-tests') {
        (async () => {
            const topicId = String(message.payload?.topicId || '').trim();
            if (!topicId || !VALID_TOPIC_ID_RE.test(topicId)) {
                return sendResponse({ ok: false, error: 'topicId không hợp lệ.' });
            }

            const token = await getValidToken();
            if (!token) {
                return sendResponse({ ok: false, error: 'Chưa đăng nhập.' });
            }
            const headers = {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${token}`,
            };

            try {
                const encodedTopicId = encodeURIComponent(topicId);
                const testsRes = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/tests?topic_id=eq.${encodedTopicId}&select=id,name,test_order&order=test_order.asc`, { headers }, 5000);
                if (!testsRes?.ok) {
                    return sendResponse({ ok: true, data: { hasTests: false, tests: [] } });
                }
                const testsData = await testsRes.json();
                if (!Array.isArray(testsData) || testsData.length === 0) {
                    return sendResponse({ ok: true, data: { hasTests: false, tests: [] } });
                }

                const passagesRes = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/passages?topic_id=eq.${encodedTopicId}&select=id,test_id,passage_number,title&order=passage_number.asc`, { headers }, 5000);
                const passagesData = passagesRes?.ok ? await passagesRes.json() : [];

                const passagesByTest = {};
                (passagesData || []).forEach(p => {
                    if (!passagesByTest[p.test_id]) passagesByTest[p.test_id] = [];
                    passagesByTest[p.test_id].push({
                        id:            p.id,
                        passageNumber: p.passage_number,
                        title:         p.title || `Passage ${p.passage_number}`,
                    });
                });

                const tests = testsData.map(t => ({
                    id:        t.id,
                    name:      t.name,
                    testOrder: t.test_order,
                    passages:  passagesByTest[t.id] || []
                }));

                sendResponse({ ok: true, data: { hasTests: true, tests } });
            } catch (err) {
                sendResponse({ ok: false, error: err.message });
            }
        })().catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }

    if (message?.type === 'add-to-app') {
        (async () => {
            const token = await getValidToken();
            if (!token) return sendResponse({ ok: false, error: 'Chưa đăng nhập. Vui lòng đăng nhập lại.' });

            const userId = await resolveCurrentUserId(token);
            if (!userId) return sendResponse({ ok: false, error: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.' });

            const payload = message.payload || {};
            const topicId = String(payload.topicId || '').trim();
            if (!topicId || !VALID_TOPIC_ID_RE.test(topicId)) {
                return sendResponse({ ok: false, error: 'Chủ đề không hợp lệ.' });
            }

            // Verify strict ownership: NEVER allow saving into app root/system topics or other users' topics
            try {
                const ownerCheck = await fetchWithTimeout(
                    `${SUPABASE_URL}/rest/v1/topics?id=eq.${encodeURIComponent(topicId)}&select=id,user_id&limit=1`,
                    {
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'apikey': SUPABASE_ANON_KEY,
                        },
                        cache: 'no-store',
                    },
                    4500
                );
                if (ownerCheck?.ok) {
                    const rows = await ownerCheck.json().catch(() => null);
                    const target = Array.isArray(rows) ? rows[0] : null;
                    if (!target || target.user_id !== userId) {
                        return sendResponse({
                            ok: false,
                            error: 'Không thể lưu vào thư mục gốc của app. Vui lòng chọn thư mục/chủ đề do bạn tạo.'
                        });
                    }
                }
            } catch (_) {}

            let resData = null;
            try {
                resData = await apiPost('/add-word', token, payload);
            } catch (_) {}

            if (resData?.ok) {
                return sendResponse({ ok: true });
            }
            if (resData && resData.ok === false && resData.error && /gốc|chủ đề do bạn tạo/i.test(resData.error)) {
                return sendResponse({ ok: false, error: resData.error });
            }

            try {
                const insertPayload = {
                    topic_id:         topicId,
                    word:             String(payload.word || '').trim(),
                    phonetic:         String(payload.phonetic || '').trim(),
                    meaning:          String(payload.meaning || '').trim(),
                    example_sentence: String(payload.exampleSentence || '').trim(),
                };
                if (payload.passageId) {
                    insertPayload.passage_id = payload.passageId;
                }

                const sbRes = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/words`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'apikey': SUPABASE_ANON_KEY,
                        'Content-Type': 'application/json',
                        'Prefer': 'return=minimal',
                    },
                    body: JSON.stringify(insertPayload),
                }, 6000);

                if (sbRes?.ok) {
                    return sendResponse({ ok: true });
                } else {
                    const errText = sbRes ? await sbRes.text() : 'Network error';
                    if (/jwt|expired|invalid/i.test(errText)) await clearSession();
                    return sendResponse({ ok: false, error: `Lỗi Supabase: ${errText}` });
                }
            } catch (err) {
                return sendResponse({ ok: false, error: err.message });
            }
        })().catch(err => sendResponse({ ok: false, error: err.message }));
        return true;
    }
});
