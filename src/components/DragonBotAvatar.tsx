import React, { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
import { CursorStream, CursorTrackingPayload } from '../types/dragonland';

type AvatarPhase = 'tracking' | 'idle-relaxed' | 'drowsy' | 'sleep';
type WakeStage = 'none' | 'opening' | 'happy' | 'settling';
type EasterEggId = 'none' | 'shades' | 'aurora-flame' | 'sparkle-hop';

const EASTER_EGG_SEQUENCE: Exclude<EasterEggId, 'none'>[] = [
  'shades',
  'aurora-flame',
  'sparkle-hop',
];

interface DragonBotAvatarProps {
  cursor?: CursorTrackingPayload | null;
  cursorStream?: CursorStream;
  paused?: boolean;
  idleSeconds: number;
  isHovered: boolean;
  isExpanded: boolean;
  isFocusMode: boolean;
  isSlim?: boolean;
  isMuted: boolean;
  isPlaying: boolean;
  isCelebrating?: boolean;
  isVolumeActive?: boolean;
  eyeTrackingEnabled?: boolean;
  accentColor: string;
  eyeColor?: string;
  isLightSurface?: boolean;
  scale?: number;
  batteryPercent?: number;
  hasBattery?: boolean;
  isCharging?: boolean;
  currentHour?: number;
}

const EYE_SPRING = { stiffness: 300, damping: 26, mass: 0.55 };

// Chibi Dragon Head Silhouette (Dark Obsidian rounded face + tiny top horns + side ear fins)
const CHIBI_DRAGON_HEAD_PATH =
  'M 22.8 9.4 Q 30 7.9 37.2 9.4 ' +
  'C 38.4 4.8 41.8 2.4 44.3 3.4 ' +
  'C 45.4 4.8 43.8 8.3 41.8 10.6 ' +
  'C 44.3 11.7 46.1 13.0 47.4 14.5 ' +
  'Q 52.8 13.8 51.4 18.6 ' +
  'Q 49.6 21.8 47.6 21.6 ' +
  'C 47.8 28.4 41.4 32.6 30 32.6 ' +
  'C 18.6 32.6 12.2 28.4 12.4 21.6 ' +
  'Q 10.4 21.8 8.6 18.6 ' +
  'Q 7.2 13.8 12.6 14.5 ' +
  'C 13.9 13.0 15.7 11.7 18.2 10.6 ' +
  'C 16.2 8.3 14.6 4.8 15.7 3.4 ' +
  'C 18.2 2.4 21.6 4.8 22.8 9.4 Z';

const DragonBotAvatarInner: React.FC<DragonBotAvatarProps> = ({
  cursor = null,
  cursorStream,
  paused = false,
  idleSeconds,
  isHovered,
  isExpanded,
  isFocusMode,
  isSlim = false,
  isMuted,
  isPlaying,
  isCelebrating = false,
  isVolumeActive = false,
  eyeTrackingEnabled = true,
  accentColor,
  eyeColor = '#FFFFFF',
  isLightSurface = false,
  scale = 1,
  batteryPercent = 100,
  hasBattery = false,
  isCharging = true,
  currentHour = 12,
}) => {
  const uid = useId().replace(/:/g, '');
  const rimGradId = `chibi-dragon-rim-${uid}`;
  const eyeGlowId = `chibi-dragon-eye-glow-${uid}`;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const svgRectRef = useRef<{
    left: number;
    top: number;
    right: number;
    bottom: number;
    cx: number;
    cy: number;
  } | null>(null);
  const lastRectMeasuredAtRef = useRef(0);

  const [isBlinking, setIsBlinking] = useState(false);
  const [wakeStage, setWakeStage] = useState<WakeStage>('none');
  const [easterEgg, setEasterEgg] = useState<EasterEggId>('none');
  const [isLocalHovered, setIsLocalHovered] = useState(false);
  const [isGreetHopping, setIsGreetHopping] = useState(false);
  const [isPettingHappy, setIsPettingHappy] = useState(false);
  const [isChargeSparkle, setIsChargeSparkle] = useState(false);
  const [isYawning, setIsYawning] = useState(false);

  const prevWasSleepingRef = useRef(false);
  const prevChargingRef = useRef<boolean | null>(null);
  const wakeTimersRef = useRef<number[]>([]);
  const clickTimestampsRef = useRef<number[]>([]);
  const eggIndexRef = useRef(0);
  const eggTimerRef = useRef<number | null>(null);
  const greetTimerRef = useRef<number | null>(null);
  const petHoldTimerRef = useRef<number | null>(null);
  const chargeSparkleTimerRef = useRef<number | null>(null);
  const yawnTimersRef = useRef<number[]>([]);

  // Zero-re-render petting tracker refs (updated directly from cursorStream)
  const petLastXRef = useRef<number | null>(null);
  const petDirRef = useRef<number>(0);
  const petReversalsRef = useRef<number>(0);
  const petAccumulatedMsRef = useRef<number>(0);
  const petLastMoveAtRef = useRef<number>(0);
  const isPettingHappyRef = useRef(false);
  isPettingHappyRef.current = isPettingHappy;

  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const gazeX = useSpring(targetX, EYE_SPRING);
  const gazeY = useSpring(targetY, EYE_SPRING);
  const headParallaxX = useTransform(gazeX, [-2.8, 2.8], [-0.75, 0.75]);

  const isLowBattery = hasBattery && batteryPercent < 20 && !isCharging;
  const isLateNight = currentHour >= 22 || currentHour < 5;
  const isInteracting =
    isHovered || isLocalHovered || isExpanded || isVolumeActive || isPettingHappy || isGreetHopping;
  const isWakingUp = wakeStage !== 'none';

  let phase: AvatarPhase = 'tracking';
  if (!isInteracting) {
    if (idleSeconds >= 60 && (isFocusMode || !isPlaying)) {
      phase = 'sleep';
    } else if (idleSeconds >= 30 && !isPlaying) {
      phase = 'drowsy';
    } else if (idleSeconds >= 10 && !isPlaying) {
      phase = 'idle-relaxed';
    }
  }

  const isActuallySleeping =
    phase === 'sleep' && !isMuted && !isInteracting && !isCelebrating;

  const clearWakeTimers = () => {
    for (const id of wakeTimersRef.current) {
      window.clearTimeout(id);
    }
    wakeTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearWakeTimers();
      for (const id of yawnTimersRef.current) {
        window.clearTimeout(id);
      }
      yawnTimersRef.current = [];
      if (eggTimerRef.current !== null) {
        window.clearTimeout(eggTimerRef.current);
      }
      if (greetTimerRef.current !== null) {
        window.clearTimeout(greetTimerRef.current);
      }
      if (petHoldTimerRef.current !== null) {
        window.clearTimeout(petHoldTimerRef.current);
      }
      if (chargeSparkleTimerRef.current !== null) {
        window.clearTimeout(chargeSparkleTimerRef.current);
      }
    };
  }, []);

  // Sparkle reaction the instant laptop charger is plugged in
  useEffect(() => {
    if (!hasBattery) {
      prevChargingRef.current = isCharging;
      return;
    }
    if (prevChargingRef.current === false && isCharging) {
      setIsChargeSparkle(true);
      if (chargeSparkleTimerRef.current !== null) {
        window.clearTimeout(chargeSparkleTimerRef.current);
      }
      chargeSparkleTimerRef.current = window.setTimeout(() => {
        setIsChargeSparkle(false);
        chargeSparkleTimerRef.current = null;
      }, 2400);
    }
    prevChargingRef.current = isCharging;
  }, [hasBattery, isCharging]);

  // Occasional gentle late-night yawn (after 22:00 while idle & awake)
  useEffect(() => {
    const clearYawns = () => {
      for (const id of yawnTimersRef.current) {
        window.clearTimeout(id);
      }
      yawnTimersRef.current = [];
    };

    if (
      paused ||
      !isLateNight ||
      isMuted ||
      isSlim ||
      isActuallySleeping ||
      isPlaying ||
      isPettingHappy ||
      isGreetHopping
    ) {
      clearYawns();
      setIsYawning(false);
      return;
    }

    const scheduleYawn = () => {
      const waitMs = 16000 + Math.random() * 12000;
      const startId = window.setTimeout(() => {
        setIsYawning(true);
        const endId = window.setTimeout(() => {
          setIsYawning(false);
          scheduleYawn();
        }, 1450);
        yawnTimersRef.current.push(endId);
      }, waitMs);
      yawnTimersRef.current.push(startId);
    };

    scheduleYawn();
    return () => {
      clearYawns();
      setIsYawning(false);
    };
  }, [
    paused,
    isLateNight,
    isMuted,
    isSlim,
    isActuallySleeping,
    isPlaying,
    isPettingHappy,
    isGreetHopping,
  ]);

  const handleAvatarClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter((t) => now - t <= 2000);
    recent.push(now);
    clickTimestampsRef.current = recent;

    if (recent.length >= 4) {
      clickTimestampsRef.current = [];
      if (greetTimerRef.current !== null) {
        window.clearTimeout(greetTimerRef.current);
        greetTimerRef.current = null;
      }
      setIsGreetHopping(false);

      const chosen =
        EASTER_EGG_SEQUENCE[eggIndexRef.current % EASTER_EGG_SEQUENCE.length];
      eggIndexRef.current =
        (eggIndexRef.current + 1) % EASTER_EGG_SEQUENCE.length;

      setEasterEgg(chosen);
      if (eggTimerRef.current !== null) {
        window.clearTimeout(eggTimerRef.current);
      }
      eggTimerRef.current = window.setTimeout(() => {
        setEasterEgg('none');
        eggTimerRef.current = null;
      }, 3200);
      return;
    }

    // Single click: cute mini greeting hop + friendly wave
    setIsGreetHopping(true);
    if (greetTimerRef.current !== null) {
      window.clearTimeout(greetTimerRef.current);
    }
    greetTimerRef.current = window.setTimeout(() => {
      setIsGreetHopping(false);
      greetTimerRef.current = null;
    }, 820);
  };

  // Wake-up wave transition (~1.8s) whenever sleeping mascot wakes up on hover or cursor movement
  useEffect(() => {
    if (isMuted) {
      prevWasSleepingRef.current = false;
      clearWakeTimers();
      setWakeStage('none');
      return;
    }

    if (isActuallySleeping) {
      prevWasSleepingRef.current = true;
      clearWakeTimers();
      setWakeStage('none');
      return;
    }

    if (prevWasSleepingRef.current) {
      prevWasSleepingRef.current = false;
      clearWakeTimers();
      setWakeStage('opening');
      targetX.set(0);
      targetY.set(0);

      const happyTimer = window.setTimeout(() => setWakeStage('happy'), 340);
      const settleTimer = window.setTimeout(() => setWakeStage('settling'), 1080);
      const doneTimer = window.setTimeout(() => setWakeStage('none'), 1800);
      wakeTimersRef.current = [happyTimer, settleTimer, doneTimer];
    }
  }, [isActuallySleeping, isMuted, targetX, targetY]);

  const refreshSvgCenter = useCallback((force = false) => {
    if (!svgRef.current) return;
    const now = performance.now();
    if (!force && svgRectRef.current && now - lastRectMeasuredAtRef.current < 500) {
      return;
    }
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      svgRectRef.current = {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
      };
      lastRectMeasuredAtRef.current = now;
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    const rafId = window.requestAnimationFrame(() => refreshSvgCenter(true));
    const settleTimer = window.setTimeout(() => refreshSvgCenter(true), 320);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
    };
  }, [paused, isExpanded, isSlim, isHovered, isVolumeActive, scale, refreshSvgCenter]);

  const resetPettingCounters = useCallback(() => {
    petLastXRef.current = null;
    petDirRef.current = 0;
    petReversalsRef.current = 0;
    petAccumulatedMsRef.current = 0;
    petLastMoveAtRef.current = 0;
  }, []);

  const processHeadPetting = useCallback(
    (localCursorX: number, localCursorY: number) => {
      const box = svgRectRef.current;
      if (!box) return;

      const overHead =
        localCursorX >= box.left - 14 &&
        localCursorX <= box.right + 14 &&
        localCursorY >= box.top - 12 &&
        localCursorY <= box.bottom + 8;

      if (!overHead) {
        resetPettingCounters();
        return;
      }

      const now = performance.now();
      if (petLastMoveAtRef.current > 0 && now - petLastMoveAtRef.current > 650) {
        resetPettingCounters();
      }

      if (petLastXRef.current === null) {
        petLastXRef.current = localCursorX;
        petLastMoveAtRef.current = now;
        return;
      }

      const deltaX = localCursorX - petLastXRef.current;
      const absDx = Math.abs(deltaX);

      // Gentle back-and-forth rubbing motion over head
      if (absDx >= 3 && absDx <= 72) {
        const dir = deltaX > 0 ? 1 : -1;
        if (petDirRef.current !== 0 && dir !== petDirRef.current) {
          petReversalsRef.current += 1;
        }
        petDirRef.current = dir;
        petLastXRef.current = localCursorX;

        const dt = Math.min(180, Math.max(16, now - petLastMoveAtRef.current));
        petAccumulatedMsRef.current += dt;
        petLastMoveAtRef.current = now;

        if (
          petAccumulatedMsRef.current >= 1200 &&
          petReversalsRef.current >= 2
        ) {
          if (!isPettingHappyRef.current) {
            setIsPettingHappy(true);
          }
          if (petHoldTimerRef.current !== null) {
            window.clearTimeout(petHoldTimerRef.current);
          }
          petHoldTimerRef.current = window.setTimeout(() => {
            setIsPettingHappy(false);
            resetPettingCounters();
            petHoldTimerRef.current = null;
          }, 1450);
        }
      } else if (absDx > 72) {
        // Sudden fast swipe resets petting
        resetPettingCounters();
      }
    },
    [resetPettingCounters]
  );

  const updateGazeMotion = useCallback(
    (payload: CursorTrackingPayload | null) => {
      if (!payload || !svgRef.current) return;

      refreshSvgCenter(false);
      const box = svgRectRef.current;
      if (!box) return;

      const localX = payload.cursorX - payload.windowX;
      const localY = payload.cursorY - payload.windowY;
      processHeadPetting(localX, localY);

      const eyeCenterX = payload.windowX + box.cx;
      const eyeCenterY = payload.windowY + box.cy;

      const dx = payload.cursorX - eyeCenterX;
      const dy = payload.cursorY - eyeCenterY;

      targetX.set(Math.tanh(dx / 250) * 2.8);
      targetY.set(dy < 0 ? Math.tanh(dy / 50) * 1.3 : Math.tanh(dy / 400) * 1.9);
    },
    [targetX, targetY, refreshSvgCenter, processHeadPetting]
  );

  // Cursor eye-tracking driven directly via MotionValue subscription (zero React re-renders)
  useEffect(() => {
    if (paused || isMuted || phase === 'sleep') {
      targetX.set(0);
      targetY.set(0);
      return;
    }

    if (phase === 'drowsy') {
      targetX.set(0);
      targetY.set(0.8);
      return;
    }

    if (!eyeTrackingEnabled || phase === 'idle-relaxed') {
      return;
    }

    if (cursorStream) {
      const initial = cursorStream.getSnapshot();
      if (initial) {
        updateGazeMotion(initial);
      }
      return cursorStream.subscribe(updateGazeMotion);
    }

    if (cursor) {
      updateGazeMotion(cursor);
    }
  }, [
    paused,
    cursorStream,
    cursor,
    phase,
    isMuted,
    eyeTrackingEnabled,
    isExpanded,
    isSlim,
    scale,
    targetX,
    targetY,
    updateGazeMotion,
  ]);

  // Chill mode (Eye-Tracking OFF) OR Casual idle glances (10-30s)
  useEffect(() => {
    const isChillMode = !eyeTrackingEnabled && phase !== 'sleep' && phase !== 'drowsy';
    const isIdleGlance = phase === 'idle-relaxed' && !isPlaying;

    if (paused || isMuted || (!isChillMode && !isIdleGlance)) {
      return;
    }

    targetX.set(0);
    targetY.set(0);

    let actionTimer: number | undefined;
    let recenterTimer: number | undefined;

    const runGlance = () => {
      if (isChillMode) {
        const roll = Math.random();
        if (roll < 0.22) {
          targetX.set(-1.3);
          targetY.set(0.05);
          recenterTimer = window.setTimeout(() => {
            targetX.set(0);
            targetY.set(0);
          }, 1150);
        } else if (roll < 0.44) {
          targetX.set(1.3);
          targetY.set(0.05);
          recenterTimer = window.setTimeout(() => {
            targetX.set(0);
            targetY.set(0);
          }, 1150);
        } else if (roll < 0.56) {
          targetX.set(0);
          targetY.set(-0.55);
          recenterTimer = window.setTimeout(() => {
            targetX.set(0);
            targetY.set(0);
          }, 950);
        } else {
          targetX.set(0);
          targetY.set(0);
        }
        actionTimer = window.setTimeout(runGlance, 3400 + Math.random() * 2600);
      } else {
        const roll = Math.random();
        if (roll < 0.35) {
          targetX.set(-2.5);
          targetY.set(0.2);
        } else if (roll < 0.7) {
          targetX.set(2.5);
          targetY.set(0.2);
        } else {
          targetX.set(0);
          targetY.set(0);
        }
        actionTimer = window.setTimeout(runGlance, 2500 + Math.random() * 2000);
      }
    };

    if (isChillMode) {
      actionTimer = window.setTimeout(runGlance, 2200 + Math.random() * 1800);
    } else {
      runGlance();
    }

    return () => {
      if (actionTimer) window.clearTimeout(actionTimer);
      if (recenterTimer) window.clearTimeout(recenterTimer);
    };
  }, [paused, phase, isMuted, isPlaying, eyeTrackingEnabled, targetX, targetY]);

  // Natural auto-blinking (slower & heavier when drowsy or battery < 20%)
  useEffect(() => {
    if (paused || isMuted || phase === 'sleep') {
      setIsBlinking(false);
      return;
    }

    let blinkTimer: number | undefined;
    let reopenTimer: number | undefined;

    const scheduleBlink = () => {
      const isSlowBlink = phase === 'drowsy' || isLowBattery;
      const intervalMs = isLowBattery
        ? 4800 + Math.random() * 2000
        : isSlowBlink
          ? 4500 + Math.random() * 1800
          : 3000 + Math.random() * 2000;
      const blinkMs = isLowBattery ? 220 : isSlowBlink ? 200 : 110;

      blinkTimer = window.setTimeout(() => {
        setIsBlinking(true);
        reopenTimer = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, blinkMs);
      }, intervalMs);
    };

    scheduleBlink();
    return () => {
      if (blinkTimer) window.clearTimeout(blinkTimer);
      if (reopenTimer) window.clearTimeout(reopenTimer);
    };
  }, [paused, isMuted, phase, isLowBattery]);

  const isSparkleEgg =
    !paused &&
    (easterEgg === 'sparkle-hop' || isChargeSparkle) &&
    !isMuted &&
    !isSlim;
  const isShadesEgg = !paused && easterEgg === 'shades' && !isMuted && !isSlim;
  const isFlameEgg = !paused && easterEgg === 'aurora-flame' && !isMuted && !isSlim;
  const isActive = !paused && (isInteracting || isWakingUp || easterEgg !== 'none' || isChargeSparkle);
  const isSleeping = !paused && isActuallySleeping && !isWakingUp && easterEgg === 'none' && !isChargeSparkle;
  const isHoverAlert = !paused && (isLocalHovered || isHovered) && !isSleeping && !isMuted;
  const isDrowsy =
    !paused &&
    (phase === 'drowsy' || isLowBattery) &&
    !isMuted &&
    !isPettingHappy &&
    !isGreetHopping &&
    !isChargeSparkle &&
    !isCelebrating &&
    easterEgg === 'none';
  const isMusicBouncing =
    !paused &&
    isPlaying &&
    !isMuted &&
    !isSleeping &&
    !isSlim &&
    !isPettingHappy &&
    !isGreetHopping;
  const showDynamicHeadset = !paused && isPlaying && !isMuted && !isSleeping;
  const showNightCap =
    !paused &&
    isLateNight &&
    !isPlaying &&
    !isSlim &&
    !isLocalHovered &&
    !isPettingHappy &&
    !isGreetHopping &&
    !isChargeSparkle &&
    easterEgg === 'none';
  const showYawnMouth =
    !paused &&
    isYawning &&
    !isMuted &&
    !isSleeping &&
    !isSlim &&
    !isPettingHappy &&
    !isGreetHopping &&
    easterEgg === 'none';
  const isHappySquint =
    (isCelebrating ||
      wakeStage === 'happy' ||
      isPettingHappy ||
      isGreetHopping) &&
    !isMuted &&
    !isSleeping &&
    !isSlim &&
    !isSparkleEgg;
  const isWakeOpening = wakeStage === 'opening' && !isMuted && !isSleeping;
  const showWakePaw =
    (isWakingUp || isGreetHopping) && !isMuted && !isSleeping && !isSlim;
  const showOvalEyes =
    !isMuted && !isSleeping && !isHappySquint && !isSparkleEgg;

  const avatarScale = Math.max(0.85, Math.min(1.35, scale));
  const svgWidth = Math.round((isSlim ? 32 : 42) * avatarScale);
  const svgHeight = Math.round((isSlim ? 19 : 25) * avatarScale);

  const rimStopA = isLightSurface
    ? 'rgba(15, 23, 42, 0.35)'
    : 'rgba(255, 255, 255, 0.28)';
  const rimStopB = isLightSurface
    ? 'rgba(15, 23, 42, 0.14)'
    : 'rgba(255, 255, 255, 0.08)';

  return (
    <motion.div
      onClick={handleAvatarClick}
      onMouseEnter={() => {
        setIsLocalHovered(true);
        refreshSvgCenter(true);
      }}
      onMouseLeave={() => {
        setIsLocalHovered(false);
        resetPettingCounters();
      }}
      onMouseMove={(e) => {
        if (!paused) {
          refreshSvgCenter(false);
          processHeadPetting(e.clientX, e.clientY);
        }
      }}
      className="relative flex items-center justify-center shrink-0 select-none cursor-pointer"
      style={{ x: paused ? 0 : headParallaxX }}
      animate={{
        scale: isSparkleEgg
          ? 1.12
          : isGreetHopping
            ? 1.1
            : isWakingUp
              ? 1.1
              : isActive
                ? 1.04
                : 1,
        scaleY: isPettingHappy ? [1, 0.92, 1.06, 1] : 1,
        y: isSparkleEgg
          ? [0, -6, 0, -4, 0]
          : isGreetHopping
            ? [0, -5.5, 0, -2, 0]
            : isPettingHappy
              ? [0, -1.8, 0]
              : isWakingUp
                ? [0, -2, 0]
                : isMusicBouncing
                  ? [0, -2.1, 0, -1, 0]
                  : 0,
        rotate: showYawnMouth
          ? [0, -3.5, 0]
          : isMusicBouncing
            ? [-2.1, 2.1, -2.1]
            : 0,
      }}
      transition={{
        scale: { type: 'spring', stiffness: 400, damping: 24 },
        scaleY: isPettingHappy
          ? { duration: 0.72, repeat: Infinity, ease: 'easeInOut' }
          : { duration: 0.18 },
        y: isSparkleEgg
          ? { duration: 0.78, repeat: Infinity, ease: 'easeInOut' }
          : isGreetHopping
            ? { duration: 0.65, ease: 'easeOut' }
            : isPettingHappy
              ? { duration: 0.72, repeat: Infinity, ease: 'easeInOut' }
              : isWakingUp
                ? { duration: 0.3, ease: 'easeOut' }
                : isMusicBouncing
                  ? { duration: 0.94, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.2 },
        rotate: showYawnMouth
          ? { duration: 1.35, ease: 'easeInOut' }
          : isMusicBouncing
            ? { duration: 1.88, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.2 },
      }}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 60 36"
        className="relative overflow-visible"
        style={{ width: svgWidth, height: svgHeight }}
        aria-label="Chibi Dragon Mascot"
      >
        <defs>
          <linearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={rimStopA} />
            <stop offset="50%" stopColor={rimStopB} />
            <stop offset="100%" stopColor={rimStopA} />
          </linearGradient>

          <filter
            id={eyeGlowId}
            x="-60%"
            y="-60%"
            width="220%"
            height="220%"
          >
            <feGaussianBlur stdDeviation="1.35" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <linearGradient
            id={`aurora-flame-${uid}`}
            x1="50%"
            y1="0%"
            x2="50%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#FB923C" />
          </linearGradient>
        </defs>

        {/* Dynamic Minimalist Headset when Media is Playing */}
        <AnimatePresence>
          {showDynamicHeadset && (
            <motion.g
              key="chibi-music-headset"
              initial={{ opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.72 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
              }}
            >
              {/* Thin Matte Headband Arch */}
              <path
                d="M 8.5 16.5 C 9.5 4.2, 50.5 4.2, 51.5 16.5"
                fill="none"
                stroke="#18181B"
                strokeWidth={2.3}
                strokeLinecap="round"
              />
              <path
                d="M 9.2 15.8 C 10.6 4.8, 49.4 4.8, 50.8 15.8"
                fill="none"
                stroke="rgba(255, 255, 255, 0.24)"
                strokeWidth={0.8}
                strokeLinecap="round"
              />

              {/* Left Earcup + Soft Glowing Accent Slit */}
              <rect
                x={4.4}
                y={13.5}
                width={5.2}
                height={10}
                rx={2.6}
                fill="#141418"
                stroke="rgba(255, 255, 255, 0.18)"
                strokeWidth={0.85}
              />
              <motion.rect
                x={5.9}
                y={15.8}
                width={1.7}
                height={5.4}
                rx={0.85}
                fill={accentColor}
                animate={{ opacity: [0.65, 1, 0.65] }}
                transition={{
                  duration: 1.2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />

              {/* Right Earcup + Soft Glowing Accent Slit */}
              <rect
                x={50.4}
                y={13.5}
                width={5.2}
                height={10}
                rx={2.6}
                fill="#141418"
                stroke="rgba(255, 255, 255, 0.18)"
                strokeWidth={0.85}
              />
              <motion.rect
                x={52.4}
                y={15.8}
                width={1.7}
                height={5.4}
                rx={0.85}
                fill={accentColor}
                animate={{ opacity: [0.65, 1, 0.65] }}
                transition={{
                  duration: 1.2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: 0.2,
                }}
              />
            </motion.g>
          )}
        </AnimatePresence>

        {/* Dark Obsidian Chibi Dragon Silhouette + Subtle Hover Ear/Horn Perk */}
        <motion.g
          style={{ transformOrigin: '30px 27px' }}
          animate={{
            scaleY: isHoverAlert ? 1.06 : 1,
            y: isHoverAlert ? -0.9 : 0,
          }}
          transition={{ type: 'spring', stiffness: 420, damping: 20 }}
        >
          <path
            d={CHIBI_DRAGON_HEAD_PATH}
            fill="#070709"
            stroke={`url(#${rimGradId})`}
            strokeWidth={1.15}
            strokeLinejoin="round"
          />
        </motion.g>

        {/* Late-Night Mini Sleeping Cap (after 22:00 while idle) */}
        <AnimatePresence>
          {showNightCap && (
            <motion.g
              key="chibi-night-cap"
              style={{ transformOrigin: '30px 10px' }}
              initial={{ opacity: 0, y: -4, scale: 0.7 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                rotate: isSleeping ? [-2, 3, -2] : 0,
              }}
              exit={{ opacity: 0, y: -4, scale: 0.7 }}
              transition={{
                opacity: { duration: 0.22 },
                y: { type: 'spring', stiffness: 320, damping: 22 },
                rotate: isSleeping
                  ? { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.2 },
              }}
            >
              <path
                d="M 19.5 10.6 C 24 1.5, 36.5 1.8, 44.5 7.4 C 39.2 6.4, 35.4 7.6, 39.6 10.4 Z"
                fill="#1E1B4B"
                stroke="#818CF8"
                strokeWidth={0.85}
                strokeLinejoin="round"
              />
              <rect
                x={18.8}
                y={8.9}
                width={22.2}
                height={2.6}
                rx={1.3}
                fill="#E0E7FF"
              />
              <circle cx={45.2} cy={7.8} r={2.2} fill="#F8FAFC" />
            </motion.g>
          )}
        </AnimatePresence>

        {/* Pair of Expressive Pure White Glowing Eyes */}
        {[22.6, 37.4].map((cx) => (
          <g key={cx}>
            {/* Tracking / Blinking / Drowsy White Oval Eye */}
            <motion.g
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
              }}
              animate={{
                opacity: showOvalEyes ? (isDrowsy ? 0.72 : 1) : 0,
                scaleY: !showOvalEyes
                  ? 0.08
                  : isWakeOpening
                    ? [0.16, 0.74, 1.06]
                    : isBlinking
                      ? 0.08
                      : showYawnMouth
                        ? 0.34
                        : isDrowsy
                          ? 0.46
                          : isActive
                            ? 1.08
                            : 1,
                scaleX: isActive ? 1.04 : 1,
              }}
              transition={{
                scaleY: isWakeOpening
                  ? { duration: 0.34, ease: 'easeOut' }
                  : {
                      duration: isBlinking ? (isDrowsy ? 0.16 : 0.08) : 0.15,
                      ease: 'easeOut',
                    },
                scaleX: { duration: 0.15 },
                opacity: { duration: 0.12 },
              }}
            >
              <motion.g
                style={{ x: gazeX, y: gazeY }}
                filter={`url(#${eyeGlowId})`}
              >
                <rect
                  x={cx - 2.65}
                  y={16.5}
                  width={5.3}
                  height={7.6}
                  rx={2.65}
                  fill={eyeColor}
                />
                {/* Soft inner bright highlight */}
                <ellipse
                  cx={cx - 0.5}
                  cy={18.7}
                  rx={1.15}
                  ry={1.55}
                  fill="#FFFFFF"
                  opacity={0.95}
                />
              </motion.g>
            </motion.g>

            {/* Celebration Squint (^ ^) */}
            <motion.path
              d={`M ${cx - 3.6} 21.8 Q ${cx} 16.5 ${cx + 3.6} 21.8`}
              fill="none"
              stroke={eyeColor}
              strokeWidth={1.9}
              strokeLinecap="round"
              filter={`url(#${eyeGlowId})`}
              initial={false}
              animate={{
                opacity: isHappySquint ? 1 : 0,
                scale: isHappySquint ? 1 : 0.75,
              }}
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
              }}
              transition={{ duration: 0.18 }}
            />

            {/* Sleeping Curved Arcs (◡ ◡) */}
            <motion.path
              d={`M ${cx - 3.5} 19.6 Q ${cx} 23.6 ${cx + 3.5} 19.6`}
              fill="none"
              stroke={eyeColor}
              strokeWidth={1.75}
              strokeLinecap="round"
              filter={`url(#${eyeGlowId})`}
              initial={false}
              animate={{
                opacity: isSleeping ? [0.5, 0.95, 0.5] : 0,
                scale: isSleeping ? 1 : 0.75,
              }}
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
              }}
              transition={
                isSleeping
                  ? {
                      opacity: {
                        duration: 3.2,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      },
                      scale: { duration: 0.22 },
                    }
                  : { duration: 0.18 }
              }
            />

            {/* Muted Flat Lines (- -) */}
            <motion.rect
              x={cx - 3.4}
              y={19.6}
              width={6.8}
              height={1.8}
              rx={0.9}
              fill={eyeColor}
              filter={`url(#${eyeGlowId})`}
              initial={false}
              animate={{
                opacity: isMuted ? 0.8 : 0,
                scaleX: isMuted ? 1 : 0.6,
              }}
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
              }}
              transition={{ duration: 0.15 }}
            />

            {/* Easter Egg #3: Sparkling Star Eyes (✦ ✦) */}
            <AnimatePresence>
              {isSparkleEgg && (
                <motion.path
                  key={`sparkle-eye-${cx}`}
                  d={`M ${cx} 15.2 L ${cx + 1.35} 18.9 L ${cx + 4.8} 20.3 L ${cx + 1.35} 21.7 L ${cx} 25.4 L ${cx - 1.35} 21.7 L ${cx - 4.8} 20.3 L ${cx - 1.35} 18.9 Z`}
                  fill="#FDE047"
                  stroke={eyeColor}
                  strokeWidth={0.6}
                  filter={`url(#${eyeGlowId})`}
                  style={{
                    transformBox: 'fill-box',
                    transformOrigin: 'center',
                  }}
                  initial={{ opacity: 0, scale: 0.3, rotate: -30 }}
                  animate={{
                    opacity: 1,
                    scale: [0.92, 1.16, 0.92],
                    rotate: [0, 12, -12, 0],
                  }}
                  exit={{ opacity: 0, scale: 0.3 }}
                  transition={{
                    opacity: { duration: 0.16 },
                    scale: { duration: 0.7, repeat: Infinity, ease: 'easeInOut' },
                    rotate: { duration: 0.9, repeat: Infinity, ease: 'easeInOut' },
                  }}
                />
              )}
            </AnimatePresence>
          </g>
        ))}

        {/* Easter Egg #1: Cool Shades Sunglasses */}
        <AnimatePresence>
          {isShadesEgg && (
            <motion.g
              key="chibi-cool-shades"
              initial={{ opacity: 0, y: -11 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 22 }}
            >
              <line
                x1={13.5}
                y1={17.8}
                x2={17.2}
                y2={18.2}
                stroke="rgba(255,255,255,0.4)"
                strokeWidth={1.2}
              />
              <line
                x1={42.8}
                y1={18.2}
                x2={46.5}
                y2={17.8}
                stroke="rgba(255,255,255,0.4)"
                strokeWidth={1.2}
              />
              <rect
                x={16.5}
                y={15.8}
                width={11.8}
                height={7.4}
                rx={2.2}
                fill="#09090D"
                stroke="rgba(255,255,255,0.42)"
                strokeWidth={1}
              />
              <rect
                x={31.7}
                y={15.8}
                width={11.8}
                height={7.4}
                rx={2.2}
                fill="#09090D"
                stroke="rgba(255,255,255,0.42)"
                strokeWidth={1}
              />
              <path
                d="M 28.3 18.4 Q 30 17.6 31.7 18.4"
                fill="none"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth={1.2}
              />
              <motion.path
                d="M 18.5 21.8 L 22.8 17 L 24.4 17 L 20.1 21.8 Z"
                fill="rgba(255,255,255,0.45)"
                animate={{ opacity: [0.35, 0.85, 0.35] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              />
              <motion.path
                d="M 33.7 21.8 L 38 17 L 39.6 17 L 35.3 21.8 Z"
                fill="rgba(255,255,255,0.45)"
                animate={{ opacity: [0.35, 0.85, 0.35] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: 0.15 }}
              />
            </motion.g>
          )}
        </AnimatePresence>

        {/* Easter Egg #2: Mini Aurora Flame Breath */}
        <AnimatePresence>
          {isFlameEgg && (
            <motion.g
              key="chibi-aurora-flame"
              style={{ transformOrigin: '30px 28px' }}
              initial={{ opacity: 0, scale: 0.3 }}
              animate={{
                opacity: [0.85, 1, 0.85],
                scale: [0.92, 1.15, 0.96],
              }}
              exit={{ opacity: 0, scale: 0.3 }}
              transition={{ duration: 0.45, repeat: Infinity, ease: 'easeInOut' }}
            >
              <path
                d="M 27.2 28.4 C 24.8 32.5 27.6 36.8 30 37.8 C 32.4 36.8 35.2 32.5 32.8 28.4 Q 30 30.2 27.2 28.4 Z"
                fill={`url(#aurora-flame-${uid})`}
                filter={`url(#${eyeGlowId})`}
              />
              <circle cx={25.5} cy={35} r={0.9} fill="#38BDF8" />
              <circle cx={34.5} cy={34.6} r={0.9} fill="#FB923C" />
            </motion.g>
          )}
        </AnimatePresence>

        {/* Tiny Chibi Dragon Paw Wave on Wake-Up (~1.8s) */}
        <AnimatePresence>
          {showWakePaw && (
            <motion.g
              key="chibi-wakeup-paw"
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.16 } }}
            >
              <g transform="translate(51.5, 27.5)">
                <motion.g
                  style={{ transformOrigin: '0px 0px' }}
                  initial={{ opacity: 0, scale: 0.45, rotate: -12 }}
                  animate={{
                    opacity: [0, 1, 1, 1, 0],
                    scale: [0.45, 1.02, 1, 1, 0.5],
                    rotate: [0, 22, -12, 20, 0],
                  }}
                  transition={{
                    duration: 1.75,
                    times: [0, 0.14, 0.42, 0.72, 1],
                    ease: 'easeInOut',
                  }}
                >
                  <path
                    d="M -1.6 1.2 C -2.2 -2.6 -0.8 -7.2 1.8 -9.6 C 3.6 -11.2 6.4 -10.2 6.8 -7.8 C 7.2 -5.4 5.2 -1.8 2.2 1.2 Z"
                    fill="#070709"
                    stroke={`url(#${rimGradId})`}
                    strokeWidth={1.15}
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={2.2}
                    cy={-8.7}
                    r={0.95}
                    fill="#070709"
                    stroke={rimStopA}
                    strokeWidth={0.85}
                  />
                  <circle
                    cx={4.4}
                    cy={-9.2}
                    r={0.95}
                    fill="#070709"
                    stroke={rimStopA}
                    strokeWidth={0.85}
                  />
                  <circle
                    cx={6.1}
                    cy={-7.8}
                    r={0.9}
                    fill="#070709"
                    stroke={rimStopA}
                    strokeWidth={0.85}
                  />
                  <circle
                    cx={3.6}
                    cy={-5.8}
                    r={1.25}
                    fill={eyeColor}
                    opacity={0.32}
                  />
                </motion.g>
              </g>
            </motion.g>
          )}
        </AnimatePresence>

        {/* Tiny Late-Night Yawn Mouth */}
        <AnimatePresence>
          {showYawnMouth && (
            <motion.ellipse
              key="chibi-yawn-mouth"
              cx={30}
              cy={27.3}
              rx={2.2}
              ry={2.7}
              fill="#F472B6"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth={0.55}
              style={{ transformOrigin: '30px 27.3px' }}
              initial={{ opacity: 0, scaleY: 0.15, scaleX: 0.5 }}
              animate={{
                opacity: [0, 0.95, 0.95, 0],
                scaleY: [0.15, 1.15, 1.05, 0.15],
                scaleX: [0.5, 1, 0.95, 0.5],
              }}
              exit={{ opacity: 0, scaleY: 0.1 }}
              transition={{ duration: 1.38, ease: 'easeInOut' }}
            />
          )}
        </AnimatePresence>

        {/* Cursor Petting Joy Hearts & Sparkles */}
        <AnimatePresence>
          {isPettingHappy && !isSlim && (
            <motion.g key="chibi-pet-hearts">
              <motion.text
                x={11}
                y={9}
                fontSize="6.5"
                fill="#FB7185"
                initial={{ opacity: 0, y: 4, scale: 0.6 }}
                animate={{
                  opacity: [0, 1, 0],
                  y: [4, -4, -9],
                  scale: [0.7, 1.1, 0.85],
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.15, repeat: Infinity, ease: 'easeOut' }}
              >
                ♥
              </motion.text>
              <motion.text
                x={44}
                y={8}
                fontSize="6"
                fill="#FDE047"
                initial={{ opacity: 0, y: 3, scale: 0.6 }}
                animate={{
                  opacity: [0, 1, 0],
                  y: [3, -5, -10],
                  scale: [0.7, 1.15, 0.8],
                }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: 1.15,
                  repeat: Infinity,
                  delay: 0.35,
                  ease: 'easeOut',
                }}
              >
                ✦
              </motion.text>
              <motion.text
                x={28}
                y={4}
                fontSize="5.5"
                fill={accentColor}
                initial={{ opacity: 0, y: 3, scale: 0.6 }}
                animate={{
                  opacity: [0, 1, 0],
                  y: [3, -6, -11],
                  scale: [0.65, 1.1, 0.8],
                }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: 1.25,
                  repeat: Infinity,
                  delay: 0.6,
                  ease: 'easeOut',
                }}
              >
                ♥
              </motion.text>
            </motion.g>
          )}
        </AnimatePresence>

        {/* Floating "z" when Deep Asleep */}
        <AnimatePresence>
          {isSleeping && !isSlim && (
            <motion.text
              x={49}
              y={10}
              fontSize="7"
              fontWeight="600"
              fill={accentColor}
              initial={{ opacity: 0, y: 2 }}
              animate={{
                opacity: [0, 0.88, 0],
                y: [2, -4, -8],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: 2.8,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              z
            </motion.text>
          )}
        </AnimatePresence>
      </svg>
    </motion.div>
  );
};

export const DragonBotAvatar = memo(DragonBotAvatarInner);
