// src/components/studio/PronunciationResultCard.jsx
// Minimalist pronunciation result card & word detail modal aligned with OpenPronounce tool outputs.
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
  AudioLines,
  Lightbulb,
  Play,
  Square,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Lock,
} from 'lucide-react';
import {
  buildSentencePronunciationView,
  getPhonemeCoachingTip,
  getPhonemeSeverity,
  getPlainPhonemeGuide,
} from '../../utils/studioCore.js';
import { playStudioTts } from '../../services/studioService.js';
import DeepAiScoringProgress from './DeepAiScoringProgress.jsx';

const WORD_INLINE_STYLE = {
  good: 'px-1.5 rounded-md text-[#26502D] font-extrabold border-b-2 border-[#4D6B53] hover:bg-[#EEF6EC]',
  near: 'px-1.5 rounded-md text-[#A16207] font-extrabold border-b-2 border-[#D9822B] hover:bg-[#FFF7E2]',
  bad: 'px-1.5 rounded-md text-[#C83E2B] font-extrabold line-through decoration-[#D95D39] decoration-[1.5px] border-b-2 border-[#D95D39] hover:bg-[#FDECE8]',
  neutral: 'px-1.5 rounded-md text-[#554D42] font-semibold hover:bg-[#F4EDE0]',
};

const WORD_TONE = {
  good: {
    badge: 'bg-[#4D6B53] text-white',
    label: 'Đúng',
    textAccent: 'text-[#26502D]',
  },
  near: {
    badge: 'bg-[#D9822B] text-white',
    label: 'Tạm ổn',
    textAccent: 'text-[#A16207]',
  },
  bad: {
    badge: 'bg-[#D95D39] text-white',
    label: 'Sai',
    textAccent: 'text-[#C83E2B]',
  },
  neutral: {
    badge: 'bg-[#786F66] text-white',
    label: 'Chưa rõ',
    textAccent: 'text-[#6B6259]',
  },
};

const SEGMENT_MARK = {
  good: '',
  near: 'inline-block px-1 mx-0.5 rounded-lg bg-[#FFF5DC] border border-[#D9822B]/45 underline decoration-[#D9822B] decoration-2 underline-offset-[3px] text-[#A16207]',
  bad: 'inline-block px-1 mx-0.5 rounded-lg bg-[#FDECE8] border border-[#D95D39]/50 underline decoration-[#D95D39] decoration-2 underline-offset-[3px] text-[#C83E2B] font-black',
  neutral: '',
};

function renderCompactSparklineSvg(seriesA, seriesB = [], height = 68) {
  const cleanA = (seriesA || []).map(Number).filter(Number.isFinite);
  const cleanB = (seriesB || []).map(Number).filter(Number.isFinite);
  const combined = [...cleanA, ...cleanB];
  if (combined.length < 2) return null;

  const width = 420;
  const min = Math.min(...combined);
  const max = Math.max(...combined);
  const range = Math.max(1e-5, max - min);

  const toPoints = (arr) =>
    arr
      .map((val, idx) => {
        const x = (idx / Math.max(1, arr.length - 1)) * width;
        const y = height - 8 - ((val - min) / range) * (height - 16);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[68px] overflow-visible">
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
          stroke="#D95D39"
          strokeWidth="2.4"
          points={toPoints(cleanB)}
        />
      )}
    </svg>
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
  const [showAllDetails, setShowAllDetails] = useState(false);
  const [showAllWordPhones, setShowAllWordPhones] = useState(false);
  const [showIpaDetails, setShowIpaDetails] = useState(false);
  const [playingUserClip, setPlayingUserClip] = useState(false);
  const userAudioRef = useRef(null);

  const view = useMemo(() => {
    if (!data || !targetText) return null;
    return buildSentencePronunciationView(data, targetText);
  }, [data, targetText]);

  useEffect(() => {
    setSelectedWordIdx(null);
    setShowAllDetails(false);
  }, [data, targetText]);

  useEffect(() => {
    setShowAllWordPhones(false);
    setShowIpaDetails(false);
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

  const scoreNum = view.hasVoice ? Math.max(0, Math.min(100, Number(view.score) || 0)) : 0;
  const gaugeColors = !view.hasVoice
    ? { stroke: '#C4B9AA', text: '#786F66', glow: 'rgba(120,111,102,0.12)' }
    : view.score >= threshold
    ? { stroke: '#4D6B53', text: '#26502D', glow: 'transparent' }
    : view.score >= 50
    ? { stroke: '#D9822B', text: '#A16207', glow: 'transparent' }
    : { stroke: '#D95D39', text: '#C83E2B', glow: 'transparent' };
  const gaugeR = 30;
  const gaugeCirc = 2 * Math.PI * gaugeR;
  const gaugeArc = gaugeCirc * 0.75; // 270° open-bottom arc
  const gaugeFill = gaugeArc * (scoreNum / 100);

  const issueWords = view.wordViews.filter((w) => w.wordLevel === 'bad' || w.wordLevel === 'near');
  const issueWordIndices = issueWords.map((w) => w.index);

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

  const handlePlaySampleInPopup = () => {
    if (!selectedWord) return;
    if (typeof onPlaySample === 'function') {
      onPlaySample();
      return;
    }
    playStudioTts({ text: selectedWord.word, voice, speed: 0.92 });
  };

  const handlePlaySlowWordInPopup = () => {
    if (!selectedWord) return;
    playStudioTts({ text: selectedWord.word, voice, speed: 0.72 });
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

  const previewIssues = topPhonemeIssues.slice(0, 3);
  const hasFullDetailsPanel =
    view.hasVoice &&
    (isDeepAi || topPhonemeIssues.length > 3 || issueWords.length > 0 || Boolean(view.feedback));

  // Build selected word's phoneme breakdown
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
            <div className="w-full max-w-md max-h-[90vh] flex flex-col bg-[#fffcf7] border-2 border-[#3D352E] rounded-3xl shadow-[4px_4px_0px_#3D352E] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[#EDE4D3] bg-[#fffcf7] flex items-start justify-between gap-2">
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
                              ? 'text-[#26502D]'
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

              {/* Body */}
              <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
                {/* 1. Side-by-side Audio Comparison (Slow Standard vs User Voice) */}
                <div className="bg-[#FAF5EB] border border-[#E8DEC8] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#786F66]">
                      Nghe & so sánh
                    </span>
                    <span className="text-[10.5px] font-bold text-[#8C8175]">
                      Chậm để nghe rõ từng âm
                    </span>
                  </div>

                  <div className={`grid gap-2 ${recordedUrl ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    <button
                      type="button"
                      onClick={handlePlaySlowWordInPopup}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#4D6B53] hover:bg-[#3e5843] text-white text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Nghe chậm (0.72x)</span>
                    </button>

                    {recordedUrl && (
                      <button
                        type="button"
                        onClick={handleToggleUserRecording}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F4E3B4]/40 text-[#2E2823] text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
                      >
                        {playingUserClip ? (
                          <Square className="w-3 h-3 fill-current text-[#D95D39]" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current text-[#D95D39]" />
                        )}
                        <span>{playingUserClip ? 'Dừng giọng bạn' : 'Nghe giọng bạn'}</span>
                      </button>
                    )}
                  </div>

                  {typeof onPlaySample === 'function' && (
                    <button
                      type="button"
                      onClick={handlePlaySampleInPopup}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F4EDE0] text-[#554D42] text-[11px] font-bold border border-[#D7CEC0] transition-colors cursor-pointer"
                    >
                      <Volume2 className={`w-3 h-3 ${samplePlaying ? 'animate-pulse text-[#4D6B53]' : ''}`} />
                      <span>{samplePlaying ? 'Dừng cả câu mẫu video' : 'Nghe lại cả câu trong video'}</span>
                    </button>
                  )}
                </div>

                {/* 2. Plain-Language Pronunciation Guides (No IPA required) */}
                {selectedIssuePhones.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#554D42]">
                        Cách sửa nhanh ({selectedIssuePhones.length} chỗ cần chỉnh)
                      </h4>
                    </div>

                    <div className="space-y-2">
                      {selectedIssuePhones.map((item) => {
                        const isBad = item.severity === 'bad';
                        const guide = getPlainPhonemeGuide(item.expected, item.heard);
                        const matchedLetters = selectedWord.segments
                          .filter((s) => s.phone && s.phone === item.expected && (s.level === 'bad' || s.level === 'near'))
                          .map((s) => s.text)
                          .join('');
                        return (
                          <div
                            key={item.idx}
                            className={`rounded-2xl px-3.5 py-2.5 border space-y-1.5 ${
                              isBad
                                ? 'bg-[#FDECE8]/85 border-[#D95D39]/55 text-[#8F2413]'
                                : 'bg-[#FFF5DC]/90 border-[#D9822B]/55 text-[#7A4407]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs font-black">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] text-white ${
                                    isBad ? 'bg-[#D95D39]' : 'bg-[#D9822B]'
                                  }`}
                                >
                                  {matchedLetters ? `Chữ "${matchedLetters}"` : item.heard ? 'Đọc chưa chuẩn' : 'Bị thiếu âm'}
                                </span>
                                <span className="text-[12.5px]">
                                  {guide.expectedBadge}
                                  {item.heard ? ` → nghe như ${guide.heardLabel}` : ' → bị nuốt âm'}
                                </span>
                              </div>
                              {isDeepAi && item.confPct !== null && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white/75 border border-current/20 tabular-nums">
                                  Tin cậy {item.confPct}%
                                </span>
                              )}
                            </div>

                            {guide.tip && (
                              <p className="text-xs font-semibold leading-relaxed flex items-start gap-1.5">
                                <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{guide.tip}</span>
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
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
                          ? 'Cách phát âm biến thể này được hệ thống chấp nhận là đúng.'
                          : selectedWord.wordLevel === 'good'
                          ? 'Bạn phát âm rõ và khớp tốt với giọng mẫu.'
                          : 'Hãy bấm "Nghe chậm" rồi đọc chậm lại từng phần nhé.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* 3. Optional Collapsed IPA Breakdown (hidden by default for beginners) */}
                {selectedRibbonPhones.length > 0 && (
                  <div className="border border-[#E8DEC8] rounded-2xl bg-[#FAF5EB]/70 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowIpaDetails((v) => !v)}
                      className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#6B6259] hover:text-[#2E2823] hover:bg-[#EFE7DA]/60 transition-colors cursor-pointer"
                    >
                      <span>Xem ký hiệu IPA nâng cao (nếu bạn đã học IPA)</span>
                      {showIpaDetails ? (
                        <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </button>

                    {showIpaDetails && (
                      <div className="px-3.5 pb-3 pt-1 space-y-2.5 border-t border-[#E8DEC8]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold text-[#8C8175]">
                            Trên: Chuẩn IPA · Dưới: Bạn đọc
                          </span>
                          {selectedGoodPhones.length > 0 && selectedIssuePhones.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowAllWordPhones((v) => !v)}
                              className="text-[10.5px] font-bold text-[#786F66] hover:text-[#2E2823] underline underline-offset-2 cursor-pointer"
                            >
                              {showAllWordPhones
                                ? 'Ẩn danh sách đúng'
                                : `${selectedGoodPhones.length} âm đúng`}
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-stretch gap-1.5">
                          {selectedRibbonPhones.map((item) => {
                            const isBad = item.severity === 'bad';
                            const isNear = item.severity === 'near';
                            const isGood = item.severity === 'good';
                            const tileCls = isGood
                              ? 'bg-[#EEF6EC] border-[#4D6B53]/45 text-[#26502D]'
                              : isNear
                              ? 'bg-[#FFF5DC] border-[#D9822B] text-[#A16207]'
                              : isBad
                              ? 'bg-[#FDECE8] border-[#D95D39] text-[#C83E2B]'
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

                        {selectedGoodPhones.length > 0 && showAllWordPhones && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {selectedGoodPhones.map((item) => (
                              <span
                                key={item.idx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EEF6EC] border border-[#4D6B53]/40 text-[#26502D] font-mono text-[11px] font-bold"
                              >
                                <Check className="w-3 h-3" />
                                <span>/{item.expected}/</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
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
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FAF5EB] hover:bg-[#F4E3B4]/45 border border-[#D95D39]/40 text-xs font-extrabold text-[#3D352E] cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {deepAiLocked ? (
                        <Lock className="w-3.5 h-3.5 text-[#D95D39]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#D95D39]" />
                      )}
                      <span>
                        {deepAiLocked
                          ? 'Đang xem bản Chấm Free · Nâng cấp Pro để mở Chấm sâu AI soi từng âm'
                          : 'Đang xem bản Chấm Free · Chuyển sang Chấm sâu AI để soi từng âm'}
                      </span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D95D39] shrink-0" />
                  </button>
                )}
              </div>

              {/* Footer */}
              <div className="px-4 sm:px-5 py-3 border-t border-[#EDE4D3] bg-[#FAF5EB]/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedWord.index <= 0}
                    onClick={() => setSelectedWordIdx((prev) => Math.max(0, (prev ?? 0) - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#3D352E]/30 bg-white text-xs font-bold text-[#2E2823] disabled:opacity-35 hover:bg-[#F4E3B4]/40 cursor-pointer"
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
                  >
                    <span>Sau</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {issueWordIndices.length > 1 ? (
                  <button
                    type="button"
                    onClick={handleJumpNextIssue}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#c55a34] text-white text-xs font-extrabold border border-[#3D352E] cursor-pointer"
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
      <div className="bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl p-4 shadow-[2.5px_2.5px_0px_#3D352E] space-y-3.5">
        {/* 1. Compact Header (Score + Tool Criteria Summary) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Open-bottom 270° score ring in the app's chunky outlined style */}
            <div
              className="relative w-[72px] h-[72px] shrink-0 select-none rounded-full bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E]"
              role="img"
              aria-label={view.hasVoice ? `Điểm ${scoreRounded} trên 100` : 'Chưa chấm điểm'}
            >
              <svg
                viewBox="0 0 76 76"
                className="absolute inset-0 w-full h-full"
                aria-hidden="true"
              >
                {/* dark outline of track */}
                <circle
                  cx="38"
                  cy="38"
                  r={gaugeR}
                  fill="none"
                  stroke="#3D352E"
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={`${gaugeArc} ${gaugeCirc}`}
                  transform="rotate(135 38 38)"
                />
                {/* cream track */}
                <circle
                  cx="38"
                  cy="38"
                  r={gaugeR}
                  fill="none"
                  stroke="#EFE6D6"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeDasharray={`${gaugeArc} ${gaugeCirc}`}
                  transform="rotate(135 38 38)"
                />
                {view.hasVoice && gaugeFill > 0 && (
                  <circle
                    cx="38"
                    cy="38"
                    r={gaugeR}
                    fill="none"
                    stroke={gaugeColors.stroke}
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={`${gaugeFill} ${gaugeCirc}`}
                    transform="rotate(135 38 38)"
                    style={{ transition: 'stroke-dasharray 0.45s cubic-bezier(0.22, 1, 0.36, 1)' }}
                  />
                )}
              </svg>
              <span
                style={{ color: gaugeColors.text }}
                className="absolute inset-0 flex items-center justify-center text-[22px] font-black leading-none tabular-nums"
              >
                {view.hasVoice ? scoreRounded : '—'}
              </span>
            </div>

            <div className="min-w-0 space-y-1">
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

                {isDeepAi && view.hasVoice && view.phonemeScore !== null && (
                  <span className="text-[11px] font-bold text-[#554D42] bg-[#FAF5EB] border border-[#E3D7C5] px-2 py-0.5 rounded-full tabular-nums">
                    Âm vị: {view.phonemeScore}%
                  </span>
                )}
                {isDeepAi && view.hasVoice && view.wordScore !== null && (
                  <span className="text-[11px] font-bold text-[#554D42] bg-[#FAF5EB] border border-[#E3D7C5] px-2 py-0.5 rounded-full tabular-nums">
                    Đúng từ: {view.wordScore}%
                  </span>
                )}
              </div>

              <h4 className="text-sm sm:text-base font-black text-[#2E2823] leading-snug">
                {!view.hasVoice
                  ? 'Chưa nghe rõ giọng nói của bạn'
                  : issueCount > 0
                  ? `${view.goodCount}/${view.wordViews.length} từ đúng · ${issueCount} từ cần chỉnh`
                  : 'Tuyệt vời — bạn đọc chuẩn cả câu!'}
              </h4>
            </div>
          </div>

          {view.hasVoice && issueWordIndices.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedWordIdx(issueWordIndices[0])}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#c55a34] text-white text-xs font-extrabold border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer shrink-0"
            >
              <span>Xem lỗi đầu tiên</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Free-mode CTA to upgrade to Deep AI */}
        {!isDeepAi && view.hasVoice && typeof onRequestDeepAi === 'function' && (
          <div className="space-y-2.5 bg-[#FAF5EB] border border-[#D95D39]/35 rounded-xl px-3.5 py-2.5 text-xs">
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
              Chưa nghe rõ giọng bạn — hãy nói gần micro hơn hoặc bấm Chấm sâu AI để kiểm tra lại.
            </span>
          </div>
        )}

        {/* 2. Clean Sentence View (Words only: Green = good, Yellow = near, Red + strike/underline = bad; click any word for details) */}
        <div className="bg-white border border-[#E8DEC8] rounded-2xl p-3.5 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#786F66]">
              Ấn trực tiếp vào từ để xem chi tiết:
            </span>
            <div className="flex items-center gap-3 text-[10.5px] font-bold text-[#6E6259]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#4D6B53]" />
                <span>Đúng ({view.goodCount})</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#D9822B]" />
                <span>Vừa ({view.nearCount})</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#D95D39]" />
                <span>Sai ({view.badCount})</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2 leading-relaxed">
            {view.wordViews.map((wv) => {
              const isSelected = selectedWordIdx === wv.index;
              const level = wv.wordLevel || 'neutral';
              const inlineCls = WORD_INLINE_STYLE[level] || WORD_INLINE_STYLE.neutral;

              return (
                <button
                  key={`${wv.word}-${wv.index}`}
                  type="button"
                  onClick={() => setSelectedWordIdx(wv.index)}
                  className={`inline-block py-0.5 text-base sm:text-[17px] transition-colors cursor-pointer ${inlineCls} ${
                    isSelected ? 'ring-2 ring-[#3D352E]' : ''
                  }`}
                  title="Ấn vào từ để xem chi tiết phát âm"
                >
                  {wv.word}
                </button>
              );
            })}
          </div>

          {view.transcription && (
            <p className="text-[11.5px] font-semibold text-[#786F66] pt-2 border-t border-[#EFE6D6]">
              <span className="font-extrabold text-[#554D42]">
                {isDeepAi ? 'AI nghe:' : 'Máy nghe:'}
              </span>{' '}
              <span className="italic">"{view.transcription}"</span>
            </p>
          )}
        </div>

        {/* 3. Typical Errors Summary + Expand Button for All Errors & Full Tool Details */}
        {view.hasVoice && (previewIssues.length > 0 || hasFullDetailsPanel) && (
          <div className="space-y-2.5">
            {previewIssues.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#2E2823]">
                    <Lightbulb className="w-3.5 h-3.5 text-[#D95D39] shrink-0" />
                    <span>Lỗi tiêu biểu ({topPhonemeIssues.length})</span>
                  </div>
                </div>

                <div className="divide-y divide-[#EFE6D6] border border-[#E8DEC8] rounded-2xl bg-white overflow-hidden">
                  {(showAllDetails ? topPhonemeIssues : previewIssues).map((issue, idx) => {
                    const isBad = issue.severity === 'bad';
                    const targetIdx = view.wordViews.findIndex((w) => w.word === issue.words[0]);
                    const issueGuide = getPlainPhonemeGuide(issue.expected, issue.heard);
                    return (
                      <div
                        key={idx}
                        className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className={`font-extrabold text-[11px] px-2 py-0.5 rounded-lg border shrink-0 mt-0.5 ${
                              isBad
                                ? 'bg-[#FDECE8] text-[#C83E2B] border-[#D95D39]/50'
                                : 'bg-[#FFF5DC] text-[#A16207] border-[#D9822B]/50'
                            }`}
                          >
                            {issue.heard
                              ? issueGuide.expectedBadge
                              : `Thiếu ${issueGuide.expectedBadge}`}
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

            {hasFullDetailsPanel && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowAllDetails((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#FAF5EB] hover:bg-[#EFE7DA] border border-[#E3D7C5] text-xs font-extrabold text-[#3D352E] cursor-pointer transition-colors"
                >
                  <span>
                    {showAllDetails
                      ? 'Thu gọn chi tiết lỗi & dữ liệu công cụ'
                      : `Xem tất cả lỗi & chi tiết đầy đủ${
                          topPhonemeIssues.length > 0 ? ` (${topPhonemeIssues.length} lỗi âm · ${issueWords.length} từ)` : ''
                        }`}
                  </span>
                  {showAllDetails ? (
                    <ChevronUp className="w-4 h-4 text-[#786F66]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#786F66]" />
                  )}
                </button>

                {showAllDetails && (
                  <div className="space-y-3 pt-1">
                    {/* Actual Tool Criteria Breakdown (only what OpenPronounce scores) */}
                    {isDeepAi && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div className="bg-white border border-[#E8DEC8] rounded-xl px-3 py-2">
                          <div className="text-[10.5px] font-bold text-[#786F66]">Độ chuẩn từng âm</div>
                          <div className="text-sm font-black text-[#2E2823] tabular-nums">
                            {view.phonemeScore !== null ? `${view.phonemeScore}%` : '—'}
                          </div>
                          <div className="text-[10.5px] font-semibold text-[#786F66]">
                            {phonemeSummary.totalPhones > 0
                              ? `${phonemeSummary.matchedPhones}/${phonemeSummary.totalPhones} âm chuẩn${
                                  phonemeSummary.omittedPhones > 0 ? ` · thiếu ${phonemeSummary.omittedPhones}` : ''
                                }`
                              : 'So sánh từng âm vị'}
                          </div>
                        </div>

                        <div className="bg-white border border-[#E8DEC8] rounded-xl px-3 py-2">
                          <div className="text-[10.5px] font-bold text-[#786F66]">Độ đúng từ</div>
                          <div className="text-sm font-black text-[#2E2823] tabular-nums">
                            {view.wordScore !== null ? `${view.wordScore}%` : '—'}
                          </div>
                          <div className="text-[10.5px] font-semibold text-[#786F66]">
                            {view.goodCount}/{view.wordViews.length} từ khớp chuẩn
                          </div>
                        </div>

                        <div className="bg-white border border-[#E8DEC8] rounded-xl px-3 py-2">
                          <div className="text-[10.5px] font-bold text-[#786F66]">Độ rõ nhận diện âm</div>
                          <div className="text-sm font-black text-[#2E2823] tabular-nums">
                            {view.meanConfidencePct !== null ? `${view.meanConfidencePct}%` : '—'}
                          </div>
                          <div className="text-[10.5px] font-semibold text-[#786F66]">
                            {view.heardPhones.length > 0
                              ? `${view.heardPhones.length} âm vị nhận diện được`
                              : 'Mức độ rõ tín hiệu'}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Full Word-level Error List */}
                    {issueWords.length > 0 && (
                      <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 space-y-2 text-xs">
                        <div className="font-extrabold text-[#3D352E]">
                          Danh sách tất cả từ cần chỉnh ({issueWords.length})
                        </div>
                        <div className="divide-y divide-[#EFE6D6]">
                          {issueWords.map((wv) => {
                            const tone = WORD_TONE[wv.wordLevel] || WORD_TONE.neutral;
                            return (
                              <div
                                key={wv.index}
                                className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedWordIdx(wv.index)}
                                    className={`font-black underline underline-offset-2 cursor-pointer ${tone.textAccent}`}
                                  >
                                    {wv.word}
                                  </button>
                                  <span
                                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${tone.badge}`}
                                  >
                                    {tone.label}
                                  </span>
                                  {wv.actualWord &&
                                  wv.actualWord.toLowerCase() !== wv.word.toLowerCase() ? (
                                    <span className="text-[11px] font-semibold text-[#786F66]">
                                      Nghe thành: <strong className="text-[#3D352E]">"{wv.actualWord}"</strong>
                                    </span>
                                  ) : !wv.actualWord && wv.actualPhones.length === 0 ? (
                                    <span className="text-[11px] font-semibold text-[#786F66]">
                                      Thiếu / nuốt từ
                                    </span>
                                  ) : null}
                                </div>

                                <div className="flex items-center gap-2 font-mono text-[11px] text-[#554D42]">
                                  {wv.expectedPhones.length > 0 && (
                                    <span>/{wv.expectedPhones.join('')}/</span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedWordIdx(wv.index)}
                                    className="font-sans px-2 py-0.5 rounded-lg bg-[#FAF5EB] hover:bg-[#F4E3B4] border border-[#D7CEC0] text-[11px] font-bold text-[#3D352E] cursor-pointer"
                                  >
                                    Soi âm
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Whole-sentence Expected vs Heard IPA from Tool */}
                    {isDeepAi && (view.expectedPhones.length > 0 || view.heardPhones.length > 0) && (
                      <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 space-y-2 text-xs">
                        <div className="flex items-center gap-1.5 font-extrabold text-[#3D352E]">
                          <AudioLines className="w-4 h-4 text-[#4D6B53]" />
                          <span>Chuỗi âm IPA cả câu (Chuẩn vs AI nghe được)</span>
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
                                    ? 'bg-[#FFF5DC] text-[#A16207]'
                                    : 'bg-[#FDECE8] text-[#C83E2B]';
                                return (
                                  <span
                                    key={idx}
                                    className={`px-1 py-0.5 rounded font-bold text-[11px] ${badgeTone}`}
                                    title={pct !== null ? `Độ rõ âm /${hp}/: ${pct}%` : undefined}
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
                    )}

                    {/* Raw Feedback & Optional Prosody/Embedding Contours if returned by backend */}
                    {view.feedback && (
                      <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 text-xs text-[#554D42] whitespace-pre-line font-medium">
                        {view.feedback}
                      </div>
                    )}

                    {(hasDtwVectors || hasProsodyF0 || hasProsodyEnergy) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {hasDtwVectors && (
                          <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#3D352E]">
                              <span>Đường nét âm học (DTW)</span>
                              <span className="font-bold text-[10px] text-[#786F66]">
                                <span className="text-[#4D6B53]">--- Chuẩn</span> ·{' '}
                                <span className="text-[#D95D39]">— Bạn đọc</span>
                              </span>
                            </div>
                            {renderCompactSparklineSvg(view.expectedVector, view.transcribedVector)}
                          </div>
                        )}

                        {(hasProsodyF0 || hasProsodyEnergy) && (
                          <div className="bg-white border border-[#E8DEC8] rounded-xl p-3 space-y-1">
                            <div className="text-[11px] font-extrabold text-[#3D352E]">
                              {hasProsodyF0 ? 'Đường nét cao độ (F0)' : 'Năng lượng giọng nói (Energy)'}
                            </div>
                            {renderCompactSparklineSvg(
                              hasProsodyF0 ? view.prosody.f0 : view.prosody.energy
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Word Detail Pop-up */}
      {wordPopupModal}
    </>
  );
}

export default PronunciationResultCard;
