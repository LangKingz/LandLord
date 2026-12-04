export interface HitRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface InteractiveRegionsPayload {
  capsule: HitRect | null;
  satellites: HitRect[];
  settings: HitRect | null;
  isDragging: boolean;
  scale?: number;
}

export interface SystemTelemetryPayload {
  hasBattery: boolean;
  batteryPercent: number;
  isCharging: boolean;
  networkConnected: boolean;
  networkType: 'wifi' | 'ethernet' | 'offline';
  networkName: string;
  pingMs: number | null;
  timestamp: number;
}

export interface CursorTrackingPayload {
  cursorX: number;
  cursorY: number;
  windowX: number;
  windowY: number;
  windowWidth: number;
  windowHeight: number;
  screenWidth: number;
  screenHeight: number;
  timestamp: number;
}

export interface SystemStatsPayload {
  cpuPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPercent: number;
  timestamp: number;
}

export type MediaControlAction = 'playpause' | 'next' | 'prev' | 'seek';

export interface WindowsMediaState {
  hasActiveSession: boolean;
  title: string;
  artist: string;
  status: 'Playing' | 'Paused' | 'Stopped';
  position: number;
  duration: number;
  sourceApp: string;
  albumArt?: string;
  updatedAt: number;
}

export interface WifiConnectedEvent {
  ssid: string;
  networkName: string;
  pingMs: number | null;
  timestamp: number;
}

export interface WindowsNotificationPayload {
  id: number;
  appName: string;
  title: string;
  body: string;
  timestamp: number;
}

export interface VolumeState {
  level: number;
  isMuted: boolean;
}

export interface WindowContextState {
  processName: string;
  isBrowsing: boolean;
  isBrowserActive: boolean;
  isFullscreen: boolean;
  isMaximized: boolean;
  shouldAutoHide: boolean;
}

export interface AppUpdateInfo {
  status: 'up-to-date' | 'update-available' | 'error';
  currentVersion: string;
  latestVersion: string;
  downloadUrl: string;
  message: string;
  checkedAt: number;
}

export interface ElectronMediaAPI {
  getMediaState: () => Promise<WindowsMediaState>;
  onMediaUpdate: (callback: (state: WindowsMediaState) => void) => () => void;
  controlMedia: (
    action: MediaControlAction,
    value?: number
  ) => Promise<boolean>;
  getVolumeState: () => Promise<VolumeState>;
  onVolumeUpdate: (callback: (state: VolumeState) => void) => () => void;
  setVolume: (level: number, isMuted?: boolean) => Promise<boolean>;
  getWindowContext: () => Promise<WindowContextState>;
  onWindowContextUpdate: (
    callback: (state: WindowContextState) => void
  ) => () => void;
}

export interface BrightnessState {
  supported: boolean;
  level: number;
}

export interface ClipboardHistoryItem {
  id: string;
  text: string;
  preview: string;
  isLink: boolean;
  timestamp: number;
}

export interface ShelfFileItem {
  path: string;
  name: string;
  size: number;
  isDirectory: boolean;
  ext: string;
  iconDataUrl: string;
}

export type ShortcutActionId =
  | 'toggleNotch'
  | 'instantTranslate'
  | 'toggleFocus';

export type ShortcutConfig = Record<ShortcutActionId, string>;

export interface ShortcutStatusItem {
  action: ShortcutActionId;
  accelerator: string;
  ok: boolean;
  error?: string;
}

export interface DisplayOption {
  id: number;
  label: string;
  isPrimary: boolean;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface DisplaysPayload {
  displays: DisplayOption[];
  targetDisplayId: number | null;
}

export type TranslateLanguageCode = 'id' | 'en' | 'ja' | 'ko' | 'ar';

export interface TranslateResult {
  ok: boolean;
  translatedText: string;
  detectedLang: string;
  targetLang: TranslateLanguageCode;
  error?: string;
}

export interface InstantTranslateEvent {
  id: number;
  text: string;
}

export interface DragonlandBridge extends ElectronMediaAPI {
  updateHitRects: (payload: InteractiveRegionsPayload) => void;
  onUiHoverChanged: (callback: (isHovering: boolean) => void) => () => void;
  getCursorState: () => Promise<CursorTrackingPayload | null>;
  onCursorPosition: (
    callback: (payload: CursorTrackingPayload) => void
  ) => () => void;
  getSystemStats: () => Promise<SystemStatsPayload>;
  onSystemStats: (
    callback: (stats: SystemStatsPayload) => void
  ) => () => void;
  getTelemetry: () => Promise<SystemTelemetryPayload>;
  onTelemetryUpdate: (
    callback: (telemetry: SystemTelemetryPayload) => void
  ) => () => void;
  onWifiConnected: (
    callback: (event: WifiConnectedEvent) => void
  ) => () => void;
  onWindowsNotification: (
    callback: (notif: WindowsNotificationPayload) => void
  ) => () => void;
  copyToClipboard: (text: string) => Promise<boolean>;
  getClipboardHistory: () => Promise<ClipboardHistoryItem[]>;
  onClipboardUpdated: (
    callback: (items: ClipboardHistoryItem[]) => void
  ) => () => void;
  clearClipboardHistory: () => Promise<boolean>;
  getBrightnessState: () => Promise<BrightnessState>;
  setBrightnessLevel: (level: number) => Promise<BrightnessState>;
  triggerSnippingTool: () => Promise<boolean>;
  openBluetoothSettings: () => Promise<boolean>;
  getPathForFile: (file: File) => string;
  inspectDroppedFiles: (paths: string[]) => Promise<ShelfFileItem[]>;
  pickShelfFiles: () => Promise<ShelfFileItem[]>;
  startFileDrag: (filePath: string) => void;
  pickAdzanAudioFile: () => Promise<{ path: string; name: string } | null>;
  readAudioFileDataUrl: (filePath: string) => Promise<string | null>;
  getAppVersion: () => Promise<string>;
  checkForUpdates: () => Promise<AppUpdateInfo>;
  openExternal: (url: string) => Promise<boolean>;
  openSettings: () => void;
  closeSettingsWindow: () => void;
  minimizeSettingsWindow: () => void;
  sendSettingsUpdate: (settings: ThemeSettings) => void;
  getLatestSettings: () => Promise<ThemeSettings | null>;
  onSettingsUpdated: (callback: (settings: ThemeSettings) => void) => () => void;
  getAutoStart: () => Promise<boolean>;
  setAutoStart: (enabled: boolean) => Promise<boolean>;
  onToggleFocusRequested: (callback: () => void) => () => void;
  onToggleNotchRequested: (callback: () => void) => () => void;
  onInstantTranslate: (
    callback: (payload: InstantTranslateEvent) => void
  ) => () => void;
  updateGlobalShortcuts: (
    shortcuts: ShortcutConfig
  ) => Promise<ShortcutStatusItem[]>;
  getShortcutStatuses: () => Promise<ShortcutStatusItem[]>;
  getDisplays: () => Promise<DisplaysPayload>;
  setTargetDisplay: (displayId: number | null) => Promise<DisplaysPayload>;
  onDisplaysUpdated: (
    callback: (payload: DisplaysPayload) => void
  ) => () => void;
  translateText: (
    text: string,
    targetLang: TranslateLanguageCode
  ) => Promise<TranslateResult>;
  resetPosition: () => void;
  quitApp: () => void;
}

export interface EyeDropperResult {
  sRGBHex: string;
}

export interface EyeDropperConstructor {
  new(): {
    open: (options?: { signal?: AbortSignal }) => Promise<EyeDropperResult>;
  };
}

declare global {
  interface Window {
    dragonland?: DragonlandBridge;
    electronAPI?: ElectronMediaAPI;
    EyeDropper?: EyeDropperConstructor;
  }
}

export type ThemePresetId =
  | 'solid-black'
  | 'dark-slate'
  | 'frosted-glassy'
  | 'custom';

export type LayoutMode = 'attached' | 'floating';

export type SectionTabId =
  | 'media'
  | 'calendar'
  | 'prayer'
  | 'focus'
  | 'system'
  | 'clipboard'
  | 'notes'
  | 'controls'
  | 'shelf'
  | 'translate';

export type ModuleId = SectionTabId;

export interface ModulesPreferences {
  media: boolean;
  calendar: boolean;
  prayer: boolean;
  focus: boolean;
  system: boolean;
  clipboard: boolean;
  notes: boolean;
  controls: boolean;
  shelf: boolean;
  translate: boolean;
}

export type AdzanPresetId = 'mishary' | 'makkah' | 'local' | 'custom';

export type SatelliteId = 'wifi' | 'reminder';

export type StandbyDisplayMode = 'telemetry-ring' | 'chibi-companion';

export type MascotEyeColorMode = 'white' | 'accent' | 'custom';

export type DualToneGlowId =
  | 'cyan-violet'
  | 'violet-peach'
  | 'emerald-cyan'
  | 'accent-pair';

export type AutoHideMode = 'off' | 'browser' | 'maximized' | 'custom';

export type AutoHidePresetAppId =
  | 'vscode'
  | 'office'
  | 'figma'
  | 'discord'
  | 'games';

export interface SatellitePreferences {
  wifi: boolean;
  reminder: boolean;
}

export interface ThemeSettings {
  preset: ThemePresetId;
  layoutMode: LayoutMode;
  standbyDisplayMode: StandbyDisplayMode;
  dualToneGlow: DualToneGlowId;
  auraIntensity: number;
  mascotEyeMode: MascotEyeColorMode;
  mascotEyeColor: string;
  mascotEyeTracking: boolean;
  showAvatarHeadset: boolean;
  autoLyrics: boolean;
  notchScale: number;
  backgroundColor: string;
  accentColor: string;
  glassOpacity: number;
  glowMode: boolean;
  standbyWidth: number;
  maxSatellites: 1 | 2;
  satellites: SatellitePreferences;
  prayerEnabled: boolean;
  prayerCity: string;
  adzanAudioEnabled: boolean;
  adzanVolume: number;
  adzanPreset: AdzanPresetId;
  adzanCustomPath: string;
  adzanCustomName: string;
  modules: ModulesPreferences;
  windowsNotificationsEnabled: boolean;
  showMiniLyricsInIdle: boolean;
  defaultFocusMode: boolean;
  autoHideOnBrowse: boolean;
  autoHideMode: AutoHideMode;
  autoHidePresets: Record<AutoHidePresetAppId, boolean>;
  autoHideCustomApps: string[];
  autoCheckUpdates: boolean;
  shortcuts: ShortcutConfig;
  targetDisplayId: number | null;
  translateTargetLang: TranslateLanguageCode;
}

export interface PrayerEntry {
  name: string;
  time: string; // HH:MM
}

export interface NextPrayerInfo {
  name: string;
  time: string;
  remainingMinutes: number;
  countdownLabel: string;
  isTomorrow: boolean;
}

export interface LyricLine {
  time: number;
  text: string;
}

export type LyricsMode = 'synced' | 'plain' | 'none';

export interface CachedLyrics {
  mode: LyricsMode;
  synced: LyricLine[];
  plain: string[];
  fetchedAt: number;
}

export interface AgendaItem {
  id: string;
  dateKey: string; // YYYY-MM-DD
  time: string; // HH:MM
  title: string;
  done: boolean;
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

export type PomodoroMode =
  | 'focus-15'
  | 'focus-25'
  | 'focus-45'
  | 'break'
  | 'custom';
