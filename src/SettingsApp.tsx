import React, { CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  Calculator,
  CalendarDays,
  Camera,
  Check,
  ClipboardList,
  Compass,
  Cpu,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  FileAudio,
  FolderOpen,
  Ghost,
  Keyboard,
  Languages,
  LayoutGrid,
  LayoutTemplate,
  Minus,
  Monitor,
  Moon,
  MoonStar,
  Music,
  Palette,
  Plus,
  Power,
  QrCode,
  Radio,
  RefreshCw,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Square,
  StickyNote,
  Timer,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { DragonBotAvatar } from './components/DragonBotAvatar';
import { KeybindRecorder } from './components/KeybindRecorder';
import { ADZAN_PRESET_OPTIONS, adzanPlayer } from './utils/adzanAudio';
import {
  ACCENT_SWATCHES,
  AUTO_HIDE_PRESET_APPS,
  DEFAULT_SHORTCUTS,
  NOTCH_SCALE_PRESETS,
  THEME_PRESETS,
  useThemeSettings,
} from './hooks/useThemeSettings';
import {
  AppUpdateInfo,
  AutoHideMode,
  CursorStream,
  CursorTrackingPayload,
  DisplayOption,
  DualToneGlowId,
  MascotEyeColorMode,
  ModuleId,
  QuickTileId,
  SatelliteId,
  ShortcutActionId,
  ShortcutStatusItem,
} from './types/dragonland';

type SettingsTabId =
  | 'general'
  | 'modules'
  | 'appearance'
  | 'mascot'
  | 'prayer'
  | 'satellites'
  | 'updates';

const SIDEBAR_ITEMS: Array<{
  id: SettingsTabId;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'general', label: 'General & Startup', Icon: LayoutTemplate },
  { id: 'modules', label: 'Modules & Tiles', Icon: SlidersHorizontal },
  { id: 'appearance', label: 'Appearance & Aura', Icon: Palette },
  { id: 'mascot', label: 'Mascot', Icon: Ghost },
  { id: 'prayer', label: 'Prayer & Reminder', Icon: MoonStar },
  { id: 'satellites', label: 'Satellites', Icon: Radio },
  { id: 'updates', label: 'Updates & Brand', Icon: Download },
];

const QUICK_TILE_CONTROLS: Array<{
  id: QuickTileId;
  label: string;
  desc: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    id: 'wifi',
    label: 'Wi-Fi Tile',
    desc: 'Status SSID & toggle cepat jaringan',
    Icon: Wifi,
  },
  {
    id: 'bluetooth',
    label: 'Bluetooth Tile',
    desc: 'Status BT, nama TWS & toggle cepat',
    Icon: Bluetooth,
  },
  {
    id: 'focus',
    label: 'Focus Mode Tile',
    desc: 'Toggle instan Focus / Jangan Ganggu',
    Icon: Moon,
  },
  {
    id: 'capture',
    label: 'Screenshot / Eyedropper',
    desc: 'Tangkap layar & ambil kode HEX',
    Icon: Camera,
  },
  {
    id: 'media',
    label: 'Mini Media Card',
    desc: 'Cover album, kontrol lagu & buka lirik',
    Icon: Music,
  },
];

const MODULE_CONTROLS: Array<{
  id: ModuleId;
  label: string;
  desc: string;
  badge?: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    id: 'media',
    label: 'Media & Lyrics',
    desc: 'Pemutar lagu Windows SMTC, cover glass, dan lirik sinkron',
    Icon: Music,
  },
  {
    id: 'prayer',
    label: 'Prayer & Reminder',
    desc: 'Jadwal sholat Kemenag, animasi langit, dan suara adzan',
    badge: 'Opsional',
    Icon: MoonStar,
  },
  {
    id: 'focus',
    label: 'Pomodoro & To-Do',
    desc: 'Timer fokus Pomodoro dan daftar tugas harian',
    Icon: Timer,
  },
  {
    id: 'system',
    label: 'CPU & RAM Monitor',
    desc: 'Grafik utilitas CPU dan memori real-time',
    Icon: Cpu,
  },
  {
    id: 'clipboard',
    label: 'Clipboard Manager',
    desc: 'Riwayat 8 teks & tautan terakhir tersimpan otomatis',
    Icon: ClipboardList,
  },
  {
    id: 'notes',
    label: 'Quick Scratchpad',
    desc: 'Catatan cepat minimalis auto-save ke penyimpanan lokal',
    Icon: StickyNote,
  },
  {
    id: 'controls',
    label: 'System Quick Controls',
    desc: 'Snipping Tool, Mute Audio, Bluetooth, Screen Ruler & Color Picker',
    Icon: SlidersHorizontal,
  },
  {
    id: 'shelf',
    label: 'Quick File Shelf (Drag & Drop)',
    desc: 'Area lempar file sementara dari Explorer ke dalam notch',
    Icon: FolderOpen,
  },
  {
    id: 'translate',
    label: 'Quick Translate',
    desc: 'Terjemahan instan multi-bahasa (ID, EN, JA, KO, AR) gratis tanpa API Key',
    Icon: Languages,
  },
  {
    id: 'calendar',
    label: 'Kalender & Agenda',
    desc: 'Kalender mingguan mini dan pengingat agenda terjadwal',
    Icon: CalendarDays,
  },
  {
    id: 'qr',
    label: 'QR Local Share',
    desc: 'Kirim teks, tautan, atau file ke HP via QR Wi-Fi lokal (server on-demand)',
    badge: 'Opsional',
    Icon: QrCode,
  },
  {
    id: 'calc',
    label: 'Quick Calculator & Converter',
    desc: 'Kalkulator instan, persen, konversi unit CSS (px/rem/vw) & kurs mata uang',
    badge: 'Opsional',
    Icon: Calculator,
  },
];

const AURA_PALETTES: Array<{
  id: DualToneGlowId;
  label: string;
  left: string;
  right: string;
}> = [
  { id: 'cyan-violet', label: 'Cyan + Violet', left: '#38BDF8', right: '#8B5CF6' },
  { id: 'violet-peach', label: 'Violet + Peach', left: '#8B5CF6', right: '#FB923C' },
  { id: 'emerald-cyan', label: 'Emerald + Cyan', left: '#10B981', right: '#38BDF8' },
  { id: 'accent-pair', label: 'Follow Accent', left: '#A78BFA', right: '#38BDF8' },
];

const EYE_CUSTOM_SWATCHES = [
  '#FFFFFF',
  '#38BDF8',
  '#A78BFA',
  '#10B981',
  '#FB923C',
  '#F43F5E',
];

const TogglePill: React.FC<{
  checked: boolean;
  accentColor: string;
}> = ({ checked, accentColor }) => (
  <span
    className="w-8 h-4 rounded-full p-0.5 transition-all flex items-center shrink-0"
    style={{
      backgroundColor: checked ? accentColor : 'rgba(113,113,122,0.35)',
      justifyContent: checked ? 'flex-end' : 'flex-start',
    }}
  >
    <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
  </span>
);

export function SettingsApp() {
  const {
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
    setAutoHideMode,
    toggleAutoHidePreset,
    addAutoHideCustomApp,
    removeAutoHideCustomApp,
    setAutoCheckUpdates,
    setShortcut,
    resetShortcuts,
    setTargetDisplayId,
    resetTheme,
  } = useThemeSettings();

  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
  const [cityDraft, setCityDraft] = useState(settings.prayerCity);
  const [customAppDraft, setCustomAppDraft] = useState('');
  const [appVersion, setAppVersion] = useState('1.0.0');
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [autoStartEnabled, setAutoStartEnabled] = useState(false);
  const [displays, setDisplays] = useState<DisplayOption[]>([]);
  const [shortcutStatuses, setShortcutStatuses] = useState<
    ShortcutStatusItem[]
  >([]);
  const [isTestingAdzan, setIsTestingAdzan] = useState(false);
  const [previewMusicPlaying, setPreviewMusicPlaying] = useState(true);
  const [previewSleeping, setPreviewSleeping] = useState(false);
  const sleepPreviewTimerRef = useRef<number | null>(null);
  const previewCursorRef = useRef<CursorTrackingPayload | null>(null);
  const previewCursorListenersRef = useRef<
    Set<(payload: CursorTrackingPayload) => void>
  >(new Set());

  const previewCursorStream = useMemo<CursorStream>(
    () => ({
      getSnapshot: () => previewCursorRef.current,
      subscribe: (listener) => {
        previewCursorListenersRef.current.add(listener);
        if (previewCursorRef.current) {
          listener(previewCursorRef.current);
        }
        return () => {
          previewCursorListenersRef.current.delete(listener);
        };
      },
    }),
    []
  );

  const pushPreviewCursor = (payload: CursorTrackingPayload) => {
    previewCursorRef.current = payload;
    for (const listener of previewCursorListenersRef.current) {
      listener(payload);
    }
  };

  useEffect(() => {
    setCityDraft(settings.prayerCity);
  }, [settings.prayerCity]);

  useEffect(() => {
    const api = window.dragonland;
    if (!api) return;
    let active = true;
    void api.getAppVersion().then((v) => {
      if (active) setAppVersion(v);
    });
    void api.getAutoStart().then((enabled) => {
      if (active) setAutoStartEnabled(enabled);
    });
    void api.getShortcutStatuses().then((list) => {
      if (active && Array.isArray(list)) setShortcutStatuses(list);
    });
    void api.getDisplays().then((payload) => {
      if (active && payload?.displays) setDisplays(payload.displays);
    });
    const unsubDisplays = api.onDisplaysUpdated((payload) => {
      if (active && payload?.displays) setDisplays(payload.displays);
    });
    return () => {
      active = false;
      unsubDisplays();
    };
  }, []);

  useEffect(() => {
    setIsTestingAdzan(adzanPlayer.isPlaying());
    const unsub = adzanPlayer.subscribe(() => {
      setIsTestingAdzan(adzanPlayer.isPlaying());
    });
    return () => {
      unsub();
      adzanPlayer.stop();
      if (sleepPreviewTimerRef.current !== null) {
        window.clearTimeout(sleepPreviewTimerRef.current);
      }
    };
  }, []);

  const handleTestWakeUpWave = () => {
    if (sleepPreviewTimerRef.current !== null) {
      window.clearTimeout(sleepPreviewTimerRef.current);
    }
    setPreviewMusicPlaying(false);
    setPreviewSleeping(true);
    sleepPreviewTimerRef.current = window.setTimeout(() => {
      setPreviewSleeping(false);
      sleepPreviewTimerRef.current = null;
    }, 1050);
  };

  const handleAddCustomApp = () => {
    if (!customAppDraft.trim()) return;
    addAutoHideCustomApp(customAppDraft);
    setCustomAppDraft('');
  };

  const handlePickCustomAdzanFile = async () => {
    const picked = await window.dragonland?.pickAdzanAudioFile();
    if (picked) {
      setAdzanCustomFile(picked.path, picked.name);
    }
  };

  const handleTargetDisplayChange = async (rawVal: string) => {
    const nextId = rawVal === 'primary' ? null : Number(rawVal);
    setTargetDisplayId(
      typeof nextId === 'number' && Number.isFinite(nextId) ? nextId : null
    );
    const updated = await window.dragonland?.setTargetDisplay(
      typeof nextId === 'number' && Number.isFinite(nextId) ? nextId : null
    );
    if (updated?.displays) {
      setDisplays(updated.displays);
    }
  };

  const handleShortcutRecorded = async (
    action: ShortcutActionId,
    accelerator: string
  ) => {
    setShortcut(action, accelerator);
    const nextConfig = {
      ...settings.shortcuts,
      [action]: accelerator,
    };
    const statuses = await window.dragonland?.updateGlobalShortcuts(nextConfig);
    if (Array.isArray(statuses)) {
      setShortcutStatuses(statuses);
    }
  };

  const handleResetShortcuts = async () => {
    resetShortcuts();
    const statuses = await window.dragonland?.updateGlobalShortcuts({
      ...DEFAULT_SHORTCUTS,
    });
    if (Array.isArray(statuses)) {
      setShortcutStatuses(statuses);
    }
  };

  const accent = computed.accent;
  const standbyPct = ((settings.standbyWidth - 140) / (260 - 140)) * 100;
  const scalePct = ((settings.notchScale - 0.85) / (1.35 - 0.85)) * 100;
  const auraPct = ((settings.auraIntensity - 0.15) / (0.65 - 0.15)) * 100;
  const opacityPct = ((settings.glassOpacity * 100 - 25) / 70) * 100;
  const adzanVolPct = ((settings.adzanVolume - 0.1) / (1 - 0.1)) * 100;

  const handleCheckUpdates = async () => {
    if (!window.dragonland || isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    try {
      const info = await window.dragonland.checkForUpdates();
      setUpdateInfo(info);
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleToggleAutoStart = async () => {
    const next = !autoStartEnabled;
    setAutoStartEnabled(next);
    if (window.dragonland) {
      const confirmed = await window.dragonland.setAutoStart(next);
      setAutoStartEnabled(confirmed);
    }
  };

  return (
    <div
      className="w-full h-screen flex flex-col bg-[#09090B] text-zinc-100 select-none overflow-hidden"
      style={{ ['--accent-color' as string]: accent } as CSSProperties}
    >
      {/* Minimalist Draggable Titlebar */}
      <header
        className="h-10 shrink-0 px-4 border-b border-white/[0.07] flex items-center justify-between bg-[#09090B]"
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      >
        <div className="flex items-center gap-2.5">
          <svg
            width={22}
            height={14}
            viewBox="0 0 60 36"
            className="shrink-0"
            aria-hidden="true"
          >
            <path
              d="M 22.8 9.4 Q 30 7.9 37.2 9.4 C 38.4 4.8 41.8 2.4 44.3 3.4 C 45.4 4.8 43.8 8.3 41.8 10.6 C 44.3 11.7 46.1 13.0 47.4 14.5 Q 52.8 13.8 51.4 18.6 Q 49.6 21.8 47.6 21.6 C 47.8 28.4 41.4 32.6 30 32.6 C 18.6 32.6 12.2 28.4 12.4 21.6 Q 10.4 21.8 8.6 18.6 Q 7.2 13.8 12.6 14.5 C 13.9 13.0 15.7 11.7 18.2 10.6 C 16.2 8.3 14.6 4.8 15.7 3.4 C 18.2 2.4 21.6 4.8 22.8 9.4 Z"
              fill="#141418"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={1.4}
            />
            <rect x={20} y={17} width={5} height={7} rx={2.5} fill="#FFFFFF" />
            <rect x={35} y={17} width={5} height={7} rx={2.5} fill="#FFFFFF" />
          </svg>
          <span className="text-[12.5px] font-semibold tracking-tight text-zinc-100">
            Landlord
          </span>
          <span className="text-zinc-700">/</span>
          <span className="text-[11px] font-medium text-zinc-400">
            Settings
          </span>
        </div>

        <div
          className="flex items-center gap-1"
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        >
          <button
            type="button"
            onClick={() => window.dragonland?.minimizeSettingsWindow()}
            title="Minimize"
            aria-label="Minimize Settings"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Minus strokeWidth={1.75} className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => window.dragonland?.closeSettingsWindow()}
            title="Tutup Settings"
            aria-label="Close Settings"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-rose-500/20 transition-colors cursor-pointer"
          >
            <X strokeWidth={1.75} className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left Sidebar + Right Content Area */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Navigation Sidebar */}
        <aside className="w-[196px] shrink-0 border-r border-white/[0.07] bg-[#08080A] p-3 flex flex-col justify-between overflow-y-auto settings-scroll">
          <nav className="space-y-1" aria-label="Kategori Pengaturan">
            {SIDEBAR_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-medium transition-all cursor-pointer ${
                    active
                      ? 'text-white bg-white/[0.06] border border-white/[0.09]'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent'
                  }`}
                >
                  {active && (
                    <span
                      className="w-1 h-4 rounded-full -ml-1 shrink-0"
                      style={{ backgroundColor: accent }}
                    />
                  )}
                  <Icon
                    strokeWidth={1.75}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Quick Bottom Actions */}
          <div className="space-y-1.5 pt-3 border-t border-white/[0.07]">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => window.dragonland?.resetPosition()}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-[10.5px] font-medium text-zinc-300 cursor-pointer transition-colors"
              >
                <Crosshair strokeWidth={1.75} className="w-3 h-3" />
                Center
              </button>
              <button
                type="button"
                onClick={resetTheme}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-[10.5px] font-medium text-zinc-300 cursor-pointer transition-colors"
              >
                <RotateCcw strokeWidth={1.75} className="w-3 h-3" />
                Reset
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.dragonland?.quitApp()}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-medium text-rose-300 cursor-pointer transition-colors"
            >
              <Power strokeWidth={1.75} className="w-3 h-3" />
              Keluar Landlord
            </button>
          </div>
        </aside>

        {/* Right Panel Content */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <main className="flex-1 min-h-0 overflow-y-auto settings-scroll p-5 pb-8">
          {activeTab === 'general' && (
            <div className="space-y-3.5">
              <div>
                <h2 className="text-[14px] font-semibold text-white">
                  General & Startup
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Atur posisi kapsul, ukuran notch, perilaku, dan peluncuran otomatis Windows.
                </p>
              </div>

              {/* Layout Mode + Standby Display */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 space-y-2">
                  <span className="block text-[10.5px] font-medium text-zinc-400">
                    Posisi Kapsul
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'attached', label: 'Attached Notch' },
                        { id: 'floating', label: 'Floating Island' },
                      ] as const
                    ).map((opt) => {
                      const active = settings.layoutMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLayoutMode(opt.id)}
                          className="py-1.5 px-2 rounded-lg border text-[10.5px] font-medium transition-all cursor-pointer bg-white/[0.02] hover:bg-white/[0.05] text-zinc-200"
                          style={
                            active ? { borderColor: accent } : { borderColor: 'rgba(255,255,255,0.08)' }
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 space-y-2">
                  <span className="block text-[10.5px] font-medium text-zinc-400">
                    Tampilan Standby
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'telemetry-ring', label: 'Telemetry Ring' },
                        { id: 'chibi-companion', label: 'Chibi Dragon' },
                      ] as const
                    ).map((opt) => {
                      const active = settings.standbyDisplayMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStandbyDisplayMode(opt.id)}
                          className="py-1.5 px-2 rounded-lg border text-[10.5px] font-medium transition-all cursor-pointer bg-white/[0.02] hover:bg-white/[0.05] text-zinc-200"
                          style={
                            active ? { borderColor: accent } : { borderColor: 'rgba(255,255,255,0.08)' }
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Scale & Standby Spacing Sliders */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-zinc-200">
                      Ukuran / Skala Notch
                    </span>
                    <span className="text-[10.5px] tabular-nums text-zinc-400">
                      {settings.notchScale.toFixed(2)}x
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {NOTCH_SCALE_PRESETS.map((opt) => {
                      const active =
                        Math.abs(settings.notchScale - opt.value) < 0.015;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setNotchScale(opt.value)}
                          className="py-1 rounded-md border text-[10px] font-medium cursor-pointer bg-white/[0.02] hover:bg-white/[0.05] text-zinc-200"
                          style={
                            active
                              ? { borderColor: accent }
                              : { borderColor: 'rgba(255,255,255,0.08)' }
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={1.35}
                    step={0.05}
                    value={settings.notchScale}
                    onChange={(e) => setNotchScale(Number(e.target.value))}
                    className="dragonland-slider w-full"
                    style={{
                      background: `linear-gradient(to right, ${accent} 0%, ${accent} ${scalePct}%, rgba(113,113,122,0.3) ${scalePct}%, rgba(113,113,122,0.3) 100%)`,
                    }}
                  />
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-zinc-200">
                      Lebar Standby Capsule
                    </span>
                    <span className="text-[10.5px] tabular-nums text-zinc-400">
                      {settings.standbyWidth}px
                    </span>
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <input
                      type="range"
                      min={140}
                      max={260}
                      step={4}
                      value={settings.standbyWidth}
                      onChange={(e) => setStandbyWidth(Number(e.target.value))}
                      className="dragonland-slider w-full"
                      style={{
                        background: `linear-gradient(to right, ${accent} 0%, ${accent} ${standbyPct}%, rgba(113,113,122,0.3) ${standbyPct}%, rgba(113,113,122,0.3) 100%)`,
                      }}
                    />
                    <div className="flex items-center justify-between text-[9.5px] text-zinc-500">
                      <span>Rapat</span>
                      <span>Lebar</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Target Display (Multi-Monitor) */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Monitor
                    strokeWidth={1.75}
                    className="w-4 h-4 shrink-0"
                    style={{ color: accent }}
                  />
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium text-zinc-100">
                      Target Display (Multi-Monitor)
                    </span>
                    <span className="block text-[9.5px] text-zinc-500 truncate">
                      Pilih monitor tempat notch Landlord ditampilkan di tepi atas layar.
                    </span>
                  </div>
                </div>

                <select
                  aria-label="Target Display"
                  value={
                    settings.targetDisplayId === null
                      ? 'primary'
                      : String(settings.targetDisplayId)
                  }
                  onChange={(e) => void handleTargetDisplayChange(e.target.value)}
                  className="bg-[#121216] border border-white/12 rounded-lg px-2.5 py-1.5 text-[10.5px] text-zinc-100 outline-none focus:border-white/30 cursor-pointer shrink-0 max-w-[225px]"
                >
                  <option value="primary">Primary Display (Otomatis)</option>
                  {displays.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Global Keyboard Shortcuts */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.07]">
                  <div className="flex items-center gap-2">
                    <Keyboard
                      strokeWidth={1.75}
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: accent }}
                    />
                    <div>
                      <span className="block text-[11px] font-medium text-zinc-100">
                        Global Keyboard Shortcuts
                      </span>
                      <span className="block text-[9.5px] text-zinc-500">
                        Klik kotak shortcut lalu tekan kombinasi tombol baru untuk merekam.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleResetShortcuts()}
                    className="px-2 py-1 rounded-md border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-[9.5px] font-medium text-zinc-300 cursor-pointer shrink-0 transition-colors"
                  >
                    Reset Default
                  </button>
                </div>

                <div className="divide-y divide-white/[0.05]">
                  <KeybindRecorder
                    label="Toggle Notch (Buka/Tutup Kapsul)"
                    description="Buka atau tutup tampilan expanded notch dari aplikasi mana pun"
                    value={settings.shortcuts.toggleNotch}
                    status={shortcutStatuses.find(
                      (s) => s.action === 'toggleNotch'
                    )}
                    accentColor={accent}
                    onChange={(acc) =>
                      void handleShortcutRecorded('toggleNotch', acc)
                    }
                  />
                  <KeybindRecorder
                    label="Instant Translate Teks Terpilih"
                    description="Salin teks yang sedang diblok & langsung terjemahkan di notch"
                    value={settings.shortcuts.instantTranslate}
                    status={shortcutStatuses.find(
                      (s) => s.action === 'instantTranslate'
                    )}
                    accentColor={accent}
                    onChange={(acc) =>
                      void handleShortcutRecorded('instantTranslate', acc)
                    }
                  />
                  <KeybindRecorder
                    label="Toggle Focus / Stealth Mode"
                    description="Masuk atau keluar dari Focus Mode kapsul ramping"
                    value={settings.shortcuts.toggleFocus}
                    status={shortcutStatuses.find(
                      (s) => s.action === 'toggleFocus'
                    )}
                    accentColor={accent}
                    onChange={(acc) =>
                      void handleShortcutRecorded('toggleFocus', acc)
                    }
                  />
                </div>
              </div>

              {/* Smart Auto-Hide / Stealth Mode */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Shield
                      strokeWidth={1.75}
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color:
                          settings.autoHideMode !== 'off' ? accent : '#71717A',
                      }}
                    />
                    <div>
                      <span className="block text-[11px] font-medium text-zinc-100">
                        Smart Auto-Hide / Stealth Mode
                      </span>
                      <span className="block text-[9.5px] text-zinc-500">
                        Otomatis mengecilkan notch saat aplikasi tertentu aktif di depan.
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.08] text-[9.5px] font-mono text-zinc-400 shrink-0">
                    {settings.autoHideMode}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'off',
                        label: 'Off (Selalu Tampil)',
                        desc: 'Notch selalu tampil di atas jendela',
                      },
                      {
                        id: 'browser',
                        label: 'Browser Only',
                        desc: 'Chrome, Edge, Brave, Firefox, Opera',
                      },
                      {
                        id: 'maximized',
                        label: 'Semua Aplikasi Maximized / Fullscreen',
                        desc: 'Sembunyi saat kerja layar penuh, muncul saat minimize/Desktop',
                      },
                      {
                        id: 'custom',
                        label: 'Custom App List',
                        desc: 'Pilih aplikasi preset atau tambah proses .exe sendiri',
                      },
                    ] as Array<{ id: AutoHideMode; label: string; desc: string }>
                  ).map((opt) => {
                    const active = settings.autoHideMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAutoHideMode(opt.id)}
                        className="p-2.5 rounded-xl border text-left transition-all cursor-pointer bg-white/[0.02] hover:bg-white/[0.05]"
                        style={
                          active
                            ? {
                                borderColor: accent,
                                backgroundColor: `${accent}14`,
                              }
                            : { borderColor: 'rgba(255,255,255,0.08)' }
                        }
                      >
                        <span className="block text-[10.5px] font-medium text-zinc-100">
                          {opt.label}
                        </span>
                        <span className="block text-[9.5px] text-zinc-500 mt-0.5 leading-snug">
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {settings.autoHideMode === 'custom' && (
                  <div className="pt-2.5 border-t border-white/[0.07] space-y-2.5">
                    <div>
                      <span className="block text-[10px] font-medium text-zinc-400 mb-1.5">
                        Daftar Centang Cepat
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {AUTO_HIDE_PRESET_APPS.map((presetApp) => {
                          const checked = settings.autoHidePresets[presetApp.id];
                          return (
                            <button
                              key={presetApp.id}
                              type="button"
                              onClick={() => toggleAutoHidePreset(presetApp.id)}
                              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer bg-white/[0.02] hover:bg-white/[0.05]"
                              style={
                                checked
                                  ? {
                                      borderColor: `${accent}88`,
                                      backgroundColor: `${accent}16`,
                                    }
                                  : { borderColor: 'rgba(255,255,255,0.08)' }
                              }
                            >
                              <span
                                className="w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 transition-colors"
                                style={
                                  checked
                                    ? {
                                        backgroundColor: accent,
                                        borderColor: accent,
                                      }
                                    : {
                                        borderColor: 'rgba(255,255,255,0.25)',
                                      }
                                }
                              >
                                {checked && (
                                  <Check
                                    strokeWidth={2.5}
                                    className="w-2.5 h-2.5 text-white"
                                  />
                                )}
                              </span>
                              <span className="text-[10px] font-medium text-zinc-200 truncate">
                                {presetApp.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-medium text-zinc-400">
                        Tambah Proses .exe Custom
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={customAppDraft}
                          onChange={(e) => setCustomAppDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomApp();
                            }
                          }}
                          placeholder="misal: code.exe, photoshop.exe"
                          maxLength={48}
                          className="flex-1 bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1.5 text-[10.5px] font-mono text-white placeholder:text-zinc-600 outline-none focus:border-white/25"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomApp}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-[10.5px] font-medium text-zinc-100 cursor-pointer shrink-0"
                        >
                          <Plus strokeWidth={2} className="w-3 h-3" />
                          Tambah
                        </button>
                      </div>

                      {settings.autoHideCustomApps.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {settings.autoHideCustomApps.map((exe) => (
                            <span
                              key={exe}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-white/10 bg-white/[0.04] text-[10px] font-mono text-zinc-300"
                            >
                              {exe}
                              <button
                                type="button"
                                onClick={() => removeAutoHideCustomApp(exe)}
                                aria-label={`Hapus ${exe}`}
                                className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                              >
                                <X strokeWidth={2} className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Behavior & Windows Startup Switches */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleToggleAutoStart()}
                  className="w-full flex items-center justify-between pb-2.5 border-b border-white/[0.07] text-left cursor-pointer"
                >
                  <div>
                    <span className="block text-[11px] font-medium text-zinc-100">
                      Jalankan Otomatis saat Windows Startup
                    </span>
                    <span className="block text-[9.5px] text-zinc-500">
                      Otomatis aktif setelah instalasi pertama dan langsung siap saat Windows login.
                    </span>
                  </div>
                  <TogglePill checked={autoStartEnabled} accentColor={accent} />
                </button>

                <div className="grid grid-cols-2 gap-x-5 gap-y-2">
                  {(
                    [
                      {
                        label: 'Focus Mode Default',
                        checked: settings.defaultFocusMode,
                        onToggle: () =>
                          setDefaultFocusMode(!settings.defaultFocusMode),
                      },
                      {
                        label: 'Auto-Lyrics Media',
                        checked: settings.autoLyrics,
                        onToggle: () => setAutoLyrics(!settings.autoLyrics),
                      },
                      {
                        label: 'Mini Lyrics di Standby',
                        checked: settings.showMiniLyricsInIdle,
                        onToggle: () =>
                          setShowMiniLyricsInIdle(!settings.showMiniLyricsInIdle),
                      },
                      {
                        label: 'Notifikasi Windows di Notch',
                        checked: settings.windowsNotificationsEnabled,
                        onToggle: () =>
                          setWindowsNotificationsEnabled(
                            !settings.windowsNotificationsEnabled
                          ),
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onToggle}
                      className="flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="text-[10.5px] text-zinc-200 truncate pr-2">
                        {item.label}
                      </span>
                      <TogglePill checked={item.checked} accentColor={accent} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'modules' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[14px] font-semibold text-white">
                  Modules &amp; Tiles
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Pilih Quick Settings Tiles utama ala Android dan modul tab lanjutan di dock notch.
                </p>
              </div>

              {/* Android Quick Settings Bento Tiles Toggles */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <LayoutGrid
                    strokeWidth={1.8}
                    className="w-3.5 h-3.5"
                    style={{ color: accent }}
                  />
                  <h3 className="text-[11.5px] font-semibold text-zinc-200">
                    Quick Settings Tiles (Halaman Utama Notch)
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {QUICK_TILE_CONTROLS.map((tile) => {
                    const enabled = settings.quickTiles[tile.id];
                    const TileIcon = tile.Icon;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => setQuickTileEnabled(tile.id, !enabled)}
                        className="rounded-xl border border-white/[0.08] bg-white/[0.025] hover:bg-white/[0.045] p-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                        style={
                          enabled ? { borderColor: `${accent}55` } : undefined
                        }
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center border border-white/[0.07] bg-white/[0.03] shrink-0"
                            style={
                              enabled
                                ? {
                                    color: accent,
                                    borderColor: `${accent}44`,
                                    backgroundColor: `${accent}14`,
                                  }
                                : { color: '#71717A' }
                            }
                          >
                            <TileIcon strokeWidth={1.75} className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-[11px] font-medium text-zinc-100 truncate">
                              {tile.label}
                            </span>
                            <span className="block text-[9.5px] text-zinc-500 truncate mt-0.5">
                              {tile.desc}
                            </span>
                          </div>
                        </div>
                        <TogglePill checked={enabled} accentColor={accent} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Dock Advanced Modules */}
              <div className="space-y-2.5 pt-2 border-t border-white/[0.07]">
                <h3 className="text-[11.5px] font-semibold text-zinc-200">
                  Modul Tab Lanjutan (Bottom Dock)
                </h3>

                <div className="space-y-2">
                {MODULE_CONTROLS.map((mod) => {
                  const enabled = settings.modules[mod.id];
                  const ModIcon = mod.Icon;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => setModuleEnabled(mod.id, !enabled)}
                      className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] hover:bg-white/[0.045] p-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                      style={
                        enabled
                          ? { borderColor: `${accent}55` }
                          : undefined
                      }
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center border border-white/[0.07] bg-white/[0.03] shrink-0"
                          style={
                            enabled
                              ? {
                                  color: accent,
                                  borderColor: `${accent}44`,
                                  backgroundColor: `${accent}14`,
                                }
                              : { color: '#71717A' }
                          }
                        >
                          <ModIcon strokeWidth={1.75} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11.5px] font-medium text-zinc-100 truncate">
                              {mod.label}
                            </span>
                            {mod.badge && (
                              <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[9px] font-medium text-zinc-400">
                                {mod.badge}
                              </span>
                            )}
                          </div>
                          <span className="block text-[10px] text-zinc-500 truncate mt-0.5">
                            {mod.desc}
                          </span>
                        </div>
                      </div>
                      <TogglePill checked={enabled} accentColor={accent} />
                    </button>
                  );
                })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[14px] font-semibold text-white">
                  Appearance & Aura
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Sesuaikan permukaan matte notch, aksen warna, serta kehalusan Ambient Aura.
                </p>
              </div>

              {/* Base Surface Theme + Opacity / Custom BG */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 space-y-2.5">
                <div className="grid grid-cols-4 gap-2">
                  {THEME_PRESETS.map((preset) => {
                    const active = settings.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectPreset(preset.id)}
                        className="flex items-center gap-2 p-2 rounded-lg border text-left cursor-pointer bg-white/[0.02] hover:bg-white/[0.05]"
                        style={
                          active
                            ? { borderColor: accent }
                            : { borderColor: 'rgba(255,255,255,0.08)' }
                        }
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/15 shrink-0"
                          style={{ background: preset.previewBg }}
                        />
                        <span className="text-[10.5px] font-medium text-zinc-200 truncate">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {settings.preset === 'frosted-glassy' ? (
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-[10.5px] text-zinc-400 shrink-0">
                      Glass Opacity ({Math.round(settings.glassOpacity * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={25}
                      max={95}
                      value={Math.round(settings.glassOpacity * 100)}
                      onChange={(e) =>
                        setGlassOpacity(Number(e.target.value) / 100)
                      }
                      className="dragonland-slider flex-1"
                      style={{
                        background: `linear-gradient(to right, ${accent} 0%, ${accent} ${opacityPct}%, rgba(113,113,122,0.3) ${opacityPct}%, rgba(113,113,122,0.3) 100%)`,
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10.5px] text-zinc-400">
                      Custom Background Color
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10.5px] font-mono text-zinc-400">
                        {settings.backgroundColor}
                      </span>
                      <input
                        type="color"
                        value={settings.backgroundColor}
                        onChange={(e) => setBackgroundColor(e.target.value)}
                        className="dragonland-color-input w-6 h-5"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Accent Color */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 flex items-center justify-between">
                <div>
                  <span className="block text-[11px] font-medium text-zinc-200">
                    Accent Color
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    Dipakai pada indikator tab aktif dan sorotan UI.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {ACCENT_SWATCHES.map((swatch) => {
                    const selected =
                      accent.toUpperCase() === swatch.toUpperCase();
                    return (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setAccentColor(swatch)}
                        aria-label={`Accent ${swatch}`}
                        className="w-5 h-5 rounded-full transition-transform hover:scale-110 cursor-pointer"
                        style={{
                          backgroundColor: swatch,
                          outline: selected ? `2px solid ${swatch}` : 'none',
                          outlineOffset: selected ? '2px' : '0px',
                        }}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={accent}
                    onChange={(e) => setAccentColor(e.target.value)}
                    title="Custom Accent Color"
                    className="dragonland-color-input w-6 h-5"
                  />
                </div>
              </div>

              {/* Ambient Aura Controls */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-3">
                <button
                  type="button"
                  onClick={() => setGlowMode(!settings.glowMode)}
                  className="w-full flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles
                      strokeWidth={1.75}
                      className="w-4 h-4"
                      style={{ color: settings.glowMode ? accent : '#71717A' }}
                    />
                    <div className="text-left">
                      <span className="block text-[11.5px] font-medium text-zinc-100">
                        Ambient Aura
                      </span>
                      <span className="block text-[10px] text-zinc-500">
                        Pendaran radial lembut di balik tepi kapsul notch.
                      </span>
                    </div>
                  </div>
                  <TogglePill checked={settings.glowMode} accentColor={accent} />
                </button>

                <div
                  className={`space-y-3 pt-2 border-t border-white/[0.07] transition-opacity ${
                    settings.glowMode ? 'opacity-100' : 'opacity-40 pointer-events-none'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10.5px] text-zinc-300">
                        Ukuran / Intensitas Aura
                      </span>
                      <span className="text-[10.5px] tabular-nums text-zinc-400">
                        {Math.round(settings.auraIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={0.65}
                      step={0.05}
                      value={settings.auraIntensity}
                      onChange={(e) =>
                        setAuraIntensity(Number(e.target.value))
                      }
                      className="dragonland-slider w-full"
                      style={{
                        background: `linear-gradient(to right, ${accent} 0%, ${accent} ${auraPct}%, rgba(113,113,122,0.3) ${auraPct}%, rgba(113,113,122,0.3) 100%)`,
                      }}
                    />
                    <div className="flex items-center justify-between text-[9.5px] text-zinc-500 mt-1">
                      <span>Subtle</span>
                      <span>Balanced (30%)</span>
                      <span>Vivid</span>
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10.5px] text-zinc-400 mb-1.5">
                      Palet Warna Aura
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {AURA_PALETTES.map((opt) => {
                        const active = settings.dualToneGlow === opt.id;
                        const leftCol =
                          opt.id === 'accent-pair' ? accent : opt.left;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDualToneGlow(opt.id)}
                            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left cursor-pointer bg-white/[0.02] hover:bg-white/[0.05]"
                            style={
                              active
                                ? { borderColor: accent }
                                : { borderColor: 'rgba(255,255,255,0.08)' }
                            }
                          >
                            <span className="inline-flex shrink-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: leftCol }}
                              />
                              <span
                                className="w-2.5 h-2.5 rounded-full -ml-1 border border-black/40"
                                style={{ backgroundColor: opt.right }}
                              />
                            </span>
                            <span className="text-[9.5px] text-zinc-200 truncate">
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'mascot' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[14px] font-semibold text-white">
                  Chibi Dragon Mascot
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Atur warna mata, mode Eye-Tracking / Mode Santai, serta uji animasi maskot.
                </p>
              </div>

              {/* Interactive Live Preview Stage */}
              <div
                onMouseMove={(e) => {
                  pushPreviewCursor({
                    cursorX: e.clientX,
                    cursorY: e.clientY,
                    windowX: 0,
                    windowY: 0,
                    windowWidth: 500,
                    windowHeight: 144,
                    screenWidth: 1920,
                    screenHeight: 1080,
                    timestamp: 0,
                  });
                }}
                onMouseLeave={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  pushPreviewCursor({
                    cursorX: rect.left + rect.width / 2,
                    cursorY: rect.top + rect.height / 2,
                    windowX: 0,
                    windowY: 0,
                    windowWidth: 500,
                    windowHeight: 144,
                    screenWidth: 1920,
                    screenHeight: 1080,
                    timestamp: 0,
                  });
                }}
                className="relative rounded-2xl border border-white/[0.08] bg-[#050507] h-36 flex flex-col items-center justify-center overflow-hidden"
              >
                {computed.auraColors && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-24 -bottom-4 h-16 blur-xl"
                    style={{
                      opacity: settings.auraIntensity,
                      background: `linear-gradient(90deg, ${computed.auraColors.left}, ${computed.auraColors.right})`,
                    }}
                  />
                )}
                <div className="relative z-10 flex items-center gap-3 px-6 py-2.5 rounded-full bg-[#050507] border border-white/[0.08]">
                  <DragonBotAvatar
                    cursorStream={previewCursorStream}
                    idleSeconds={previewSleeping ? 65 : 0}
                    isHovered={!previewSleeping}
                    isExpanded={false}
                    isFocusMode={false}
                    isMuted={false}
                    isPlaying={!previewSleeping && previewMusicPlaying}
                    eyeTrackingEnabled={settings.mascotEyeTracking}
                    accentColor={accent}
                    eyeColor={computed.mascotEyeColor}
                    scale={1.35}
                    currentHour={new Date().getHours()}
                  />
                  <div className="text-left">
                    <p className="text-[11px] font-medium text-white">
                      {previewSleeping
                        ? 'Tidur (Menunggu Wake-Up Wave...)'
                        : previewMusicPlaying
                          ? 'Musik Aktif (Headset + Bounce)'
                          : settings.mascotEyeTracking
                            ? 'Mode Standby (Eye Tracking)'
                            : 'Mode Santai (Chill Mode)'}
                    </p>
                    <p className="text-[9.5px] text-zinc-500">
                      {settings.mascotEyeTracking
                        ? 'Elus kepala 1,2 dtk, klik 1x sapa, atau klik 4x cepat untuk Easter Egg.'
                        : 'Mata menatap tenang ke depan dengan lirikan halus sesekali.'}
                    </p>
                  </div>
                </div>

                <div className="relative z-10 mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewSleeping(false);
                      setPreviewMusicPlaying((p) => !p);
                    }}
                    className="px-3 py-1 rounded-full border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-[10px] font-medium text-zinc-200 cursor-pointer transition-colors"
                  >
                    {previewMusicPlaying
                      ? 'Simulasikan Standby'
                      : 'Simulasikan Musik + Headset'}
                  </button>
                  <button
                    type="button"
                    onClick={handleTestWakeUpWave}
                    className="px-3 py-1 rounded-full border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-[10px] font-medium text-zinc-200 cursor-pointer transition-colors"
                  >
                    Tes Wake-Up Wave
                  </button>
                </div>
              </div>

              {/* Eye-Tracking Toggle (Tracking vs Chill Mode) */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <button
                  type="button"
                  onClick={() =>
                    setMascotEyeTracking(!settings.mascotEyeTracking)
                  }
                  className="w-full flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Eye
                      strokeWidth={1.75}
                      className="w-4 h-4 shrink-0"
                      style={{
                        color: settings.mascotEyeTracking ? accent : '#71717A',
                      }}
                    />
                    <div>
                      <span className="block text-[11.5px] font-medium text-zinc-100">
                        Ikuti Kursor (Eye-Tracking)
                      </span>
                      <span className="block text-[10px] text-zinc-500">
                        Saat OFF (Mode Santai / Chill), mata menatap tenang ke depan dengan kedipan natural &amp; lirikan ringan sesekali.
                      </span>
                    </div>
                  </div>
                  <TogglePill
                    checked={settings.mascotEyeTracking}
                    accentColor={accent}
                  />
                </button>
              </div>

              {/* Eye Color Mode Selection */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-3">
                <span className="block text-[11px] font-medium text-zinc-200">
                  Warna Mata Chibi Dragon
                </span>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'white',
                        label: 'Classic White',
                        desc: '#FFFFFF Bercahaya',
                        dot: '#FFFFFF',
                      },
                      {
                        id: 'accent',
                        label: 'Ikuti Tema',
                        desc: `Accent (${accent})`,
                        dot: accent,
                      },
                      {
                        id: 'custom',
                        label: 'Custom Picker',
                        desc: settings.mascotEyeColor,
                        dot: settings.mascotEyeColor,
                      },
                    ] as Array<{
                      id: MascotEyeColorMode;
                      label: string;
                      desc: string;
                      dot: string;
                    }>
                  ).map((opt) => {
                    const active = settings.mascotEyeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMascotEyeMode(opt.id)}
                        className="p-2.5 rounded-xl border text-left transition-all cursor-pointer bg-white/[0.02] hover:bg-white/[0.05]"
                        style={
                          active
                            ? { borderColor: accent }
                            : { borderColor: 'rgba(255,255,255,0.08)' }
                        }
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-3 h-3 rounded-full border border-white/25"
                            style={{ backgroundColor: opt.dot }}
                          />
                          <span className="text-[11px] font-medium text-white">
                            {opt.label}
                          </span>
                        </div>
                        <span className="text-[9.5px] font-mono text-zinc-500">
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Color Picker Swatches */}
                <div className="flex items-center justify-between pt-2 border-t border-white/[0.07]">
                  <span className="text-[10.5px] text-zinc-400">
                    Pilih Warna Mata Custom
                  </span>
                  <div className="flex items-center gap-2">
                    {EYE_CUSTOM_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setMascotEyeColor(hex)}
                        aria-label={`Eye color ${hex}`}
                        className="w-4.5 h-4.5 rounded-full border border-white/25 transition-transform hover:scale-110 cursor-pointer"
                        style={{
                          backgroundColor: hex,
                          outline:
                            settings.mascotEyeMode === 'custom' &&
                            settings.mascotEyeColor.toUpperCase() === hex
                              ? `2px solid ${accent}`
                              : 'none',
                          outlineOffset: '2px',
                        }}
                      />
                    ))}
                    <input
                      type="color"
                      value={settings.mascotEyeColor}
                      onChange={(e) => setMascotEyeColor(e.target.value)}
                      title="Custom Eye Color"
                      className="dragonland-color-input w-6 h-5"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'prayer' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[14px] font-semibold text-white">
                  Prayer & Reminder
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Fitur opsional jadwal sholat harian (API Aladhan Kemenag) dengan animasi langit & audio adzan.
                </p>
              </div>

              {/* Master Prayer Toggle + City Input */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-3">
                <button
                  type="button"
                  onClick={() => setPrayerEnabled(!settings.prayerEnabled)}
                  className="w-full flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Compass
                      strokeWidth={1.75}
                      className="w-4 h-4 shrink-0"
                      style={{
                        color: settings.prayerEnabled ? accent : '#71717A',
                      }}
                    />
                    <div>
                      <span className="block text-[11.5px] font-medium text-zinc-100">
                        Aktifkan Menu Pengingat Sholat
                      </span>
                      <span className="block text-[10px] text-zinc-500">
                        Menampilkan tab Sholat di notch saat Expanded dan pengingat adzan real-time.
                      </span>
                    </div>
                  </div>
                  <TogglePill
                    checked={settings.prayerEnabled}
                    accentColor={accent}
                  />
                </button>

                <div
                  className={`flex items-center gap-3 pt-2.5 border-t border-white/[0.07] transition-opacity ${
                    settings.prayerEnabled ? 'opacity-100' : 'opacity-40'
                  }`}
                >
                  <span className="text-[11px] text-zinc-400 shrink-0">
                    Kota (Indonesia)
                  </span>
                  <input
                    type="text"
                    value={cityDraft}
                    disabled={!settings.prayerEnabled}
                    onChange={(e) => setCityDraft(e.target.value)}
                    onBlur={() => setPrayerCity(cityDraft)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setPrayerCity(cityDraft);
                      }
                    }}
                    placeholder="Pontianak"
                    maxLength={32}
                    className="flex-1 bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-600 outline-none focus:border-white/25 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Adzan Audio + Presets + Custom File + Volume + Test Button */}
              <div
                className={`rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-3 transition-opacity ${
                  settings.prayerEnabled
                    ? 'opacity-100'
                    : 'opacity-45 pointer-events-none'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setAdzanAudioEnabled(!settings.adzanAudioEnabled)
                  }
                  className="w-full flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Volume2
                      strokeWidth={1.75}
                      className="w-4 h-4 shrink-0"
                      style={{
                        color: settings.adzanAudioEnabled ? accent : '#71717A',
                      }}
                    />
                    <div>
                      <span className="block text-[11.5px] font-medium text-zinc-100">
                        Putar Suara Adzan
                      </span>
                      <span className="block text-[10px] text-zinc-500">
                        Putar audio Adzan merdu otomatis (atau fallback nada lembut offline) saat waktu masuk.
                      </span>
                    </div>
                  </div>
                  <TogglePill
                    checked={settings.adzanAudioEnabled}
                    accentColor={accent}
                  />
                </button>

                {/* Adzan Voice Preset Selector */}
                <div className="space-y-2 pt-2.5 border-t border-white/[0.07]">
                  <span className="block text-[10.5px] font-medium text-zinc-300">
                    Pilihan Suara Adzan
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ADZAN_PRESET_OPTIONS.map((opt) => {
                      const active = settings.adzanPreset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAdzanPreset(opt.id)}
                          className="p-2 rounded-lg border text-left transition-all cursor-pointer bg-white/[0.02] hover:bg-white/[0.05]"
                          style={
                            active
                              ? {
                                  borderColor: accent,
                                  backgroundColor: `${accent}14`,
                                }
                              : { borderColor: 'rgba(255,255,255,0.08)' }
                          }
                        >
                          <span className="block text-[10.5px] font-medium text-zinc-100 truncate">
                            {opt.label}
                          </span>
                          <span className="block text-[9px] text-zinc-500 truncate mt-0.5">
                            {opt.id === 'custom' && settings.adzanCustomName
                              ? settings.adzanCustomName
                              : opt.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom MP3 Picker */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-zinc-400 truncate">
                      {settings.adzanCustomName
                        ? `File terpilih: ${settings.adzanCustomName}`
                        : 'Opsional: Gunakan file .mp3 lokal untuk offline penuh'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handlePickCustomAdzanFile()}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-[10px] font-medium text-zinc-200 cursor-pointer shrink-0 transition-colors"
                    >
                      <FileAudio strokeWidth={1.75} className="w-3 h-3" />
                      Pilih File MP3 Sendiri
                    </button>
                  </div>
                </div>

                {/* Volume Slider */}
                <div className="space-y-2 pt-2.5 border-t border-white/[0.07]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] text-zinc-300">
                      Volume Adzan
                    </span>
                    <span className="text-[10.5px] tabular-nums text-zinc-400">
                      {Math.round(settings.adzanVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={settings.adzanVolume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      setAdzanVolume(vol);
                      adzanPlayer.setVolume(vol);
                    }}
                    className="dragonland-slider w-full"
                    style={{
                      background: `linear-gradient(to right, ${accent} 0%, ${accent} ${adzanVolPct}%, rgba(113,113,122,0.3) ${adzanVolPct}%, rgba(113,113,122,0.3) 100%)`,
                    }}
                  />
                </div>

                {/* Test / Stop Audio Button */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-zinc-500">
                    Uji pemutaran suara Adzan sesuai pilihan di atas.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (isTestingAdzan) {
                        adzanPlayer.stop();
                      } else {
                        adzanPlayer.play({
                          volume: settings.adzanVolume,
                          preset: settings.adzanPreset,
                          customPath: settings.adzanCustomPath,
                        });
                      }
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[10.5px] font-medium cursor-pointer transition-colors ${
                      isTestingAdzan
                        ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                        : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-white'
                    }`}
                  >
                    {isTestingAdzan ? (
                      <>
                        <Square
                          strokeWidth={2}
                          className="w-3 h-3 fill-current"
                        />
                        Hentikan Suara Adzan
                      </>
                    ) : (
                      <>
                        <Volume2 strokeWidth={1.75} className="w-3.5 h-3.5" />
                        Tes Suara Adzan
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'satellites' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[14px] font-semibold text-white">
                  Satellite Pills
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Pil satelit ekstra ramping (26px) di samping notch utama.
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="block text-[11px] font-medium text-zinc-200">
                      Maksimal Pil Ditampilkan
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      Batasi jumlah pil utilitas yang tampil saat Standby.
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {([1, 2] as const).map((cnt) => {
                      const active = settings.maxSatellites === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setMaxSatellites(cnt)}
                          className="w-8 h-7 rounded-lg border text-[11px] font-semibold cursor-pointer bg-white/[0.02] hover:bg-white/[0.05] text-white"
                          style={
                            active
                              ? { borderColor: accent, backgroundColor: `${accent}22` }
                              : { borderColor: 'rgba(255,255,255,0.08)' }
                          }
                        >
                          {cnt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.07]">
                  {(
                    [
                      {
                        id: 'wifi' as SatelliteId,
                        label: 'Wi-Fi & Ping',
                        desc: 'Status koneksi & latency real-time',
                      },
                      {
                        id: 'reminder' as SatelliteId,
                        label: 'Task & Pengingat',
                        desc: 'Timer Pomodoro / Agenda / Sholat',
                      },
                    ] as const
                  ).map((sat) => {
                    const enabled = settings.satellites[sat.id];
                    return (
                      <button
                        key={sat.id}
                        type="button"
                        onClick={() => setSatelliteEnabled(sat.id, !enabled)}
                        className="p-3 rounded-xl border text-left cursor-pointer transition-colors bg-white/[0.02] hover:bg-white/[0.05]"
                        style={
                          enabled
                            ? {
                                borderColor: `${accent}77`,
                                backgroundColor: `${accent}14`,
                              }
                            : { borderColor: 'rgba(255,255,255,0.08)' }
                        }
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-medium text-white">
                            {sat.label}
                          </span>
                          <TogglePill checked={enabled} accentColor={accent} />
                        </div>
                        <span className="text-[10px] text-zinc-500">
                          {sat.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'updates' && (
            <div className="space-y-3.5">
              <div>
                <h2 className="text-[14px] font-semibold text-white">
                  Updates & Brand Identity
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Preview ikon aplikasi Chibi Dragon, informasi versi, dan pembaruan Landlord.
                </p>
              </div>

              {/* Landlord Brand & Icon Preview Card */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="relative w-14 h-14 rounded-2xl bg-[#050507] border border-white/15 flex items-center justify-center shadow-lg overflow-hidden shrink-0">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-45"
                      style={{
                        background:
                          'radial-gradient(circle at 25% 70%, rgba(56,189,248,0.45), transparent 55%), radial-gradient(circle at 75% 70%, rgba(139,92,246,0.45), transparent 55%)',
                      }}
                    />
                    <svg
                      width={40}
                      height={24}
                      viewBox="0 0 60 36"
                      className="relative z-10"
                      aria-label="Landlord App Icon Preview"
                    >
                      <path
                        d="M 22.8 9.4 Q 30 7.9 37.2 9.4 C 38.4 4.8 41.8 2.4 44.3 3.4 C 45.4 4.8 43.8 8.3 41.8 10.6 C 44.3 11.7 46.1 13.0 47.4 14.5 Q 52.8 13.8 51.4 18.6 Q 49.6 21.8 47.6 21.6 C 47.8 28.4 41.4 32.6 30 32.6 C 18.6 32.6 12.2 28.4 12.4 21.6 Q 10.4 21.8 8.6 18.6 Q 7.2 13.8 12.6 14.5 C 13.9 13.0 15.7 11.7 18.2 10.6 C 16.2 8.3 14.6 4.8 15.7 3.4 C 18.2 2.4 21.6 4.8 22.8 9.4 Z"
                        fill="#0B0B10"
                        stroke="rgba(255,255,255,0.34)"
                        strokeWidth={1.3}
                      />
                      <rect x={20} y={16.5} width={5.4} height={7.8} rx={2.7} fill="#FFFFFF" />
                      <rect x={34.6} y={16.5} width={5.4} height={7.8} rx={2.7} fill="#FFFFFF" />
                    </svg>
                  </div>

                  <div>
                    <p className="text-[12.5px] font-semibold text-white">
                      Landlord
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      Chibi Dragon Desktop Notch · Windows App
                    </p>
                    <p className="text-[9.5px] font-mono text-zinc-500 mt-0.5">
                      com.langkingz.landlord
                    </p>
                  </div>
                </div>

                {/* System Tray 16px preview */}
                <div className="flex flex-col items-center gap-1 px-3 py-2 rounded-lg border border-white/[0.07] bg-black/40 shrink-0">
                  <div className="w-6 h-6 rounded-md bg-[#050507] border border-white/15 flex items-center justify-center">
                    <svg width={16} height={16} viewBox="0 0 60 36" aria-hidden="true">
                      <path
                        d="M 22.8 9.4 Q 30 7.9 37.2 9.4 C 38.4 4.8 41.8 2.4 44.3 3.4 C 45.4 4.8 43.8 8.3 41.8 10.6 C 44.3 11.7 46.1 13.0 47.4 14.5 Q 52.8 13.8 51.4 18.6 Q 49.6 21.8 47.6 21.6 C 47.8 28.4 41.4 32.6 30 32.6 C 18.6 32.6 12.2 28.4 12.4 21.6 Q 10.4 21.8 8.6 18.6 Q 7.2 13.8 12.6 14.5 C 13.9 13.0 15.7 11.7 18.2 10.6 C 16.2 8.3 14.6 4.8 15.7 3.4 C 18.2 2.4 21.6 4.8 22.8 9.4 Z"
                        fill="#0B0B10"
                        stroke="rgba(255,255,255,0.38)"
                        strokeWidth={2}
                      />
                      <rect x={20} y={16.5} width={5.8} height={8} rx={2.9} fill="#FFFFFF" />
                      <rect x={34.2} y={16.5} width={5.8} height={8} rx={2.9} fill="#FFFFFF" />
                    </svg>
                  </div>
                  <span className="text-[9px] text-zinc-500">Tray Icon</span>
                </div>
              </div>

              {/* Updates Card */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[11.5px] font-medium text-zinc-100">
                      Versi Terpasang
                    </span>
                    <span className="block text-[10px] text-zinc-500">
                      GitHub · LangKingz/LandLord-website
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-zinc-200">
                    v{appVersion}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setAutoCheckUpdates(!settings.autoCheckUpdates)}
                  className="w-full flex items-center justify-between pt-2.5 border-t border-white/[0.07] cursor-pointer"
                >
                  <span className="text-[11px] text-zinc-200">
                    Periksa Pembaruan Otomatis Saat Mulai
                  </span>
                  <TogglePill
                    checked={settings.autoCheckUpdates}
                    accentColor={accent}
                  />
                </button>

                {/* Real-Time Update Check Action Bar */}
                <div className="pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {updateInfo?.status === 'up-to-date' ? (
                      <p className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-400">
                        <Check strokeWidth={2.2} className="w-3.5 h-3.5 shrink-0" />
                        <span>Landlord sudah menggunakan versi terbaru</span>
                      </p>
                    ) : updateInfo?.status === 'update-available' ? (
                      <p className="text-[10.5px] font-medium text-white">
                        Pembaruan tersedia:{' '}
                        <span className="font-mono" style={{ color: accent }}>
                          v{updateInfo.latestVersion}
                        </span>
                      </p>
                    ) : updateInfo?.status === 'error' ? (
                      <p className="text-[10.5px] text-rose-400">
                        {updateInfo.message}
                      </p>
                    ) : (
                      <p className="text-[10.5px] text-zinc-400">
                        Cek rilis terbaru langsung dari repository GitHub.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isCheckingUpdate}
                    onClick={() => void handleCheckUpdates()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-[10.5px] font-medium text-zinc-200 cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
                  >
                    <RefreshCw
                      strokeWidth={1.75}
                      className={`w-3.5 h-3.5 ${
                        isCheckingUpdate ? 'animate-spin' : ''
                      }`}
                    />
                    {isCheckingUpdate
                      ? 'Memeriksa...'
                      : 'Periksa Pembaruan (Check for Updates)'}
                  </button>
                </div>

                {/* New Release Details & Direct Download CTA */}
                {updateInfo?.status === 'update-available' && (
                  <div
                    className="rounded-xl border p-3 space-y-2.5"
                    style={{
                      borderColor: `${accent}55`,
                      backgroundColor: `${accent}12`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold shrink-0"
                          style={{
                            backgroundColor: accent,
                            color: '#09090B',
                          }}
                        >
                          v{updateInfo.latestVersion}
                        </span>
                        <span className="text-[11px] font-medium text-white truncate">
                          Catatan Rilis Terbaru
                        </span>
                      </div>
                      {updateInfo.assetName && (
                        <span className="text-[9.5px] font-mono text-zinc-400 truncate max-w-[160px]">
                          {updateInfo.assetName}
                        </span>
                      )}
                    </div>

                    {updateInfo.releaseNotes && (
                      <div className="max-h-28 overflow-y-auto settings-scroll rounded-lg border border-white/[0.07] bg-black/35 px-2.5 py-2 text-[10px] leading-relaxed text-zinc-300 whitespace-pre-wrap break-words select-text">
                        {updateInfo.releaseNotes}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void window.dragonland?.openExternal(
                          updateInfo.downloadUrl ||
                            'https://github.com/LangKingz/LandLord-website/releases/latest'
                        )
                      }
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                      style={{ backgroundColor: accent, color: '#09090B' }}
                    >
                      <Download strokeWidth={2} className="w-3.5 h-3.5" />
                      Download Update Sekarang
                    </button>
                  </div>
                )}

                {/* Link to All GitHub Releases */}
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      void window.dragonland?.openExternal(
                        'https://github.com/LangKingz/LandLord-website/releases'
                      )
                    }
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <span>Lihat Semua Rilis di GitHub</span>
                    <ExternalLink strokeWidth={1.8} className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          )}

          </main>

          {/* Subtle Sync Status Footer */}
          <footer className="shrink-0 px-5 py-2.5 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-500 bg-[#09090B]">
            <span>Perubahan tersinkron real-time ke Notch</span>
            <span className="font-mono">
              {settings.layoutMode} · {settings.notchScale.toFixed(2)}x
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
}

export default SettingsApp;
