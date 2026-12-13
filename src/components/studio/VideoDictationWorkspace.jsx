// src/components/studio/VideoDictationWorkspace.jsx
// Independent Video Dictation workspace modeled after clean split-screen dictation layout,
// styled strictly with HiVocab's Crayon One UI component system.

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  ArrowRight,
  Lightbulb,
  StickyNote,
  Languages,
  Eye,
  EyeOff,
  Volume2,
  FileText,
  Keyboard,
  Loader2,
  SlidersHorizontal,
  Check,
  X,
} from 'lucide-react';
import { compareShadowingWords, formatCueTime } from '../../utils/studioCore.js';
import {
  playStudioTts,
  loadVideoDictationNotes,
  saveVideoDictationNote,
} from '../../services/studioService.js';
import { lookupWord } from '../../services/dictionaryService.js';
import { awardActivityXp } from '../../services/xpService.js';
import { XP_SOURCES, calculateStudioScoreXp, getVietnamDateKey } from '../../utils/xpConfig.js';

const SPEED_OPTIONS = [0.75, 0.9, 1, 1.25];

function extractDisplayTokens(text) {
  const raw = String(text || '')
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/g, "'");
  const matches = raw.match(/[\p{L}\p{N}'-]+/gu);
  return matches ? matches.filter(Boolean) : [];
}

function cleanLookupWord(token) {
  return String(token || '')
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9']+$/g, '')
    .trim();
}

export function VideoDictationLeftFooter({
  activeCue,
  isPlayingCue,
  playbackRate,
  autoStopAtCueEnd,
  onPlayCurrentCue,
  onToggleAutoStop,
}) {
  const startLabel = activeCue ? formatCueTime(activeCue.start) : '0:00';
  const endLabel = activeCue
    ? formatCueTime(
        Math.max(Number(activeCue.start || 0) + 1, Number(activeCue.end || Number(activeCue.start || 0) + 3))
      )
    : '0:00';

  return (
    <div className="px-3 py-2.5 bg-[#FAF5EB] border-t-2 border-[#3D352E] flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onPlayCurrentCue}
          disabled={!activeCue}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#4D6B53] hover:bg-[#3f5944] text-white text-xs font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 active:shadow-[1px_1px_0px_#3D352E] transition-all cursor-pointer disabled:opacity-50"
        >
          {isPlayingCue ? (
            <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
          )}
          <span>{isPlayingCue ? 'Tạm dừng' : 'Phát câu này'}</span>
        </button>
        <span className="font-mono text-[11px] font-bold text-[#786F66] tabular-nums whitespace-nowrap">
          {startLabel} – {endLabel}
        </span>
      </div>

      <button
        type="button"
        onClick={onToggleAutoStop}
        title={
          autoStopAtCueEnd
            ? 'Video sẽ tự dừng khi hết câu hiện tại (bấm để tắt)'
            : 'Video đang phát liên tục (bấm để bật tự dừng cuối câu)'
        }
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-colors cursor-pointer whitespace-nowrap ${
          autoStopAtCueEnd
            ? 'bg-[#EEF5EC] text-[#2C4F20] border-[#4D6B53]/50 hover:bg-[#E1EFE0]'
            : 'bg-white text-[#786F66] border-[#3D352E]/35 hover:bg-[#FAF5EB]'
        }`}
      >
        <span className="tabular-nums">{playbackRate}x</span>
        <span>·</span>
        <span>{autoStopAtCueEnd ? 'Tự dừng cuối câu' : 'Phát liên tục'}</span>
      </button>
    </div>
  );
}

export function VideoDictationProgressCard({ completedCount, totalCues, progressPct }) {
  return (
    <div className="bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl p-3.5 shadow-[2.5px_2.5px_0px_#3D352E] space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
        <span className="text-[#554D42]">Tiến độ bài nghe</span>
        <span className="text-[#4D6B53] tabular-nums font-black">
          {progressPct}%
          <span className="text-[11px] font-bold text-[#786F66] ml-1.5">
            ({completedCount}/{totalCues} câu)
          </span>
        </span>
      </div>
      <div className="w-full h-2.5 rounded-full bg-[#FAF5EB] border border-[#3D352E]/40 overflow-hidden">
        <div
          className="h-full bg-[#4D6B53] transition-all duration-300 rounded-full"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}

export function VideoDictationWorkspace({
  clip,
  cues,
  activeCueIdx,
  loadingCues,
  cuesLoadError,
  onRetryLoadCues,
  voice,
  playbackRate,
  isPlayingCue,
  dictationScores = {},
  onPlayCurrentCue,
  onReplayCue,
  onSelectCue,
  onRateChange,
  onScoreSaved,
}) {
  const [panelView, setPanelView] = useState('dictation'); // 'dictation' | 'transcript'
  const [inputsByCue, setInputsByCue] = useState({});
  const [reportsByCue, setReportsByCue] = useState({});
  const [showAnswerByCue, setShowAnswerByCue] = useState({});
  const [showViByCue, setShowViByCue] = useState({});
  const [noteOpenByCue, setNoteOpenByCue] = useState({});
  const [notesByCue, setNotesByCue] = useState({});
  const [showWordIpaPanel, setShowWordIpaPanel] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);

  // Word pronunciation & IPA lookup state
  const [selectedWordKey, setSelectedWordKey] = useState('');
  const [wordLookupState, setWordLookupState] = useState(null);
  const lookupCacheRef = useRef(new Map());

  const textareaRef = useRef(null);
  const ctrlSoloRef = useRef(false);
  const speedMenuRef = useRef(null);

  const activeCue = cues[activeCueIdx] || cues[0] || null;
  const activeInput = inputsByCue[activeCueIdx] ?? '';
  const activeReport = reportsByCue[activeCueIdx] || null;
  const isShowingAnswer = Boolean(showAnswerByCue[activeCueIdx]);
  const isShowingVi = Boolean(showViByCue[activeCueIdx]);
  const isNoteOpen = Boolean(noteOpenByCue[activeCueIdx]);
  const activeNote = notesByCue[String(activeCueIdx)] || '';

  // Reset independent state when switching video clip
  useEffect(() => {
    setPanelView('dictation');
    setInputsByCue({});
    setReportsByCue({});
    setShowAnswerByCue({});
    setShowViByCue({});
    setNoteOpenByCue({});
    setNotesByCue(clip?.id ? loadVideoDictationNotes(clip.id) : {});
    setShowWordIpaPanel(false);
    setSelectedWordKey('');
    setWordLookupState(null);
  }, [clip?.id]);

  // Clear active word popup when cue changes
  useEffect(() => {
    setSelectedWordKey('');
    setWordLookupState(null);
  }, [activeCueIdx]);

  // Close speed popover on outside click
  useEffect(() => {
    if (!speedMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (speedMenuRef.current && !speedMenuRef.current.contains(e.target)) {
        setSpeedMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [speedMenuOpen]);

  const displayTokens = useMemo(
    () => extractDisplayTokens(activeCue?.text || ''),
    [activeCue?.text]
  );

  const handleCheck = useCallback(
    (overrideText) => {
      if (!activeCue) return null;
      const textToCheck = typeof overrideText === 'string' ? overrideText : activeInput;
      const rep = compareShadowingWords(activeCue.text, textToCheck);
      setReportsByCue((prev) => ({ ...prev, [activeCueIdx]: rep }));

      if (clip?.id && typeof onScoreSaved === 'function') {
        onScoreSaved(activeCueIdx, rep.score);
      }

      const dictXp = calculateStudioScoreXp('dictation', rep.score);
      if (dictXp > 0 && clip?.id) {
        void awardActivityXp({
          source: XP_SOURCES.STUDIO_DICTATION,
          amount: dictXp,
          sourceRef: `vdict:${clip.id}:${activeCueIdx}:${getVietnamDateKey()}`,
          meta: { clipId: clip.id, cueIdx: activeCueIdx, score: rep.score },
        });
      }
      return rep;
    },
    [activeCue, activeCueIdx, activeInput, clip?.id, onScoreSaved]
  );

  const handleHintOneWord = useCallback(() => {
    if (!activeCue) return;
    const liveRep = compareShadowingWords(activeCue.text, activeInput);
    const nextMissingIdx = liveRep.expected.findIndex((_, idx) => !liveRep.matched.has(idx));
    if (nextMissingIdx < 0) {
      handleCheck(activeInput);
      return;
    }

    const hintWord = displayTokens[nextMissingIdx] || liveRep.expected[nextMissingIdx] || '';
    if (!hintWord) return;

    // Build cleanly updated input preserving matched prefix words + newly hinted word
    const trimmed = activeInput.trim();
    const nextInput = trimmed ? `${trimmed} ${hintWord}` : hintWord;
    setInputsByCue((prev) => ({ ...prev, [activeCueIdx]: nextInput }));
    handleCheck(nextInput);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [activeCue, activeCueIdx, activeInput, displayTokens, handleCheck]);

  const handleNextCue = useCallback(() => {
    if (activeCueIdx < cues.length - 1) {
      onSelectCue(activeCueIdx + 1, true);
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
  }, [activeCueIdx, cues.length, onSelectCue]);

  const handlePrevCue = useCallback(() => {
    if (activeCueIdx > 0) {
      onSelectCue(activeCueIdx - 1, true);
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
  }, [activeCueIdx, onSelectCue]);

  const handleTextareaKeyDown = (e) => {
    if (e.key === 'Control') {
      ctrlSoloRef.current = true;
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      ctrlSoloRef.current = false;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      onReplayCue();
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (activeReport?.correct && activeCueIdx < cues.length - 1) {
        handleNextCue();
      } else {
        handleCheck();
      }
    }
  };

  const handleTextareaKeyUp = (e) => {
    if (e.key === 'Control' && ctrlSoloRef.current) {
      ctrlSoloRef.current = false;
      onReplayCue();
    }
  };

  const handleNoteChange = (val) => {
    setNotesByCue((prev) => ({ ...prev, [String(activeCueIdx)]: val }));
    if (clip?.id) {
      saveVideoDictationNote(clip.id, activeCueIdx, val);
    }
  };

  const handleInspectWord = async (rawToken, idxKey) => {
    const clean = cleanLookupWord(rawToken);
    if (!clean) return;
    setSelectedWordKey(idxKey);

    // Speak the word immediately
    playStudioTts({ text: clean, voice, speed: 0.9 });

    const lower = clean.toLowerCase();
    if (lookupCacheRef.current.has(lower)) {
      setWordLookupState(lookupCacheRef.current.get(lower));
      return;
    }

    setWordLookupState({ word: clean, loading: true });
    try {
      const entry = await lookupWord(clean);
      const resolved = {
        word: entry?.word || clean,
        phonetic: entry?.phonetic || entry?.ipa || '',
        pos: entry?.pos || entry?.part_of_speech || '',
        meaning:
          entry?.meaning ||
          entry?.vietnamese ||
          entry?.definitions?.[0]?.meaning ||
          entry?.meanings?.[0]?.meaning ||
          '',
        loading: false,
      };
      lookupCacheRef.current.set(lower, resolved);
      setWordLookupState(resolved);
    } catch (_) {
      const fallback = { word: clean, phonetic: '', pos: '', meaning: '', loading: false };
      setWordLookupState(fallback);
    }
  };

  // Textarea border feedback color matching Crayon UI & reference screenshot
  const textareaBorderClass = activeReport
    ? activeReport.correct
      ? 'border-[#4D6B53] bg-[#F7FBF6] focus:ring-[#4D6B53]/30'
      : 'border-[#DE5D53] bg-[#FFFDFB] focus:ring-[#DE5D53]/25'
    : 'border-[#3D352E] bg-white focus:ring-[#4D6B53]/30';

  if (loadingCues && cues.length === 0) {
    return (
      <div className="bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl sm:rounded-3xl p-8 shadow-[3px_3px_0px_#3D352E] flex flex-col items-center justify-center gap-2.5 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#4D6B53]" />
        <p className="text-xs sm:text-sm font-black text-[#3D352E]">
          Đang tải phụ đề bài nghe chép chính tả…
        </p>
      </div>
    );
  }

  if (cuesLoadError && cues.length === 0) {
    return (
      <div className="bg-[#FDECE8] border-2 border-[#3D352E] rounded-2xl sm:rounded-3xl p-5 shadow-[3px_3px_0px_#3D352E] space-y-3">
        <p className="text-xs sm:text-sm font-bold text-[#B53D2A]">{cuesLoadError}</p>
        <button
          type="button"
          onClick={onRetryLoadCues}
          className="px-3.5 py-2 rounded-xl bg-white border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] text-xs font-black text-[#2E2823] hover:bg-[#F4E3B4] cursor-pointer"
        >
          Thử tải lại phụ đề
        </button>
      </div>
    );
  }

  return (
    <div className="bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-[3px_3px_0px_#3D352E] space-y-3.5">
      {/* Row 1: Top Dictation Navigation & Playback Controls (matches screenshot header inside right card) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EFE6D6]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPlayCurrentCue}
            disabled={!activeCue}
            title={isPlayingCue ? 'Tạm dừng' : 'Phát câu hiện tại'}
            aria-label={isPlayingCue ? 'Tạm dừng' : 'Phát câu hiện tại'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#4D6B53] hover:bg-[#3f5944] text-white border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-40"
          >
            {isPlayingCue ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
          </button>

          <button
            type="button"
            disabled={activeCueIdx <= 0}
            onClick={handlePrevCue}
            title="Câu trước"
            aria-label="Câu trước"
            className="inline-flex items-center justify-center w-8 h-9 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#3D352E] border-2 border-[#3D352E] disabled:opacity-35 cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="px-2.5 py-1 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] text-xs sm:text-sm font-black text-[#2E2823] tabular-nums whitespace-nowrap">
            {cues.length > 0 ? `${activeCueIdx + 1} / ${cues.length}` : '0 / 0'}
          </span>

          <button
            type="button"
            disabled={activeCueIdx >= cues.length - 1}
            onClick={handleNextCue}
            title="Câu tiếp theo"
            aria-label="Câu tiếp theo"
            className="inline-flex items-center justify-center w-8 h-9 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#3D352E] border-2 border-[#3D352E] disabled:opacity-35 cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onReplayCue}
            disabled={!activeCue}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#2E2823] text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Nghe lại</span>
          </button>

          {/* Speed dropdown button (0.75x / 0.9x / 1x / 1.25x) */}
          <div className="relative" ref={speedMenuRef}>
            <button
              type="button"
              onClick={() => setSpeedMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#2E2823] text-xs font-black border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] cursor-pointer tabular-nums"
              title="Chọn tốc độ phát video"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#4D6B53]" />
              <span>{playbackRate}x</span>
            </button>

            {speedMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-28 bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl shadow-[3px_3px_0px_#3D352E] p-1 z-30 space-y-0.5">
                {SPEED_OPTIONS.map((rate) => {
                  const active = playbackRate === rate;
                  return (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => {
                        onRateChange(rate);
                        setSpeedMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-black cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#4D6B53] text-white'
                          : 'text-[#3D352E] hover:bg-[#FAF5EB]'
                      }`}
                    >
                      <span>{rate}x</span>
                      {active && <Check className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sub-view pill: Dictation <-> Full transcript */}
          <button
            type="button"
            onClick={() => setPanelView((v) => (v === 'dictation' ? 'transcript' : 'dictation'))}
            className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-extrabold border-2 border-[#3D352E] cursor-pointer transition-all ${
              panelView === 'transcript'
                ? 'bg-[#3D352E] text-[#F4E3B4]'
                : 'bg-[#FAF5EB] text-[#3D352E] hover:bg-[#F4E3B4]/60'
            }`}
          >
            {panelView === 'transcript' ? (
              <>
                <Keyboard className="w-3.5 h-3.5" />
                <span>Chép bài</span>
              </>
            ) : (
              <>
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Full transcript</span>
              </>
            )}
          </button>
        </div>
      </div>

      {panelView === 'transcript' ? (
        /* Full Transcript View for jumping to any cue */
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-black text-[#786F66]">
            <span>TOÀN BỘ LỜI THOẠI ({cues.length} câu)</span>
            <span>Bấm vào câu để nhảy tới bài chép</span>
          </div>
          <div className="max-h-[460px] overflow-y-auto space-y-2 pr-1">
            {cues.map((cue, idx) => {
              const isActive = idx === activeCueIdx;
              const bestScore = dictationScores[String(idx)];
              const isDone = typeof bestScore === 'number' && bestScore >= 80;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    onSelectCue(idx, true);
                    setPanelView('dictation');
                  }}
                  className={`w-full text-left rounded-2xl p-3 border-2 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#EEF5EC] border-[#3D352E] shadow-[2px_2px_0px_#3D352E]'
                      : 'bg-white border-[#E8DEC8] hover:border-[#3D352E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#786F66] mb-1">
                    <span className="tabular-nums">
                      #{idx + 1} · {formatCueTime(cue.start)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {notesByCue[String(idx)] && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFF3D1] text-[#8C5311] border border-[#D9822B]/40">
                          Có ghi chú
                        </span>
                      )}
                      {typeof bestScore === 'number' && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border tabular-nums ${
                            isDone
                              ? 'bg-[#E8F4E5] text-[#26502D] border-[#4D6B53]/40'
                              : 'bg-[#FFF5DC] text-[#A16207] border-[#D9822B]/40'
                          }`}
                        >
                          {bestScore}%
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-[#2E2823] leading-snug">
                    {cue.text}
                  </p>
                  {cue.vietnamese_translation && (
                    <p className="text-xs font-semibold text-[#786F66] mt-0.5">
                      {cue.vietnamese_translation}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Main Dictation Editor & Feedback View */
        <div className="space-y-3.5">
          {/* Row 2: Expanded Dictation Textarea + Keyboard Hint */}
          <div className="space-y-1.5">
            <textarea
              ref={textareaRef}
              rows={4}
              value={activeInput}
              onChange={(e) => {
                const val = e.target.value;
                setInputsByCue((prev) => ({ ...prev, [activeCueIdx]: val }));
              }}
              onKeyDown={handleTextareaKeyDown}
              onKeyUp={handleTextareaKeyUp}
              placeholder="Nghe câu thoại và gõ chính xác những gì bạn nghe được..."
              className={`w-full min-h-[112px] px-4 py-3 rounded-2xl border-2 text-sm sm:text-base font-bold text-[#2E2823] placeholder:text-[#9E9388] focus:outline-none focus:ring-2 transition-colors resize-y ${textareaBorderClass}`}
            />

            <p className="text-[11px] font-bold text-[#786F66] flex flex-wrap items-center gap-1 leading-relaxed">
              <kbd className="px-1.5 py-0.5 rounded-md bg-[#FAF5EB] border border-[#D7CEC0] font-mono text-[10px] font-black text-[#3D352E]">
                Ctrl
              </kbd>
              <span>/</span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-[#FAF5EB] border border-[#D7CEC0] font-mono text-[10px] font-black text-[#3D352E]">
                Tab
              </kbd>
              <span>để nghe lại ·</span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-[#FAF5EB] border border-[#D7CEC0] font-mono text-[10px] font-black text-[#3D352E]">
                Enter
              </kbd>
              <span>để kiểm tra / sang câu tiếp theo</span>
            </p>
          </div>

          {/* Row 3: Primary Action Buttons (Kiểm tra · Next -> · Hint (Gợi ý 1 từ) · Replay · + Note) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCheck()}
              disabled={!activeCue}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4D6B53] hover:bg-[#3f5944] text-white text-xs font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 active:shadow-[1px_1px_0px_#3D352E] transition-all cursor-pointer disabled:opacity-45"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Kiểm tra</span>
            </button>

            <button
              type="button"
              onClick={handleNextCue}
              disabled={activeCueIdx >= cues.length - 1}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#2E2823] text-xs font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 active:shadow-[1px_1px_0px_#3D352E] transition-all cursor-pointer disabled:opacity-40"
            >
              <span>Next</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={handleHintOneWord}
              disabled={!activeCue}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF6DF] hover:bg-[#FDEBC1] text-[#7A4407] text-xs font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 active:shadow-[1px_1px_0px_#3D352E] transition-all cursor-pointer disabled:opacity-40"
            >
              <Lightbulb className="w-3.5 h-3.5 shrink-0 text-[#D9822B]" />
              <span>Hint (Gợi ý 1 từ)</span>
            </button>

            <button
              type="button"
              onClick={onReplayCue}
              disabled={!activeCue}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#2E2823] text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setNoteOpenByCue((prev) => ({ ...prev, [activeCueIdx]: !prev[activeCueIdx] }))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer ${
                isNoteOpen || activeNote
                  ? 'bg-[#F4E3B4] text-[#2E2823]'
                  : 'bg-white hover:bg-[#FAF5EB] text-[#2E2823]'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5 shrink-0 text-[#B45309]" />
              <span>{activeNote ? 'Note ✓' : '+ Note'}</span>
            </button>
          </div>

          {/* Row 4: Secondary Utility Row (Dịch Tiếng Việt on left · Xem đáp án on right) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() =>
                setShowViByCue((prev) => ({ ...prev, [activeCueIdx]: !prev[activeCueIdx] }))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                isShowingVi
                  ? 'bg-[#EEF5EC] text-[#2C4F20] border-[#4D6B53]/55'
                  : 'bg-[#FAF5EB] text-[#554D42] border-[#E3D7C5] hover:border-[#3D352E]'
              }`}
            >
              <Languages className="w-3.5 h-3.5 shrink-0" />
              <span>Dịch Tiếng Việt</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setShowAnswerByCue((prev) => ({ ...prev, [activeCueIdx]: !prev[activeCueIdx] }))
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-extrabold text-[#554D42] hover:text-[#2E2823] hover:bg-[#FAF5EB] transition-colors cursor-pointer"
            >
              {isShowingAnswer ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Ẩn đáp án</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>Xem đáp án</span>
                </>
              )}
            </button>
          </div>

          {/* Optional Collapsible Vietnamese Translation */}
          {isShowingVi && (
            <div className="rounded-2xl bg-[#EEF5EC] border border-[#4D6B53]/40 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#26502D] leading-relaxed">
              {activeCue?.vietnamese_translation || 'Câu này chưa có bản dịch tiếng Việt.'}
            </div>
          )}

          {/* Optional Collapsible Full Answer */}
          {isShowingAnswer && activeCue && (
            <div className="rounded-2xl bg-[#FAF5EB] border border-[#3D352E]/35 px-3.5 py-2.5 space-y-1">
              <div className="text-[10.5px] font-black uppercase tracking-wide text-[#786F66]">
                Đáp án câu #{activeCueIdx + 1}
              </div>
              <p className="text-xs sm:text-sm font-black text-[#2E2823] leading-relaxed">
                {activeCue.text}
              </p>
            </div>
          )}

          {/* Optional Collapsible Personal Note Editor */}
          {isNoteOpen && (
            <div className="rounded-2xl bg-[#FFF9E8] border-2 border-[#D9822B]/50 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-[#8C5311]">
                  Ghi chú cá nhân cho câu #{activeCueIdx + 1} (tự động lưu)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setNoteOpenByCue((prev) => ({ ...prev, [activeCueIdx]: false }))
                  }
                  className="p-0.5 rounded-lg text-[#8C5311] hover:bg-[#FDEBC1] cursor-pointer"
                  aria-label="Đóng ghi chú"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                value={activeNote}
                onChange={(e) => handleNoteChange(e.target.value)}
                placeholder="Ghi lại từ nối âm, cụm từ mới hoặc chỗ bạn hay nghe nhầm..."
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#D9822B]/40 text-xs font-bold text-[#2E2823] focus:outline-none focus:ring-2 focus:ring-[#D9822B]/30"
              />
            </div>
          )}

          {/* Row 5: Accuracy & Word-by-Word Feedback Box (matches screenshot card) */}
          {activeCue && (activeReport || isShowingAnswer) && (
            <div className="bg-[#FAF5EB] border-2 border-[#E8DEC8] rounded-2xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-black text-[#2E2823] tabular-nums">
                  {activeReport
                    ? `Độ chính xác: ${activeReport.score}% (${activeReport.matched.size}/${activeReport.expected.length} từ)`
                    : `Tổng cộng ${displayTokens.length} từ trong câu`}
                </span>
                {activeReport?.correct && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#4D6B53] text-white text-[10.5px] font-black">
                    <Check className="w-3 h-3" />
                    <span>Chuẩn xác 100%!</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(activeReport ? activeReport.expected : displayTokens).map((normWord, wi) => {
                  const hit = activeReport ? activeReport.matched.has(wi) : false;
                  const prettyWord = displayTokens[wi] || normWord;
                  if (hit) {
                    return (
                      <button
                        key={wi}
                        type="button"
                        onClick={() => {
                          setShowWordIpaPanel(true);
                          handleInspectWord(prettyWord, `slot-${wi}`);
                        }}
                        title="Bấm để nghe phát âm & xem IPA"
                        className="px-2.5 py-1 rounded-xl bg-[#E8F4E5] hover:bg-[#D9EDD5] text-[#26502D] border border-[#4D6B53]/45 text-xs sm:text-[13px] font-extrabold cursor-pointer transition-colors"
                      >
                        {prettyWord}
                      </button>
                    );
                  }
                  return (
                    <span
                      key={wi}
                      className={`px-2.5 py-1 rounded-xl border text-xs sm:text-[13px] font-extrabold ${
                        isShowingAnswer
                          ? 'bg-[#FDECE8] text-[#B53D2A] border-[#DE5D53]/45'
                          : 'bg-[#FDECE8]/85 text-[#C83E2B] border-[#DE5D53]/35 font-mono tracking-widest'
                      }`}
                    >
                      {isShowingAnswer ? prettyWord : '---'}
                    </span>
                  );
                })}
              </div>

              {activeReport && activeReport.extra.length > 0 && (
                <p className="text-[11px] font-bold text-[#B53D2A]">
                  Từ thừa / gõ sai chính tả:{' '}
                  <span className="font-black">{activeReport.extra.join(', ')}</span>
                </p>
              )}
            </div>
          )}

          {/* Row 6: Interactive Pronunciation & IPA Strip (matches bottom bar in screenshot) */}
          {activeCue && (
            <div className="bg-[#FAF5EB] border border-[#E8DEC8] rounded-2xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#3D352E]">
                  <Volume2 className="w-4 h-4 text-[#4D6B53] shrink-0" />
                  <span>Tra phát âm &amp; IPA (Bấm vào từng từ)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWordIpaPanel((v) => !v)}
                  className="text-xs font-black text-[#4D6B53] hover:text-[#2C4F20] underline-offset-2 hover:underline cursor-pointer"
                >
                  {showWordIpaPanel ? 'Ẩn các từ trong câu' : 'Hiện các từ trong câu'}
                </button>
              </div>

              {showWordIpaPanel && (
                <div className="space-y-2.5 pt-1 border-t border-[#E8DEC8]">
                  <div className="flex flex-wrap gap-1.5">
                    {displayTokens.map((token, wi) => {
                      const key = `ipa-${wi}`;
                      const isPicked = selectedWordKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleInspectWord(token, key)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold border-2 transition-all cursor-pointer ${
                            isPicked
                              ? 'bg-[#4D6B53] text-white border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E]'
                              : 'bg-white text-[#2E2823] border-[#D7CEC0] hover:border-[#3D352E] hover:bg-[#FFFDF9]'
                          }`}
                        >
                          <span>{token}</span>
                        </button>
                      );
                    })}
                  </div>

                  {wordLookupState && (
                    <div className="bg-white border-2 border-[#3D352E] rounded-2xl px-3.5 py-2.5 shadow-[2px_2px_0px_#3D352E] flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-[#2E2823]">
                            {wordLookupState.word}
                          </span>
                          {wordLookupState.loading ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#786F66]">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Đang tra IPA…
                            </span>
                          ) : (
                            <>
                              {wordLookupState.phonetic && (
                                <span className="font-mono text-xs font-bold text-[#4D6B53] bg-[#EEF5EC] px-2 py-0.5 rounded-lg border border-[#4D6B53]/30">
                                  {wordLookupState.phonetic.startsWith('/')
                                    ? wordLookupState.phonetic
                                    : `/${wordLookupState.phonetic}/`}
                                </span>
                              )}
                              {wordLookupState.pos && (
                                <span className="text-[10.5px] font-extrabold text-[#786F66] italic">
                                  ({wordLookupState.pos})
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        {!wordLookupState.loading && wordLookupState.meaning && (
                          <p className="text-xs font-semibold text-[#554D42]">
                            {wordLookupState.meaning}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            playStudioTts({ text: wordLookupState.word, voice, speed: 0.9 })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#4D6B53] hover:bg-[#3f5944] text-white text-[11px] font-black border border-[#3D352E] cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>Nghe</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            playStudioTts({ text: wordLookupState.word, voice, speed: 0.72 })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FAF5EB] hover:bg-[#F4E3B4] text-[#2E2823] text-[11px] font-extrabold border border-[#3D352E] cursor-pointer"
                        >
                          <span>Chậm</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default VideoDictationWorkspace;
