import React, {
  CSSProperties,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Calculator,
  CalendarDays,
  ClipboardList,
  Cpu,
  FolderOpen,
  Languages,
  LayoutGrid,
  Moon,
  MoonStar,
  Music,
  Pin,
  QrCode,
  Ruler,
  Settings,
  SlidersHorizontal,
  Square,
  StickyNote,
  Timer,
  Upload,
  Volume,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { DragonBotAvatar } from './components/DragonBotAvatar';
import { SatellitePill } from './components/SatellitePills';
import {
  AudioWaveformBars,
  CircularBatteryRing,
} from './components/TelemetryPrimitives';
import { adzanPlayer } from './utils/adzanAudio';
import { ambientSoundscape } from './utils/ambientSoundscape';

const CalcSection = lazy(() =>
  import('./components/CalcSection').then((m) => ({ default: m.CalcSection }))
);
const CalendarSection = lazy(() =>
  import('./components/CalendarSection').then((m) => ({ default: m.CalendarSection }))
);
const ClipboardSection = lazy(() =>
  import('./components/ClipboardSection').then((m) => ({ default: m.ClipboardSection }))
);
const ControlsSection = lazy(() =>
  import('./components/ControlsSection').then((m) => ({ default: m.ControlsSection }))
);
const FocusSection = lazy(() =>
  import('./components/FocusSection').then((m) => ({ default: m.FocusSection }))
);
const MediaSection = lazy(() =>
  import('./components/MediaSection').then((m) => ({ default: m.MediaSection }))
);
const NotesSection = lazy(() =>
  import('./components/NotesSection').then((m) => ({ default: m.NotesSection }))
);
const PrayerSection = lazy(() =>
  import('./components/PrayerSection').then((m) => ({ default: m.PrayerSection }))
);
const QrShareSection = lazy(() =>
  import('./components/QrShareSection').then((m) => ({ default: m.QrShareSection }))
);
const QuickTilesSection = lazy(() =>
  import('./components/QuickTilesSection').then((m) => ({
    default: m.QuickTilesSection,
  }))
);
const ShelfSection = lazy(() =>
  import('./components/ShelfSection').then((m) => ({ default: m.ShelfSection }))
);
const SystemSection = lazy(() =>
  import('./components/SystemSection').then((m) => ({ default: m.SystemSection }))
);
const TranslateSection = lazy(() =>
  import('./components/TranslateSection').then((m) => ({ default: m.TranslateSection }))
);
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
  ClipboardHistoryItem,
  HitRect,
  InstantTranslateEvent,
  SatelliteId,
  SectionTabId,
  ShelfFileItem,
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
  { id: 'quick', label: 'Quick Settings', Icon: LayoutGrid },
  { id: 'media', label: 'Media & Lyrics', Icon: Music },
  { id: 'shelf', label: 'File Shelf', Icon: FolderOpen },
  { id: 'clipboard', label: 'Clipboard', Icon: ClipboardList },
  { id: 'translate', label: 'Translate', Icon: Languages },
  { id: 'qr', label: 'QR Local Share', Icon: QrCode },
  { id: 'calc', label: 'Quick Calc', Icon: Calculator },
  { id: 'calendar', label: 'Kalender', Icon: CalendarDays },
  { id: 'prayer', label: 'Sholat', Icon: MoonStar },
  { id: 'focus', label: 'Pomodoro & To-Do', Icon: Timer },
  { id: 'notes', label: 'Scratchpad', Icon: StickyNote },
  { id: 'controls', label: 'Quick Controls', Icon: SlidersHorizontal },
  { id: 'system', label: 'CPU & RAM', Icon: Cpu },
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
  const { settings, computed, setModuleEnabled, setTranslateTargetLang } =
    useThemeSettings();
  const windowContext = useWindowContext();

  const [activeTab, setActiveTab] = useState<SectionTabId>('quick');
  const [showLyrics, setShowLyrics] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isExternalFileDragging, setIsExternalFileDragging] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(
    () => settings.defaultFocusMode
  );

  const isExpanded = isHovered || isPinned || isExternalFileDragging;
  const isAutoHideBase =
    !isExpanded &&
    settings.autoHideMode !== 'off' &&
    windowContext.shouldAutoHide;
  const isSystemTabActive =
    isExpanded && activeTab === 'system' && !isAutoHideBase;
  const isMediaTabOpen = isExpanded && activeTab === 'media';
  const isQuickMediaVisible =
    isExpanded && activeTab === 'quick' && settings.quickTiles.media;
  const wantsStandbyLyrics =
    !isExpanded &&
    !isAutoHideBase &&
    !isFocusMode &&
    settings.showMiniLyricsInIdle;
  const shouldTrackMediaPosition =
    !isAutoHideBase &&
    (isMediaTabOpen || isQuickMediaVisible || wantsStandbyLyrics);

  const { cursorStream, idleSeconds } = useCursorTracking(isAutoHideBase);

  const [now, setNow] = useState(() => new Date());
  const agenda = useAgendaReminders(now);
  const prayerSchedule = usePrayerSchedule(
    settings.prayerEnabled,
    settings.prayerCity,
    now
  );
  const pomodoro = usePomodoroTimer();
  const media = useWindowsMedia(isAutoHideBase, shouldTrackMediaPosition);
  const sysVolume = useSystemVolume();
  const sysStats = useSystemStats(isSystemTabActive);
  const { telemetry, wifiConnectedToast } = useTelemetry();
  const shouldSyncLyrics =
    !isAutoHideBase &&
    media.hasActiveSession &&
    ((isMediaTabOpen && (showLyrics || settings.autoLyrics)) ||
      (wantsStandbyLyrics && media.status === 'Playing'));
  const lyrics = useSyncedLyrics(
    media.title,
    media.artist,
    media.position,
    shouldSyncLyrics
  );

  const [isAdzanPlaying, setIsAdzanPlaying] = useState(false);
  const [isRulerActive, setIsRulerActive] = useState(false);
  const [clipboardItems, setClipboardItems] = useState<ClipboardHistoryItem[]>([]);
  const [shelfFiles, setShelfFiles] = useState<ShelfFileItem[]>([]);
  const [instantTranslateEvent, setInstantTranslateEvent] =
    useState<InstantTranslateEvent | null>(null);
  const [hoveredDockId, setHoveredDockId] = useState<string | null>(null);
  const dragDepthRef = useRef(0);
  const [mediaAuroraColors, setMediaAuroraColors] = useState<{
    primary: string;
    secondary: string;
  } | null>(null);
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
  const rulerOpenTimerRef = useRef<number | null>(null);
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

  const isExpandedRef = useRef(isExpanded);
  isExpandedRef.current = isExpanded;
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
    isExternalFileDragging,
    settings.modules,
    settings.quickTiles,
    showLyrics,
    isStandbyPlaying,
    showSatellites,
    visibleSatellites.join(','),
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

  // Sync real-time Adzan playback, Clipboard history & Tray Focus Mode shortcut
  useEffect(() => {
    let active = true;
    setIsAdzanPlaying(adzanPlayer.isPlaying());
    const unsubAudio = adzanPlayer.subscribe(() => {
      setIsAdzanPlaying(adzanPlayer.isPlaying());
    });
    const api = window.dragonland;
    void api?.getClipboardHistory().then((list) => {
      if (active && Array.isArray(list)) setClipboardItems(list);
    });
    const unsubClip = api?.onClipboardUpdated((list) => {
      setClipboardItems(list);
    });
    const unsubTrayFocus = api?.onToggleFocusRequested(() => {
      setIsFocusMode((prev) => {
        const next = !prev;
        if (next) {
          setIsPinned(false);
          setIsHovered(false);
        }
        return next;
      });
    });
    const unsubToggleNotch = api?.onToggleNotchRequested(() => {
      if (isExpandedRef.current) {
        setIsPinned(false);
        setIsHovered(false);
      } else {
        setIsFocusMode(false);
        setIsPinned(true);
      }
    });
    const unsubInstantTranslate = api?.onInstantTranslate((payload) => {
      setModuleEnabled('translate', true);
      setInstantTranslateEvent(payload);
      setActiveTab('translate');
      setIsFocusMode(false);
      setIsPinned(true);
    });
    const unsubRuler = api?.onRulerStateChanged((isOpen) => {
      setIsRulerActive(Boolean(isOpen));
    });

    return () => {
      active = false;
      unsubAudio();
      unsubClip?.();
      unsubTrayFocus?.();
      unsubToggleNotch?.();
      unsubInstantTranslate?.();
      unsubRuler?.();
      adzanPlayer.stop();
      ambientSoundscape.stopImmediate();
    };
  }, [setModuleEnabled]);

  // Ambient Focus Soundscape auto-sync with Pomodoro (runs even when FocusSection is unmounted)
  const prevPomodoroSyncRef = useRef({
    isRunning: pomodoro.isRunning,
    mode: pomodoro.mode,
    isCompleted: pomodoro.isCompleted,
  });
  useEffect(() => {
    const prev = prevPomodoroSyncRef.current;
    prevPomodoroSyncRef.current = {
      isRunning: pomodoro.isRunning,
      mode: pomodoro.mode,
      isCompleted: pomodoro.isCompleted,
    };

    const soundState = ambientSoundscape.getState();
    if (!soundState.autoSyncPomodoro) return;

    const startedFocus =
      pomodoro.isRunning &&
      pomodoro.mode !== 'break' &&
      (!prev.isRunning || prev.mode === 'break');
    const enteredBreakOrStopped =
      (prev.isRunning && !pomodoro.isRunning) ||
      (pomodoro.mode === 'break' && prev.mode !== 'break') ||
      (pomodoro.isCompleted && !prev.isCompleted);

    if (startedFocus) {
      ambientSoundscape.start();
    } else if (enteredBreakOrStopped && soundState.isPlaying) {
      ambientSoundscape.fadeOutAndStop(850);
    }
  }, [pomodoro.isRunning, pomodoro.mode, pomodoro.isCompleted]);

  const visibleTabs = useMemo(
    () =>
      SECTION_TABS.filter((tab) =>
        tab.id === 'quick' ? true : settings.modules[tab.id]
      ),
    [settings.modules]
  );

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
    if (!settings.prayerEnabled) {
      adzanPlayer.stop();
    }
  }, [settings.prayerEnabled, activeTab, visibleTabs]);

  const adzanAudioConfigRef = useRef({
    volume: settings.adzanVolume,
    preset: settings.adzanPreset,
    customPath: settings.adzanCustomPath,
  });
  adzanAudioConfigRef.current = {
    volume: settings.adzanVolume,
    preset: settings.adzanPreset,
    customPath: settings.adzanCustomPath,
  };

  useEffect(() => {
    adzanPlayer.setVolume(settings.adzanVolume);
  }, [settings.adzanVolume]);

  useEffect(() => {
    if (!settings.prayerEnabled || !prayerSchedule.activeAdzan) return;
    if (settings.adzanAudioEnabled) {
      adzanPlayer.play({
        volume: adzanAudioConfigRef.current.volume,
        preset: adzanAudioConfigRef.current.preset,
        customPath: adzanAudioConfigRef.current.customPath,
      });
    }
  }, [
    prayerSchedule.activeAdzan,
    settings.prayerEnabled,
    settings.adzanAudioEnabled,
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

  // Pause main-process background polling while Stealth / Auto-Hide is active
  useEffect(() => {
    window.dragonland?.setAutoHideActive(isStealthPeek);
  }, [isStealthPeek]);

  useEffect(() => {
    return () => {
      window.dragonland?.setAutoHideActive(false);
    };
  }, []);

  // Clear album tint cache when Media tab closes or session stops
  useEffect(() => {
    if (!isExpanded || activeTab !== 'media' || !media.hasActiveSession) {
      setMediaAuroraColors(null);
    }
  }, [isExpanded, activeTab, media.hasActiveSession]);

  // Unmount cleanup for toast timers
  useEffect(() => {
    return () => {
      if (copiedToastTimerRef.current !== null) {
        window.clearTimeout(copiedToastTimerRef.current);
      }
      if (windowsNotifTimerRef.current !== null) {
        window.clearTimeout(windowsNotifTimerRef.current);
      }
      if (rulerOpenTimerRef.current !== null) {
        window.clearTimeout(rulerOpenTimerRef.current);
      }
    };
  }, []);

  // Minute-boundary aligned clock update (wakes once per minute; paused in Stealth unless Prayer Adzan is enabled)
  useEffect(() => {
    if (isStealthPeek && !settings.prayerEnabled) return;

    let minuteTimer: number | null = null;

    const scheduleNextMinute = () => {
      const current = new Date();
      setNow((prev) =>
        prev.getMinutes() === current.getMinutes() &&
        prev.getHours() === current.getHours() &&
        prev.getDate() === current.getDate()
          ? prev
          : current
      );
      const msUntilNextMinute =
        (60 - current.getSeconds()) * 1000 - current.getMilliseconds() + 60;
      minuteTimer = window.setTimeout(
        scheduleNextMinute,
        Math.max(1000, msUntilNextMinute)
      );
    };

    scheduleNextMinute();
    return () => {
      if (minuteTimer !== null) {
        window.clearTimeout(minuteTimer);
      }
    };
  }, [isStealthPeek, settings.prayerEnabled]);

  const handleClickReminderSatellite = useCallback(() => {
    setActiveTab(pomodoro.isRunning ? 'focus' : 'calendar');
    setIsPinned(true);
  }, [pomodoro.isRunning]);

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

  const handleToggleRuler = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isRulerActive) {
        window.dragonland?.closeRulerOverlay();
        return;
      }
      setIsPinned(false);
      setIsHovered(false);
      if (rulerOpenTimerRef.current !== null) {
        window.clearTimeout(rulerOpenTimerRef.current);
      }
      rulerOpenTimerRef.current = window.setTimeout(() => {
        rulerOpenTimerRef.current = null;
        void window.dragonland?.openRulerOverlay();
      }, 90);
    },
    [isRulerActive]
  );

  const handleNotchWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!isHovered && !isExpanded) return;
      if (e.deltaY === 0) return;
      const step = e.deltaY < 0 ? 4 : -4;
      sysVolume.adjustVolumeBy(step);
    },
    [isHovered, isExpanded, sysVolume]
  );

  const hasExternalFileTransfer = (e: React.DragEvent): boolean => {
    const types = Array.from(e.dataTransfer?.types ?? []);
    return types.includes('Files');
  };

  const mergeShelfItems = useCallback((incoming: ShelfFileItem[]) => {
    if (!incoming || incoming.length === 0) return;
    setShelfFiles((prev) => {
      const existing = new Set(prev.map((i) => i.path));
      const additions = incoming.filter((i) => !existing.has(i.path));
      if (additions.length === 0) return prev;
      return [...additions, ...prev].slice(0, 24);
    });
  }, []);

  const handleCapsuleDragEnter = (e: React.DragEvent) => {
    if (isExpanded && activeTab === 'qr') return;
    if (!settings.modules.shelf || !hasExternalFileTransfer(e)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsExternalFileDragging(true);
    isDraggingRef.current = true;
    syncHitRects();
  };

  const handleCapsuleDragOver = (e: React.DragEvent) => {
    if (isExpanded && activeTab === 'qr') return;
    if (!settings.modules.shelf || !hasExternalFileTransfer(e)) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isExternalFileDragging) {
      setIsExternalFileDragging(true);
      isDraggingRef.current = true;
    }
  };

  const handleCapsuleDragLeave = (e: React.DragEvent) => {
    if (isExpanded && activeTab === 'qr') return;
    if (!settings.modules.shelf || !isExternalFileDragging) return;
    if (
      e.relatedTarget instanceof Node &&
      capsuleRef.current?.contains(e.relatedTarget)
    ) {
      return;
    }
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsExternalFileDragging(false);
      isDraggingRef.current = false;
      syncHitRects();
    }
  };

  const handleCapsuleDrop = async (e: React.DragEvent) => {
    if (isExpanded && activeTab === 'qr') return;
    if (!settings.modules.shelf || !hasExternalFileTransfer(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsExternalFileDragging(false);
    isDraggingRef.current = false;

    const files = Array.from(e.dataTransfer?.files ?? []);
    const paths = files
      .map((f) => window.dragonland?.getPathForFile(f) ?? '')
      .filter((p) => p.length > 0);

    if (paths.length > 0) {
      const inspected = await window.dragonland?.inspectDroppedFiles(paths);
      if (inspected && inspected.length > 0) {
        mergeShelfItems(inspected);
        setActiveTab('shelf');
        setIsPinned(true);
      }
    }
    syncHitRects();
  };

  const scale = settings.notchScale;
  const sc = (px: number) => Math.round(px * scale);
  const scaleFs = (px: number) => `${(px * scale).toFixed(1)}px`;
  const hasQuickToggles =
    settings.quickTiles.wifi ||
    settings.quickTiles.bluetooth ||
    settings.quickTiles.focus ||
    settings.quickTiles.capture;
  const hasQuickTopRow = hasQuickToggles || settings.quickTiles.media;
  const quickBaseWidth =
    hasQuickToggles && settings.quickTiles.media ? 436 : 388;
  const quickBaseHeight = hasQuickTopRow ? 196 : 164;

  const baseDockFitWidth = Math.max(340, visibleTabs.length * 28 + 158);
  const baseExpandedWidth = isExternalFileDragging
    ? 340
    : activeTab === 'quick'
      ? Math.max(quickBaseWidth, baseDockFitWidth)
      : activeTab === 'media'
        ? Math.max(showLyrics ? 492 : 340, baseDockFitWidth)
        : activeTab === 'translate' || activeTab === 'qr' || activeTab === 'calc'
          ? Math.max(388, baseDockFitWidth)
          : activeTab === 'focus'
            ? Math.max(396, baseDockFitWidth)
            : baseDockFitWidth;

  const isChibiCompanionStandby =
    settings.standbyDisplayMode === 'chibi-companion';

  // Sleek 34px hardware Standby proportions & balanced Expanded geometry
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
    ? isExternalFileDragging
      ? sc(178)
      : activeTab === 'quick'
        ? sc(quickBaseHeight)
        : activeTab === 'media'
          ? showLyrics
            ? sc(224)
            : sc(208)
          : activeTab === 'prayer'
            ? sc(260)
            : activeTab === 'focus'
              ? sc(268)
              : activeTab === 'calc'
                ? sc(228)
                : activeTab === 'qr'
                  ? sc(238)
                  : sc(244)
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
    /* Root viewport locked with overflow-hidden so transparent Electron canvas never spawns scrollbars */
    <div className="w-full h-full max-w-[100vw] flex flex-col items-center justify-start overflow-hidden pointer-events-none">
      <div className="relative flex flex-col items-center">
        <div className="relative flex items-start justify-center">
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
                  onClickReminder={handleClickReminderSatellite}
                />
              ))}
            </AnimatePresence>
          </div>

          {/* Outer animated shell holds external Aura & Concave SVG Ears cleanly within 820x420 buffer */}
          <motion.div
            initial={false}
            animate={{
              width: targetWidth,
              height: targetHeight,
              marginTop: targetMarginTop,
            }}
            transition={CAPSULE_SPRING}
            onAnimationComplete={syncHitRects}
            style={{
              ['--accent-color' as string]: computed.accent,
              transformOrigin: '50% 0%',
            }}
            className="relative pointer-events-none"
          >
            {/* Soft Tight Ambient Aura (z-0, blur-xl hugging notch contours, intensity controlled in Settings) */}
            {auraColors && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-0 z-0 ${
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

            {/* Concave Cubic-Bezier SVG Ears (Attached / Stealth Peek mode) */}
            {useAttachedShape && (
              <>
                {renderEar('left')}
                {renderEar('right')}
              </>
            )}

            {/* Hardware Notch / Floating Capsule — permanently overflow-hidden across Standby, Spring & Expanded */}
            <motion.div
              ref={capsuleRef}
              role="region"
              aria-label="System Notch"
              onWheel={handleNotchWheel}
              onDragEnter={handleCapsuleDragEnter}
              onDragOver={handleCapsuleDragOver}
              onDragLeave={handleCapsuleDragLeave}
              onDrop={handleCapsuleDrop}
              initial={false}
              animate={{
                borderTopLeftRadius: topRadius,
                borderTopRightRadius: topRadius,
                borderBottomLeftRadius: bottomRadius,
                borderBottomRightRadius: bottomRadius,
              }}
              transition={CAPSULE_SPRING}
              className="pointer-events-auto relative z-10 w-full h-full overflow-hidden"
            >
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

              {/* Matte Open-Top Rim Outline (Attached / Stealth Peek mode) */}
              {useAttachedShape && (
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
                  cursorStream={cursorStream}
                  paused={isStealthPeek}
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
                  batteryPercent={telemetry.batteryPercent}
                  hasBattery={telemetry.hasBattery}
                  isCharging={telemetry.isCharging}
                  currentHour={now.getHours()}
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
                  cursorStream={cursorStream}
                  paused={isStealthPeek}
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
                  batteryPercent={telemetry.batteryPercent}
                  hasBattery={telemetry.hasBattery}
                  isCharging={telemetry.isCharging}
                  currentHour={now.getHours()}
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
                      cursorStream={cursorStream}
                      paused={isStealthPeek}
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
                      batteryPercent={telemetry.batteryPercent}
                      hasBattery={telemetry.hasBattery}
                      isCharging={telemetry.isCharging}
                      currentHour={now.getHours()}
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
                      cursorStream={cursorStream}
                      paused={isStealthPeek}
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
                      batteryPercent={telemetry.batteryPercent}
                      hasBattery={telemetry.hasBattery}
                      isCharging={telemetry.isCharging}
                      currentHour={now.getHours()}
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
                      activeTab === 'media'
                        ? 'pt-3 pb-2'
                        : activeTab === 'quick'
                          ? 'py-1'
                          : 'py-2'
                    }`}
                    style={{
                      width: baseExpandedWidth,
                      transform: `scale(${scale})`,
                      transformOrigin: 'center center',
                    }}
                  >
                    <Suspense fallback={<div className="h-[132px]" />}>
                    <AnimatePresence mode="wait" initial={false}>
                    {activeTab === 'quick' && (
                      <motion.div
                        key="tab-quick"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <QuickTilesSection
                          quickTiles={settings.quickTiles}
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          glowMode={computed.glowMode}
                          telemetry={telemetry}
                          isFocusMode={isFocusMode}
                          mediaTitle={media.title}
                          mediaArtist={media.artist}
                          mediaSourceApp={media.sourceApp}
                          mediaHasSession={media.hasActiveSession}
                          mediaStatus={media.status}
                          mediaPosition={media.position}
                          mediaDuration={media.duration}
                          mediaAlbumArt={media.albumArt}
                          onToggleFocusMode={handleToggleFocusMode}
                          onSnippingStart={() => {
                            setIsPinned(false);
                            setIsHovered(false);
                          }}
                          onPickScreenColor={handlePickScreenColor}
                          onTogglePlay={media.togglePlay}
                          onNextTrack={media.nextTrack}
                          onPrevTrack={media.prevTrack}
                          onOpenMediaLyrics={() => {
                            setModuleEnabled('media', true);
                            setShowLyrics(true);
                            setActiveTab('media');
                          }}
                          onOpenSettings={handleOpenSettings}
                        />
                      </motion.div>
                    )}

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

                    {activeTab === 'clipboard' && settings.modules.clipboard && (
                      <motion.div
                        key="tab-clipboard"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <ClipboardSection
                          items={clipboardItems}
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          onCopyItem={(text) => {
                            void window.dragonland?.copyToClipboard(text);
                          }}
                          onClearHistory={() => {
                            void window.dragonland?.clearClipboardHistory();
                          }}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'notes' && settings.modules.notes && (
                      <motion.div
                        key="tab-notes"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <NotesSection
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'controls' && settings.modules.controls && (
                      <motion.div
                        key="tab-controls"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <ControlsSection
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          isMuted={effectiveMuted}
                          volumeLevel={sysVolume.level}
                          onToggleMute={sysVolume.toggleMute}
                          onSnippingStart={() => {
                            setIsPinned(false);
                            setIsHovered(false);
                          }}
                          onPickScreenColor={handlePickScreenColor}
                          onToggleRuler={handleToggleRuler}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'shelf' && settings.modules.shelf && (
                      <motion.div
                        key="tab-shelf"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <ShelfSection
                          items={shelfFiles}
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          onAddItems={mergeShelfItems}
                          onRemoveItem={(filePath) => {
                            setShelfFiles((prev) =>
                              prev.filter((item) => item.path !== filePath)
                            );
                          }}
                          onClearAll={() => setShelfFiles([])}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'translate' && settings.modules.translate && (
                      <motion.div
                        key="tab-translate"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <TranslateSection
                          targetLang={settings.translateTargetLang}
                          instantEvent={instantTranslateEvent}
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                          onChangeTargetLang={setTranslateTargetLang}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'qr' && settings.modules.qr && (
                      <motion.div
                        key="tab-qr"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <QrShareSection
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                        />
                      </motion.div>
                    )}

                    {activeTab === 'calc' && settings.modules.calc && (
                      <motion.div
                        key="tab-calc"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="w-full"
                      >
                        <CalcSection
                          accentColor={computed.accent}
                          isLightSurface={computed.isLightSurface}
                        />
                      </motion.div>
                    )}

                    {visibleTabs.length === 0 && (
                      <motion.div
                        key="tab-empty"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="w-full py-6 text-center"
                      >
                        <p className={`text-[11px] font-medium ${textPrimary}`}>
                          Semua modul tab dinonaktifkan
                        </p>
                        <p className="text-[9.5px] text-zinc-500 mt-1">
                          Aktifkan modul di Settings &gt; Modules &amp; Tabs.
                        </p>
                      </motion.div>
                    )}
                    </AnimatePresence>
                    </Suspense>
                  </div>
                </main>

                {/* External Drag Drop Zone Overlay */}
                <AnimatePresence>
                  {isExternalFileDragging && settings.modules.shelf && (
                    <motion.div
                      key="external-file-dropzone"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      className="absolute inset-2 z-40 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 backdrop-blur-md"
                      style={{
                        borderColor: computed.accent,
                        backgroundColor: computed.isLightSurface
                          ? 'rgba(248, 250, 252, 0.92)'
                          : 'rgba(8, 8, 12, 0.9)',
                      }}
                    >
                      <Upload
                        strokeWidth={1.75}
                        className="w-6 h-6 animate-bounce"
                        style={{ color: computed.accent }}
                      />
                      <p className={`text-[12px] font-semibold ${textPrimary}`}>
                        Lepaskan di Quick File Shelf
                      </p>
                      <p className="text-[10px] text-zinc-400">
                        File atau folder akan disimpan sementara di notch
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Ultra-Clean Centered Floating Glass Dock Pill */}
                <div
                  className="shrink-0 relative z-30 flex items-center justify-center overflow-visible"
                  style={{
                    paddingBottom: sc(activeTab === 'quick' ? 6 : 8),
                    paddingLeft: sc(12),
                    paddingRight: sc(12),
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <nav
                    aria-label="Navigasi & Kontrol"
                    className={`flex items-center rounded-full backdrop-blur-md border overflow-visible ${
                      computed.isLightSurface
                        ? 'bg-slate-900/[0.06] border-slate-900/12 shadow-[0_6px_18px_rgba(15,23,42,0.12)]'
                        : 'bg-white/[0.055] border-white/[0.09] shadow-[0_6px_20px_rgba(0,0,0,0.45)]'
                    }`}
                    style={{
                      height: sc(30),
                      paddingLeft: sc(6),
                      paddingRight: sc(6),
                      gap: sc(2),
                    }}
                  >
                    {visibleTabs.map(({ id, label, Icon }) => {
                      const active = activeTab === id;
                      const hovered = hoveredDockId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab(id);
                          }}
                          onMouseEnter={() => setHoveredDockId(id)}
                          onMouseLeave={() =>
                            setHoveredDockId((cur) => (cur === id ? null : cur))
                          }
                          aria-label={label}
                          className={`relative flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                            active
                              ? computed.isLightSurface
                                ? 'bg-slate-900/10 text-slate-900'
                                : 'bg-white/10 text-white'
                              : computed.isLightSurface
                                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/[0.05]'
                                : 'text-white/45 hover:text-white/90 hover:bg-white/[0.05]'
                          }`}
                          style={{
                            width: sc(26),
                            height: sc(22),
                          }}
                        >
                          <Icon
                            strokeWidth={1.75}
                            style={{ width: sc(15), height: sc(15) }}
                          />
                          {active && (
                            <span
                              className="absolute rounded-full"
                              style={{
                                bottom: Math.max(1.5, sc(1.5)),
                                width: Math.max(3.5, sc(3.5)),
                                height: Math.max(3.5, sc(3.5)),
                                backgroundColor: computed.accent,
                                boxShadow: computed.glowMode
                                  ? `0 0 6px ${computed.accent}`
                                  : 'none',
                              }}
                            />
                          )}
                          <AnimatePresence>
                            {hovered && (
                              <motion.span
                                initial={{ opacity: 0, y: 3, scale: 0.94 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 2, scale: 0.94 }}
                                transition={{ duration: 0.12 }}
                                className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#0B0B10]/95 border border-white/12 text-[9.5px] font-medium text-white whitespace-nowrap shadow-lg"
                              >
                                {label}
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </button>
                      );
                    })}

                    {visibleTabs.length > 0 && (
                      <div
                        className={`w-[1px] h-3 mx-1 shrink-0 ${
                          computed.isLightSurface ? 'bg-slate-900/15' : 'bg-white/10'
                        }`}
                      />
                    )}

                    {(
                      [
                        {
                          id: 'util-ruler',
                          label: isRulerActive ? 'Tutup Ruler' : 'Screen Ruler',
                          aria: 'Screen Ruler',
                          active: isRulerActive,
                          Icon: Ruler,
                          onClick: handleToggleRuler,
                        },
                        {
                          id: 'util-pin',
                          label: isPinned ? 'Lepas Pin' : 'Pin',
                          aria: 'Pin',
                          active: isPinned,
                          Icon: Pin,
                          onClick: handleTogglePin,
                        },
                        {
                          id: 'util-focus',
                          label: isFocusMode ? 'Keluar Focus' : 'Focus Mode',
                          aria: 'Focus Mode',
                          active: isFocusMode,
                          Icon: Moon,
                          onClick: handleToggleFocusMode,
                        },
                        {
                          id: 'util-settings',
                          label: 'Open Settings',
                          aria: 'Settings',
                          active: false,
                          Icon: Settings,
                          onClick: handleOpenSettings,
                        },
                      ] as const
                    ).map((util) => {
                      const UtilIcon = util.Icon;
                      const hovered = hoveredDockId === util.id;
                      return (
                        <button
                          key={util.id}
                          type="button"
                          onClick={util.onClick}
                          onMouseEnter={() => setHoveredDockId(util.id)}
                          onMouseLeave={() =>
                            setHoveredDockId((cur) =>
                              cur === util.id ? null : cur
                            )
                          }
                          aria-label={util.aria}
                          className={`relative flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                            util.active
                              ? computed.isLightSurface
                                ? 'bg-slate-900/10'
                                : 'bg-white/10'
                              : computed.isLightSurface
                                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/[0.05]'
                                : 'text-white/45 hover:text-white/90 hover:bg-white/[0.05]'
                          }`}
                          style={{
                            width: sc(24),
                            height: sc(22),
                            ...(util.active
                              ? {
                                  color: computed.accent,
                                  filter: computed.glowMode
                                    ? `drop-shadow(0 0 6px ${computed.accent})`
                                    : undefined,
                                }
                              : {}),
                          }}
                        >
                          <UtilIcon
                            strokeWidth={1.75}
                            style={{ width: sc(15), height: sc(15) }}
                          />
                          <AnimatePresence>
                            {hovered && (
                              <motion.span
                                initial={{ opacity: 0, y: 3, scale: 0.94 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 2, scale: 0.94 }}
                                transition={{ duration: 0.12 }}
                                className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#0B0B10]/95 border border-white/12 text-[9.5px] font-medium text-white whitespace-nowrap shadow-lg"
                              >
                                {util.label}
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </button>
                      );
                    })}
                  </nav>
                </div>
              </>
            )}
          </div>
            </motion.div>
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
                  onClickReminder={handleClickReminderSatellite}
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
