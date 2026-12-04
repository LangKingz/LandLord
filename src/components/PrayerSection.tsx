import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Square, Volume2 } from 'lucide-react';
import { NextPrayerInfo, PrayerEntry } from '../types/dragonland';

interface PrayerSectionProps {
  now: Date;
  city: string;
  timings: PrayerEntry[];
  nextPrayer: NextPrayerInfo | null;
  activeAdzan: PrayerEntry | null;
  isAdzanPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  accentColor: string;
  isLightSurface: boolean;
  onStopAdzan: () => void;
}

function toMinutes(hm: string | undefined, fallbackMin: number): number {
  if (!hm || !hm.includes(':')) return fallbackMin;
  const [h, m] = hm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallbackMin;
  return h * 60 + m;
}

function formatLongCountdown(mins: number): string {
  if (mins <= 0) return 'sebentar lagi';
  if (mins < 60) return `dalam ${mins} menit`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `dalam ${h} jam ${m} menit` : `dalam ${h} jam`;
}

export const PrayerSection: React.FC<PrayerSectionProps> = ({
  now,
  city,
  timings,
  nextPrayer,
  activeAdzan,
  isAdzanPlaying,
  isLoading,
  error,
  accentColor,
  isLightSurface,
  onStopAdzan,
}) => {
  const celestial = useMemo(() => {
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const fajr = timings.find((t) => t.name === 'Subuh')?.time;
    const maghrib = timings.find((t) => t.name === 'Maghrib')?.time;
    const fajrMin = toMinutes(fajr, 4 * 60 + 30);
    const maghribMin = toMinutes(maghrib, 18 * 60);

    const isDay = nowMin >= fajrMin && nowMin < maghribMin;
    let progress = 0.5;

    if (isDay) {
      progress = Math.max(
        0,
        Math.min(1, (nowMin - fajrMin) / Math.max(1, maghribMin - fajrMin))
      );
    } else {
      const nightDuration = 24 * 60 - maghribMin + fajrMin;
      const elapsed =
        nowMin >= maghribMin ? nowMin - maghribMin : 24 * 60 - maghribMin + nowMin;
      progress = Math.max(
        0,
        Math.min(1, elapsed / Math.max(1, nightDuration))
      );
    }

    // Quadratic Bezier sky curve: P0=(22, 54), P1=(140, 4), P2=(258, 54)
    const t = progress;
    const inv = 1 - t;
    const orbX = inv * inv * 22 + 2 * inv * t * 140 + t * t * 258;
    const orbY = inv * inv * 54 + 2 * inv * t * 4 + t * t * 54;

    return {
      isDay,
      progress,
      orbX: Number(orbX.toFixed(1)),
      orbY: Number(orbY.toFixed(1)),
    };
  }, [now, timings]);

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';

  const warmAccent = celestial.isDay ? '#FBBF24' : '#38BDF8';

  return (
    <div
      className="flex flex-col justify-between gap-2.5 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Celestial Sky Arc Card (Sun during Day / Crescent Moon & Stars at Night) */}
      <div
        className={`relative rounded-xl overflow-hidden px-3 pt-2 pb-1.5 border ${
          isLightSurface
            ? 'border-slate-900/10 bg-slate-900/[0.03]'
            : 'border-white/[0.07] bg-white/[0.025]'
        }`}
      >
        {/* Soft Day / Night Atmospheric Wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background: celestial.isDay
              ? 'radial-gradient(ellipse 80% 70% at 50% 100%, rgba(251, 191, 36, 0.24) 0%, rgba(251, 146, 60, 0.08) 55%, transparent 80%)'
              : 'radial-gradient(ellipse 80% 70% at 50% 100%, rgba(56, 189, 248, 0.20) 0%, rgba(139, 92, 246, 0.14) 55%, transparent 80%)',
          }}
        />

        <div className="relative z-10 flex items-center justify-between text-[9.5px] mb-0.5">
          <span className={`font-medium ${textSecondary}`}>
            {city} · Kemenag
          </span>
          <span
            className="font-medium"
            style={{ color: warmAccent }}
          >
            {celestial.isDay ? 'Siang · Matahari' : 'Malam · Bulan'}
          </span>
        </div>

        {/* SVG Horizon Sky Arc */}
        <svg
          viewBox="0 0 280 62"
          className="relative z-10 w-full h-[52px] overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="celestial-day-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.4" />
              <stop offset="50%" stopColor="#FBBF24" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#FB923C" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="celestial-night-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
              <stop offset="50%" stopColor="#8B5CF6" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0.4" />
            </linearGradient>
          </defs>

          {/* Twinkling Night Stars */}
          {!celestial.isDay &&
            [
              { x: 52, y: 16, d: 0 },
              { x: 102, y: 11, d: 0.7 },
              { x: 184, y: 13, d: 0.3 },
              { x: 228, y: 20, d: 1.1 },
            ].map((star, idx) => (
              <motion.circle
                key={idx}
                cx={star.x}
                cy={star.y}
                r={1.15}
                fill="#E0F2FE"
                animate={{ opacity: [0.25, 0.95, 0.25] }}
                transition={{
                  duration: 2.2,
                  repeat: Infinity,
                  delay: star.d,
                  ease: 'easeInOut',
                }}
              />
            ))}

          {/* Horizon baseline */}
          <line
            x1={16}
            y1={54}
            x2={264}
            y2={54}
            stroke={isLightSurface ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.1)'}
            strokeWidth={1}
          />

          {/* Track Sky Arc */}
          <path
            d="M 22 54 Q 140 4 258 54"
            fill="none"
            stroke={isLightSurface ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)'}
            strokeWidth={1.35}
            strokeDasharray="3 3"
          />

          {/* Lit Gradient Arc */}
          <path
            d="M 22 54 Q 140 4 258 54"
            fill="none"
            stroke={
              celestial.isDay
                ? 'url(#celestial-day-grad)'
                : 'url(#celestial-night-grad)'
            }
            strokeWidth={1.65}
            pathLength={1}
            strokeDasharray={`${celestial.progress} 1`}
          />

          {/* Animated Sun or Crescent Moon Orb */}
          <motion.g
            animate={{ x: celestial.orbX, y: celestial.orbY }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          >
            <circle
              r={10}
              fill={
                celestial.isDay
                  ? 'rgba(251, 191, 36, 0.25)'
                  : 'rgba(139, 92, 246, 0.28)'
              }
            />
            {celestial.isDay ? (
              <circle
                r={5.2}
                fill="#FBBF24"
                stroke="#FEF3C7"
                strokeWidth={0.9}
              />
            ) : (
              <path
                d="M -1.5 -5.2 A 5.4 5.4 0 1 0 5.0 2.6 A 4.2 4.2 0 1 1 -1.5 -5.2 Z"
                fill="#E0F2FE"
              />
            )}
          </motion.g>
        </svg>
      </div>

      {/* Next Prayer Highlight / Active Adzan Banner */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        {isLoading ? (
          <span className={`text-[11px] ${textSecondary}`}>
            Memuat jadwal sholat {city}...
          </span>
        ) : error ? (
          <span className="text-[11px] text-rose-400 truncate">{error}</span>
        ) : activeAdzan || isAdzanPlaying ? (
          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Volume2
                strokeWidth={1.9}
                className="w-3.5 h-3.5 shrink-0 animate-pulse"
                style={{ color: accentColor }}
              />
              <span className={`text-[11.5px] font-semibold truncate ${textPrimary}`}>
                {activeAdzan
                  ? `Waktu ${activeAdzan.name} telah tiba`
                  : 'Adzan sedang diputar'}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStopAdzan();
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/35 text-[10px] font-medium text-rose-300 hover:bg-rose-500/30 cursor-pointer shrink-0"
            >
              <Square strokeWidth={2} className="w-2.5 h-2.5 fill-current" />
              Hentikan
            </button>
          </div>
        ) : nextPrayer ? (
          <>
            <div className="min-w-0">
              <p className={`text-[13px] font-semibold tracking-tight ${textPrimary}`}>
                {nextPrayer.name}{' '}
                <span className="opacity-50 font-normal">•</span>{' '}
                <span className="tabular-nums">{nextPrayer.time}</span>
              </p>
            </div>
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-medium tabular-nums shrink-0"
              style={{
                backgroundColor: `${accentColor}1E`,
                color: accentColor,
              }}
            >
              {formatLongCountdown(nextPrayer.remainingMinutes)}
            </span>
          </>
        ) : (
          <span className={`text-[11px] ${textSecondary}`}>
            Jadwal tidak tersedia
          </span>
        )}
      </div>

      {/* 5 Daily Prayer Times Strip */}
      {timings.length > 0 && (
        <div
          className={`grid grid-cols-5 gap-1 pt-2 border-t text-center ${
            isLightSurface ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          {timings.map((p) => {
            const isNext =
              nextPrayer?.name === p.name && !nextPrayer.isTomorrow;
            return (
              <div
                key={p.name}
                className="py-1 px-0.5 rounded-lg transition-colors"
                style={
                  isNext
                    ? {
                        backgroundColor: `${accentColor}18`,
                      }
                    : undefined
                }
              >
                <span
                  className={`block text-[9px] ${
                    isNext ? 'font-semibold' : textSecondary
                  }`}
                  style={isNext ? { color: accentColor } : undefined}
                >
                  {p.name}
                </span>
                <span
                  className={`block text-[10.5px] font-medium tabular-nums mt-0.5 ${
                    isNext ? textPrimary : textSecondary
                  }`}
                >
                  {p.time}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
