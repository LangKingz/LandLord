import { useEffect, useRef, useState } from 'react';
import { CursorTrackingPayload } from '../types/dragonland';

const IDLE_THRESHOLD_SEC = 10;
const MOVE_JITTER_THRESHOLD_PX = 2;

export function useCursorTracking() {
  const [cursor, setCursor] = useState<CursorTrackingPayload | null>(null);
  const [idleSeconds, setIdleSeconds] = useState(0);

  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    const handlePayload = (payload: CursorTrackingPayload) => {
      setCursor(payload);

      const prev = lastPosRef.current;
      const movedEnough =
        !prev ||
        Math.abs(payload.cursorX - prev.x) >= MOVE_JITTER_THRESHOLD_PX ||
        Math.abs(payload.cursorY - prev.y) >= MOVE_JITTER_THRESHOLD_PX;

      if (movedEnough) {
        lastPosRef.current = { x: payload.cursorX, y: payload.cursorY };
        lastMoveTimeRef.current = Date.now();
        setIdleSeconds(0);
      }
    };

    let unsubscribe: (() => void) | undefined;

    if (window.dragonland) {
      void window.dragonland.getCursorState().then((initial) => {
        if (initial) handlePayload(initial);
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
      setIdleSeconds(elapsedSec);
    }, 500);

    return () => {
      unsubscribe?.();
      window.clearInterval(idleCheckTimer);
    };
  }, []);

  return {
    cursor,
    idleSeconds,
    isIdle: idleSeconds >= IDLE_THRESHOLD_SEC,
  };
}
