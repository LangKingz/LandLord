import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdzanPresetId,
  AutoHideMode,
  AutoHidePresetAppId,
  DualToneGlowId,
  LayoutMode,
  MascotEyeColorMode,
  ModuleId,
  ModulesPreferences,
  QuickTileId,
  QuickTilesPreferences,
  SatelliteId,
  ShortcutActionId,
  ShortcutConfig,
  StandbyDisplayMode,
  ThemePresetId,
  ThemeSettings,
  TranslateLanguageCode,
} from '../types/dragonland';

export const DEFAULT_SHORTCUTS: ShortcutConfig = {
  toggleNotch: 'Alt+Space',
  instantTranslate: 'Alt+T',
  toggleFocus: 'Alt+F',
};

const STORAGE_KEY = 'dragonland_theme_settings_v1';

export const AUTO_HIDE_PRESET_APPS: Array<{
  id: AutoHidePresetAppId;
  label: string;
  sampleExe: string;
}> = [
  { id: 'vscode', label: 'VS Code', sampleExe: 'code.exe' },
  { id: 'office', label: 'Word / Excel', sampleExe: 'winword.exe' },
  { id: 'figma', label: 'Figma', sampleExe: 'figma.exe' },
  { id: 'discord', label: 'Discord', sampleExe: 'discord.exe' },
  { id: 'games', label: 'Games', sampleExe: 'Fullscreen / Game' },
];

export function normalizeProcessInput(raw: string): string {
  const base = raw.trim().split(/[/\\]/).pop() ?? '';
  const cleaned = base.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.endsWith('.exe') ? cleaned : `${cleaned}.exe`;
}

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  preset: 'solid-black',
  layoutMode: 'attached',
  standbyDisplayMode: 'chibi-companion',
  dualToneGlow: 'cyan-violet',
  auraIntensity: 0.3,
  mascotEyeMode: 'white',
  mascotEyeColor: '#38BDF8',
  mascotEyeTracking: true,
  showAvatarHeadset: false,
  autoLyrics: false,
  notchScale: 1.1,
  backgroundColor: '#050507',
  accentColor: '#A78BFA',
  glassOpacity: 0.68,
  glowMode: true,
  standbyWidth: 196,
  maxSatellites: 2,
  satellites: {
    wifi: true,
    reminder: true,
  },
  prayerEnabled: false,
  prayerCity: 'Pontianak',
  adzanAudioEnabled: true,
  adzanVolume: 0.7,
  adzanPreset: 'mishary',
  adzanCustomPath: '',
  adzanCustomName: '',
  modules: {
    media: true,
    calendar: true,
    prayer: false,
    focus: true,
    system: true,
    clipboard: true,
    notes: false,
    controls: false,
    shelf: true,
    translate: true,
    qr: false,
    calc: false,
  },
  quickTiles: {
    wifi: true,
    bluetooth: true,
    focus: true,
    capture: true,
    media: true,
  },
  windowsNotificationsEnabled: true,
  showMiniLyricsInIdle: false,
  defaultFocusMode: false,
  autoHideOnBrowse: true,
  autoHideMode: 'browser',
  autoHidePresets: {
    vscode: true,
    office: false,
    figma: false,
    discord: false,
    games: true,
  },
  autoHideCustomApps: [],
  autoCheckUpdates: true,
  shortcuts: { ...DEFAULT_SHORTCUTS },
  targetDisplayId: null,
  translateTargetLang: 'id',
};

export const THEME_PRESETS: Array<{
  id: ThemePresetId;
  label: string;
  description: string;
  previewBg: string;
}> = [
  {
    id: 'solid-black',
    label: 'Pure Black',
    description: '#050507',
    previewBg: '#050507',
  },
  {
    id: 'dark-slate',
    label: 'Matte Slate',
    description: '#14141E',
    previewBg: '#14141E',
  },
  {
    id: 'frosted-glassy',
    label: 'Subtle Glass',
    description: 'Translucent',
    previewBg: 'rgba(20, 22, 34, 0.68)',
  },
  {
    id: 'custom',
    label: 'Custom',
    description: 'Picker',
    previewBg: 'linear-gradient(135deg, #A78BFA 0%, #52525B 100%)',
  },
];

export const ACCENT_SWATCHES = [
  '#A78BFA',
  '#8B5CF6',
  '#FF8A76',
  '#38BDF8',
  '#10B981',
  '#F59E0B',
];

export const NOTCH_SCALE_PRESETS = [
  { id: 'small', label: 'Small', value: 0.9 },
  { id: 'medium', label: 'Medium', value: 1.1 },
  { id: 'large', label: 'Large', value: 1.25 },
] as const;

export function clampNotchScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1.1;
  return Math.round(Math.max(0.85, Math.min(1.35, scale)) * 100) / 100;
}

function normalizeHex(hex: string, fallback: string): string {
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgba(
  hex: string,
  alpha: number,
  fallbackHex = '#0B0B0F'
): string {
  const valid = normalizeHex(hex, fallbackHex);
  const r = Number.parseInt(valid.slice(1, 3), 16);
  const g = Number.parseInt(valid.slice(3, 5), 16);
  const b = Number.parseInt(valid.slice(5, 7), 16);
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clampedAlpha.toFixed(2)})`;
}

function isLightHex(hex: string): boolean {
  const valid = normalizeHex(hex, '#0B0B0F');
  const r = Number.parseInt(valid.slice(1, 3), 16);
  const g = Number.parseInt(valid.slice(3, 5), 16);
  const b = Number.parseInt(valid.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function clampAuraIntensity(intensity: number): number {
  if (!Number.isFinite(intensity)) return 0.3;
  return Math.round(Math.max(0.15, Math.min(0.65, intensity)) * 100) / 100;
}

function sanitizeThemeSettings(
  parsed: Partial<ThemeSettings> | null | undefined
): ThemeSettings {
  if (!parsed || typeof parsed !== 'object') return DEFAULT_THEME_SETTINGS;

  const validPresets: ThemePresetId[] = [
    'solid-black',
    'dark-slate',
    'frosted-glassy',
    'custom',
  ];
  const preset: ThemePresetId = validPresets.includes(
    parsed.preset as ThemePresetId
  )
    ? (parsed.preset as ThemePresetId)
    : DEFAULT_THEME_SETTINGS.preset;

  const layoutMode: LayoutMode =
    parsed.layoutMode === 'floating' ? 'floating' : 'attached';

  const rawStandbyMode = parsed.standbyDisplayMode as string | undefined;
  const standbyDisplayMode: StandbyDisplayMode =
    rawStandbyMode === 'telemetry-ring' || rawStandbyMode === 'mascot-only'
      ? 'telemetry-ring'
      : rawStandbyMode === 'chibi-companion' || rawStandbyMode === 'mascot-clock'
        ? 'chibi-companion'
        : DEFAULT_THEME_SETTINGS.standbyDisplayMode;

  const validDualTones: DualToneGlowId[] = [
    'cyan-violet',
    'violet-peach',
    'emerald-cyan',
    'accent-pair',
  ];
  const dualToneGlow: DualToneGlowId = validDualTones.includes(
    parsed.dualToneGlow as DualToneGlowId
  )
    ? (parsed.dualToneGlow as DualToneGlowId)
    : DEFAULT_THEME_SETTINGS.dualToneGlow;

  const validEyeModes: MascotEyeColorMode[] = ['white', 'accent', 'custom'];
  const mascotEyeMode: MascotEyeColorMode = validEyeModes.includes(
    parsed.mascotEyeMode as MascotEyeColorMode
  )
    ? (parsed.mascotEyeMode as MascotEyeColorMode)
    : DEFAULT_THEME_SETTINGS.mascotEyeMode;

  const maxSatRaw = Number(parsed.maxSatellites);
  const maxSatellites: 1 | 2 = maxSatRaw === 1 ? 1 : 2;

  const validAutoHideModes: AutoHideMode[] = [
    'off',
    'browser',
    'maximized',
    'custom',
  ];
  const autoHideMode: AutoHideMode = validAutoHideModes.includes(
    parsed.autoHideMode as AutoHideMode
  )
    ? (parsed.autoHideMode as AutoHideMode)
    : parsed.autoHideOnBrowse === false
      ? 'off'
      : DEFAULT_THEME_SETTINGS.autoHideMode;

  const autoHideCustomApps: string[] = [];
  if (Array.isArray(parsed.autoHideCustomApps)) {
    const seen = new Set<string>();
    for (const rawApp of parsed.autoHideCustomApps) {
      if (typeof rawApp !== 'string') continue;
      const norm = normalizeProcessInput(rawApp);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        autoHideCustomApps.push(norm);
      }
    }
  }

  const rawPrayerFlag =
    typeof parsed.modules?.prayer === 'boolean'
      ? parsed.modules.prayer
      : Boolean(parsed.prayerEnabled);

  const modules: ModulesPreferences = {
    media:
      typeof parsed.modules?.media === 'boolean'
        ? parsed.modules.media
        : DEFAULT_THEME_SETTINGS.modules.media,
    calendar:
      typeof parsed.modules?.calendar === 'boolean'
        ? parsed.modules.calendar
        : DEFAULT_THEME_SETTINGS.modules.calendar,
    prayer: rawPrayerFlag,
    focus:
      typeof parsed.modules?.focus === 'boolean'
        ? parsed.modules.focus
        : DEFAULT_THEME_SETTINGS.modules.focus,
    system:
      typeof parsed.modules?.system === 'boolean'
        ? parsed.modules.system
        : DEFAULT_THEME_SETTINGS.modules.system,
    clipboard:
      typeof parsed.modules?.clipboard === 'boolean'
        ? parsed.modules.clipboard
        : DEFAULT_THEME_SETTINGS.modules.clipboard,
    notes:
      typeof parsed.modules?.notes === 'boolean'
        ? parsed.modules.notes
        : DEFAULT_THEME_SETTINGS.modules.notes,
    controls:
      typeof parsed.modules?.controls === 'boolean'
        ? parsed.modules.controls
        : DEFAULT_THEME_SETTINGS.modules.controls,
    shelf:
      typeof parsed.modules?.shelf === 'boolean'
        ? parsed.modules.shelf
        : DEFAULT_THEME_SETTINGS.modules.shelf,
    translate:
      typeof parsed.modules?.translate === 'boolean'
        ? parsed.modules.translate
        : DEFAULT_THEME_SETTINGS.modules.translate,
    qr:
      typeof parsed.modules?.qr === 'boolean'
        ? parsed.modules.qr
        : DEFAULT_THEME_SETTINGS.modules.qr,
    calc:
      typeof parsed.modules?.calc === 'boolean'
        ? parsed.modules.calc
        : DEFAULT_THEME_SETTINGS.modules.calc,
  };

  const quickTiles: QuickTilesPreferences = {
    wifi:
      typeof parsed.quickTiles?.wifi === 'boolean'
        ? parsed.quickTiles.wifi
        : DEFAULT_THEME_SETTINGS.quickTiles.wifi,
    bluetooth:
      typeof parsed.quickTiles?.bluetooth === 'boolean'
        ? parsed.quickTiles.bluetooth
        : DEFAULT_THEME_SETTINGS.quickTiles.bluetooth,
    focus:
      typeof parsed.quickTiles?.focus === 'boolean'
        ? parsed.quickTiles.focus
        : DEFAULT_THEME_SETTINGS.quickTiles.focus,
    capture:
      typeof parsed.quickTiles?.capture === 'boolean'
        ? parsed.quickTiles.capture
        : DEFAULT_THEME_SETTINGS.quickTiles.capture,
    media:
      typeof parsed.quickTiles?.media === 'boolean'
        ? parsed.quickTiles.media
        : DEFAULT_THEME_SETTINGS.quickTiles.media,
  };

  const shortcuts: ShortcutConfig = {
    toggleNotch:
      typeof parsed.shortcuts?.toggleNotch === 'string' &&
      parsed.shortcuts.toggleNotch.trim()
        ? parsed.shortcuts.toggleNotch.trim()
        : DEFAULT_SHORTCUTS.toggleNotch,
    instantTranslate:
      typeof parsed.shortcuts?.instantTranslate === 'string' &&
      parsed.shortcuts.instantTranslate.trim()
        ? parsed.shortcuts.instantTranslate.trim()
        : DEFAULT_SHORTCUTS.instantTranslate,
    toggleFocus:
      typeof parsed.shortcuts?.toggleFocus === 'string' &&
      parsed.shortcuts.toggleFocus.trim()
        ? parsed.shortcuts.toggleFocus.trim()
        : DEFAULT_SHORTCUTS.toggleFocus,
  };

  const validLangs: TranslateLanguageCode[] = ['id', 'en', 'ja', 'ko', 'ar'];
  const translateTargetLang: TranslateLanguageCode = validLangs.includes(
    parsed.translateTargetLang as TranslateLanguageCode
  )
    ? (parsed.translateTargetLang as TranslateLanguageCode)
    : DEFAULT_THEME_SETTINGS.translateTargetLang;

  const validAdzanPresets: AdzanPresetId[] = [
    'mishary',
    'makkah',
    'local',
    'custom',
  ];
  const adzanPreset: AdzanPresetId = validAdzanPresets.includes(
    parsed.adzanPreset as AdzanPresetId
  )
    ? (parsed.adzanPreset as AdzanPresetId)
    : DEFAULT_THEME_SETTINGS.adzanPreset;

  return {
    preset,
    layoutMode,
    standbyDisplayMode,
    dualToneGlow,
    auraIntensity:
      typeof parsed.auraIntensity === 'number' &&
      Number.isFinite(parsed.auraIntensity)
        ? clampAuraIntensity(parsed.auraIntensity)
        : DEFAULT_THEME_SETTINGS.auraIntensity,
    mascotEyeMode,
    mascotEyeColor: normalizeHex(
      parsed.mascotEyeColor ?? DEFAULT_THEME_SETTINGS.mascotEyeColor,
      DEFAULT_THEME_SETTINGS.mascotEyeColor
    ),
    mascotEyeTracking:
      typeof parsed.mascotEyeTracking === 'boolean'
        ? parsed.mascotEyeTracking
        : DEFAULT_THEME_SETTINGS.mascotEyeTracking,
    showAvatarHeadset:
      typeof parsed.showAvatarHeadset === 'boolean'
        ? parsed.showAvatarHeadset
        : DEFAULT_THEME_SETTINGS.showAvatarHeadset,
    autoLyrics:
      typeof parsed.autoLyrics === 'boolean'
        ? parsed.autoLyrics
        : DEFAULT_THEME_SETTINGS.autoLyrics,
    notchScale:
      typeof parsed.notchScale === 'number' && Number.isFinite(parsed.notchScale)
        ? clampNotchScale(parsed.notchScale)
        : DEFAULT_THEME_SETTINGS.notchScale,
    backgroundColor: normalizeHex(
      parsed.backgroundColor ?? DEFAULT_THEME_SETTINGS.backgroundColor,
      DEFAULT_THEME_SETTINGS.backgroundColor
    ),
    accentColor: normalizeHex(
      parsed.accentColor ?? DEFAULT_THEME_SETTINGS.accentColor,
      DEFAULT_THEME_SETTINGS.accentColor
    ),
    glassOpacity:
      typeof parsed.glassOpacity === 'number' &&
      Number.isFinite(parsed.glassOpacity)
        ? Math.max(0.2, Math.min(0.95, parsed.glassOpacity))
        : DEFAULT_THEME_SETTINGS.glassOpacity,
    glowMode:
      typeof parsed.glowMode === 'boolean'
        ? parsed.glowMode
        : DEFAULT_THEME_SETTINGS.glowMode,
    standbyWidth:
      typeof parsed.standbyWidth === 'number' &&
      Number.isFinite(parsed.standbyWidth)
        ? Math.max(140, Math.min(260, Math.round(parsed.standbyWidth)))
        : DEFAULT_THEME_SETTINGS.standbyWidth,
    maxSatellites,
    satellites: {
      wifi:
        typeof parsed.satellites?.wifi === 'boolean'
          ? parsed.satellites.wifi
          : DEFAULT_THEME_SETTINGS.satellites.wifi,
      reminder:
        typeof parsed.satellites?.reminder === 'boolean'
          ? parsed.satellites.reminder
          : DEFAULT_THEME_SETTINGS.satellites.reminder,
    },
    prayerEnabled: rawPrayerFlag,
    prayerCity:
      typeof parsed.prayerCity === 'string' && parsed.prayerCity.trim()
        ? parsed.prayerCity.trim()
        : DEFAULT_THEME_SETTINGS.prayerCity,
    adzanAudioEnabled:
      typeof parsed.adzanAudioEnabled === 'boolean'
        ? parsed.adzanAudioEnabled
        : DEFAULT_THEME_SETTINGS.adzanAudioEnabled,
    adzanVolume:
      typeof parsed.adzanVolume === 'number' && Number.isFinite(parsed.adzanVolume)
        ? Math.round(Math.max(0.1, Math.min(1, parsed.adzanVolume)) * 100) / 100
        : DEFAULT_THEME_SETTINGS.adzanVolume,
    adzanPreset,
    adzanCustomPath:
      typeof parsed.adzanCustomPath === 'string'
        ? parsed.adzanCustomPath
        : '',
    adzanCustomName:
      typeof parsed.adzanCustomName === 'string'
        ? parsed.adzanCustomName
        : '',
    modules,
    quickTiles,
    windowsNotificationsEnabled:
      typeof parsed.windowsNotificationsEnabled === 'boolean'
        ? parsed.windowsNotificationsEnabled
        : DEFAULT_THEME_SETTINGS.windowsNotificationsEnabled,
    showMiniLyricsInIdle:
      typeof parsed.showMiniLyricsInIdle === 'boolean'
        ? parsed.showMiniLyricsInIdle
        : DEFAULT_THEME_SETTINGS.showMiniLyricsInIdle,
    defaultFocusMode: Boolean(parsed.defaultFocusMode),
    autoHideOnBrowse: autoHideMode !== 'off',
    autoHideMode,
    autoHidePresets: {
      vscode:
        typeof parsed.autoHidePresets?.vscode === 'boolean'
          ? parsed.autoHidePresets.vscode
          : DEFAULT_THEME_SETTINGS.autoHidePresets.vscode,
      office:
        typeof parsed.autoHidePresets?.office === 'boolean'
          ? parsed.autoHidePresets.office
          : DEFAULT_THEME_SETTINGS.autoHidePresets.office,
      figma:
        typeof parsed.autoHidePresets?.figma === 'boolean'
          ? parsed.autoHidePresets.figma
          : DEFAULT_THEME_SETTINGS.autoHidePresets.figma,
      discord:
        typeof parsed.autoHidePresets?.discord === 'boolean'
          ? parsed.autoHidePresets.discord
          : DEFAULT_THEME_SETTINGS.autoHidePresets.discord,
      games:
        typeof parsed.autoHidePresets?.games === 'boolean'
          ? parsed.autoHidePresets.games
          : DEFAULT_THEME_SETTINGS.autoHidePresets.games,
    },
    autoHideCustomApps,
    autoCheckUpdates:
      typeof parsed.autoCheckUpdates === 'boolean'
        ? parsed.autoCheckUpdates
        : DEFAULT_THEME_SETTINGS.autoCheckUpdates,
    shortcuts,
    targetDisplayId:
      typeof parsed.targetDisplayId === 'number' &&
      Number.isFinite(parsed.targetDisplayId)
        ? parsed.targetDisplayId
        : null,
    translateTargetLang,
  };
}

function loadInitialSettings(): ThemeSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_SETTINGS;
    return sanitizeThemeSettings(JSON.parse(raw) as Partial<ThemeSettings>);
  } catch {
    return DEFAULT_THEME_SETTINGS;
  }
}

export function useThemeSettings() {
  const [settings, setSettings] = useState<ThemeSettings>(loadInitialSettings);
  const skipSyncRef = useRef(false);
  const hasMountedRef = useRef(false);

  // Sync localStorage & broadcast real-time IPC updates only from the originating window
  useEffect(() => {
    if (skipSyncRef.current) {
      skipSyncRef.current = false;
      return;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota or private mode issues
    }

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      const isSettingsWin = window.location.hash.toLowerCase().includes('settings');
      if (!isSettingsWin) {
        window.dragonland?.sendSettingsUpdate(settings);
      }
      return;
    }

    window.dragonland?.sendSettingsUpdate(settings);
  }, [settings]);

  // Listen for authoritative updates from the other Electron window (SettingsWindow <-> NotchWindow)
  useEffect(() => {
    if (window.dragonland) {
      let active = true;
      void window.dragonland.getLatestSettings().then((remote) => {
        if (!active || !remote) return;
        skipSyncRef.current = true;
        hasMountedRef.current = true;
        setSettings(sanitizeThemeSettings(remote));
      });

      const unsubscribe = window.dragonland.onSettingsUpdated((incoming) => {
        if (!active) return;
        skipSyncRef.current = true;
        hasMountedRef.current = true;
        setSettings(sanitizeThemeSettings(incoming));
      });

      return () => {
        active = false;
        unsubscribe();
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          skipSyncRef.current = true;
          hasMountedRef.current = true;
          setSettings(
            sanitizeThemeSettings(JSON.parse(e.newValue) as Partial<ThemeSettings>)
          );
        } catch {
          // Ignore malformed storage event
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const selectPreset = useCallback((preset: ThemePresetId) => {
    setSettings((prev) => {
      if (preset === 'solid-black') {
        return { ...prev, preset, backgroundColor: '#050507' };
      }
      if (preset === 'dark-slate') {
        return { ...prev, preset, backgroundColor: '#14141E' };
      }
      if (preset === 'frosted-glassy') {
        return { ...prev, preset, backgroundColor: '#161824' };
      }
      return { ...prev, preset };
    });
  }, []);

  const setLayoutMode = useCallback((layoutMode: LayoutMode) => {
    setSettings((prev) => ({
      ...prev,
      layoutMode,
    }));
  }, []);

  const setStandbyDisplayMode = useCallback(
    (standbyDisplayMode: StandbyDisplayMode) => {
      setSettings((prev) => ({
        ...prev,
        standbyDisplayMode,
      }));
    },
    []
  );

  const setAuraIntensity = useCallback((auraIntensity: number) => {
    setSettings((prev) => ({
      ...prev,
      auraIntensity: clampAuraIntensity(auraIntensity),
    }));
  }, []);

  const setMascotEyeMode = useCallback((mascotEyeMode: MascotEyeColorMode) => {
    setSettings((prev) => ({
      ...prev,
      mascotEyeMode,
    }));
  }, []);

  const setMascotEyeColor = useCallback((mascotEyeColor: string) => {
    setSettings((prev) => ({
      ...prev,
      mascotEyeMode: 'custom',
      mascotEyeColor: normalizeHex(mascotEyeColor, '#FFFFFF'),
    }));
  }, []);

  const setMascotEyeTracking = useCallback((mascotEyeTracking: boolean) => {
    setSettings((prev) => ({
      ...prev,
      mascotEyeTracking,
    }));
  }, []);

  const setDualToneGlow = useCallback((dualToneGlow: DualToneGlowId) => {
    setSettings((prev) => ({
      ...prev,
      dualToneGlow,
    }));
  }, []);

  const setShowAvatarHeadset = useCallback((showAvatarHeadset: boolean) => {
    setSettings((prev) => ({
      ...prev,
      showAvatarHeadset,
    }));
  }, []);

  const setAutoLyrics = useCallback((autoLyrics: boolean) => {
    setSettings((prev) => ({
      ...prev,
      autoLyrics,
    }));
  }, []);

  const setNotchScale = useCallback((notchScale: number) => {
    setSettings((prev) => ({
      ...prev,
      notchScale: clampNotchScale(notchScale),
    }));
  }, []);

  const setBackgroundColor = useCallback((backgroundColor: string) => {
    setSettings((prev) => ({
      ...prev,
      preset: 'custom',
      backgroundColor,
    }));
  }, []);

  const setAccentColor = useCallback((accentColor: string) => {
    setSettings((prev) => ({
      ...prev,
      accentColor,
    }));
  }, []);

  const setGlassOpacity = useCallback((glassOpacity: number) => {
    setSettings((prev) => ({
      ...prev,
      glassOpacity: Math.max(0.2, Math.min(0.95, glassOpacity)),
    }));
  }, []);

  const setGlowMode = useCallback((glowMode: boolean) => {
    setSettings((prev) => ({
      ...prev,
      glowMode,
    }));
  }, []);

  const setStandbyWidth = useCallback((standbyWidth: number) => {
    setSettings((prev) => ({
      ...prev,
      standbyWidth: Math.max(140, Math.min(260, Math.round(standbyWidth))),
    }));
  }, []);

  const setMaxSatellites = useCallback((maxSatellites: 1 | 2) => {
    setSettings((prev) => ({
      ...prev,
      maxSatellites,
    }));
  }, []);

  const setSatelliteEnabled = useCallback(
    (id: SatelliteId, enabled: boolean) => {
      setSettings((prev) => ({
        ...prev,
        satellites: {
          ...prev.satellites,
          [id]: enabled,
        },
      }));
    },
    []
  );

  const setPrayerEnabled = useCallback((prayerEnabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      prayerEnabled,
      modules: {
        ...prev.modules,
        prayer: prayerEnabled,
      },
    }));
  }, []);

  const setModuleEnabled = useCallback((id: ModuleId, enabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      ...(id === 'prayer' ? { prayerEnabled: enabled } : {}),
      modules: {
        ...prev.modules,
        [id]: enabled,
      },
    }));
  }, []);

  const setQuickTileEnabled = useCallback((id: QuickTileId, enabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      quickTiles: {
        ...prev.quickTiles,
        [id]: enabled,
      },
    }));
  }, []);

  const setAdzanPreset = useCallback((adzanPreset: AdzanPresetId) => {
    setSettings((prev) => ({
      ...prev,
      adzanPreset,
    }));
  }, []);

  const setAdzanCustomFile = useCallback((path: string, name: string) => {
    setSettings((prev) => ({
      ...prev,
      adzanPreset: 'custom',
      adzanCustomPath: path,
      adzanCustomName: name,
    }));
  }, []);

  const setPrayerCity = useCallback((prayerCity: string) => {
    setSettings((prev) => ({
      ...prev,
      prayerCity: prayerCity.trim() || 'Pontianak',
    }));
  }, []);

  const setAdzanAudioEnabled = useCallback((adzanAudioEnabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      adzanAudioEnabled,
    }));
  }, []);

  const setAdzanVolume = useCallback((adzanVolume: number) => {
    setSettings((prev) => ({
      ...prev,
      adzanVolume:
        Math.round(Math.max(0.1, Math.min(1, adzanVolume)) * 100) / 100,
    }));
  }, []);

  const setWindowsNotificationsEnabled = useCallback(
    (windowsNotificationsEnabled: boolean) => {
      setSettings((prev) => ({
        ...prev,
        windowsNotificationsEnabled,
      }));
    },
    []
  );

  const setShowMiniLyricsInIdle = useCallback(
    (showMiniLyricsInIdle: boolean) => {
      setSettings((prev) => ({
        ...prev,
        showMiniLyricsInIdle,
      }));
    },
    []
  );

  const setDefaultFocusMode = useCallback((defaultFocusMode: boolean) => {
    setSettings((prev) => ({
      ...prev,
      defaultFocusMode,
    }));
  }, []);

  const setAutoHideOnBrowse = useCallback((autoHideOnBrowse: boolean) => {
    setSettings((prev) => ({
      ...prev,
      autoHideOnBrowse,
      autoHideMode: autoHideOnBrowse
        ? prev.autoHideMode === 'off'
          ? 'browser'
          : prev.autoHideMode
        : 'off',
    }));
  }, []);

  const setAutoHideMode = useCallback((autoHideMode: AutoHideMode) => {
    setSettings((prev) => ({
      ...prev,
      autoHideMode,
      autoHideOnBrowse: autoHideMode !== 'off',
    }));
  }, []);

  const toggleAutoHidePreset = useCallback((id: AutoHidePresetAppId) => {
    setSettings((prev) => ({
      ...prev,
      autoHidePresets: {
        ...prev.autoHidePresets,
        [id]: !prev.autoHidePresets[id],
      },
    }));
  }, []);

  const addAutoHideCustomApp = useCallback((rawName: string) => {
    const norm = normalizeProcessInput(rawName);
    if (!norm) return;
    setSettings((prev) => {
      if (prev.autoHideCustomApps.includes(norm)) return prev;
      return {
        ...prev,
        autoHideCustomApps: [...prev.autoHideCustomApps, norm],
      };
    });
  }, []);

  const removeAutoHideCustomApp = useCallback((target: string) => {
    setSettings((prev) => ({
      ...prev,
      autoHideCustomApps: prev.autoHideCustomApps.filter((a) => a !== target),
    }));
  }, []);

  const setAutoCheckUpdates = useCallback((autoCheckUpdates: boolean) => {
    setSettings((prev) => ({
      ...prev,
      autoCheckUpdates,
    }));
  }, []);

  const setShortcut = useCallback(
    (action: ShortcutActionId, accelerator: string) => {
      const cleaned = accelerator.trim();
      if (!cleaned) return;
      setSettings((prev) => ({
        ...prev,
        shortcuts: {
          ...prev.shortcuts,
          [action]: cleaned,
        },
      }));
    },
    []
  );

  const resetShortcuts = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      shortcuts: { ...DEFAULT_SHORTCUTS },
    }));
  }, []);

  const setTargetDisplayId = useCallback((targetDisplayId: number | null) => {
    setSettings((prev) => ({
      ...prev,
      targetDisplayId,
    }));
  }, []);

  const setTranslateTargetLang = useCallback(
    (translateTargetLang: TranslateLanguageCode) => {
      setSettings((prev) => ({
        ...prev,
        translateTargetLang,
      }));
    },
    []
  );

  const resetTheme = useCallback(() => {
    setSettings(DEFAULT_THEME_SETTINGS);
  }, []);

  const computed = useMemo(() => {
    const isGlass = settings.preset === 'frosted-glassy';
    const isFloating = settings.layoutMode === 'floating';
    const resolvedBgHex =
      settings.preset === 'solid-black'
        ? '#050507'
        : settings.preset === 'dark-slate'
          ? '#14141E'
          : settings.preset === 'frosted-glassy'
            ? '#161824'
            : normalizeHex(settings.backgroundColor, '#050507');

    const accent = normalizeHex(settings.accentColor, '#A78BFA');
    const isLightSurface = !isGlass && isLightHex(resolvedBgHex);

    const background = isGlass
      ? hexToRgba(resolvedBgHex, settings.glassOpacity, '#161824')
      : resolvedBgHex;

    const baseBorderColor = isGlass
      ? 'rgba(255, 255, 255, 0.10)'
      : isLightSurface
        ? 'rgba(15, 23, 42, 0.12)'
        : 'rgba(255, 255, 255, 0.08)';

    const borderColor = baseBorderColor;

    const accentPairRight =
      accent.toUpperCase() === '#38BDF8' ? '#8B5CF6' : '#38BDF8';

    const mascotEyeColor =
      settings.mascotEyeMode === 'accent'
        ? accent
        : settings.mascotEyeMode === 'custom'
          ? normalizeHex(settings.mascotEyeColor, '#FFFFFF')
          : '#FFFFFF';

    const auraColors = !settings.glowMode
      ? null
      : settings.dualToneGlow === 'violet-peach'
        ? {
            left: 'rgba(139, 92, 246, 0.55)',
            right: 'rgba(255, 138, 118, 0.55)',
          }
        : settings.dualToneGlow === 'emerald-cyan'
          ? {
              left: 'rgba(16, 185, 129, 0.52)',
              right: 'rgba(56, 189, 248, 0.52)',
            }
          : settings.dualToneGlow === 'accent-pair'
            ? {
                left: hexToRgba(accent, 0.56),
                right:
                  accentPairRight === '#8B5CF6'
                    ? 'rgba(139, 92, 246, 0.50)'
                    : 'rgba(56, 189, 248, 0.50)',
              }
            : {
                left: 'rgba(56, 189, 248, 0.55)',
                right: 'rgba(139, 92, 246, 0.55)',
              };

    const notchStyle: CSSProperties = {
      backgroundColor: background,
      border: isFloating ? `1px solid ${borderColor}` : undefined,
      boxShadow: isFloating ? '0 10px 26px rgba(0, 0, 0, 0.58)' : 'none',
      ['--accent-color' as string]: accent,
    };

    const panelStyle: CSSProperties = {
      backgroundColor: isGlass
        ? hexToRgba(
            resolvedBgHex,
            Math.min(0.92, settings.glassOpacity + 0.14),
            '#161824'
          )
        : resolvedBgHex,
      border: `1px solid ${borderColor}`,
      boxShadow: settings.glowMode
        ? `0 16px 38px rgba(0, 0, 0, 0.65), 0 0 24px -6px ${hexToRgba(accent, 0.25)}`
        : '0 14px 36px rgba(0, 0, 0, 0.65)',
      ['--accent-color' as string]: accent,
    };

    return {
      isGlass,
      isFloating,
      isLightSurface,
      glowMode: settings.glowMode,
      auraColors,
      auraIntensity: settings.auraIntensity,
      mascotEyeColor,
      resolvedBgHex,
      background,
      borderColor,
      accent,
      notchStyle,
      panelStyle,
    };
  }, [settings]);

  return {
    settings,
    computed,
    selectPreset,
    setLayoutMode,
    setStandbyDisplayMode,
    setDualToneGlow,
    setAuraIntensity,
    setMascotEyeMode,
    setMascotEyeColor,
    setMascotEyeTracking,
    setShowAvatarHeadset,
    setAutoLyrics,
    setNotchScale,
    setBackgroundColor,
    setAccentColor,
    setGlassOpacity,
    setGlowMode,
    setStandbyWidth,
    setMaxSatellites,
    setSatelliteEnabled,
    setPrayerEnabled,
    setModuleEnabled,
    setQuickTileEnabled,
    setPrayerCity,
    setAdzanAudioEnabled,
    setAdzanVolume,
    setAdzanPreset,
    setAdzanCustomFile,
    setWindowsNotificationsEnabled,
    setShowMiniLyricsInIdle,
    setDefaultFocusMode,
    setAutoHideOnBrowse,
    setAutoHideMode,
    toggleAutoHidePreset,
    addAutoHideCustomApp,
    removeAutoHideCustomApp,
    setAutoCheckUpdates,
    setShortcut,
    resetShortcuts,
    setTargetDisplayId,
    setTranslateTargetLang,
    resetTheme,
  };
}
