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

export function useWindowsMedia() {
  const [media, setMedia] = useState<WindowsMediaState>(INITIAL_MEDIA_STATE);
  const [currentTime, setCurrentTime] = useState(0);

  const currentTimeRef = useRef(0);
  const lastTrackKeyRef = useRef('');

  currentTimeRef.current = currentTime;

  useEffect(() => {
    const api = window.electronAPI ?? window.dragonland;
    if (!api) return;

    const handleMediaUpdate = (data: WindowsMediaState) => {
      const nextTrackKey = `${data.title}::${data.artist}`;
      const trackChanged = nextTrackKey !== lastTrackKeyRef.current;
      lastTrackKeyRef.current = nextTrackKey;

      setMedia(data);

      // Re-sync local time if track changed, not playing, or drift > 1.5s
      const drift = Math.abs(data.position - currentTimeRef.current);
      if (trackChanged || data.status !== 'Playing' || drift > 1.5) {
        currentTimeRef.current = data.position;
        setCurrentTime(data.position);
      }
    };

    void api.getMediaState().then(handleMediaUpdate);
    return api.onMediaUpdate(handleMediaUpdate);
  }, []);

  // Smooth 200ms local progression (+0.2s) while Windows SMTC status === 'Playing'
  useEffect(() => {
    if (media.status !== 'Playing') return;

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
  }, [media.status, media.duration]);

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
