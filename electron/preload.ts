import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';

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

  resetPosition: (): void => {
    ipcRenderer.send('reset-position');
  },

  quitApp: (): void => {
    ipcRenderer.send('quit-app');
  },
};

contextBridge.exposeInMainWorld('dragonland', dragonlandApi);
contextBridge.exposeInMainWorld('electronAPI', mediaAndSystemBridge);
