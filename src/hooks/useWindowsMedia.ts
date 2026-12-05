import { useCallback, useEffect, useRef, useState } from 'react';
import { WindowsMediaState } from '../types/dragonland';

const INITIAL_MEDIA_STATE: WindowsMediaState = {
  hasActiveSession: false,
  title: '',
  artist: '',
  status: 'Stopped',
  position: 0,
  duration: 0,
  sourceApp: '',
  albumArt: '',
  updatedAt: 0,
};

export function useWindowsMedia(paused = false, trackPosition = true) {
  const [media, setMedia] = useState<WindowsMediaState>(INITIAL_MEDIA_STATE);
  const [currentTime, setCurrentTime] = useState(0);

  const currentTimeRef = useRef(0);
  const latestPositionRef = useRef(0);
  const latestUpdatedAtRef = useRef(0);
  const lastTrackKeyRef = useRef('');
  const pausedRef = useRef(paused);
  const wasPausedRef = useRef(paused);
  const trackPositionRef = useRef(trackPosition);
  pausedRef.current = paused;
  trackPositionRef.current = trackPosition;
  currentTimeRef.current = currentTime;

  useEffect(() => {
    const api = window.electronAPI ?? window.dragonland;
    if (!api) return;

    let active = true;
    const handleMediaUpdate = (data: WindowsMediaState) => {
      if (!active) return;

      const nextTrackKey = `${data.title}::${data.artist}::${data.sourceApp}`;
      const trackChanged = nextTrackKey !== lastTrackKeyRef.current;
      lastTrackKeyRef.current = nextTrackKey;
      latestPositionRef.current = data.position;
      latestUpdatedAtRef.current = data.updatedAt || Date.now();

      setMedia((prev) => {
        const resolvedArt = !data.hasActiveSession
          ? ''
          : data.albumArt === '__KEEP__'
            ? trackChanged
              ? ''
              : prev.albumArt ?? ''
            : data.albumArt ?? '';

        if (
          prev.hasActiveSession === data.hasActiveSession &&
          prev.title === data.title &&
          prev.artist === data.artist &&
          prev.status === data.status &&
          prev.duration === data.duration &&
          prev.sourceApp === data.sourceApp &&
          (prev.albumArt ?? '') === resolvedArt &&
          (!trackPositionRef.current || Math.abs(prev.position - data.position) < 0.01)
        ) {
          return prev;
        }

        return {
          ...data,
          albumArt: resolvedArt,
        };
      });

      if (trackPositionRef.current) {
        // Re-sync local time if track changed, not playing, or drift > 1.5s
        const drift = Math.abs(data.position - currentTimeRef.current);
        if (trackChanged || data.status !== 'Playing' || drift > 1.5) {
          currentTimeRef.current = data.position;
          setCurrentTime((cur) => (cur === data.position ? cur : data.position));
        }
      } else if (trackChanged) {
        currentTimeRef.current = data.position;
      }
    };

    void api.getMediaState().then(handleMediaUpdate);
    const unsubscribe = api.onMediaUpdate(handleMediaUpdate);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Re-sync once when waking up from Stealth / Auto-Hide
  useEffect(() => {
    const wasPaused = wasPausedRef.current;
    wasPausedRef.current = paused;
    if (paused || !wasPaused) return;

    const api = window.electronAPI ?? window.dragonland;
    if (!api) return;
    let active = true;
    void api.getMediaState().then((data) => {
      if (!active) return;
      lastTrackKeyRef.current = `${data.title}::${data.artist}::${data.sourceApp}`;
      latestPositionRef.current = data.position;
      latestUpdatedAtRef.current = data.updatedAt || Date.now();
      setMedia(data);
      currentTimeRef.current = data.position;
      if (trackPositionRef.current) {
        setCurrentTime(data.position);
      }
    });
    return () => {
      active = false;
    };
  }, [paused]);

  // Snap displayed position immediately when position tracking turns on (e.g., Media tab opens)
  useEffect(() => {
    if (!trackPosition || paused) return;
    let synced = latestPositionRef.current;
    if (media.status === 'Playing' && latestUpdatedAtRef.current > 0) {
      const elapsedSec = Math.max(0, (Date.now() - latestUpdatedAtRef.current) / 1000);
      if (elapsedSec < 3600) {
        synced += elapsedSec;
      }
    }
    const clamped =
      media.duration > 0 ? Math.min(media.duration, synced) : synced;
    currentTimeRef.current = clamped;
    setCurrentTime((cur) => (Math.abs(cur - clamped) < 0.05 ? cur : clamped));
  }, [trackPosition, paused, media.status, media.duration]);

  // Smooth 200ms local progression (+0.2s) ONLY while Playing, visible, and actively tracking position
  useEffect(() => {
    if (paused || !trackPosition || media.status !== 'Playing') return;

    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.2;
        const clamped =
          media.duration > 0 ? Math.min(media.duration, next) : next;
        currentTimeRef.current = clamped;
        return clamped;
      });
    }, 200);

    return () => window.clearInterval(timer);
  }, [paused, trackPosition, media.status, media.duration]);

  const togglePlay = useCallback(() => {
    const api = window.electronAPI ?? window.dragonland;
    void api?.controlMedia('playpause');
  }, []);

  const nextTrack = useCallback(() => {
    const api = window.electronAPI ?? window.dragonland;
    void api?.controlMedia('next');
  }, []);

  const prevTrack = useCallback(() => {
    const api = window.electronAPI ?? window.dragonland;
    void api?.controlMedia('prev');
  }, []);

  const seekTo = useCallback(
    (targetSeconds: number) => {
      const clamped =
        media.duration > 0
          ? Math.max(0, Math.min(media.duration, targetSeconds))
          : Math.max(0, targetSeconds);

      currentTimeRef.current = clamped;
      setCurrentTime(clamped);

      const api = window.electronAPI ?? window.dragonland;
      void api?.controlMedia('seek', clamped);
    },
    [media.duration]
  );

  return {
    hasActiveSession: media.hasActiveSession,
    title: media.title,
    artist: media.artist,
    status: media.status,
    isPlaying: media.status === 'Playing',
    position: currentTime,
    duration: media.duration,
    sourceApp: media.sourceApp,
    albumArt: media.albumArt ?? '',
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
  };
}
