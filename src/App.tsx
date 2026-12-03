import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  Cpu,
  Moon,
  Music,
  Pin,
  Settings,
  Timer,
  Volume,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CalendarSection } from './components/CalendarSection';
import { DragonBotAvatar } from './components/DragonBotAvatar';
import { FocusSection } from './components/FocusSection';
import { MediaSection } from './components/MediaSection';
import { SettingsPanel } from './components/SettingsPanel';
import { SystemSection } from './components/SystemSection';
import { useAgendaReminders } from './hooks/useAgendaReminders';
import { useCursorTracking } from './hooks/useCursorTracking';
import { usePomodoroTimer } from './hooks/usePomodoroTimer';
import { useSyncedLyrics } from './hooks/useSyncedLyrics';
import { useSystemVolume } from './hooks/useSystemVolume';
import { useThemeSettings } from './hooks/useThemeSettings';
import { useWindowContext } from './hooks/useWindowContext';
import { useWindowsMedia } from './hooks/useWindowsMedia';
import { HitRect, SectionTabId } from './types/dragonland';

const SECTION_TABS: Array<{
  id: SectionTabId;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'media', label: 'Media', Icon: Music },
  { id: 'calendar', label: 'Kalender', Icon: CalendarDays },
  { id: 'focus', label: 'Pomodoro', Icon: Timer },
  { id: 'system', label: 'System', Icon: Cpu },
];

const STANDBY_EQ_BARS = [
  { heights: ['28%', '92%', '44%', '80%', '28%'], duration: 0.76, delay: 0 },
  { heights: ['36%', '66%', '100%', '48%', '36%'], duration: 0.9, delay: 0.12 },
  { heights: ['24%', '86%', '38%', '95%', '24%'], duration: 0.68, delay: 0.06 },
  { heights: ['38%', '100%', '50%', '72%', '38%'], duration: 0.84, delay: 0.16 },
];

const CAPSULE_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.8,
};

function formatDigitalClock(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatMiniTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function toHitRect(el: HTMLElement | null): HitRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return {
    left: Math.round(r.left),
    top: Math.round(r.top),
    right: Math.round(r.right),
    bottom: Math.round(r.bottom),
  };
}

function sameRect(a: HitRect | null, b: HitRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.right === b.right &&
    a.bottom === b.bottom
  );
}

export function App() {
  const { cursor, idleSeconds } = useCursorTracking();
  const {
    settings,
    computed,
    selectPreset,
    setLayoutMode,
    setBackgroundColor,
    setAccentColor,
    setGlassOpacity,
    setShowMiniLyricsInIdle,
    setDefaultFocusMode,
    setAutoHideOnBrowse,
    resetTheme,
  } = useThemeSettings();

  const [now, setNow] = useState(() => new Date());
  const agenda = useAgendaReminders(now);
  const pomodoro = usePomodoroTimer();
  const media = useWindowsMedia();
  const sysVolume = useSystemVolume();
  const windowContext = useWindowContext();
  const lyrics = useSyncedLyrics(media.title, media.artist, media.position);

  const [activeTab, setActiveTab] = useState<SectionTabId>('media');
  const [showLyrics, setShowLyrics] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(
    () => settings.defaultFocusMode
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const capsuleRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);
  const isColorPickerOpenRef = useRef(false);
  const isPinnedRef = useRef(isPinned);
  const lastSentRef = useRef<{
    capsule: HitRect | null;
    settings: HitRect | null;
    isDragging: boolean;
  }>({ capsule: null, settings: null, isDragging: false });

  isPinnedRef.current = isPinned;

  const isExpanded = isHovered || isPinned || isSettingsOpen;
  const isVolumeHudVisible =
    !isExpanded && sysVolume.showVolumeHud && (!isFocusMode || isHovered);
  const isStealthPeek =
    !isExpanded &&
    !isVolumeHudVisible &&
    settings.autoHideOnBrowse &&
    windowContext.shouldAutoHide;
  const isSlimFocus =
    !isExpanded && !isVolumeHudVisible && !isStealthPeek && isFocusMode;

  const isFloating = computed.isFloating;
  const effectiveMuted = sysVolume.isMuted || sysVolume.level === 0;
  const clockLabel = formatDigitalClock(now);

  const isStandbyPlaying =
    !isExpanded &&
    !isVolumeHudVisible &&
    !isStealthPeek &&
    !isSlimFocus &&
    media.status === 'Playing';

  const hasStandbyLyric =
    isStandbyPlaying &&
    settings.showMiniLyricsInIdle &&
    lyrics.mode === 'synced' &&
    Boolean(lyrics.activeLyricText);

  const standbyMarqueeLabel = media.artist
    ? `${media.title}  —  ${media.artist}`
    : media.title || 'Playing';

  // Report settled bounding boxes of capsule + SettingsPanel to Electron main.ts
  const syncHitRects = useCallback(() => {
    const capsule = toHitRect(capsuleRef.current);
    const settingsRect = isSettingsOpen ? toHitRect(settingsRef.current) : null;
    const isDragging = isDraggingRef.current;

    const prev = lastSentRef.current;
    if (
      sameRect(prev.capsule, capsule) &&
      sameRect(prev.settings, settingsRect) &&
      prev.isDragging === isDragging
    ) {
      return;
    }

    lastSentRef.current = { capsule, settings: settingsRect, isDragging };
    window.dragonland?.updateHitRects({
      capsule,
      settings: settingsRect,
      isDragging,
    });
  }, [isSettingsOpen]);

  // Subscribe to hysteresis-protected hover state from Electron main.ts
  useEffect(() => {
    if (!window.dragonland) return;

    const unsubscribe = window.dragonland.onUiHoverChanged((hovering) => {
      setIsHovered(hovering);

      if (!hovering && !isPinnedRef.current && !isColorPickerOpenRef.current) {
        setIsSettingsOpen(false);
      }
    });

    return unsubscribe;
  }, []);

  // Sync hit rects cleanly after layout changes or ResizeObserver ticks (debounced)
  useEffect(() => {
    let rafOrTimer = window.setTimeout(syncHitRects, 30);

    const observer = new ResizeObserver(() => {
      window.clearTimeout(rafOrTimer);
      rafOrTimer = window.setTimeout(syncHitRects, 45);
    });

    if (capsuleRef.current) observer.observe(capsuleRef.current);
    if (isSettingsOpen && settingsRef.current) {
      observer.observe(settingsRef.current);
    }

    return () => {
      window.clearTimeout(rafOrTimer);
      observer.disconnect();
    };
  }, [
    syncHitRects,
    isExpanded,
    isVolumeHudVisible,
    isStealthPeek,
    isSettingsOpen,
    isFocusMode,
    isPinned,
    activeTab,
    showLyrics,
    isStandbyPlaying,
    settings.layoutMode,
    settings.preset,
  ]);

  // Track pointer dragging & release color picker flag safely on window focus
  const handleBeginPointerDrag = useCallback(() => {
    isDraggingRef.current = true;
    syncHitRects();
  }, [syncHitRects]);

  useEffect(() => {
    const endDrag = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      syncHitRects();
    };

    const handleWindowFocus = () => {
      if (!isColorPickerOpenRef.current) return;
      window.setTimeout(() => {
        isColorPickerOpenRef.current = false;
      }, 250);
    };

    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('blur', endDrag);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      window.removeEventListener('blur', endDrag);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [syncHitRects]);

  // Live digital clock update every second
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleTogglePin = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsPinned((prev) => {
      const next = !prev;
      if (next && isFocusMode) {
        setIsFocusMode(false);
      }
      return next;
    });
  };

  const handleToggleFocusMode = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsFocusMode((prev) => {
      const next = !prev;
      if (next) {
        setIsPinned(false);
        setIsSettingsOpen(false);
        setIsHovered(false);
      }
      return next;
    });
  };

  const handleStartPomodoroInFocus = useCallback(() => {
    pomodoro.startTimer();
    setIsPinned(false);
    setIsSettingsOpen(false);
    setIsHovered(false);
    setIsFocusMode(true);
  }, [pomodoro]);

  const handleToggleSettings = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsSettingsOpen((prev) => !prev);
  };

  const handleColorPickerActiveChange = useCallback((active: boolean) => {
    isColorPickerOpenRef.current = active;
  }, []);

  const handleResetSettings = useCallback(() => {
    resetTheme();
    setIsFocusMode(false);
  }, [resetTheme]);

  const handleNotchWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!isHovered && !isExpanded) return;
      if (e.deltaY === 0) return;
      const step = e.deltaY < 0 ? 4 : -4;
      sysVolume.adjustVolumeBy(step);
    },
    [isHovered, isExpanded, sysVolume]
  );

  // Ultra-minimalist proportions: Standby 170x32 (260x32 playing), Expanded 340px
  const targetWidth = isExpanded
    ? 340
    : isVolumeHudVisible
      ? 284
      : isStealthPeek
        ? 104
        : isSlimFocus
          ? 96
          : isStandbyPlaying
            ? 260
            : 170;

  const targetHeight = isExpanded
    ? activeTab === 'media'
      ? showLyrics
        ? 268
        : 186
      : activeTab === 'calendar'
        ? 236
        : 224
    : isVolumeHudVisible
      ? 40
      : isStealthPeek
        ? 8
        : isSlimFocus
          ? 22
          : 32;

  const targetMarginTop = isStealthPeek ? 0 : isFloating ? 10 : 0;

  const useAttachedShape = !isFloating || isStealthPeek;
  const topRadius = useAttachedShape
    ? 0
    : isExpanded
      ? 24
      : isVolumeHudVisible
        ? 20
        : isSlimFocus
          ? 11
          : 16;
  const bottomRadius = useAttachedShape
    ? isExpanded
      ? 20
      : isVolumeHudVisible
        ? 18
        : isStealthPeek
          ? 4
          : isSlimFocus
            ? 11
            : 18
    : isExpanded
      ? 24
      : isVolumeHudVisible
        ? 20
        : isSlimFocus
          ? 11
          : 16;

  const earSize = isStealthPeek ? 4 : isSlimFocus ? 8 : 14;
  const earBezierK = Number((earSize * 0.55228).toFixed(2));
  const earBezierC1 = Number((earSize - earBezierK).toFixed(2));

  const textPrimary = computed.isLightSurface
    ? 'text-slate-900'
    : 'text-white';

  const showTimerBadge =
    pomodoro.isRunning || pomodoro.secondsLeft < pomodoro.totalSeconds;

  const VolumeHudIcon = effectiveMuted
    ? VolumeX
    : sysVolume.level <= 35
      ? Volume
      : sysVolume.level <= 70
        ? Volume1
        : Volume2;

  const volumeBarColor = effectiveMuted ? '#EF4444' : computed.accent;

  return (
    /* Outer wrapper stays overflow-visible so shadows, ears, and Settings never clip */
    <div className="w-full h-full flex flex-col items-center justify-start overflow-visible pointer-events-none">
      <div className="relative flex flex-col items-center overflow-visible">
        {/* Hardware Notch / Floating Capsule */}
        <motion.div
          ref={capsuleRef}
          role="region"
          aria-label="System Notch"
          onWheel={handleNotchWheel}
          onAnimationComplete={syncHitRects}
          style={{
            ...computed.notchStyle,
            ...(useAttachedShape ? { border: 'none', boxShadow: 'none' } : {}),
          }}
          animate={{
            width: targetWidth,
            height: targetHeight,
            marginTop: targetMarginTop,
            borderTopLeftRadius: topRadius,
            borderTopRightRadius: topRadius,
            borderBottomLeftRadius: bottomRadius,
            borderBottomRightRadius: bottomRadius,
          }}
          transition={CAPSULE_SPRING}
          className={`pointer-events-auto relative overflow-visible ${
            computed.isGlass ? 'backdrop-blur-md' : ''
          }`}
        >
          {/* Concave Cubic-Bezier SVG Ears (Attached mode or Stealth Peek mode) */}
          {useAttachedShape && (
            <>
              <svg
                aria-hidden="true"
                width={earSize}
                height={earSize}
                viewBox={`0 0 ${earSize} ${earSize}`}
                className="pointer-events-none absolute top-0 overflow-visible"
                style={{ left: -earSize }}
              >
                <path
                  d={`M 0 0 L ${earSize} 0 L ${earSize} ${earSize} C ${earSize} ${earBezierC1} ${earBezierK} 0 0 0 Z`}
                  fill={computed.background}
                />
                <path
                  d={`M 0 0.5 C ${earBezierK} 0.5 ${earSize + 0.5} ${earBezierC1 + 0.5} ${earSize + 0.5} ${earSize}`}
                  fill="none"
                  stroke={computed.borderColor}
                  strokeWidth={1}
                />
              </svg>

              <svg
                aria-hidden="true"
                width={earSize}
                height={earSize}
                viewBox={`0 0 ${earSize} ${earSize}`}
                className="pointer-events-none absolute top-0 overflow-visible"
                style={{ right: -earSize }}
              >
                <path
                  d={`M 0 0 L ${earSize} 0 C ${earBezierC1} 0 0 ${earBezierC1} 0 ${earSize} Z`}
                  fill={computed.background}
                />
                <path
                  d={`M ${earSize} 0.5 C ${earBezierC1} 0.5 -0.5 ${earBezierC1 + 0.5} -0.5 ${earSize}`}
                  fill="none"
                  stroke={computed.borderColor}
                  strokeWidth={1}
                />
              </svg>

              {/* Seamless border overlay starting at y = earSize */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0"
                style={{
                  top: Math.min(earSize, targetHeight),
                  borderLeft: `1px solid ${computed.borderColor}`,
                  borderRight: `1px solid ${computed.borderColor}`,
                  borderBottom: `1px solid ${computed.borderColor}`,
                  borderTop: 'none',
                  borderBottomLeftRadius: 'inherit',
                  borderBottomRightRadius: 'inherit',
                }}
              />
            </>
          )}

          {/* Inner content frame */}
          <div
            className={`w-full h-full flex overflow-hidden ${
              isStealthPeek
                ? 'items-center justify-center px-3'
                : isSlimFocus
                  ? 'items-center justify-center px-2 gap-1.5'
                  : isExpanded
                    ? 'flex-col'
                    : 'items-center justify-between px-3.5 gap-2'
            }`}
            style={{
              borderTopLeftRadius: 'inherit',
              borderTopRightRadius: 'inherit',
              borderBottomLeftRadius: 'inherit',
              borderBottomRightRadius: 'inherit',
            }}
          >
            {/* STEALTH PEEK */}
            {isStealthPeek && (
              <div className="flex items-center justify-center w-full">
                <span
                  className="w-7 h-[2px] rounded-full opacity-75"
                  style={{
                    backgroundColor: computed.accent,
                  }}
                />
              </div>
            )}

            {/* VOLUME HUD */}
            {isVolumeHudVisible && (
              <div className="flex items-center justify-between gap-2.5 w-full">
                <DragonBotAvatar
                  cursor={cursor}
                  idleSeconds={idleSeconds}
                  isHovered={isHovered}
                  isExpanded={false}
                  isFocusMode={isFocusMode}
                  isSlim={false}
                  isMuted={effectiveMuted}
                  isPlaying={media.status === 'Playing'}
                  isVolumeActive={true}
                  accentColor={volumeBarColor}
                  isLightSurface={computed.isLightSurface}
                />

                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <VolumeHudIcon
                    strokeWidth={1.75}
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: volumeBarColor }}
                  />

                  <div
                    className={`h-1 flex-1 rounded-full overflow-hidden ${
                      computed.isLightSurface
                        ? 'bg-slate-900/12'
                        : 'bg-white/12'
                    }`}
                  >
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: volumeBarColor }}
                      animate={{
                        width: `${effectiveMuted ? 0 : sysVolume.level}%`,
                      }}
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 26,
                      }}
                    />
                  </div>

                  <span
                    className={`text-[11px] font-medium tabular-nums w-7 text-right shrink-0 ${textPrimary}`}
                    style={effectiveMuted ? { color: '#EF4444' } : undefined}
                  >
                    {effectiveMuted ? 'Mute' : `${sysVolume.level}%`}
                  </span>
                </div>
              </div>
            )}

            {/* SLIM FOCUS MODE */}
            {isSlimFocus && (
              <>
                <DragonBotAvatar
                  cursor={cursor}
                  idleSeconds={idleSeconds}
                  isHovered={isHovered}
                  isExpanded={false}
                  isFocusMode={isFocusMode}
                  isSlim={true}
                  isMuted={effectiveMuted}
                  isPlaying={media.status === 'Playing'}
                  accentColor={computed.accent}
                  isLightSurface={computed.isLightSurface}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: computed.accent,
                  }}
                />
              </>
            )}

            {/* STANDBY (COMPACT: Strictly 2 elements idle, 3 elements playing) */}
            {!isExpanded &&
              !isVolumeHudVisible &&
              !isStealthPeek &&
              !isSlimFocus && (
                <>
                  <DragonBotAvatar
                    cursor={cursor}
                    idleSeconds={idleSeconds}
                    isHovered={isHovered}
                    isExpanded={false}
                    isFocusMode={isFocusMode}
                    isSlim={false}
                    isMuted={effectiveMuted}
                    isPlaying={media.status === 'Playing'}
                    accentColor={computed.accent}
                    isLightSurface={computed.isLightSurface}
                  />

                  {isStandbyPlaying && (
                    <div
                      className="flex-1 min-w-0 overflow-hidden px-1"
                      style={{
                        maskImage:
                          'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
                        WebkitMaskImage:
                          'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
                      }}
                    >
                      {hasStandbyLyric ? (
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.p
                            key={lyrics.activeLyricText}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className={`text-[10.5px] font-medium truncate text-center ${textPrimary}`}
                            title={lyrics.activeLyricText}
                          >
                            {lyrics.activeLyricText}
                          </motion.p>
                        </AnimatePresence>
                      ) : (
                        <div className="w-full overflow-hidden whitespace-nowrap">
                          <motion.div
                            key={standbyMarqueeLabel}
                            className="inline-flex items-center gap-8"
                            animate={{ x: ['0%', '-50%'] }}
                            transition={{
                              duration: Math.max(
                                8,
                                standbyMarqueeLabel.length * 0.28
                              ),
                              repeat: Infinity,
                              ease: 'linear',
                            }}
                          >
                            <span
                              className={`text-[10.5px] font-medium ${textPrimary}`}
                            >
                              {standbyMarqueeLabel}
                            </span>
                            <span
                              className={`text-[10.5px] font-medium ${textPrimary}`}
                              aria-hidden="true"
                            >
                              {standbyMarqueeLabel}
                            </span>
                          </motion.div>
                        </div>
                      )}
                    </div>
                  )}

                  {isStandbyPlaying ? (
                    <div
                      className="flex items-end gap-[2px] h-3 shrink-0"
                      aria-hidden="true"
                    >
                      {STANDBY_EQ_BARS.map((bar, idx) => (
                        <motion.span
                          key={idx}
                          className="w-[2px] rounded-full"
                          style={{
                            backgroundColor: computed.accent,
                            boxShadow: !effectiveMuted
                              ? `0 0 6px ${computed.accent}66`
                              : 'none',
                          }}
                          animate={
                            !effectiveMuted
                              ? { height: bar.heights }
                              : { height: '22%' }
                          }
                          transition={
                            !effectiveMuted
                              ? {
                                  duration: bar.duration,
                                  repeat: Infinity,
                                  ease: 'easeInOut',
                                  delay: bar.delay,
                                }
                              : { duration: 0.2 }
                          }
                        />
                      ))}
                    </div>
                  ) : (
                    <span
                      className={`text-[12px] font-medium tabular-nums tracking-tight shrink-0 ${textPrimary}`}
                    >
                      {clockLabel}
                    </span>
                  )}
                </>
              )}

            {/* EXPANDED MODE (340px width, borderless whitespace, quiet header, 26px bottom bar) */}
            {isExpanded && (
              <>
                {/* Quiet Thin Header: Avatar left, 3 borderless muted icons right */}
                <header className="flex items-center justify-between px-5 pt-3 pb-1 shrink-0">
                  <div className="flex items-center gap-2">
                    <DragonBotAvatar
                      cursor={cursor}
                      idleSeconds={idleSeconds}
                      isHovered={isHovered}
                      isExpanded={isExpanded}
                      isFocusMode={isFocusMode}
                      isSlim={false}
                      isMuted={effectiveMuted}
                      isPlaying={media.status === 'Playing'}
                      accentColor={computed.accent}
                      isLightSurface={computed.isLightSurface}
                    />
                    {showTimerBadge && (
                      <span
                        className="text-[10px] font-medium tabular-nums"
                        style={{ color: computed.accent }}
                      >
                        {formatMiniTimer(pomodoro.secondsLeft)}
                      </span>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-2.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={handleToggleFocusMode}
                      aria-label="Focus Mode"
                      title={isFocusMode ? 'Keluar Focus Mode' : 'Focus Mode'}
                      className={`p-0.5 transition-colors cursor-pointer ${
                        isFocusMode
                          ? ''
                          : computed.isLightSurface
                            ? 'text-slate-500 hover:text-slate-900'
                            : 'text-white/35 hover:text-white/90'
                      }`}
                      style={isFocusMode ? { color: computed.accent } : undefined}
                    >
                      <Moon strokeWidth={1.75} className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleTogglePin}
                      aria-label="Pin"
                      title={isPinned ? 'Lepas Pin' : 'Pin terbuka'}
                      className={`p-0.5 transition-colors cursor-pointer ${
                        isPinned
                          ? ''
                          : computed.isLightSurface
                            ? 'text-slate-500 hover:text-slate-900'
                            : 'text-white/35 hover:text-white/90'
                      }`}
                      style={isPinned ? { color: computed.accent } : undefined}
                    >
                      <Pin strokeWidth={1.75} className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleSettings}
                      aria-label="Settings"
                      title="Pengaturan"
                      className={`p-0.5 transition-colors cursor-pointer ${
                        isSettingsOpen
                          ? ''
                          : computed.isLightSurface
                            ? 'text-slate-500 hover:text-slate-900'
                            : 'text-white/35 hover:text-white/90'
                      }`}
                      style={
                        isSettingsOpen ? { color: computed.accent } : undefined
                      }
                    >
                      <Settings strokeWidth={1.75} className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </header>

                {/* Open, Divider-Free Main Content */}
                <main className="flex-1 min-h-0 px-5 py-2 flex items-center">
                  <AnimatePresence mode="wait" initial={false}>
                    {activeTab === 'media' && (
                      <motion.div
                        key="tab-media"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <MediaSection
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          title={media.title}
                          artist={media.artist}
                          sourceApp={media.sourceApp}
                          hasActiveSession={media.hasActiveSession}
                          status={media.status}
                          position={media.position}
                          duration={media.duration}
                          volume={sysVolume.level}
                          isMuted={sysVolume.isMuted}
                          showLyrics={showLyrics}
                          lyricsMode={lyrics.mode}
                          syncedLines={lyrics.syncedLines}
                          plainLines={lyrics.plainLines}
                          activeLyricIndex={lyrics.activeIndex}
                          isLyricsLoading={lyrics.isLoading}
                          onTogglePlay={media.togglePlay}
                          onNext={media.nextTrack}
                          onPrev={media.prevTrack}
                          onSeek={media.seekTo}
                          onChangeVolume={(val) =>
                            sysVolume.setWindowsVolume(val)
                          }
                          onToggleMute={sysVolume.toggleMute}
                          onToggleLyrics={() => setShowLyrics((s) => !s)}
                          onBeginPointerDrag={handleBeginPointerDrag}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'calendar' && (
                      <motion.div
                        key="tab-calendar"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <CalendarSection
                          now={now}
                          items={agenda.items}
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          onAddAgenda={agenda.addAgenda}
                          onToggleAgenda={agenda.toggleAgenda}
                          onDeleteAgenda={agenda.deleteAgenda}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'focus' && (
                      <motion.div
                        key="tab-focus"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <FocusSection
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          pomodoroMode={pomodoro.mode}
                          customMinutes={pomodoro.customMinutes}
                          totalSeconds={pomodoro.totalSeconds}
                          secondsLeft={pomodoro.secondsLeft}
                          isRunning={pomodoro.isRunning}
                          onSelectPreset={pomodoro.selectPreset}
                          onToggleRunning={pomodoro.toggleRunning}
                          onResetTimer={pomodoro.resetTimer}
                          onStartAndFocusMode={handleStartPomodoroInFocus}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'system' && (
                      <motion.div
                        key="tab-system"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <SystemSection
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </main>

                {/* Ultra-Slim Bottom Navigation Bar (26px, no thick border, icon + glowing accent dot) */}
                <nav
                  aria-label="Navigasi Section"
                  onClick={(e) => e.stopPropagation()}
                  className="h-[26px] shrink-0 px-6 pb-1 flex items-center justify-center gap-8"
                >
                  {SECTION_TABS.map(({ id, label, Icon }) => {
                    const active = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab(id);
                        }}
                        title={label}
                        aria-label={label}
                        className={`relative h-full px-2 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                          active
                            ? textPrimary
                            : computed.isLightSurface
                              ? 'text-slate-400 hover:text-slate-700'
                              : 'text-white/35 hover:text-white/80'
                        }`}
                      >
                        <Icon strokeWidth={1.75} className="w-3.5 h-3.5" />
                        {active && (
                          <span
                            className="absolute bottom-[1px] w-1 h-1 rounded-full"
                            style={{
                              backgroundColor: computed.accent,
                              boxShadow: `0 0 6px ${computed.accent}`,
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </nav>
              </>
            )}
          </div>
        </motion.div>

        {/* Settings Dropdown Popover directly under the Notch / Island */}
        <AnimatePresence>
          {isSettingsOpen && (
            <SettingsPanel
              panelRef={settingsRef}
              settings={settings}
              accentColor={computed.accent}
              isGlass={computed.isGlass}
              isLightSurface={computed.isLightSurface}
              panelStyle={computed.panelStyle}
              onSelectPreset={selectPreset}
              onSelectLayoutMode={setLayoutMode}
              onChangeBackgroundColor={setBackgroundColor}
              onChangeAccentColor={setAccentColor}
              onChangeGlassOpacity={setGlassOpacity}
              onToggleMiniLyricsInIdle={setShowMiniLyricsInIdle}
              onToggleDefaultFocusMode={setDefaultFocusMode}
              onToggleAutoHideOnBrowse={setAutoHideOnBrowse}
              onResetTheme={handleResetSettings}
              onClose={() => {
                isColorPickerOpenRef.current = false;
                setIsSettingsOpen(false);
              }}
              onBeginPointerDrag={handleBeginPointerDrag}
              onLayoutUpdate={syncHitRects}
              onColorPickerActiveChange={handleColorPickerActiveChange}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default App;
