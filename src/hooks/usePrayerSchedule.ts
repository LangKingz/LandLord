import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDateKey } from './useAgendaReminders';
import { NextPrayerInfo, PrayerEntry } from '../types/dragonland';

const PRAYER_CACHE_KEY = 'dragonland_prayer_cache_v1';

interface CachedPrayerData {
  dateKey: string;
  city: string;
  timings: PrayerEntry[];
}

function parseHm(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const m = raw.match(/\d{2}:\d{2}/);
  return m ? m[0] : '';
}

function formatCountdownMinutes(mins: number): string {
  if (mins <= 0) return '< 1m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}j ${m}m` : `${h}j`;
}

function loadPrayerCache(dateKey: string, city: string): PrayerEntry[] | null {
  try {
    const raw = window.localStorage.getItem(PRAYER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPrayerData>;
    if (
      parsed.dateKey !== dateKey ||
      typeof parsed.city !== 'string' ||
      parsed.city.trim().toLowerCase() !== city.trim().toLowerCase() ||
      !Array.isArray(parsed.timings) ||
      parsed.timings.length < 5
    ) {
      return null;
    }
    return parsed.timings.filter(
      (t): t is PrayerEntry =>
        Boolean(t) && typeof t.name === 'string' && typeof t.time === 'string'
    );
  } catch {
    return null;
  }
}

function savePrayerCache(dateKey: string, city: string, timings: PrayerEntry[]) {
  try {
    const payload: CachedPrayerData = { dateKey, city, timings };
    window.localStorage.setItem(PRAYER_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function usePrayerSchedule(enabled: boolean, city: string, now: Date) {
  const cleanCity = city.trim() || 'Pontianak';
  const todayKey = formatDateKey(now);

  const [timings, setTimings] = useState<PrayerEntry[]>(
    () => (enabled ? loadPrayerCache(todayKey, cleanCity) ?? [] : [])
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeAdzan, setActiveAdzan] = useState<PrayerEntry | null>(null);

  const triggeredAdzanRef = useRef<string>('');
  const adzanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setTimings([]);
      setError(null);
      setIsLoading(false);
      setActiveAdzan(null);
      return;
    }

    const cached = loadPrayerCache(todayKey, cleanCity);
    if (cached && cached.length >= 5) {
      setTimings(cached);
      setError(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    const url = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(
      cleanCity
    )}&country=Indonesia&method=20`;

    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(
        (json: {
          code?: number;
          data?: { timings?: Record<string, string> };
        }) => {
          const raw = json?.data?.timings;
          if (!raw) throw new Error('Jadwal tidak ditemukan');

          const mapped: PrayerEntry[] = [
            { name: 'Subuh', time: parseHm(raw.Fajr) },
            { name: 'Dzuhur', time: parseHm(raw.Dhuhr) },
            { name: 'Ashar', time: parseHm(raw.Asr) },
            { name: 'Maghrib', time: parseHm(raw.Maghrib) },
            { name: 'Isya', time: parseHm(raw.Isha) },
          ].filter((entry) => entry.time.length === 5);

          if (mapped.length < 5) {
            throw new Error('Format jadwal tidak lengkap');
          }

          savePrayerCache(todayKey, cleanCity, mapped);
          setTimings(mapped);
          setError(null);
        }
      )
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat jadwal';
        setError(
          msg.includes('404') || msg.includes('400')
            ? `Kota "${cleanCity}" tidak ditemukan`
            : 'Gagal memuat jadwal sholat'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [enabled, cleanCity, todayKey]);

  const nextPrayer = useMemo<NextPrayerInfo | null>(() => {
    if (!enabled || timings.length === 0) return null;

    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    for (const p of timings) {
      const [hStr, mStr] = p.time.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
      const targetMin = h * 60 + m;
      if (targetMin > nowMinutes) {
        const diff = targetMin - nowMinutes;
        return {
          name: p.name,
          time: p.time,
          remainingMinutes: diff,
          countdownLabel: formatCountdownMinutes(diff),
          isTomorrow: false,
        };
      }
    }

    const first = timings[0];
    const [fhStr, fmStr] = first.time.split(':');
    const fh = Number(fhStr);
    const fm = Number(fmStr);
    if (!Number.isFinite(fh) || !Number.isFinite(fm)) return null;
    const diffTomorrow = 24 * 60 - nowMinutes + (fh * 60 + fm);
    return {
      name: first.name,
      time: first.time,
      remainingMinutes: diffTomorrow,
      countdownLabel: formatCountdownMinutes(diffTomorrow),
      isTomorrow: true,
    };
  }, [enabled, timings, now]);

  // Trigger soft notification when current HH:MM arrives at a daily prayer time
  useEffect(() => {
    if (!enabled || timings.length === 0) return;

    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const nowHm = `${hh}:${mm}`;

    const matched = timings.find((p) => p.time === nowHm);
    if (!matched) return;

    const triggerKey = `${todayKey}-${matched.name}`;
    if (triggeredAdzanRef.current === triggerKey) return;
    triggeredAdzanRef.current = triggerKey;

    setActiveAdzan(matched);
    if (adzanTimerRef.current !== null) {
      window.clearTimeout(adzanTimerRef.current);
    }
    adzanTimerRef.current = window.setTimeout(() => {
      setActiveAdzan(null);
      adzanTimerRef.current = null;
    }, 180000);
  }, [enabled, timings, now, todayKey]);

  useEffect(() => {
    return () => {
      if (adzanTimerRef.current !== null) {
        window.clearTimeout(adzanTimerRef.current);
      }
    };
  }, []);

  const dismissAdzan = useCallback(() => {
    if (adzanTimerRef.current !== null) {
      window.clearTimeout(adzanTimerRef.current);
      adzanTimerRef.current = null;
    }
    setActiveAdzan(null);
  }, []);

  return {
    city: cleanCity,
    timings,
    nextPrayer,
    activeAdzan,
    isLoading,
    error,
    dismissAdzan,
  };
}
