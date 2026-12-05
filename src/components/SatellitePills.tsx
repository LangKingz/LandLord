import React, { memo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, Timer, Wifi, WifiOff } from 'lucide-react';
import { SatelliteId, SystemTelemetryPayload } from '../types/dragonland';

export interface ActiveSatelliteDescriptor {
  id: SatelliteId;
  side: 'left' | 'right';
}

export interface SatellitePillProps {
  id: SatelliteId;
  registerRef: (id: SatelliteId, el: HTMLElement | null) => void;
  background: string;
  borderColor: string;
  accentColor: string;
  isGlass: boolean;
  isLightSurface: boolean;
  isFloating: boolean;
  glowMode: boolean;
  telemetry: SystemTelemetryPayload;
  wifiConnectedToast: { ssid: string } | null;
  reminderText: string;
  isPomodoroRunning: boolean;
  scale?: number;
  onClickReminder?: () => void;
}

export const SatellitePill: React.FC<SatellitePillProps> = memo(({
  id,
  registerRef,
  background,
  borderColor,
  accentColor,
  isGlass,
  isLightSurface,
  isFloating,
  glowMode,
  telemetry,
  wifiConnectedToast,
  reminderText,
  isPomodoroRunning,
  scale = 1,
  onClickReminder,
}) => {
  const [isWifiHovered, setIsWifiHovered] = useState(false);

  const pillScale = Math.max(0.85, Math.min(1.35, scale));
  const pillHeight = Math.round(26 * pillScale);
  const pillIconSize = Math.round(12 * pillScale);
  const pillIconStyle = { width: pillIconSize, height: pillIconSize };
  const pillTextStyle = { fontSize: `${(10 * pillScale).toFixed(1)}px` };
  const scalePx = (px: number) => Math.round(px * pillScale);

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const isWifiPulse = id === 'wifi' && Boolean(wifiConnectedToast);

  const pillBoxShadow = isWifiPulse
    ? '0 4px 12px rgba(0, 0, 0, 0.45), 0 0 8px -2px rgba(34, 197, 94, 0.5)'
    : glowMode
      ? `0 4px 12px rgba(0, 0, 0, 0.45), 0 0 8px -3px ${accentColor}44`
      : isFloating
        ? '0 6px 18px rgba(0, 0, 0, 0.5)'
        : '0 3px 10px rgba(0, 0, 0, 0.35)';

  return (
    <motion.div
      ref={(el) => registerRef(id, el)}
      layout
      initial={{ opacity: 0, scale: 0.78 }}
      animate={{
        opacity: 1,
        scale: isWifiPulse ? [1, 1.05, 1] : 1,
      }}
      exit={{ opacity: 0, scale: 0.78 }}
      transition={{
        type: 'spring',
        stiffness: 420,
        damping: 28,
        mass: 0.7,
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (id === 'reminder') onClickReminder?.();
      }}
      onMouseEnter={() => {
        if (id === 'wifi') setIsWifiHovered(true);
      }}
      onMouseLeave={() => {
        if (id === 'wifi') setIsWifiHovered(false);
      }}
      style={{
        height: pillHeight,
        minWidth: pillHeight,
        paddingLeft: scalePx(10),
        paddingRight: scalePx(10),
        gap: scalePx(5),
        backgroundColor: background,
        border: `1px solid ${isWifiPulse ? '#22C55E' : borderColor}`,
        boxShadow: pillBoxShadow,
      }}
      className={`pointer-events-auto rounded-full flex items-center justify-center select-none shrink-0 ${
        isGlass ? 'backdrop-blur-md' : ''
      } ${
        id === 'reminder' && onClickReminder
          ? 'cursor-pointer'
          : 'cursor-default'
      }`}
      title={id === 'wifi' ? telemetry.networkName : reminderText}
    >
      {/* Wi-Fi & Latency Pill */}
      {id === 'wifi' && (
        <>
          {isWifiPulse ? (
            <motion.span
              animate={{ scale: [1, 1.25, 1], opacity: [0.8, 1, 0.8] }}
              transition={{ duration: 0.75, repeat: Infinity }}
              className="relative flex items-center justify-center shrink-0"
            >
              <Wifi
                strokeWidth={2}
                className="text-emerald-400"
                style={pillIconStyle}
              />
            </motion.span>
          ) : telemetry.networkConnected ? (
            <Wifi
              strokeWidth={1.75}
              className="shrink-0"
              style={{ ...pillIconStyle, color: accentColor }}
            />
          ) : (
            <WifiOff
              strokeWidth={1.75}
              className="text-rose-400 shrink-0"
              style={pillIconStyle}
            />
          )}
          <span
            className={`font-medium tabular-nums leading-none truncate ${
              isWifiPulse
                ? 'text-emerald-400'
                : telemetry.networkConnected
                  ? textPrimary
                  : 'text-rose-400'
            }`}
            style={{
              ...pillTextStyle,
              maxWidth: isWifiPulse ? scalePx(140) : scalePx(84),
            }}
          >
            {isWifiPulse && wifiConnectedToast
              ? `Terhubung • ${wifiConnectedToast.ssid}`
              : isWifiHovered
                ? telemetry.networkName
                : telemetry.networkConnected && telemetry.pingMs !== null
                  ? `${telemetry.pingMs}ms`
                  : telemetry.networkConnected
                    ? telemetry.networkName
                    : 'Offline'}
          </span>
        </>
      )}

      {/* Task / Jadwal Sholat Pill */}
      {id === 'reminder' && (
        <>
          {isPomodoroRunning ? (
            <Timer
              strokeWidth={1.75}
              className="shrink-0"
              style={{ ...pillIconStyle, color: accentColor }}
            />
          ) : (
            <Bell
              strokeWidth={1.75}
              className="shrink-0"
              style={{ ...pillIconStyle, color: accentColor }}
            />
          )}
          <span
            className={`font-medium tabular-nums leading-none truncate ${textPrimary}`}
            style={{ ...pillTextStyle, maxWidth: scalePx(96) }}
          >
            {reminderText}
          </span>
        </>
      )}
    </motion.div>
  );
});
