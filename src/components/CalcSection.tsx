import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calculator, Check, Copy, X } from 'lucide-react';
import {
  evaluateSmartCalc,
  FALLBACK_USD_RATES,
} from '../utils/smartCalc';

const FX_CACHE_KEY = 'landlord_fx_rates_v1';
const FX_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (fetch at most once/day)

interface CachedFxRates {
  fetchedAt: number;
  rates: Record<string, number>;
}

function loadCachedFxRates(): CachedFxRates | null {
  try {
    const raw = window.localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedFxRates>;
    if (
      typeof parsed.fetchedAt === 'number' &&
      parsed.rates &&
      typeof parsed.rates === 'object' &&
      typeof parsed.rates.IDR === 'number'
    ) {
      return {
        fetchedAt: parsed.fetchedAt,
        rates: parsed.rates,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedFxRates(rates: Record<string, number>) {
  try {
    const payload: CachedFxRates = {
      fetchedAt: Date.now(),
      rates,
    };
    window.localStorage.setItem(FX_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
}

const QUICK_EXAMPLES = [
  '(150000 * 3) - 15%',
  '24px to rem',
  '25 USD to IDR',
];

interface CalcSectionProps {
  accentColor: string;
  isLightSurface: boolean;
}

export const CalcSection: React.FC<CalcSectionProps> = ({
  accentColor,
  isLightSurface,
}) => {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [fxRates, setFxRates] = useState<Record<string, number>>(() => {
    const cached = loadCachedFxRates();
    return cached?.rates ?? FALLBACK_USD_RATES;
  });
  const [fxSource, setFxSource] = useState<'live' | 'cached' | 'offline'>(() =>
    loadCachedFxRates() ? 'cached' : 'offline'
  );

  const copyTimerRef = useRef<number | null>(null);

  // Fetch free exchange rates at most once per 24h (only when CalcSection is mounted)
  useEffect(() => {
    const cached = loadCachedFxRates();
    if (cached && Date.now() - cached.fetchedAt < FX_CACHE_TTL_MS) {
      setFxRates(cached.rates);
      setFxSource('cached');
      return;
    }

    const controller = new AbortController();
    fetch('https://open.er-api.com/v6/latest/USD', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: { result?: string; rates?: Record<string, number> }) => {
        if (controller.signal.aborted) return;
        if (json?.rates && typeof json.rates.IDR === 'number') {
          saveCachedFxRates(json.rates);
          setFxRates(json.rates);
          setFxSource('live');
        }
      })
      .catch(() => {
        // Keep cached or built-in fallback rates silently
      });

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const screenDims = useMemo(() => {
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round((window.screen?.width || 1920) * dpr);
    const height = Math.round((window.screen?.height || 1080) * dpr);
    return {
      width: width >= 640 ? width : 1920,
      height: height >= 480 ? height : 1080,
    };
  }, []);

  const calcResult = useMemo(
    () => evaluateSmartCalc(query, fxRates, screenDims),
    [query, fxRates, screenDims]
  );

  const handleCopyResult = async () => {
    if (!calcResult) return;
    if (window.dragonland) {
      await window.dragonland.copyToClipboard(calcResult.copyValue);
    } else {
      await navigator.clipboard?.writeText(calcResult.copyValue);
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1350);
  };

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';
  const boxCls = isLightSurface
    ? 'border-slate-900/12 bg-slate-900/[0.03]'
    : 'border-white/[0.08] bg-white/[0.03]';
  const chipCls = isLightSurface
    ? 'border-slate-900/10 bg-slate-900/[0.04] hover:bg-slate-900/[0.08] text-slate-600'
    : 'border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200';

  const kindLabel =
    calcResult?.kind === 'currency'
      ? `Currency · ${fxSource === 'offline' ? 'Offline' : 'Live'}`
      : calcResult?.kind === 'unit'
        ? 'Unit Converter'
        : 'Math';

  return (
    <div
      className="flex flex-col justify-between gap-2.5 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Minimalist Single-Line Expression Input */}
      <div
        className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${boxCls}`}
      >
        <Calculator
          strokeWidth={1.75}
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: accentColor }}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && calcResult) {
              e.preventDefault();
              void handleCopyResult();
            } else if (e.key === 'Escape') {
              setQuery('');
            }
          }}
          placeholder="Hitung (150000*3)-15%, 24px to rem, 25 USD to IDR..."
          aria-label="Quick Calculator and Converter"
          spellCheck={false}
          autoFocus
          className={`flex-1 min-w-0 bg-transparent text-[11.5px] font-mono outline-none ${textPrimary} ${
            isLightSurface
              ? 'placeholder:text-slate-400'
              : 'placeholder:text-zinc-500'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear expression"
            className={`p-0.5 rounded-md cursor-pointer transition-colors ${textSecondary} hover:text-rose-400`}
          >
            <X strokeWidth={2} className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Live Output Panel OR Quick Discovery Examples */}
      {calcResult ? (
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${boxCls}`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span
                className="px-1.5 py-0.5 rounded text-[8.5px] font-semibold uppercase tracking-wide"
                style={{
                  backgroundColor: `${accentColor}22`,
                  color: accentColor,
                }}
              >
                {kindLabel}
              </span>
              <span className={`text-[9.5px] truncate ${textSecondary}`}>
                {calcResult.detail}
              </span>
            </div>
            <p
              className={`text-[22px] font-semibold tabular-nums tracking-tight truncate leading-tight ${textPrimary}`}
              title={calcResult.display}
            >
              {calcResult.display}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyResult()}
            className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[10.5px] font-medium cursor-pointer transition-all ${
              isLightSurface
                ? 'border-slate-900/12 bg-slate-900/[0.04] hover:bg-slate-900/[0.08] text-slate-800'
                : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-white'
            }`}
            style={
              copied
                ? {
                    borderColor: accentColor,
                    backgroundColor: `${accentColor}24`,
                    color: accentColor,
                  }
                : undefined
            }
          >
            <AnimatePresence mode="wait" initial={false}>
              {copied ? (
                <motion.span
                  key="copied"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.14 }}
                  className="inline-flex items-center gap-1"
                >
                  <Check strokeWidth={2.4} className="w-3.5 h-3.5" />
                  Disalin
                </motion.span>
              ) : (
                <motion.span
                  key="copy"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.12 }}
                  className="inline-flex items-center gap-1"
                >
                  <Copy strokeWidth={1.75} className="w-3.5 h-3.5" />
                  Copy
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      ) : (
        <div
          className={`rounded-xl border border-dashed px-3 py-2.5 flex flex-col justify-between gap-2 ${
            isLightSurface
              ? 'border-slate-900/12 bg-slate-900/[0.02]'
              : 'border-white/10 bg-white/[0.015]'
          }`}
        >
          <p className={`text-[10px] ${textSecondary}`}>
            {query.trim()
              ? 'Ketik ekspresi valid, misal + - * / %, px to rem, atau USD to IDR'
              : 'Coba salah satu rumus cepat:'}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_EXAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setQuery(sample)}
                className={`px-2 py-1 rounded-lg border text-[9.5px] font-mono cursor-pointer transition-colors ${chipCls}`}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Compact Footer Hint */}
      <div className="flex items-center justify-between px-0.5 text-[9px]">
        <span className={textSecondary}>
          Math · Persen · CSS (px/rem/vw/vh) · Kurs Harian
        </span>
        <span className={`tabular-nums ${textSecondary}`}>
          Enter = Salin
        </span>
      </div>
    </div>
  );
};
