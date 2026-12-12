// src/services/audioService.js
// 100% Pure ES Module Audio Engine for Sound Effects & Multi-Layer English Pronunciation
// Replaces soundEngine.js completely with full iOS/Safari silent mode unlock and multi-layer fallback.

const SOUND_PATHS = {
  correct: [
    '/data/sound/correct.mp3',
    '/data/sound/correct%20sound.mp3',
    '/data/sound/correct sound.mp3',
  ],
  incorrect: [
    '/data/sound/incorrect.mp3',
    '/data/sound/incorrect%20sound.mp3',
    '/data/sound/incorrect sound.mp3',
  ],
  complete: [
    '/data/sound/complete.mp3',
    '/data/sound/complete%20session%20study.mp3',
    '/data/sound/complete session study.mp3',
  ],
};

const TYPING_SOUND_PATHS = {
  keys: [
    '/data/sound/mech-key-1.wav',
    '/data/sound/mech-key-2.wav',
    '/data/sound/mech-key-3.wav',
  ],
  space: '/data/sound/mech-space.wav',
  backspace: '/data/sound/mech-backspace.wav',
};

// ─── Web Audio API Fallback Tone Synthesizer ─────────────────────────────────
function playWebAudioTone(type) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    if (type === 'correct') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.1); // A5
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'incorrect') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(261.63, now); // C4
      osc.frequency.setValueAtTime(196, now + 0.1); // G3
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  } catch (_) {}
}

// ─── HiSound (Hiệu ứng trả lời đúng / sai / hoàn thành) ────────────────────────
class SoundEngine {
  constructor() {
    this._isMuted = false;
    this._audioPool = {
      correct: [],
      incorrect: [],
      complete: null,
    };
    this._correctIdx = 0;
    this._incorrectIdx = 0;
    this._sfxCtx = null;
    this._typingRawBytes = new Map();
    this._typingBuffers = new Map();
    this._typingLoadPromise = null;
    this._typingFallbackPool = new Map();
    this._lastTypingKeyIdx = -1;

    if (typeof window !== 'undefined') {
      try {
        this._isMuted = localStorage.getItem('hivocab_sound_muted') === 'true';
      } catch (_) {}
      this._initPool();
    }
  }

  _createAudio(srcList, volume = 0.85) {
    if (typeof Audio === 'undefined') return null;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = volume;
    audio.src = srcList[0];
    let attempt = 0;
    audio.onerror = () => {
      attempt++;
      if (attempt < srcList.length) {
        audio.src = srcList[attempt];
        audio.load();
      }
    };
    return audio;
  }

  _initPool() {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    try {
      if (this._audioPool.correct.length === 0) {
        for (let i = 0; i < 3; i++) {
          const c = this._createAudio(SOUND_PATHS.correct, 0.9);
          const ic = this._createAudio(SOUND_PATHS.incorrect, 0.85);
          if (c) this._audioPool.correct.push(c);
          if (ic) this._audioPool.incorrect.push(ic);
        }
      }
      if (!this._audioPool.complete) {
        this._audioPool.complete = this._createAudio(SOUND_PATHS.complete, 1.0);
      }
    } catch (e) {
      console.warn('[SoundEngine] Init pool error:', e);
    }
  }

  playSound(type) {
    if (this._isMuted) return;
    try {
      if (type === 'correct') {
        if (this._audioPool.correct.length === 0) this._initPool();
        const audio = this._audioPool.correct[this._correctIdx % (this._audioPool.correct.length || 1)];
        this._correctIdx++;
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => {
            playWebAudioTone('correct');
          });
        }
      } else if (type === 'incorrect') {
        if (this._audioPool.incorrect.length === 0) this._initPool();
        const audio = this._audioPool.incorrect[this._incorrectIdx % (this._audioPool.incorrect.length || 1)];
        this._incorrectIdx++;
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => {
            playWebAudioTone('incorrect');
          });
        }
      } else if (type === 'complete') {
        if (!this._audioPool.complete) this._initPool();
        const audio = this._audioPool.complete;
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
        }
      }
    } catch (_) {}
  }

  playCorrect() {
    this.playSound('correct');
  }

  playIncorrect() {
    this.playSound('incorrect');
  }

  playComplete() {
    this.playSound('complete');
  }

  _ensureSfxContext() {
    if (typeof window === 'undefined') return null;
    try {
      if (!this._sfxCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this._sfxCtx = new AudioCtx();
      }
      if (this._sfxCtx.state === 'suspended') {
        this._sfxCtx.resume().catch(() => {});
      }
      return this._sfxCtx;
    } catch (_) {
      return null;
    }
  }

  /**
   * Preload real recorded mechanical keyboard MP3 samples (~12 KB total)
   * and decode them into Web Audio AudioBuffers for 0ms polyphonic playback.
   */
  preloadTypingSounds() {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return Promise.resolve();
    }
    if (this._typingLoadPromise) {
      // Decode any already-fetched bytes if AudioContext became available later
      this._decodeFetchedTypingBytes();
      return this._typingLoadPromise;
    }

    const allUrls = [
      ...TYPING_SOUND_PATHS.keys,
      TYPING_SOUND_PATHS.space,
      TYPING_SOUND_PATHS.backspace,
    ];

    this._typingLoadPromise = Promise.all(
      allUrls.map(async (url) => {
        try {
          if (!this._typingRawBytes.has(url)) {
            const res = await fetch(url);
            if (!res.ok) return;
            const buf = await res.arrayBuffer();
            this._typingRawBytes.set(url, buf);
          }
          await this._decodeSingleTypingUrl(url);
        } catch (_) {}
      })
    );
    return this._typingLoadPromise;
  }

  async _decodeSingleTypingUrl(url) {
    if (this._typingBuffers.has(url)) return;
    const raw = this._typingRawBytes.get(url);
    const ctx = this._ensureSfxContext();
    if (!raw || !ctx || typeof ctx.decodeAudioData !== 'function') return;
    try {
      // Pass a slice copy because decodeAudioData detaches its input ArrayBuffer
      const decoded = await ctx.decodeAudioData(raw.slice(0));
      this._typingBuffers.set(url, decoded);
    } catch (_) {}
  }

  _decodeFetchedTypingBytes() {
    if (!this._typingRawBytes.size) return;
    for (const url of this._typingRawBytes.keys()) {
      if (!this._typingBuffers.has(url)) {
        this._decodeSingleTypingUrl(url);
      }
    }
  }

  _playHtmlFallbackKey(url, volume = 0.6) {
    if (typeof Audio === 'undefined') return;
    try {
      let pool = this._typingFallbackPool.get(url);
      if (!pool) {
        pool = [];
        this._typingFallbackPool.set(url, pool);
      }
      let audio = pool.find((a) => a.paused || a.ended);
      if (!audio) {
        if (pool.length < 4) {
          audio = new Audio(url);
          audio.preload = 'auto';
          pool.push(audio);
        } else {
          audio = pool[0];
        }
      }
      audio.volume = volume;
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } catch (_) {}
  }

  _pickTypingSample(kind) {
    if (kind === 'backspace') {
      return { url: TYPING_SOUND_PATHS.backspace, gain: 0.7, rate: 0.98 + Math.random() * 0.04 };
    }
    if (kind === 'space' || kind === 'wordComplete') {
      return { url: TYPING_SOUND_PATHS.space, gain: 0.8, rate: 0.98 + Math.random() * 0.04 };
    }
    if (kind === 'hint') {
      return { url: TYPING_SOUND_PATHS.keys[1], gain: 0.6, rate: 1.08 };
    }
    const keys = TYPING_SOUND_PATHS.keys;
    let idx = Math.floor(Math.random() * keys.length);
    if (keys.length > 1 && idx === this._lastTypingKeyIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (keys.length - 1))) % keys.length;
    }
    this._lastTypingKeyIdx = idx;
    return {
      url: keys[idx],
      gain: 0.74,
      rate: 0.96 + Math.random() * 0.08,
    };
  }

  /**
   * Real mechanical keyboard typing SFX powered by pre-decoded Web Audio API buffers
   * (with polyphonic zero-cutoff playback + HTMLAudio fallback).
   * kind: 'char' | 'wordComplete' | 'space' | 'backspace' | 'hint'
   */
  playKeyType(kind = 'char') {
    if (this._isMuted) return;
    const ctx = this._ensureSfxContext();
    this.preloadTypingSounds();

    const { url, gain, rate } = this._pickTypingSample(kind);
    const buffer = this._typingBuffers.get(url);

    if (ctx && buffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.setValueAtTime(rate, ctx.currentTime);
        const g = ctx.createGain();
        g.gain.setValueAtTime(gain, ctx.currentTime);
        src.connect(g);
        g.connect(ctx.destination);
        src.start(0);
        return;
      } catch (_) {}
    }

    this._playHtmlFallbackKey(url, Math.min(1, gain));
  }

  isMuted() {
    return this._isMuted;
  }

  setMuted(muted) {
    this._isMuted = Boolean(muted);
    try {
      localStorage.setItem('hivocab_sound_muted', String(this._isMuted));
    } catch (_) {}
  }

  toggleMute() {
    this.setMuted(!this._isMuted);
    return this._isMuted;
  }
}

export const HiSound = new SoundEngine();

// ─── HiAudio (Phát âm từ vựng đa tầng cho Web & iOS) ──────────────────────────
const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class AudioEngine {
  constructor() {
    this._activeAudio = null;
    this._activeUtterance = null;
    this._dictAudioCache = new Map();
    this._unlocked = false;

    if (typeof window !== 'undefined') {
      ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'keydown'].forEach((evt) => {
        window.addEventListener(evt, () => this.unlock(), { once: true, passive: true });
      });

      if (window.speechSynthesis) {
        try {
          window.speechSynthesis.addEventListener('voiceschanged', () => {
            window.speechSynthesis.getVoices();
          });
        } catch (_) {}
      }
    }
  }

  _getAudio() {
    if (!this._activeAudio && typeof Audio !== 'undefined') {
      this._activeAudio = new Audio();
      this._activeAudio.preload = 'auto';
    }
    return this._activeAudio;
  }

  unlock() {
    if (this._unlocked) return;
    this._unlocked = true;

    // 1. Unlock HTML5 Audio Channel trên iOS
    try {
      const audio = this._getAudio();
      if (audio) {
        audio.src = SILENT_WAV;
        audio.play().then(() => {
          audio.pause();
          audio.currentTime = 0;
        }).catch(() => {});
      }
    } catch (_) {}

    // 2. Unlock Web Speech API
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.getVoices();
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        const silentUtter = new SpeechSynthesisUtterance('');
        window.speechSynthesis.speak(silentUtter);
      }
    } catch (_) {}
  }

  stop() {
    if (this._activeAudio) {
      try {
        this._activeAudio.pause();
        this._activeAudio.currentTime = 0;
      } catch (_) {}
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
        }
      } catch (_) {}
      this._activeUtterance = null;
      window._activeUtterance = null;
    }
  }

  _sanitizeWordForSpeech(text) {
    if (!text || typeof text !== 'string') return '';
    return text
      .replace(/\(.*?\)/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/\/.*?\//g, '')
      .replace(/['"`]/g, '')
      .replace(/\.{2,}/g, ' ')
      .replace(/[/_]/g, ' ')
      .replace(/[-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  _speakWithSpeechSynthesis(text, rate = 0.9, lang = 'en-US') {
    if (typeof window === 'undefined' || !window.speechSynthesis) return false;
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      const utter = new SpeechSynthesisUtterance(text);
      this._activeUtterance = utter;
      if (typeof window !== 'undefined') {
        window._activeUtterance = utter;
      }
      const targetLang = lang === 'en-GB' || lang === 'uk' ? 'en-GB' : 'en-US';
      utter.lang = targetLang;
      utter.rate = Math.max(0.4, Math.min(1.5, Number(rate) || 0.9));
      utter.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices() || [];
      const preferred =
        voices.find(
          (v) =>
            (v.lang === targetLang || v.lang.startsWith(targetLang.slice(0, 2))) &&
            (v.name.includes('Google') || v.name.includes('Natural') || !v.localService)
        ) ||
        voices.find((v) => v.lang === targetLang) ||
        voices.find((v) => v.lang.startsWith('en'));

      if (preferred) utter.voice = preferred;

      utter.onend = () => {
        this._activeUtterance = null;
        if (typeof window !== 'undefined' && window._activeUtterance === utter) {
          window._activeUtterance = null;
        }
      };
      utter.onerror = () => {
        this._activeUtterance = null;
        if (typeof window !== 'undefined' && window._activeUtterance === utter) {
          window._activeUtterance = null;
        }
      };

      window.speechSynthesis.speak(utter);
      return true;
    } catch (err) {
      console.warn('[AudioEngine] SpeechSynthesis error:', err);
      return false;
    }
  }

  playWord(word, rate = 0.9, lang = 'en') {
    if (!word || typeof word !== 'string') return false;
    const cleanWord = this._sanitizeWordForSpeech(word);
    if (!cleanWord) return false;

    this.stop();

    const safeRate = Math.max(0.4, Math.min(2.0, Number(rate) || 0.9));
    const key = cleanWord.toLowerCase();

    // 1. Tầng 1: HTML5 Audio stream (Google TTS MP3 proxy)
    const cachedUrl = this._dictAudioCache.get(key);
    const audioUrl =
      cachedUrl ||
      `/api/tts?text=${encodeURIComponent(cleanWord)}&tl=${encodeURIComponent(lang || 'en')}`;

    try {
      const audio = this._getAudio();
      if (audio) {
        audio.defaultPlaybackRate = safeRate;
        audio.src = audioUrl;
        audio.playbackRate = safeRate;
        // iOS Safari resets playbackRate to 1.0 when src changes until metadata/play fires
        const enforceRate = () => {
          try {
            if (audio.playbackRate !== safeRate) audio.playbackRate = safeRate;
          } catch (_) {}
        };
        audio.onloadedmetadata = enforceRate;
        audio.onplaying = enforceRate;

        audio.onerror = () => {
          this._speakWithSpeechSynthesis(cleanWord, safeRate, lang);
        };

        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            if (err.name === 'AbortError') return;
            this._speakWithSpeechSynthesis(cleanWord, safeRate, lang);
          });
        }
        return true;
      }
    } catch (_) {}

    // 2. Tầng 2: Web Speech API Fallback
    return this._speakWithSpeechSynthesis(cleanWord, safeRate, lang);
  }
}

export const HiAudio = new AudioEngine();

export function playWordAudio(word, rate = 0.9, lang = 'en') {
  return HiAudio.playWord(word, rate, lang);
}

// Expose globals for backward-compatibility
if (typeof window !== 'undefined') {
  window.HiSound = HiSound;
  window.HiAudio = HiAudio;
  window.playWordAudio = playWordAudio;
}

export default { HiSound, HiAudio, playWordAudio };
