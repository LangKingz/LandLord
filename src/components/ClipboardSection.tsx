import React, { useEffect, useRef, useState } from 'react';
import { Check, ClipboardList, FileText, Link2, Trash2 } from 'lucide-react';
import { ClipboardHistoryItem } from '../types/dragonland';

interface ClipboardSectionProps {
  items: ClipboardHistoryItem[];
  accentColor: string;
  isLightSurface: boolean;
  onCopyItem: (text: string) => void;
  onClearHistory: () => void;
}

export const ClipboardSection: React.FC<ClipboardSectionProps> = ({
  items,
  accentColor,
  isLightSurface,
  onCopyItem,
  onClearHistory,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = (item: ClipboardHistoryItem) => {
    onCopyItem(item.text);
    setCopiedId(item.id);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopiedId(null);
      timerRef.current = null;
    }, 1300);
  };

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';

  return (
    <div
      className="flex flex-col justify-between gap-2.5 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ClipboardList
            strokeWidth={1.75}
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: accentColor }}
          />
          <span className={`text-[11.5px] font-semibold truncate ${textPrimary}`}>
            Clipboard History
          </span>
          <span className={`text-[9.5px] tabular-nums ${textSecondary}`}>
            ({items.length}/8)
          </span>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[9.5px] font-medium cursor-pointer transition-colors ${
              isLightSurface
                ? 'border-slate-900/10 text-slate-600 hover:text-rose-600 hover:bg-rose-500/10'
                : 'border-white/10 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/15'
            }`}
          >
            <Trash2 strokeWidth={1.75} className="w-2.5 h-2.5" />
            Clear History
          </button>
        )}
      </div>

      {/* 1-Row Compact List (max 8 items) */}
      {items.length === 0 ? (
        <div
          className={`h-[126px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 px-4 text-center ${
            isLightSurface
              ? 'border-slate-900/15 bg-slate-900/[0.02]'
              : 'border-white/10 bg-white/[0.02]'
          }`}
        >
          <p className={`text-[11px] font-medium ${textPrimary}`}>
            Riwayat clipboard kosong
          </p>
          <p className={`text-[9.5px] ${textSecondary}`}>
            Salin teks atau tautan di aplikasi mana saja untuk menyimpannya otomatis.
          </p>
        </div>
      ) : (
        <div className="max-h-[132px] overflow-y-auto dragonland-scroll space-y-1 pr-0.5">
          {items.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleCopy(item)}
                title={item.text}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left cursor-pointer transition-colors ${
                  isLightSurface
                    ? 'border-slate-900/10 bg-slate-900/[0.03] hover:bg-slate-900/[0.07]'
                    : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {item.isLink ? (
                    <Link2
                      strokeWidth={1.75}
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: accentColor }}
                    />
                  ) : (
                    <FileText
                      strokeWidth={1.75}
                      className={`w-3.5 h-3.5 shrink-0 ${textSecondary}`}
                    />
                  )}
                  <span className={`text-[11px] truncate ${textPrimary}`}>
                    {item.preview}
                  </span>
                </div>

                {isCopied && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium shrink-0"
                    style={{
                      backgroundColor: `${accentColor}24`,
                      color: accentColor,
                    }}
                  >
                    <Check strokeWidth={2.2} className="w-2.5 h-2.5" />
                    Copied
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
