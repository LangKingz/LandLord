import { CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutMode,
  SatelliteId,
  ThemePresetId,
  ThemeSettings,
} from '../types/dragonland';

const STORAGE_KEY = 'dragonland_theme_settings_v1';

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  preset: 'solid-black',
  layoutMode: 'attached',
  backgroundColor: '#050507',
  accentColor: '#A78BFA',
  glassOpacity: 0.68,
  glowMode: false,
  standbyWidth: 170,
  maxSatellites: 2,
  satellites: {
    audio: true,
    battery: true,
    wifi: true,
    reminder: true,
  },
  prayerEnabled: false,
  prayerCity: 'Pontianak',
  windowsNotificationsEnabled: true,
  showMiniLyricsInIdle: true,
  defaultFocusMode: false,
  autoHideOnBrowse: true,
  autoCheckUpdates: true,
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

function loadInitialSettings(): ThemeSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ThemeSettings>;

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

    return {
      preset,
      layoutMode,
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
      maxSatellites:
        parsed.maxSatellites === 1 ||
        parsed.maxSatellites === 2 ||
        parsed.maxSatellites === 3
          ? parsed.maxSatellites
          : DEFAULT_THEME_SETTINGS.maxSatellites,
      satellites: {
        audio:
          typeof parsed.satellites?.audio === 'boolean'
            ? parsed.satellites.audio
            : DEFAULT_THEME_SETTINGS.satellites.audio,
        battery:
          typeof parsed.satellites?.battery === 'boolean'
            ? parsed.satellites.battery
            : DEFAULT_THEME_SETTINGS.satellites.battery,
        wifi:
          typeof parsed.satellites?.wifi === 'boolean'
            ? parsed.satellites.wifi
            : DEFAULT_THEME_SETTINGS.satellites.wifi,
        reminder:
          typeof parsed.satellites?.reminder === 'boolean'
            ? parsed.satellites.reminder
            : DEFAULT_THEME_SETTINGS.satellites.reminder,
      },
      prayerEnabled: Boolean(parsed.prayerEnabled),
      prayerCity:
        typeof parsed.prayerCity === 'string' && parsed.prayerCity.trim()
          ? parsed.prayerCity.trim()
          : DEFAULT_THEME_SETTINGS.prayerCity,
      windowsNotificationsEnabled:
        typeof parsed.windowsNotificationsEnabled === 'boolean'
          ? parsed.windowsNotificationsEnabled
          : DEFAULT_THEME_SETTINGS.windowsNotificationsEnabled,
      showMiniLyricsInIdle:
        typeof parsed.showMiniLyricsInIdle === 'boolean'
          ? parsed.showMiniLyricsInIdle
          : DEFAULT_THEME_SETTINGS.showMiniLyricsInIdle,
      defaultFocusMode: Boolean(parsed.defaultFocusMode),
      autoHideOnBrowse:
        typeof parsed.autoHideOnBrowse === 'boolean'
          ? parsed.autoHideOnBrowse
          : DEFAULT_THEME_SETTINGS.autoHideOnBrowse,
      autoCheckUpdates:
        typeof parsed.autoCheckUpdates === 'boolean'
          ? parsed.autoCheckUpdates
          : DEFAULT_THEME_SETTINGS.autoCheckUpdates,
    };
  } catch {
    return DEFAULT_THEME_SETTINGS;
  }
}

export function useThemeSettings() {
  const [settings, setSettings] = useState<ThemeSettings>(loadInitialSettings);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota or private mode issues
    }
  }, [settings]);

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

  const setMaxSatellites = useCallback((maxSatellites: 1 | 2 | 3) => {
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
    }));
  }, []);

  const setPrayerCity = useCallback((prayerCity: string) => {
    setSettings((prev) => ({
      ...prev,
      prayerCity: prayerCity.trim() || 'Pontianak',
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
    }));
  }, []);

  const setAutoCheckUpdates = useCallback((autoCheckUpdates: boolean) => {
    setSettings((prev) => ({
      ...prev,
      autoCheckUpdates,
    }));
  }, []);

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

    const borderColor = settings.glowMode
      ? hexToRgba(accent, 0.42)
      : baseBorderColor;

    const notchStyle: CSSProperties = {
      backgroundColor: background,
      border: isFloating ? `1px solid ${borderColor}` : undefined,
      boxShadow: settings.glowMode
        ? isFloating
          ? `0 10px 28px rgba(0, 0, 0, 0.6), 0 0 18px ${hexToRgba(accent, 0.28)}`
          : `0 6px 20px -4px ${hexToRgba(accent, 0.34)}`
        : isFloating
          ? '0 10px 30px rgba(0, 0, 0, 0.6)'
          : 'none',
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
        ? `0 14px 36px rgba(0, 0, 0, 0.65), 0 0 22px ${hexToRgba(accent, 0.18)}`
        : '0 14px 36px rgba(0, 0, 0, 0.65)',
      ['--accent-color' as string]: accent,
    };

    return {
      isGlass,
      isFloating,
      isLightSurface,
      glowMode: settings.glowMode,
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
    setBackgroundColor,
    setAccentColor,
    setGlassOpacity,
    setGlowMode,
    setStandbyWidth,
    setMaxSatellites,
    setSatelliteEnabled,
    setPrayerEnabled,
    setPrayerCity,
    setWindowsNotificationsEnabled,
    setShowMiniLyricsInIdle,
    setDefaultFocusMode,
    setAutoHideOnBrowse,
    setAutoCheckUpdates,
    resetTheme,
  };
}
