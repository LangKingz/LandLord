import { useCallback, useEffect, useRef, useState } from 'react';
import { VolumeState } from '../types/dragonland';

const VOLUME_HUD_DURATION_MS = 1800;

export function useSystemVolume() {
  const [volume, setVolumeState] = useState<VolumeState>({
    level: 72,
    isMuted: false,
  });
  const [showVolumeHud, setShowVolumeHud] = useState(false);

  const hudTimerRef = useRef<number | undefined>(undefined);
  const initializedRef = useRef(false);
  const latestVolumeRef = useRef<VolumeState>({ level: 72, isMuted: false });
  const suppressNextRemoteTriggerUntilRef = useRef(0);

  latestVolumeRef.current = volume;

  const triggerHud = useCallback(() => {
    setShowVolumeHud(true);
    if (hudTimerRef.current) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setShowVolumeHud(false);
    }, VOLUME_HUD_DURATION_MS);
  }, []);

  useEffect(() => {
    const api = window.electronAPI ?? window.dragonland;
    if (!api) return;

    let active = true;
    void api.getVolumeState().then((initial) => {
      if (!active) return;
      initializedRef.current = true;
      latestVolumeRef.current = initial;
      setVolumeState(initial);
    });

    const unsubscribe = api.onVolumeUpdate((next) => {
      if (!active) return;
      const prev = latestVolumeRef.current;
      const changed =
        prev.level !== next.level || prev.isMuted !== next.isMuted;

      latestVolumeRef.current = next;
      setVolumeState(next);

      if (!initializedRef.current) {
        initializedRef.current = true;
        return;
      }

      if (changed && Date.now() > suppressNextRemoteTriggerUntilRef.current) {
        triggerHud();
      }
    });

    return () => {
      active = false;
      unsubscribe();
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    };
  }, [triggerHud]);

  const setWindowsVolume = useCallback(
    (nextLevel: number, nextMuted?: boolean) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextLevel)));
      const resolvedMute =
        typeof nextMuted === 'boolean'
          ? nextMuted
          : clamped > 0
            ? false
            : latestVolumeRef.current.isMuted;

      const nextState: VolumeState = {
        level: clamped,
        isMuted: resolvedMute,
      };

      suppressNextRemoteTriggerUntilRef.current = Date.now() + 450;
      latestVolumeRef.current = nextState;
      setVolumeState(nextState);
      triggerHud();

      const api = window.electronAPI ?? window.dragonland;
      void api?.setVolume(clamped, resolvedMute);
    },
    [triggerHud]
  );

  const adjustVolumeBy = useCallback(
    (delta: number) => {
      const nextLevel = latestVolumeRef.current.level + delta;
      const unmuteOnUp = delta > 0 ? false : undefined;
      setWindowsVolume(nextLevel, unmuteOnUp);
    },
    [setWindowsVolume]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !latestVolumeRef.current.isMuted;
    setWindowsVolume(latestVolumeRef.current.level, nextMuted);
  }, [setWindowsVolume]);

  return {
    level: volume.level,
    isMuted: volume.isMuted,
    showVolumeHud,
    setWindowsVolume,
    adjustVolumeBy,
    toggleMute,
  };
}
