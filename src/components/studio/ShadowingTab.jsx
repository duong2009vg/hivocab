// src/components/studio/ShadowingTab.jsx
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Repeat,
  Eye,
  EyeOff,
  Languages,
  Plus,
  Video,
  Mic,
  Keyboard,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  AlertTriangle,
  LogIn,
} from 'lucide-react';
import {
  extractYoutubeVideoId,
  formatCueTime,
  resolveActiveCueIndex,
} from '../../utils/studioCore.js';
import {
  MAX_USER_YOUTUBE_VIDEOS,
  clampYoutubeVideoLimit,
  fetchStudioVideoCues,
  fetchYoutubeCaptionsPreview,
  loadUserYoutubeVideos,
  deleteUserYoutubeVideo,
  updateUserYoutubeVideoCues,
  loadStudioProgress,
  saveShadowingCueScore,
  saveVideoDictationCueScore,
  saveShadowingWatchProgress,
  removeShadowingWatchProgress,
  stopStudioAudio,
  translateShadowingTexts,
} from '../../services/studioService.js';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { awardActivityXp } from '../../services/xpService.js';
import { XP_SOURCES, calculateStudioScoreXp, getVietnamDateKey } from '../../utils/xpConfig.js';
import StudioVoiceRecorder from './StudioVoiceRecorder.jsx';
import VideoDictationWorkspace, {
  VideoDictationLeftFooter,
  VideoDictationProgressCard,
} from './VideoDictationWorkspace.jsx';
import ChannelVideoRow from './ChannelVideoRow.jsx';
import ChannelFilterStrip from './ChannelFilterStrip.jsx';
import ShadowingHeroBillboard from './ShadowingHeroBillboard.jsx';
import { YoutubeImportProgress } from './DeepAiScoringProgress.jsx';

function getClipProgressInfo(clip, progress) {
  if (!clip) {
    return {
      watched: null,
      checkedCount: 0,
      totalCues: 0,
      cueIndex: 0,
      currentTime: 0,
      updatedAt: 0,
      isCompleted: false,
      isInProgress: false,
      progressPct: 0,
    };
  }
  const watched = progress?.shadowingWatched?.[clip.id] || null;
  const checkedMap = progress?.shadowingChecked?.[clip.id] || {};
  const checkedCount = Object.keys(checkedMap).length;
  const totalCues = Number(clip.cue_count || clip.cues?.length || watched?.totalCues || 0);
  const cueIndex = Math.max(0, Number(watched?.cueIndex || 0));
  const currentTime = Math.max(0, Number(watched?.currentTime || 0));
  const updatedAt = Number(watched?.updatedAt || 0);
  const isCompleted =
    Boolean(watched?.completed) || (totalCues > 0 && checkedCount >= totalCues);
  const isInProgress = !isCompleted && (Boolean(watched) || checkedCount > 0);
  const progressPct =
    totalCues > 0
      ? isCompleted
        ? 100
        : Math.min(
            98,
            Math.max(
              Math.round((checkedCount / totalCues) * 100),
              cueIndex > 0 ? Math.round(((cueIndex + 1) / totalCues) * 100) : isInProgress ? 6 : 0
            )
          )
      : isInProgress
        ? 12
        : 0;

  return {
    watched,
    checkedCount,
    totalCues,
    cueIndex,
    currentTime,
    updatedAt,
    isCompleted,
    isInProgress,
    progressPct,
  };
}

function getClipChannelName(clip) {
  return (
    clip?.channel_name ||
    clip?.author ||
    clip?.origin ||
    (clip?.personal || clip?.guest ? 'Cá nhân' : 'YouTube')
  ).trim();
}

function loadYouTubeIframeAPI() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve();
  if (window.__hiYtLoaderPromise) return window.__hiYtLoaderPromise;

  window.__hiYtLoaderPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-hi-youtube="1"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.dataset.hiYoutube = '1';
      tag.onerror = () => reject(new Error('Không tải được YouTube IFrame API.'));
      document.head.appendChild(tag);
    }
    const started = Date.now();
    const timer = setInterval(() => {
      if (window.YT?.Player) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > 12000) {
        clearInterval(timer);
        reject(new Error('YouTube IFrame API phản hồi quá lâu.'));
      }
    }, 120);
  }).catch((err) => {
    window.__hiYtLoaderPromise = null;
    throw err;
  });

  return window.__hiYtLoaderPromise;
}

export function ShadowingTab({
  clips,
  voice,
  onOpenSetup,
  onVideoOpenChange,
  showAddForm: controlledShowAddForm,
  onShowAddFormChange,
  onQuotaChange,
}) {
  const { isPremium, canPrewarmStudioAi } = useAuth();
  const { openModal } = useModal();
  const [customClips, setCustomClips] = useState([]);
  const [videoLimit, setVideoLimit] = useState(MAX_USER_YOUTUBE_VIDEOS);
  const [isUserAuthenticated, setIsUserAuthenticated] = useState(false);
  const [loadingCustomClips, setLoadingCustomClips] = useState(true);
  const [deletingClipId, setDeletingClipId] = useState('');
  const allClips = useMemo(() => [...customClips, ...(clips || [])], [customClips, clips]);
  const [selectedClipId, setSelectedClipId] = useState('');
  const [randomHeroId, setRandomHeroId] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'custom'
  const [channelFilter, setChannelFilter] = useState('all');
  const [loadedCuesById, setLoadedCuesById] = useState({});
  const [loadingCues, setLoadingCues] = useState(false);
  const [cuesLoadError, setCuesLoadError] = useState('');
  const [cuesLoadNonce, setCuesLoadNonce] = useState(0);

  useEffect(() => {
    let active = true;

    const syncUserVideos = async () => {
      setLoadingCustomClips(true);
      const res = await loadUserYoutubeVideos();
      if (!active) return;
      setIsUserAuthenticated(Boolean(res?.authenticated));
      setCustomClips(Array.isArray(res?.clips) ? res.clips : []);
      if (Number.isFinite(res?.limit) && res.limit >= 1) {
        setVideoLimit(res.limit);
      }
      setLoadingCustomClips(false);
    };

    syncUserVideos();

    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      syncUserVideos();
    });

    const settingsChannel = supabase
      .channel('studio_youtube_limit_settings')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'system_settings', filter: 'key=eq.user_youtube_video_limit' },
        (payload) => {
          if (payload?.new?.value != null && active) {
            setVideoLimit(clampYoutubeVideoLimit(payload.new.value, MAX_USER_YOUTUBE_VIDEOS));
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      authListener?.subscription?.unsubscribe();
      supabase.removeChannel(settingsChannel);
    };
  }, []);

  const selectedClip = useMemo(
    () => (selectedClipId ? allClips.find((c) => c.id === selectedClipId) || null : null),
    [allClips, selectedClipId]
  );

  useEffect(() => {
    if (typeof onVideoOpenChange === 'function') {
      onVideoOpenChange(Boolean(selectedClip));
    }
  }, [selectedClip, onVideoOpenChange]);

  useEffect(() => {
    const clip = selectedClip;
    if (!clip) {
      setLoadingCues(false);
      setCuesLoadError('');
      return;
    }
    if ((Array.isArray(clip.cues) && clip.cues.length > 0) || Array.isArray(loadedCuesById[clip.id])) {
      setLoadingCues(false);
      setCuesLoadError('');
      return;
    }
    if (clip.guest) {
      setLoadingCues(false);
      return;
    }

    let active = true;
    setLoadingCues(true);
    setCuesLoadError('');
    fetchStudioVideoCues(clip.id)
      .then((fetchedCues) => {
        if (!active) return;
        setLoadedCuesById((prev) => ({
          ...prev,
          [clip.id]: Array.isArray(fetchedCues) ? fetchedCues : [],
        }));
        setLoadingCues(false);
      })
      .catch((err) => {
        if (!active) return;
        setCuesLoadError(err?.message || 'Không thể tải phụ đề cho video này.');
        setLoadingCues(false);
      });

    return () => {
      active = false;
    };
  }, [selectedClip, loadedCuesById, cuesLoadNonce]);

  const cues = useMemo(() => {
    if (Array.isArray(selectedClip?.cues) && selectedClip.cues.length > 0) {
      return selectedClip.cues;
    }
    if (selectedClip?.id && Array.isArray(loadedCuesById[selectedClip.id])) {
      return loadedCuesById[selectedClip.id];
    }
    return [];
  }, [selectedClip, loadedCuesById]);

  // Player state
  const playerContainerRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const cueListRef = useRef(null);
  const activeCueItemRef = useRef(null);

  const [ytError, setYtError] = useState('');
  const [activeCueIdx, setActiveCueIdx] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loopActiveCue, setLoopActiveCue] = useState(false);
  const [showSubtitle, setShowSubtitle] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [practiceMode, setPracticeMode] = useState('shadowing'); // 'shadowing' | 'dictation'
  const [dictAutoStop, setDictAutoStop] = useState(true);
  const [mobileCuesOpen, setMobileCuesOpen] = useState(false);
  const [samplePlaying, setSamplePlaying] = useState(false);
  const [progress, setProgress] = useState(() => loadStudioProgress());

  // Add custom YouTube video state
  const [internalShowAddForm, setInternalShowAddForm] = useState(false);
  const showAddForm =
    typeof controlledShowAddForm === 'boolean' ? controlledShowAddForm : internalShowAddForm;
  const setShowAddForm = useCallback(
    (next) => {
      const resolved = typeof next === 'function' ? next(showAddForm) : next;
      if (typeof onShowAddFormChange === 'function') {
        onShowAddFormChange(resolved);
      } else {
        setInternalShowAddForm(resolved);
      }
    },
    [onShowAddFormChange, showAddForm]
  );
  const [ytUrlInput, setYtUrlInput] = useState('');
  const [importingYt, setImportingYt] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importCompleted, setImportCompleted] = useState(false);
  const [importError, setImportError] = useState('');

  const importTimerRef = useRef(null);
  const importSnapTimerRef = useRef(null);
  const importRunTokenRef = useRef(0);
  const importProgressRef = useRef(0);
  const importStageRef = useRef('extract');

  const stopImportProgressTimers = useCallback(() => {
    if (importTimerRef.current) {
      clearInterval(importTimerRef.current);
      importTimerRef.current = null;
    }
    if (importSnapTimerRef.current) {
      clearTimeout(importSnapTimerRef.current);
      importSnapTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      importRunTokenRef.current += 1;
      stopImportProgressTimers();
    };
  }, [stopImportProgressTimers]);

  useEffect(() => {
    if (showAddForm) {
      setImportError('');
    }
  }, [showAddForm]);

  useEffect(() => {
    if (typeof onQuotaChange === 'function') {
      onQuotaChange({
        used: customClips.length,
        limit: isPremium ? null : videoLimit,
        unlimited: Boolean(isPremium),
        authenticated: isUserAuthenticated,
      });
    }
  }, [customClips.length, videoLimit, isPremium, isUserAuthenticated, onQuotaChange]);

  const loopRef = useRef(loopActiveCue);
  const activeCueIdxRef = useRef(activeCueIdx);
  const cuesRef = useRef(cues);
  const clipRef = useRef(selectedClip);
  const practiceModeRef = useRef(practiceMode);
  const dictAutoStopRef = useRef(dictAutoStop);
  const sampleEndRef = useRef(null);
  const lastPolledTimeRef = useRef(0);

  useEffect(() => {
    loopRef.current = loopActiveCue;
  }, [loopActiveCue]);

  useEffect(() => {
    practiceModeRef.current = practiceMode;
  }, [practiceMode]);

  useEffect(() => {
    dictAutoStopRef.current = dictAutoStop;
  }, [dictAutoStop]);

  useEffect(() => {
    activeCueIdxRef.current = activeCueIdx;
  }, [activeCueIdx]);

  useEffect(() => {
    cuesRef.current = cues;
  }, [cues]);

  useEffect(() => {
    clipRef.current = selectedClip;
  }, [selectedClip]);

  // Reset per-clip UI state when switching clip and restore saved cue position if resuming
  useEffect(() => {
    const clip = selectedClip;
    if (!clip) {
      setActiveCueIdx(0);
      setYtError('');
      sampleEndRef.current = null;
      lastPolledTimeRef.current = 0;
      setSamplePlaying(false);
      return;
    }

    const latestProgress = loadStudioProgress();
    const savedWatch = latestProgress.shadowingWatched?.[clip.id];
    const restoredCue = Math.max(0, Number(savedWatch?.cueIndex || 0));
    const restoredTime = Math.max(0, Number(savedWatch?.currentTime || 0));

    setActiveCueIdx(restoredCue);
    setYtError('');
    sampleEndRef.current = null;
    lastPolledTimeRef.current = restoredTime;
    setSamplePlaying(false);

    const updated = saveShadowingWatchProgress(clip.id, {
      cueIndex: restoredCue,
      totalCues: clip.cue_count || clip.cues?.length || savedWatch?.totalCues || 0,
      currentTime: restoredTime,
      completed: Boolean(savedWatch?.completed),
    });
    setProgress(updated);
  }, [selectedClip?.id]);

  // Clamp restored cue index once cues finish loading and persist watch progress as user advances cues
  useEffect(() => {
    if (!selectedClip?.id || !cues.length) return;
    if (activeCueIdx >= cues.length) {
      setActiveCueIdx(cues.length - 1);
      return;
    }
    const cueStart = Number(cues[activeCueIdx]?.start || 0);
    const checkedCount = Object.keys(progress.shadowingChecked?.[selectedClip.id] || {}).length;
    const isCompleted = cues.length > 0 && checkedCount >= cues.length;
    const updated = saveShadowingWatchProgress(selectedClip.id, {
      cueIndex: activeCueIdx,
      totalCues: cues.length,
      currentTime: Math.max(lastPolledTimeRef.current || 0, cueStart),
      completed: isCompleted,
    });
    setProgress(updated);
    // Intentionally sync on clip open, cues load, or cue change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClip?.id, cues.length, activeCueIdx]);

  // Always keep the active cue pinned at the top of the cue list and smoothly glide as video plays
  useEffect(() => {
    const container = cueListRef.current;
    const item = activeCueItemRef.current;
    if (!container || !item || container.clientHeight === 0) return undefined;

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const currentContainer = cueListRef.current;
        const currentItem = activeCueItemRef.current;
        if (!currentContainer || !currentItem || currentContainer.clientHeight === 0) return;

        const containerRect = currentContainer.getBoundingClientRect();
        const itemRect = currentItem.getBoundingClientRect();
        const delta = itemRect.top - containerRect.top;
        if (Math.abs(delta) < 3) return;

        const targetTop = Math.max(0, currentContainer.scrollTop + delta - 2);
        const isLargeJump = Math.abs(delta) > 420;
        currentContainer.scrollTo({
          top: targetTop,
          behavior: isLargeJump ? 'auto' : 'smooth',
        });
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [activeCueIdx, cues.length, mobileCuesOpen, selectedClip?.id]);

  // Initialize & clean up YouTube IFrame Player
  useEffect(() => {
    const videoId = selectedClip?.youtube_video_id;
    if (!videoId) {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch (_) {}
        ytPlayerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let pollTimer = null;

    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.destroy();
      } catch (_) {}
      ytPlayerRef.current = null;
    }

    loadYouTubeIframeAPI()
      .then(() => {
        if (cancelled || !playerContainerRef.current) return;
        playerContainerRef.current.replaceChildren();
        const mountDiv = document.createElement('div');
        mountDiv.className = 'w-full h-full';
        playerContainerRef.current.appendChild(mountDiv);

        const startSec = Math.floor(Number(selectedClip.start_seconds || 0));
        const endSec = Math.ceil(Number(selectedClip.end_seconds || 0));
        const savedWatch = loadStudioProgress().shadowingWatched?.[selectedClip.id];
        const resumeOffset = Math.max(0, Math.floor(Number(savedWatch?.currentTime || 0)));
        const initialStartSec =
          resumeOffset > 1 && (endSec <= startSec || startSec + resumeOffset < endSec - 2)
            ? startSec + resumeOffset
            : startSec;

        ytPlayerRef.current = new window.YT.Player(mountDiv, {
          width: '100%',
          height: '100%',
          videoId,
          playerVars: {
            start: initialStartSec,
            ...(endSec > startSec ? { end: endSec } : {}),
            playsinline: 1,
            controls: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return;
              try {
                e.target.setPlaybackRate(playbackRate);
              } catch (_) {}
            },
            onStateChange: (e) => {
              if (cancelled) return;
              // 0 = ended, 2 = paused -> clear active single-cue video sample playback state
              if ((e.data === 0 || e.data === 2) && sampleEndRef.current !== null) {
                sampleEndRef.current = null;
                setSamplePlaying(false);
              }
            },
            onError: () => {
              if (!cancelled) {
                setYtError('Video YouTube này không cho phép nhúng hoặc tạm thời không phát được.');
              }
            },
          },
        });

        pollTimer = setInterval(() => {
          const player = ytPlayerRef.current;
          const clip = clipRef.current;
          const currentCues = cuesRef.current;
          if (!player || typeof player.getCurrentTime !== 'function' || !clip) return;
          try {
            const absTime = player.getCurrentTime();
            const localTime = Math.max(0, absTime - Number(clip.start_seconds || 0));
            const pinnedCue = currentCues[activeCueIdxRef.current];
            const playerState = player.getPlayerState?.();
            const scrubbedWhilePaused = playerState !== 1 && Math.abs(localTime - lastPolledTimeRef.current) > 0.35;
            lastPolledTimeRef.current = localTime;

            if (sampleEndRef.current !== null && playerState === 1) {
              if (localTime >= Number(sampleEndRef.current) - 0.06) {
                sampleEndRef.current = null;
                setSamplePlaying(false);
                player.pauseVideo?.();
              }
              return;
            }

            if (
              loopRef.current &&
              pinnedCue &&
              playerState === 1 &&
              localTime >= Number(pinnedCue.end) - 0.08
            ) {
              player.seekTo(Number(clip.start_seconds || 0) + Number(pinnedCue.start), true);
              return;
            }

            if (
              practiceModeRef.current === 'dictation' &&
              dictAutoStopRef.current &&
              pinnedCue &&
              playerState === 1
            ) {
              const stopAt = Math.max(
                Number(pinnedCue.start || 0) + 0.6,
                Number(pinnedCue.end || Number(pinnedCue.start || 0) + 4)
              );
              if (localTime >= stopAt - 0.06) {
                sampleEndRef.current = null;
                setSamplePlaying(false);
                player.pauseVideo?.();
              }
              return;
            }

            if (!loopRef.current && (playerState === 1 || scrubbedWhilePaused)) {
              const found = resolveActiveCueIndex(localTime, clip, currentCues);
              if (found >= 0 && found !== activeCueIdxRef.current) {
                setActiveCueIdx(found);
              }
            }
          } catch (_) {}
        }, 65);
      })
      .catch((err) => {
        if (!cancelled) setYtError(err?.message || 'Không tải được trình phát YouTube.');
      });

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch (_) {}
        ytPlayerRef.current = null;
      }
    };
  }, [selectedClip?.id, selectedClip?.youtube_video_id]);

  // Background-fill remaining untranslated cues on long guest videos so import stays fast
  useEffect(() => {
    if (!selectedClip?.guest || !Array.isArray(selectedClip.cues)) return;
    const missingIndices = selectedClip.cues
      .map((c, idx) => (!c.vietnamese_translation && c.text ? idx : -1))
      .filter((idx) => idx >= 0);
    if (!missingIndices.length) return;

    let cancelled = false;
    (async () => {
      let workingClip = selectedClip;
      for (let offset = 0; offset < missingIndices.length; offset += 20) {
        if (cancelled) return;
        const chunkIndices = missingIndices.slice(offset, offset + 20);
        const texts = chunkIndices.map((idx) => workingClip.cues[idx]?.text || '');
        try {
          const translated = await translateShadowingTexts(texts);
          if (cancelled || !translated.length) return;
          const updatedCues = [...workingClip.cues];
          let changed = false;
          chunkIndices.forEach((cueIdx, k) => {
            const viText = String(translated[k] || '').trim();
            if (viText && updatedCues[cueIdx] && !updatedCues[cueIdx].vietnamese_translation) {
              updatedCues[cueIdx] = { ...updatedCues[cueIdx], vietnamese_translation: viText };
              changed = true;
            }
          });
          if (changed) {
            workingClip = { ...workingClip, cues: updatedCues };
            setCustomClips((prev) => prev.map((c) => (c.id === workingClip.id ? workingClip : c)));
            void updateUserYoutubeVideoCues(workingClip);
          }
        } catch {
          return;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedClip?.id]);

  const handleRateChange = (rate) => {
    setPlaybackRate(rate);
    try {
      ytPlayerRef.current?.setPlaybackRate?.(rate);
    } catch (_) {}
  };

  const seekToCue = (idx, autoPlay = true) => {
    if (idx < 0 || idx >= cues.length) return;
    const cue = cues[idx];
    if (!cue || !selectedClip) return;
    sampleEndRef.current = null;
    lastPolledTimeRef.current = Number(cue.start || 0);
    setSamplePlaying(false);
    setActiveCueIdx(idx);
    try {
      const targetSec = Number(selectedClip.start_seconds || 0) + Number(cue.start || 0);
      ytPlayerRef.current?.seekTo?.(targetSec, true);
      if (autoPlay) ytPlayerRef.current?.playVideo?.();
    } catch (_) {}
  };

  const handleToggleCueVideoSample = () => {
    const cue = cues[activeCueIdx];
    if (!cue || !selectedClip || !ytPlayerRef.current) return;
    if (samplePlaying) {
      sampleEndRef.current = null;
      setSamplePlaying(false);
      try {
        ytPlayerRef.current.pauseVideo?.();
      } catch (_) {}
      return;
    }
    const startSec = Number(selectedClip.start_seconds || 0) + Number(cue.start || 0);
    const cueEnd = Math.max(Number(cue.start || 0) + 0.6, Number(cue.end || Number(cue.start || 0) + 4));
    sampleEndRef.current = cueEnd;
    setSamplePlaying(true);
    try {
      ytPlayerRef.current.seekTo?.(startSec, true);
      ytPlayerRef.current.playVideo?.();
    } catch (_) {
      sampleEndRef.current = null;
      setSamplePlaying(false);
    }
  };

  const handlePlayDictationCue = (idx = activeCueIdx, toggleIfActive = false) => {
    if (idx < 0 || idx >= cues.length) return;
    const cue = cues[idx];
    if (!cue || !selectedClip) return;

    if (toggleIfActive && idx === activeCueIdx && samplePlaying && ytPlayerRef.current) {
      sampleEndRef.current = null;
      setSamplePlaying(false);
      try {
        ytPlayerRef.current.pauseVideo?.();
      } catch (_) {}
      return;
    }

    const cueStart = Number(cue.start || 0);
    const cueEnd = Math.max(cueStart + 0.6, Number(cue.end || cueStart + 4));
    lastPolledTimeRef.current = cueStart;
    setActiveCueIdx(idx);
    sampleEndRef.current = dictAutoStop ? cueEnd : null;
    setSamplePlaying(true);
    try {
      const targetSec = Number(selectedClip.start_seconds || 0) + cueStart;
      ytPlayerRef.current?.seekTo?.(targetSec, true);
      ytPlayerRef.current?.playVideo?.();
    } catch (_) {
      sampleEndRef.current = null;
      setSamplePlaying(false);
    }
  };

  const usedVideoCount = customClips.length;
  const isQuotaFull = !isPremium && usedVideoCount >= videoLimit;

  const openLoginForVideoUpload = () => {
    if (typeof window !== 'undefined' && window.openRequireLoginModal) {
      window.openRequireLoginModal(
        `Đăng nhập tài khoản HiVocab để thêm video YouTube cá nhân (tối đa ${videoLimit} video/tài khoản) và đồng bộ trên mọi thiết bị.`,
        'Đăng nhập để thêm video YouTube 🎬',
        'thêm video YouTube cá nhân'
      );
    } else {
      window.showHiToast?.('Vui lòng đăng nhập để thêm video YouTube cá nhân!', 'error');
    }
  };

  const importYoutubeByUrl = async (rawUrl) => {
    if (importingYt) return;
    setImportError('');
    if (!isUserAuthenticated) {
      openLoginForVideoUpload();
      setImportError(
        `Vui lòng đăng nhập để thêm video YouTube cá nhân (mỗi tài khoản giới hạn ${videoLimit} video).`
      );
      return;
    }

    const trimmedUrl = String(rawUrl || '').trim();
    const videoId = extractYoutubeVideoId(trimmedUrl);
    if (!videoId) {
      setImportError('Link hoặc ID YouTube không hợp lệ (ví dụ: https://www.youtube.com/watch?v=...).');
      return;
    }

    const isAlreadySavedVideo = customClips.some((c) => c.youtube_video_id === videoId);
    if (!isAlreadySavedVideo && isQuotaFull) {
      setImportError(
        `Bạn đã đạt giới hạn ${videoLimit}/${videoLimit} video cá nhân. Xóa bớt video cũ hoặc nâng cấp HiVocab Premium để tải lên không giới hạn!`
      );
      openModal('pricingModal', { defaultTier: 'premium', reason: 'youtube_limit' });
      return;
    }

    const runToken = ++importRunTokenRef.current;
    stopImportProgressTimers();
    importStageRef.current = 'extract';
    importProgressRef.current = 6;
    const startedAt = Date.now();

    setImportingYt(true);
    setImportCompleted(false);
    setImportProgress(6);

    importTimerRef.current = setInterval(() => {
      if (importRunTokenRef.current !== runToken) return;
      const cur = importProgressRef.current;
      const elapsed = Date.now() - startedAt;
      const stage = importStageRef.current;
      let next = cur;

      if (cur < 38) {
        const allowTranslatePhase = stage !== 'extract' || elapsed >= 1500;
        const cap = allowTranslatePhase ? 39 : 36.5;
        next = Math.min(cap, cur + Math.max(1.2, (39 - cur) * 0.14));
      } else if (cur < 78) {
        const target = stage === 'export' ? 86 : 77.5;
        const step = stage === 'export' ? 4.8 : Math.max(0.28, (79 - cur) * 0.032);
        next = Math.min(target, cur + step);
      } else if (cur < 95) {
        const step = stage === 'export' ? 2.2 : Math.max(0.14, (95.5 - cur) * 0.025);
        next = Math.min(95, cur + step);
      }

      importProgressRef.current = next;
      setImportProgress(Math.round(next));
    }, 100);

    try {
      const res = await fetchYoutubeCaptionsPreview({
        youtubeUrl: trimmedUrl,
      });
      if (importRunTokenRef.current !== runToken) return;

      const fetchedClip = {
        ...res.clip,
        level: 'Custom',
        cues: res.cues_doc?.cues || [],
      };
      if (!fetchedClip.cues.length) {
        throw new Error('Video này không có phụ đề tiếng Anh trên YouTube.');
      }

      importStageRef.current = 'export';
      if (importProgressRef.current < 82) {
        importProgressRef.current = 82;
        setImportProgress(82);
      }

      const synced = await loadUserYoutubeVideos();
      if (importRunTokenRef.current !== runToken) return;

      if (Number.isFinite(synced?.limit) && synced.limit >= 1) {
        setVideoLimit(synced.limit);
      }
      if (synced?.clips?.length) {
        setCustomClips(synced.clips);
      } else {
        setCustomClips((prev) => {
          const rest = prev.filter((x) => x.youtube_video_id !== fetchedClip.youtube_video_id);
          return [fetchedClip, ...rest].slice(0, videoLimit);
        });
      }

      stopImportProgressTimers();
      importProgressRef.current = 100;
      setImportProgress(100);
      setImportCompleted(true);

      await new Promise((resolve) => {
        importSnapTimerRef.current = setTimeout(resolve, 400);
      });
      if (importRunTokenRef.current !== runToken) return;

      setSelectedClipId(fetchedClip.id);
      setShowAddForm(false);
      setYtUrlInput('');
      setImportingYt(false);
      setImportProgress(0);
      setImportCompleted(false);
      window.showHiToast?.('Đã thêm video YouTube vào thư viện cá nhân!', 'success');
    } catch (err) {
      if (importRunTokenRef.current !== runToken) return;
      stopImportProgressTimers();
      setImportingYt(false);
      setImportProgress(0);
      setImportCompleted(false);
      if (err?.status === 401) {
        openLoginForVideoUpload();
      }
      setImportError(err?.message || 'Không lấy được phụ đề tự động từ YouTube.');
      if (err?.code === 'VIDEO_QUOTA_EXCEEDED') {
        loadUserYoutubeVideos().then((synced) => {
          if (Number.isFinite(synced?.limit) && synced.limit >= 1) setVideoLimit(synced.limit);
          if (synced?.authenticated) setCustomClips(synced.clips);
        });
      }
    }
  };

  const handleDeletePersonalClip = async (e, clip) => {
    e.stopPropagation();
    if (!clip || deletingClipId) return;
    setDeletingClipId(clip.id);
    try {
      const next = await deleteUserYoutubeVideo(clip);
      const nextClips = Array.isArray(next?.clips) ? next.clips : [];
      const activeLimit = Number.isFinite(next?.limit) && next.limit >= 1 ? next.limit : videoLimit;
      setVideoLimit(activeLimit);
      setCustomClips(nextClips);
      setProgress(removeShadowingWatchProgress(clip.id));
      if (selectedClipId === clip.id) {
        setSelectedClipId('');
      }
      window.showHiToast?.(
        `Đã xóa video cá nhân (${nextClips.length}/${activeLimit} video đã dùng).`,
        'success'
      );
    } catch (err) {
      window.showHiToast?.(err?.message || 'Không thể xóa video cá nhân.', 'error');
    } finally {
      setDeletingClipId('');
    }
  };

  const handleImportYoutube = async (e) => {
    e.preventDefault();
    await importYoutubeByUrl(ytUrlInput);
  };

  const handleYoutubeUrlPaste = (e) => {
    const pasted = e.clipboardData?.getData('text')?.trim() || '';
    if (!pasted || !extractYoutubeVideoId(pasted) || importingYt) return;
    e.preventDefault();
    setYtUrlInput(pasted);
    void importYoutubeByUrl(pasted);
  };

  const sourceClips = useMemo(() => {
    if (sourceFilter === 'custom') {
      return allClips.filter((c) => Boolean(c.personal || c.guest || c.level === 'Custom'));
    }
    return allClips;
  }, [allClips, sourceFilter]);

  const availableChannels = useMemo(() => {
    const counts = new Map();
    for (const c of sourceClips) {
      const ch = getClipChannelName(c);
      if (!ch) continue;
      counts.set(ch, (counts.get(ch) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [sourceClips]);

  const filteredClips = useMemo(() => {
    if (channelFilter === 'all') return sourceClips;
    return sourceClips.filter((c) => getClipChannelName(c) === channelFilter);
  }, [sourceClips, channelFilter]);

  const channelGroups = useMemo(() => {
    const map = new Map();
    for (const clip of filteredClips) {
      const name = getClipChannelName(clip) || 'YouTube';
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(clip);
    }
    return Array.from(map.entries()).map(([name, groupClips]) => ({
      name,
      clips: groupClips,
    }));
  }, [filteredClips]);

  // Seed a random spotlight clip ID once clips are available (re-picks only if empty or deleted)
  useEffect(() => {
    if (!filteredClips.length) {
      if (randomHeroId) setRandomHeroId('');
      return;
    }
    if (!randomHeroId || !filteredClips.some((c) => c.id === randomHeroId)) {
      const randomIdx = Math.floor(Math.random() * filteredClips.length);
      setRandomHeroId(filteredClips[randomIdx].id);
    }
  }, [filteredClips, randomHeroId]);

  const handleShuffleHero = useCallback(() => {
    if (filteredClips.length <= 1) return;
    const candidates = filteredClips.filter((c) => c.id !== randomHeroId);
    if (!candidates.length) return;
    const next = candidates[Math.floor(Math.random() * candidates.length)];
    setRandomHeroId(next.id);
  }, [filteredClips, randomHeroId]);

  // All in-progress YouTube clips sorted by most recently watched first
  const continueWatchingClips = useMemo(() => {
    return allClips
      .map((clip) => ({ clip, info: getClipProgressInfo(clip, progress) }))
      .filter(({ info }) => info.isInProgress)
      .sort((a, b) => b.info.updatedAt - a.info.updatedAt)
      .map(({ clip }) => clip);
  }, [allClips, progress]);

  // Featured Hero selection:
  // 1) Most recent in-progress YouTube clip matching current view (resuming where user left off)
  // 2) Otherwise a random clip from the current library
  const heroSelection = useMemo(() => {
    if (!filteredClips.length) return null;
    const inProgressMatches = filteredClips
      .map((clip) => ({ clip, info: getClipProgressInfo(clip, progress) }))
      .filter(({ info }) => info.isInProgress)
      .sort((a, b) => b.info.updatedAt - a.info.updatedAt);

    if (inProgressMatches.length > 0) {
      return {
        clip: inProgressMatches[0].clip,
        info: inProgressMatches[0].info,
        isResuming: true,
      };
    }

    const picked = filteredClips.find((c) => c.id === randomHeroId) || filteredClips[0];
    return {
      clip: picked,
      info: getClipProgressInfo(picked, progress),
      isResuming: false,
    };
  }, [filteredClips, progress, randomHeroId]);

  const handleOpenClip = useCallback((clipId, mode = 'shadowing') => {
    setPracticeMode(mode);
    if (mode === 'dictation') {
      setPlaybackRate(0.9);
    }
    setSelectedClipId(clipId);
  }, []);

  const activeCue = cues[activeCueIdx] || cues[0] || null;

  const clipScores = useMemo(
    () => (selectedClip ? progress.shadowingChecked?.[selectedClip.id] || {} : {}),
    [progress, selectedClip]
  );
  const practicedCount = Object.keys(clipScores).length;
  const progressPct = cues.length > 0 ? Math.min(100, Math.round((practicedCount / cues.length) * 100)) : 0;

  const dictScores = useMemo(
    () => (selectedClip ? progress.videoDictation?.[selectedClip.id] || {} : {}),
    [progress, selectedClip]
  );
  const dictCompletedCount = useMemo(
    () => Object.values(dictScores).filter((score) => Number(score) >= 80).length,
    [dictScores]
  );
  const dictProgressPct =
    cues.length > 0 ? Math.min(100, Math.round((dictCompletedCount / cues.length) * 100)) : 0;

  const handleTogglePracticeMode = (nextMode) => {
    if (nextMode === practiceMode) return;
    sampleEndRef.current = null;
    setSamplePlaying(false);
    try {
      ytPlayerRef.current?.pauseVideo?.();
    } catch (_) {}
    setPracticeMode(nextMode);
    if (nextMode === 'dictation' && playbackRate === 1) {
      handleRateChange(0.9);
    }
  };

  const handleClosePlayer = () => {
    stopStudioAudio();
    let liveLocalTime = lastPolledTimeRef.current || 0;
    if (ytPlayerRef.current) {
      try {
        const absTime = ytPlayerRef.current.getCurrentTime?.();
        if (Number.isFinite(absTime) && selectedClip) {
          liveLocalTime = Math.max(0, absTime - Number(selectedClip.start_seconds || 0));
        }
        ytPlayerRef.current.stopVideo?.();
      } catch (_) {}
    }
    if (selectedClip?.id) {
      const totalCues = cues.length || selectedClip.cue_count || 0;
      const checkedCount = Object.keys(progress.shadowingChecked?.[selectedClip.id] || {}).length;
      const updated = saveShadowingWatchProgress(selectedClip.id, {
        cueIndex: activeCueIdx,
        totalCues,
        currentTime: liveLocalTime,
        completed: totalCues > 0 && checkedCount >= totalCues,
      });
      setProgress(updated);
    }
    setSelectedClipId('');
  };

  return (
    <div className="space-y-4">
      {/* STEP 1: Netflix-inspired Cozy Crayon Video Library (Hero Billboard + Open Channel Rails) */}
      {!selectedClip ? (
        <div className="space-y-5 sm:space-y-6">
          {/* Collapsible Add Custom YouTube Form */}
          {showAddForm && (
            <form
              onSubmit={handleImportYoutube}
              className="bg-[#FFFDF9] border-2 border-[#382E2B] rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-[3px_4px_0px_#382E2B] space-y-3"
            >

                {!isUserAuthenticated ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#FFF6DF] border-2 border-[#3D352E] rounded-xl p-3">
                    <p className="text-xs font-bold text-[#2E2823]">
                      Bạn cần đăng nhập để thêm video YouTube và lưu tối đa {videoLimit} video vào tài khoản của mình.
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={openLoginForVideoUpload}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D96B43] hover:bg-[#C85A3F] text-white text-xs font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Đăng nhập để thêm video</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="px-3 py-2 rounded-xl bg-white text-xs font-bold border-2 border-[#3D352E] cursor-pointer"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {isQuotaFull && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FDECE8] border-2 border-[#D96B43] rounded-xl p-3">
                        <div className="flex items-start gap-2 text-xs font-bold text-[#9C2F1E]">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            Tài khoản của bạn đã đạt giới hạn <strong>{videoLimit}/{videoLimit} video</strong>. Xóa bớt video cũ hoặc nâng cấp <strong>HiVocab Premium</strong> để tải không giới hạn!
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openModal('pricingModal', { defaultTier: 'premium', reason: 'youtube_limit' })}
                            className="px-3 py-1.5 rounded-xl bg-[#3D352E] text-white text-[11px] font-black hover:bg-[#2E2823] shrink-0 cursor-pointer"
                          >
                            Lên Premium ∞
                          </button>
                          <button
                            type="button"
                            onClick={() => setSourceFilter('custom')}
                            className="px-3 py-1.5 rounded-xl bg-white text-[11px] font-black text-[#B53D2A] border border-[#D96B43] hover:bg-[#FFF5F2] shrink-0 cursor-pointer"
                          >
                            Xem {usedVideoCount} video
                          </button>
                        </div>
                      </div>
                    )}

                    <label className="block space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-[#2E2823]">
                          Dán link YouTube (tự động lấy tiêu đề, phụ đề Anh &amp; dịch tiếng Việt)
                        </span>
                        <span
                          className={`text-[10.5px] font-black px-2 py-0.5 rounded-full border tabular-nums ${
                            isQuotaFull
                              ? 'bg-[#FDECE8] text-[#B53D2A] border-[#D96B43]'
                              : 'bg-[#EEF5EC] text-[#355A3B] border-[#4D6B53]/40'
                          }`}
                        >
                          {loadingCustomClips
                            ? 'Đang kiểm tra...'
                            : isPremium
                              ? `${usedVideoCount} video · ∞`
                              : `${usedVideoCount}/${videoLimit} video`}
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          autoFocus={!isQuotaFull}
                          disabled={importingYt}
                          value={ytUrlInput}
                          onChange={(e) => setYtUrlInput(e.target.value)}
                          onPaste={handleYoutubeUrlPaste}
                          placeholder={
                            isQuotaFull
                              ? `Đã đủ ${videoLimit}/${videoLimit} video — hãy xóa bớt video cũ trước khi thêm mới`
                              : 'https://www.youtube.com/watch?v=... hoặc youtu.be/...'
                          }
                          className="flex-1 px-3 py-2 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-bold focus:outline-none disabled:opacity-60"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="submit"
                            disabled={importingYt || isQuotaFull}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#4D6B53] text-white text-xs font-black border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {importingYt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                            <span className="tabular-nums">
                              {importingYt
                                ? importCompleted
                                  ? 'Hoàn tất · 100%'
                                  : `Đang nạp · ${importProgress}%`
                                : isQuotaFull
                                ? `Đã đủ ${videoLimit}/${videoLimit}`
                                : 'Thêm video'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              importRunTokenRef.current += 1;
                              stopImportProgressTimers();
                              setImportingYt(false);
                              setImportProgress(0);
                              setImportCompleted(false);
                              setShowAddForm(false);
                            }}
                            className="px-3 py-2 rounded-xl bg-white text-xs font-bold border-2 border-[#3D352E] cursor-pointer"
                          >
                            Đóng
                          </button>
                        </div>
                      </div>
                    </label>

                    {importingYt && (
                      <YoutubeImportProgress
                        progress={importProgress}
                        completed={importCompleted}
                        compact
                      />
                    )}
                  </>
                )}

                {importError && (
                  <p className="text-xs font-bold text-[#B53D2A] bg-[#FDECE8] border border-[#D96B43]/40 rounded-xl px-3 py-2">
                    {importError}
                  </p>
                )}
              </form>
            )}

          {/* Featured Hero Video Billboard (Resumes in-progress YouTube clip or picks random spotlight) */}
          {heroSelection?.clip && (
            <ShadowingHeroBillboard
              clip={heroSelection.clip}
              channelName={getClipChannelName(heroSelection.clip)}
              isResuming={heroSelection.isResuming}
              progressInfo={heroSelection.info}
              canShuffle={!heroSelection.isResuming && filteredClips.length > 1}
              onPlayShadowing={(id) => handleOpenClip(id, 'shadowing')}
              onPlayDictation={(id) => handleOpenClip(id, 'dictation')}
              onShuffle={handleShuffleHero}
            />
          )}

          {/* Scrollable Category & Channel Filter Strip */}
          <ChannelFilterStrip
            sourceFilter={sourceFilter}
            onSelectSource={(srcKey) => {
              setSourceFilter(srcKey);
              setChannelFilter('all');
            }}
            allClipsCount={allClips.length}
            isPremium={isPremium}
            usedVideoCount={usedVideoCount}
            videoLimit={videoLimit}
            channelFilter={channelFilter}
            onSelectChannel={setChannelFilter}
            availableChannels={availableChannels}
          />

          {/* Horizontal Netflix-style Channel Swimlane Rows */}
          {filteredClips.length === 0 ? (
            <div className="bg-[#FFFDF9] border-2 border-dashed border-[#382E2B]/40 rounded-3xl p-8 text-center space-y-2.5">
              <Video className="w-8 h-8 text-[#4D6B53]/60 mx-auto" />
              <p className="text-sm font-black text-[#382E2B]">
                {sourceFilter === 'custom'
                  ? 'Bạn chưa thêm video YouTube cá nhân nào'
                  : 'Không có video nào ở mục này'}
              </p>
              <p className="text-xs font-semibold text-[#6E6259] max-w-md mx-auto">
                {sourceFilter === 'custom'
                  ? `Mỗi tài khoản được thêm tối đa ${videoLimit} video YouTube có phụ đề tiếng Anh để luyện Shadowing & Dictation.`
                  : 'Hãy chuyển sang mục Tất cả hoặc thêm video YouTube của riêng bạn.'}
              </p>
              {sourceFilter === 'custom' && (
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D95D39] hover:bg-[#BF4D2C] text-white text-xs font-black border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm video YouTube đầu tiên</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {sourceFilter === 'all' && channelFilter === 'all' && continueWatchingClips.length > 1 && (
                <ChannelVideoRow
                  key="__continue_watching__"
                  channelName="Tiếp tục luyện tập"
                  variant="resume"
                  clips={continueWatchingClips}
                  progress={progress}
                  deletingClipId={deletingClipId}
                  onSelectClip={(id) => handleOpenClip(id, 'shadowing')}
                  onDeleteClip={handleDeletePersonalClip}
                />
              )}
              {channelGroups.map((group) => (
                <ChannelVideoRow
                  key={group.name}
                  channelName={group.name}
                  clips={group.clips}
                  progress={progress}
                  deletingClipId={deletingClipId}
                  onSelectClip={(id) => handleOpenClip(id, 'shadowing')}
                  onDeleteClip={handleDeletePersonalClip}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* STEP 2: Full-width Shadowing / Independent Dictation Workspace (Left MainSidebar hidden) */
        <div className="space-y-3">
          {/* Compact Top Bar: Library Return + Title + Top-Right Shadowing/Dictation Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl px-3 py-2 shadow-[2px_2px_0px_#3D352E]">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={handleClosePlayer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F4E3B4] text-[#2E2823] text-xs font-black border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] cursor-pointer shrink-0 active:translate-y-0.5 transition-all"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Thư viện Video</span>
              </button>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-black text-[#2E2823] truncate">
                  {selectedClip.title}
                </h2>
                {practiceMode === 'dictation' ? (
                  <p className="text-[11px] font-bold text-[#786F66] tabular-nums">
                    Đã hoàn thành {dictCompletedCount}/{cues.length} câu
                  </p>
                ) : selectedClip.genre ? (
                  <p className="hidden md:block text-[11px] font-bold text-[#786F66] truncate">
                    {selectedClip.genre}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Top-Right Shadowing <-> Dictation Toggle Switch (Nút gạt) */}
            <div
              role="tablist"
              aria-label="Chuyển đổi giữa Shadowing và Dictation"
              className="inline-flex items-center p-1 rounded-full bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={practiceMode === 'shadowing'}
                onClick={() => handleTogglePracticeMode('shadowing')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                  practiceMode === 'shadowing'
                    ? 'bg-[#4D6B53] text-white border border-[#3D352E] shadow-[0_1.5px_0px_#3D352E]'
                    : 'text-[#554D42] hover:text-[#2E2823] border border-transparent'
                }`}
              >
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>Shadowing</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={practiceMode === 'dictation'}
                onClick={() => handleTogglePracticeMode('dictation')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                  practiceMode === 'dictation'
                    ? 'bg-[#4D6B53] text-white border border-[#3D352E] shadow-[0_1.5px_0px_#3D352E]'
                    : 'text-[#554D42] hover:text-[#2E2823] border border-transparent'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5 shrink-0" />
                <span>Dictation</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* LEFT COLUMN: Persistent YouTube Player (wide in Shadowing, compact in Dictation with Progress underneath) */}
          <div
            className={
              practiceMode === 'dictation'
                ? 'lg:col-span-5 xl:col-span-5 space-y-3'
                : 'lg:col-span-7 xl:col-span-8'
            }
          >
            <div className="bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl sm:rounded-3xl overflow-hidden shadow-[3px_3px_0px_#3D352E]">
              {/* Shadowing-only Top Taskbar Above Video */}
              {practiceMode === 'shadowing' && (
                <div className="px-2.5 sm:px-3 py-1.5 bg-[#FAF5EB] border-b-2 border-[#3D352E] flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
                  {/* Cue Meta + Prev / Play / Next */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-lg bg-white border border-[#3D352E]/40 text-[11px] font-black text-[#2E2823] whitespace-nowrap">
                      {activeCueIdx + 1}/{cues.length}
                      {activeCue ? ` · ${formatCueTime(activeCue.start)}` : ''}
                    </span>
                    {activeCue?.speaker && (
                      <span className="hidden xl:inline text-[11px] font-black text-[#4D6B53] truncate max-w-[96px]">
                        {activeCue.speaker}
                      </span>
                    )}

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={activeCueIdx <= 0}
                        onClick={() => seekToCue(activeCueIdx - 1, true)}
                        title="Câu trước"
                        aria-label="Câu trước"
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-[#3D352E] text-[#2E2823] hover:bg-[#F4E3B4] disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => seekToCue(activeCueIdx, true)}
                        title="Phát câu hiện tại trên video"
                        className="inline-flex items-center gap-1 px-2 h-7 rounded-lg bg-[#F4E3B4] hover:bg-[#edd79d] text-[#3D352E] text-[11px] font-black border border-[#3D352E] cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Phát</span>
                      </button>
                      <button
                        type="button"
                        disabled={activeCueIdx >= cues.length - 1}
                        onClick={() => seekToCue(activeCueIdx + 1, true)}
                        title="Câu sau"
                        aria-label="Câu sau"
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-[#3D352E] text-[#2E2823] hover:bg-[#F4E3B4] disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Playback Speed + Loop + Subtitle + Translation */}
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-lg border border-[#3D352E]/40">
                      {[0.75, 1, 1.25].map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handleRateChange(rate)}
                          title={`Tốc độ ${rate}x`}
                          className={`px-1.5 h-6 rounded-md text-[10px] font-black cursor-pointer whitespace-nowrap ${
                            playbackRate === rate
                              ? 'bg-[#2E2823] text-white'
                              : 'text-[#554D42] hover:bg-[#FAF5EB]'
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setLoopActiveCue((v) => !v)}
                      title={loopActiveCue ? 'Tắt lặp câu' : 'Bật lặp lại câu hiện tại'}
                      className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-all whitespace-nowrap ${
                        loopActiveCue
                          ? 'bg-[#D96B43] text-white border-[#3D352E]'
                          : 'bg-white text-[#3D352E] border-[#3D352E] hover:bg-[#FAF5EB]'
                      }`}
                    >
                      <Repeat className="w-3 h-3 shrink-0" />
                      <span>{loopActiveCue ? 'Đang lặp' : 'Lặp'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowSubtitle((v) => !v)}
                      title={showSubtitle ? 'Ẩn lời thoại tiếng Anh' : 'Hiện lời thoại tiếng Anh'}
                      className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-extrabold border border-[#3D352E] cursor-pointer whitespace-nowrap ${
                        showSubtitle ? 'bg-[#EEF5EC] text-[#355A3B]' : 'bg-white text-[#786F66]'
                      }`}
                    >
                      {showSubtitle ? <Eye className="w-3 h-3 shrink-0" /> : <EyeOff className="w-3 h-3 shrink-0" />}
                      <span>Thoại</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowTranslation((v) => !v)}
                      title={showTranslation ? 'Ẩn dịch tiếng Việt' : 'Hiện dịch tiếng Việt'}
                      className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-extrabold border border-[#3D352E] cursor-pointer whitespace-nowrap ${
                        showTranslation ? 'bg-[#EEF5EC] text-[#355A3B]' : 'bg-white text-[#786F66]'
                      }`}
                    >
                      <Languages className="w-3 h-3 shrink-0" />
                      <span>Dịch VI</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Video Player Frame (persistent DOM node across Shadowing <-> Dictation toggle) */}
              <div className="w-full bg-[#1E1B17]">
                <div
                  className={`aspect-video w-full mx-auto relative ${
                    practiceMode === 'dictation'
                      ? 'max-h-[300px] xl:max-h-[340px]'
                      : 'max-h-[360px] xl:max-h-[385px]'
                  }`}
                >
                  <div ref={playerContainerRef} className="w-full h-full" />
                  {ytError && (
                    <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#1E1B17]/90 text-white text-xs sm:text-sm font-bold text-center">
                      {ytError}
                    </div>
                  )}
                </div>
              </div>

              {practiceMode === 'dictation' ? (
                /* Dictation Left Video Footer: Phát câu này + Timestamp + Auto-Stop Pill */
                <VideoDictationLeftFooter
                  activeCue={activeCue}
                  isPlayingCue={samplePlaying}
                  playbackRate={playbackRate}
                  autoStopAtCueEnd={dictAutoStop}
                  onPlayCurrentCue={() => handlePlayDictationCue(activeCueIdx, true)}
                  onToggleAutoStop={() => setDictAutoStop((v) => !v)}
                />
              ) : (
                <>
                  {/* Shadowing Active Subtitle Strip Below Video */}
                  <div className="px-3 py-2 sm:px-4 bg-[#FAF5EB] border-t-2 border-[#3D352E]">
                    {loadingCues ? (
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4D6B53]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang tải phụ đề Anh – Việt...</span>
                      </p>
                    ) : cuesLoadError ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#B53D2A]">
                        <span>{cuesLoadError}</span>
                        <button
                          type="button"
                          onClick={() => setCuesLoadNonce((n) => n + 1)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#3D352E] text-[11px] font-black text-[#2E2823] hover:bg-[#F4E3B4] cursor-pointer"
                        >
                          Thử tải lại
                        </button>
                      </div>
                    ) : !showSubtitle ? (
                      <p className="text-xs font-bold italic text-[#786F66]">
                        Phụ đề đang ẩn để luyện nghe chủ động. Bấm &ldquo;Thoại&rdquo; trên thanh tác vụ khi cần đối chiếu.
                      </p>
                    ) : activeCue ? (
                      <div className="space-y-0.5">
                        <p className="text-xs sm:text-sm font-black text-[#2E2823] leading-snug">
                          {activeCue.text}
                        </p>
                        {showTranslation && activeCue.vietnamese_translation && (
                          <p className="text-[11px] sm:text-xs font-semibold text-[#4D6B53] leading-snug">
                            {activeCue.vietnamese_translation}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-[#786F66]">Chưa có lời thoại cho video này.</p>
                    )}
                  </div>

                  {/* Shadowing Voice Recorder Directly Below Subtitle */}
                  <div className="px-3 py-2.5 sm:px-4 sm:py-3 bg-[#fffcf7] border-t border-[#E8DEC8]">
                    {activeCue ? (
                      <StudioVoiceRecorder
                        expectedText={activeCue.text}
                        voice={voice}
                        compact
                        showSampleButton
                        onPlaySample={handleToggleCueVideoSample}
                        externalSamplePlaying={samplePlaying}
                        onOpenSetup={onOpenSetup}
                        onScored={(data) => {
                          const rounded = Math.round(data.score);
                          const updated = saveShadowingCueScore(selectedClip.id, activeCueIdx, rounded);
                          setProgress({ ...updated });
                          const cueXp = calculateStudioScoreXp('shadowing', rounded);
                          const todayKey = getVietnamDateKey();
                          if (cueXp > 0) {
                            void awardActivityXp({
                              source: XP_SOURCES.STUDIO_SHADOWING,
                              amount: cueXp,
                              sourceRef: `${selectedClip.id}:cue:${activeCueIdx}:${todayKey}`,
                              meta: { clipId: selectedClip.id, cueIdx: activeCueIdx, score: rounded },
                            });
                          }
                          const clipMap = updated.shadowingChecked?.[selectedClip.id] || {};
                          const passedCount = Object.values(clipMap).filter((v) => Number(v) >= 60).length;
                          const totalCues = Array.isArray(cues) ? cues.length : 0;
                          if (totalCues >= 3 && passedCount >= Math.ceil(totalCues * 0.7)) {
                            void awardActivityXp({
                              source: XP_SOURCES.STUDIO_SHADOWING,
                              amount: 40,
                              sourceRef: `${selectedClip.id}:complete:${todayKey}`,
                              meta: { clipId: selectedClip.id, passedCount, totalCues },
                            });
                          }
                        }}
                      />
                    ) : null}
                  </div>
                </>
              )}
            </div>

            {/* Dictation Progress Bar Pushed Below Video (matches screenshot) */}
            {practiceMode === 'dictation' && (
              <VideoDictationProgressCard
                completedCount={dictCompletedCount}
                totalCues={cues.length}
                progressPct={dictProgressPct}
              />
            )}
          </div>

          {/* RIGHT COLUMN: Expanded Independent Dictation Panel OR Shadowing Transcript Sidebar */}
          {practiceMode === 'dictation' ? (
            <div className="lg:col-span-7 xl:col-span-7 min-w-0">
              <VideoDictationWorkspace
                clip={selectedClip}
                cues={cues}
                activeCueIdx={activeCueIdx}
                loadingCues={loadingCues}
                cuesLoadError={cuesLoadError}
                onRetryLoadCues={() => setCuesLoadNonce((n) => n + 1)}
                voice={voice}
                playbackRate={playbackRate}
                isPlayingCue={samplePlaying}
                dictationScores={dictScores}
                onPlayCurrentCue={() => handlePlayDictationCue(activeCueIdx, true)}
                onReplayCue={() => handlePlayDictationCue(activeCueIdx, false)}
                onSelectCue={(idx, autoPlay) => {
                  if (autoPlay) {
                    handlePlayDictationCue(idx, false);
                  } else {
                    seekToCue(idx, false);
                  }
                }}
                onRateChange={handleRateChange}
                onScoreSaved={(cueIdx, score) => {
                  if (!selectedClip?.id) return;
                  const updated = saveVideoDictationCueScore(selectedClip.id, cueIdx, score);
                  setProgress({ ...updated });
                }}
              />
            </div>
          ) : (
            <aside className="lg:col-span-5 xl:col-span-4 space-y-3 lg:sticky lg:top-4">
              {/* Compact Progress Card */}
              <div className="bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl sm:rounded-3xl p-3.5 shadow-[2.5px_2.5px_0px_#3D352E] space-y-1.5">
                <div className="flex items-center justify-between text-[11px] sm:text-xs font-extrabold">
                  <span className="text-[#786F66]">Tiến độ đã chấm phát âm</span>
                  <span className="text-[#4D6B53]">
                    {practicedCount}/{cues.length} câu ({progressPct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#FAF5EB] border border-[#3D352E]/40 overflow-hidden">
                  <div
                    className="h-full bg-[#4D6B53] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Mobile Toggle Button for Transcript List */}
              <button
                type="button"
                onClick={() => setMobileCuesOpen((v) => !v)}
                className="lg:hidden w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-[#fffcf7] border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] text-xs font-black text-[#2E2823] cursor-pointer"
              >
                <span>Danh sách lời thoại ({cues.length} câu)</span>
                <span className="inline-flex items-center gap-1 text-[#4D6B53]">
                  <span>{mobileCuesOpen ? 'Thu gọn' : 'Mở xem'}</span>
                  {mobileCuesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>

              {/* Synchronized Scrollable Cue List Beside Video */}
              <div
                className={`bg-[#fffcf7] border-2 border-[#3D352E] rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-[2.5px_2.5px_0px_#3D352E] space-y-2.5 ${
                  mobileCuesOpen ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] sm:text-xs font-black text-[#786F66]">
                  <span>DANH SÁCH CÂU THOẠI ({cues.length})</span>
                  <span className="hidden sm:inline">Bấm câu để nhảy video</span>
                </div>
                <div
                  ref={cueListRef}
                  className="relative max-h-[420px] lg:max-h-[min(540px,calc(100vh-220px))] xl:max-h-[min(620px,calc(100vh-210px))] overflow-y-auto space-y-2 pr-1 pb-32"
                >
                  {loadingCues && cues.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-[#4D6B53]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tải danh sách câu thoại...</span>
                    </div>
                  ) : cuesLoadError && cues.length === 0 ? (
                    <div className="p-3 rounded-xl bg-[#FDECE8] border border-[#D96B43] text-xs font-bold text-[#B53D2A] space-y-2">
                      <p>{cuesLoadError}</p>
                      <button
                        type="button"
                        onClick={() => setCuesLoadNonce((n) => n + 1)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#3D352E] text-[#2E2823] font-black cursor-pointer"
                      >
                        Tải lại phụ đề
                      </button>
                    </div>
                  ) : cues.map((cue, idx) => {
                    const isActive = idx === activeCueIdx;
                    const cueScore = clipScores[String(idx)];
                    return (
                      <button
                        key={idx}
                        ref={isActive ? activeCueItemRef : null}
                        type="button"
                        onClick={() => seekToCue(idx, true)}
                        className={`w-full text-left rounded-2xl p-3 border-2 transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#EEF5EC] border-[#3D352E] shadow-[2px_2px_0px_#3D352E]'
                            : 'bg-white border-[#E8DEC8] hover:border-[#3D352E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#786F66] mb-1">
                          <span>
                            #{idx + 1} · {formatCueTime(cue.start)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {typeof cueScore === 'number' && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-[#E8F4E5] text-[#355A3B] border border-[#4D6B53]/30">
                                {cueScore}%
                              </span>
                            )}
                            <span>{cue.speaker || 'Speaker'}</span>
                          </div>
                        </div>
                        {showSubtitle ? (
                          <>
                            <p className="text-xs sm:text-sm font-bold text-[#2E2823] leading-snug">
                              {cue.text}
                            </p>
                            {showTranslation && cue.vietnamese_translation && (
                              <p className="text-xs font-semibold text-[#786F66] mt-0.5">
                                {cue.vietnamese_translation}
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="text-xs italic text-[#786F66]">[Đang ẩn lời thoại — bấm "Hiện lời thoại" để xem]</p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>
          )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ShadowingTab;
