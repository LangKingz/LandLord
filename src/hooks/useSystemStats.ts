import { useEffect, useState } from 'react';
import { SystemStatsPayload } from '../types/dragonland';

const MAX_HISTORY_POINTS = 30;

const INITIAL_STATS: SystemStatsPayload = {
  cpuPercent: 0,
  ramUsedGb: 0,
  ramTotalGb: 16,
  ramPercent: 0,
  timestamp: Date.now(),
};

export function useSystemStats(enabled = true) {
  const [stats, setStats] = useState<SystemStatsPayload>(INITIAL_STATS);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [ramHistory, setRamHistory] = useState<number[]>([]);

  useEffect(() => {
    const api = window.dragonland;
    api?.setSystemStatsActive?.(enabled);
    if (!enabled || !api) return;

    let active = true;
    const pushSample = (next: SystemStatsPayload) => {
      if (!active) return;
      setStats(next);
      const cpuVal = Math.max(0, Math.min(100, next.cpuPercent));
      const ramVal = Math.max(0, Math.min(100, next.ramPercent));
      setCpuHistory((prev) => [...prev, cpuVal].slice(-MAX_HISTORY_POINTS));
      setRamHistory((prev) => [...prev, ramVal].slice(-MAX_HISTORY_POINTS));
    };

    void api.getSystemStats().then(pushSample);
    const unsubscribe = api.onSystemStats(pushSample);
    return () => {
      active = false;
      unsubscribe();
      api.setSystemStatsActive?.(false);
    };
  }, [enabled]);

  return {
    stats,
    cpuHistory,
    ramHistory,
    windowSeconds: MAX_HISTORY_POINTS,
  };
}
