import { useCallback, useEffect, useMemo, useState } from 'react';
import { AgendaItem } from '../types/dragonland';

const AGENDA_STORAGE_KEY = 'dragonland_agenda_v1';

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadAgenda(): AgendaItem[] {
  try {
    const raw = window.localStorage.getItem(AGENDA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AgendaItem =>
        item &&
        typeof item.id === 'string' &&
        typeof item.dateKey === 'string' &&
        typeof item.time === 'string' &&
        typeof item.title === 'string'
    );
  } catch {
    return [];
  }
}

export function useAgendaReminders(now: Date) {
  const [items, setItems] = useState<AgendaItem[]>(loadAgenda);

  useEffect(() => {
    try {
      window.localStorage.setItem(AGENDA_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage errors
    }
  }, [items]);

  const addAgenda = useCallback(
    (dateKey: string, time: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const cleanTime = /^\d{2}:\d{2}$/.test(time) ? time : '09:00';
      setItems((prev) =>
        [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            dateKey,
            time: cleanTime,
            title: trimmed,
            done: false,
          },
        ].sort((a, b) => a.time.localeCompare(b.time))
      );
    },
    []
  );

  const toggleAgenda = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    );
  }, []);

  const deleteAgenda = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Detect any uncompleted agenda today within [-15 min, +120 min]
  const hasUpcomingAgenda = useMemo(() => {
    const todayKey = formatDateKey(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    return items.some((item) => {
      if (item.done || item.dateKey !== todayKey) return false;
      const [hStr, mStr] = item.time.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      if (!Number.isFinite(h) || !Number.isFinite(m)) return false;
      const itemMinutes = h * 60 + m;
      const diff = itemMinutes - nowMinutes;
      return diff >= -15 && diff <= 120;
    });
  }, [items, now]);

  const nextAgenda = useMemo(() => {
    const todayKey = formatDateKey(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    let best: {
      title: string;
      time: string;
      remainingMinutes: number;
      countdownLabel: string;
    } | null = null;

    for (const item of items) {
      if (item.done || item.dateKey !== todayKey) continue;
      const [hStr, mStr] = item.time.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
      const diff = h * 60 + m - nowMinutes;
      if (diff < -5) continue;
      if (!best || diff < best.remainingMinutes) {
        const countdownLabel =
          diff <= 0
            ? 'Sekarang'
            : diff >= 60
              ? `${Math.floor(diff / 60)}j ${diff % 60}m`
              : `${diff}m`;
        best = {
          title: item.title,
          time: item.time,
          remainingMinutes: diff,
          countdownLabel,
        };
      }
    }

    return best;
  }, [items, now]);

  return {
    items,
    hasUpcomingAgenda,
    nextAgenda,
    addAgenda,
    toggleAgenda,
    deleteAgenda,
  };
}
