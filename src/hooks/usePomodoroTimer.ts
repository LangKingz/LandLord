import { useCallback, useEffect, useState } from 'react';
import { PomodoroMode } from '../types/dragonland';

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // Ignore audio context restrictions
  }
}

export function usePomodoroTimer() {
  const [mode, setMode] = useState<PomodoroMode>('focus');
  const [customMinutes, setCustomMinutes] = useState(15);
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    if (!isRunning) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          playCompletionChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning]);

  const selectPreset = useCallback(
    (nextMode: PomodoroMode, minutesOverride?: number) => {
      const mins =
        nextMode === 'focus'
          ? 25
          : nextMode === 'break'
            ? 5
            : Math.max(1, Math.min(120, minutesOverride ?? customMinutes));

      if (nextMode === 'custom' && minutesOverride !== undefined) {
        setCustomMinutes(mins);
      }

      setMode(nextMode);
      setIsRunning(false);
      setTotalSeconds(mins * 60);
      setSecondsLeft(mins * 60);
    },
    [customMinutes]
  );

  const toggleRunning = useCallback(() => {
    setSecondsLeft((prev) => {
      if (prev === 0) {
        setIsRunning(true);
        return totalSeconds;
      }
      setIsRunning((r) => !r);
      return prev;
    });
  }, [totalSeconds]);

  const startTimer = useCallback(() => {
    setSecondsLeft((prev) => (prev === 0 ? totalSeconds : prev));
    setIsRunning(true);
  }, [totalSeconds]);

  const resetTimer = useCallback(() => {
    setIsRunning(false);
    setSecondsLeft(totalSeconds);
  }, [totalSeconds]);

  return {
    mode,
    customMinutes,
    totalSeconds,
    secondsLeft,
    isRunning,
    selectPreset,
    toggleRunning,
    startTimer,
    resetTimer,
  };
}
