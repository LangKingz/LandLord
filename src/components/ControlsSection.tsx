import React from 'react';
import {
  Bluetooth,
  Pipette,
  Ruler,
  Scissors,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface ControlsSectionProps {
  accentColor: string;
  isLightSurface: boolean;
  isMuted: boolean;
  volumeLevel: number;
  onToggleMute: () => void;
  onSnippingStart?: () => void;
  onPickScreenColor?: (e: React.MouseEvent) => void;
  onToggleRuler?: (e: React.MouseEvent) => void;
}

export const ControlsSection: React.FC<ControlsSectionProps> = ({
  accentColor,
  isLightSurface,
  isMuted,
  volumeLevel,
  onToggleMute,
  onSnippingStart,
  onPickScreenColor,
  onToggleRuler,
}) => {
  const handleSnip = () => {
    onSnippingStart?.();
    window.setTimeout(() => {
      void window.dragonland?.triggerSnippingTool();
    }, 140);
  };

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';
  const btnCls = isLightSurface
    ? 'border-slate-900/10 bg-slate-900/[0.03] hover:bg-slate-900/[0.07]'
    : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]';

  return (
    <div
      className="flex flex-col justify-between gap-2 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {onToggleRuler && (
        <button
          type="button"
          onClick={onToggleRuler}
          title="Smart Screen Ruler & Pixel Crosshair"
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${btnCls}`}
        >
          <span className={`inline-flex items-center gap-2 text-[10.5px] font-medium ${textPrimary}`}>
            <Ruler
              strokeWidth={1.8}
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: accentColor }}
            />
            Smart Screen Ruler
          </span>
          <span className={`text-[9px] ${textSecondary}`}>
            Ukur piksel &amp; crosshair
          </span>
        </button>
      )}

      {/* 2x2 Quick Action Grid */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleSnip}
          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${btnCls}`}
        >
          <Scissors
            strokeWidth={1.75}
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: accentColor }}
          />
          <div className="min-w-0">
            <span className={`block text-[10.5px] font-medium truncate ${textPrimary}`}>
              Snipping Tool
            </span>
            <span className={`block text-[9px] truncate ${textSecondary}`}>
              Screenshot cepat
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${btnCls}`}
          style={
            isMuted
              ? {
                  borderColor: 'rgba(244,63,94,0.4)',
                  backgroundColor: 'rgba(244,63,94,0.1)',
                }
              : undefined
          }
        >
          {isMuted ? (
            <VolumeX
              strokeWidth={1.75}
              className="w-3.5 h-3.5 shrink-0 text-rose-400"
            />
          ) : (
            <Volume2
              strokeWidth={1.75}
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: accentColor }}
            />
          )}
          <div className="min-w-0">
            <span className={`block text-[10.5px] font-medium truncate ${textPrimary}`}>
              {isMuted ? 'Audio Muted' : 'Master Audio'}
            </span>
            <span className={`block text-[9px] tabular-nums truncate ${textSecondary}`}>
              {isMuted ? 'Klik untuk unmute' : `Volume ${volumeLevel}%`}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void window.dragonland?.openBluetoothSettings()}
          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${btnCls}`}
        >
          <Bluetooth
            strokeWidth={1.75}
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: accentColor }}
          />
          <div className="min-w-0">
            <span className={`block text-[10.5px] font-medium truncate ${textPrimary}`}>
              Bluetooth
            </span>
            <span className={`block text-[9px] truncate ${textSecondary}`}>
              Buka perangkat
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onPickScreenColor}
          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${btnCls}`}
        >
          <Pipette
            strokeWidth={1.75}
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: accentColor }}
          />
          <div className="min-w-0">
            <span className={`block text-[10.5px] font-medium truncate ${textPrimary}`}>
              Color Picker
            </span>
            <span className={`block text-[9px] truncate ${textSecondary}`}>
              Salin HEX layar
            </span>
          </div>
        </button>
      </div>
    </div>
  );
};
