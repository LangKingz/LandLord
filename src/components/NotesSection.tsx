import React, { useEffect, useState } from 'react';
import { StickyNote } from 'lucide-react';

const SCRATCHPAD_STORAGE_KEY = 'dragonland_scratchpad_v1';

function loadScratchpad(): string {
  try {
    return window.localStorage.getItem(SCRATCHPAD_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

interface NotesSectionProps {
  accentColor: string;
  isLightSurface: boolean;
}

export const NotesSection: React.FC<NotesSectionProps> = ({
  accentColor,
  isLightSurface,
}) => {
  const [text, setText] = useState<string>(loadScratchpad);

  useEffect(() => {
    try {
      window.localStorage.setItem(SCRATCHPAD_STORAGE_KEY, text);
    } catch {
      // Ignore storage quota issues
    }
  }, [text]);

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-500' : 'text-zinc-500';

  return (
    <div
      className="flex flex-col justify-between gap-1.5 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ketik catatan cepat di sini... Tersimpan otomatis."
        spellCheck={false}
        aria-label="Quick Scratchpad"
        className={`w-full h-[126px] resize-none rounded-xl border px-3 py-2.5 text-[11.5px] leading-relaxed outline-none dragonland-scroll transition-colors ${
          isLightSurface
            ? `bg-slate-900/[0.03] border-slate-900/10 focus:border-slate-900/25 placeholder:text-slate-400 ${textPrimary}`
            : `bg-white/[0.03] border-white/[0.08] focus:border-white/20 placeholder:text-zinc-500 ${textPrimary}`
        }`}
      />

      <div className="flex items-center justify-between px-0.5 text-[9.5px]">
        <span className={`inline-flex items-center gap-1 ${textSecondary}`}>
          <StickyNote
            strokeWidth={1.75}
            className="w-3 h-3"
            style={{ color: accentColor }}
          />
          Tersimpan otomatis
        </span>
        <div className="flex items-center gap-2">
          <span className={`tabular-nums ${textSecondary}`}>
            {text.length} karakter
          </span>
          {text.length > 0 && (
            <button
              type="button"
              onClick={() => setText('')}
              className={`hover:text-rose-400 cursor-pointer transition-colors ${textSecondary}`}
            >
              Bersihkan
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
