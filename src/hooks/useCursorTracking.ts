import { useEffect, useMemo, useRef, useState } from 'react';
import { CursorStream, CursorTrackingPayload } from '../types/dragonland';

const IDLE_THRESHOLD_SEC = 10;
const MOVE_JITTER_THRESHOLD_PX = 2;

function toIdlePhaseBucket(sec: number): number {
  if (sec >= 60) return 60;
  if (sec >= 30) return 30;
  if (sec >= 10) return 10;
  return 0;
}

export function useCursorTracking(paused = false) {
  // Only re-render callers at discrete avatar phase thresholds (0s, 10s, 30s, 60s)
  const [idleSeconds, setIdleSeconds] = useState(0);

  const latestCursorRef = useRef<CursorTrackingPayload | null>(null);
  const listenersRef = useRef<Set<(payload: CursorTrackingPayload) => void>>(
    new Set()
  );
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveTimeRef = useRef<number>(Date.now());
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const cursorStream = useMemo<CursorStream>(
    () => ({
      getSnapshot: () => latestCursorRef.current,
      subscribe: (listener) => {
        listenersRef.current.add(listener);
        if (latestCursorRef.current && !pausedRef.current) {
          listener(latestCursorRef.current);
        }
        return () => {
          listenersRef.current.delete(listener);
        };
      },
    }),
    []
  );

  useEffect(() => {
    if (paused) {
      return;
    }

    lastMoveTimeRef.current = Date.now();
    setIdleSeconds(0);

    const handlePayload = (payload: CursorTrackingPayload) => {
      if (pausedRef.current) return;
      latestCursorRef.current = payload;

      for (const listener of listenersRef.current) {
        listener(payload);
      }

      const prev = lastPosRef.current;
      const movedEnough =
        !prev ||
        Math.abs(payload.cursorX - prev.x) >= MOVE_JITTER_THRESHOLD_PX ||
        Math.abs(payload.cursorY - prev.y) >= MOVE_JITTER_THRESHOLD_PX;

      if (movedEnough) {
        lastPosRef.current = { x: payload.cursorX, y: payload.cursorY };
        lastMoveTimeRef.current = Date.now();
        setIdleSeconds((cur) => (cur === 0 ? cur : 0));
      }
    };

    let unsubscribe: (() => void) | undefined;
    let active = true;

    if (window.dragonland) {
      void window.dragonland.getCursorState().then((initial) => {
        if (active && initial) handlePayload(initial);
      });
      unsubscribe = window.dragonland.onCursorPosition(handlePayload);
    } else {
      const onMouseMove = (event: MouseEvent) => {
        handlePayload({
          cursorX: event.screenX,
          cursorY: event.screenY,
          windowX: window.screenX,
          windowY: window.screenY,
          windowWidth: window.innerWidth,
          windowHeight: window.innerHeight,
          screenWidth: window.screen.width,
          screenHeight: window.screen.height,
          timestamp: Date.now(),
        });
      };
      window.addEventListener('mousemove', onMouseMove);
      unsubscribe = () => window.removeEventListener('mousemove', onMouseMove);
    }

    const idleCheckTimer = window.setInterval(() => {
      const elapsedSec = Math.floor(
        (Date.now() - lastMoveTimeRef.current) / 1000
      );
      const nextBucket = toIdlePhaseBucket(elapsedSec);
      setIdleSeconds((cur) => (cur === nextBucket ? cur : nextBucket));
    }, 2000);

    return () => {
      active = false;
      unsubscribe?.();
      window.clearInterval(idleCheckTimer);
    };
  }, [paused]);

  return {
    cursorStream,
    idleSeconds,
    isIdle: idleSeconds >= IDLE_THRESHOLD_SEC,
  };
}
