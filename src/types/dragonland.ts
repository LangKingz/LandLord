export interface HitRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface InteractiveRegionsPayload {
  capsule: HitRect | null;
  settings: HitRect | null;
  isDragging: boolean;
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
  updatedAt: number;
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
  getAppVersion: () => Promise<string>;
  checkForUpdates: () => Promise<AppUpdateInfo>;
  openExternal: (url: string) => Promise<boolean>;
  resetPosition: () => void;
  quitApp: () => void;
}

declare global {
  interface Window {
    dragonland?: DragonlandBridge;
    electronAPI?: ElectronMediaAPI;
  }
}

export type ThemePresetId =
  | 'solid-black'
  | 'dark-slate'
  | 'frosted-glassy'
  | 'custom';

export type LayoutMode = 'attached' | 'floating';

export type SectionTabId = 'media' | 'calendar' | 'focus' | 'system';

export interface ThemeSettings {
  preset: ThemePresetId;
  layoutMode: LayoutMode;
  backgroundColor: string;
  accentColor: string;
  glassOpacity: number;
  glowMode: boolean;
  standbyWidth: number;
  showMiniLyricsInIdle: boolean;
  defaultFocusMode: boolean;
  autoHideOnBrowse: boolean;
  autoCheckUpdates: boolean;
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
