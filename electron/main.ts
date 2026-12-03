import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  net,
  screen,
  shell,
  Tray,
} from 'electron';
import { ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import fs from 'node:fs';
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

const EMPTY_MEDIA_STATE: WindowsMediaState = {
  hasActiveSession: false,
  title: '',
  artist: '',
  status: 'Stopped',
  position: 0,
  duration: 0,
  sourceApp: '',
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

const IGNORED_DESKTOP_PROCESSES = new Set([
  '',
  'progman',
  'workerw',
  'shellexperiencehost',
  'searchhost',
  'startmenuexperiencehost',
  'lockapp',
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

const WINDOW_WIDTH = 900;
const WINDOW_HEIGHT = 760;
const POLL_INTERVAL_MS = 40;
const SYSTEM_STATS_INTERVAL_MS = 1000;
const BRIDGE_GAP_PX = 14;
const EXIT_HYSTERESIS_PX = 24;
const HOVER_COOLDOWN_MS = 250;

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let statsTimer: NodeJS.Timeout | null = null;

let lastCursorX = Number.NaN;
let lastCursorY = Number.NaN;
let forceSendNextCursorTick = true;

let interactiveRegions: InteractiveRegionsPayload = {
  capsule: null,
  settings: null,
  isDragging: false,
};

let lastIgnoreMouseEvents: boolean | null = null;
let lastMouseInsideState = false;
let lastHoverTransitionAt = 0;

// Unified Windows PowerShell worker (SMTC + CoreAudio Volume + Foreground Window)
let workerProcess: ChildProcessWithoutNullStreams | null = null;
let workerStdoutBuffer = '';
let workerStopped = false;
let latestMediaState: WindowsMediaState = { ...EMPTY_MEDIA_STATE };
let latestVolumeState: VolumeState = { ...INITIAL_VOLUME_STATE };
let latestWindowContext: WindowContextState = { ...INITIAL_WINDOW_CONTEXT };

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
using System.Runtime.InteropServices;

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
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")] static extern IntPtr GetDesktopWindow();
        [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
        [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hWnd, uint gaFlags);
        [DllImport("user32.dll", CharSet = CharSet.Auto)] static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder lpClassName, int nMaxCount);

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

        public static string GetForegroundInfo() {
            try {
                IntPtr hwnd = GetForegroundWindow();
                if (hwnd == IntPtr.Zero || IsIconic(hwnd) || !IsWindowVisible(hwnd)) {
                    return "|0|0|";
                }
                if (hwnd == GetDesktopWindow() || hwnd == GetShellWindow()) {
                    return "explorer|0|0|workerw";
                }
                IntPtr root = GetAncestor(hwnd, 2);
                if (root == IntPtr.Zero) root = hwnd;
                if (IsIconic(root) || !IsWindowVisible(root)) {
                    return "|0|0|";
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
                        }
                    }
                }
                return proc + "|" + (fullscreen ? "1" : "0") + "|" + pid + "|" + cls;
            } catch {
                return "|0|0|";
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
$mgr = AwaitWinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])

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
        Send-Line 'STATE:' ([PSCustomObject]@{
            hasActiveSession = $false
            title = ''
            artist = ''
            status = 'Stopped'
            position = 0
            duration = 0
            sourceApp = ''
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

        Send-Line 'STATE:' ([PSCustomObject]@{
            hasActiveSession = $hasSession
            title = $title
            artist = $artist
            status = $status
            position = [Math]::Round($position, 2)
            duration = [Math]::Round($duration, 2)
            sourceApp = $sourceApp
        })
    } catch {
        Send-Line 'STATE:' ([PSCustomObject]@{
            hasActiveSession = $false
            title = ''
            artist = ''
            status = 'Stopped'
            position = 0
            duration = 0
            sourceApp = ''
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

$nl = [char]10
$stdin = [Console]::OpenStandardInput()
$buf = New-Object byte[] 1024
$pending = ''
$readTask = $stdin.ReadAsync($buf, 0, $buf.Length)

$smtcTick = 0
$audioTick = 0
$fgTick = 0
$lastVol = ''
$lastFg = ''

Emit-SmtcState $mgr
Emit-AudioIfChanged ([ref]$lastVol)
Emit-ForegroundIfChanged ([ref]$lastFg)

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

                    if ($action -eq 'setvol' -and $parts.Length -ge 3) {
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
    const pid = Number(parts[2] ?? 0);
    const className = (parts[3] ?? '').trim().toLowerCase();

    // Ignore Dragonland's own window focus so interacting with the notch doesn't flip context
    if (
      pid === process.pid ||
      processName === 'dragonland' ||
      processName === 'electron'
    ) {
      return;
    }

    const isDesktopShell =
      IGNORED_DESKTOP_PROCESSES.has(processName) ||
      DESKTOP_SHELL_CLASSES.has(className) ||
      (processName === 'explorer' &&
        className !== 'cabinetwclass' &&
        className !== 'explorewclass');

    const isBrowserActive = !isDesktopShell && BROWSER_PROCESSES.has(processName);
    const isFullscreen = !isDesktopShell && isFullscreenRaw;
    const shouldAutoHide = isBrowserActive || isFullscreen;

    latestWindowContext = {
      processName,
      isBrowsing: isBrowserActive,
      isBrowserActive,
      isFullscreen,
      shouldAutoHide,
    };

    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      !mainWindow.webContents.isLoading()
    ) {
      mainWindow.webContents.send('window:context-update', latestWindowContext);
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

      const nextState: WindowsMediaState = {
        hasActiveSession: Boolean(parsed.hasActiveSession),
        title: typeof parsed.title === 'string' ? parsed.title : '',
        artist: typeof parsed.artist === 'string' ? parsed.artist : '',
        status,
        position:
          typeof parsed.position === 'number' && Number.isFinite(parsed.position)
            ? parsed.position
            : 0,
        duration:
          typeof parsed.duration === 'number' && Number.isFinite(parsed.duration)
            ? parsed.duration
            : 0,
        sourceApp: formatSourceApp(
          typeof parsed.sourceApp === 'string' ? parsed.sourceApp : ''
        ),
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

  workerProcess = spawn(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', WINDOWS_BRIDGE_WORKER],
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

function getCenteredTopBounds() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x, y, width, height } = primaryDisplay.bounds;
  return {
    x: Math.round(x + width / 2 - WINDOW_WIDTH / 2),
    y,
    width: WINDOW_WIDTH,
    height: Math.min(WINDOW_HEIGHT, height),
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

  const { capsule, settings, isDragging } = interactiveRegions;

  let rawInside = false;

  if (!lastMouseInsideState) {
    // Entry check: cursor must strictly enter inside the current capsule dimensions (0px outward padding)
    const inCapsuleStrict = capsule
      ? isPointInRect(cursor.x, cursor.y, capsule, winBounds.x, winBounds.y, 0)
      : false;
    rawInside = inCapsuleStrict || isDragging;
  } else {
    // Exit check: expand active zone by 24px hysteresis padding to prevent edge flicker
    const inCapsuleSafe = capsule
      ? isPointInRect(
          cursor.x,
          cursor.y,
          capsule,
          winBounds.x,
          winBounds.y,
          EXIT_HYSTERESIS_PX
        )
      : false;
    const inSettingsSafe = settings
      ? isPointInRect(
          cursor.x,
          cursor.y,
          settings,
          winBounds.x,
          winBounds.y,
          EXIT_HYSTERESIS_PX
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
            EXIT_HYSTERESIS_PX
          )
        : false;

    rawInside = inCapsuleSafe || inSettingsSafe || inBridgeSafe || isDragging;
  }

  // Only act when state genuinely changes
  if (rawInside === lastMouseInsideState) {
    return;
  }

  // Enforce 250ms state lock / cooldown between Collapsed <-> Expanded transitions
  const now = Date.now();
  if (now - lastHoverTransitionAt < HOVER_COOLDOWN_MS) {
    return;
  }

  lastMouseInsideState = rawInside;
  lastHoverTransitionAt = now;

  const shouldIgnore = !rawInside;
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

  mainWindow.webContents.send('ui-hover-changed', rawInside);
}

function buildCursorPayload(
  cursor: Electron.Point,
  winBounds: Electron.Rectangle
): CursorTrackingPayload {
  const primaryDisplay = screen.getPrimaryDisplay();
  return {
    cursorX: cursor.x,
    cursorY: cursor.y,
    windowX: winBounds.x,
    windowY: winBounds.y,
    windowWidth: winBounds.width,
    windowHeight: winBounds.height,
    screenWidth: primaryDisplay.bounds.width,
    screenHeight: primaryDisplay.bounds.height,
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

function createTray() {
  if (tray) return;
  try {
    tray = new Tray(createTrayIcon());
    tray.setToolTip('Dragonland Notch');

    const contextMenu = Menu.buildFromTemplate([
      { label: 'Dragonland Notch', enabled: false },
      { type: 'separator' },
      {
        label: 'Reset Position (Top Center)',
        click: () => {
          repositionWindow();
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.showInactive();
          }
        },
      },
      {
        label: 'Quit Dragonland',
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
    app.setAppUserModelId('com.dragonland.notch');
  }

  registerIpcHandlers();
  createWindow();
  createTray();
  startWindowsBridgeWorker();

  screen.on('display-metrics-changed', repositionWindow);
  screen.on('display-added', repositionWindow);
  screen.on('display-removed', repositionWindow);
});

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    repositionWindow();
    mainWindow.showInactive();
  }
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
