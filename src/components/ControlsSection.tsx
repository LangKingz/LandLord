import React, { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  Pipette,
  Scissors,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BrightnessState } from '../types/dragonland';

interface ControlsSectionProps {
  accentColor: string;
  isLightSurface: boolean;
  isMuted: boolean;
  volumeLevel: number;
  onToggleMute: () => void;
  onSnippingStart?: () => void;
  onPickScreenColor?: (e: React.MouseEvent) => void;
}

export const ControlsSection: React.FC<ControlsSectionProps> = ({
  accentColor,
  isLightSurface,
  isMuted,
  volumeLevel,
  onToggleMute,
  onSnippingStart,
  onPickScreenColor,
}) => {
  const [brightness, setBrightness] = useState<BrightnessState>({
    supported: true,
    level: 80,
  });
  const brightnessTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void window.dragonland?.getBrightnessState().then((res) => {
      if (active && res) setBrightness(res);
    });
    return () => {
      active = false;
      if (brightnessTimerRef.current !== null) {
        window.clearTimeout(brightnessTimerRef.current);
      }
    };
  }, []);

  const handleBrightnessChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));
    setBrightness((prev) => ({ ...prev, level: clamped }));
    if (brightnessTimerRef.current !== null) {
      window.clearTimeout(brightnessTimerRef.current);
    }
    brightnessTimerRef.current = window.setTimeout(() => {
      void window.dragonland?.setBrightnessLevel(clamped).then((res) => {
        if (res) setBrightness(res);
      });
      brightnessTimerRef.current = null;
    }, 45);
  };

  const handleSnip = () => {
    onSnippingStart?.();
    window.setTimeout(() => {
      void window.dragonland?.triggerSnippingTool();
    }, 140);
  };

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';
  const cardCls = isLightSurface
    ? 'border-slate-900/10 bg-slate-900/[0.03]'
    : 'border-white/[0.08] bg-white/[0.03]';
  const btnCls = isLightSurface
    ? 'border-slate-900/10 bg-slate-900/[0.03] hover:bg-slate-900/[0.07]'
    : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]';

  return (
    <div
      className="flex flex-col justify-between gap-2.5 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Screen Brightness Slider (WMI) */}
      <div className={`rounded-xl border px-3 py-2.5 space-y-2 ${cardCls}`}>
        <div className="flex items-center justify-between text-[10.5px]">
          <span className={`inline-flex items-center gap-1.5 font-medium ${textPrimary}`}>
            <Sun
              strokeWidth={1.75}
              className="w-3.5 h-3.5"
              style={{ color: accentColor }}
            />
            Screen Brightness
          </span>
          <span className={`tabular-nums ${textSecondary}`}>
            {brightness.supported ? `${brightness.level}%` : 'Monitor Eksternal'}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={1}
          disabled={!brightness.supported}
          value={brightness.level}
          onChange={(e) => handleBrightnessChange(Number(e.target.value))}
          aria-label="Screen Brightness"
          className="dragonland-slider w-full disabled:opacity-40 disabled:cursor-not-allowed"
          style={{
            background: `linear-gradient(to right, ${accentColor} 0%, ${accentColor} ${brightness.level}%, rgba(113,113,122,0.3) ${brightness.level}%, rgba(113,113,122,0.3) 100%)`,
          }}
        />
      </div>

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
