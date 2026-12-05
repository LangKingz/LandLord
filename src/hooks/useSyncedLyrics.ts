import { useEffect, useMemo, useState } from 'react';
import { CachedLyrics, LyricLine, LyricsMode } from '../types/dragonland';

const LYRICS_CACHE_KEY = 'dragonland_lyrics_cache_v1';
const MAX_CACHE_ENTRIES = 40;
const MAX_MEMORY_LYRICS_ENTRIES = 3;

const memoryCache = new Map<string, CachedLyrics>();

function setBoundedMemoryCache(key: string, value: CachedLyrics) {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }
  while (memoryCache.size >= MAX_MEMORY_LYRICS_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, value);
}

function loadLocalCache(): Record<string, CachedLyrics> {
  try {
    const raw = window.localStorage.getItem(LYRICS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveToCache(key: string, value: CachedLyrics) {
  setBoundedMemoryCache(key, value);
  try {
    const current = loadLocalCache();
    current[key] = value;

    const entries = Object.entries(current).sort(
      (a, b) => (b[1]?.fetchedAt ?? 0) - (a[1]?.fetchedAt ?? 0)
    );
    const trimmed = Object.fromEntries(entries.slice(0, MAX_CACHE_ENTRIES));
    window.localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function getFromCache(key: string): CachedLyrics | null {
  const mem = memoryCache.get(key);
  if (mem) return mem;

  const local = loadLocalCache()[key];
  if (local) {
    setBoundedMemoryCache(key, local);
    return local;
  }
  return null;
}

/**
 * Parses standard LRC format `[mm:ss.xx] text` (including multi-tag lines).
 */
export function parseSyncedLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of raw.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(tagRegex)];
    if (matches.length === 0) continue;

    const text = rawLine.replace(tagRegex, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const minutes = Number(m[1]);
      const seconds = Number(m[2]);
      const fracStr = m[3] ?? '0';
      const frac =
        fracStr.length === 3
          ? Number(fracStr) / 1000
          : fracStr.length === 2
            ? Number(fracStr) / 100
            : Number(fracStr) / 10;

      const time = minutes * 60 + seconds + frac;
      if (Number.isFinite(time)) {
        lines.push({ time, text });
      }
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

/**
 * Sanitizes noisy YouTube/Browser suffixes such as "(Official Video)",
 * "(Official Audio)", "(Lyrics)", "[HD]", "[4K]", or " - YouTube".
 */
export function sanitizeMediaMetadata(rawTitle: string, rawArtist: string) {
  let title = rawTitle
    .replace(/\s*[-–—|]\s*YouTube(\s*Music)?$/i, '')
    .replace(
      /\((?:official|lyric|lyrics|audio|music|video|visualizer|hd|4k|mv|remastered)[^)]*\)/gi,
      ''
    )
    .replace(
      /\[(?:official|lyric|lyrics|audio|music|video|visualizer|hd|4k|mv|remastered)[^\]]*\]/gi,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .trim();

  let artist = rawArtist
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s*[-–—|]\s*YouTube$/i, '')
    .trim();

  // Extract "Artist - Track" when browser title combines both
  const dashSplit = title.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const [maybeArtist, ...rest] = dashSplit;
    if (!artist || title.toLowerCase().includes(artist.toLowerCase())) {
      if (!artist) artist = maybeArtist.trim();
      title = rest.join(' - ').trim();
    }
  }

  return { title, artist };
}

interface LrcLibResponse {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

function buildResultFromResponse(data: LrcLibResponse | null): CachedLyrics {
  if (!data) {
    return { mode: 'none', synced: [], plain: [], fetchedAt: Date.now() };
  }

  if (typeof data.syncedLyrics === 'string' && data.syncedLyrics.trim()) {
    const synced = parseSyncedLrc(data.syncedLyrics);
    if (synced.length > 0) {
      return {
        mode: 'synced',
        synced,
        plain: [],
        fetchedAt: Date.now(),
      };
    }
  }

  if (typeof data.plainLyrics === 'string' && data.plainLyrics.trim()) {
    const plain = data.plainLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (plain.length > 0) {
      return {
        mode: 'plain',
        synced: [],
        plain,
        fetchedAt: Date.now(),
      };
    }
  }

  return { mode: 'none', synced: [], plain: [], fetchedAt: Date.now() };
}

async function fetchLrcLib(
  rawTitle: string,
  rawArtist: string,
  signal: AbortSignal
): Promise<CachedLyrics> {
  const tryExact = async (t: string, a: string): Promise<LrcLibResponse | null> => {
    if (!t) return null;
    const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(
      a
    )}&track_name=${encodeURIComponent(t)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return (await res.json()) as LrcLibResponse;
  };

  // 1. Sanitize browser/YouTube noise before querying LRCLIB
  const cleaned = sanitizeMediaMetadata(rawTitle, rawArtist);
  let raw = await tryExact(cleaned.title, cleaned.artist);
  if (raw && (raw.syncedLyrics || raw.plainLyrics)) {
    return buildResultFromResponse(raw);
  }

  // 2. Retry with raw title/artist if sanitization altered too much
  if (cleaned.title !== rawTitle || cleaned.artist !== rawArtist) {
    raw = await tryExact(rawTitle, rawArtist);
    if (raw && (raw.syncedLyrics || raw.plainLyrics)) {
      return buildResultFromResponse(raw);
    }
  }

  // 3. Handle "Artist - Track" when browser uploader name differs from artist
  const dashSplit = cleaned.title.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const parsedArtist = dashSplit[0].trim();
    const parsedTitle = dashSplit.slice(1).join(' - ').trim();
    raw = await tryExact(parsedTitle, parsedArtist);
    if (raw && (raw.syncedLyrics || raw.plainLyrics)) {
      return buildResultFromResponse(raw);
    }
  }

  // 4. Search endpoint fallback
  const query =
    dashSplit.length >= 2
      ? dashSplit.join(' ')
      : [cleaned.artist, cleaned.title].filter(Boolean).join(' ');

  if (query) {
    const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
    const searchRes = await fetch(searchUrl, { signal });
    if (searchRes.ok) {
      const list = (await searchRes.json()) as LrcLibResponse[];
      if (Array.isArray(list) && list.length > 0) {
        const best =
          list.find((item) => Boolean(item.syncedLyrics)) ??
          list.find((item) => Boolean(item.plainLyrics)) ??
          null;
        return buildResultFromResponse(best);
      }
    }
  }

  return buildResultFromResponse(null);
}

export function useSyncedLyrics(
  title: string,
  artist: string,
  positionSec: number,
  enabled = true
) {
  const [lyrics, setLyrics] = useState<CachedLyrics>({
    mode: 'none',
    synced: [],
    plain: [],
    fetchedAt: 0,
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const cleaned = sanitizeMediaMetadata(title, artist);
    if (!cleaned.title) {
      setLyrics((prev) =>
        prev.mode === 'none' && prev.synced.length === 0 && prev.plain.length === 0
          ? prev
          : { mode: 'none', synced: [], plain: [], fetchedAt: 0 }
      );
      setIsLoading(false);
      return;
    }

    if (!enabled) {
      setIsLoading(false);
      return;
    }

    const cacheKey = `${cleaned.artist.toLowerCase()}::${cleaned.title.toLowerCase()}`;
    const cached = getFromCache(cacheKey);
    if (cached) {
      setLyrics(cached);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    fetchLrcLib(title.trim(), artist.trim(), controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        saveToCache(cacheKey, result);
        setLyrics(result);
        setIsLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setLyrics({ mode: 'none', synced: [], plain: [], fetchedAt: Date.now() });
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [title, artist, enabled]);

  const activeIndex = useMemo(() => {
    if (!enabled || lyrics.mode !== 'synced' || lyrics.synced.length === 0) return -1;
    const t = positionSec + 0.18;
    let found = -1;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (lyrics.synced[i].time <= t) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [enabled, lyrics, positionSec]);

  const activeLyricText = useMemo(() => {
    if (!enabled || lyrics.mode !== 'synced' || lyrics.synced.length === 0) return '';
    if (activeIndex < 0) return lyrics.synced[0]?.text ?? '';
    return lyrics.synced[activeIndex]?.text ?? '';
  }, [enabled, lyrics, activeIndex]);

  const mode: LyricsMode = lyrics.mode;

  return {
    mode,
    syncedLines: lyrics.synced,
    plainLines: lyrics.plain,
    activeIndex,
    activeLyricText,
    isLoading,
  };
}
