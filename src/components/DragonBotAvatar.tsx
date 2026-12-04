import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
} from 'framer-motion';
import { CursorTrackingPayload } from '../types/dragonland';

type AvatarPhase = 'tracking' | 'idle-relaxed' | 'drowsy' | 'sleep';
type WakeStage = 'none' | 'opening' | 'happy' | 'settling';

interface DragonBotAvatarProps {
  cursor: CursorTrackingPayload | null;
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

export const DragonBotAvatar: React.FC<DragonBotAvatarProps> = ({
  cursor,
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
}) => {
  const uid = useId().replace(/:/g, '');
  const rimGradId = `chibi-dragon-rim-${uid}`;
  const eyeGlowId = `chibi-dragon-eye-glow-${uid}`;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isBlinking, setIsBlinking] = useState(false);
  const [wakeStage, setWakeStage] = useState<WakeStage>('none');
  const prevWasSleepingRef = useRef(false);
  const wakeTimersRef = useRef<number[]>([]);

  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const gazeX = useSpring(targetX, EYE_SPRING);
  const gazeY = useSpring(targetY, EYE_SPRING);

  const isInteracting = isHovered || isExpanded || isVolumeActive;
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
    };
  }, []);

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

  // Cursor eye-tracking (active only when eyeTrackingEnabled is ON and not sleeping/chill)
  useEffect(() => {
    if (isMuted || phase === 'sleep') {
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

    if (!cursor || !svgRef.current) return;

    const rect = svgRef.current.getBoundingClientRect();
    const eyeCenterX = cursor.windowX + rect.left + rect.width / 2;
    const eyeCenterY = cursor.windowY + rect.top + rect.height / 2;

    const dx = cursor.cursorX - eyeCenterX;
    const dy = cursor.cursorY - eyeCenterY;

    targetX.set(Math.tanh(dx / 250) * 2.8);
    targetY.set(dy < 0 ? Math.tanh(dy / 50) * 1.3 : Math.tanh(dy / 400) * 1.9);
  }, [
    cursor,
    phase,
    isMuted,
    eyeTrackingEnabled,
    isExpanded,
    isSlim,
    scale,
    targetX,
    targetY,
  ]);

  // Chill mode (Eye-Tracking OFF) OR Casual idle glances (10-30s)
  useEffect(() => {
    const isChillMode = !eyeTrackingEnabled && phase !== 'sleep' && phase !== 'drowsy';
    const isIdleGlance = phase === 'idle-relaxed' && !isPlaying;

    if (isMuted || (!isChillMode && !isIdleGlance)) {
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
  }, [phase, isMuted, isPlaying, eyeTrackingEnabled, targetX, targetY]);

  // Natural auto-blinking every 3-5 seconds
  useEffect(() => {
    if (isMuted || phase === 'sleep') {
      setIsBlinking(false);
      return;
    }

    let blinkTimer: number | undefined;
    let reopenTimer: number | undefined;

    const scheduleBlink = () => {
      const isDrowsyNow = phase === 'drowsy';
      const intervalMs = isDrowsyNow
        ? 4500 + Math.random() * 1800
        : 3000 + Math.random() * 2000;
      const blinkMs = isDrowsyNow ? 200 : 110;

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
  }, [isMuted, phase]);

  const isActive = isInteracting || isWakingUp;
  const isSleeping = isActuallySleeping && !isWakingUp;
  const isDrowsy = phase === 'drowsy' && !isMuted && !isActive && !isCelebrating;
  const isMusicBouncing = isPlaying && !isMuted && !isSleeping && !isSlim;
  const showDynamicHeadset = isPlaying && !isMuted && !isSleeping;
  const isHappySquint =
    (isCelebrating || wakeStage === 'happy') && !isMuted && !isSleeping && !isSlim;
  const isWakeOpening = wakeStage === 'opening' && !isMuted && !isSleeping;
  const showWakePaw = isWakingUp && !isMuted && !isSleeping && !isSlim;
  const showOvalEyes = !isMuted && !isSleeping && !isHappySquint;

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
      className="relative flex items-center justify-center shrink-0 select-none"
      animate={{
        scale: isWakingUp ? 1.1 : isActive ? 1.04 : 1,
        y: isWakingUp
          ? [0, -2, 0]
          : isMusicBouncing
            ? [0, -1.9, 0, -0.9, 0]
            : 0,
        rotate: isMusicBouncing ? [-1.8, 1.8, -1.8] : 0,
      }}
      transition={{
        scale: { type: 'spring', stiffness: 400, damping: 24 },
        y: isWakingUp
          ? { duration: 0.3, ease: 'easeOut' }
          : isMusicBouncing
            ? { duration: 0.96, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.2 },
        rotate: isMusicBouncing
          ? { duration: 1.92, repeat: Infinity, ease: 'easeInOut' }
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

        {/* Dark Obsidian Chibi Dragon Silhouette + Thin Gradient Rim */}
        <path
          d={CHIBI_DRAGON_HEAD_PATH}
          fill="#070709"
          stroke={`url(#${rimGradId})`}
          strokeWidth={1.15}
          strokeLinejoin="round"
        />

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
                      : isDrowsy
                        ? 0.52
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
          </g>
        ))}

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
