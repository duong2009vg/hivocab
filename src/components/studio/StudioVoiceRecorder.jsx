// src/components/studio/StudioVoiceRecorder.jsx
import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Trash2, Sparkles, Loader2, Server, Volume2, Zap, Crown, Lock } from 'lucide-react';
import {
  scorePronunciation,
  getStudioApiUrl,
  prewarmStudioBackend,
  getAiShadowingQuotaStatus,
  consumeAiShadowingQuota,
  isPronunciationScoreCached,
  playStudioTts,
  stopStudioAudio,
} from '../../services/studioService.js';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { convertBlobTo16kMonoWav, encodeFloat32ChunksTo16kMonoWav } from '../../utils/audioWavEncoder.js';
import { buildLocalPronunciationResult } from '../../utils/studioCore.js';
import PronunciationResultCard from './PronunciationResultCard.jsx';
import DeepAiScoringProgress from './DeepAiScoringProgress.jsx';
import { CrayonVoiceOrb } from '../ui/crayon/index.jsx';

const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/aac',
  'audio/ogg;codecs=opus',
];

function isIosBrowser() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  return navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints || 0) > 1;
}

function pickSupportedRecorderMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  return RECORDER_MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function StudioVoiceRecorder({
  expectedText,
  voice = 'af_heart',
  compact = false,
  showSampleButton = false,
  onBeforePlaySample,
  onPlaySample,
  externalSamplePlaying = false,
  onScored,
  onOpenSetup,
}) {
  const { tier, isAdmin, canPrewarmStudioAi } = useAuth();
  const { openModal } = useModal();
  const canUseDeepAi = Boolean(isAdmin || tier === 'pro' || tier === 'premium' || tier === 'lifetime');

  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedUrl, setRecordedUrl] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [scoring, setScoring] = useState(false);
  const [scoringProgress, setScoringProgress] = useState(0);
  const [scoringCompleted, setScoringCompleted] = useState(false);
  const [scoringOrigin, setScoringOrigin] = useState('recorder');
  const [samplePlaying, setSamplePlaying] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [aiQuota, setAiQuota] = useState(null);
  const [quotaBlocked, setQuotaBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    getAiShadowingQuotaStatus(tier).then((q) => {
      if (active && q) setAiQuota(q);
    });
    return () => {
      active = false;
    };
  }, [tier]);

  const sampleTokenRef = useRef(0);

  const mediaRecorderRef = useRef(null);
  const recognitionRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const finalizeTimerRef = useRef(null);
  const discardRef = useRef(false);
  const speechSettledRef = useRef(true);
  const speechUsedRef = useRef(false);
  const pendingAutoScoreRef = useRef(null);
  const liveTranscriptRef = useRef('');
  const expectedTextRef = useRef(expectedText);
  const scoringTimerRef = useRef(null);
  const scoringSnapTimerRef = useRef(null);
  const scoringRunTokenRef = useRef(0);
  const scoringProgressRef = useRef(0);
  const scoringStageRef = useRef('receive');

  const stopScoringProgressTimers = () => {
    if (scoringTimerRef.current) {
      clearInterval(scoringTimerRef.current);
      scoringTimerRef.current = null;
    }
    if (scoringSnapTimerRef.current) {
      clearTimeout(scoringSnapTimerRef.current);
      scoringSnapTimerRef.current = null;
    }
  };

  const resetScoringState = () => {
    scoringRunTokenRef.current += 1;
    stopScoringProgressTimers();
    scoringProgressRef.current = 0;
    scoringStageRef.current = 'receive';
    setScoring(false);
    setScoringProgress(0);
    setScoringCompleted(false);
  };

  // Direct Web Audio PCM WAV capture (immune to iOS Safari MediaRecorder container bugs)
  const usingPcmModeRef = useRef(false);
  const pcmCtxRef = useRef(null);
  const pcmSourceRef = useRef(null);
  const pcmProcessorRef = useRef(null);
  const pcmGainRef = useRef(null);
  const pcmChunksRef = useRef([]);
  const pcmSampleRateRef = useRef(16000);

  useEffect(() => {
    expectedTextRef.current = expectedText;
  }, [expectedText]);

  const teardownPcmNodes = () => {
    if (pcmProcessorRef.current) {
      try {
        pcmProcessorRef.current.onaudioprocess = null;
        pcmProcessorRef.current.disconnect();
      } catch (_) {}
      pcmProcessorRef.current = null;
    }
    if (pcmSourceRef.current) {
      try {
        pcmSourceRef.current.disconnect();
      } catch (_) {}
      pcmSourceRef.current = null;
    }
    if (pcmGainRef.current) {
      try {
        pcmGainRef.current.disconnect();
      } catch (_) {}
      pcmGainRef.current = null;
    }
    if (pcmCtxRef.current) {
      try {
        if (pcmCtxRef.current.state !== 'closed') {
          pcmCtxRef.current.close().catch(() => {});
        }
      } catch (_) {}
      pcmCtxRef.current = null;
    }
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_) {}
    }
  };

  const cleanupRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (finalizeTimerRef.current) {
      clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
    pendingAutoScoreRef.current = null;
    speechSettledRef.current = true;
    speechUsedRef.current = false;
    usingPcmModeRef.current = false;
    pcmChunksRef.current = [];
    teardownPcmNodes();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (_) {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      discardRef.current = true;
      try {
        mediaRecorderRef.current.stop();
      } catch (_) {}
    }
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  };

  const isCustomSampleMode = typeof onPlaySample === 'function';
  const effectiveSamplePlaying = isCustomSampleMode ? Boolean(externalSamplePlaying) : samplePlaying;

  useEffect(() => {
    sampleTokenRef.current += 1;
    setSamplePlaying(false);
    if (!isCustomSampleMode) {
      stopStudioAudio();
    }
    pendingAutoScoreRef.current = null;
    resetScoringState();
    setRecordedBlob(null);
    setRecordedUrl('');
    setResult(null);
    setError('');
    setLiveTranscript('');
    liveTranscriptRef.current = '';
  }, [expectedText, isCustomSampleMode]);

  const handleToggleSample = async () => {
    if (!expectedText) return;
    if (isCustomSampleMode) {
      onPlaySample();
      return;
    }
    if (samplePlaying) {
      sampleTokenRef.current += 1;
      stopStudioAudio();
      setSamplePlaying(false);
      return;
    }
    if (typeof onBeforePlaySample === 'function') {
      onBeforePlaySample();
    }
    const token = ++sampleTokenRef.current;
    setSamplePlaying(true);
    try {
      await playStudioTts({
        text: expectedText,
        voice,
        speed: 0.92,
        onEnded: () => {
          if (sampleTokenRef.current === token) {
            setSamplePlaying(false);
          }
        },
      });
    } catch (_) {
      if (sampleTokenRef.current === token) {
        setSamplePlaying(false);
      }
    }
  };

  useEffect(() => {
    return () => {
      scoringRunTokenRef.current += 1;
      stopScoringProgressTimers();
      cleanupRecording();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedUrl) {
        try {
          URL.revokeObjectURL(recordedUrl);
        } catch (_) {}
      }
    };
  }, [recordedUrl]);

  const clearAudio = () => {
    resetScoringState();
    if (recordedUrl) {
      try {
        URL.revokeObjectURL(recordedUrl);
      } catch (_) {}
    }
    setRecordedBlob(null);
    setRecordedUrl('');
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    setResult(null);
    setError('');
  };

  const runLocalScore = (transcriptText) => {
    const target = expectedTextRef.current;
    if (!target) return null;
    const data = buildLocalPronunciationResult(target, transcriptText);
    setResult(data);
    if (typeof onScored === 'function') {
      onScored(data);
    }
    return data;
  };

  const handleScoreModal = async (blobOverride = null, origin = 'recorder') => {
    const targetBlob = blobOverride || recordedBlob;
    if (!targetBlob || !expectedTextRef.current) return;
    if (!canUseDeepAi) {
      setQuotaBlocked(true);
      setError(
        'Chấm sâu AI chỉ dành cho tài khoản Pro (1.000 lượt/ngày) và Premium (không giới hạn). Tài khoản Free vẫn dùng Chấm miễn phí!'
      );
      openModal('pricingModal', {
        defaultTier: 'pro',
        reason: 'ai_shadowing_limit',
      });
      return;
    }
    if (!getStudioApiUrl()) {
      if (onOpenSetup) onOpenSetup();
      setError('Chưa gắn URL Modal.com AI Server. Vui lòng thiết lập tại Admin → Shadowing & Dictation.');
      return;
    }

    const runToken = ++scoringRunTokenRef.current;
    stopScoringProgressTimers();
    scoringStageRef.current = 'receive';
    scoringProgressRef.current = 6;
    const startedAt = Date.now();

    setScoringOrigin(origin);
    setScoring(true);
    setScoringCompleted(false);
    setScoringProgress(6);
    setError('');
    setQuotaBlocked(false);

    scoringTimerRef.current = setInterval(() => {
      if (scoringRunTokenRef.current !== runToken) return;
      const cur = scoringProgressRef.current;
      const elapsed = Date.now() - startedAt;
      const stage = scoringStageRef.current;
      let next = cur;

      if (cur < 34) {
        const allowAdvanceToAnalyze = stage !== 'receive' || elapsed >= 1100;
        const cap = allowAdvanceToAnalyze ? 35 : 32.5;
        next = Math.min(cap, cur + Math.max(1.35, (36 - cur) * 0.14));
      } else if (cur < 76) {
        const target = stage === 'result' ? 86 : 75.5;
        const step = stage === 'result' ? 4.5 : Math.max(0.45, (77.5 - cur) * 0.045);
        next = Math.min(target, cur + step);
      } else if (cur < 95) {
        const step = stage === 'result' ? 1.8 : Math.max(0.14, (95.5 - cur) * 0.028);
        next = Math.min(95, cur + step);
      }

      scoringProgressRef.current = next;
      setScoringProgress(Math.round(next));
    }, 90);

    try {
      const cachedHit = isPronunciationScoreCached({
        blob: targetBlob,
        expectedText: expectedTextRef.current,
        lang: 'en',
      });

      if (!cachedHit) {
        const quotaRes = await consumeAiShadowingQuota(tier);
        if (scoringRunTokenRef.current !== runToken) return;
        if (quotaRes) {
          setAiQuota(quotaRes);
        }
        if (quotaRes && !quotaRes.allowed) {
          stopScoringProgressTimers();
          setScoring(false);
          setScoringProgress(0);
          setScoringCompleted(false);
          setQuotaBlocked(true);
          setError(
            quotaRes.message ||
              (tier === 'pro'
                ? 'Bạn đã dùng hết 1.000 lượt chấm sâu AI hôm nay. Nâng cấp Premium để dùng không giới hạn!'
                : 'Chấm sâu AI chỉ dành cho tài khoản Pro (1.000 lượt/ngày) và Premium (không giới hạn).')
          );
          return;
        }
      }

      const data = await scorePronunciation({
        blob: targetBlob,
        expectedText: expectedTextRef.current,
        lang: 'en',
        onStage: (stage) => {
          if (scoringRunTokenRef.current !== runToken) return;
          scoringStageRef.current = stage;
          if (stage === 'result' && scoringProgressRef.current < 84) {
            scoringProgressRef.current = 84;
            setScoringProgress(84);
          }
        },
      });
      if (scoringRunTokenRef.current !== runToken) return;

      // Hoàn tất -> thanh tiến độ vọt thẳng lên 100% trước khi hiện bảng điểm chi tiết
      stopScoringProgressTimers();
      scoringProgressRef.current = 100;
      setScoringProgress(100);
      setScoringCompleted(true);

      await new Promise((resolve) => {
        scoringSnapTimerRef.current = setTimeout(resolve, cachedHit ? 280 : 420);
      });
      if (scoringRunTokenRef.current !== runToken) return;

      setResult(data);
      if (typeof onScored === 'function') {
        onScored(data);
      }
      setScoring(false);
      setScoringCompleted(false);
      setScoringProgress(0);
    } catch (err) {
      if (scoringRunTokenRef.current !== runToken) return;
      stopScoringProgressTimers();
      setScoring(false);
      setScoringCompleted(false);
      setScoringProgress(0);
      setError(err?.message || 'Chấm phát âm AI thất bại.');
    }
  };

  const finalizeRecordedBlob = async (rawBlob) => {
    if (!(rawBlob instanceof Blob) || rawBlob.size <= 0) {
      setError('Không thu được âm thanh từ micro. Vui lòng kiểm tra quyền micro và thử lại.');
      return;
    }

    // Ensure every browser playback URL uses universal WAV when decodable (fixes iOS Safari <audio> errors).
    let playbackBlob = rawBlob;
    if (!String(rawBlob.type || '').toLowerCase().includes('wav')) {
      const converted = await convertBlobTo16kMonoWav(rawBlob);
      if (converted instanceof Blob && converted.size > 44 && converted.type === 'audio/wav') {
        playbackBlob = converted;
      }
    }

    if (recordedUrl) {
      try {
        URL.revokeObjectURL(recordedUrl);
      } catch (_) {}
    }
    const url = URL.createObjectURL(playbackBlob);
    setRecordedBlob(playbackBlob);
    setRecordedUrl(url);

    // Only auto-score Free ($0, 0s) when SpeechRecognition was active on supported browsers.
    // On iOS, SpeechRecognition conflicts with getUserMedia AVAudioSession so user runs "Chấm sâu AI" directly.
    if (!speechUsedRef.current) return;

    const runAutoFreeScore = () => {
      if (finalizeTimerRef.current) {
        clearTimeout(finalizeTimerRef.current);
        finalizeTimerRef.current = null;
      }
      pendingAutoScoreRef.current = null;
      runLocalScore(liveTranscriptRef.current.trim());
    };

    if (speechSettledRef.current) {
      runAutoFreeScore();
    } else {
      pendingAutoScoreRef.current = runAutoFreeScore;
      finalizeTimerRef.current = setTimeout(runAutoFreeScore, 550);
    }
  };

  const finishPcmRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopSpeechRecognition();
    teardownPcmNodes();
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      streamRef.current = null;
    }
    usingPcmModeRef.current = false;
    setIsRecording(false);

    if (discardRef.current) {
      pcmChunksRef.current = [];
      return;
    }
    const chunks = pcmChunksRef.current;
    const srcRate = pcmSampleRateRef.current;
    pcmChunksRef.current = [];
    const wavBlob = encodeFloat32ChunksTo16kMonoWav(chunks, srcRate, 16000);
    finalizeRecordedBlob(wavBlob);
  };

  const startRecording = async () => {
    resetScoringState();
    // Only pre-warm Modal for Pro & Premium learners; Free learners wake Modal solely on clicking "Chấm sâu AI"
    if (canPrewarmStudioAi) {
      prewarmStudioBackend({ allowed: true });
    }
    sampleTokenRef.current += 1;
    setSamplePlaying(false);
    stopStudioAudio();
    setError('');
    setResult(null);
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    if (finalizeTimerRef.current) {
      clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setError('Trình duyệt không hỗ trợ ghi âm micro (yêu cầu HTTPS hoặc localhost).');
      return;
    }

    const ios = isIosBrowser();
    const supportedMime = pickSupportedRecorderMimeType();
    const preferPcmWav = ios || !supportedMime || !supportedMime.includes('webm');

    // Synchronously unlock AudioContext inside user gesture for reliable iOS capture
    let preUnlockedCtx = null;
    if (preferPcmWav && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          preUnlockedCtx = new AudioCtx();
          if (preUnlockedCtx.state === 'suspended' && typeof preUnlockedCtx.resume === 'function') {
            preUnlockedCtx.resume().catch(() => {});
          }
        } catch (_) {
          preUnlockedCtx = null;
        }
      }
    }

    const SpeechCtor = !ios ? getSpeechRecognitionCtor() : null;
    const recLang = String(voice || '').startsWith('b') ? 'en-GB' : 'en-US';
    speechSettledRef.current = true;
    speechUsedRef.current = false;
    pendingAutoScoreRef.current = null;

    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.lang = recLang;
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;

        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            const seg = event.results[i]?.[0]?.transcript || '';
            if (seg) combined += (combined ? ' ' : '') + seg.trim();
          }
          if (combined) {
            liveTranscriptRef.current = combined.trim();
            setLiveTranscript(liveTranscriptRef.current);
          }
        };
        rec.onerror = () => {
          speechSettledRef.current = true;
        };
        rec.onend = () => {
          recognitionRef.current = null;
          speechSettledRef.current = true;
          if (typeof pendingAutoScoreRef.current === 'function') {
            const fn = pendingAutoScoreRef.current;
            pendingAutoScoreRef.current = null;
            fn();
          }
        };
        rec.start();
        recognitionRef.current = rec;
        speechSettledRef.current = false;
        speechUsedRef.current = true;
      } catch (_) {
        recognitionRef.current = null;
        speechSettledRef.current = true;
        speechUsedRef.current = false;
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      discardRef.current = false;

      if (preferPcmWav && preUnlockedCtx && typeof preUnlockedCtx.createScriptProcessor === 'function') {
        try {
          if (preUnlockedCtx.state === 'suspended' && typeof preUnlockedCtx.resume === 'function') {
            await preUnlockedCtx.resume().catch(() => {});
          }
          pcmChunksRef.current = [];
          pcmSampleRateRef.current = preUnlockedCtx.sampleRate || 44100;
          const source = preUnlockedCtx.createMediaStreamSource(stream);
          const processor = preUnlockedCtx.createScriptProcessor(4096, 1, 1);
          const silentGain = preUnlockedCtx.createGain();
          silentGain.gain.value = 0;

          processor.onaudioprocess = (ev) => {
            const input = ev.inputBuffer?.getChannelData?.(0);
            if (input && input.length > 0) {
              pcmChunksRef.current.push(new Float32Array(input));
            }
          };

          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(preUnlockedCtx.destination);

          pcmCtxRef.current = preUnlockedCtx;
          pcmSourceRef.current = source;
          pcmProcessorRef.current = processor;
          pcmGainRef.current = silentGain;
          usingPcmModeRef.current = true;

          setIsRecording(true);
          setSeconds(0);
          let elapsed = 0;
          timerRef.current = setInterval(() => {
            elapsed += 1;
            setSeconds(elapsed);
            if (elapsed >= 20) {
              stopRecording();
            }
          }, 1000);
          return;
        } catch (_) {
          teardownPcmNodes();
          usingPcmModeRef.current = false;
        }
      }

      if (preUnlockedCtx && preUnlockedCtx.state !== 'closed') {
        try {
          preUnlockedCtx.close().catch(() => {});
        } catch (_) {}
      }

      chunksRef.current = [];
      const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stopSpeechRecognition();
        try {
          stream.getTracks().forEach((t) => t.stop());
        } catch (_) {}
        streamRef.current = null;
        setIsRecording(false);

        if (discardRef.current || !chunksRef.current.length) return;
        const firstTypedChunk = chunksRef.current.find((c) => c && c.type);
        const resolvedMime =
          recorder.mimeType || firstTypedChunk?.type || supportedMime || (ios ? 'audio/mp4' : 'audio/webm');
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        finalizeRecordedBlob(blob);
      };

      recorder.start(500);
      setIsRecording(true);
      setSeconds(0);
      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= 20) {
          stopRecording();
        }
      }, 1000);
    } catch (err) {
      if (preUnlockedCtx && preUnlockedCtx.state !== 'closed') {
        try {
          preUnlockedCtx.close().catch(() => {});
        } catch (_) {}
      }
      teardownPcmNodes();
      stopSpeechRecognition();
      setError(err?.message || 'Không thể truy cập micro. Hãy cấp quyền micro cho trình duyệt.');
    }
  };

  const stopRecording = () => {
    if (usingPcmModeRef.current) {
      discardRef.current = false;
      finishPcmRecording();
      return;
    }
    stopSpeechRecognition();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      discardRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const hasServer = Boolean(getStudioApiUrl());
  const resultHasVoice = Boolean(
    result &&
      (String(result.transcribe || '').trim() ||
        (Array.isArray(result.differences?.heard_phones) && result.differences.heard_phones.length > 0))
  );
  const isResultFreeWithCallout = Boolean(
    result && result.engine === 'local-browser' && resultHasVoice
  );
  const showCardInlineProgress = scoring && scoringOrigin === 'card' && isResultFreeWithCallout;

  return (
    <div className={`space-y-3 ${compact ? '' : 'bg-[#FAF5EB] border-2 border-[#3D352E] rounded-2xl p-3 sm:p-3.5'}`}>
      {/* Recorder Controls (Mobile-first grid, Desktop flex) */}
      <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            disabled={!expectedText}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-[#D96B43] hover:bg-[#C85A3F] text-white text-xs sm:text-sm font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50 min-h-[44px] sm:min-h-0"
          >
            <Mic className="w-4 h-4 shrink-0" />
            <span>{recordedBlob ? 'Ghi âm lại' : 'Ghi âm giọng nói'}</span>
          </button>
        ) : (
          <>
            <div className="sm:hidden w-full">
              <CrayonVoiceOrb
                mode="recording"
                seconds={seconds}
                onStop={stopRecording}
                label="Đang thu giọng nói · Chạm để dừng"
                subLabel={
                  speechUsedRef.current
                    ? 'Tự động chấm điểm Free sau khi dừng'
                    : 'Nói rõ câu thoại rồi chạm để chấm AI'
                }
              />
            </div>
            <button
              type="button"
              onClick={stopRecording}
              className="hidden sm:inline-flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-[#2E2823] text-white text-xs sm:text-sm font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] animate-pulse cursor-pointer min-h-[44px] sm:min-h-0"
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>
                {speechUsedRef.current
                  ? `Hoàn thành ghi (${seconds}s) · Tự động chấm Free`
                  : `Hoàn thành ghi (${seconds}s)`}
              </span>
            </button>
          </>
        )}

        {scoring && !isRecording && (
          <div className="sm:hidden w-full">
            <CrayonVoiceOrb
              mode="scoring"
              progress={scoringCompleted ? 100 : scoringProgress}
              label={scoringCompleted ? 'Hoàn tất phân tích!' : 'AI đang bắt lỗi từng âm vị...'}
              subLabel="Đang đối chiếu IPA & trọng âm câu thoại"
            />
          </div>
        )}

        {showSampleButton && expectedText && !isRecording && (
          <button
            type="button"
            onClick={handleToggleSample}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer min-h-[44px] sm:min-h-0 ${
              effectiveSamplePlaying
                ? 'bg-[#EEF5EC] text-[#355A3B]'
                : 'bg-white hover:bg-[#FAF5EB] text-[#2E2823]'
            }`}
            title={isCustomSampleMode ? 'Nghe đoạn mẫu trực tiếp từ video YouTube' : 'Nghe câu mẫu để nhại giọng theo'}
          >
            <Volume2 className={`w-4 h-4 shrink-0 ${effectiveSamplePlaying ? 'animate-pulse text-[#4D6B53]' : ''}`} />
            <span>
              {isCustomSampleMode
                ? effectiveSamplePlaying
                  ? 'Dừng mẫu video'
                  : 'Nghe mẫu video'
                : effectiveSamplePlaying
                ? 'Đang đọc mẫu…'
                : 'Đọc mẫu'}
            </span>
          </button>
        )}

        {recordedBlob && !isRecording && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => handleScoreModal(null, 'recorder')}
              disabled={scoring}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-80 min-h-[42px] sm:min-h-0 ${
                canUseDeepAi
                  ? 'bg-[#4D6B53] hover:bg-[#3f5844] text-white'
                  : 'bg-[#FFF3D1] hover:bg-[#FDE6A8] text-[#7C2D12]'
              }`}
              title={
                canUseDeepAi
                  ? 'AI nghe kỹ từng âm để chỉ ra lỗi sai và hướng dẫn cách sửa miệng/lưỡi'
                  : 'Tính năng dành riêng cho HiVocab Pro (1.000 lượt/ngày) và Premium (không giới hạn)'
              }
            >
              {scoring ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : canUseDeepAi ? (
                <Sparkles className="w-4 h-4 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 shrink-0" />
              )}
              <span className="tabular-nums">
                {scoring
                  ? scoringCompleted
                    ? 'Hoàn tất · 100%'
                    : `AI đang chấm · ${scoringProgress}%`
                  : canUseDeepAi
                  ? 'Chấm sâu AI'
                  : 'Chấm sâu AI (Pro)'}
              </span>
            </button>

            <button
              type="button"
              onClick={clearAudio}
              className="inline-flex items-center justify-center px-3 py-2 rounded-xl bg-white hover:bg-[#FBECE7] text-[#3D352E] text-xs font-bold border-2 border-[#3D352E] cursor-pointer min-h-[42px] sm:min-h-0"
              title="Xóa bản ghi âm"
              aria-label="Xóa bản ghi âm"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {!hasServer && onOpenSetup && (
          <button
            type="button"
            onClick={onOpenSetup}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4E3B4] hover:bg-[#edd79d] text-[#3D352E] text-xs font-bold border-2 border-[#3D352E] cursor-pointer sm:ml-auto"
          >
            <Server className="w-3.5 h-3.5" />
            <span>Gắn AI Modal để chấm IPA sâu</span>
          </button>
        )}

        {hasServer && (
          <div className="w-full sm:w-auto sm:ml-auto flex items-center justify-between sm:justify-end gap-2">
            {!canUseDeepAi ? (
              <button
                type="button"
                onClick={() =>
                  openModal('pricingModal', {
                    defaultTier: 'pro',
                    reason: 'ai_shadowing_limit',
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border bg-[#FFF3D1] hover:bg-[#FDE6A8] text-[#7C2D12] border-[#D9822B]/50 cursor-pointer transition-colors"
                title="Tài khoản Free dùng Chấm miễn phí. Nâng cấp Pro (1.000 lượt/ngày) hoặc Premium (không giới hạn) để mở Chấm sâu AI"
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>Chấm miễn phí · Chấm sâu AI (Pro)</span>
              </button>
            ) : aiQuota ? (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                  aiQuota.unlimited
                    ? 'bg-[#F3E8FF] text-[#6B21A8] border-[#6B21A8]/35'
                    : (aiQuota.remaining ?? 0) <= 5
                    ? 'bg-[#FDECE8] text-[#B53D2A] border-[#D96B43]/50'
                    : 'bg-[#EEF5EC] text-[#355A3B] border-[#4D6B53]/35'
                }`}
                title="Hạn mức Chấm sâu AI hôm nay (Pro: 1.000 lượt/ngày · Premium: không giới hạn)"
              >
                {aiQuota.unlimited ? (
                  <>
                    <Crown className="w-3 h-3 shrink-0" />
                    <span>AI không giới hạn</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3 h-3 shrink-0" />
                    <span>
                      AI hôm nay: {aiQuota.remaining}/{aiQuota.limit} lượt
                    </span>
                  </>
                )}
              </span>
            ) : null}
          </div>
        )}
      </div>

      {/* 3-Phase Deep AI Scoring Progress Bar right beneath recorder controls */}
      {scoring && !showCardInlineProgress && (
        <DeepAiScoringProgress progress={scoringProgress} completed={scoringCompleted} />
      )}

      {/* Live Web Speech preview while recording */}
      {isRecording && liveTranscript && (
        <div className="text-xs font-bold text-[#4D6B53] bg-[#EEF5EC] border border-[#4D6B53]/40 rounded-xl px-3 py-2">
          <span className="uppercase text-[10px] tracking-wide font-black mr-1.5">Đang nghe:</span>
          <span className="italic">"{liveTranscript}"</span>
        </div>
      )}

      {/* Playback of User's Own Voice ($0 local feature) */}
      {recordedUrl && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 bg-white border border-[#E8DEC8] rounded-xl px-3 py-2">
          <span className="text-[11px] font-bold text-[#786F66] shrink-0">Bản thu của bạn:</span>
          <audio key={recordedUrl} controls playsInline preload="auto" className="w-full h-8">
            <source src={recordedUrl} type={recordedBlob?.type || 'audio/wav'} />
          </audio>
        </div>
      )}

      {error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold text-[#B53D2A] bg-[#FDECE8] border border-[#D96B43]/40 rounded-xl px-3 py-2.5">
          <span>{error}</span>
          {quotaBlocked && (
            <button
              type="button"
              onClick={() =>
                openModal('pricingModal', {
                  defaultTier: tier === 'pro' ? 'premium' : 'pro',
                  reason: 'ai_shadowing_limit',
                })
              }
              className="shrink-0 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#3D352E] hover:bg-[#2E2823] text-white text-[11px] font-black cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-[#F4D06F]" />
              <span>{tier === 'pro' ? 'Lên Premium không giới hạn' : 'Nâng cấp Pro (1.000 lượt/ngày)'}</span>
            </button>
          )}
        </div>
      )}

      {result && (
        <PronunciationResultCard
          data={result}
          targetText={expectedText}
          voice={voice}
          recordedUrl={recordedUrl}
          onPlaySample={isCustomSampleMode ? onPlaySample : undefined}
          samplePlaying={effectiveSamplePlaying}
          onRequestDeepAi={() => handleScoreModal(null, 'card')}
          deepAiLocked={!canUseDeepAi}
          scoringDeepAi={scoring}
          scoringProgress={scoringProgress}
          scoringCompleted={scoringCompleted}
          showInlineDeepAiProgress={showCardInlineProgress}
        />
      )}
    </div>
  );
}

export default StudioVoiceRecorder;
