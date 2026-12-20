// src/hooks/useBattleFeel.js
// Accessibility & graphics/audio preference hook for Vocab Battle.
// Combat choreography (shake, hit-stop, VFX, flashes) runs directly inside BattleArena3DCanvas / BvnBattleCanvas
// at 60fps without triggering React re-renders.
import { useCallback, useEffect, useRef, useState } from 'react';
import { getArenaAudioVolume, setArenaAudioVolume } from '../services/sound.js';

const STORAGE_KEY = 'hi_arena_feel_v1';
const EMPTY_ARRAY = Object.freeze([]);

const VALID_QUALITIES = new Set(['auto', 'high', 'medium', 'low']);

function readInitialSettings() {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        reduceShake: Boolean(parsed.reduceShake),
        reduceFlash: Boolean(parsed.reduceFlash),
        graphicsMode: parsed.graphicsMode === '2d' ? '2d' : '3d',
        graphicsQuality: VALID_QUALITIES.has(parsed.graphicsQuality) ? parsed.graphicsQuality : 'auto',
        hapticsEnabled: parsed.hapticsEnabled !== false,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? Math.max(0, Math.min(1, parsed.sfxVolume))
            : getArenaAudioVolume(),
      };
    }
  } catch (_) {}
  return {
    reduceShake: Boolean(prefersReduced),
    reduceFlash: Boolean(prefersReduced),
    graphicsMode: '3d',
    graphicsQuality: 'auto',
    hapticsEnabled: true,
    sfxVolume: getArenaAudioVolume(),
  };
}

export function useBattleFeel() {
  const [settings, setSettings] = useState(readInitialSettings);
  const stageRef = useRef(null);

  useEffect(() => {
    try {
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {}
    setArenaAudioVolume(settings.sfxVolume);
  }, [settings]);

  const setReduceShake = useCallback((val) => {
    setSettings((prev) => ({ ...prev, reduceShake: Boolean(val) }));
  }, []);

  const setReduceFlash = useCallback((val) => {
    setSettings((prev) => ({ ...prev, reduceFlash: Boolean(val) }));
  }, []);

  const setGraphicsMode = useCallback((mode) => {
    setSettings((prev) => ({ ...prev, graphicsMode: mode === '2d' ? '2d' : '3d' }));
  }, []);

  const setGraphicsQuality = useCallback((quality) => {
    const clean = VALID_QUALITIES.has(quality) ? quality : 'auto';
    setSettings((prev) => ({ ...prev, graphicsQuality: clean, graphicsMode: '3d' }));
  }, []);

  const setHapticsEnabled = useCallback((enabled) => {
    setSettings((prev) => ({ ...prev, hapticsEnabled: Boolean(enabled) }));
  }, []);

  const setSfxVolume = useCallback((vol) => {
    const clamped = Math.max(0, Math.min(1, Number(vol) || 0));
    setSettings((prev) => ({ ...prev, sfxVolume: clamped }));
  }, []);

  const triggerHaptic = useCallback(
    (pattern = 14) => {
      if (!settings.hapticsEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
        return;
      }
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    },
    [settings.hapticsEnabled]
  );

  const triggerCombatEvent = useCallback(() => {}, []);
  const resetCombatVisuals = useCallback(() => {}, []);

  return {
    stageRef,
    p1Anim: 'idle',
    p2Anim: 'idle',
    projectile: null,
    particles: EMPTY_ARRAY,
    callout: null,
    isHitStopped: false,
    reduceShake: settings.reduceShake,
    reduceFlash: settings.reduceFlash,
    graphicsMode: settings.graphicsMode || '3d',
    graphicsQuality: settings.graphicsQuality || 'auto',
    hapticsEnabled: settings.hapticsEnabled !== false,
    sfxVolume: settings.sfxVolume,
    setReduceShake,
    setReduceFlash,
    setGraphicsMode,
    setGraphicsQuality,
    setHapticsEnabled,
    setSfxVolume,
    triggerHaptic,
    triggerCombatEvent,
    resetCombatVisuals,
  };
}

export default useBattleFeel;
