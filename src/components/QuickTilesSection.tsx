import React, { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  BluetoothOff,
  Camera,
  Disc3,
  Mic2,
  Moon,
  Pause,
  Pipette,
  Play,
  Settings,
  Shield,
  SkipBack,
  SkipForward,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  BluetoothState,
  QuickTilesPreferences,
  SystemTelemetryPayload,
} from '../types/dragonland';

interface QuickTilesSectionProps {
  quickTiles: QuickTilesPreferences;
  accentColor: string;
  isLightSurface: boolean;
  glowMode: boolean;
  telemetry: SystemTelemetryPayload;
  isFocusMode: boolean;
  mediaTitle: string;
  mediaArtist: string;
  mediaSourceApp: string;
  mediaHasSession: boolean;
  mediaStatus: 'Playing' | 'Paused' | 'Stopped';
  mediaPosition: number;
  mediaDuration: number;
  mediaAlbumArt: string;
  onToggleFocusMode: (e: React.MouseEvent) => void;
  onSnippingStart: () => void;
  onPickScreenColor: (e: React.MouseEvent) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onOpenMediaLyrics: () => void;
  onOpenSettings: (e: React.MouseEvent) => void;
}

export const QuickTilesSection: React.FC<QuickTilesSectionProps> = ({
  quickTiles,
  accentColor,
  isLightSurface,
  glowMode,
  telemetry,
  isFocusMode,
  mediaTitle,
  mediaArtist,
  mediaSourceApp,
  mediaHasSession,
  mediaStatus,
  mediaPosition,
  mediaDuration,
  mediaAlbumArt,
  onToggleFocusMode,
  onSnippingStart,
  onPickScreenColor,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onOpenMediaLyrics,
  onOpenSettings,
}) => {
  const [bluetooth, setBluetooth] = useState<BluetoothState>({
    supported: true,
    enabled: false,
    connectedDevice: '',
  });
  const [wifiBusy, setWifiBusy] = useState(false);
  const [btBusy, setBtBusy] = useState(false);
  const [imgError, setImgError] = useState(false);

  const mountedRef = useRef(true);

  useEffect(() => {
    setImgError(false);
  }, [mediaAlbumArt]);

  // On-demand hardware query ONLY when QuickTilesSection is mounted & Bluetooth tile is enabled
  useEffect(() => {
    mountedRef.current = true;
    if (quickTiles.bluetooth) {
      void window.dragonland?.getBluetoothState().then((res) => {
        if (mountedRef.current && res) setBluetooth(res);
      });
    }
    return () => {
      mountedRef.current = false;
    };
  }, [quickTiles.bluetooth]);

  const handleToggleWifi = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (wifiBusy) return;
    setWifiBusy(true);
    try {
      await window.dragonland?.toggleWifi();
    } finally {
      if (mountedRef.current) setWifiBusy(false);
    }
  };

  const handleToggleBluetooth = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (btBusy) return;
    setBtBusy(true);
    try {
      const next = await window.dragonland?.toggleBluetooth();
      if (mountedRef.current && next) setBluetooth(next);
    } finally {
      if (mountedRef.current) setBtBusy(false);
    }
  };

  const handleScreenshot = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSnippingStart();
    window.setTimeout(() => {
      void window.dragonland?.triggerSnippingTool();
    }, 120);
  };

  const enabledToggleIds = (
    ['wifi', 'bluetooth', 'focus', 'capture'] as const
  ).filter((id) => quickTiles[id]);

  const hasToggles = enabledToggleIds.length > 0;
  const hasMedia = quickTiles.media;
  const hasAnyTile = hasToggles || hasMedia;

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-500' : 'text-zinc-400';
  const tileInactiveCls = isLightSurface
    ? 'bg-slate-900/[0.045] border-slate-900/12 hover:bg-slate-900/[0.08]'
    : 'bg-[#0E0E13] border-white/10 hover:bg-[#15151D]';
  const cardBaseCls = isLightSurface
    ? 'bg-slate-900/[0.045] border-slate-900/12'
    : 'bg-[#0E0E13] border-white/10';

  const activeTileStyle = (isOn: boolean): React.CSSProperties | undefined =>
    isOn
      ? {
          backgroundColor: isLightSurface
            ? `${accentColor}1E`
            : `${accentColor}20`,
          borderColor: `${accentColor}66`,
          boxShadow: glowMode ? `0 0 14px -6px ${accentColor}88` : undefined,
        }
      : undefined;

  const isPlaying = mediaStatus === 'Playing';
  const validArt =
    mediaHasSession && Boolean(mediaAlbumArt) && !imgError ? mediaAlbumArt : '';
  const progressPct =
    mediaDuration > 0
      ? Math.min(100, Math.round((mediaPosition / mediaDuration) * 100))
      : 0;

  if (!hasAnyTile) {
    return (
      <div
        className={`rounded-2xl border p-4 text-center flex flex-col items-center justify-center gap-2 ${cardBaseCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        <p className={`text-[11px] font-medium ${textPrimary}`}>
          Semua Quick Settings Tiles sedang disembunyikan
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-semibold cursor-pointer"
          style={{ backgroundColor: accentColor, color: '#09090B' }}
        >
          <Settings strokeWidth={2} className="w-3 h-3" />
          Atur di Settings
        </button>
      </div>
    );
  }

  const renderToggleTile = (
    id: 'wifi' | 'bluetooth' | 'focus' | 'capture',
    spanFull: boolean
  ) => {
    const spanCls = spanFull ? 'col-span-2' : '';

    if (id === 'wifi') {
      const isOn = telemetry.networkConnected;
      const label =
        telemetry.networkType === 'ethernet' ? 'Ethernet' : 'Wi-Fi';
      const subtitle = wifiBusy
        ? 'Mengubah...'
        : isOn
          ? telemetry.networkName
          : 'Offline';

      return (
        <button
          key="tile-wifi"
          type="button"
          onClick={(e) => void handleToggleWifi(e)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void window.dragonland?.openNetworkSettings();
          }}
          title={`${label}: ${subtitle} (Klik: toggle · Klik kanan: buka jaringan)`}
          className={`h-[48px] rounded-2xl border px-2.5 flex items-center gap-2 text-left cursor-pointer transition-all active:scale-[0.97] min-w-0 ${tileInactiveCls} ${spanCls}`}
          style={activeTileStyle(isOn)}
        >
          <span
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              isOn
                ? ''
                : isLightSurface
                  ? 'bg-slate-900/8 text-slate-500'
                  : 'bg-white/[0.06] text-zinc-400'
            }`}
            style={
              isOn
                ? { backgroundColor: accentColor, color: '#09090B' }
                : undefined
            }
          >
            {isOn ? (
              <Wifi strokeWidth={2.1} className="w-3.5 h-3.5" />
            ) : (
              <WifiOff strokeWidth={1.9} className="w-3.5 h-3.5" />
            )}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <span className={`block text-[10.5px] font-semibold truncate ${textPrimary}`}>
              {label}
            </span>
            <span className={`block text-[9px] truncate mt-0.5 ${textSecondary}`}>
              {subtitle}
            </span>
          </div>
        </button>
      );
    }

    if (id === 'bluetooth') {
      const isOn = bluetooth.supported && bluetooth.enabled;
      const subtitle = btBusy
        ? 'Mengubah...'
        : !bluetooth.supported
          ? 'Pengaturan'
          : isOn
            ? bluetooth.connectedDevice || 'Aktif'
            : 'Nonaktif';

      return (
        <button
          key="tile-bluetooth"
          type="button"
          onClick={(e) => void handleToggleBluetooth(e)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void window.dragonland?.openBluetoothSettings();
          }}
          title={`Bluetooth: ${subtitle} (Klik: toggle · Klik kanan: buka perangkat)`}
          className={`h-[48px] rounded-2xl border px-2.5 flex items-center gap-2 text-left cursor-pointer transition-all active:scale-[0.97] min-w-0 ${tileInactiveCls} ${spanCls}`}
          style={activeTileStyle(isOn)}
        >
          <span
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              isOn
                ? ''
                : isLightSurface
                  ? 'bg-slate-900/8 text-slate-500'
                  : 'bg-white/[0.06] text-zinc-400'
            }`}
            style={
              isOn
                ? { backgroundColor: accentColor, color: '#09090B' }
                : undefined
            }
          >
            {isOn ? (
              <Bluetooth strokeWidth={2.1} className="w-3.5 h-3.5" />
            ) : (
              <BluetoothOff strokeWidth={1.9} className="w-3.5 h-3.5" />
            )}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <span className={`block text-[10.5px] font-semibold truncate ${textPrimary}`}>
              Bluetooth
            </span>
            <span className={`block text-[9px] truncate mt-0.5 ${textSecondary}`}>
              {subtitle}
            </span>
          </div>
        </button>
      );
    }

    if (id === 'focus') {
      return (
        <button
          key="tile-focus"
          type="button"
          onClick={onToggleFocusMode}
          title="Toggle Focus / Jangan Ganggu (DND)"
          className={`h-[48px] rounded-2xl border px-2.5 flex items-center gap-2 text-left cursor-pointer transition-all active:scale-[0.97] min-w-0 ${tileInactiveCls} ${spanCls}`}
          style={activeTileStyle(isFocusMode)}
        >
          <span
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              isFocusMode
                ? ''
                : isLightSurface
                  ? 'bg-slate-900/8 text-slate-500'
                  : 'bg-white/[0.06] text-zinc-400'
            }`}
            style={
              isFocusMode
                ? { backgroundColor: accentColor, color: '#09090B' }
                : undefined
            }
          >
            {isFocusMode ? (
              <Shield strokeWidth={2.1} className="w-3.5 h-3.5" />
            ) : (
              <Moon strokeWidth={1.9} className="w-3.5 h-3.5" />
            )}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <span className={`block text-[10.5px] font-semibold truncate ${textPrimary}`}>
              Focus
            </span>
            <span className={`block text-[9px] truncate mt-0.5 ${textSecondary}`}>
              {isFocusMode ? 'DND Aktif' : 'Standar'}
            </span>
          </div>
        </button>
      );
    }

    // Screenshot / Eyedropper Split Action Tile
    return (
      <div
        key="tile-capture"
        onContextMenu={(e) => {
          e.preventDefault();
          onPickScreenColor(e);
        }}
        className={`h-[48px] rounded-2xl border px-2 flex items-center justify-between gap-1 transition-all min-w-0 ${tileInactiveCls} ${spanCls}`}
      >
        <button
          type="button"
          onClick={handleScreenshot}
          title="Screenshot cepat (Win+Shift+S)"
          className="flex items-center gap-2 min-w-0 flex-1 h-full text-left cursor-pointer active:scale-[0.97] transition-transform"
        >
          <span
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
              isLightSurface
                ? 'bg-slate-900/8 text-slate-700'
                : 'bg-white/[0.06] text-zinc-200'
            }`}
          >
            <Camera
              strokeWidth={1.9}
              className="w-3.5 h-3.5"
              style={{ color: accentColor }}
            />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <span className={`block text-[10.5px] font-semibold truncate ${textPrimary}`}>
              Capture
            </span>
            <span className={`block text-[9px] truncate mt-0.5 ${textSecondary}`}>
              Snip · Color
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onPickScreenColor}
          title="Ambil warna layar (Eyedropper HEX)"
          aria-label="Screen Eyedropper"
          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            isLightSurface
              ? 'bg-slate-900/8 hover:bg-slate-900/15 text-slate-700'
              : 'bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300'
          }`}
        >
          <Pipette strokeWidth={1.9} className="w-3 h-3" />
        </button>
      </div>
    );
  };

  const toggleGridCols =
    hasMedia
      ? enabledToggleIds.length === 1
        ? 'grid-cols-1'
        : 'grid-cols-2'
      : enabledToggleIds.length === 1
        ? 'grid-cols-1'
        : enabledToggleIds.length === 3
          ? 'grid-cols-3'
          : 'grid-cols-2';

  const spanLastToggle = hasMedia && enabledToggleIds.length === 3;

  return (
    <div
      className="w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Symmetric Android Quick Settings Bento Grid: Quick Toggle Tiles + Compact Media Card */}
      <div
        className={`grid gap-2 items-stretch min-w-0 ${
          hasToggles && hasMedia ? 'grid-cols-[1.22fr_1fr]' : 'grid-cols-1'
        }`}
      >
        {hasToggles && (
          <div className={`grid gap-2 min-w-0 ${toggleGridCols}`}>
            {enabledToggleIds.map((id, idx) =>
              renderToggleTile(
                id,
                spanLastToggle && idx === enabledToggleIds.length - 1
              )
            )}
          </div>
        )}

        {hasMedia && (
          <div
            className={`rounded-2xl border p-2.5 flex flex-col justify-between gap-2 min-w-0 min-h-[104px] relative overflow-hidden ${cardBaseCls}`}
          >
            {/* Top: Album Art + Track Meta + Expand Lyrics Button */}
            <div className="flex items-center gap-2 min-w-0">
              {validArt ? (
                <img
                  src={validArt}
                  alt={mediaTitle || 'Album'}
                  onError={() => setImgError(true)}
                  className="w-9 h-9 rounded-xl object-cover shrink-0 border border-white/10 shadow-sm"
                />
              ) : (
                <div
                  className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${
                    isLightSurface
                      ? 'bg-slate-900/5 border-slate-900/10'
                      : 'bg-white/[0.05] border-white/10'
                  }`}
                >
                  <Disc3
                    strokeWidth={1.65}
                    className={`w-4 h-4 ${textSecondary}`}
                  />
                </div>
              )}

              <div className="min-w-0 flex-1 leading-tight">
                <p
                  className={`text-[11px] font-semibold truncate ${
                    mediaHasSession ? textPrimary : textSecondary
                  }`}
                  title={mediaHasSession ? mediaTitle : 'Tidak ada media'}
                >
                  {mediaHasSession
                    ? mediaTitle || 'Windows Media'
                    : 'Tidak ada media'}
                </p>
                <p className={`text-[9.5px] truncate mt-0.5 ${textSecondary}`}>
                  {mediaHasSession
                    ? mediaArtist || mediaSourceApp || 'Media'
                    : 'Putar musik / video'}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenMediaLyrics();
                }}
                title="Perluas ke Media & Lirik Penuh"
                aria-label="Perluas Lirik"
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  isLightSurface
                    ? 'bg-slate-900/6 hover:bg-slate-900/12 text-slate-600'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300'
                }`}
              >
                <Mic2
                  strokeWidth={1.85}
                  className="w-3 h-3"
                  style={{ color: accentColor }}
                />
              </button>
            </div>

            {/* Subtle Progress Hairline */}
            <div
              className={`h-[2.5px] w-full rounded-full overflow-hidden ${
                isLightSurface ? 'bg-slate-900/10' : 'bg-white/10'
              }`}
            >
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${mediaHasSession ? progressPct : 0}%`,
                  backgroundColor: accentColor,
                }}
              />
            </div>

            {/* Compact Transport Row */}
            <div className="flex items-center justify-around pt-0.5">
              <button
                type="button"
                disabled={!mediaHasSession}
                onClick={(e) => {
                  e.stopPropagation();
                  onPrevTrack();
                }}
                aria-label="Previous track"
                className={`p-1 rounded-lg transition-all ${
                  mediaHasSession
                    ? `cursor-pointer hover:bg-white/[0.06] active:scale-90 ${textPrimary}`
                    : 'opacity-25 cursor-not-allowed text-zinc-500'
                }`}
              >
                <SkipBack strokeWidth={1.9} className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={!mediaHasSession}
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePlay();
                }}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform ${
                  mediaHasSession
                    ? 'cursor-pointer hover:scale-105 active:scale-90'
                    : 'opacity-25 cursor-not-allowed bg-white/10 text-zinc-500'
                }`}
                style={
                  mediaHasSession
                    ? { backgroundColor: accentColor, color: '#09090B' }
                    : undefined
                }
              >
                {isPlaying ? (
                  <Pause strokeWidth={2.2} className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play strokeWidth={2.2} className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                disabled={!mediaHasSession}
                onClick={(e) => {
                  e.stopPropagation();
                  onNextTrack();
                }}
                aria-label="Next track"
                className={`p-1 rounded-lg transition-all ${
                  mediaHasSession
                    ? `cursor-pointer hover:bg-white/[0.06] active:scale-90 ${textPrimary}`
                    : 'opacity-25 cursor-not-allowed text-zinc-500'
                }`}
              >
                <SkipForward strokeWidth={1.9} className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
