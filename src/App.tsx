import React, {
  CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  CalendarDays,
  Cpu,
  Moon,
  MoonStar,
  Music,
  Pin,
  Pipette,
  Settings,
  Square,
  Timer,
  Volume,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { CalendarSection } from './components/CalendarSection';
import { DragonBotAvatar } from './components/DragonBotAvatar';
import { FocusSection } from './components/FocusSection';
import { MediaSection } from './components/MediaSection';
import { PrayerSection } from './components/PrayerSection';
import { SatellitePill } from './components/SatellitePills';
import { SystemSection } from './components/SystemSection';
import {
  AudioWaveformBars,
  CircularBatteryRing,
} from './components/TelemetryPrimitives';
import { adzanPlayer } from './utils/adzanAudio';
import { useAgendaReminders } from './hooks/useAgendaReminders';
import { useCursorTracking } from './hooks/useCursorTracking';
import { usePomodoroTimer } from './hooks/usePomodoroTimer';
import { usePrayerSchedule } from './hooks/usePrayerSchedule';
import { useSyncedLyrics } from './hooks/useSyncedLyrics';
import { useSystemStats } from './hooks/useSystemStats';
import { useSystemVolume } from './hooks/useSystemVolume';
import { useTelemetry } from './hooks/useTelemetry';
import { useThemeSettings } from './hooks/useThemeSettings';
import { useWindowContext } from './hooks/useWindowContext';
import { useWindowsMedia } from './hooks/useWindowsMedia';
import {
  HitRect,
  SatelliteId,
  SectionTabId,
  TodoItem,
  WindowsNotificationPayload,
} from './types/dragonland';

function readFirstPendingTodo(): string | null {
  try {
    const raw = window.localStorage.getItem('dragonland_todos_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const firstPending = parsed.find(
      (t): t is TodoItem =>
        Boolean(t) && typeof t.text === 'string' && !t.done && t.text.trim().length > 0
    );
    return firstPending ? firstPending.text.trim() : null;
  } catch {
    return null;
  }
}

const SECTION_TABS: Array<{
  id: SectionTabId;
  label: string;
  Icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    style?: CSSProperties;
  }>;
}> = [
  { id: 'media', label: 'Media', Icon: Music },
  { id: 'calendar', label: 'Kalender', Icon: CalendarDays },
  { id: 'prayer', label: 'Sholat', Icon: MoonStar },
  { id: 'focus', label: 'Pomodoro', Icon: Timer },
  { id: 'system', label: 'System', Icon: Cpu },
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
  const { settings, computed } = useThemeSettings();

  const [now, setNow] = useState(() => new Date());
  const agenda = useAgendaReminders(now);
  const prayerSchedule = usePrayerSchedule(
    settings.prayerEnabled,
    settings.prayerCity,
    now
  );
  const pomodoro = usePomodoroTimer();
  const media = useWindowsMedia();
  const sysVolume = useSystemVolume();
  const sysStats = useSystemStats();
  const { telemetry, wifiConnectedToast } = useTelemetry();
  const windowContext = useWindowContext();
  const lyrics = useSyncedLyrics(media.title, media.artist, media.position);

  const [activeTab, setActiveTab] = useState<SectionTabId>('media');
  const [showLyrics, setShowLyrics] = useState(false);
  const [isAdzanPlaying, setIsAdzanPlaying] = useState(false);
  const [mediaAuroraColors, setMediaAuroraColors] = useState<{
    primary: string;
    secondary: string;
  } | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(
    () => settings.defaultFocusMode
  );
  const [topPendingTodo, setTopPendingTodo] = useState<string | null>(
    readFirstPendingTodo
  );
  const [copiedToast, setCopiedToast] = useState<{
    text: string;
    swatch: string;
  } | null>(null);
  const [windowsNotifToast, setWindowsNotifToast] =
    useState<WindowsNotificationPayload | null>(null);
  const copiedToastTimerRef = useRef<number | null>(null);
  const windowsNotifTimerRef = useRef<number | null>(null);
  const notifEnabledRef = useRef(settings.windowsNotificationsEnabled);
  const focusModeRef = useRef(isFocusMode);
  notifEnabledRef.current = settings.windowsNotificationsEnabled;
  focusModeRef.current = isFocusMode;

  const capsuleRef = useRef<HTMLDivElement | null>(null);
  const satelliteElsRef = useRef<Partial<Record<SatelliteId, HTMLElement | null>>>({});
  const isDraggingRef = useRef(false);
  const isPinnedRef = useRef(isPinned);
  const lastSentRef = useRef<{
    capsule: HitRect | null;
    satellites: HitRect[];
    settings: HitRect | null;
    isDragging: boolean;
    scale: number;
  }>({
    capsule: null,
    satellites: [],
    settings: null,
    isDragging: false,
    scale: settings.notchScale,
  });

  isPinnedRef.current = isPinned;

  const isExpanded = isHovered || isPinned;
  const isFloating = computed.isFloating;
  const effectiveMuted = sysVolume.isMuted || sysVolume.level === 0;
  const clockLabel = formatDigitalClock(now);

  const reminderPillText = pomodoro.isRunning
    ? formatMiniTimer(pomodoro.secondsLeft)
    : settings.prayerEnabled && prayerSchedule.nextPrayer
      ? `${prayerSchedule.nextPrayer.name} · ${prayerSchedule.nextPrayer.countdownLabel}`
      : agenda.nextAgenda
        ? `${agenda.nextAgenda.title} · ${agenda.nextAgenda.countdownLabel}`
        : topPendingTodo ?? '';

  const candidateSatellites: SatelliteId[] = [];
  if (settings.satellites.wifi) {
    candidateSatellites.push('wifi');
  }
  if (settings.satellites.reminder && reminderPillText) {
    candidateSatellites.push('reminder');
  }

  const visibleSatellites = candidateSatellites.slice(0, settings.maxSatellites);
  const wifiHandledByPill =
    visibleSatellites.includes('wifi') &&
    !(settings.autoHideMode !== 'off' && windowContext.shouldAutoHide) &&
    !isFocusMode;

  useEffect(() => {
    if (
      settings.autoLyrics &&
      media.hasActiveSession &&
      lyrics.mode === 'synced' &&
      lyrics.syncedLines.length > 0
    ) {
      setShowLyrics(true);
    }
  }, [
    settings.autoLyrics,
    media.hasActiveSession,
    media.title,
    lyrics.mode,
    lyrics.syncedLines.length,
  ]);

  const activeCapsuleToast = copiedToast
    ? {
        text: copiedToast.text,
        subText: '',
        swatch: copiedToast.swatch,
        kind: 'color' as const,
      }
    : windowsNotifToast
      ? {
          text: windowsNotifToast.title || windowsNotifToast.appName,
          subText: windowsNotifToast.body
            ? `${windowsNotifToast.appName} • ${windowsNotifToast.body}`
            : windowsNotifToast.appName,
          swatch: undefined,
          kind: 'notif' as const,
        }
      : wifiConnectedToast && !wifiHandledByPill
        ? {
            text: `Terhubung • ${wifiConnectedToast.ssid}`,
            subText: '',
            swatch: undefined,
            kind: 'wifi' as const,
          }
        : settings.prayerEnabled && prayerSchedule.activeAdzan
          ? {
              text: `Waktu ${prayerSchedule.activeAdzan.name} telah tiba`,
              subText: `${prayerSchedule.city} · ${prayerSchedule.activeAdzan.time}`,
              swatch: undefined,
              kind: 'adzan' as const,
            }
          : null;

  const isToastOverlayVisible = !isExpanded && Boolean(activeCapsuleToast);
  const isVolumeHudVisible =
    !isExpanded &&
    !isToastOverlayVisible &&
    sysVolume.showVolumeHud &&
    (!isFocusMode || isHovered);
  const isStealthPeek =
    !isExpanded &&
    !isToastOverlayVisible &&
    !isVolumeHudVisible &&
    settings.autoHideMode !== 'off' &&
    windowContext.shouldAutoHide;
  const isSlimFocus =
    !isExpanded &&
    !isToastOverlayVisible &&
    !isVolumeHudVisible &&
    !isStealthPeek &&
    isFocusMode;

  const isStandbyPlaying =
    !isExpanded &&
    !isToastOverlayVisible &&
    !isVolumeHudVisible &&
    !isStealthPeek &&
    !isSlimFocus &&
    media.status === 'Playing';

  const showStandbyLyricsStrip =
    isStandbyPlaying && settings.showMiniLyricsInIdle;

  const hasStandbyLyric =
    showStandbyLyricsStrip &&
    lyrics.mode === 'synced' &&
    Boolean(lyrics.activeLyricText);

  const standbyMarqueeLabel = media.artist
    ? `${media.title}  —  ${media.artist}`
    : media.title || 'Playing';
  const showSatellites =
    !isExpanded &&
    !isToastOverlayVisible &&
    !isVolumeHudVisible &&
    !isStealthPeek &&
    !isSlimFocus &&
    visibleSatellites.length > 0;

  const leftSatellites = showSatellites
    ? visibleSatellites.filter((_, idx) => idx % 2 === 1)
    : [];
  const rightSatellites = showSatellites
    ? visibleSatellites.filter((_, idx) => idx % 2 === 0)
    : [];

  const registerSatelliteRef = useCallback(
    (id: SatelliteId, el: HTMLElement | null) => {
      satelliteElsRef.current[id] = el;
    },
    []
  );

  // Report settled bounding boxes of center capsule + active satellite pills to Electron main.ts
  const syncHitRects = useCallback(() => {
    const capsule = toHitRect(capsuleRef.current);
    const satellites: HitRect[] = showSatellites
      ? visibleSatellites
          .map((id) => toHitRect(satelliteElsRef.current[id] ?? null))
          .filter((r): r is HitRect => r !== null)
      : [];
    const settingsRect: HitRect | null = null;
    const isDragging = isDraggingRef.current;
    const scale = settings.notchScale;

    const prev = lastSentRef.current;
    const sameSatellites =
      prev.satellites.length === satellites.length &&
      prev.satellites.every((r, idx) => sameRect(r, satellites[idx] ?? null));

    if (
      sameRect(prev.capsule, capsule) &&
      sameSatellites &&
      sameRect(prev.settings, settingsRect) &&
      prev.isDragging === isDragging &&
      prev.scale === scale
    ) {
      return;
    }

    lastSentRef.current = {
      capsule,
      satellites,
      settings: settingsRect,
      isDragging,
      scale,
    };
    window.dragonland?.updateHitRects({
      capsule,
      satellites,
      settings: settingsRect,
      isDragging,
      scale,
    });
  }, [settings.notchScale, showSatellites, visibleSatellites]);

  // Subscribe to hysteresis-protected hover state from Electron main.ts
  useEffect(() => {
    if (!window.dragonland) return;

    const unsubscribe = window.dragonland.onUiHoverChanged((hovering) => {
      setIsHovered(hovering);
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
    for (const id of visibleSatellites) {
      const satEl = satelliteElsRef.current[id];
      if (satEl) observer.observe(satEl);
    }

    return () => {
      window.clearTimeout(rafOrTimer);
      observer.disconnect();
    };
  }, [
    syncHitRects,
    isExpanded,
    isToastOverlayVisible,
    isVolumeHudVisible,
    isStealthPeek,
    isFocusMode,
    isPinned,
    activeTab,
    showLyrics,
    isStandbyPlaying,
    showSatellites,
    visibleSatellites.join(','),
    telemetry.batteryPercent,
    telemetry.pingMs,
    telemetry.networkName,
    wifiConnectedToast,
    windowsNotifToast,
    settings.layoutMode,
    settings.preset,
    settings.standbyDisplayMode,
    settings.standbyWidth,
    settings.notchScale,
    settings.dualToneGlow,
    settings.auraIntensity,
    settings.autoLyrics,
    settings.glowMode,
    settings.prayerEnabled,
  ]);

  // Track pointer dragging release safely on window focus/blur
  useEffect(() => {
    const endDrag = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      syncHitRects();
    };

    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('blur', endDrag);

    return () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      window.removeEventListener('blur', endDrag);
    };
  }, [syncHitRects]);

  // Sync top pending To-Do item for Reminder satellite pill
  useEffect(() => {
    const syncTodo = () => setTopPendingTodo(readFirstPendingTodo());
    window.addEventListener('dragonland-todos-updated', syncTodo);
    window.addEventListener('storage', syncTodo);
    return () => {
      window.removeEventListener('dragonland-todos-updated', syncTodo);
      window.removeEventListener('storage', syncTodo);
    };
  }, []);

  // Screen Eyedropper handler -> pick HEX color, copy to clipboard, and show short toast
  const handlePickScreenColor = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!window.EyeDropper) {
        setCopiedToast({ text: 'Eyedropper unsupported', swatch: '#EF4444' });
        if (copiedToastTimerRef.current !== null) {
          window.clearTimeout(copiedToastTimerRef.current);
        }
        copiedToastTimerRef.current = window.setTimeout(() => {
          setCopiedToast(null);
        }, 2500);
        return;
      }

      isDraggingRef.current = true;
      syncHitRects();

      try {
        window.focus();
        const dropper = new window.EyeDropper();
        const result = await dropper.open();
        const hex = result.sRGBHex.toUpperCase();

        const copiedByElectron =
          await window.dragonland?.copyToClipboard(hex);
        if (!copiedByElectron) {
          await navigator.clipboard?.writeText(hex);
        }

        setCopiedToast({ text: `Copied ${hex}`, swatch: hex });
        if (copiedToastTimerRef.current !== null) {
          window.clearTimeout(copiedToastTimerRef.current);
        }
        copiedToastTimerRef.current = window.setTimeout(() => {
          setCopiedToast(null);
          copiedToastTimerRef.current = null;
        }, 2800);
      } catch {
        // User pressed Esc or aborted screen color picking
      } finally {
        isDraggingRef.current = false;
        syncHitRects();
      }
    },
    [syncHitRects]
  );

  // Sync real-time Adzan playback & Tray Focus Mode shortcut
  useEffect(() => {
    setIsAdzanPlaying(adzanPlayer.isPlaying());
    const unsubAudio = adzanPlayer.subscribe(() => {
      setIsAdzanPlaying(adzanPlayer.isPlaying());
    });
    const unsubTrayFocus = window.dragonland?.onToggleFocusRequested(() => {
      setIsFocusMode((prev) => {
        const next = !prev;
        if (next) {
          setIsPinned(false);
          setIsHovered(false);
        }
        return next;
      });
    });

    return () => {
      unsubAudio();
      unsubTrayFocus?.();
      adzanPlayer.stop();
    };
  }, []);

  useEffect(() => {
    if (!settings.prayerEnabled && activeTab === 'prayer') {
      setActiveTab('media');
    }
    if (!settings.prayerEnabled) {
      adzanPlayer.stop();
    }
  }, [settings.prayerEnabled, activeTab]);

  useEffect(() => {
    if (!settings.prayerEnabled || !prayerSchedule.activeAdzan) return;
    if (settings.adzanAudioEnabled) {
      adzanPlayer.play(settings.adzanVolume);
    }
  }, [
    prayerSchedule.activeAdzan,
    settings.prayerEnabled,
    settings.adzanAudioEnabled,
    settings.adzanVolume,
  ]);

  const handleStopAdzan = useCallback(() => {
    adzanPlayer.stop();
    prayerSchedule.dismissAdzan();
  }, [prayerSchedule]);

  // Windows Toast Notification Listener (active when enabled and not in Focus Mode)
  useEffect(() => {
    const api = window.dragonland;
    if (!api?.onWindowsNotification) return;

    return api.onWindowsNotification((notif) => {
      if (!notifEnabledRef.current || focusModeRef.current) return;
      setWindowsNotifToast(notif);
      if (windowsNotifTimerRef.current !== null) {
        window.clearTimeout(windowsNotifTimerRef.current);
      }
      windowsNotifTimerRef.current = window.setTimeout(() => {
        setWindowsNotifToast(null);
        windowsNotifTimerRef.current = null;
      }, 3500);
    });
  }, []);

  // Automatically dismiss active Windows notification banner if Focus Mode turns ON or toggle turns OFF
  useEffect(() => {
    if (isFocusMode || !settings.windowsNotificationsEnabled) {
      if (windowsNotifTimerRef.current !== null) {
        window.clearTimeout(windowsNotifTimerRef.current);
        windowsNotifTimerRef.current = null;
      }
      setWindowsNotifToast(null);
    }
  }, [isFocusMode, settings.windowsNotificationsEnabled]);

  // Live digital clock update every second
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => {
      window.clearInterval(timer);
      if (copiedToastTimerRef.current !== null) {
        window.clearTimeout(copiedToastTimerRef.current);
      }
      if (windowsNotifTimerRef.current !== null) {
        window.clearTimeout(windowsNotifTimerRef.current);
      }
    };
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
        setIsHovered(false);
      }
      return next;
    });
  };

  const handleStartPomodoroInFocus = useCallback(() => {
    pomodoro.startTimer();
    setIsPinned(false);
    setIsHovered(false);
    setIsFocusMode(true);
  }, [pomodoro]);

  const handleOpenSettings = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.dragonland?.openSettings();
  };

  const handleNotchWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!isHovered && !isExpanded) return;
      if (e.deltaY === 0) return;
      const step = e.deltaY < 0 ? 4 : -4;
      sysVolume.adjustVolumeBy(step);
    },
    [isHovered, isExpanded, sysVolume]
  );

  const scale = settings.notchScale;
  const sc = (px: number) => Math.round(px * scale);
  const scaleFs = (px: number) => `${(px * scale).toFixed(1)}px`;
  const baseExpandedWidth =
    activeTab === 'media'
      ? showLyrics
        ? 492
        : 340
      : activeTab === 'focus'
        ? 372
        : 340;

  const isChibiCompanionStandby =
    settings.standbyDisplayMode === 'chibi-companion';

  const visibleTabs = settings.prayerEnabled
    ? SECTION_TABS
    : SECTION_TABS.filter((tab) => tab.id !== 'prayer');

  // Sleek 34px hardware Standby proportions & balanced Media / Split Lyrics / Prayer Expanded geometry
  const targetWidth = isExpanded
    ? sc(baseExpandedWidth)
    : isToastOverlayVisible
      ? activeCapsuleToast?.kind === 'notif'
        ? sc(296)
        : activeCapsuleToast?.kind === 'adzan'
          ? sc(320)
          : sc(240)
      : isVolumeHudVisible
        ? sc(284)
        : isStealthPeek
          ? sc(104)
          : isSlimFocus
            ? sc(96)
            : showStandbyLyricsStrip
              ? sc(Math.max(240, settings.standbyWidth))
              : isChibiCompanionStandby
                ? sc(Math.max(198, settings.standbyWidth))
                : sc(Math.max(168, settings.standbyWidth));

  const targetHeight = isExpanded
    ? activeTab === 'media'
      ? showLyrics
        ? sc(220)
        : sc(204)
      : activeTab === 'prayer'
        ? sc(256)
        : activeTab === 'calendar'
          ? sc(242)
          : activeTab === 'focus'
            ? sc(242)
            : sc(238)
    : isToastOverlayVisible
      ? activeCapsuleToast?.kind === 'notif' ||
        activeCapsuleToast?.kind === 'adzan'
        ? sc(44)
        : sc(34)
      : isVolumeHudVisible
        ? sc(40)
        : isStealthPeek
          ? Math.max(6, sc(8))
          : isSlimFocus
            ? sc(22)
            : sc(34);

  const targetMarginTop = isStealthPeek ? 0 : isFloating ? 10 : 0;

  const useAttachedShape = !isFloating || isStealthPeek;
  const topRadius = useAttachedShape
    ? 0
    : isExpanded
      ? sc(24)
      : isVolumeHudVisible
        ? sc(20)
        : isSlimFocus
          ? sc(11)
          : activeCapsuleToast?.kind === 'notif'
            ? sc(22)
            : sc(17);
  const bottomRadius = useAttachedShape
    ? isStealthPeek
      ? Math.max(3, sc(4))
      : isSlimFocus
        ? sc(11)
        : sc(18)
    : isExpanded
      ? sc(24)
      : isVolumeHudVisible
        ? sc(20)
        : isSlimFocus
          ? sc(11)
          : activeCapsuleToast?.kind === 'notif'
            ? sc(22)
            : sc(17);

  const earSize = isStealthPeek
    ? Math.max(3, sc(4))
    : isSlimFocus
      ? sc(8)
      : targetHeight <= sc(36)
        ? sc(12)
        : sc(14);
  const earBezierK = Number((earSize * 0.55228).toFixed(2));
  const earBezierC1 = Number((earSize - earBezierK).toFixed(2));
  const auraColors = !isStealthPeek ? computed.auraColors : null;
  const bodyRimTop = Math.min(earSize, targetHeight);
  const leftEarFillPath = `M 0 0 L ${earSize} 0 L ${earSize} ${earSize} C ${earSize} ${earBezierC1} ${earBezierK} 0 0 0 Z`;
  const leftEarStrokePath = `M 0 0.5 C ${earBezierK} 0.5 ${earSize + 0.5} ${earBezierC1 + 0.5} ${earSize + 0.5} ${earSize}`;
  const rightEarFillPath = `M 0 0 L ${earSize} 0 C ${earBezierC1} 0 0 ${earBezierC1} 0 ${earSize} Z`;
  const rightEarStrokePath = `M ${earSize} 0.5 C ${earBezierC1} 0.5 -0.5 ${earBezierC1 + 0.5} -0.5 ${earSize}`;

  const renderEar = (side: 'left' | 'right') => {
    const isLeft = side === 'left';
    return (
      <svg
        aria-hidden="true"
        width={earSize}
        height={earSize}
        viewBox={`0 0 ${earSize} ${earSize}`}
        className="pointer-events-none absolute top-0 overflow-visible z-10"
        style={isLeft ? { left: -earSize } : { right: -earSize }}
      >
        <path
          d={isLeft ? leftEarFillPath : rightEarFillPath}
          fill={computed.background}
        />
        <path
          d={isLeft ? leftEarStrokePath : rightEarStrokePath}
          fill="none"
          stroke={computed.borderColor}
          strokeWidth={1}
        />
      </svg>
    );
  };
  const satelliteGapPx = sc(useAttachedShape ? 10 : 6);
  const satelliteHeightPx = sc(26);
  const satelliteTopPx =
    targetMarginTop + Math.max(0, Math.round((sc(34) - satelliteHeightPx) / 2));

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
        <div className="relative flex items-start justify-center overflow-visible">
          {/* Left Split Satellite Pills */}
          <div
            className="absolute right-full flex items-center justify-end overflow-visible pointer-events-none"
            style={{
              marginRight: satelliteGapPx,
              top: satelliteTopPx,
              gap: sc(6),
            }}
          >
            <AnimatePresence>
              {leftSatellites.map((satId) => (
                <SatellitePill
                  key={satId}
                  id={satId}
                  registerRef={registerSatelliteRef}
                  background={computed.background}
                  borderColor={computed.borderColor}
                  accentColor={computed.accent}
                  isGlass={computed.isGlass}
                  isLightSurface={computed.isLightSurface}
                  isFloating={isFloating}
                  glowMode={computed.glowMode}
                  telemetry={telemetry}
                  wifiConnectedToast={wifiConnectedToast}
                  reminderText={reminderPillText}
                  isPomodoroRunning={pomodoro.isRunning}
                  scale={scale}
                  onClickReminder={() => {
                    setActiveTab(pomodoro.isRunning ? 'focus' : 'calendar');
                    setIsPinned(true);
                  }}
                />
              ))}
            </AnimatePresence>
          </div>

          {/* Hardware Notch / Floating Capsule */}
          <motion.div
          ref={capsuleRef}
          role="region"
          aria-label="System Notch"
          onWheel={handleNotchWheel}
          onAnimationComplete={syncHitRects}
          style={{
            ['--accent-color' as string]: computed.accent,
            transformOrigin: '50% 0%',
          }}
          initial={false}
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
          className="pointer-events-auto relative overflow-visible"
        >
          {/* Soft Tight Ambient Aura (z-0, blur-xl hugging notch contours, intensity controlled in Settings) */}
          {auraColors && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 z-0 overflow-visible ${
                isExpanded ? '-inset-x-3 -bottom-2.5' : '-inset-x-2.5 -bottom-1.5'
              }`}
            >
              <div
                className="absolute inset-y-0 left-0 w-[56%] rounded-full blur-xl transition-opacity duration-300"
                style={{
                  opacity: computed.auraIntensity,
                  background: `radial-gradient(ellipse at 32% 55%, ${auraColors.left} 0%, transparent 72%)`,
                }}
              />
              <div
                className="absolute inset-y-0 right-0 w-[56%] rounded-full blur-xl transition-opacity duration-300"
                style={{
                  opacity: computed.auraIntensity,
                  background: `radial-gradient(ellipse at 68% 55%, ${auraColors.right} 0%, transparent 72%)`,
                }}
              />
            </div>
          )}

          {/* Opaque Hardware Notch / Floating Capsule Fill Layer (z-10, crisp matte surface) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-10 ${
              computed.isGlass ? 'backdrop-blur-md' : ''
            }`}
            style={{
              backgroundColor: computed.background,
              border: useAttachedShape
                ? 'none'
                : `1px solid ${computed.borderColor}`,
              boxShadow: isStealthPeek ? 'none' : computed.notchStyle.boxShadow,
              borderTopLeftRadius: 'inherit',
              borderTopRightRadius: 'inherit',
              borderBottomLeftRadius: 'inherit',
              borderBottomRightRadius: 'inherit',
            }}
          />

          {/* Black + Aurora Interior Gradient (Media takes Album Cover tones; other Expanded tabs take soft Theme tones) */}
          {isExpanded && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15] transition-all duration-700"
              style={{
                borderTopLeftRadius: 'inherit',
                borderTopRightRadius: 'inherit',
                borderBottomLeftRadius: 'inherit',
                borderBottomRightRadius: 'inherit',
                background:
                  activeTab === 'media' && mediaAuroraColors
                    ? `linear-gradient(180deg, rgba(5,5,7,0.45) 0%, rgba(5,5,7,0.12) 45%, rgba(5,5,7,0.65) 100%), radial-gradient(ellipse 85% 75% at 22% 105%, ${mediaAuroraColors.primary} 0%, transparent 72%), radial-gradient(ellipse 75% 70% at 88% 92%, ${mediaAuroraColors.secondary} 0%, transparent 70%)`
                    : auraColors
                      ? `radial-gradient(ellipse 80% 65% at 25% 108%, ${auraColors.left} 0%, transparent 72%), radial-gradient(ellipse 80% 65% at 75% 108%, ${auraColors.right} 0%, transparent 72%)`
                      : undefined,
                opacity:
                  activeTab === 'media' && mediaAuroraColors ? 1 : 0.22,
              }}
            />
          )}

          {/* Concave Cubic-Bezier SVG Ears & Matte Open-Top Outline (Attached / Stealth Peek mode) */}
          {useAttachedShape && (
            <>
              {renderEar('left')}
              {renderEar('right')}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10"
                style={{
                  top: bodyRimTop,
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
            className={`relative z-20 w-full h-full flex overflow-hidden ${
              isStealthPeek
                ? 'items-center justify-center'
                : isSlimFocus
                  ? 'items-center justify-center'
                  : isExpanded
                    ? 'flex-col'
                    : 'items-center justify-between'
            }`}
            style={{
              paddingLeft: isExpanded
                ? 0
                : isSlimFocus
                  ? sc(8)
                  : isStealthPeek
                    ? sc(12)
                    : sc(14),
              paddingRight: isExpanded
                ? 0
                : isSlimFocus
                  ? sc(8)
                  : isStealthPeek
                    ? sc(12)
                    : sc(14),
              gap: isSlimFocus ? sc(6) : isExpanded ? 0 : sc(8),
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
                  className="rounded-full opacity-75"
                  style={{
                    width: sc(28),
                    height: Math.max(2, sc(2)),
                    backgroundColor: computed.accent,
                  }}
                />
              </div>
            )}

            {/* CAPSULE TOAST NOTIFICATION (Eyedropper HEX / Wi-Fi / Windows Notification / Adzan) */}
            {isToastOverlayVisible && activeCapsuleToast && (
              <div
                className="flex items-center justify-center w-full min-w-0"
                style={{ gap: sc(8) }}
              >
                {activeCapsuleToast.kind === 'color' &&
                activeCapsuleToast.swatch ? (
                  <span
                    className="rounded-full border border-white/25 shrink-0"
                    style={{
                      width: sc(12),
                      height: sc(12),
                      backgroundColor: activeCapsuleToast.swatch,
                    }}
                  />
                ) : activeCapsuleToast.kind === 'wifi' ? (
                  <motion.span
                    animate={{ scale: [1, 1.25, 1] }}
                    transition={{ duration: 0.75, repeat: Infinity }}
                    className="flex items-center shrink-0"
                  >
                    <Wifi
                      strokeWidth={2}
                      className="text-emerald-400"
                      style={{ width: sc(14), height: sc(14) }}
                    />
                  </motion.span>
                ) : (
                  <Bell
                    strokeWidth={1.75}
                    className="shrink-0"
                    style={{
                      width: sc(14),
                      height: sc(14),
                      color: computed.accent,
                    }}
                  />
                )}
                {activeCapsuleToast.kind === 'notif' ? (
                  <div className="min-w-0 flex-1 leading-tight">
                    <p
                      className={`font-medium truncate ${textPrimary}`}
                      style={{ fontSize: scaleFs(10.5) }}
                    >
                      {activeCapsuleToast.text}
                    </p>
                    {activeCapsuleToast.subText && (
                      <p
                        className="text-zinc-400 truncate"
                        style={{ fontSize: scaleFs(9.5) }}
                      >
                        {activeCapsuleToast.subText}
                      </p>
                    )}
                  </div>
                ) : activeCapsuleToast.kind === 'adzan' ? (
                  <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <div className="min-w-0 leading-tight">
                      <p
                        className={`font-semibold truncate ${textPrimary}`}
                        style={{ fontSize: scaleFs(10.5) }}
                      >
                        {activeCapsuleToast.text}
                      </p>
                      {activeCapsuleToast.subText && (
                        <p
                          className="text-zinc-400 truncate"
                          style={{ fontSize: scaleFs(9) }}
                        >
                          {activeCapsuleToast.subText}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStopAdzan();
                      }}
                      className="flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/35 font-medium text-rose-300 hover:bg-rose-500/30 cursor-pointer shrink-0"
                      style={{
                        fontSize: scaleFs(9.5),
                        paddingLeft: sc(8),
                        paddingRight: sc(8),
                        paddingTop: sc(3),
                        paddingBottom: sc(3),
                      }}
                    >
                      <Square
                        strokeWidth={2}
                        className="fill-current"
                        style={{ width: sc(9), height: sc(9) }}
                      />
                      {isAdzanPlaying ? 'Stop Adzan' : 'Tutup'}
                    </button>
                  </div>
                ) : (
                  <span
                    className={`font-medium truncate ${
                      activeCapsuleToast.kind === 'wifi'
                        ? 'text-emerald-400'
                        : textPrimary
                    }`}
                    style={{ fontSize: scaleFs(11) }}
                  >
                    {activeCapsuleToast.text}
                  </span>
                )}
              </div>
            )}

            {/* VOLUME HUD */}
            {isVolumeHudVisible && (
              <div
                className="flex items-center justify-between w-full"
                style={{ gap: sc(10) }}
              >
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
                  eyeTrackingEnabled={settings.mascotEyeTracking}
                  accentColor={volumeBarColor}
                  eyeColor={computed.mascotEyeColor}
                  isLightSurface={computed.isLightSurface}
                  scale={scale}
                />

                <div
                  className="flex items-center flex-1 min-w-0"
                  style={{ gap: sc(8) }}
                >
                  <VolumeHudIcon
                    strokeWidth={1.75}
                    className="shrink-0"
                    style={{
                      width: sc(14),
                      height: sc(14),
                      color: volumeBarColor,
                    }}
                  />

                  <div
                    className={`flex-1 rounded-full overflow-hidden ${
                      computed.isLightSurface
                        ? 'bg-slate-900/12'
                        : 'bg-white/12'
                    }`}
                    style={{ height: Math.max(4, sc(4)) }}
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
                    className={`font-medium tabular-nums text-right shrink-0 ${textPrimary}`}
                    style={{
                      fontSize: scaleFs(11),
                      width: sc(28),
                      ...(effectiveMuted ? { color: '#EF4444' } : {}),
                    }}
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
                  isCelebrating={pomodoro.isCompleted}
                  eyeTrackingEnabled={settings.mascotEyeTracking}
                  accentColor={computed.accent}
                  eyeColor={computed.mascotEyeColor}
                  isLightSurface={computed.isLightSurface}
                  scale={scale}
                />
                <span
                  className="rounded-full shrink-0"
                  style={{
                    width: Math.max(5, sc(6)),
                    height: Math.max(5, sc(6)),
                    backgroundColor: computed.accent,
                  }}
                />
              </>
            )}

            {/* STANDBY (34px minimalist hardware capsule: Mode A Telemetry Ring OR Mode B Chibi Companion) */}
            {!isExpanded &&
              !isToastOverlayVisible &&
              !isVolumeHudVisible &&
              !isStealthPeek &&
              !isSlimFocus && (
                <>
                  {/* Left Slot: Chibi Dragon Silhouette OR Circular Battery Ring */}
                  {isChibiCompanionStandby ? (
                    <DragonBotAvatar
                      cursor={cursor}
                      idleSeconds={idleSeconds}
                      isHovered={isHovered}
                      isExpanded={false}
                      isFocusMode={isFocusMode}
                      isSlim={false}
                      isMuted={effectiveMuted}
                      isPlaying={media.status === 'Playing'}
                      isCelebrating={pomodoro.isCompleted}
                      eyeTrackingEnabled={settings.mascotEyeTracking}
                      accentColor={computed.accent}
                      eyeColor={computed.mascotEyeColor}
                      isLightSurface={computed.isLightSurface}
                      scale={scale}
                    />
                  ) : (
                    <CircularBatteryRing
                      percent={telemetry.batteryPercent}
                      hasBattery={telemetry.hasBattery}
                      isCharging={telemetry.isCharging}
                      size={sc(16)}
                      strokeWidth={Math.max(1.8, Number((2.1 * scale).toFixed(1)))}
                      trackColor={
                        computed.isLightSurface
                          ? 'rgba(15, 23, 42, 0.14)'
                          : 'rgba(255, 255, 255, 0.16)'
                      }
                    />
                  )}

                  {/* Center Slot: Optional Mini Lyrics OR Clean Digital Clock (with subtle battery ring in Chibi mode) */}
                  {showStandbyLyricsStrip ? (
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
                            className={`font-medium truncate text-center ${textPrimary}`}
                            style={{ fontSize: scaleFs(10.5) }}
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
                              className={`font-medium ${textPrimary}`}
                              style={{ fontSize: scaleFs(10.5) }}
                            >
                              {standbyMarqueeLabel}
                            </span>
                            <span
                              className={`font-medium ${textPrimary}`}
                              style={{ fontSize: scaleFs(10.5) }}
                              aria-hidden="true"
                            >
                              {standbyMarqueeLabel}
                            </span>
                          </motion.div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className="flex items-center justify-center shrink-0"
                      style={{ gap: sc(5) }}
                    >
                      {isChibiCompanionStandby && (
                        <CircularBatteryRing
                          percent={telemetry.batteryPercent}
                          hasBattery={telemetry.hasBattery}
                          isCharging={telemetry.isCharging}
                          size={sc(12)}
                          strokeWidth={1.8}
                          trackColor={
                            computed.isLightSurface
                              ? 'rgba(15, 23, 42, 0.14)'
                              : 'rgba(255, 255, 255, 0.16)'
                          }
                        />
                      )}
                      <span
                        className={`font-semibold tabular-nums tracking-tight ${textPrimary}`}
                        style={{ fontSize: scaleFs(12.5) }}
                      >
                        {clockLabel}
                      </span>
                    </div>
                  )}

                  {/* Right Slot: 5-Bar Pure White Mini Audio Waveform */}
                  <AudioWaveformBars
                    isPlaying={isStandbyPlaying}
                    isMuted={effectiveMuted}
                    color={computed.isLightSurface ? '#0F172A' : '#FFFFFF'}
                    height={sc(13)}
                    barWidth={Math.max(1.8, 2 * scale)}
                    gap={Math.max(1.8, 2 * scale)}
                  />
                </>
              )}

            {/* EXPANDED MODE (Media uses built-in Status Header; other tabs show clean top bar + unified 32px bottom dock) */}
            {isExpanded && (
              <>
                {activeTab !== 'media' && (
                  <header
                    className="relative flex items-center justify-between shrink-0"
                    style={{
                      paddingLeft: sc(20),
                      paddingRight: sc(20),
                      paddingTop: sc(10),
                      paddingBottom: sc(4),
                    }}
                  >
                    <div className="flex items-center" style={{ gap: sc(6) }}>
                      <CircularBatteryRing
                        percent={telemetry.batteryPercent}
                        hasBattery={telemetry.hasBattery}
                        isCharging={telemetry.isCharging}
                        size={sc(14)}
                        strokeWidth={1.9}
                        trackColor={
                          computed.isLightSurface
                            ? 'rgba(15, 23, 42, 0.14)'
                            : 'rgba(255, 255, 255, 0.16)'
                        }
                      />
                      {showTimerBadge && (
                        <span
                          className="font-medium tabular-nums"
                          style={{
                            color: computed.accent,
                            fontSize: scaleFs(10),
                          }}
                        >
                          {formatMiniTimer(pomodoro.secondsLeft)}
                        </span>
                      )}
                      {activeCapsuleToast && (
                        <span
                          className={`inline-flex items-center font-medium ${textPrimary}`}
                          style={{ gap: sc(4), fontSize: scaleFs(9.5) }}
                        >
                          {activeCapsuleToast.swatch && (
                            <span
                              className="rounded-full border border-white/25"
                              style={{
                                width: sc(8),
                                height: sc(8),
                                backgroundColor: activeCapsuleToast.swatch,
                              }}
                            />
                          )}
                          {activeCapsuleToast.text}
                        </span>
                      )}
                    </div>

                    <DragonBotAvatar
                      cursor={cursor}
                      idleSeconds={idleSeconds}
                      isHovered={isHovered}
                      isExpanded={isExpanded}
                      isFocusMode={isFocusMode}
                      isSlim={false}
                      isMuted={effectiveMuted}
                      isPlaying={media.status === 'Playing'}
                      isCelebrating={pomodoro.isCompleted}
                      eyeTrackingEnabled={settings.mascotEyeTracking}
                      accentColor={computed.accent}
                      eyeColor={computed.mascotEyeColor}
                      isLightSurface={computed.isLightSurface}
                      scale={scale}
                    />

                    <div className="flex items-center" style={{ gap: sc(8) }}>
                      <span
                        className={`font-medium tabular-nums opacity-60 ${textPrimary}`}
                        style={{ fontSize: scaleFs(10.5) }}
                      >
                        {clockLabel}
                      </span>
                      <AudioWaveformBars
                        isPlaying={media.status === 'Playing'}
                        isMuted={effectiveMuted}
                        color={computed.isLightSurface ? '#0F172A' : '#FFFFFF'}
                        height={sc(11)}
                        barWidth={Math.max(1.6, 1.8 * scale)}
                        gap={Math.max(1.6, 1.8 * scale)}
                      />
                    </div>
                  </header>
                )}

                {/* Open, Divider-Free Main Content (scaled proportionally around center without slider coordinate skew) */}
                <main className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
                  <div
                    className={`shrink-0 px-5 ${
                      activeTab === 'media' ? 'pt-3 pb-2' : 'py-2'
                    }`}
                    style={{
                      width: baseExpandedWidth,
                      transform: `scale(${scale})`,
                      transformOrigin: 'center center',
                    }}
                  >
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
                          now={now}
                          batteryPercent={telemetry.batteryPercent}
                          hasBattery={telemetry.hasBattery}
                          isCharging={telemetry.isCharging}
                          isMuted={effectiveMuted}
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          glowMode={computed.glowMode}
                          title={media.title}
                          artist={media.artist}
                          sourceApp={media.sourceApp}
                          hasActiveSession={media.hasActiveSession}
                          status={media.status}
                          position={media.position}
                          duration={media.duration}
                          albumArt={media.albumArt}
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
                          onToggleLyrics={() => setShowLyrics((s) => !s)}
                          onDominantTintChange={setMediaAuroraColors}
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

                    {activeTab === 'prayer' && settings.prayerEnabled && (
                      <motion.div
                        key="tab-prayer"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <PrayerSection
                          now={now}
                          city={prayerSchedule.city}
                          timings={prayerSchedule.timings}
                          nextPrayer={prayerSchedule.nextPrayer}
                          activeAdzan={prayerSchedule.activeAdzan}
                          isAdzanPlaying={isAdzanPlaying}
                          isLoading={prayerSchedule.isLoading}
                          error={prayerSchedule.error}
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          onStopAdzan={handleStopAdzan}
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
                          glowMode={computed.glowMode}
                          pomodoroMode={pomodoro.mode}
                          customMinutes={pomodoro.customMinutes}
                          totalSeconds={pomodoro.totalSeconds}
                          secondsLeft={pomodoro.secondsLeft}
                          isRunning={pomodoro.isRunning}
                          isCompleted={pomodoro.isCompleted}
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
                          glowMode={computed.glowMode}
                          stats={sysStats.stats}
                          cpuHistory={sysStats.cpuHistory}
                          ramHistory={sysStats.ramHistory}
                          windowSeconds={sysStats.windowSeconds}
                        />
                      </motion.div>
                    )}
                    </AnimatePresence>
                  </div>
                </main>

                {/* Unified Minimalist Bottom Dock (32px * scale, tabs left + thin divider + utility controls right) */}
                <nav
                  aria-label="Navigasi & Kontrol"
                  onClick={(e) => e.stopPropagation()}
                  className={`shrink-0 border-t flex items-center justify-between ${
                    computed.isLightSurface
                      ? 'border-slate-900/10'
                      : 'border-white/10'
                  }`}
                  style={{
                    height: sc(32),
                    paddingLeft: sc(16),
                    paddingRight: sc(16),
                  }}
                >
                  <div
                    className="flex items-center h-full"
                    style={{ gap: sc(14) }}
                  >
                    {visibleTabs.map(({ id, label, Icon }) => {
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
                          className={`relative h-full flex flex-col items-center justify-center transition-colors cursor-pointer ${
                            active
                              ? textPrimary
                              : computed.isLightSurface
                                ? 'text-slate-400 hover:text-slate-700'
                                : 'text-white/35 hover:text-white/80'
                          }`}
                          style={{
                            paddingLeft: sc(6),
                            paddingRight: sc(6),
                          }}
                        >
                          <Icon
                            strokeWidth={1.75}
                            style={{ width: sc(14), height: sc(14) }}
                          />
                          {active && (
                            <span
                              className="absolute rounded-full"
                              style={{
                                bottom: Math.max(2, sc(2)),
                                width: Math.max(4, sc(4)),
                                height: Math.max(4, sc(4)),
                                backgroundColor: computed.accent,
                                boxShadow: computed.glowMode
                                  ? `0 0 8px ${computed.accent}`
                                  : 'none',
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className={`flex items-center border-l ${
                      computed.isLightSurface
                        ? 'border-slate-900/10'
                        : 'border-white/10'
                    }`}
                    style={{ gap: sc(10), paddingLeft: sc(12) }}
                  >
                    <button
                      type="button"
                      onClick={handlePickScreenColor}
                      aria-label="Screen Eyedropper"
                      title="Pipet Warna Layar (Copy HEX)"
                      className={`p-0.5 transition-colors cursor-pointer ${
                        computed.isLightSurface
                          ? 'text-slate-500 hover:text-slate-900'
                          : 'text-white/35 hover:text-white/90'
                      }`}
                    >
                      <Pipette
                        strokeWidth={1.75}
                        style={{ width: sc(14), height: sc(14) }}
                      />
                    </button>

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
                      style={
                        isFocusMode
                          ? {
                              color: computed.accent,
                              filter: computed.glowMode
                                ? `drop-shadow(0 0 6px ${computed.accent})`
                                : undefined,
                            }
                          : undefined
                      }
                    >
                      <Moon
                        strokeWidth={1.75}
                        style={{ width: sc(14), height: sc(14) }}
                      />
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
                      style={
                        isPinned
                          ? {
                              color: computed.accent,
                              filter: computed.glowMode
                                ? `drop-shadow(0 0 6px ${computed.accent})`
                                : undefined,
                            }
                          : undefined
                      }
                    >
                      <Pin
                        strokeWidth={1.75}
                        style={{ width: sc(14), height: sc(14) }}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenSettings}
                      aria-label="Settings"
                      title="Buka Jendela Settings"
                      className={`p-0.5 transition-colors cursor-pointer ${
                        computed.isLightSurface
                          ? 'text-slate-500 hover:text-slate-900'
                          : 'text-white/35 hover:text-white/90'
                      }`}
                    >
                      <Settings
                        strokeWidth={1.75}
                        style={{ width: sc(14), height: sc(14) }}
                      />
                    </button>
                  </div>
                </nav>
              </>
            )}
          </div>
        </motion.div>

          {/* Right Split Satellite Pills */}
          <div
            className="absolute left-full flex items-center justify-start overflow-visible pointer-events-none"
            style={{
              marginLeft: satelliteGapPx,
              top: satelliteTopPx,
              gap: sc(6),
            }}
          >
            <AnimatePresence>
              {rightSatellites.map((satId) => (
                <SatellitePill
                  key={satId}
                  id={satId}
                  registerRef={registerSatelliteRef}
                  background={computed.background}
                  borderColor={computed.borderColor}
                  accentColor={computed.accent}
                  isGlass={computed.isGlass}
                  isLightSurface={computed.isLightSurface}
                  isFloating={isFloating}
                  glowMode={computed.glowMode}
                  telemetry={telemetry}
                  wifiConnectedToast={wifiConnectedToast}
                  reminderText={reminderPillText}
                  isPomodoroRunning={pomodoro.isRunning}
                  scale={scale}
                  onClickReminder={() => {
                    setActiveTab(pomodoro.isRunning ? 'focus' : 'calendar');
                    setIsPinned(true);
                  }}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
