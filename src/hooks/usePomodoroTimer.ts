import { useCallback, useEffect, useRef, useState } from 'react';
import { PomodoroMode } from '../types/dragonland';

const PRESET_MINUTES: Record<Exclude<PomodoroMode, 'custom'>, number> = {
  'focus-15': 15,
  'focus-25': 25,
  'focus-45': 45,
  break: 5,
};

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = ctx.currentTime + idx * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.linearRampToValueAtTime(0.075, startAt + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.44);
    });
    window.setTimeout(() => {
      void ctx.close();
    }, 1200);
  } catch {
    // Ignore audio restrictions
  }
}

export function usePomodoroTimer() {
  const [mode, setMode] = useState<PomodoroMode>('focus-25');
  const [customMinutes, setCustomMinutes] = useState(30);
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  const totalRef = useRef(25 * 60);
  const remainingRef = useRef(25 * 60);
  const endAtRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const completedTimerRef = useRef<number | null>(null);

  const clearCompletedBannerTimer = useCallback(() => {
    if (completedTimerRef.current !== null) {
      window.clearTimeout(completedTimerRef.current);
      completedTimerRef.current = null;
    }
  }, []);

  const clearTicker = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearTicker();
    if (!isRunning) {
      endAtRef.current = null;
      return;
    }

    if (endAtRef.current === null) {
      endAtRef.current = Date.now() + remainingRef.current * 1000;
    }

    intervalRef.current = window.setInterval(() => {
      if (endAtRef.current === null) return;
      const nextLeft = Math.max(
        0,
        Math.round((endAtRef.current - Date.now()) / 1000)
      );
      remainingRef.current = nextLeft;
      setSecondsLeft(nextLeft);

      if (nextLeft <= 0) {
        clearTicker();
        endAtRef.current = null;
        remainingRef.current = 0;
        setIsRunning(false);
        setIsCompleted(true);
        playCompletionChime();

        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          new Notification('Dragonland Pomodoro', {
            body: 'Waktu fokus selesai!',
            silent: true,
          });
        }

        clearCompletedBannerTimer();
        completedTimerRef.current = window.setTimeout(() => {
          setIsCompleted(false);
          completedTimerRef.current = null;
        }, 8000);
      }
    }, 1000);

    return clearTicker;
  }, [isRunning, clearTicker, clearCompletedBannerTimer]);

  useEffect(() => {
    return () => {
      clearTicker();
      clearCompletedBannerTimer();
    };
  }, [clearTicker, clearCompletedBannerTimer]);

  const selectPreset = useCallback(
    (nextMode: PomodoroMode, minutesOverride?: number) => {
      const mins =
        nextMode === 'custom'
          ? Math.max(
              1,
              Math.min(180, Math.round(minutesOverride ?? customMinutes))
            )
          : PRESET_MINUTES[nextMode];

      if (nextMode === 'custom') {
        setCustomMinutes(mins);
      }

      const nextSeconds = mins * 60;
      clearTicker();
      clearCompletedBannerTimer();
      endAtRef.current = null;
      totalRef.current = nextSeconds;
      remainingRef.current = nextSeconds;

      setMode(nextMode);
      setIsRunning(false);
      setIsCompleted(false);
      setTotalSeconds(nextSeconds);
      setSecondsLeft(nextSeconds);
    },
    [customMinutes, clearTicker, clearCompletedBannerTimer]
  );

  const startTimer = useCallback(() => {
    clearCompletedBannerTimer();
    setIsCompleted(false);
    if (remainingRef.current <= 0) {
      remainingRef.current = totalRef.current;
      setSecondsLeft(totalRef.current);
    }
    endAtRef.current = Date.now() + remainingRef.current * 1000;
    setIsRunning(true);
  }, [clearCompletedBannerTimer]);

  const pauseTimer = useCallback(() => {
    if (endAtRef.current !== null) {
      const exactLeft = Math.max(
        0,
        Math.round((endAtRef.current - Date.now()) / 1000)
      );
      remainingRef.current = exactLeft;
      setSecondsLeft(exactLeft);
      endAtRef.current = null;
    }
    setIsRunning(false);
  }, []);

  const toggleRunning = useCallback(() => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  }, [isRunning, pauseTimer, startTimer]);

  const resetTimer = useCallback(() => {
    clearTicker();
    clearCompletedBannerTimer();
    endAtRef.current = null;
    remainingRef.current = totalRef.current;
    setIsRunning(false);
    setIsCompleted(false);
    setSecondsLeft(totalRef.current);
  }, [clearTicker, clearCompletedBannerTimer]);

  return {
    mode,
    customMinutes,
    totalSeconds,
    secondsLeft,
    isRunning,
    isCompleted,
    selectPreset,
    toggleRunning,
    startTimer,
    pauseTimer,
    resetTimer,
  };
}
