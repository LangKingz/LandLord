import React, { useEffect, useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { SystemStatsPayload } from '../types/dragonland';

const SCRATCHPAD_STORAGE_KEY = 'dragonland_scratchpad_v1';

function loadScratchpad(): string {
  try {
    return window.localStorage.getItem(SCRATCHPAD_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

interface SystemSectionProps {
  accentColor: string;
  isLightSurface: boolean;
}

export const SystemSection: React.FC<SystemSectionProps> = ({
  accentColor,
  isLightSurface,
}) => {
  const [stats, setStats] = useState<SystemStatsPayload>({
    cpuPercent: 0,
    ramUsedGb: 0,
    ramTotalGb: 16,
    ramPercent: 0,
    timestamp: Date.now(),
  });
  const [note, setNote] = useState<string>(loadScratchpad);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    if (window.dragonland) {
      void window.dragonland.getSystemStats().then(setStats);
      unsubscribe = window.dragonland.onSystemStats(setStats);
    }

    return () => {
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SCRATCHPAD_STORAGE_KEY, note);
    } catch {
      // Ignore storage errors
    }
  }, [note]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(note);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-500';
  const barTrackBg = isLightSurface ? 'bg-slate-900/12' : 'bg-white/10';
  const textareaCls = isLightSurface
    ? 'bg-slate-900/5 text-slate-900 placeholder:text-slate-400'
    : 'bg-white/[0.04] text-white placeholder:text-white/30';

  return (
    <div
      className="flex flex-col justify-between gap-3 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top: Clean CPU & RAM Summary (No dense sparklines or nested boxes) */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className={`text-[10.5px] font-medium ${textSecondary}`}>
              CPU
            </span>
            <span className={`text-[11px] font-semibold tabular-nums ${textPrimary}`}>
              {stats.cpuPercent}%
            </span>
          </div>
          <div className={`h-[3px] rounded-full overflow-hidden ${barTrackBg}`}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${stats.cpuPercent}%`, backgroundColor: accentColor }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className={`text-[10.5px] font-medium ${textSecondary}`}>
              RAM
            </span>
            <span className={`text-[11px] font-semibold tabular-nums ${textPrimary}`}>
              {stats.ramUsedGb}/{stats.ramTotalGb} GB
            </span>
          </div>
          <div className={`h-[3px] rounded-full overflow-hidden ${barTrackBg}`}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${stats.ramPercent}%`, backgroundColor: accentColor }}
            />
          </div>
        </div>
      </div>

      {/* Bottom: Minimal Quick Scratchpad */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className={`text-[10.5px] font-medium ${textSecondary}`}>
            Catatan Kilat
          </span>

          <div className="flex items-center gap-2">
            {note.length > 0 && (
              <button
                type="button"
                onClick={() => setNote('')}
                title="Hapus catatan"
                aria-label="Clear notes"
                className={`opacity-50 hover:opacity-100 hover:text-rose-400 cursor-pointer ${textSecondary}`}
              >
                <Trash2 strokeWidth={1.75} className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 text-[10px] font-medium cursor-pointer transition-opacity hover:opacity-80"
              style={{ color: accentColor }}
            >
              {copied ? (
                <>
                  <Check strokeWidth={1.75} className="w-3 h-3" />
                  Disalin
                </>
              ) : (
                <>
                  <Copy strokeWidth={1.75} className="w-3 h-3" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Tulis snippet, link, atau catatan..."
          className={`dragonland-scroll w-full resize-none rounded-xl px-2.5 py-2 text-[11px] leading-relaxed outline-none ${textareaCls}`}
        />
      </div>
    </div>
  );
};
