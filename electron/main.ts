import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  net,
  powerMonitor,
  screen,
  shell,
  Tray,
} from 'electron';
import { ChildProcessWithoutNullStreams, execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import nodeNet from 'node:net';
import os from 'node:os';
import path from 'node:path';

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

const EMPTY_MEDIA_STATE: WindowsMediaState = {
  hasActiveSession: false,
  title: '',
  artist: '',
  status: 'Stopped',
  position: 0,
  duration: 0,
  sourceApp: '',
  albumArt: '',
  updatedAt: Date.now(),
};

const INITIAL_VOLUME_STATE: VolumeState = {
  level: 50,
  isMuted: false,
};

const INITIAL_WINDOW_CONTEXT: WindowContextState = {
  processName: '',
  isBrowsing: false,
  isBrowserActive: false,
  isFullscreen: false,
  isMaximized: false,
  shouldAutoHide: false,
};

const BROWSER_PROCESSES = new Set([
  'chrome',
  'msedge',
  'brave',
  'firefox',
  'opera',
  'vivaldi',
  'arc',
  'zen',
  'waterfox',
]);

const PRESET_PROCESS_GROUPS: Record<string, string[]> = {
  vscode: ['code', 'code - insiders', 'vscodium'],
  office: ['winword', 'excel', 'powerpnt', 'onenote', 'soffice.bin', 'wps', 'et', 'wpp'],
  figma: ['figma', 'figma_agent'],
  discord: ['discord', 'discordptb', 'discordcanary'],
  games: [
    'valorant',
    'valorant-win64-shipping',
    'league of legends',
    'leagueclient',
    'leagueclientux',
    'genshinimpact',
    'starrail',
    'zenlesszonezero',
    'wuthering waves',
    'cs2',
    'dota2',
    'robloxplayerbeta',
    'javaw',
    'minecraft',
    'minecraft.windows',
    'gta5',
    'gtav',
    'rdr2',
    'cyberpunk2077',
    'eldenring',
    'r5apex',
    'fortniteclient-win64-shipping',
    'overwatch',
    'rocketleague',
    'pubg',
    'tslgame',
    'steam',
    'epicgameslauncher',
    'riotclientservices',
    'battle.net',
  ],
};

const IGNORED_DESKTOP_PROCESSES = new Set([
  '',
  'progman',
  'workerw',
  'shellexperiencehost',
  'searchhost',
  'startmenuexperiencehost',
  'lockapp',
  'landlord',
  'dragonland',
  'electron',
]);

const DESKTOP_SHELL_CLASSES = new Set([
  'progman',
  'workerw',
  'shell_traywnd',
  'shell_secondarytraywnd',
  'windows.ui.core.corewindow',
  'foregroundstaging',
  'tasklistthumbnailwnd',
  'multitaskingviewframe',
  'notifyiconoverflowwindow',
  'xaml_windowedpopupclass',
]);

const WINDOW_WIDTH = 1080;
const WINDOW_HEIGHT = 840;
const POLL_INTERVAL_MS = 40;
const SYSTEM_STATS_INTERVAL_MS = 1000;
const PING_INTERVAL_MS = 5000;
const WLAN_POLL_INTERVAL_MS = 3000;
const CLIPBOARD_POLL_INTERVAL_MS = 1000;
const MAX_CLIPBOARD_ITEMS = 8;
const BRIDGE_GAP_PX = 14;
const EXIT_HYSTERESIS_PX = 24;
const SATELLITE_HYSTERESIS_PX = 12;
const HOVER_COOLDOWN_MS = 250;

let mainWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let latestThemeSettings: Record<string, unknown> | null = null;
let tray: Tray | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let statsTimer: NodeJS.Timeout | null = null;
let pingTimer: NodeJS.Timeout | null = null;
let wlanTimer: NodeJS.Timeout | null = null;
let clipboardTimer: NodeJS.Timeout | null = null;

let clipboardHistory: ClipboardHistoryItem[] = [];
let lastPolledClipboardText = '';
let suppressClipboardPollUntil = 0;
let latestBrightnessState: BrightnessState = { supported: false, level: 100 };

let configuredTargetDisplayId: number | null = null;
let configuredShortcuts: ShortcutConfig = {
  toggleNotch: 'Alt+Space',
  instantTranslate: 'Alt+T',
  toggleFocus: 'Alt+F',
};
let shortcutStatuses: ShortcutStatusItem[] = [];
let instantTranslateSeq = 0;

let wlanHydrated = false;
let lastWlanConnected = false;
let lastWlanSsid = '';

const itunesArtCache = new Map<string, string | null>();
const itunesInFlight = new Set<string>();

let lastCursorX = Number.NaN;
let lastCursorY = Number.NaN;
let forceSendNextCursorTick = true;

let interactiveRegions: InteractiveRegionsPayload = {
  capsule: null,
  satellites: [],
  settings: null,
  isDragging: false,
};

let lastIgnoreMouseEvents: boolean | null = null;
let lastMouseInsideState = false;
let lastSatelliteHoverState = false;
let lastHoverTransitionAt = 0;

// Unified Windows PowerShell worker (SMTC + CoreAudio Volume + Foreground Window + Battery/Network)
let workerProcess: ChildProcessWithoutNullStreams | null = null;
let workerStdoutBuffer = '';
let workerStopped = false;
let latestMediaState: WindowsMediaState = { ...EMPTY_MEDIA_STATE };
let latestVolumeState: VolumeState = { ...INITIAL_VOLUME_STATE };
let latestWindowContext: WindowContextState = { ...INITIAL_WINDOW_CONTEXT };
let lastForegroundSnapshot: {
  processName: string;
  isFullscreenRaw: boolean;
  isMaximizedRaw: boolean;
  className: string;
} = {
  processName: '',
  isFullscreenRaw: false,
  isMaximizedRaw: false,
  className: '',
};
let latestTelemetry: SystemTelemetryPayload = {
  hasBattery: false,
  batteryPercent: 100,
  isCharging: true,
  networkConnected: false,
  networkType: 'offline',
  networkName: 'Offline',
  pingMs: null,
  timestamp: Date.now(),
};

let nextCommandId = 1;
const pendingControlRequests = new Map<
  number,
  { resolve: (ok: boolean) => void; timer: NodeJS.Timeout }
>();

interface CpuTickSnapshot {
  idle: number;
  total: number;
}

let prevCpuSnapshot: CpuTickSnapshot = readCpuSnapshot();
let latestSystemStats: SystemStatsPayload = {
  cpuPercent: 0,
  ramUsedGb: Number(((os.totalmem() - os.freemem()) / 1024 ** 3).toFixed(1)),
  ramTotalGb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
  ramPercent:
    os.totalmem() > 0
      ? Math.round(((os.totalmem() - os.freemem()) / os.totalmem()) * 100)
      : 0,
  timestamp: Date.now(),
};

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

/**
 * Single-quoted unified PowerShell worker script (no double quotes inside)
 * combining:
 *  - WinRT SMTC playback state & controls (every 1000ms + instant on command)
 *  - CoreAudio master volume read/write (every 200ms)
 *  - Win32 foreground browser / fullscreen window detection (every 200ms)
 */
const WINDOWS_BRIDGE_WORKER = `
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$csCode = '
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

namespace DragonlandNative {
    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume {
        int RegisterControlChangeNotify(IntPtr pNotify);
        int UnregisterControlChangeNotify(IntPtr pNotify);
        int GetChannelCount(out uint pnChannelCount);
        int SetMasterVolumeLevel(float fLevelDB, Guid pguidEventContext);
        int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
        int GetMasterVolumeLevel(out float pfLevelDB);
        int GetMasterVolumeLevelScalar(out float pfLevel);
        int SetChannelVolumeLevel(uint nChannel, float fLevelDB, Guid pguidEventContext);
        int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, Guid pguidEventContext);
        int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
        int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
        int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
    }

    [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice {
        int Activate(ref Guid id, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object interfacePtr);
    }

    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator {
        int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr ppDevices);
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorComObject {}

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    public struct MONITORINFO {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public uint dwFlags;
    }

    public static class Bridge {
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
        [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);
        [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")] static extern IntPtr GetDesktopWindow();
        [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
        [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hWnd, uint gaFlags);
        [DllImport("user32.dll", CharSet = CharSet.Auto)] static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder lpClassName, int nMaxCount);
        [DllImport("user32.dll")] static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        [StructLayout(LayoutKind.Sequential)]
        public struct SYSTEM_POWER_STATUS {
            public byte ACLineStatus;
            public byte BatteryFlag;
            public byte BatteryLifePercent;
            public byte SystemStatusFlag;
            public int BatteryLifeTime;
            public int BatteryFullLifeTime;
        }
        [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS lpSystemPowerStatus);
        [DllImport("shcore.dll")] static extern int CreateStreamOverRandomAccessStream([MarshalAs(UnmanagedType.IUnknown)] object randomAccessStream, ref Guid riid, out IStream ppv);

        public static string ReadStreamDataUrl(object rasObj) {
            if (rasObj == null) return "";
            IStream istream = null;
            try {
                Guid iid = typeof(IStream).GUID;
                int hr = CreateStreamOverRandomAccessStream(rasObj, ref iid, out istream);
                if (hr != 0 || istream == null) return "";
                istream.Seek(0, 0, IntPtr.Zero);
                var ms = new MemoryStream();
                byte[] buf = new byte[16384];
                IntPtr pcbRead = Marshal.AllocHGlobal(4);
                try {
                    while (ms.Length <= 2097152) {
                        Marshal.WriteInt32(pcbRead, 0);
                        istream.Read(buf, buf.Length, pcbRead);
                        int n = Marshal.ReadInt32(pcbRead);
                        if (n <= 0) break;
                        ms.Write(buf, 0, n);
                    }
                } finally {
                    Marshal.FreeHGlobal(pcbRead);
                }
                if (ms.Length == 0) return "";
                byte[] data = ms.ToArray();
                string mime = (data.Length >= 8 && data[0] == 0x89 && data[1] == 0x50)
                    ? "image/png"
                    : (data.Length >= 4 && data[0] == 0x52 && data[1] == 0x49)
                        ? "image/webp"
                        : "image/jpeg";
                return "data:" + mime + ";base64," + Convert.ToBase64String(data);
            } catch {
                return "";
            } finally {
                if (istream != null) Marshal.ReleaseComObject(istream);
            }
        }

        public static string GetPowerState() {
            try {
                SYSTEM_POWER_STATUS s;
                if (!GetSystemPowerStatus(out s)) return "0|100|1";
                bool hasBat = (s.BatteryFlag != 128 && s.BatteryFlag != 255 && s.BatteryLifePercent <= 100);
                int pct = hasBat ? (int)s.BatteryLifePercent : 100;
                int charging = (s.ACLineStatus == 1) ? 1 : 0;
                return (hasBat ? "1" : "0") + "|" + pct + "|" + charging;
            } catch {
                return "0|100|1";
            }
        }

        private static IAudioEndpointVolume GetEndpoint() {
            var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
            IMMDevice dev;
            enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
            Guid iid = typeof(IAudioEndpointVolume).GUID;
            object epObj;
            dev.Activate(ref iid, 23, IntPtr.Zero, out epObj);
            Marshal.ReleaseComObject(dev);
            Marshal.ReleaseComObject(enumerator);
            return (IAudioEndpointVolume)epObj;
        }

        public static string GetAudioState() {
            try {
                var ep = GetEndpoint();
                float level;
                bool muted;
                ep.GetMasterVolumeLevelScalar(out level);
                ep.GetMute(out muted);
                Marshal.ReleaseComObject(ep);
                int pct = Math.Max(0, Math.Min(100, (int)Math.Round(level * 100f)));
                return pct + "|" + (muted ? "1" : "0");
            } catch {
                return "-1|0";
            }
        }

        public static bool SetVolume(int pct, int muteFlag) {
            try {
                var ep = GetEndpoint();
                float scalar = Math.Max(0f, Math.Min(1f, pct / 100f));
                Guid ctx = Guid.Empty;
                ep.SetMasterVolumeLevelScalar(scalar, ctx);
                if (muteFlag >= 0) {
                    ep.SetMute(muteFlag == 1, ctx);
                }
                Marshal.ReleaseComObject(ep);
                return true;
            } catch {
                return false;
            }
        }

        public static bool CopySelectionToClipboard() {
            try {
                const uint KEYEVENTF_KEYUP = 0x0002;
                byte[] releaseKeys = new byte[] { 0x12, 0xA4, 0xA5, 0x10, 0xA0, 0xA1, 0x5B, 0x5C, 0x54 };
                foreach (byte vk in releaseKeys) {
                    keybd_event(vk, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                }
                System.Threading.Thread.Sleep(25);
                keybd_event(0x11, 0, 0, UIntPtr.Zero);
                keybd_event(0x43, 0, 0, UIntPtr.Zero);
                System.Threading.Thread.Sleep(20);
                keybd_event(0x43, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                keybd_event(0x11, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                return true;
            } catch {
                return false;
            }
        }

        public static string GetForegroundInfo() {
            try {
                IntPtr hwnd = GetForegroundWindow();
                if (hwnd == IntPtr.Zero || IsIconic(hwnd) || !IsWindowVisible(hwnd)) {
                    return "|0|0|0|";
                }
                if (hwnd == GetDesktopWindow() || hwnd == GetShellWindow()) {
                    return "explorer|0|0|0|workerw";
                }
                IntPtr root = GetAncestor(hwnd, 2);
                if (root == IntPtr.Zero) root = hwnd;
                if (IsIconic(root) || !IsWindowVisible(root)) {
                    return "|0|0|0|";
                }
                uint pid;
                GetWindowThreadProcessId(root, out pid);
                if (pid == 0) GetWindowThreadProcessId(hwnd, out pid);
                string proc = "";
                try {
                    using (var p = Process.GetProcessById((int)pid)) {
                        proc = p.ProcessName.ToLowerInvariant();
                    }
                } catch {}
                var sb = new System.Text.StringBuilder(256);
                GetClassName(root, sb, sb.Capacity);
                string cls = sb.ToString().ToLowerInvariant();
                bool fullscreen = false;
                bool maximized = IsZoomed(root) || IsZoomed(hwnd);
                RECT r;
                if (GetWindowRect(root, out r)) {
                    int w = r.Right - r.Left;
                    int h = r.Bottom - r.Top;
                    if (w > 10 && h > 10) {
                        IntPtr mon = MonitorFromWindow(root, 2);
                        MONITORINFO mi = new MONITORINFO();
                        mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
                        if (mon != IntPtr.Zero && GetMonitorInfo(mon, ref mi)) {
                            fullscreen = r.Left <= mi.rcMonitor.Left && r.Top <= mi.rcMonitor.Top &&
                                         r.Right >= mi.rcMonitor.Right && r.Bottom >= mi.rcMonitor.Bottom;
                            bool coversWork = r.Left <= mi.rcWork.Left + 2 && r.Top <= mi.rcWork.Top + 2 &&
                                              r.Right >= mi.rcWork.Right - 2 && r.Bottom >= mi.rcWork.Bottom - 2;
                            maximized = maximized || coversWork;
                        }
                    }
                }
                return proc + "|" + (fullscreen ? "1" : "0") + "|" + (maximized ? "1" : "0") + "|" + pid + "|" + cls;
            } catch {
                return "|0|0|0|";
            }
        }
    }
}
'

Add-Type -TypeDefinition $csCode -Language CSharp
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name.StartsWith('IAsyncOperation')
})[0]

function AwaitWinRt($WinRtTask, $ResultType) {
    if ($null -eq $WinRtTask) { return $null }
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(2000) | Out-Null
    if ($netTask.IsCompleted -and -not $netTask.IsFaulted) {
        return $netTask.Result
    }
    return $null
}

[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
[Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications.Management, ContentType = WindowsRuntime] | Out-Null
[Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus, Windows.UI.Notifications.Management, ContentType = WindowsRuntime] | Out-Null
[Windows.UI.Notifications.NotificationKinds, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
$mgr = AwaitWinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$script:lastThumbKey = ''

function Get-ThumbnailDataUrl($thumbRef) {
    if ($null -eq $thumbRef) { return '' }
    try {
        $stream = AwaitWinRt ($thumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        if ($null -eq $stream) { return '' }
        return [DragonlandNative.Bridge]::ReadStreamDataUrl($stream)
    } catch {
        return ''
    }
}

function Get-ActiveSession($manager) {
    if ($null -eq $manager) { return $null }
    try {
        $sessions = $manager.GetSessions()
        foreach ($s in $sessions) {
            $info = $s.GetPlaybackInfo()
            if ($null -ne $info -and $info.PlaybackStatus.ToString() -eq 'Playing') {
                return $s
            }
        }
        $current = $manager.GetCurrentSession()
        if ($null -ne $current) { return $current }
        foreach ($s in $sessions) {
            return $s
        }
        return $null
    } catch {
        return $null
    }
}

function Send-Line($prefix, $obj) {
    $json = $obj | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($prefix + $json)
    [Console]::Out.Flush()
}

function Emit-SmtcState($manager) {
    $session = Get-ActiveSession $manager
    if ($null -eq $session) {
        $script:lastThumbKey = ''
        Send-Line 'STATE:' ([PSCustomObject]@{
            hasActiveSession = $false
            title = ''
            artist = ''
            status = 'Stopped'
            position = 0
            duration = 0
            sourceApp = ''
            albumArt = ''
        })
        return
    }

    try {
        $props = AwaitWinRt ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $pb = $session.GetPlaybackInfo()
        $tl = $session.GetTimelineProperties()

        $rawStatus = if ($null -ne $pb) { $pb.PlaybackStatus.ToString() } else { 'Stopped' }
        $status = if ($rawStatus -eq 'Playing') { 'Playing' } elseif ($rawStatus -eq 'Paused') { 'Paused' } else { 'Stopped' }

        $title = if ($null -ne $props -and $null -ne $props.Title) { [string]$props.Title } else { '' }
        $artist = if ($null -ne $props -and $null -ne $props.Artist) { [string]$props.Artist } else { '' }
        $sourceApp = if ($null -ne $session.SourceAppUserModelId) { [string]$session.SourceAppUserModelId } else { '' }

        $startSec = if ($null -ne $tl) { $tl.StartTime.TotalSeconds } else { 0 }
        $endSec = if ($null -ne $tl) { $tl.EndTime.TotalSeconds } else { 0 }
        $posSec = if ($null -ne $tl) { $tl.Position.TotalSeconds } else { 0 }

        $duration = [Math]::Max(0, $endSec - $startSec)
        $position = [Math]::Max(0, $posSec - $startSec)

        if ($status -eq 'Playing' -and $null -ne $tl -and $tl.LastUpdatedTime.Year -gt 2000) {
            $elapsed = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds
            if ($elapsed -gt 0 -and $elapsed -lt 7200) {
                $position += $elapsed
            }
        }

        if ($duration -gt 0 -and $position -gt $duration) {
            $position = $duration
        }

        $hasSession = ($title.Length -gt 0) -or ($status -eq 'Playing') -or ($status -eq 'Paused')
        $trackKey = $title + '|' + $artist + '|' + $sourceApp
        $albumArtPayload = ''

        if (-not $hasSession) {
            $script:lastThumbKey = ''
            $albumArtPayload = ''
        } elseif ($trackKey -eq $script:lastThumbKey) {
            $albumArtPayload = '__KEEP__'
        } else {
            $script:lastThumbKey = $trackKey
            $thumbRef = if ($null -ne $props) { $props.Thumbnail } else { $null }
            $albumArtPayload = Get-ThumbnailDataUrl $thumbRef
        }

        Send-Line 'STATE:' ([PSCustomObject]@{
            hasActiveSession = $hasSession
            title = $title
            artist = $artist
            status = $status
            position = [Math]::Round($position, 2)
            duration = [Math]::Round($duration, 2)
            sourceApp = $sourceApp
            albumArt = $albumArtPayload
        })
    } catch {
        $script:lastThumbKey = ''
        Send-Line 'STATE:' ([PSCustomObject]@{
            hasActiveSession = $false
            title = ''
            artist = ''
            status = 'Stopped'
            position = 0
            duration = 0
            sourceApp = ''
            albumArt = ''
        })
    }
}

function Emit-AudioIfChanged([ref]$lastVol) {
    $raw = [DragonlandNative.Bridge]::GetAudioState()
    if ($raw -ne $lastVol.Value -and -not $raw.StartsWith('-1')) {
        $lastVol.Value = $raw
        [Console]::Out.WriteLine('VOL:' + $raw)
        [Console]::Out.Flush()
    }
}

function Emit-ForegroundIfChanged([ref]$lastFg) {
    $raw = [DragonlandNative.Bridge]::GetForegroundInfo()
    if ($raw -ne $lastFg.Value) {
        $lastFg.Value = $raw
        [Console]::Out.WriteLine('FG:' + $raw)
        [Console]::Out.Flush()
    }
}

function Emit-Brightness {
    try {
        $b = Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
        if ($null -ne $b) {
            [Console]::Out.WriteLine('BRIGHT:1|' + [int]$b.CurrentBrightness)
            [Console]::Out.Flush()
            return
        }
    } catch {}
    [Console]::Out.WriteLine('BRIGHT:0|100')
    [Console]::Out.Flush()
}

function Set-BrightnessLevel([int]$pct) {
    try {
        $clamped = [Math]::Max(0, [Math]::Min(100, $pct))
        $m = Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1
        if ($null -ne $m) {
            $m.WmiSetBrightness([uint32]1, [byte]$clamped) | Out-Null
            return $true
        }
    } catch {}
    return $false
}

[Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime] | Out-Null

function Emit-PowerIfChanged([ref]$lastBat) {
    $raw = [DragonlandNative.Bridge]::GetPowerState()
    if ($raw -ne $lastBat.Value) {
        $lastBat.Value = $raw
        [Console]::Out.WriteLine('BAT:' + $raw)
        [Console]::Out.Flush()
    }
}

function Emit-NetworkIfChanged([ref]$lastNet) {
    try {
        $prof = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
        if ($null -eq $prof) {
            $raw = '0|offline|Offline'
        } else {
            $lvl = $prof.GetNetworkConnectivityLevel().ToString()
            $connected = ($lvl -eq 'InternetAccess') -or ($lvl -eq 'ConstrainedInternetAccess')
            $isWlan = $prof.IsWlanConnectionProfile
            $netType = if (-not $connected) { 'offline' } elseif ($isWlan) { 'wifi' } else { 'ethernet' }
            $netName = if ($isWlan -and $null -ne $prof.WlanConnectionProfileDetails) {
                [string]$prof.WlanConnectionProfileDetails.GetConnectedSsid()
            } else {
                [string]$prof.ProfileName
            }
            if (-not $connected) {
                $netName = 'Offline'
            } elseif ([string]::IsNullOrWhiteSpace($netName)) {
                $netName = if ($isWlan) { 'Wi-Fi' } else { 'Ethernet' }
            }
            $netName = $netName.Replace('|', ' ')
            $raw = $(if ($connected) { '1' } else { '0' }) + '|' + $netType + '|' + $netName
        }
    } catch {
        $raw = '0|offline|Offline'
    }
    if ($raw -ne $lastNet.Value) {
        $lastNet.Value = $raw
        [Console]::Out.WriteLine('NET:' + $raw)
        [Console]::Out.Flush()
    }
}

$notifListener = $null
$notifAllowed = $false
try {
    $notifListener = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
    $notifStatus = AwaitWinRt ($notifListener.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])
    $notifAllowed = ($notifStatus -eq 'Allowed')
} catch {
    $notifAllowed = $false
}
$seenNotifIds = New-Object 'System.Collections.Generic.HashSet[uint32]'
$script:notifSeeded = $false

function Emit-NewNotifications {
    if (-not $notifAllowed -or $null -eq $notifListener) { return }
    try {
        $list = AwaitWinRt ($notifListener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) ([System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]])
        if ($null -eq $list) { return }
        if (-not $script:notifSeeded) {
            foreach ($n in $list) {
                [void]$seenNotifIds.Add([uint32]$n.Id)
            }
            $script:notifSeeded = $true
            return
        }
        foreach ($n in $list) {
            $nid = [uint32]$n.Id
            if (-not $seenNotifIds.Contains($nid)) {
                [void]$seenNotifIds.Add($nid)
                $appName = try { [string]$n.AppInfo.DisplayInfo.DisplayName } catch { 'Windows' }
                if ($appName -match 'Dragonland|Landlord') { continue }
                $bindings = try { $n.Notification.Visual.Bindings } catch { $null }
                $texts = @()
                if ($null -ne $bindings) {
                    $b = $bindings | Select-Object -First 1
                    if ($null -ne $b) {
                        $texts = @($b.GetTextElements() | ForEach-Object { [string]$_.Text })
                    }
                }
                $nTitle = if ($texts.Length -ge 1 -and $texts[0]) { $texts[0] } else { $appName }
                $nBody = if ($texts.Length -ge 2) { (($texts[1..($texts.Length - 1)] | Where-Object { $_ }) -join ' - ') } else { '' }
                Send-Line 'NOTIF:' ([PSCustomObject]@{
                    id = [int64]$nid
                    appName = $appName
                    title = $nTitle
                    body = $nBody
                })
            }
        }
    } catch {}
}

$nl = [char]10
$stdin = [Console]::OpenStandardInput()
$buf = New-Object byte[] 1024
$pending = ''
$readTask = $stdin.ReadAsync($buf, 0, $buf.Length)

$smtcTick = 0
$audioTick = 0
$fgTick = 0
$batTick = 0
$netTick = 0
$notifTick = 0
$lastVol = ''
$lastFg = ''
$lastBat = ''
$lastNet = ''

Emit-SmtcState $mgr
Emit-AudioIfChanged ([ref]$lastVol)
Emit-ForegroundIfChanged ([ref]$lastFg)
Emit-PowerIfChanged ([ref]$lastBat)
Emit-NetworkIfChanged ([ref]$lastNet)
Emit-Brightness
Emit-NewNotifications

while ($true) {
    try {
        if ($readTask.Wait(100)) {
            $bytesRead = $readTask.Result
            if ($bytesRead -le 0) { break }

            $pending += [System.Text.Encoding]::UTF8.GetString($buf, 0, $bytesRead)
            $shouldExit = $false

            while ($pending.Contains($nl)) {
                $idx = $pending.IndexOf($nl)
                $line = $pending.Substring(0, $idx).Trim()
                $pending = $pending.Substring($idx + 1)

                if ($line -eq 'exit') {
                    $shouldExit = $true
                    break
                }

                $parts = $line.Split('|')
                if ($parts.Length -ge 2) {
                    $cmdId = [int]$parts[0]
                    $action = $parts[1].ToLower()
                    $ok = $false

                    if ($action -eq 'probebat') {
                        Emit-PowerIfChanged ([ref]$lastBat)
                        Emit-NetworkIfChanged ([ref]$lastNet)
                        Send-Line 'ACK:' ([PSCustomObject]@{ id = $cmdId; ok = $true })
                    } elseif ($action -eq 'copyselection') {
                        $ok = [DragonlandNative.Bridge]::CopySelectionToClipboard()
                        Send-Line 'ACK:' ([PSCustomObject]@{ id = $cmdId; ok = $ok })
                    } elseif ($action -eq 'getbright') {
                        Emit-Brightness
                        Send-Line 'ACK:' ([PSCustomObject]@{ id = $cmdId; ok = $true })
                    } elseif ($action -eq 'setbright' -and $parts.Length -ge 3) {
                        $blvl = [int]$parts[2]
                        $ok = Set-BrightnessLevel $blvl
                        Emit-Brightness
                        Send-Line 'ACK:' ([PSCustomObject]@{ id = $cmdId; ok = $ok })
                    } elseif ($action -eq 'setvol' -and $parts.Length -ge 3) {
                        $lvl = [int]$parts[2]
                        $muteFlag = if ($parts.Length -ge 4) { [int]$parts[3] } else { -1 }
                        $ok = [DragonlandNative.Bridge]::SetVolume($lvl, $muteFlag)
                        Send-Line 'ACK:' ([PSCustomObject]@{ id = $cmdId; ok = $ok })
                        Emit-AudioIfChanged ([ref]$lastVol)
                    } else {
                        $session = Get-ActiveSession $mgr
                        if ($null -ne $session) {
                            if ($action -eq 'playpause') {
                                $res = AwaitWinRt ($session.TryTogglePlayPauseAsync()) ([bool])
                                $ok = [bool]$res
                            } elseif ($action -eq 'next') {
                                $res = AwaitWinRt ($session.TrySkipNextAsync()) ([bool])
                                $ok = [bool]$res
                            } elseif ($action -eq 'prev') {
                                $res = AwaitWinRt ($session.TrySkipPreviousAsync()) ([bool])
                                $ok = [bool]$res
                            } elseif ($action -eq 'seek' -and $parts.Length -ge 3) {
                                $targetSec = [double]$parts[2]
                                $tl = $session.GetTimelineProperties()
                                $startOffset = if ($null -ne $tl) { $tl.StartTime.TotalSeconds } else { 0 }
                                $ticks = [long](($startOffset + [Math]::Max(0, $targetSec)) * 10000000)
                                $res = AwaitWinRt ($session.TryChangePlaybackPositionAsync($ticks)) ([bool])
                                $ok = [bool]$res
                            }
                        }
                        Send-Line 'ACK:' ([PSCustomObject]@{ id = $cmdId; ok = $ok })
                        Start-Sleep -Milliseconds 120
                        Emit-SmtcState $mgr
                        $smtcTick = 0
                    }
                }
            }

            if ($shouldExit) { break }
            $readTask = $stdin.ReadAsync($buf, 0, $buf.Length)
            continue
        }
    } catch {
        break
    }

    $audioTick++
    if ($audioTick -ge 2) {
        $audioTick = 0
        Emit-AudioIfChanged ([ref]$lastVol)
    }

    $fgTick++
    if ($fgTick -ge 5) {
        $fgTick = 0
        Emit-ForegroundIfChanged ([ref]$lastFg)
    }

    $smtcTick++
    if ($smtcTick -ge 10) {
        $smtcTick = 0
        Emit-SmtcState $mgr
    }

    $notifTick++
    if ($notifTick -ge 10) {
        $notifTick = 0
        Emit-NewNotifications
    }

    $batTick++
    if ($batTick -ge 20) {
        $batTick = 0
        Emit-PowerIfChanged ([ref]$lastBat)
    }

    $netTick++
    if ($netTick -ge 50) {
        $netTick = 0
        Emit-NetworkIfChanged ([ref]$lastNet)
    }
}
`;

function formatSourceApp(rawAppId: string): string {
  if (!rawAppId) return '';
  const lower = rawAppId.toLowerCase();
  if (lower.includes('spotify')) return 'Spotify';
  if (lower.includes('chrome')) return 'Chrome';
  if (lower.includes('msedge') || lower.includes('edge')) return 'Edge';
  if (lower.includes('firefox')) return 'Firefox';
  if (lower.includes('brave')) return 'Brave';
  if (lower.includes('opera')) return 'Opera';
  if (lower.includes('vlc')) return 'VLC';
  if (lower.includes('applemusic') || lower.includes('itunes')) return 'Apple Music';
  if (lower.includes('music') || lower.includes('zune')) return 'Media Player';
  return rawAppId.split(/[.!\\]/)[0] || rawAppId;
}

type AutoHideMode = 'off' | 'browser' | 'maximized' | 'custom';

const DEFAULT_AUTO_HIDE_PRESETS: Record<string, boolean> = {
  vscode: true,
  office: false,
  figma: false,
  discord: false,
  games: true,
};

function recomputeWindowContextAndNotify() {
  const { processName, isFullscreenRaw, isMaximizedRaw, className } =
    lastForegroundSnapshot;

  const isDesktopShell =
    IGNORED_DESKTOP_PROCESSES.has(processName) ||
    DESKTOP_SHELL_CLASSES.has(className) ||
    (processName === 'explorer' &&
      className !== 'cabinetwclass' &&
      className !== 'explorewclass');

  const isBrowserActive = !isDesktopShell && BROWSER_PROCESSES.has(processName);
  const isFullscreen = !isDesktopShell && isFullscreenRaw;
  const isMaximized = !isDesktopShell && isMaximizedRaw;

  const rawMode = latestThemeSettings?.autoHideMode;
  const autoHideMode: AutoHideMode =
    rawMode === 'off' ||
    rawMode === 'browser' ||
    rawMode === 'maximized' ||
    rawMode === 'custom'
      ? rawMode
      : latestThemeSettings?.autoHideOnBrowse === false
        ? 'off'
        : 'browser';

  let shouldAutoHide = false;

  if (autoHideMode === 'browser') {
    shouldAutoHide = isBrowserActive;
  } else if (autoHideMode === 'maximized') {
    shouldAutoHide = !isDesktopShell && (isMaximized || isFullscreen);
  } else if (autoHideMode === 'custom' && !isDesktopShell) {
    const presetMap =
      latestThemeSettings?.autoHidePresets &&
      typeof latestThemeSettings.autoHidePresets === 'object'
        ? (latestThemeSettings.autoHidePresets as Record<string, unknown>)
        : DEFAULT_AUTO_HIDE_PRESETS;

    const customMatchSet = new Set<string>();
    for (const [presetKey, procList] of Object.entries(PRESET_PROCESS_GROUPS)) {
      const enabled =
        typeof presetMap[presetKey] === 'boolean'
          ? Boolean(presetMap[presetKey])
          : Boolean(DEFAULT_AUTO_HIDE_PRESETS[presetKey]);
      if (enabled) {
        for (const p of procList) customMatchSet.add(p);
      }
    }

    const customList = latestThemeSettings?.autoHideCustomApps;
    if (Array.isArray(customList)) {
      for (const rawEntry of customList) {
        if (typeof rawEntry !== 'string') continue;
        const normalized = rawEntry
          .trim()
          .toLowerCase()
          .replace(/\.exe$/i, '');
        if (normalized) customMatchSet.add(normalized);
      }
    }

    const gamesPresetActive =
      typeof presetMap.games === 'boolean'
        ? Boolean(presetMap.games)
        : Boolean(DEFAULT_AUTO_HIDE_PRESETS.games);
    const matchesFullscreenGame =
      gamesPresetActive && isFullscreen && !isBrowserActive;

    shouldAutoHide =
      customMatchSet.has(processName) || matchesFullscreenGame;
  }

  latestWindowContext = {
    processName,
    isBrowsing: isBrowserActive,
    isBrowserActive,
    isFullscreen,
    isMaximized,
    shouldAutoHide,
  };

  if (
    mainWindow &&
    !mainWindow.isDestroyed() &&
    !mainWindow.webContents.isLoading()
  ) {
    mainWindow.webContents.send('window:context-update', latestWindowContext);
  }
}

async function resolveItunesArtwork(
  lookupKey: string,
  title: string,
  artist: string,
  expectedTrackKey: string
) {
  if (itunesArtCache.has(lookupKey) || itunesInFlight.has(lookupKey)) return;
  itunesInFlight.add(lookupKey);

  try {
    const query = [artist, title].filter(Boolean).join(' ').trim();
    if (!query) {
      itunesArtCache.set(lookupKey, null);
      return;
    }

    const res = await net.fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=1`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) {
      itunesArtCache.set(lookupKey, null);
      return;
    }
    const json = (await res.json()) as {
      results?: Array<{ artworkUrl100?: string }>;
    };
    const rawUrl = json?.results?.[0]?.artworkUrl100;
    const highResUrl =
      typeof rawUrl === 'string' && rawUrl
        ? rawUrl.replace(/\/\d+x\d+bb(\.\w+)$/i, '/300x300bb$1')
        : null;

    itunesArtCache.set(lookupKey, highResUrl);

    if (highResUrl) {
      const currentKey = `${latestMediaState.title}::${latestMediaState.artist}::${latestMediaState.sourceApp}`;
      if (currentKey === expectedTrackKey && !latestMediaState.albumArt) {
        latestMediaState = {
          ...latestMediaState,
          albumArt: highResUrl,
          updatedAt: Date.now(),
        };
        if (
          mainWindow &&
          !mainWindow.isDestroyed() &&
          !mainWindow.webContents.isLoading()
        ) {
          mainWindow.webContents.send('media:update', latestMediaState);
        }
      }
    }
  } catch {
    itunesArtCache.set(lookupKey, null);
  } finally {
    itunesInFlight.delete(lookupKey);
  }
}

function handleWorkerStdoutLine(rawLine: string) {
  const line = rawLine.trim();
  if (!line) return;

  if (line.startsWith('ACK:')) {
    try {
      const ack = JSON.parse(line.slice(4)) as { id?: number; ok?: boolean };
      if (typeof ack.id === 'number') {
        const pending = pendingControlRequests.get(ack.id);
        if (pending) {
          clearTimeout(pending.timer);
          pendingControlRequests.delete(ack.id);
          pending.resolve(Boolean(ack.ok));
        }
      }
    } catch {
      // Ignore malformed ACK
    }
    return;
  }

  if (line.startsWith('VOL:')) {
    const parts = line.slice(4).split('|');
    const level = Number(parts[0]);
    const isMuted = parts[1] === '1';
    if (Number.isFinite(level) && level >= 0 && level <= 100) {
      latestVolumeState = { level, isMuted };
      if (
        mainWindow &&
        !mainWindow.isDestroyed() &&
        !mainWindow.webContents.isLoading()
      ) {
        mainWindow.webContents.send('volume:update', latestVolumeState);
      }
    }
    return;
  }

  if (line.startsWith('FG:')) {
    const parts = line.slice(3).split('|');
    const processName = (parts[0] ?? '').trim().toLowerCase();
    const isFullscreenRaw = parts[1] === '1';
    const isMaximizedRaw = parts[2] === '1';
    const pid = Number(parts[3] ?? 0);
    const className = (parts[4] ?? '').trim().toLowerCase();

    // Ignore Landlord's own window focus so interacting with the notch doesn't flip context
    if (
      pid === process.pid ||
      processName === 'landlord' ||
      processName === 'dragonland' ||
      processName === 'electron'
    ) {
      return;
    }

    lastForegroundSnapshot = {
      processName,
      isFullscreenRaw,
      isMaximizedRaw,
      className,
    };
    recomputeWindowContextAndNotify();
    return;
  }

  if (line.startsWith('BRIGHT:')) {
    const parts = line.slice(7).split('|');
    const supported = parts[0] === '1';
    const level = Number(parts[1]);
    latestBrightnessState = {
      supported,
      level: Number.isFinite(level)
        ? Math.max(0, Math.min(100, Math.round(level)))
        : 100,
    };
    return;
  }

  if (line.startsWith('BAT:')) {
    const parts = line.slice(4).split('|');
    const hasBattery = parts[0] === '1';
    const pct = Number(parts[1]);
    const isCharging = parts[2] === '1';
    if (Number.isFinite(pct) && pct >= 0 && pct <= 100) {
      latestTelemetry = {
        ...latestTelemetry,
        hasBattery,
        batteryPercent: pct,
        isCharging,
        timestamp: Date.now(),
      };
      emitTelemetryUpdate();
    }
    return;
  }

  if (line.startsWith('NET:')) {
    const parts = line.slice(4).split('|');
    const networkConnected = parts[0] === '1';
    const rawType = parts[1];
    const networkType: SystemTelemetryPayload['networkType'] =
      rawType === 'wifi' || rawType === 'ethernet' ? rawType : 'offline';
    const networkName = (parts[2] ?? '').trim() || (networkConnected ? 'Connected' : 'Offline');
    latestTelemetry = {
      ...latestTelemetry,
      networkConnected,
      networkType,
      networkName,
      pingMs: networkConnected ? latestTelemetry.pingMs : null,
      timestamp: Date.now(),
    };
    emitTelemetryUpdate();
    return;
  }

  if (line.startsWith('NOTIF:')) {
    try {
      const parsed = JSON.parse(line.slice(6)) as {
        id?: number;
        appName?: string;
        title?: string;
        body?: string;
      };
      const payload: WindowsNotificationPayload = {
        id: typeof parsed.id === 'number' ? parsed.id : Date.now(),
        appName:
          typeof parsed.appName === 'string' && parsed.appName.trim()
            ? parsed.appName.trim()
            : 'Windows',
        title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
        body: typeof parsed.body === 'string' ? parsed.body.trim() : '',
        timestamp: Date.now(),
      };
      if (
        (payload.title || payload.body) &&
        mainWindow &&
        !mainWindow.isDestroyed() &&
        !mainWindow.webContents.isLoading()
      ) {
        mainWindow.webContents.send('notification:new', payload);
      }
    } catch {
      // Ignore malformed notification JSON
    }
    return;
  }

  if (line.startsWith('STATE:')) {
    try {
      const parsed = JSON.parse(line.slice(6)) as Partial<WindowsMediaState>;
      const status: WindowsMediaState['status'] =
        parsed.status === 'Playing' || parsed.status === 'Paused'
          ? parsed.status
          : 'Stopped';

      const nextTitle = typeof parsed.title === 'string' ? parsed.title : '';
      const nextArtist = typeof parsed.artist === 'string' ? parsed.artist : '';
      const nextSource = formatSourceApp(
        typeof parsed.sourceApp === 'string' ? parsed.sourceApp : ''
      );
      const nextHasSession = Boolean(parsed.hasActiveSession);

      const prevTrackKey = `${latestMediaState.title}::${latestMediaState.artist}::${latestMediaState.sourceApp}`;
      const nextTrackKey = `${nextTitle}::${nextArtist}::${nextSource}`;
      const lookupKey = `${nextArtist.trim().toLowerCase()}::${nextTitle.trim().toLowerCase()}`;

      let resolvedArt = '';
      if (parsed.albumArt === '__KEEP__') {
        resolvedArt =
          nextTrackKey === prevTrackKey ? latestMediaState.albumArt ?? '' : '';
      } else if (
        typeof parsed.albumArt === 'string' &&
        parsed.albumArt.length > 0
      ) {
        resolvedArt = parsed.albumArt;
      }

      if (!resolvedArt && nextHasSession && nextTitle.trim()) {
        const cached = itunesArtCache.get(lookupKey);
        if (cached) {
          resolvedArt = cached;
        } else if (cached === undefined) {
          void resolveItunesArtwork(lookupKey, nextTitle, nextArtist, nextTrackKey);
        }
      }

      const nextState: WindowsMediaState = {
        hasActiveSession: nextHasSession,
        title: nextTitle,
        artist: nextArtist,
        status,
        position:
          typeof parsed.position === 'number' && Number.isFinite(parsed.position)
            ? parsed.position
            : 0,
        duration:
          typeof parsed.duration === 'number' && Number.isFinite(parsed.duration)
            ? parsed.duration
            : 0,
        sourceApp: nextSource,
        albumArt: resolvedArt,
        updatedAt: Date.now(),
      };

      latestMediaState = nextState;

      if (
        mainWindow &&
        !mainWindow.isDestroyed() &&
        !mainWindow.webContents.isLoading()
      ) {
        mainWindow.webContents.send('media:update', nextState);
      }
    } catch {
      // Ignore malformed state JSON
    }
  }
}

function startWindowsBridgeWorker() {
  if (process.platform !== 'win32' || workerStopped || workerProcess) return;

  let scriptPath = '';
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    scriptPath = path.join(dir, 'dragonland-bridge.ps1');
    fs.writeFileSync(scriptPath, `\uFEFF${WINDOWS_BRIDGE_WORKER}`, 'utf8');
  } catch {
    scriptPath = path.join(os.tmpdir(), 'dragonland-bridge.ps1');
    fs.writeFileSync(scriptPath, `\uFEFF${WINDOWS_BRIDGE_WORKER}`, 'utf8');
  }

  workerProcess = spawn(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
    {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    }
  );

  workerProcess.stdout.setEncoding('utf8');
  workerProcess.stdout.on('data', (chunk: string) => {
    workerStdoutBuffer += chunk;
    const lines = workerStdoutBuffer.split(/\r?\n/);
    workerStdoutBuffer = lines.pop() ?? '';

    for (const line of lines) {
      handleWorkerStdoutLine(line);
    }
  });

  workerProcess.on('exit', () => {
    workerProcess = null;
    for (const [id, entry] of pendingControlRequests.entries()) {
      clearTimeout(entry.timer);
      entry.resolve(false);
      pendingControlRequests.delete(id);
    }
    if (!workerStopped) {
      setTimeout(startWindowsBridgeWorker, 2000);
    }
  });
}

function stopWindowsBridgeWorker() {
  workerStopped = true;
  if (!workerProcess) return;
  try {
    if (workerProcess.stdin.writable) {
      workerProcess.stdin.write('exit\n');
    }
    workerProcess.kill();
  } catch {
    // Ignore cleanup errors
  } finally {
    workerProcess = null;
  }
}

function sendWorkerCommand(commandLineWithoutId: string): Promise<boolean> {
  if (
    !workerProcess ||
    workerProcess.killed ||
    !workerProcess.stdin.writable
  ) {
    return Promise.resolve(false);
  }

  const id = nextCommandId++;
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      pendingControlRequests.delete(id);
      resolve(false);
    }, 2500);

    pendingControlRequests.set(id, { resolve, timer });
    workerProcess?.stdin.write(`${id}|${commandLineWithoutId}\n`);
  });
}

function sendSmtcControl(
  action: MediaControlAction,
  value?: number
): Promise<boolean> {
  const cmd =
    action === 'seek' && typeof value === 'number' && Number.isFinite(value)
      ? `seek|${Math.max(0, value).toFixed(2)}`
      : action;
  return sendWorkerCommand(cmd);
}

function setWindowsVolume(level: number, isMuted?: boolean): Promise<boolean> {
  const clamped = Math.max(0, Math.min(100, Math.round(level)));
  const muteFlag = typeof isMuted === 'boolean' ? (isMuted ? 1 : 0) : -1;
  return sendWorkerCommand(`setvol|${clamped}|${muteFlag}`);
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function getConfiguredGithubRepo(): string | null {
  if (process.env.DRAGONLAND_GITHUB_REPO) {
    return process.env.DRAGONLAND_GITHUB_REPO.trim();
  }
  try {
    const pkgPath = path.join(app.getAppPath(), 'package.json');
    const raw = fs.readFileSync(pkgPath, 'utf8');
    const parsed = JSON.parse(raw) as {
      repository?: string | { url?: string };
    };
    const repoUrl =
      typeof parsed.repository === 'string'
        ? parsed.repository
        : parsed.repository?.url ?? '';
    const match = repoUrl.match(/github\.com[:/]([^/]+\/[^/.]+)(?:\.git)?/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function checkForAppUpdates(): Promise<AppUpdateInfo> {
  const currentVersion = app.getVersion();
  const repo = getConfiguredGithubRepo();

  if (!repo) {
    await new Promise((r) => setTimeout(r, 320));
    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion: currentVersion,
      downloadUrl: '',
      message: `Aplikasi sudah versi terbaru (v${currentVersion})`,
      checkedAt: Date.now(),
    };
  }

  try {
    const res = await net.fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          'User-Agent': `Dragonland/${currentVersion}`,
          Accept: 'application/vnd.github+json',
        },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
    };
    const latestVersion = (data.tag_name ?? currentVersion).replace(/^v/i, '');
    const downloadUrl = data.html_url ?? `https://github.com/${repo}/releases`;

    if (compareSemver(latestVersion, currentVersion) > 0) {
      return {
        status: 'update-available',
        currentVersion,
        latestVersion,
        downloadUrl,
        message: `Tersedia v${latestVersion}`,
        checkedAt: Date.now(),
      };
    }

    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion,
      downloadUrl,
      message: `Aplikasi sudah versi terbaru (v${currentVersion})`,
      checkedAt: Date.now(),
    };
  } catch {
    return {
      status: 'error',
      currentVersion,
      latestVersion: currentVersion,
      downloadUrl: repo ? `https://github.com/${repo}/releases` : '',
      message: 'Gagal memeriksa pembaruan',
      checkedAt: Date.now(),
    };
  }
}

function readCpuSnapshot(): CpuTickSnapshot {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;

  for (const cpu of cpus) {
    const times = cpu.times;
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }

  return { idle, total };
}

function computeSystemStats(): SystemStatsPayload {
  const current = readCpuSnapshot();
  const deltaTotal = current.total - prevCpuSnapshot.total;
  const deltaIdle = current.idle - prevCpuSnapshot.idle;
  prevCpuSnapshot = current;

  const cpuPercent =
    deltaTotal > 0
      ? Math.max(
          0,
          Math.min(100, Math.round(((deltaTotal - deltaIdle) / deltaTotal) * 100))
        )
      : 0;

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const bytesPerGb = 1024 ** 3;

  const ramTotalGb = Number((totalMem / bytesPerGb).toFixed(1));
  const ramUsedGb = Number((usedMem / bytesPerGb).toFixed(1));
  const ramPercent =
    totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;

  const stats: SystemStatsPayload = {
    cpuPercent,
    ramUsedGb,
    ramTotalGb,
    ramPercent,
    timestamp: Date.now(),
  };
  latestSystemStats = stats;
  return stats;
}

function resolveTargetDisplay(): Electron.Display {
  const all = screen.getAllDisplays();
  if (configuredTargetDisplayId !== null) {
    const matched = all.find((d) => d.id === configuredTargetDisplayId);
    if (matched) return matched;
  }
  return screen.getPrimaryDisplay();
}

function getDisplaysPayload() {
  const all = screen.getAllDisplays();
  const primaryId = screen.getPrimaryDisplay().id;
  const displays: DisplayOption[] = all.map((d, idx) => ({
    id: d.id,
    label: `Display ${idx + 1} (${d.bounds.width}x${d.bounds.height})${d.id === primaryId ? ' • Primary' : ''}`,
    isPrimary: d.id === primaryId,
    bounds: {
      x: d.bounds.x,
      y: d.bounds.y,
      width: d.bounds.width,
      height: d.bounds.height,
    },
  }));
  return {
    displays,
    targetDisplayId: configuredTargetDisplayId,
  };
}

function emitDisplaysUpdated() {
  const payload = getDisplaysPayload();
  if (
    settingsWindow &&
    !settingsWindow.isDestroyed() &&
    !settingsWindow.webContents.isLoading()
  ) {
    settingsWindow.webContents.send('displays:updated', payload);
  }
  if (
    mainWindow &&
    !mainWindow.isDestroyed() &&
    !mainWindow.webContents.isLoading()
  ) {
    mainWindow.webContents.send('displays:updated', payload);
  }
}

async function handleInstantTranslateShortcut() {
  suppressClipboardPollUntil = Date.now() + 1800;
  let prevText = '';
  try {
    prevText = (await Promise.resolve(clipboard.readText())) ?? '';
  } catch {
    prevText = '';
  }

  await new Promise((r) => setTimeout(r, 40));
  await sendWorkerCommand('copyselection');
  await new Promise((r) => setTimeout(r, 150));

  let capturedText = '';
  try {
    capturedText = (await Promise.resolve(clipboard.readText())) ?? '';
  } catch {
    capturedText = '';
  }

  const textToTranslate = capturedText.trim();

  if (prevText && capturedText !== prevText) {
    try {
      await Promise.resolve(clipboard.writeText(prevText));
      lastPolledClipboardText = prevText.trim();
    } catch {
      // Ignore restore errors
    }
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.showInactive();
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.webContents.send('translate:instant-text', {
      id: ++instantTranslateSeq,
      text: textToTranslate,
    });
  }
}

function registerConfiguredShortcuts(
  next?: Partial<ShortcutConfig> | null
): ShortcutStatusItem[] {
  if (next && typeof next === 'object') {
    configuredShortcuts = {
      toggleNotch:
        typeof next.toggleNotch === 'string' && next.toggleNotch.trim()
          ? next.toggleNotch.trim()
          : configuredShortcuts.toggleNotch,
      instantTranslate:
        typeof next.instantTranslate === 'string' &&
        next.instantTranslate.trim()
          ? next.instantTranslate.trim()
          : configuredShortcuts.instantTranslate,
      toggleFocus:
        typeof next.toggleFocus === 'string' && next.toggleFocus.trim()
          ? next.toggleFocus.trim()
          : configuredShortcuts.toggleFocus,
    };
  }

  globalShortcut.unregisterAll();

  const seenAccelerators = new Set<string>();
  const statuses: ShortcutStatusItem[] = [];

  const entries: Array<{
    action: ShortcutActionId;
    accelerator: string;
    handler: () => void;
  }> = [
    {
      action: 'toggleNotch',
      accelerator: configuredShortcuts.toggleNotch,
      handler: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.showInactive();
          mainWindow.webContents.send('notch:toggle-expand');
        }
      },
    },
    {
      action: 'instantTranslate',
      accelerator: configuredShortcuts.instantTranslate,
      handler: () => {
        void handleInstantTranslateShortcut();
      },
    },
    {
      action: 'toggleFocus',
      accelerator: configuredShortcuts.toggleFocus,
      handler: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('notch:toggle-focus');
        }
      },
    },
  ];

  for (const item of entries) {
    const acc = item.accelerator.trim();
    const accKey = acc.toLowerCase();
    if (!acc) {
      statuses.push({
        action: item.action,
        accelerator: acc,
        ok: false,
        error: 'Kombinasi tombol kosong',
      });
      continue;
    }
    if (seenAccelerators.has(accKey)) {
      statuses.push({
        action: item.action,
        accelerator: acc,
        ok: false,
        error: 'Shortcut duplikat dengan aksi lain',
      });
      continue;
    }
    seenAccelerators.add(accKey);

    try {
      const ok = globalShortcut.register(acc, item.handler);
      statuses.push({
        action: item.action,
        accelerator: acc,
        ok,
        ...(ok
          ? {}
          : { error: 'Sedang dipakai aplikasi lain atau tidak didukung' }),
      });
    } catch (err) {
      statuses.push({
        action: item.action,
        accelerator: acc,
        ok: false,
        error: err instanceof Error ? err.message : 'Format shortcut tidak valid',
      });
    }
  }

  shortcutStatuses = statuses;
  return statuses;
}

function getCenteredTopBounds() {
  const targetDisplay = resolveTargetDisplay();
  const { x, y, width, height } = targetDisplay.bounds;
  const winWidth = Math.min(WINDOW_WIDTH, width);
  const winHeight = Math.min(WINDOW_HEIGHT, height);
  return {
    x: Math.round(x + (width - winWidth) / 2),
    y,
    width: winWidth,
    height: winHeight,
    screenWidth: width,
    screenHeight: height,
  };
}

function isPointInRect(
  px: number,
  py: number,
  rect: HitRect,
  winX: number,
  winY: number,
  padding = 0
): boolean {
  const left = winX + rect.left - padding;
  const top = winY + rect.top - padding;
  const right = winX + rect.right + padding;
  const bottom = winY + rect.bottom + padding;
  return px >= left && px <= right && py >= top && py <= bottom;
}

function isPointInAnyRect(
  px: number,
  py: number,
  rects: HitRect[] | undefined,
  winX: number,
  winY: number,
  padding = 0
): boolean {
  if (!rects || rects.length === 0) return false;
  return rects.some((r) => isPointInRect(px, py, r, winX, winY, padding));
}

function isPointInBridge(
  px: number,
  py: number,
  capsule: HitRect,
  settings: HitRect,
  winX: number,
  winY: number,
  padding = 0
): boolean {
  const gapTop = capsule.bottom;
  const gapBottom = Math.max(settings.top, capsule.bottom + BRIDGE_GAP_PX);
  if (gapBottom <= gapTop) return false;

  const bridgeRect: HitRect = {
    left: Math.min(capsule.left, settings.left),
    right: Math.max(capsule.right, settings.right),
    top: gapTop,
    bottom: gapBottom,
  };
  return isPointInRect(px, py, bridgeRect, winX, winY, padding);
}

function evaluateMouseInteraction(
  cursor: Electron.Point,
  winBounds: Electron.Rectangle
) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.webContents.isLoading()) return;

  const { capsule, satellites, settings, isDragging, scale } = interactiveRegions;
  const scaleFactor = Math.max(0.85, Math.min(1.35, scale ?? 1.1));
  const exitHysteresisPx = Math.round(EXIT_HYSTERESIS_PX * scaleFactor);
  const satelliteHysteresisPx = Math.round(
    SATELLITE_HYSTERESIS_PX * scaleFactor
  );

  let wantExpand = false;

  if (!lastMouseInsideState) {
    // Entry check: cursor must strictly enter inside the current center capsule dimensions (0px outward padding)
    const inCapsuleStrict = capsule
      ? isPointInRect(cursor.x, cursor.y, capsule, winBounds.x, winBounds.y, 0)
      : false;
    wantExpand = inCapsuleStrict || isDragging;
  } else {
    // Exit check: expand active zone proportionally by hysteresis padding to prevent edge flicker
    const inCapsuleSafe = capsule
      ? isPointInRect(
          cursor.x,
          cursor.y,
          capsule,
          winBounds.x,
          winBounds.y,
          exitHysteresisPx
        )
      : false;
    const inSettingsSafe = settings
      ? isPointInRect(
          cursor.x,
          cursor.y,
          settings,
          winBounds.x,
          winBounds.y,
          exitHysteresisPx
        )
      : false;
    const inBridgeSafe =
      capsule && settings
        ? isPointInBridge(
            cursor.x,
            cursor.y,
            capsule,
            settings,
            winBounds.x,
            winBounds.y,
            exitHysteresisPx
          )
        : false;

    wantExpand = inCapsuleSafe || inSettingsSafe || inBridgeSafe || isDragging;
  }

  const now = Date.now();
  let effectiveExpanded = lastMouseInsideState;
  if (
    wantExpand !== lastMouseInsideState &&
    now - lastHoverTransitionAt >= HOVER_COOLDOWN_MS
  ) {
    lastMouseInsideState = wantExpand;
    lastHoverTransitionAt = now;
    effectiveExpanded = wantExpand;
    mainWindow.webContents.send('ui-hover-changed', wantExpand);
  }

  // Separate satellite capture zone so satellites are clickable/hoverable without triggering main expand
  const inSatellitesStrict = isPointInAnyRect(
    cursor.x,
    cursor.y,
    satellites,
    winBounds.x,
    winBounds.y,
    0
  );
  const inSatellitesSafe = isPointInAnyRect(
    cursor.x,
    cursor.y,
    satellites,
    winBounds.x,
    winBounds.y,
    satelliteHysteresisPx
  );
  lastSatelliteHoverState = lastSatelliteHoverState
    ? inSatellitesSafe
    : inSatellitesStrict;

  const wantCapture =
    effectiveExpanded || lastSatelliteHoverState || isDragging;
  const shouldIgnore = !wantCapture;

  if (lastIgnoreMouseEvents !== shouldIgnore) {
    lastIgnoreMouseEvents = shouldIgnore;
    if (shouldIgnore) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
      if (mainWindow.isFocused()) {
        mainWindow.blur();
      }
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  }
}

function buildCursorPayload(
  cursor: Electron.Point,
  winBounds: Electron.Rectangle
): CursorTrackingPayload {
  const activeDisplay = screen.getDisplayMatching(winBounds);
  return {
    cursorX: cursor.x,
    cursorY: cursor.y,
    windowX: winBounds.x,
    windowY: winBounds.y,
    windowWidth: winBounds.width,
    windowHeight: winBounds.height,
    screenWidth: activeDisplay.bounds.width,
    screenHeight: activeDisplay.bounds.height,
    timestamp: Date.now(),
  };
}

function repositionWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = getCenteredTopBounds();
  mainWindow.setBounds(
    {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    },
    false
  );
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  forceSendNextCursorTick = true;
}

function emitTelemetryUpdate() {
  if (
    mainWindow &&
    !mainWindow.isDestroyed() &&
    !mainWindow.webContents.isLoading()
  ) {
    mainWindow.webContents.send('telemetry:update', latestTelemetry);
  }
}

function emitClipboardUpdated() {
  if (
    mainWindow &&
    !mainWindow.isDestroyed() &&
    !mainWindow.webContents.isLoading()
  ) {
    mainWindow.webContents.send('clipboard:updated', clipboardHistory);
  }
}

function recordClipboardText(rawText: string) {
  const trimmed = rawText.trim();
  if (!trimmed) return;

  lastPolledClipboardText = trimmed;
  if (clipboardHistory[0]?.text === rawText) return;

  const isLink = /^https?:\/\/\S+$/i.test(trimmed);
  const preview = trimmed.replace(/\s+/g, ' ').slice(0, 140);
  const entry: ClipboardHistoryItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: rawText,
    preview,
    isLink,
    timestamp: Date.now(),
  };

  clipboardHistory = [entry, ...clipboardHistory].slice(0, MAX_CLIPBOARD_ITEMS);
  emitClipboardUpdated();
}

async function pollClipboardTick() {
  if (Date.now() < suppressClipboardPollUntil) return;
  try {
    const raw = await Promise.resolve(clipboard.readText());
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed || trimmed === lastPolledClipboardText) return;
    recordClipboardText(raw);
  } catch {
    // Ignore transient Windows clipboard lock errors
  }
}

async function inspectPathsToShelfItems(
  filePaths: string[]
): Promise<ShelfFileItem[]> {
  const seen = new Set<string>();
  const results: ShelfFileItem[] = [];

  for (const rawPath of filePaths) {
    const clean = rawPath.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    if (results.length >= 16) break;

    try {
      const stat = fs.statSync(clean);
      const isDirectory = stat.isDirectory();
      const name = path.basename(clean) || clean;
      const ext = isDirectory ? 'Folder' : path.extname(name).slice(1).toUpperCase();
      let iconDataUrl = '';
      try {
        const icon = await app.getFileIcon(clean, { size: 'normal' });
        if (!icon.isEmpty()) {
          iconDataUrl = icon.toDataURL();
        }
      } catch {
        // Fallback to lucide icon in renderer
      }

      results.push({
        path: clean,
        name,
        size: isDirectory ? 0 : stat.size,
        isDirectory,
        ext,
        iconDataUrl,
      });
    } catch {
      // Skip inaccessible paths
    }
  }

  return results;
}

function probeSingleTcpEndpoint(
  host: string,
  port: number,
  timeoutMs = 1500
): Promise<number | null> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const socket = new nodeNet.Socket();
    let settled = false;

    const finish = (latencyMs: number | null) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(latencyMs);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      finish(Math.max(1, Date.now() - startedAt));
    });
    socket.once('timeout', () => finish(null));
    socket.once('error', () => finish(null));
    socket.connect(port, host);
  });
}

async function refreshInternetPing() {
  let latency = await probeSingleTcpEndpoint('1.1.1.1', 443, 1500);
  if (latency === null) {
    latency = await probeSingleTcpEndpoint('8.8.8.8', 443, 1500);
  }
  latestTelemetry = {
    ...latestTelemetry,
    pingMs: latency,
    networkConnected: latency !== null ? true : latestTelemetry.networkConnected,
    networkType:
      latency !== null && latestTelemetry.networkType === 'offline'
        ? 'ethernet'
        : latestTelemetry.networkType,
    timestamp: Date.now(),
  };
  emitTelemetryUpdate();
}

function pollWlanInterfaces() {
  if (process.platform !== 'win32') return;
  execFile(
    'netsh',
    ['wlan', 'show', 'interfaces'],
    { windowsHide: true, timeout: 2500 },
    (err, stdout) => {
      if (err || !stdout) return;

      const stateMatch = stdout.match(/^\s*(?:State|Status)\s*:\s*(.+)$/im);
      const ssidMatch = stdout.match(/^\s*SSID\s*:\s*(.+)$/im);

      const stateStr = (stateMatch?.[1] ?? '').trim().toLowerCase();
      const connected = /\bconnected\b|\bterhubung\b/.test(stateStr);
      const ssid = (ssidMatch?.[1] ?? '').trim();

      if (connected && ssid) {
        const becameConnected =
          wlanHydrated && (!lastWlanConnected || ssid !== lastWlanSsid);

        lastWlanConnected = true;
        lastWlanSsid = ssid;
        wlanHydrated = true;

        latestTelemetry = {
          ...latestTelemetry,
          networkConnected: true,
          networkType: 'wifi',
          networkName: ssid,
          timestamp: Date.now(),
        };
        emitTelemetryUpdate();

        if (
          becameConnected &&
          mainWindow &&
          !mainWindow.isDestroyed() &&
          !mainWindow.webContents.isLoading()
        ) {
          mainWindow.webContents.send('wifi:connected', {
            ssid,
            networkName: ssid,
            pingMs: latestTelemetry.pingMs,
            timestamp: Date.now(),
          } satisfies WifiConnectedEvent);
        }
      } else {
        wlanHydrated = true;
        lastWlanConnected = false;
        lastWlanSsid = '';
      }
    }
  );
}

function startPolling() {
  stopPolling();

  pollTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.webContents.isLoading()) return;

    const cursor = screen.getCursorScreenPoint();
    const winBounds = mainWindow.getBounds();

    evaluateMouseInteraction(cursor, winBounds);

    if (
      forceSendNextCursorTick ||
      cursor.x !== lastCursorX ||
      cursor.y !== lastCursorY
    ) {
      lastCursorX = cursor.x;
      lastCursorY = cursor.y;
      forceSendNextCursorTick = false;

      mainWindow.webContents.send(
        'cursor-position',
        buildCursorPayload(cursor, winBounds)
      );
    }
  }, POLL_INTERVAL_MS);

  statsTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.webContents.isLoading()) return;

    mainWindow.webContents.send('system-stats', computeSystemStats());
  }, SYSTEM_STATS_INTERVAL_MS);

  void refreshInternetPing();
  pingTimer = setInterval(() => {
    void refreshInternetPing();
  }, PING_INTERVAL_MS);

  pollWlanInterfaces();
  wlanTimer = setInterval(pollWlanInterfaces, WLAN_POLL_INTERVAL_MS);

  void pollClipboardTick();
  clipboardTimer = setInterval(() => {
    void pollClipboardTick();
  }, CLIPBOARD_POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (statsTimer) {
    clearInterval(statsTimer);
    statsTimer = null;
  }
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
  if (wlanTimer) {
    clearInterval(wlanTimer);
    wlanTimer = null;
  }
  if (clipboardTimer) {
    clearInterval(clipboardTimer);
    clipboardTimer = null;
  }
}

function createTrayIcon() {
  const size = 16;
  const buffer = Buffer.alloc(size * size * 4, 0);

  const setPixel = (
    px: number,
    py: number,
    r: number,
    g: number,
    b: number,
    a = 255
  ) => {
    if (px < 0 || py < 0 || px >= size || py >= size) return;
    const idx = (py * size + px) * 4;
    buffer[idx] = b;
    buffer[idx + 1] = g;
    buffer[idx + 2] = r;
    buffer[idx + 3] = a;
  };

  for (let y = 3; y <= 12; y++) {
    for (let x = 1; x <= 14; x++) {
      const isCorner =
        (x === 1 || x === 14) && (y === 3 || y === 4 || y === 11 || y === 12);
      if (isCorner) continue;

      const isBorder =
        y === 3 ||
        y === 12 ||
        x === 1 ||
        x === 14 ||
        ((x === 2 || x === 13) && (y === 4 || y === 11));

      if (isBorder) {
        setPixel(x, y, 72, 72, 92, 255);
      } else {
        setPixel(x, y, 11, 11, 15, 255);
      }
    }
  }

  for (const eyeX of [5, 10]) {
    setPixel(eyeX, 7, 167, 139, 250, 255);
    setPixel(eyeX, 8, 224, 210, 255, 255);
    setPixel(eyeX + 1, 7, 167, 139, 250, 255);
    setPixel(eyeX + 1, 8, 196, 181, 253, 255);
  }

  return nativeImage.createFromBitmap(buffer, { width: size, height: size });
}

function getTrayIconImage() {
  const candidates = [
    path.join(__dirname, '../assets/tray-icon.png'),
    path.join(process.resourcesPath ?? '', 'assets/tray-icon.png'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) {
        return img.resize({ width: 16, height: 16 });
      }
    }
  }
  return createTrayIcon();
}

function getWindowIconImage() {
  const candidates = [
    path.join(__dirname, '../build/icon.ico'),
    path.join(__dirname, '../assets/tray-icon.png'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return getTrayIconImage();
}

function getStartupFlagPath() {
  return path.join(app.getPath('userData'), 'landlord-startup.json');
}

function markStartupInitialized() {
  try {
    fs.writeFileSync(
      getStartupFlagPath(),
      JSON.stringify({ initialized: true }),
      'utf8'
    );
  } catch {
    // Ignore write failures
  }
}

function getAutoStartStatus(): boolean {
  try {
    const info = app.getLoginItemSettings({
      path: app.getPath('exe'),
      args: ['--startup'],
    });
    if (info.openAtLogin) return true;
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    return false;
  }
}

function setAutoStartStatus(enabled: boolean): boolean {
  try {
    const openAtLogin = Boolean(enabled);
    app.setLoginItemSettings({
      openAtLogin,
      path: app.getPath('exe'),
      args: ['--startup'],
    });
    markStartupInitialized();
    return getAutoStartStatus();
  } catch {
    return false;
  }
}

function ensureFirstRunPackagedAutoStartup() {
  if (!app.isPackaged || process.platform !== 'win32') return;
  try {
    const flagPath = getStartupFlagPath();
    if (fs.existsSync(flagPath)) return;
    setAutoStartStatus(true);
  } catch {
    // Ignore first-run startup setup errors
  }
}

function createTray() {
  if (tray) return;
  try {
    tray = new Tray(getTrayIconImage());
    tray.setToolTip('Landlord');

    const contextMenu = Menu.buildFromTemplate([
      { label: 'Landlord', enabled: false },
      { type: 'separator' },
      {
        label: 'Buka Settings',
        click: () => {
          openSettingsWindow();
        },
      },
      {
        label: 'Toggle Focus Mode',
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('notch:toggle-focus');
          }
        },
      },
      {
        label: 'Reset Position (Top Center)',
        click: () => {
          repositionWindow();
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.showInactive();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Keluar / Quit',
        click: () => {
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(contextMenu);
  } catch {
    // Ignore tray errors in headless environments
  }
}

function createWindow() {
  const bounds = getCenteredTopBounds();

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    title: 'Landlord',
    icon: getWindowIconImage(),
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setIgnoreMouseEvents(true, { forward: true });
  lastIgnoreMouseEvents = true;

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.showInactive();
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
    lastIgnoreMouseEvents = true;
    forceSendNextCursorTick = true;
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
    lastIgnoreMouseEvents = true;
    lastMouseInsideState = false;
    lastHoverTransitionAt = 0;
    forceSendNextCursorTick = true;
    mainWindow.webContents.send('media:update', latestMediaState);
    mainWindow.webContents.send('volume:update', latestVolumeState);
    mainWindow.webContents.send('window:context-update', latestWindowContext);
    mainWindow.webContents.send('telemetry:update', latestTelemetry);
  });

  mainWindow.on('closed', () => {
    stopPolling();
    mainWindow = null;
  });

  if (!app.isPackaged) {
    void mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  startPolling();
}

function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (settingsWindow.isMinimized()) settingsWindow.restore();
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 720,
    height: 480,
    resizable: false,
    frame: false,
    center: true,
    backgroundColor: '#09090B',
    title: 'Landlord Settings',
    icon: getWindowIconImage(),
    show: false,
    maximizable: false,
    minimizable: true,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  settingsWindow.once('ready-to-show', () => {
    if (!settingsWindow || settingsWindow.isDestroyed()) return;
    settingsWindow.show();
    settingsWindow.focus();
  });

  settingsWindow.webContents.on('did-finish-load', () => {
    if (!settingsWindow || settingsWindow.isDestroyed()) return;
    if (latestThemeSettings) {
      settingsWindow.webContents.send('settings:updated', latestThemeSettings);
    }
  });

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });

  if (!app.isPackaged) {
    void settingsWindow.loadURL('http://127.0.0.1:5173/#/settings');
  } else {
    void settingsWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
      hash: 'settings',
    });
  }
}

function registerIpcHandlers() {
  ipcMain.on(
    'update-hit-rects',
    (_event, payload: InteractiveRegionsPayload) => {
      interactiveRegions = payload;
    }
  );

  ipcMain.handle('get-cursor-state', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    return buildCursorPayload(
      screen.getCursorScreenPoint(),
      mainWindow.getBounds()
    );
  });

  ipcMain.handle('get-system-stats', () => {
    if (Date.now() - latestSystemStats.timestamp > SYSTEM_STATS_INTERVAL_MS * 1.5) {
      return computeSystemStats();
    }
    return latestSystemStats;
  });

  ipcMain.handle('telemetry:get-state', () => {
    return latestTelemetry;
  });

  ipcMain.handle('clipboard:write-text', async (_event, text: string) => {
    if (typeof text !== 'string') return false;
    await Promise.resolve(clipboard.writeText(text));
    recordClipboardText(text);
    return true;
  });

  ipcMain.handle('clipboard:get-history', () => {
    return clipboardHistory;
  });

  ipcMain.handle('clipboard:clear', async () => {
    clipboardHistory = [];
    try {
      const cur = await Promise.resolve(clipboard.readText());
      lastPolledClipboardText = typeof cur === 'string' ? cur.trim() : '';
    } catch {
      lastPolledClipboardText = '';
    }
    emitClipboardUpdated();
    return true;
  });

  ipcMain.handle('system:get-brightness', async () => {
    await sendWorkerCommand('getbright');
    return latestBrightnessState;
  });

  ipcMain.handle('system:set-brightness', async (_event, level: number) => {
    const safe = Number.isFinite(level)
      ? Math.max(0, Math.min(100, Math.round(level)))
      : 100;
    await sendWorkerCommand(`setbright|${safe}`);
    return latestBrightnessState;
  });

  ipcMain.handle('system:snip', async () => {
    try {
      await shell.openExternal('ms-screenclip:');
      return true;
    } catch {
      try {
        const proc = spawn('snippingtool.exe', ['/clip'], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        proc.unref();
        return true;
      } catch {
        return false;
      }
    }
  });

  ipcMain.handle('system:open-bluetooth', async () => {
    try {
      await shell.openExternal('ms-settings:bluetooth');
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('shelf:inspect-files', async (_event, paths: unknown) => {
    if (!Array.isArray(paths)) return [];
    const safePaths = paths.filter((p): p is string => typeof p === 'string');
    return inspectPathsToShelfItems(safePaths);
  });

  ipcMain.handle('shelf:pick-files', async () => {
    const targetWin =
      mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const result = targetWin
      ? await dialog.showOpenDialog(targetWin, {
          title: 'Pilih File untuk Quick File Shelf',
          properties: ['openFile', 'multiSelections'],
        })
      : await dialog.showOpenDialog({
          title: 'Pilih File untuk Quick File Shelf',
          properties: ['openFile', 'multiSelections'],
        });
    if (result.canceled || result.filePaths.length === 0) return [];
    return inspectPathsToShelfItems(result.filePaths);
  });

  ipcMain.on('shelf:start-drag', (event, filePath: string) => {
    if (typeof filePath !== 'string' || !filePath.trim()) return;
    if (!fs.existsSync(filePath)) return;
    void (async () => {
      let icon = getTrayIconImage();
      try {
        const osIcon = await app.getFileIcon(filePath, { size: 'normal' });
        if (!osIcon.isEmpty()) {
          icon = osIcon;
        }
      } catch {
        // Fallback to Landlord tray icon
      }
      if (!event.sender.isDestroyed()) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setIgnoreMouseEvents(true, { forward: true });
          lastIgnoreMouseEvents = true;
        }
        event.sender.startDrag({ file: filePath, icon });
      }
    })();
  });

  ipcMain.handle('adzan:pick-audio-file', async () => {
    const parentWin =
      settingsWindow && !settingsWindow.isDestroyed()
        ? settingsWindow
        : mainWindow && !mainWindow.isDestroyed()
          ? mainWindow
          : undefined;
    const opts: Electron.OpenDialogOptions = {
      title: 'Pilih File Audio Adzan (.mp3)',
      filters: [
        { name: 'Audio Files', extensions: ['mp3', 'wav', 'ogg', 'm4a'] },
      ],
      properties: ['openFile'],
    };
    const result = parentWin
      ? await dialog.showOpenDialog(parentWin, opts)
      : await dialog.showOpenDialog(opts);
    if (result.canceled || result.filePaths.length === 0) return null;
    const chosen = result.filePaths[0];
    return { path: chosen, name: path.basename(chosen) };
  });

  ipcMain.handle('adzan:read-audio-data', (_event, filePath: string) => {
    if (typeof filePath !== 'string' || !filePath.trim()) return null;
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size > 25 * 1024 * 1024) return null;
      const ext = path.extname(filePath).toLowerCase();
      const mime =
        ext === '.wav'
          ? 'audio/wav'
          : ext === '.ogg'
            ? 'audio/ogg'
            : ext === '.m4a'
              ? 'audio/mp4'
              : 'audio/mpeg';
      const data = fs.readFileSync(filePath);
      return `data:${mime};base64,${data.toString('base64')}`;
    } catch {
      return null;
    }
  });

  ipcMain.handle('app:get-version', () => {
    return app.getVersion();
  });

  ipcMain.handle('app:check-update', async () => {
    return checkForAppUpdates();
  });

  ipcMain.handle('app:open-external', async (_event, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });

  ipcMain.on('settings:open', () => {
    openSettingsWindow();
  });

  ipcMain.on('settings:close', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.close();
    }
  });

  ipcMain.on('settings:minimize', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.minimize();
    }
  });

  ipcMain.handle('settings:get-latest', () => {
    return latestThemeSettings;
  });

  ipcMain.on(
    'settings:update',
    (event, nextSettings: Record<string, unknown>) => {
      if (!nextSettings || typeof nextSettings !== 'object') return;
      latestThemeSettings = nextSettings;
      recomputeWindowContextAndNotify();

      const nextDisplayId =
        typeof nextSettings.targetDisplayId === 'number' &&
        Number.isFinite(nextSettings.targetDisplayId)
          ? nextSettings.targetDisplayId
          : null;
      if (nextDisplayId !== configuredTargetDisplayId) {
        configuredTargetDisplayId = nextDisplayId;
        repositionWindow();
      }

      if (
        nextSettings.shortcuts &&
        typeof nextSettings.shortcuts === 'object'
      ) {
        const sc = nextSettings.shortcuts as Partial<ShortcutConfig>;
        if (
          sc.toggleNotch !== configuredShortcuts.toggleNotch ||
          sc.instantTranslate !== configuredShortcuts.instantTranslate ||
          sc.toggleFocus !== configuredShortcuts.toggleFocus
        ) {
          registerConfiguredShortcuts(sc);
        }
      }

      if (
        mainWindow &&
        !mainWindow.isDestroyed() &&
        event.sender.id !== mainWindow.webContents.id
      ) {
        mainWindow.webContents.send('settings:updated', nextSettings);
      }

      if (
        settingsWindow &&
        !settingsWindow.isDestroyed() &&
        event.sender.id !== settingsWindow.webContents.id
      ) {
        settingsWindow.webContents.send('settings:updated', nextSettings);
      }
    }
  );

  ipcMain.handle(
    'shortcuts:update',
    (_event, next: Partial<ShortcutConfig>) => {
      return registerConfiguredShortcuts(next);
    }
  );

  ipcMain.handle('shortcuts:get-status', () => {
    return shortcutStatuses;
  });

  ipcMain.handle('displays:get', () => {
    return getDisplaysPayload();
  });

  ipcMain.handle('displays:set-target', (_event, displayId: number | null) => {
    configuredTargetDisplayId =
      typeof displayId === 'number' && Number.isFinite(displayId)
        ? displayId
        : null;
    repositionWindow();
    const payload = getDisplaysPayload();
    emitDisplaysUpdated();
    return payload;
  });

  ipcMain.handle(
    'translate:text',
    async (_event, rawText: string, rawTargetLang: string) => {
      const text = typeof rawText === 'string' ? rawText.trim() : '';
      const allowed = new Set(['id', 'en', 'ja', 'ko', 'ar']);
      const targetLang = allowed.has(rawTargetLang) ? rawTargetLang : 'id';
      if (!text) {
        return {
          ok: true,
          translatedText: '',
          detectedLang: 'auto',
          targetLang,
        };
      }

      try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
          targetLang
        )}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await net.fetch(url, {
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          return {
            ok: false,
            translatedText: '',
            detectedLang: 'auto',
            targetLang,
            error: `HTTP ${res.status}`,
          };
        }
        const json = (await res.json()) as unknown[];
        const segments = Array.isArray(json?.[0])
          ? (json[0] as unknown[])
          : [];
        const translatedText = segments
          .map((seg) =>
            Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''
          )
          .join('');
        const detectedLang =
          typeof json?.[2] === 'string' && json[2] ? json[2] : 'auto';
        return {
          ok: true,
          translatedText,
          detectedLang,
          targetLang,
        };
      } catch (err) {
        return {
          ok: false,
          translatedText: '',
          detectedLang: 'auto',
          targetLang,
          error:
            err instanceof Error
              ? err.message
              : 'Gagal terhubung ke layanan terjemahan',
        };
      }
    }
  );

  ipcMain.handle('startup:get', () => {
    return getAutoStartStatus();
  });

  ipcMain.handle('startup:set', (_event, enabled: boolean) => {
    return setAutoStartStatus(enabled);
  });

  ipcMain.handle('app:get-login-item', () => {
    return getAutoStartStatus();
  });

  ipcMain.handle('app:set-login-item', (_event, enabled: boolean) => {
    return setAutoStartStatus(enabled);
  });

  ipcMain.handle('media:get-state', () => {
    return latestMediaState;
  });

  ipcMain.handle(
    'media:control',
    async (_event, action: MediaControlAction, value?: number) => {
      return sendSmtcControl(action, value);
    }
  );

  ipcMain.handle('volume:get-state', () => {
    return latestVolumeState;
  });

  ipcMain.handle(
    'volume:set',
    async (_event, level: number, isMuted?: boolean) => {
      return setWindowsVolume(level, isMuted);
    }
  );

  ipcMain.handle('window:get-context', () => {
    return latestWindowContext;
  });

  ipcMain.on('reset-position', () => {
    repositionWindow();
  });

  ipcMain.on('quit-app', () => {
    app.quit();
  });
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.langkingz.landlord');
  }

  ensureFirstRunPackagedAutoStartup();
  registerIpcHandlers();
  createWindow();
  createTray();
  startWindowsBridgeWorker();
  registerConfiguredShortcuts();

  powerMonitor.on('on-ac', () => {
    void sendWorkerCommand('probebat');
  });
  powerMonitor.on('on-battery', () => {
    void sendWorkerCommand('probebat');
  });

  const handleDisplayTopologyChanged = () => {
    repositionWindow();
    emitDisplaysUpdated();
  };
  screen.on('display-metrics-changed', handleDisplayTopologyChanged);
  screen.on('display-added', handleDisplayTopologyChanged);
  screen.on('display-removed', handleDisplayTopologyChanged);
});

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    repositionWindow();
    mainWindow.showInactive();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('before-quit', () => {
  stopPolling();
  stopWindowsBridgeWorker();
});

app.on('window-all-closed', () => {
  stopPolling();
  stopWindowsBridgeWorker();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
