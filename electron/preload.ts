import {
  contextBridge,
  ipcRenderer,
  IpcRendererEvent,
  webUtils,
} from 'electron';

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
  releaseUrl?: string;
  releaseNotes?: string;
  assetName?: string;
  message: string;
  checkedAt: number;
}

export interface BluetoothState {
  supported: boolean;
  enabled: boolean;
  connectedDevice: string;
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

const mediaAndSystemBridge = {
  getMediaState: (): Promise<WindowsMediaState> => {
    return ipcRenderer.invoke('media:get-state');
  },

  onMediaUpdate: (
    callback: (state: WindowsMediaState) => void
  ): (() => void) => {
    const listener = (_event: IpcRendererEvent, state: WindowsMediaState) => {
      callback(state);
    };
    ipcRenderer.on('media:update', listener);
    return () => {
      ipcRenderer.removeListener('media:update', listener);
    };
  },

  controlMedia: (
    action: MediaControlAction,
    value?: number
  ): Promise<boolean> => {
    return ipcRenderer.invoke('media:control', action, value);
  },

  getVolumeState: (): Promise<VolumeState> => {
    return ipcRenderer.invoke('volume:get-state');
  },

  onVolumeUpdate: (callback: (state: VolumeState) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, state: VolumeState) => {
      callback(state);
    };
    ipcRenderer.on('volume:update', listener);
    return () => {
      ipcRenderer.removeListener('volume:update', listener);
    };
  },

  setVolume: (level: number, isMuted?: boolean): Promise<boolean> => {
    return ipcRenderer.invoke('volume:set', level, isMuted);
  },

  getWindowContext: (): Promise<WindowContextState> => {
    return ipcRenderer.invoke('window:get-context');
  },

  onWindowContextUpdate: (
    callback: (state: WindowContextState) => void
  ): (() => void) => {
    const listener = (
      _event: IpcRendererEvent,
      state: WindowContextState
    ) => {
      callback(state);
    };
    ipcRenderer.on('window:context-update', listener);
    return () => {
      ipcRenderer.removeListener('window:context-update', listener);
    };
  },
};

const dragonlandApi = {
  updateHitRects: (payload: InteractiveRegionsPayload): void => {
    ipcRenderer.send('update-hit-rects', payload);
  },

  onUiHoverChanged: (callback: (isHovering: boolean) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, isHovering: boolean) => {
      callback(isHovering);
    };
    ipcRenderer.on('ui-hover-changed', listener);
    return () => {
      ipcRenderer.removeListener('ui-hover-changed', listener);
    };
  },

  getCursorState: (): Promise<CursorTrackingPayload | null> => {
    return ipcRenderer.invoke('get-cursor-state');
  },

  onCursorPosition: (
    callback: (payload: CursorTrackingPayload) => void
  ): (() => void) => {
    const listener = (
      _event: IpcRendererEvent,
      payload: CursorTrackingPayload
    ) => {
      callback(payload);
    };
    ipcRenderer.on('cursor-position', listener);
    return () => {
      ipcRenderer.removeListener('cursor-position', listener);
    };
  },

  getSystemStats: (): Promise<SystemStatsPayload> => {
    return ipcRenderer.invoke('get-system-stats');
  },

  onSystemStats: (
    callback: (stats: SystemStatsPayload) => void
  ): (() => void) => {
    const listener = (_event: IpcRendererEvent, stats: SystemStatsPayload) => {
      callback(stats);
    };
    ipcRenderer.on('system-stats', listener);
    return () => {
      ipcRenderer.removeListener('system-stats', listener);
    };
  },

  setSystemStatsActive: (active: boolean): void => {
    ipcRenderer.send('system:set-monitoring', Boolean(active));
  },

  setAutoHideActive: (hidden: boolean): void => {
    ipcRenderer.send('notch:stealth-state', Boolean(hidden));
  },

  getTelemetry: (): Promise<SystemTelemetryPayload> => {
    return ipcRenderer.invoke('telemetry:get-state');
  },

  onTelemetryUpdate: (
    callback: (telemetry: SystemTelemetryPayload) => void
  ): (() => void) => {
    const listener = (
      _event: IpcRendererEvent,
      telemetry: SystemTelemetryPayload
    ) => {
      callback(telemetry);
    };
    ipcRenderer.on('telemetry:update', listener);
    return () => {
      ipcRenderer.removeListener('telemetry:update', listener);
    };
  },

  onWifiConnected: (
    callback: (event: WifiConnectedEvent) => void
  ): (() => void) => {
    const listener = (
      _event: IpcRendererEvent,
      event: WifiConnectedEvent
    ) => {
      callback(event);
    };
    ipcRenderer.on('wifi:connected', listener);
    return () => {
      ipcRenderer.removeListener('wifi:connected', listener);
    };
  },

  onWindowsNotification: (
    callback: (notif: WindowsNotificationPayload) => void
  ): (() => void) => {
    const listener = (
      _event: IpcRendererEvent,
      notif: WindowsNotificationPayload
    ) => {
      callback(notif);
    };
    ipcRenderer.on('notification:new', listener);
    return () => {
      ipcRenderer.removeListener('notification:new', listener);
    };
  },

  copyToClipboard: (text: string): Promise<boolean> => {
    return ipcRenderer.invoke('clipboard:write-text', text);
  },

  getClipboardHistory: (): Promise<ClipboardHistoryItem[]> => {
    return ipcRenderer.invoke('clipboard:get-history');
  },

  onClipboardUpdated: (
    callback: (items: ClipboardHistoryItem[]) => void
  ): (() => void) => {
    const listener = (
      _event: IpcRendererEvent,
      items: ClipboardHistoryItem[]
    ) => {
      callback(items);
    };
    ipcRenderer.on('clipboard:updated', listener);
    return () => {
      ipcRenderer.removeListener('clipboard:updated', listener);
    };
  },

  clearClipboardHistory: (): Promise<boolean> => {
    return ipcRenderer.invoke('clipboard:clear');
  },

  getBluetoothState: (): Promise<BluetoothState> => {
    return ipcRenderer.invoke('system:get-bluetooth');
  },

  toggleBluetooth: (): Promise<BluetoothState> => {
    return ipcRenderer.invoke('system:toggle-bluetooth');
  },

  toggleWifi: (): Promise<boolean> => {
    return ipcRenderer.invoke('system:toggle-wifi');
  },

  openNetworkSettings: (): Promise<boolean> => {
    return ipcRenderer.invoke('system:open-network');
  },

  triggerSnippingTool: (): Promise<boolean> => {
    return ipcRenderer.invoke('system:snip');
  },

  openBluetoothSettings: (): Promise<boolean> => {
    return ipcRenderer.invoke('system:open-bluetooth');
  },

  getPathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },

  inspectDroppedFiles: (paths: string[]): Promise<ShelfFileItem[]> => {
    return ipcRenderer.invoke('shelf:inspect-files', paths);
  },

  pickShelfFiles: (): Promise<ShelfFileItem[]> => {
    return ipcRenderer.invoke('shelf:pick-files');
  },

  startFileDrag: (filePath: string): void => {
    ipcRenderer.send('shelf:start-drag', filePath);
  },

  pickAdzanAudioFile: (): Promise<{ path: string; name: string } | null> => {
    return ipcRenderer.invoke('adzan:pick-audio-file');
  },

  readAudioFileDataUrl: (filePath: string): Promise<string | null> => {
    return ipcRenderer.invoke('adzan:read-audio-data', filePath);
  },

  ...mediaAndSystemBridge,

  getAppVersion: (): Promise<string> => {
    return ipcRenderer.invoke('app:get-version');
  },

  checkForUpdates: (): Promise<AppUpdateInfo> => {
    return ipcRenderer.invoke('app:check-update');
  },

  openExternal: (url: string): Promise<boolean> => {
    return ipcRenderer.invoke('app:open-external', url);
  },

  openSettings: (): void => {
    ipcRenderer.send('settings:open');
  },

  closeSettingsWindow: (): void => {
    ipcRenderer.send('settings:close');
  },

  minimizeSettingsWindow: (): void => {
    ipcRenderer.send('settings:minimize');
  },

  sendSettingsUpdate: (settings: unknown): void => {
    ipcRenderer.send('settings:update', settings);
  },

  getLatestSettings: (): Promise<unknown> => {
    return ipcRenderer.invoke('settings:get-latest');
  },

  onSettingsUpdated: (callback: (settings: unknown) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, settings: unknown) => {
      callback(settings);
    };
    ipcRenderer.on('settings:updated', listener);
    return () => {
      ipcRenderer.removeListener('settings:updated', listener);
    };
  },

  getAutoStart: (): Promise<boolean> => {
    return ipcRenderer.invoke('startup:get');
  },

  setAutoStart: (enabled: boolean): Promise<boolean> => {
    return ipcRenderer.invoke('startup:set', enabled);
  },

  onToggleFocusRequested: (callback: () => void): (() => void) => {
    const listener = () => {
      callback();
    };
    ipcRenderer.on('notch:toggle-focus', listener);
    return () => {
      ipcRenderer.removeListener('notch:toggle-focus', listener);
    };
  },

  onToggleNotchRequested: (callback: () => void): (() => void) => {
    const listener = () => {
      callback();
    };
    ipcRenderer.on('notch:toggle-expand', listener);
    return () => {
      ipcRenderer.removeListener('notch:toggle-expand', listener);
    };
  },

  onInstantTranslate: (
    callback: (payload: { id: number; text: string }) => void
  ): (() => void) => {
    const listener = (
      _event: IpcRendererEvent,
      payload: { id: number; text: string }
    ) => {
      callback(payload);
    };
    ipcRenderer.on('translate:instant-text', listener);
    return () => {
      ipcRenderer.removeListener('translate:instant-text', listener);
    };
  },

  updateGlobalShortcuts: (
    shortcuts: Record<string, string>
  ): Promise<
    Array<{ action: string; accelerator: string; ok: boolean; error?: string }>
  > => {
    return ipcRenderer.invoke('shortcuts:update', shortcuts);
  },

  getShortcutStatuses: (): Promise<
    Array<{ action: string; accelerator: string; ok: boolean; error?: string }>
  > => {
    return ipcRenderer.invoke('shortcuts:get-status');
  },

  getDisplays: (): Promise<unknown> => {
    return ipcRenderer.invoke('displays:get');
  },

  setTargetDisplay: (displayId: number | null): Promise<unknown> => {
    return ipcRenderer.invoke('displays:set-target', displayId);
  },

  onDisplaysUpdated: (callback: (payload: unknown) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => {
      callback(payload);
    };
    ipcRenderer.on('displays:updated', listener);
    return () => {
      ipcRenderer.removeListener('displays:updated', listener);
    };
  },

  translateText: (text: string, targetLang: string): Promise<unknown> => {
    return ipcRenderer.invoke('translate:text', text, targetLang);
  },

  startQrShare: (payload: {
    kind: 'text' | 'file';
    text?: string;
    filePath?: string;
  }): Promise<unknown> => {
    return ipcRenderer.invoke('qr:start-share', payload);
  },

  stopQrShare: (): Promise<boolean> => {
    return ipcRenderer.invoke('qr:stop-share');
  },

  pickQrShareFile: (): Promise<{
    path: string;
    name: string;
    size: number;
  } | null> => {
    return ipcRenderer.invoke('qr:pick-file');
  },

  openRulerOverlay: (): Promise<boolean> => {
    return ipcRenderer.invoke('ruler:open');
  },

  closeRulerOverlay: (): void => {
    ipcRenderer.send('ruler:close');
  },

  onRulerStateChanged: (callback: (active: boolean) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, active: boolean) => {
      callback(active);
    };
    ipcRenderer.on('ruler:state-changed', listener);
    return () => {
      ipcRenderer.removeListener('ruler:state-changed', listener);
    };
  },

  resetPosition: (): void => {
    ipcRenderer.send('reset-position');
  },

  quitApp: (): void => {
    ipcRenderer.send('quit-app');
  },
};

contextBridge.exposeInMainWorld('dragonland', dragonlandApi);
contextBridge.exposeInMainWorld('electronAPI', mediaAndSystemBridge);
