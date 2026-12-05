import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Disc3, Mic2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { LyricLine, LyricsMode } from '../types/dragonland';
import { AudioWaveformBars, CircularBatteryRing } from './TelemetryPrimitives';

function formatTimeSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatStatusDateTime(date: Date): string {
  const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
  const day = date.getDate();
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const time = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${weekday} ${day} ${month} ${time}`;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [167, 139, 250];
}

function useDominantAlbumColors(
  albumArt: string,
  fallbackHex: string
): {
  primary: [number, number, number];
  secondary: [number, number, number];
} {
  const fallbackRgb = useMemo(() => hexToRgbTuple(fallbackHex), [fallbackHex]);
  const [colors, setColors] = useState<{
    primary: [number, number, number];
    secondary: [number, number, number];
  } | null>(null);

  useEffect(() => {
    if (!albumArt) {
      setColors(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0, 16, 16);
        const { data } = ctx.getImageData(0, 0, 16, 16);
        // Release temporary canvas & decoded image backing store immediately
        canvas.width = 0;
        canvas.height = 0;
        img.onload = null;
        img.onerror = null;
        img.src = '';

        let rLeft = 0;
        let gLeft = 0;
        let bLeft = 0;
        let wLeft = 0;
        let rRight = 0;
        let gRight = 0;
        let bRight = 0;
        let wRight = 0;

        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const idx = (y * 16 + x) * 4;
            const a = data[idx + 3];
            if (a < 128) continue;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            if (max < 24 || min > 238) continue;

            const weight = 0.2 + (max - min) / 255;
            if (x < 8) {
              rLeft += r * weight;
              gLeft += g * weight;
              bLeft += b * weight;
              wLeft += weight;
            } else {
              rRight += r * weight;
              gRight += g * weight;
              bRight += b * weight;
              wRight += weight;
            }
          }
        }

        const primary: [number, number, number] =
          wLeft > 0
            ? [
                Math.round(rLeft / wLeft),
                Math.round(gLeft / wLeft),
                Math.round(bLeft / wLeft),
              ]
            : wRight > 0
              ? [
                  Math.round(rRight / wRight),
                  Math.round(gRight / wRight),
                  Math.round(bRight / wRight),
                ]
              : fallbackRgb;

        const secondary: [number, number, number] =
          wRight > 0
            ? [
                Math.round(rRight / wRight),
                Math.round(gRight / wRight),
                Math.round(bRight / wRight),
              ]
            : primary;

        setColors({ primary, secondary });
      } catch {
        setColors(null);
      }
    };

    img.onerror = () => {
      if (!cancelled) setColors(null);
    };

    img.src = albumArt;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
      img.src = '';
    };
  }, [albumArt, fallbackRgb]);

  return colors ?? { primary: fallbackRgb, secondary: fallbackRgb };
}

interface MediaSectionProps {
  now: Date;
  batteryPercent: number;
  hasBattery: boolean;
  isCharging: boolean;
  isMuted: boolean;
  accentColor: string;
  isLightSurface: boolean;
  glowMode: boolean;
  title: string;
  artist: string;
  sourceApp: string;
  hasActiveSession: boolean;
  status: 'Playing' | 'Paused' | 'Stopped';
  position: number;
  duration: number;
  albumArt: string;
  showLyrics: boolean;
  lyricsMode: LyricsMode;
  syncedLines: LyricLine[];
  plainLines: string[];
  activeLyricIndex: number;
  isLyricsLoading: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (targetSeconds: number) => void;
  onToggleLyrics: () => void;
  onDominantTintChange?: (colors: {
    primary: string;
    secondary: string;
  } | null) => void;
}

export const MediaSection: React.FC<MediaSectionProps> = ({
  now,
  batteryPercent,
  hasBattery,
  isCharging,
  isMuted,
  accentColor,
  isLightSurface,
  glowMode,
  title,
  artist,
  sourceApp,
  hasActiveSession,
  status,
  position,
  duration,
  albumArt,
  showLyrics,
  lyricsMode,
  syncedLines,
  plainLines,
  activeLyricIndex,
  isLyricsLoading,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleLyrics,
  onDominantTintChange,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [albumArt]);

  const validAlbumArt =
    hasActiveSession && Boolean(albumArt) && !imgError ? albumArt : '';

  const {
    primary: [domR, domG, domB],
    secondary: [secR, secG, secB],
  } = useDominantAlbumColors(validAlbumArt, accentColor);

  useEffect(() => {
    if (!onDominantTintChange) return;
    if (hasActiveSession) {
      onDominantTintChange({
        primary: `rgba(${domR}, ${domG}, ${domB}, 0.26)`,
        secondary: `rgba(${secR}, ${secG}, ${secB}, 0.18)`,
      });
    } else {
      onDominantTintChange(null);
    }
  }, [domR, domG, domB, secR, secG, secB, hasActiveSession, onDominantTintChange]);

  const isPlaying = status === 'Playing';
  const progressPct =
    duration > 0 ? Math.min(100, Math.round((position / duration) * 100)) : 0;
  const remainingSec = Math.max(0, duration - position);

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';
  const textMuted = isLightSurface ? 'text-slate-500' : 'text-white/40';
  const waveformColor = isLightSurface ? '#0F172A' : '#FFFFFF';
  const controlCls = isLightSurface
    ? 'text-slate-700 hover:text-slate-950'
    : 'text-white/80 hover:text-white';

  const centerIdx =
    syncedLines.length === 0
      ? -1
      : activeLyricIndex < 0
        ? 0
        : activeLyricIndex;

  const visibleSyncedOffsets = [-2, -1, 0, 1, 2];

  const lyricsFadeMask: React.CSSProperties = {
    maskImage:
      'linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)',
    WebkitMaskImage:
      'linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)',
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!hasActiveSession || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left) / rect.width)
    );
    onSeek(ratio * duration);
  };

  const renderPlayerControls = (compact = false) => (
    <>
      {/* Thin Clickable Progress Bar + Left Elapsed / Right Remaining (-m:ss) */}
      <div className="space-y-1">
        <div
          role="slider"
          aria-label="Media progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(position)}
          onClick={handleProgressBarClick}
          className={`h-[3px] w-full rounded-full overflow-hidden ${
            hasActiveSession && duration > 0 ? 'cursor-pointer' : ''
          } ${isLightSurface ? 'bg-slate-900/15' : 'bg-white/15'}`}
        >
          <div
            className="h-full rounded-full transition-[width] duration-150"
            style={{
              width: `${progressPct}%`,
              backgroundColor: isLightSurface ? '#0F172A' : '#FFFFFF',
              boxShadow: glowMode
                ? `0 0 8px rgba(${domR}, ${domG}, ${domB}, 0.7)`
                : undefined,
            }}
          />
        </div>

        <div className="flex items-center justify-between">
          <span className={`text-[9.5px] tabular-nums ${textSecondary}`}>
            {hasActiveSession ? formatTimeSec(position) : '0:00'}
          </span>
          <span className={`text-[9.5px] tabular-nums ${textSecondary}`}>
            {hasActiveSession && duration > 0
              ? `-${formatTimeSec(remainingSec)}`
              : '--:--'}
          </span>
        </div>
      </div>

      {/* Strictly 3 Clean Borderless Transport Controls (Prev / Play-Pause / Next) */}
      <div
        className={`flex items-center justify-center ${
          compact ? 'gap-6 pt-0.5' : 'gap-7 pt-1'
        }`}
      >
        <button
          type="button"
          disabled={!hasActiveSession}
          onClick={(e) => {
            e.stopPropagation();
            onPrev();
          }}
          aria-label="Previous track"
          className={`transition-opacity ${
            hasActiveSession
              ? `cursor-pointer ${controlCls}`
              : 'opacity-25 cursor-not-allowed text-white/40'
          }`}
        >
          <SkipBack strokeWidth={1.85} className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!hasActiveSession}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay();
          }}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className={`transition-transform active:scale-90 ${
            hasActiveSession
              ? 'cursor-pointer hover:scale-110'
              : 'opacity-25 cursor-not-allowed text-white/40'
          }`}
        >
          {isPlaying ? (
            <Pause
              strokeWidth={1.85}
              className={`w-5 h-5 fill-current ${textPrimary}`}
            />
          ) : (
            <Play
              strokeWidth={1.85}
              className={`w-5 h-5 fill-current ${textPrimary}`}
            />
          )}
        </button>

        <button
          type="button"
          disabled={!hasActiveSession}
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          aria-label="Next track"
          className={`transition-opacity ${
            hasActiveSession
              ? `cursor-pointer ${controlCls}`
              : 'opacity-25 cursor-not-allowed text-white/40'
          }`}
        >
          <SkipForward strokeWidth={1.85} className="w-4 h-4" />
        </button>
      </div>
    </>
  );

  return (
    <div
      className="relative w-full min-w-0 flex flex-col justify-between"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Status Header Row: Small Green Battery Ring | Date & Time | Lyrics Toggle + White Waveform */}
      <div className="flex items-center justify-between mb-2.5">
        <CircularBatteryRing
          percent={batteryPercent}
          hasBattery={hasBattery}
          isCharging={isCharging}
          size={15}
          strokeWidth={2}
          trackColor={
            isLightSurface ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.16)'
          }
        />

        <span
          className={`text-[10.5px] font-medium tabular-nums tracking-tight ${
            isLightSurface ? 'text-slate-600' : 'text-white/75'
          }`}
        >
          {formatStatusDateTime(now)}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLyrics();
            }}
            aria-label={showLyrics ? 'Tutup Split Lirik' : 'Buka Split Lirik'}
            title={showLyrics ? 'Tutup lirik' : 'Tampilkan lirik'}
            className={`transition-colors cursor-pointer ${
              showLyrics
                ? ''
                : isLightSurface
                  ? 'text-slate-400 hover:text-slate-800'
                  : 'text-white/35 hover:text-white/90'
            }`}
            style={showLyrics ? { color: accentColor } : undefined}
          >
            <Mic2 strokeWidth={1.8} className="w-3.5 h-3.5" />
          </button>

          <AudioWaveformBars
            isPlaying={isPlaying}
            isMuted={isMuted}
            color={waveformColor}
            height={11}
            barWidth={1.8}
            gap={1.8}
          />
        </div>
      </div>

      {/* Content Body: Default Clean Player OR Split 2-Column Lyrics View */}
      {!showLyrics ? (
        <div className="flex flex-col gap-2.5">
          {/* Album Art Thumbnail + Bold White Title + Muted Artist */}
          <div className="flex items-center gap-3 min-w-0">
            {validAlbumArt ? (
              <img
                src={validAlbumArt}
                alt={title || 'Album Cover'}
                onError={() => setImgError(true)}
                className="w-12 h-12 rounded-xl object-cover shrink-0 shadow-md border border-white/10"
              />
            ) : (
              <div
                className={`w-12 h-12 rounded-xl shrink-0 flex items-center justify-center border ${
                  isLightSurface
                    ? 'bg-slate-900/5 border-slate-900/10'
                    : 'bg-white/[0.06] border-white/10'
                }`}
              >
                <Disc3
                  strokeWidth={1.6}
                  className={`w-5 h-5 ${textSecondary}`}
                />
              </div>
            )}

            <div className="min-w-0 flex-1 leading-snug">
              <p
                className={`text-[13.5px] font-semibold truncate ${
                  hasActiveSession ? textPrimary : textSecondary
                }`}
                title={hasActiveSession ? title : 'Tidak ada media aktif'}
              >
                {hasActiveSession
                  ? title || 'Windows Media'
                  : 'Tidak ada media aktif'}
              </p>
              <p className={`text-[11.5px] truncate mt-0.5 ${textSecondary}`}>
                {hasActiveSession
                  ? artist || sourceApp || 'Windows Media'
                  : 'Putar Spotify, YouTube, atau player lain'}
              </p>
            </div>
          </div>

          {renderPlayerControls(false)}
        </div>
      ) : (
        /* Split Lyrics 2-Column Layout */
        <div className="grid grid-cols-[1fr_1.05fr] gap-4 items-center min-w-0">
          {/* Left Column: Art, Track Info, Progress Bar, 3 Controls */}
          <div className="flex flex-col gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {validAlbumArt ? (
                <img
                  src={validAlbumArt}
                  alt={title || 'Album Cover'}
                  onError={() => setImgError(true)}
                  className="w-11 h-11 rounded-xl object-cover shrink-0 shadow-md border border-white/10"
                />
              ) : (
                <div
                  className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center border ${
                    isLightSurface
                      ? 'bg-slate-900/5 border-slate-900/10'
                      : 'bg-white/[0.06] border-white/10'
                  }`}
                >
                  <Disc3
                    strokeWidth={1.6}
                    className={`w-4.5 h-4.5 ${textSecondary}`}
                  />
                </div>
              )}

              <div className="min-w-0 flex-1 leading-tight">
                <p
                  className={`text-[12.5px] font-semibold truncate ${
                    hasActiveSession ? textPrimary : textSecondary
                  }`}
                  title={hasActiveSession ? title : 'Tidak ada media aktif'}
                >
                  {hasActiveSession
                    ? title || 'Windows Media'
                    : 'Tidak ada media aktif'}
                </p>
                <p className={`text-[10.5px] truncate mt-0.5 ${textSecondary}`}>
                  {hasActiveSession
                    ? artist || sourceApp || 'Windows Media'
                    : 'Belum ada lagu'}
                </p>
              </div>
            </div>

            {renderPlayerControls(true)}
          </div>

          {/* Right Column: Borderless LRCLIB Synced Lyrics */}
          <div
            style={lyricsFadeMask}
            className="h-[112px] min-w-0 flex items-center justify-center overflow-hidden"
          >
            {!hasActiveSession ? (
              <p className={`text-[11px] text-center ${textMuted}`}>
                Putar lagu untuk melihat lirik
              </p>
            ) : isLyricsLoading ? (
              <p className={`text-[11px] animate-pulse ${textSecondary}`}>
                Mencari lirik...
              </p>
            ) : lyricsMode === 'synced' && syncedLines.length > 0 ? (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={centerIdx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="w-full flex flex-col justify-center gap-1 text-left px-1"
                >
                  {visibleSyncedOffsets.map((offset) => {
                    const idx = centerIdx + offset;
                    const line =
                      idx >= 0 && idx < syncedLines.length
                        ? syncedLines[idx]
                        : null;
                    const isCurrent = offset === 0;
                    const opacityCls = isCurrent
                      ? textPrimary
                      : Math.abs(offset) === 1
                        ? isLightSurface
                          ? 'text-slate-900/40'
                          : 'text-white/35'
                        : isLightSurface
                          ? 'text-slate-900/20'
                          : 'text-white/18';

                    return (
                      <p
                        key={offset}
                        className={`truncate leading-tight transition-colors ${
                          isCurrent
                            ? 'text-[12px] font-semibold'
                            : 'text-[10.5px] font-normal'
                        } ${opacityCls}`}
                        title={line?.text}
                      >
                        {line ? line.text : '\u00A0'}
                      </p>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            ) : lyricsMode === 'plain' && plainLines.length > 0 ? (
              <div className="dragonland-scroll w-full h-full overflow-y-auto py-1 space-y-1 text-left px-1">
                {plainLines.map((line, i) => (
                  <p
                    key={i}
                    className={`text-[10.5px] leading-snug ${
                      isLightSurface ? 'text-slate-900/55' : 'text-white/45'
                    }`}
                  >
                    {line}
                  </p>
                ))}
              </div>
            ) : (
              <p className={`text-[11px] text-center ${textMuted}`}>
                Lirik tidak tersedia
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
