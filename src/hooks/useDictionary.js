// src/hooks/useDictionary.js
// Reactive hook for Dictionary search, suggestions, recent lookups, and audio
import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { useModal } from '../context/ModalContext.jsx';
import { useAuth } from '../providers/AuthProvider.jsx';
import {
  lookupWord,
  findSpellingSuggestions,
  getRecentSearches,
  getRecentSearchDetails,
  removeRecentSearch,
  clearRecentSearches,
} from '../services/dictionaryService.js';
import { playWordAudio } from '../services/audioService.js';

const suggestCache = new Map();

export function useDictionary() {
  const { openModal } = useModal();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('empty'); // 'empty' | 'loading' | 'result' | 'error'
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [didYouMean, setDidYouMean] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);
  const [recentSearchItems, setRecentSearchItems] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(-1);

  const debounceTimerRef = useRef(null);

  // Sync recent searches from dictionaryService on mount
  const refreshRecent = useCallback(() => {
    setRecentSearches(getRecentSearches());
    setRecentSearchItems(getRecentSearchDetails());
  }, []);

  useEffect(() => {
    refreshRecent();
  }, [refreshRecent]);

  // Fetch autocomplete suggestions as user types (>= 1 char)
  const fetchSuggestions = useCallback(async (q) => {
    if (!q || q.length < 1) {
      setSuggestions([]);
      return;
    }

    const cleanQ = q.toLowerCase().trim();
    if (suggestCache.has(cleanQ)) {
      const cached = suggestCache.get(cleanQ);
      setSuggestions(cached);
      setShowSuggestions(true);
      return;
    }

    try {
      let list = [];
      const rpcRes = await supabase.rpc('search_dictionary_suggestions', { p_prefix: cleanQ });
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        list = rpcRes.data;
      } else if (rpcRes.error) {
        const { data, error } = await supabase
          .from('lexicon')
          .select('word, meaning, pos')
          .ilike('word', `${cleanQ}%`)
          .order('word')
          .limit(8);

        if (!error && Array.isArray(data)) {
          list = data;
        }
      }

      const seen = new Set();
      const uniqueList = [];
      for (const item of list) {
        const wLower = (item.word || '').toLowerCase();
        if (wLower && !seen.has(wLower)) {
          seen.add(wLower);
          uniqueList.push(item);
        }
      }

      suggestCache.set(cleanQ, uniqueList);
      setSuggestions(uniqueList);
      setShowSuggestions(uniqueList.length > 0);
    } catch (err) {
      console.warn('[useDictionary] fetchSuggestions error:', err);
      setShowSuggestions(false);
    }
  }, []);

  const handleInputFocus = useCallback(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      const latest = getRecentSearchDetails();
      setRecentSearchItems(latest);
      setSuggestions([]);
      if (latest.length > 0) {
        setShowSuggestions(true);
      }
      return;
    }
    if (suggestions.length > 0) {
      setShowSuggestions(true);
    } else {
      fetchSuggestions(trimmed);
    }
  }, [query, suggestions.length, fetchSuggestions]);

  const handleInputChange = useCallback(
    (val) => {
      setQuery(val);
      setActiveSuggestIdx(-1);
      clearTimeout(debounceTimerRef.current);
      if (!val || !val.trim()) {
        setSuggestions([]);
        const latest = getRecentSearchDetails();
        setRecentSearchItems(latest);
        setShowSuggestions(latest.length > 0);
        return;
      }
      debounceTimerRef.current = setTimeout(() => {
        fetchSuggestions(val.trim());
      }, 150);
    },
    [fetchSuggestions]
  );

  const searchWord = useCallback(
    async (wordToSearch) => {
      const term = (wordToSearch !== undefined ? wordToSearch : query).trim();
      if (!term) return;

      setShowSuggestions(false);
      setQuery(term);
      setStatus('loading');
      setErrorMessage('');
      setDidYouMean([]);

      try {
        const entry = await lookupWord(term);

        if (entry && entry.word) {
          setResult(entry);
          setStatus('result');
          if (typeof window !== 'undefined') {
            window._dictCurrentResult = entry;
          }
          refreshRecent();
        } else {
          setStatus('error');
          setErrorMessage(`Không thể tìm thấy thông tin cho từ "${term}". Vui lòng kiểm tra lại chính tả hoặc thử từ khác.`);
          findSpellingSuggestions(term).then((list) => {
            if (Array.isArray(list) && list.length > 0) setDidYouMean(list);
          }).catch(() => {});
        }
      } catch (err) {
        console.error('[useDictionary] search error:', err);
        setStatus('error');
        setErrorMessage(err.message || 'Đã xảy ra lỗi trong quá trình tra từ điển.');
        findSpellingSuggestions(term).then((list) => {
          if (Array.isArray(list) && list.length > 0) setDidYouMean(list);
        }).catch(() => {});
      }
    },
    [query, refreshRecent]
  );

  // Consume pending dictionary lookup triggered from other pages (e.g. Dashboard search / Word of the Day)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const consumePending = () => {
      const pending = window._pendingDictionaryQuery;
      if (pending && typeof pending === 'string' && pending.trim()) {
        const term = pending.trim();
        delete window._pendingDictionaryQuery;
        searchWord(term);
      }
    };
    consumePending();
    window.addEventListener('hivocab:dict-lookup', consumePending);
    return () => window.removeEventListener('hivocab:dict-lookup', consumePending);
  }, [searchWord]);

  const clearInput = useCallback(() => {
    setQuery('');
    setSuggestions([]);
    setShowSuggestions(false);
    setStatus('empty');
    setResult(null);
    setErrorMessage('');
    setDidYouMean([]);
  }, []);

  const removeRecent = useCallback((w) => {
    removeRecentSearch(w);
    refreshRecent();
  }, [refreshRecent]);

  const clearRecent = useCallback(() => {
    clearRecentSearches();
    setRecentSearches([]);
    setRecentSearchItems([]);
    setShowSuggestions(false);
  }, []);

  const playAudio = useCallback((w, lang = 'en') => {
    const wordToPlay = w || (result && result.word);
    if (!wordToPlay) return;
    playWordAudio(wordToPlay, 0.9, lang);
  }, [result]);

  const copyWord = useCallback(async (w) => {
    const wordToCopy = w || (result && result.word);
    if (!wordToCopy) return;
    try {
      await navigator.clipboard.writeText(wordToCopy);
      if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
        window.showToast(`Đã sao chép "${wordToCopy}"`, 'success');
      }
    } catch (_) {
      // Fallback
    }
  }, [result]);

  const openSaveModal = useCallback((senseIdx = null) => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để lưu từ vựng 🐾',
        message: 'Bạn cần đăng nhập để lưu từ vựng vào sổ tay cá nhân và bắt đầu ôn tập theo phương pháp lặp lại ngắt quãng (SRS)!',
        actionName: 'Lưu từ vào sổ tay',
      });
      return;
    }
    if (!result || !result.word) return;
    let wordPayload = { ...result };
    if (typeof senseIdx === 'number' && result.entries?.[senseIdx]) {
      wordPayload = {
        ...result,
        meaning: result.entries[senseIdx].meaning,
        example: result.entries[senseIdx].example,
      };
    }
    openModal('saveWordToTopic', { wordData: wordPayload });
  }, [user, result, openModal]);

  return {
    query,
    setQuery,
    status,
    result,
    errorMessage,
    didYouMean,
    recentSearches,
    recentSearchItems,
    suggestions,
    showSuggestions,
    setShowSuggestions,
    activeSuggestIdx,
    setActiveSuggestIdx,
    handleInputFocus,
    handleInputChange,
    searchWord,
    clearInput,
    removeRecent,
    clearRecent,
    playAudio,
    copyWord,
    openSaveModal,
  };
}

export default useDictionary;
