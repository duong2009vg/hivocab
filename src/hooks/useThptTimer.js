// src/hooks/useThptTimer.js
// Đếm ngược thời gian thi với pause/resume & auto-submit callback; đếm tiến cho chế độ chuyên đề (initialSeconds === 0)

import { useState, useEffect, useRef, useCallback } from 'react';

export function useThptTimer({ initialSeconds, onTimeUp, onSecondTick }) {
  const [configuredInitialSeconds, setConfiguredInitialSeconds] = useState(initialSeconds);
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const intervalRef = useRef(null);
  const onTimeUpRef = useRef(onTimeUp);
  const onSecondTickRef = useRef(onSecondTick);

  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  }, [onTimeUp]);

  useEffect(() => {
    onSecondTickRef.current = onSecondTick;
  }, [onSecondTick]);

  const stop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsRunning(false);
    setIsPaused(false);
  }, []);

  const pause = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsPaused(true);
  }, []);

  const resume = useCallback(() => {
    setIsPaused(false);
    setIsRunning(true);
  }, []);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => !prev);
  }, []);

  const start = useCallback(
    (fromSeconds, totalInitialSeconds) => {
      stop();
      if (totalInitialSeconds !== undefined) {
        setConfiguredInitialSeconds(totalInitialSeconds);
      } else if (fromSeconds !== undefined) {
        setConfiguredInitialSeconds(fromSeconds);
      }
      if (fromSeconds !== undefined) setSecondsLeft(fromSeconds);
      setElapsedSeconds(0);
      setIsPaused(false);
      setIsRunning(true);
    },
    [stop]
  );

  // Tick every second when running and not paused
  useEffect(() => {
    if (!isRunning || isPaused) return undefined;

    intervalRef.current = setInterval(() => {
      onSecondTickRef.current?.();
      if (configuredInitialSeconds === 0) {
        setElapsedSeconds((prev) => prev + 1);
        return;
      }
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
          setIsRunning(false);
          setTimeout(() => onTimeUpRef.current?.(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning, isPaused, configuredInitialSeconds]);

  const isUnlimited = configuredInitialSeconds === 0;

  const displayText = (() => {
    const val = isUnlimited ? elapsedSeconds : secondsLeft;
    const m = Math.floor(val / 60);
    const s = val % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  })();

  const isCaution = !isUnlimited && secondsLeft <= 600 && secondsLeft > 300;
  const isWarning = !isUnlimited && secondsLeft <= 300;

  return {
    secondsLeft,
    elapsedSeconds,
    isUnlimited,
    isRunning,
    isPaused,
    displayText,
    isCaution,
    isWarning,
    start,
    stop,
    pause,
    resume,
    togglePause,
    setSecondsLeft,
  };
}
