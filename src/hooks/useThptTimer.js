// src/hooks/useThptTimer.js
// Đếm ngược thời gian thi với auto-submit callback; đếm tiến thời gian học cho chế độ chuyên đề (initialSeconds === 0)

import { useState, useEffect, useRef, useCallback } from 'react';

export function useThptTimer({ initialSeconds, onTimeUp }) {
  const [configuredInitialSeconds, setConfiguredInitialSeconds] = useState(initialSeconds);
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const intervalRef = useRef(null);
  const onTimeUpRef = useRef(onTimeUp);

  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  }, [onTimeUp]);

  const stop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsRunning(false);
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
      setIsRunning(true);
    },
    [stop]
  );

  // Tick every second
  useEffect(() => {
    if (!isRunning) return undefined;

    intervalRef.current = setInterval(() => {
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
  }, [isRunning, configuredInitialSeconds]);

  const isUnlimited = configuredInitialSeconds === 0;

  // Format mm:ss display (countdown for timed exam; elapsed time for unlimited exercise)
  const displayText = (() => {
    const val = isUnlimited ? elapsedSeconds : secondsLeft;
    const m = Math.floor(val / 60);
    const s = val % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  })();

  const isWarning = !isUnlimited && secondsLeft <= 300;

  return {
    secondsLeft,
    elapsedSeconds,
    isUnlimited,
    isRunning,
    displayText,
    isWarning,
    start,
    stop,
    setSecondsLeft,
  };
}
