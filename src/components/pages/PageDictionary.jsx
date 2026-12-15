// src/components/pages/PageDictionary.jsx
// 100% Pixel-Perfect match to Stitch Design (desktop_dictionary.html & mobile_dictionary.html)
import React, { useRef, useEffect, useState } from 'react';
import { useDictionary } from '../../hooks/useDictionary.js';
import { getWordsDueForReview } from '../../services/db.js';
import { BookOpen, Search, X, Clock, RotateCcw, Volume2, Tag, MessageSquare, Sparkles, Zap, Copy, Bookmark, ArrowUpLeft, Flame } from 'lucide-react';
import { CrayonCard, CrayonButton, CrayonChip, triggerHaptic } from '../ui/crayon/index.jsx';

function DictionaryDropdown({
  showSuggestions,
  query,
  recentSearchItems,
  suggestions,
  activeSuggestIdx,
  onSelectWord,
  onFillWord,
  onRemoveRecent,
  onClearRecent,
}) {
  if (!showSuggestions) return null;

  const trimmed = query.trim();

  // Mode A: Input is empty -> show previously searched history list (on click/focus)
  if (!trimmed) {
    if (!recentSearchItems || recentSearchItems.length === 0) return null;
    return (
      <div className="absolute top-full left-0 right-0 mt-2 bg-white border-2 border-[#3D352E] rounded-2xl shadow-[0_6px_0px_#3D352E] overflow-hidden z-40">
        <div className="px-3.5 py-2 bg-[#FAF5EB] border-b border-[#3D352E]/15 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#786F66]">
            <Clock className="w-3.5 h-3.5 text-[#557A46]" />
            <span>Từ đã tra trước đó</span>
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClearRecent();
            }}
            className="text-[11px] font-extrabold text-[#DE5D53] hover:underline cursor-pointer"
          >
            Xóa tất cả
          </button>
        </div>

        <div className="max-h-[300px] sm:max-h-[340px] overflow-y-auto divide-y divide-[#3D352E]/10">
          {recentSearchItems.map((item) => (
            <div
              key={item.word}
              onClick={() => onSelectWord(item.word)}
              className="px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[#FAF5EB] cursor-pointer transition-colors"
            >
              <Clock className="w-4 h-4 text-[#786F66] shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="font-black text-sm text-[#3D352E] truncate">{item.word}</span>
                  {item.phonetic && (
                    <span className="text-[11px] font-mono text-[#786F66] truncate">
                      {item.phonetic.startsWith('/') || item.phonetic.startsWith('[') ? item.phonetic : `[${item.phonetic}]`}
                    </span>
                  )}
                  {!item.phonetic && item.pos && (
                    <span className="text-[11px] font-bold text-[#557A46] shrink-0">({item.pos})</span>
                  )}
                </div>
                {item.meaning && (
                  <p className="text-xs font-semibold text-[#6E6259] truncate mt-0.5">
                    {item.meaning}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveRecent(item.word);
                }}
                aria-label={`Xóa ${item.word} khỏi lịch sử`}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#6E6259] hover:text-[#D95D39] hover:bg-[#FBECE7] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFillWord(item.word);
                }}
                aria-label={`Điền ${item.word} vào ô tìm kiếm`}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] hover:bg-[#EFE8D6] cursor-pointer shrink-0 transition-colors"
              >
                <ArrowUpLeft className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Mode B: User is typing -> show live autocomplete suggestions
  if (!suggestions || suggestions.length === 0) return null;

  return (
    <div className="absolute top-full left-0 right-0 mt-2 bg-white border-2 border-[#3D352E] rounded-2xl shadow-[0_6px_0px_#3D352E] overflow-hidden z-40">
      <div className="max-h-[300px] sm:max-h-[340px] overflow-y-auto divide-y divide-[#3D352E]/10">
        {suggestions.map((s, idx) => (
          <div
            key={s.id || s.word || idx}
            onClick={() => onSelectWord(s.word)}
            className={`px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-3 cursor-pointer transition-colors ${
              activeSuggestIdx === idx ? 'bg-[#FAEBE1] font-bold' : 'hover:bg-[#FAF5EB]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
              <span className="font-extrabold text-[#3D352E] truncate">{s.word}</span>
            </div>
            <span className="text-[11px] sm:text-xs font-semibold text-[#786F66] truncate max-w-[180px] sm:max-w-md">
              {s.meaning}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageDictionary() {
  const {
    query,
    setQuery,
    status,
    result,
    errorMessage,
    didYouMean,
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
  } = useDictionary();

  const mobileBoxRef = useRef(null);
  const desktopBoxRef = useRef(null);
  const [dueWeakWords, setDueWeakWords] = useState([]);

  // Smarter Search: preload up to 5 personal due/weak words for 1-tap mobile lookup
  useEffect(() => {
    let active = true;
    getWordsDueForReview(5)
      .then((words) => {
        if (!active || !Array.isArray(words)) return;
        const clean = words
          .map((w) => ({
            word: String(w.word || w.term || '').trim(),
            meaning: String(w.meaning || '').trim(),
          }))
          .filter((w) => w.word)
          .slice(0, 5);
        setDueWeakWords(clean);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Close suggestions/history dropdown when clicking/tapping outside either search container
  useEffect(() => {
    const handleOutsideClick = (e) => {
      const inMobile = mobileBoxRef.current && mobileBoxRef.current.contains(e.target);
      const inDesktop = desktopBoxRef.current && desktopBoxRef.current.contains(e.target);
      if (!inMobile && !inDesktop) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [setShowSuggestions]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      if (showSuggestions && activeSuggestIdx >= 0 && suggestions[activeSuggestIdx]) {
        searchWord(suggestions[activeSuggestIdx].word);
      } else {
        searchWord();
      }
    } else if (e.key === 'ArrowDown') {
      if (showSuggestions && suggestions.length > 0) {
        e.preventDefault();
        setActiveSuggestIdx((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
      }
    } else if (e.key === 'ArrowUp') {
      if (showSuggestions && suggestions.length > 0) {
        e.preventDefault();
        setActiveSuggestIdx((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const formattedPhonetic = result
    ? result.phonetic || result.phonetics?.us || result.phonetics?.uk || ''
    : '';

  const entriesToRender = result
    ? Array.isArray(result.entries) && result.entries.length > 0
      ? result.entries
      : Array.isArray(result.senses) && result.senses.length > 0
      ? result.senses.map((s) => ({
          meaning: s.definition_vi || '',
          english_meaning: s.definition_en || '',
          pos: s.grammar ? s.grammar.replace(/[\[\]]/g, '').trim() : result.pos || '',
          example: s.examples?.[0]?.en || '',
          example_vi: s.examples?.[0]?.vi || '',
        }))
      : [
          {
            meaning: result.meaning || result.viSummary || '',
            english_meaning: result.english_meaning || '',
            pos: result.pos || '',
            example: result.example || '',
            example_vi: result.example_vi || '',
          },
        ]
    : [];

  const trendingWords = [
    { word: 'ubiquitous', tag: 'IELTS 7.5' },
    { word: 'resilient', tag: 'B2' },
    { word: 'mitigate', tag: 'C1' },
    { word: 'pragmatic', tag: 'C1' },
    { word: 'alleviate', tag: 'IELTS 7.0' },
    { word: 'meticulous', tag: 'C1' },
    { word: 'make sense', tag: 'THPT' },
    { word: 'corroborate', tag: 'C1' },
  ];
  const suggestedWords = trendingWords.slice(0, 5).map((item) => item.word);

  return (
    <div id="page-dictionary" className="page active min-h-screen text-[#3D352E] bg-[#FAF5EB] font-['Quicksand',sans-serif]">

      {/* ========================================================================= */}
      {/* MOBILE LAYOUT (block lg:hidden)                                           */}
      {/* ========================================================================= */}
      <div className="block lg:hidden w-full max-w-[540px] mx-auto min-h-screen px-4 pt-2 hi-mobile-pb pwa-safe-top">
        {/* Mobile Header Bar */}
        <header className="flex justify-between items-center w-full py-2 mb-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#4D6B53] shrink-0" />
            <h1 className="text-[22px] font-black font-heading text-[#382E2B] tracking-tight">Từ điển</h1>
          </div>
        </header>

        {/* Search Box */}
        <section className="w-full mb-4">
          <div
            ref={mobileBoxRef}
            className="border-2 border-[#382E2B] bg-[#FFFDF9] rounded-full p-1.5 pl-4 flex items-center justify-between shadow-[0_3px_0px_#382E2B] focus-within:ring-2 focus-within:ring-[#4D6B53]/25 relative"
          >
            <div className="flex items-center space-x-2.5 flex-1 min-w-0 pr-2">
              <Search className="w-4 h-4 text-[#6E6259] shrink-0" />
              <input
                value={query}
                onFocus={handleInputFocus}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Nhập từ, cụm từ hoặc thành ngữ..."
                className="w-full min-w-0 bg-transparent border-none p-0 text-base lg:text-sm font-bold text-[#382E2B] placeholder-[#8E8176] focus:outline-none"
                type="text"
              />
              {query && (
                <button
                  type="button"
                  onClick={clearInput}
                  aria-label="Xóa từ khóa"
                  className="w-11 h-11 -my-2 -mr-1 flex items-center justify-center rounded-full text-[#6E6259] hover:text-[#382E2B] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <CrayonButton
              variant="ink"
              size="sm"
              onClick={() => searchWord()}
              className="px-5 shrink-0 min-h-[40px]"
            >
              Tra
            </CrayonButton>

            <DictionaryDropdown
              showSuggestions={showSuggestions}
              query={query}
              recentSearchItems={recentSearchItems}
              suggestions={suggestions}
              activeSuggestIdx={activeSuggestIdx}
              onSelectWord={(w) => searchWord(w)}
              onFillWord={(w) => {
                setQuery(w);
                handleInputChange(w);
              }}
              onRemoveRecent={removeRecent}
              onClearRecent={clearRecent}
            />
          </div>
        </section>

        {/* Mobile Result State */}
        {status === 'loading' ? (
          <div className="py-16 text-center text-[#786F66]">
            <RotateCcw className="w-7 h-7 animate-spin mx-auto mb-2 text-[#557A46] shrink-0" />
            <p className="text-sm font-bold">Đang tra cứu từ điển...</p>
          </div>
        ) : status === 'error' ? (
          <CrayonCard variant="compact" padding="md" className="bg-red-50 border-red-300 text-center text-red-700 text-xs font-bold space-y-3">
            <p>{errorMessage || 'Không tìm thấy từ vựng này. Vui lòng thử lại.'}</p>
            {didYouMean.length > 0 && (
              <div className="pt-2 border-t border-red-200/80 space-y-1.5">
                <span className="block text-[11px] font-extrabold text-[#3D352E]">Có thể bạn muốn tìm:</span>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {didYouMean.map((item) => (
                    <button
                      key={item.word}
                      type="button"
                      onClick={() => searchWord(item.word)}
                      className="px-2.5 py-1 rounded-full bg-white text-[#3D352E] border border-[#3D352E] shadow-[0_1.5px_0px_#3D352E] text-xs font-bold hover:bg-[#FAF5EB] cursor-pointer"
                    >
                      {item.word}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CrayonCard>
        ) : result ? (
          <CrayonCard as="section" variant="elevated" padding="md" className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b-2 border-dashed border-[#3D352E]/15">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-black text-[#3D352E] break-words">{result.word}</h2>
                  {result.matchedFrom && (
                    <span className="text-[11px] font-bold text-[#557A46] bg-[#EAF5E4] px-2 py-0.5 rounded-full border border-[#557A46]/40">
                      Gốc từ của &ldquo;{result.matchedFrom}&rdquo;
                    </span>
                  )}
                  {result.cefr && (
                    <span className="bg-[#F5B745] text-[#3D352E] text-xs font-black px-2 py-0.5 rounded-full border-2 border-[#3D352E]">
                      {result.cefr}
                    </span>
                  )}
                  {result.pos && (
                    <CrayonChip tone="primary">
                      {result.pos}
                    </CrayonChip>
                  )}
                </div>
                <div className="flex items-center space-x-2 mt-1.5 text-xs font-mono text-[#786F66]">
                  {formattedPhonetic && <span>{formattedPhonetic}</span>}
                  <CrayonButton
                    variant="outline"
                    size="sm"
                    onClick={() => playAudio(result.word)}
                    className="min-h-[40px] px-3.5 py-1.5 bg-[#FAF5EB] hover:bg-[#FAEBE1] gap-1.5"
                  >
                    <Volume2 className="w-4 h-4 text-[#382E2B] shrink-0" />
                    <span>Nghe</span>
                  </CrayonButton>
                </div>
              </div>
              <CrayonButton
                variant="secondary"
                size="sm"
                onClick={() => openSaveModal()}
                className="px-3.5 gap-1 shrink-0"
              >
                <span>+</span>
                <span>Thêm</span>
              </CrayonButton>
            </div>

            {/* Definitions */}
            {entriesToRender.map((entry, idx) => (
              <div key={idx} className="space-y-2">
                <div className="text-xs font-bold uppercase text-[#DE5D53] flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
                  <span>NGHĨA TIẾNG VIỆT {entriesToRender.length > 1 ? `#${idx + 1}` : ''}</span>
                </div>
                <p className="text-base font-bold text-[#3D352E] leading-snug">
                  {entry.meaning}
                </p>
                {entry.english_meaning && (
                  <div className="p-2.5 bg-[#EAF5E4]/70 rounded-xl border border-[#557A46]/40">
                    <span className="text-[11px] font-bold uppercase text-[#557A46] tracking-wider block mb-0.5">
                      English Meaning
                    </span>
                    <p className="text-xs font-semibold text-[#3D352E] leading-relaxed">
                      {entry.english_meaning}
                    </p>
                  </div>
                )}

                {entry.example && (
                  <div className="p-3 bg-[#FAF5EB] rounded-xl border border-dashed border-[#3D352E]/30 text-xs text-[#594B43]">
                    <span className="font-bold text-[#DE5D53] block mb-0.5">Ví dụ:</span>
                    <p className="italic font-medium">"{entry.example}"</p>
                    {entry.example_vi && <p className="text-[12px] text-[#6E6259] mt-1">→ {entry.example_vi}</p>}
                  </div>
                )}
              </div>
            ))}

            {/* Thumb-Zone quick action bar inside result card */}
            <div className="pt-3 border-t border-dashed border-[#E3D7C5] grid grid-cols-2 gap-2.5">
              <CrayonButton
                variant="outline"
                size="md"
                onClick={() => {
                  triggerHaptic(8);
                  playAudio(result.word);
                }}
                className="min-h-[44px] justify-center gap-1.5"
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>Nghe IPA</span>
              </CrayonButton>
              <CrayonButton
                variant="primary"
                size="md"
                onClick={() => {
                  triggerHaptic(10);
                  openSaveModal();
                }}
                className="min-h-[44px] justify-center gap-1.5"
              >
                <Bookmark className="w-4 h-4 shrink-0" />
                <span>Lưu sổ từ</span>
              </CrayonButton>
            </div>
          </CrayonCard>
        ) : (
          /* Smarter Search Idle View — never blank (Recent + Trending + Personal Weak Words) */
          <div className="space-y-4">
            {recentSearchItems && recentSearchItems.length > 0 && (
              <CrayonCard variant="grouped" padding="md" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[#6E6259]">
                    <Clock className="w-3.5 h-3.5 text-[#4D6B53]" />
                    <span>Tra gần đây</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      clearRecent();
                    }}
                    className="text-[12px] font-bold text-[#D95D39] min-h-[32px] px-1 cursor-pointer"
                  >
                    Xóa hết
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearchItems.slice(0, 8).map((item) => (
                    <span
                      key={item.word}
                      className="inline-flex items-center rounded-full bg-[#FAF5EB] border border-[#E3D7C5] pl-3 pr-1 py-1 text-[13px] font-bold text-[#382E2B]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(8);
                          searchWord(item.word);
                        }}
                        className="cursor-pointer pr-1"
                      >
                        {item.word}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecent(item.word)}
                        aria-label={`Xóa ${item.word}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#6E6259] hover:text-[#D95D39] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </CrayonCard>
            )}

            {dueWeakWords.length > 0 && (
              <CrayonCard variant="grouped" padding="md" className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[#D95D39]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Gợi ý từ sổ cần ôn của bạn</span>
                </div>
                <div className="divide-y divide-[#E3D7C5]/75 -mx-4 px-4">
                  {dueWeakWords.map((item) => (
                    <button
                      key={item.word}
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        searchWord(item.word);
                      }}
                      className="w-full min-h-[46px] py-2 flex items-center justify-between gap-3 text-left active:bg-[#FAF5EB] cursor-pointer"
                    >
                      <span className="text-[14px] font-bold text-[#382E2B] truncate">{item.word}</span>
                      <span className="text-[12px] font-semibold text-[#6E6259] truncate max-w-[55%] text-right">
                        {item.meaning || 'Chạm để tra'}
                      </span>
                    </button>
                  ))}
                </div>
              </CrayonCard>
            )}

            <CrayonCard variant="grouped" padding="md" className="space-y-3">
              <div className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[#4D6B53]">
                <Flame className="w-3.5 h-3.5 text-[#D98A1C] shrink-0" />
                <span>Từ nóng THPT &amp; IELTS</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {trendingWords.map((item) => (
                  <button
                    key={item.word}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      searchWord(item.word);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FAF5EB] border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] text-[13px] font-bold text-[#382E2B] inline-flex items-center gap-1.5 active:translate-y-0.5 cursor-pointer transition-transform"
                  >
                    <span>{item.word}</span>
                    <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53]">
                      {item.tag}
                    </span>
                  </button>
                ))}
              </div>
            </CrayonCard>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* DESKTOP LAYOUT (hidden lg:flex)                                           */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex flex-col min-w-0 flex-1 lg:pl-[var(--sidebar-w,244px)]">
        {/* Main Search & Results */}
        <div className="max-w-6xl mx-auto px-6 xl:px-8 pt-6 w-full pb-12 space-y-6">
          {/* Big Search Bar Container */}
          <section className="space-y-4">
            <div
              ref={desktopBoxRef}
              className="relative bg-white border-2 border-[#3D352E] rounded-full p-2 pl-6 shadow-[0_3px_0px_#3D352E] flex items-center focus-within:ring-2 focus-within:ring-[#557A46]/30"
            >
              <Search className="w-5 h-5 text-[#786F66] mr-3 shrink-0" />
              <input
                value={query}
                onFocus={handleInputFocus}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Nhập từ, cụm từ hoặc thành ngữ..."
                className="w-full bg-transparent border-none text-base md:text-lg font-bold text-[#3D352E] placeholder:text-[#786F66]/70 focus:outline-none"
                type="text"
              />
              {query && (
                <button type="button" onClick={clearInput} aria-label="Xóa từ khóa" className="text-sm text-[#786F66] hover:text-[#3D352E] font-bold px-3 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              )}
              <CrayonButton
                variant="ink"
                size="lg"
                onClick={() => searchWord()}
                className="px-7 shrink-0"
              >
                <span>Tra từ</span>
              </CrayonButton>

              <DictionaryDropdown
                showSuggestions={showSuggestions}
                query={query}
                recentSearchItems={recentSearchItems}
                suggestions={suggestions}
                activeSuggestIdx={activeSuggestIdx}
                onSelectWord={(w) => searchWord(w)}
                onFillWord={(w) => {
                  setQuery(w);
                  handleInputChange(w);
                }}
                onRemoveRecent={removeRecent}
                onClearRecent={clearRecent}
              />
            </div>

            {/* Suggested Words Row */}
            <div className="flex items-center flex-wrap gap-2 pt-1 text-sm">
              <span className="text-xs font-bold uppercase tracking-wider text-[#786F66] mr-1">
                <span className="inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" /> TỪ KHÓA HAY GẶP:</span>
              </span>
              {suggestedWords.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => searchWord(word)}
                  className="bg-[#FAF5EB] border-2 border-[#3D352E] px-3 py-1 rounded-full text-xs font-extrabold hover:bg-[#FAEBE1] text-[#3D352E] shadow-[0_2px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                >
                  {word}
                </button>
              ))}
            </div>
          </section>

          {/* Result Master-Detail Grid (12 cols) */}
          {status === 'loading' ? (
            <CrayonCard variant="elevated" padding="lg" className="py-24 text-center text-[#786F66]">
              <RotateCcw className="w-10 h-10 animate-spin mx-auto mb-3 text-[#DE5D53] shrink-0" />
              <p className="text-base font-bold">Đang tra cứu từ điển...</p>
            </CrayonCard>
          ) : status === 'error' ? (
            <CrayonCard variant="elevated" padding="lg" className="p-8 bg-red-50 border-red-300 text-center text-red-700 font-bold space-y-4">
              <p>{errorMessage || 'Không tìm thấy từ vựng này trong kho từ điển.'}</p>
              {didYouMean.length > 0 && (
                <div className="pt-3 border-t border-red-200/80 space-y-2">
                  <span className="block text-xs font-extrabold text-[#3D352E]">Có thể bạn muốn tìm:</span>
                  <div className="flex flex-wrap justify-center gap-2">
                    {didYouMean.map((item) => (
                      <button
                        key={item.word}
                        type="button"
                        onClick={() => searchWord(item.word)}
                        className="px-3.5 py-1.5 rounded-full bg-white text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-xs font-extrabold hover:bg-[#FAF5EB] cursor-pointer"
                      >
                        {item.word}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CrayonCard>
          ) : result ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              {/* Left Column: Word Details (7 cols) */}
              <section className="lg:col-span-7 space-y-6">
                <CrayonCard variant="elevated" padding="lg" className="p-6 sm:p-7 space-y-6">
                  {/* Word Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-[#3D352E]/15">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-3xl sm:text-4xl font-extrabold text-[#3D352E] tracking-tight break-words">{result.word}</h3>
                        {result.matchedFrom && (
                          <span className="text-xs font-bold text-[#557A46] bg-[#EAF5E4] px-2.5 py-0.5 rounded-full border border-[#557A46]/40">
                            Gốc từ của &ldquo;{result.matchedFrom}&rdquo;
                          </span>
                        )}
                        {result.cefr && (
                          <span className="bg-[#F5B745] border-2 border-[#3D352E] text-[#3D352E] text-xs font-black px-2.5 py-0.5 rounded-full shadow-[0_2px_0px_#3D352E]">
                            {result.cefr}
                          </span>
                        )}
                        {result.pos && (
                          <CrayonChip tone="primary">
                            {result.pos}
                          </CrayonChip>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 mt-2 text-sm font-semibold text-[#786F66]">
                        {formattedPhonetic && <span className="font-mono text-base text-[#3D352E]/80">{formattedPhonetic}</span>}
                        <CrayonButton
                          variant="outline"
                          size="sm"
                          onClick={() => playAudio(result.word)}
                          className="min-h-[38px] px-3.5 gap-1.5"
                        >
                          <Volume2 className="w-3.5 h-3.5 shrink-0" /> <span>Phát âm</span>
                        </CrayonButton>
                      </div>
                    </div>

                    <CrayonButton
                      variant="secondary"
                      size="md"
                      onClick={openSaveModal}
                      className="px-5 gap-2 shrink-0"
                    >
                      <span className="text-base leading-none">+</span>
                      <span>Thêm vào Sổ từ</span>
                    </CrayonButton>
                  </div>

                  {/* Vietnamese Definition */}
                  {entriesToRender.map((entry, idx) => (
                    <div key={idx} className="space-y-3 pt-1 border-b border-[#3D352E]/10 pb-5 last:border-0 last:pb-0">
                      <div className="space-y-1.5">
                        <div className="text-xs font-extrabold tracking-wider uppercase text-[#DE5D53] flex items-center space-x-1.5">
                          <Tag className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
                          <span>NGHĨA TIẾNG VIỆT {entriesToRender.length > 1 ? `#${idx + 1}` : ''}</span>
                        </div>
                        <p className="text-xl font-bold text-[#3D352E] leading-snug">
                          {entry.meaning}
                        </p>
                        {entry.english_meaning && (
                          <div className="mt-2 p-3 bg-[#EAF5E4]/70 rounded-2xl border border-[#557A46]/40">
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#557A46] block mb-0.5">
                              ENGLISH MEANING
                            </span>
                            <p className="text-sm font-semibold text-[#3D352E] leading-relaxed">
                              {entry.english_meaning}
                            </p>
                          </div>
                        )}
                      </div>

                      {entry.example && (
                        <div className="space-y-2">
                          <div className="text-xs font-extrabold tracking-wider uppercase text-[#3D352E] flex items-center space-x-1.5">
                            <MessageSquare className="w-3.5 h-3.5 text-[#3D352E] shrink-0" />
                            <span>VÍ DỤ NGỮ CẢNH THỰC TẾ</span>
                          </div>
                          <div className="bg-[#FAF5EB] border-2 border-dashed border-[#3D352E]/40 p-4 rounded-2xl space-y-1.5">
                            <p className="text-sm font-bold text-[#3D352E] leading-relaxed">
                              "{entry.example}"
                            </p>
                            {entry.example_vi && (
                              <p className="text-xs font-semibold text-[#786F66]">
                                → {entry.example_vi}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </CrayonCard>
              </section>

              {/* Right Column: Sticky Inspector — Quick Actions, Co-learner & Recent Switch (5 cols) */}
              <section className="lg:col-span-5 lg:sticky lg:top-6 space-y-5">
                <CrayonCard variant="elevated" padding="md" className="p-5 space-y-3.5">
                  <div className="flex items-center gap-3">
                    <img
                      alt="Bé Hổ Mascot"
                      src="/mascot/mascot_cozy.png"
                      className="w-14 h-14 object-contain mix-blend-multiply shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#D95D39]">Bé Hổ Churbito gợi ý</div>
                      <p className="text-xs font-semibold text-[#6E6259] mt-0.5 leading-relaxed">
                        Lưu <strong className="text-[#382E2B]">{result.word}</strong> vào Sổ từ để FSRS-6 tự nhắc ôn đúng lúc quên.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <CrayonButton
                      variant="outline"
                      size="md"
                      onClick={() => copyWord(result.word)}
                      className="w-full justify-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>Sao chép</span>
                    </CrayonButton>
                    <CrayonButton
                      variant="primary"
                      size="md"
                      onClick={openSaveModal}
                      className="w-full justify-center gap-1.5 hi-crayon-btn-highlight"
                    >
                      <Bookmark className="w-3.5 h-3.5 shrink-0" />
                      <span>Lưu sổ từ</span>
                    </CrayonButton>
                  </div>
                </CrayonCard>

                {recentSearchItems && recentSearchItems.length > 0 && (
                  <CrayonCard variant="grouped" padding="md" className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6259]">
                        <Clock className="w-3.5 h-3.5 text-[#4D6B53]" />
                        <span>Tra gần đây</span>
                      </span>
                      <button
                        type="button"
                        onClick={clearRecent}
                        className="text-xs font-bold text-[#D95D39] hover:underline cursor-pointer"
                      >
                        Xóa hết
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {recentSearchItems.slice(0, 8).map((item) => (
                        <button
                          key={item.word}
                          type="button"
                          onClick={() => searchWord(item.word)}
                          className="px-3 py-1 rounded-full bg-[#FAF5EB] hover:bg-[#F5EFE3] border border-[#E3D7C5] text-xs font-bold text-[#382E2B] cursor-pointer transition-colors"
                        >
                          {item.word}
                        </button>
                      ))}
                    </div>
                  </CrayonCard>
                )}
              </section>
            </div>
          ) : (
            /* Smarter Search 3-Column Hub on Desktop (Synced with Mobile) */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              {/* Column 1: Recent Searches */}
              <CrayonCard variant="grouped" padding="md" className="space-y-3 h-full">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-[#E3D7C5]">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6259]">
                    <Clock className="w-4 h-4 text-[#4D6B53]" />
                    <span>Tra gần đây</span>
                  </span>
                  {recentSearchItems && recentSearchItems.length > 0 && (
                    <button
                      type="button"
                      onClick={clearRecent}
                      className="text-xs font-bold text-[#D95D39] hover:underline cursor-pointer"
                    >
                      Xóa hết
                    </button>
                  )}
                </div>
                {recentSearchItems && recentSearchItems.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {recentSearchItems.slice(0, 10).map((item) => (
                      <span
                        key={item.word}
                        className="inline-flex items-center rounded-full bg-[#FAF5EB] border border-[#E3D7C5] pl-3 pr-1 py-1 text-xs font-bold text-[#382E2B]"
                      >
                        <button
                          type="button"
                          onClick={() => searchWord(item.word)}
                          className="cursor-pointer pr-1 hover:text-[#4D6B53]"
                        >
                          {item.word}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecent(item.word)}
                          aria-label={`Xóa ${item.word}`}
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[#6E6259] hover:text-[#D95D39] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-[#6E6259] leading-relaxed">
                    Lịch sử tra cứu sẽ xuất hiện tại đây để bạn mở lại chỉ với 1 lần nhấn.
                  </p>
                )}
              </CrayonCard>

              {/* Column 2: Personal Due/Weak Words */}
              <CrayonCard variant="grouped" padding="md" className="space-y-3 h-full">
                <div className="flex items-center gap-1.5 pb-2 border-b border-dashed border-[#E3D7C5] text-xs font-bold uppercase tracking-wider text-[#D95D39]">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Gợi ý từ sổ cần ôn</span>
                </div>
                {dueWeakWords.length > 0 ? (
                  <div className="divide-y divide-[#E3D7C5]/75">
                    {dueWeakWords.map((item) => (
                      <button
                        key={item.word}
                        type="button"
                        onClick={() => searchWord(item.word)}
                        className="w-full py-2 flex items-center justify-between gap-2 text-left hover:bg-[#FAF5EB] rounded-lg px-1.5 transition-colors cursor-pointer"
                      >
                        <span className="text-sm font-bold text-[#382E2B] truncate">{item.word}</span>
                        <span className="text-xs font-semibold text-[#6E6259] truncate max-w-[55%] text-right">
                          {item.meaning || 'Tra ngay'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-[#6E6259] leading-relaxed">
                    Các từ đến hạn ôn tập FSRS-6 của bạn sẽ tự động gợi ý ở đây để tra nhanh nghĩa và ví dụ.
                  </p>
                )}
              </CrayonCard>

              {/* Column 3: Trending THPT & IELTS */}
              <CrayonCard variant="grouped" padding="md" className="space-y-3 h-full">
                <div className="flex items-center gap-1.5 pb-2 border-b border-dashed border-[#E3D7C5] text-xs font-bold uppercase tracking-wider text-[#4D6B53]">
                  <Flame className="w-4 h-4 text-[#D98A1C] shrink-0" />
                  <span>Từ nóng THPT &amp; IELTS</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {trendingWords.map((item) => (
                    <button
                      key={item.word}
                      type="button"
                      onClick={() => searchWord(item.word)}
                      className="px-3 py-1.5 rounded-full bg-[#FAF5EB] hover:bg-[#F5EFE3] border border-[#E3D7C5] text-xs font-bold text-[#382E2B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <span>{item.word}</span>
                      <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53]">
                        {item.tag}
                      </span>
                    </button>
                  ))}
                </div>
              </CrayonCard>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export default PageDictionary;
