// src/components/studio/PronunciationResultCard.jsx
// Minimalist, clarity-first AI pronunciation scoring card & floating word pop-up.
// Reflects OpenPronounce's exact 3-pillar score weights (40% Phonemes · 30% Words · 30% Naturalness)
// while preserving 100% of audio replay, per-phoneme coaching, sentence IPA, DTW & prosody analytics.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Volume2,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  AlertCircle,
  Check,
  AlertTriangle,
  Activity,
  AudioLines,
  Lightbulb,
  Play,
  Square,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  SlidersHorizontal,
  Lock,
} from 'lucide-react';
import {
  buildSentencePronunciationView,
  getPhonemeCoachingTip,
  getPhonemeSeverity,
} from '../../utils/studioCore.js';
import { playStudioTts } from '../../services/studioService.js';
import DeepAiScoringProgress from './DeepAiScoringProgress.jsx';

const WORD_TONE = {
  good: {
    pill: 'bg-[#EEF6EC] text-[#26502D] border-[#4D6B53]/45 hover:border-[#4D6B53]',
    pillActive: 'bg-[#E1F1DE] text-[#1D4023] border-[#3D352E] ring-2 ring-[#4D6B53]/30',
    badge: 'bg-[#4D6B53] text-white',
    dot: 'bg-[#4D6B53]',
    label: 'Đọc đúng',
    textAccent: 'text-[#26502D]',
  },
  near: {
    pill: 'bg-[#FFF7E2] text-[#8A4F0B] border-[#D9822B]/70 hover:border-[#D9822B]',
    pillActive: 'bg-[#FFEDC2] text-[#733F04] border-[#3D352E] ring-2 ring-[#D9822B]/35',
    badge: 'bg-[#D9822B] text-white',
    dot: 'bg-[#D9822B]',
    label: 'Gần đúng',
    textAccent: 'text-[#8A4F0B]',
  },
  bad: {
    pill: 'bg-[#FDEEEB] text-[#A8321F] border-[#D96B43]/75 hover:border-[#D96B43]',
    pillActive: 'bg-[#FAD9D1] text-[#8F2413] border-[#3D352E] ring-2 ring-[#D96B43]/35',
    badge: 'bg-[#D96B43] text-white',
    dot: 'bg-[#D96B43]',
    label: 'Đọc sai',
    textAccent: 'text-[#A8321F]',
  },
  neutral: {
    pill: 'bg-[#F7F2E8] text-[#6B6259] border-[#D7CEC0] hover:border-[#3D352E]/60',
    pillActive: 'bg-[#EFE7D6] text-[#3D352E] border-[#3D352E]',
    badge: 'bg-[#786F66] text-white',
    dot: 'bg-[#A69B8D]',
    label: 'Chưa rõ',
    textAccent: 'text-[#6B6259]',
  },
};

const SEGMENT_MARK = {
  good: '',
  near: 'underline decoration-[#D9822B] decoration-2 underline-offset-[3px] text-[#8A4F0B]',
  bad: 'underline decoration-[#D96B43] decoration-2 underline-offset-[3px] text-[#A8321F] font-black',
  neutral: '',
};

const INLINE_PHONE_CHIP = {
  good: 'bg-white/80 text-[#26502D] border-[#4D6B53]/30',
  near: 'bg-[#FFE7B3] text-[#7A4407] border-[#D9822B]/60',
  bad: 'bg-[#FAD4CB] text-[#8F2413] border-[#D96B43]/70 font-black',
  neutral: 'bg-white/70 text-[#5C5349] border-[#D7CEC0]',
};

function renderCompactSparklineSvg(seriesA, seriesB = [], height = 74) {
  const cleanA = (seriesA || []).map(Number).filter(Number.isFinite);
  const cleanB = (seriesB || []).map(Number).filter(Number.isFinite);
  const combined = [...cleanA, ...cleanB];
  if (combined.length < 2) return null;

  const width = 420;
  const min = Math.min(...combined);
  const max = Math.max(...combined);
  const range = Math.max(1e-5, max - min);

  const toPoints = (arr) => {
    if (arr.length < 2) return '';
    return arr
      .map((val, idx) => {
        const x = (idx / Math.max(1, arr.length - 1)) * width;
        const y = height - 8 - ((val - min) / range) * (height - 16);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[74px] overflow-visible">
      <line
        x1="0"
        y1={height / 2}
        x2={width}
        y2={height / 2}
        stroke="#E8DEC8"
        strokeDasharray="4 4"
        strokeWidth="1"
      />
      {cleanA.length >= 2 && (
        <polyline
          fill="none"
          stroke="#4D6B53"
          strokeWidth="2.2"
          strokeDasharray="5 3"
          points={toPoints(cleanA)}
        />
      )}
      {cleanB.length >= 2 && (
        <polyline
          fill="none"
          stroke="#D96B43"
          strokeWidth="2.4"
          points={toPoints(cleanB)}
        />
      )}
    </svg>
  );
}

function scoreBarColor(pct) {
  if (!Number.isFinite(pct)) return 'bg-[#D7CEC0]';
  if (pct >= 80) return 'bg-[#4D6B53]';
  if (pct >= 55) return 'bg-[#D9822B]';
  return 'bg-[#D96B43]';
}

function CriteriaBar({ label, weightLabel, value, detail }) {
  const num = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
  return (
    <div className="bg-[#FAF5EB]/80 border border-[#E8DEC8] rounded-xl px-3 py-2 space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[11px] font-extrabold text-[#3D352E] truncate">{label}</span>
          {weightLabel && (
            <span className="text-[10px] font-bold text-[#8C8175] shrink-0">{weightLabel}</span>
          )}
        </div>
        <span className="text-xs font-black text-[#2E2823] tabular-nums shrink-0">
          {num !== null ? `${num}%` : '—'}
        </span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-[#EAE0CE] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${scoreBarColor(num)}`}
          style={{ width: `${num !== null ? Math.max(4, num) : 0}%` }}
        />
      </div>
      {detail && <div className="text-[10.5px] font-semibold text-[#786F66] truncate">{detail}</div>}
    </div>
  );
}

export function PronunciationResultCard({
  data,
  targetText,
  voice = 'af_heart',
  threshold = 75,
  recordedUrl = '',
  onPlaySample,
  samplePlaying = false,
  onRequestDeepAi,
  deepAiLocked = false,
  scoringDeepAi = false,
  scoringProgress = 0,
  scoringCompleted = false,
  showInlineDeepAiProgress = false,
}) {
  const [selectedWordIdx, setSelectedWordIdx] = useState(null);
  const [showInlineIpa, setShowInlineIpa] = useState(false);
  const [showAllIssues, setShowAllIssues] = useState(false);
  const [showAllWordPhones, setShowAllWordPhones] = useState(false);
  const [showAdvancedCharts, setShowAdvancedCharts] = useState(false);
  const [playingUserClip, setPlayingUserClip] = useState(false);
  const userAudioRef = useRef(null);

  const view = useMemo(() => {
    if (!data || !targetText) return null;
    return buildSentencePronunciationView(data, targetText);
  }, [data, targetText]);

  useEffect(() => {
    setSelectedWordIdx(null);
    setShowAllIssues(false);
  }, [data, targetText]);

  useEffect(() => {
    setShowAllWordPhones(false);
  }, [selectedWordIdx]);

  useEffect(() => {
    if (selectedWordIdx === null) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedWordIdx(null);
      } else if (e.key === 'ArrowLeft') {
        setSelectedWordIdx((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
      } else if (e.key === 'ArrowRight' && view) {
        setSelectedWordIdx((prev) =>
          prev !== null && prev < view.wordViews.length - 1 ? prev + 1 : prev
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedWordIdx, view]);

  useEffect(() => {
    if (userAudioRef.current) {
      try {
        userAudioRef.current.pause();
      } catch {
        // ignore audio pause cleanup errors
      }
      userAudioRef.current = null;
    }
    setPlayingUserClip(false);
  }, [recordedUrl]);

  useEffect(() => {
    return () => {
      if (userAudioRef.current) {
        try {
          userAudioRef.current.pause();
        } catch {
          // ignore unmount cleanup errors
        }
        userAudioRef.current = null;
      }
    };
  }, []);

  if (!view) return null;

  const isDeepAi = view.engine !== 'local-browser';
  const scoreRounded = Number.isInteger(view.score)
    ? view.score
    : Math.round(view.score * 10) / 10;

  const scoreBadgeTone = !view.hasVoice
    ? 'bg-[#EFEAE0] text-[#786F66] border-[#3D352E]'
    : view.score >= threshold
    ? 'bg-[#E5F2E3] text-[#28532F] border-[#3D352E]'
    : view.score >= 50
    ? 'bg-[#FFF3D1] text-[#8A4F0B] border-[#3D352E]'
    : 'bg-[#FDECE8] text-[#A8321F] border-[#3D352E]';

  const issueWordIndices = view.wordViews
    .filter((w) => w.wordLevel === 'bad' || w.wordLevel === 'near')
    .map((w) => w.index);

  const selectedWord =
    selectedWordIdx !== null && view.wordViews[selectedWordIdx]
      ? view.wordViews[selectedWordIdx]
      : null;

  const selectedTone = selectedWord
    ? WORD_TONE[selectedWord.wordLevel] || WORD_TONE.neutral
    : null;

  const issueCount = view.nearCount + view.badCount;
  const { phonemeSummary, topPhonemeIssues } = view;
  const hasDtwVectors = view.expectedVector.length >= 2 && view.transcribedVector.length >= 2;
  const hasProsodyF0 = Array.isArray(view.prosody?.f0) && view.prosody.f0.length >= 2;
  const hasProsodyEnergy = Array.isArray(view.prosody?.energy) && view.prosody.energy.length >= 2;
  const hasAnyDeepChart =
    hasDtwVectors || hasProsodyF0 || hasProsodyEnergy || view.heardConfidence.length > 0;

  const handlePlaySampleInPopup = () => {
    if (!selectedWord) return;
    if (typeof onPlaySample === 'function') {
      onPlaySample();
      return;
    }
    playStudioTts({ text: selectedWord.word, voice, speed: 0.9 });
  };

  const handleToggleUserRecording = () => {
    if (!recordedUrl) return;
    if (playingUserClip && userAudioRef.current) {
      userAudioRef.current.pause();
      userAudioRef.current.currentTime = 0;
      setPlayingUserClip(false);
      return;
    }
    if (!userAudioRef.current || userAudioRef.current.src !== recordedUrl) {
      const nextAudio = new Audio();
      nextAudio.playsInline = true;
      nextAudio.preload = 'auto';
      nextAudio.src = recordedUrl;
      nextAudio.load();
      userAudioRef.current = nextAudio;
    }
    const audio = userAudioRef.current;
    audio.onended = () => setPlayingUserClip(false);
    audio.onerror = () => setPlayingUserClip(false);
    audio.currentTime = 0;
    setPlayingUserClip(true);
    audio.play().catch(() => setPlayingUserClip(false));
  };

  const handleJumpNextIssue = () => {
    if (issueWordIndices.length === 0) return;
    if (selectedWordIdx === null) {
      setSelectedWordIdx(issueWordIndices[0]);
      return;
    }
    const next = issueWordIndices.find((idx) => idx > selectedWordIdx);
    setSelectedWordIdx(next !== undefined ? next : issueWordIndices[0]);
  };

  const visibleIssues = showAllIssues ? topPhonemeIssues : topPhonemeIssues.slice(0, 3);

  // Build selected word's unified phoneme breakdown (issues first, matched sounds tucked cleanly)
  const selectedWordPhoneItems = selectedWord
    ? (Array.isArray(selectedWord.phones) ? selectedWord.phones : []).map((p, idx) => {
        const sev = getPhonemeSeverity(p) || 'neutral';
        const heardClean = typeof p.heard === 'string' ? p.heard.trim() : '';
        const confPct = Number.isFinite(Number(p.confidence))
          ? Math.round(Number(p.confidence) * 100)
          : null;
        return {
          idx,
          expected: p.expected,
          heard: heardClean,
          severity: sev,
          confPct,
          tip: sev === 'good' ? '' : getPhonemeCoachingTip(p.expected, heardClean),
        };
      })
    : [];

  const selectedIssuePhones = selectedWordPhoneItems.filter(
    (p) => p.severity === 'bad' || p.severity === 'near'
  );
  const selectedGoodPhones = selectedWordPhoneItems.filter((p) => p.severity === 'good');
  const selectedRibbonPhones =
    selectedWordPhoneItems.length > 0
      ? selectedWordPhoneItems
      : (selectedWord?.expectedPhones || []).map((ep, idx) => ({
          idx,
          expected: ep,
          heard: selectedWord?.wordLevel === 'good' ? ep : '',
          severity: selectedWord?.wordLevel === 'good' ? 'good' : 'neutral',
          confPct: null,
          tip: '',
        }));

  const wordPopupModal =
    selectedWord && selectedTone && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-5 bg-[#2E2823]/55 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-word-popup-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedWordIdx(null);
            }}
          >
            <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-[#fffcf7] border-2 border-[#3D352E] rounded-3xl shadow-[4px_4px_0px_#3D352E] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Minimal Sticky Header */}
              <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[#EDE4D3] space-y-2.5 bg-[#fffcf7]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        id="studio-word-popup-title"
                        className="text-xl sm:text-2xl font-black text-[#2E2823] tracking-tight leading-none"
                      >
                        {selectedWord.segments.map((seg, sIdx) => (
                          <span
                            key={sIdx}
                            className={
                              selectedWord.wordLevel === 'good'
                                ? ''
                                : SEGMENT_MARK[seg.level] || ''
                            }
                          >
                            {seg.text}
                          </span>
                        ))}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${selectedTone.badge}`}
                      >
                        {selectedWord.wordLevel === 'good' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        <span>{selectedTone.label}</span>
                      </span>
                    </div>

                    {/* Concise 1-line comparison only when AI heard something different or missed it */}
                    <div className="text-xs font-semibold text-[#786F66] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>
                        Từ {selectedWord.index + 1}/{view.wordViews.length}
                      </span>
                      {selectedWord.actualWord &&
                        selectedWord.actualWord.toLowerCase() !== selectedWord.word.toLowerCase() && (
                          <span>
                            · {isDeepAi ? 'AI nghe thành' : 'Máy nghe'}{' '}
                            <strong className={`font-black ${selectedTone.textAccent}`}>
                              "{selectedWord.actualWord}"
                            </strong>
                          </span>
                        )}
                      {!selectedWord.actualWord &&
                        selectedWord.actualPhones.length === 0 &&
                        selectedWord.wordLevel !== 'good' && (
                          <span className={selectedTone.textAccent}>· Bị nuốt / chưa rõ</span>
                        )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedWordIdx(null)}
                    className="p-1.5 rounded-xl border border-[#3D352E]/30 bg-[#FAF5EB] hover:bg-[#FDECE8] text-[#3D352E] cursor-pointer shrink-0 transition-colors"
                    aria-label="Đóng pop-up"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Mini Word Switcher Strip inside popup (jump straight between words) */}
                {view.wordViews.length > 1 && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5 studio-row-scrollbar">
                    {view.wordViews.map((wv) => {
                      const tone = WORD_TONE[wv.wordLevel] || WORD_TONE.neutral;
                      const isCur = wv.index === selectedWord.index;
                      return (
                        <button
                          key={wv.index}
                          type="button"
                          onClick={() => setSelectedWordIdx(wv.index)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 cursor-pointer transition-all ${
                            isCur
                              ? 'bg-[#3D352E] text-[#fffcf7] border-[#3D352E]'
                              : 'bg-[#FAF5EB] text-[#554D42] border-[#E5DAC6] hover:border-[#3D352E]/60'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isCur ? 'bg-[#F4E3B4]' : tone.dot
                            }`}
                            aria-hidden="true"
                          />
                          <span>{wv.word}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Scrollable Body */}
              <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
                {/* 1. Unified Sound Ribbon (Expected on top, Heard diff right underneath — zero duplication) */}
                <div className="bg-[#FAF5EB] border border-[#E8DEC8] rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#786F66]">
                      Soi từng âm trong từ
                    </span>
                    <span className="text-[10.5px] font-bold text-[#8C8175]">
                      Trên: Chuẩn · Dưới: Bạn đọc
                    </span>
                  </div>

                  {selectedRibbonPhones.length > 0 ? (
                    <div className="flex flex-wrap items-stretch gap-1.5">
                      {selectedRibbonPhones.map((item) => {
                        const isBad = item.severity === 'bad';
                        const isNear = item.severity === 'near';
                        const isGood = item.severity === 'good';
                        const tileCls = isGood
                          ? 'bg-[#EEF6EC] border-[#4D6B53]/45 text-[#26502D]'
                          : isNear
                          ? 'bg-[#FFF5DC] border-[#D9822B] text-[#8A4F0B]'
                          : isBad
                          ? 'bg-[#FDECE8] border-[#D96B43] text-[#A8321F]'
                          : 'bg-white border-[#D7CEC0] text-[#3D352E]';
                        return (
                          <div
                            key={item.idx}
                            className={`min-w-[44px] px-2 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center gap-0.5 ${tileCls}`}
                          >
                            <span className="font-mono text-sm font-black leading-none">
                              /{item.expected}/
                            </span>
                            {isGood ? (
                              <span className="text-[10px] font-extrabold opacity-75 leading-none">
                                ✓
                              </span>
                            ) : isNear || isBad ? (
                              <span className="font-mono text-[10px] font-black leading-none">
                                {item.heard ? `→ ${item.heard}` : 'thiếu'}
                              </span>
                            ) : (
                              <span className="text-[10px] opacity-50 leading-none">·</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-[#786F66]">
                      Chưa có dữ liệu phiên âm cho từ này.
                    </p>
                  )}

                  {/* Equal-width Audio Compare Controls */}
                  <div
                    className={`grid gap-2 pt-0.5 ${recordedUrl ? 'grid-cols-2' : 'grid-cols-1'}`}
                  >
                    <button
                      type="button"
                      onClick={handlePlaySampleInPopup}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#4D6B53] hover:bg-[#3e5843] text-white text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      <Volume2 className={`w-3.5 h-3.5 ${samplePlaying ? 'animate-pulse' : ''}`} />
                      <span>
                        {typeof onPlaySample === 'function'
                          ? samplePlaying
                            ? 'Dừng mẫu video'
                            : 'Nghe mẫu video'
                          : 'Nghe chuẩn'}
                      </span>
                    </button>

                    {recordedUrl && (
                      <button
                        type="button"
                        onClick={handleToggleUserRecording}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F4E3B4]/40 text-[#2E2823] text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
                      >
                        {playingUserClip ? (
                          <Square className="w-3 h-3 fill-current text-[#D96B43]" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current text-[#D96B43]" />
                        )}
                        <span>{playingUserClip ? 'Dừng giọng bạn' : 'Nghe giọng bạn'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. Focused Actionable Coaching (Only deviated sounds shown prominently) */}
                {selectedIssuePhones.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#554D42]">
                        Điểm cần sửa ({selectedIssuePhones.length} âm)
                      </h4>
                      {selectedGoodPhones.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAllWordPhones((v) => !v)}
                          className="text-[11px] font-bold text-[#786F66] hover:text-[#2E2823] underline underline-offset-2 cursor-pointer"
                        >
                          {showAllWordPhones
                            ? 'Ẩn âm đã đúng'
                            : `Xem thêm ${selectedGoodPhones.length} âm đã đúng`}
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {selectedIssuePhones.map((item) => {
                        const isBad = item.severity === 'bad';
                        return (
                          <div
                            key={item.idx}
                            className={`rounded-2xl px-3.5 py-2.5 border space-y-1.5 ${
                              isBad
                                ? 'bg-[#FDECE8]/85 border-[#D96B43]/55 text-[#8F2413]'
                                : 'bg-[#FFF5DC]/90 border-[#D9822B]/55 text-[#7A4407]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-black">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] text-white ${
                                    isBad ? 'bg-[#D96B43]' : 'bg-[#D9822B]'
                                  }`}
                                >
                                  {item.heard ? 'Đọc nhầm' : 'Thiếu âm'}
                                </span>
                                <span className="font-mono text-sm">
                                  /{item.expected}/ → {item.heard ? `/${item.heard}/` : '∅'}
                                </span>
                              </div>
                              {isDeepAi && item.confPct !== null && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white/75 border border-current/20 tabular-nums">
                                  Độ lệch {item.confPct}%
                                </span>
                              )}
                            </div>

                            {item.tip && (
                              <p className="text-xs font-semibold leading-relaxed flex items-start gap-1.5">
                                <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{item.tip}</span>
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Matched phonemes tucked neatly on 1 line unless expanded */}
                    {selectedGoodPhones.length > 0 && (
                      showAllWordPhones ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {selectedGoodPhones.map((item) => (
                            <span
                              key={item.idx}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#EEF6EC] border border-[#4D6B53]/40 text-[#26502D] font-mono text-xs font-bold"
                            >
                              <Check className="w-3 h-3" />
                              <span>/{item.expected}/</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] font-semibold text-[#4D6B53] px-1">
                          Đã đọc chuẩn:{' '}
                          <span className="font-mono font-bold">
                            {selectedGoodPhones.map((item) => `/${item.expected}/`).join(' ')}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#EEF6EC] border border-[#4D6B53]/40 px-3.5 py-3 flex items-start gap-2.5 text-[#26502D]">
                    <div className="w-6 h-6 rounded-full bg-[#4D6B53] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3.5 h-3.5" />
                    </div>
                    <div className="space-y-0.5 text-xs">
                      <div className="font-black">
                        {selectedWord.wordLevel === 'good'
                          ? 'Phát âm từ này chuẩn xác!'
                          : 'Chưa có chi tiết lỗi âm cho từ này'}
                      </div>
                      <p className="font-semibold opacity-90 leading-relaxed">
                        {selectedWord.acceptedVariant
                          ? 'Cách đọc lướt tự nhiên này hoàn toàn đúng và được người bản xứ dùng thường xuyên.'
                          : selectedWord.wordLevel === 'good'
                          ? 'Các âm vị trong từ khớp tốt với mẫu chuẩn. Bạn có thể bấm nút bên dưới để xem từ cần sửa tiếp theo.'
                          : 'Hãy nghe lại câu mẫu và đọc rõ hơn, hoặc dùng Chấm sâu AI để soi từng âm.'}
                      </p>
                    </div>
                  </div>
                )}

                {!isDeepAi && typeof onRequestDeepAi === 'function' && (
                  <button
                    type="button"
                    disabled={scoringDeepAi}
                    onClick={() => {
                      setSelectedWordIdx(null);
                      onRequestDeepAi();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FAF5EB] hover:bg-[#F4E3B4]/45 border border-[#D96B43]/40 text-xs font-extrabold text-[#3D352E] cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {deepAiLocked ? (
                        <Lock className="w-3.5 h-3.5 text-[#D96B43]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#D96B43]" />
                      )}
                      <span>
                        {deepAiLocked
                          ? 'Đang xem bản Chấm Free · Nâng cấp Pro để mở Chấm sâu AI soi từng âm'
                          : 'Đang xem bản Chấm Free · Chuyển sang Chấm sâu AI để soi từng âm'}
                      </span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D96B43] shrink-0" />
                  </button>
                )}
              </div>

              {/* Clean Footer Navigation */}
              <div className="px-4 sm:px-5 py-3 border-t border-[#EDE4D3] bg-[#FAF5EB]/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedWord.index <= 0}
                    onClick={() => setSelectedWordIdx((prev) => Math.max(0, (prev ?? 0) - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#3D352E]/30 bg-white text-xs font-bold text-[#2E2823] disabled:opacity-35 hover:bg-[#F4E3B4]/40 cursor-pointer"
                    aria-label="Từ trước"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedWord.index >= view.wordViews.length - 1}
                    onClick={() =>
                      setSelectedWordIdx((prev) =>
                        Math.min(view.wordViews.length - 1, (prev ?? 0) + 1)
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#3D352E]/30 bg-white text-xs font-bold text-[#2E2823] disabled:opacity-35 hover:bg-[#F4E3B4]/40 cursor-pointer"
                    aria-label="Từ tiếp theo"
                  >
                    <span>Sau</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {issueWordIndices.length > 1 ? (
                  <button
                    type="button"
                    onClick={handleJumpNextIssue}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D96B43] hover:bg-[#c55a34] text-white text-xs font-extrabold border border-[#3D352E] cursor-pointer"
                  >
                    <span>Từ sai tiếp</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedWordIdx(null)}
                    className="px-3 py-1.5 rounded-xl bg-[#3D352E] text-white text-xs font-extrabold cursor-pointer hover:bg-[#2E2823]"
                  >
                    Xong
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div className="bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl p-4 shadow-[2.5px_2.5px_0px_#3D352E] space-y-4">
        {/* 1. Minimalist Score Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-14 h-14 rounded-2xl border-2 flex flex-col items-center justify-center shadow-[2px_2px_0px_#3D352E] shrink-0 ${scoreBadgeTone}`}
            >
              <span className="text-xl font-black leading-none tabular-nums">
                {view.hasVoice ? scoreRounded : '—'}
              </span>
              <span className="text-[10px] font-bold opacity-75">/ 100</span>
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                    isDeepAi
                      ? 'bg-[#3D352E] text-[#F4E3B4]'
                      : 'bg-[#EEF5EC] text-[#355A3B] border border-[#4D6B53]/30'
                  }`}
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>{isDeepAi ? 'Chấm sâu AI' : 'Chấm Free'}</span>
                </span>
                {isDeepAi && view.hasVoice && view.meanConfidencePct !== null && (
                  <span className="text-[11px] font-bold text-[#786F66] tabular-nums">
                    · Rõ giọng {view.meanConfidencePct}%
                  </span>
                )}
              </div>

              <h4 className="text-sm sm:text-base font-black text-[#2E2823] leading-snug">
                {!view.hasVoice
                  ? 'Chưa nghe rõ giọng nói của bạn'
                  : issueCount > 0
                  ? `${view.goodCount}/${view.wordViews.length} từ chuẩn · cần chỉnh ${issueCount} từ`
                  : 'Tuyệt vời — bạn đọc chuẩn cả câu!'}
              </h4>
            </div>
          </div>

          {view.hasVoice && issueWordIndices.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedWordIdx(issueWordIndices[0])}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D96B43] hover:bg-[#c55a34] text-white text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer shrink-0"
            >
              <span>Xem lỗi đầu tiên</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 2. Exact 3-Pillar OpenPronounce Criteria Bars (40% Phonemes · 30% Words · 30% Naturalness) */}
        {isDeepAi && view.hasVoice && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <CriteriaBar
              label="Âm vị"
              weightLabel="40%"
              value={view.phonemeScore}
              detail={
                phonemeSummary.totalPhones > 0
                  ? `${phonemeSummary.matchedPhones}/${phonemeSummary.totalPhones} âm chuẩn${
                      phonemeSummary.omittedPhones > 0
                        ? ` · thiếu ${phonemeSummary.omittedPhones}`
                        : ''
                    }`
                  : 'So từng âm IPA'
              }
            />
            <CriteriaBar
              label="Đúng từ"
              weightLabel="30%"
              value={view.wordScore}
              detail={`${view.goodCount}/${view.wordViews.length} từ khớp`}
            />
            <CriteriaBar
              label="Tự nhiên"
              weightLabel="30%"
              value={view.acousticScore}
              detail="Độ gần giọng bản xứ"
            />
          </div>
        )}

        {/* Free-mode CTA to upgrade to Deep AI */}
        {!isDeepAi && view.hasVoice && typeof onRequestDeepAi === 'function' && (
          <div className="space-y-2.5 bg-[#FAF5EB] border border-[#D96B43]/35 rounded-xl px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#554D42]">
                {deepAiLocked ? (
                  <>
                    Đang chấm miễn phí. Nâng cấp <strong className="font-black text-[#7C2D12]">HiVocab Pro / Premium</strong> để mở khóa <strong className="font-black text-[#4D6B53]">Chấm sâu AI</strong> soi rõ từng âm sai &amp; mẹo sửa miệng.
                  </>
                ) : (
                  <>
                    Đang chấm ước lượng nhanh. Bấm <strong className="font-black text-[#4D6B53]">Chấm sâu AI</strong> để soi rõ từng âm sai &amp; mẹo sửa miệng.
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={onRequestDeepAi}
                disabled={scoringDeepAi}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-black border border-[#3D352E] cursor-pointer disabled:opacity-80 shrink-0 tabular-nums ${
                  deepAiLocked
                    ? 'bg-[#FFF3D1] hover:bg-[#FDE6A8] text-[#7C2D12]'
                    : 'bg-[#4D6B53] hover:bg-[#3f5844] text-white'
                }`}
              >
                {deepAiLocked ? (
                  <Lock className="w-3 h-3 shrink-0" />
                ) : (
                  <Sparkles className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {scoringDeepAi
                    ? scoringCompleted
                      ? 'Hoàn tất · 100%'
                      : `AI đang chấm · ${scoringProgress}%`
                    : deepAiLocked
                    ? 'Mở khóa Chấm sâu AI (Pro)'
                    : 'Chấm sâu AI'}
                </span>
              </button>
            </div>

            {showInlineDeepAiProgress && (
              <DeepAiScoringProgress
                progress={scoringProgress}
                completed={scoringCompleted}
                compact
              />
            )}
          </div>
        )}

        {!view.hasVoice && (
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9A5B13] bg-[#FFF4DE] border border-[#D9822B]/40 rounded-xl px-3 py-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Chưa nghe rõ giọng bạn — bấm <strong className="font-black">Chấm sâu AI</strong> để phân tích trực tiếp file ghi âm, hoặc nói gần micro hơn.
            </span>
          </div>
        )}

        {/* 3. Clean Interactive Sentence View (Tap any word to open the minimalist pop-up) */}
        <div className="bg-[#FAF5EB]/85 border border-[#E8DEC8] rounded-2xl p-3 sm:p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#6B6259]">
              Bấm vào từ để nghe đối chiếu &amp; xem cách sửa:
            </span>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 text-[10.5px] font-bold text-[#786F66]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#4D6B53]" />
                  <span>Đúng ({view.goodCount})</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#D9822B]" />
                  <span>Gần ({view.nearCount})</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#D96B43]" />
                  <span>Sai ({view.badCount})</span>
                </span>
              </div>

              {isDeepAi && view.hasVoice && (
                <button
                  type="button"
                  onClick={() => setShowInlineIpa((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition-colors cursor-pointer ${
                    showInlineIpa
                      ? 'bg-[#3D352E] text-white border-[#3D352E]'
                      : 'bg-white text-[#6B6259] border-[#D7CEC0] hover:border-[#3D352E]'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>IPA</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {view.wordViews.map((wv) => {
              const isSelected = selectedWordIdx === wv.index;
              const level = wv.wordLevel || 'neutral';
              const tone = WORD_TONE[level] || WORD_TONE.neutral;
              const phoneRows = Array.isArray(wv.phones) ? wv.phones : [];

              return (
                <button
                  key={`${wv.word}-${wv.index}`}
                  type="button"
                  onClick={() => setSelectedWordIdx(wv.index)}
                  className={`inline-flex flex-col items-start gap-1 px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer active:translate-y-0.5 ${
                    isSelected ? tone.pillActive : tone.pill
                  }`}
                  title="Bấm để mở pop-up xem chi tiết phát âm"
                >
                  <span className="text-sm sm:text-[15px] font-extrabold leading-tight">
                    {wv.segments.map((seg, sIdx) => (
                      <span
                        key={sIdx}
                        className={level === 'good' ? '' : SEGMENT_MARK[seg.level] || ''}
                      >
                        {seg.text}
                      </span>
                    ))}
                  </span>

                  {showInlineIpa && isDeepAi && phoneRows.length > 0 && (
                    <span className="flex flex-wrap items-center gap-1 font-mono text-[10px] leading-none">
                      {phoneRows.map((p, pIdx) => {
                        const sev = getPhonemeSeverity(p) || 'neutral';
                        const chipCls = INLINE_PHONE_CHIP[sev] || INLINE_PHONE_CHIP.neutral;
                        const heardClean = typeof p.heard === 'string' ? p.heard.trim() : '';
                        const showDiff = sev !== 'good';
                        return (
                          <span key={pIdx} className={`px-1 py-0.5 rounded border ${chipCls}`}>
                            {showDiff
                              ? heardClean
                                ? `${p.expected}→${heardClean}`
                                : `−${p.expected}`
                              : p.expected}
                          </span>
                        );
                      })}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Quiet transcription line right beneath the sentence */}
          {view.transcription && (
            <p className="text-[11.5px] font-semibold text-[#786F66] pt-1 border-t border-[#E8DEC8]/80">
              <span className="font-extrabold text-[#554D42]">
                {isDeepAi ? 'AI nghe:' : 'Máy nghe:'}
              </span>{' '}
              <span className="italic">"{view.transcription}"</span>
            </p>
          )}
        </div>

        {/* 4. Concise Priority Fixes (Top 3 by default, expandable) */}
        {isDeepAi && view.hasVoice && topPhonemeIssues.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#2E2823]">
                <Lightbulb className="w-3.5 h-3.5 text-[#D96B43] shrink-0" />
                <span>Cần chỉnh trước ({topPhonemeIssues.length} lỗi âm)</span>
              </div>
              {topPhonemeIssues.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllIssues((v) => !v)}
                  className="text-[11px] font-bold text-[#786F66] hover:text-[#2E2823] underline underline-offset-2 cursor-pointer"
                >
                  {showAllIssues ? 'Thu gọn' : `Xem tất cả (${topPhonemeIssues.length})`}
                </button>
              )}
            </div>

            <div className="divide-y divide-[#EFE6D6] border border-[#E8DEC8] rounded-2xl bg-white overflow-hidden">
              {visibleIssues.map((issue, idx) => {
                const isBad = issue.severity === 'bad';
                const targetIdx = view.wordViews.findIndex((w) => w.word === issue.words[0]);
                return (
                  <div
                    key={idx}
                    className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`font-mono font-black text-[11px] px-2 py-0.5 rounded-lg border shrink-0 mt-0.5 ${
                          isBad
                            ? 'bg-[#FDECE8] text-[#A8321F] border-[#D96B43]/50'
                            : 'bg-[#FFF5DC] text-[#8A4F0B] border-[#D9822B]/50'
                        }`}
                      >
                        {issue.heard ? `/${issue.expected}/ → /${issue.heard}/` : `Thiếu /${issue.expected}/`}
                      </span>
                      <p className="text-[11.5px] font-semibold text-[#4A423A] leading-snug">
                        {issue.tip}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 shrink-0 sm:ml-2">
                      {issue.words.map((wLabel, wIdx) => (
                        <button
                          key={wIdx}
                          type="button"
                          onClick={() => {
                            const idxFound = view.wordViews.findIndex((wv) => wv.word === wLabel);
                            setSelectedWordIdx(
                              idxFound >= 0 ? idxFound : targetIdx >= 0 ? targetIdx : 0
                            );
                          }}
                          className="px-2 py-0.5 rounded-lg bg-[#FAF5EB] hover:bg-[#F4E3B4] text-[#2E2823] border border-[#D7CEC0] text-[11px] font-extrabold cursor-pointer transition-colors"
                        >
                          {wLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. Collapsible Full Technical Details (Whole-sentence IPA + DTW + Prosody Charts) */}
        {isDeepAi && view.hasVoice && hasAnyDeepChart && (
          <div className="border-t border-[#EDE4D3] pt-2.5 space-y-2">
            <button
              type="button"
              onClick={() => setShowAdvancedCharts((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF5EB]/80 hover:bg-[#f2ead9] border border-[#E8DEC8] text-xs font-extrabold text-[#554D42] cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#4D6B53]" />
                <span>Chi tiết nâng cao (dải âm IPA cả câu &amp; biểu đồ)</span>
              </span>
              {showAdvancedCharts ? (
                <ChevronUp className="w-4 h-4 text-[#786F66]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#786F66]" />
              )}
            </button>

            {showAdvancedCharts && (
              <div className="space-y-2.5 pt-1">
                <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-extrabold text-[#3D352E]">
                    <AudioLines className="w-4 h-4 text-[#4D6B53]" />
                    <span>So sánh chuỗi âm chuẩn và âm AI nghe được cả câu</span>
                  </div>

                  <div className="space-y-1.5 font-mono">
                    <div className="flex flex-wrap items-center gap-1 bg-[#FAF5EB] rounded-lg px-2.5 py-1.5">
                      <span className="text-[10px] font-sans font-extrabold uppercase text-[#786F66] mr-1">
                        Chuẩn:
                      </span>
                      {view.wordViews.map((wv, idx) => (
                        <span key={idx} className="text-[#26502D] font-bold">
                          /{wv.expectedPhones.join('')}/
                        </span>
                      ))}
                    </div>

                    {view.heardPhones.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 bg-[#fffcf7] border border-[#E8DEC8] rounded-lg px-2.5 py-1.5">
                        <span className="text-[10px] font-sans font-extrabold uppercase text-[#786F66] mr-1">
                          AI nghe:
                        </span>
                        {view.heardPhones.map((hp, idx) => {
                          const conf = view.heardConfidence[idx];
                          const pct = Number.isFinite(conf) ? Math.round(conf * 100) : null;
                          const badgeTone =
                            pct === null
                              ? 'bg-[#FAF5EB] text-[#3D352E]'
                              : pct >= 80
                              ? 'bg-[#EEF6EC] text-[#26502D]'
                              : pct >= 55
                              ? 'bg-[#FFF5DC] text-[#8A4F0B]'
                              : 'bg-[#FDECE8] text-[#A8321F]';
                          return (
                            <span
                              key={idx}
                              className={`px-1 py-0.5 rounded font-bold text-[11px] ${badgeTone}`}
                              title={pct !== null ? `AI nghe rõ âm /${hp}/ khoảng ${pct}%` : undefined}
                            >
                              {hp}
                              {pct !== null && (
                                <sup className="text-[8px] opacity-70 ml-0.5">{pct}%</sup>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {hasDtwVectors && (
                    <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-[#3D352E]">
                        <span>Nhịp nối âm cả câu</span>
                        <span className="font-bold text-[10px] text-[#786F66]">
                          <span className="text-[#4D6B53]">--- Chuẩn</span> ·{' '}
                          <span className="text-[#D96B43]">— Bạn đọc</span>
                        </span>
                      </div>
                      {renderCompactSparklineSvg(view.expectedVector, view.transcribedVector)}
                    </div>
                  )}

                  {(hasProsodyF0 || hasProsodyEnergy) && (
                    <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-[#3D352E]">
                        <span>
                          {hasProsodyF0
                            ? 'Biểu đồ lên xuống giọng (ngữ điệu)'
                            : 'Độ lớn & lực hơi khi nói'}
                        </span>
                      </div>
                      {renderCompactSparklineSvg(
                        hasProsodyF0 ? view.prosody.f0 : view.prosody.energy
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Minimalist Word Inspector Pop-up */}
      {wordPopupModal}
    </>
  );
}

export default PronunciationResultCard;
