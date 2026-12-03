import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Battery,
  BatteryCharging,
  BatteryWarning,
  Bell,
  PlugZap,
  Timer,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { SatelliteId, SystemTelemetryPayload } from '../types/dragonland';

export interface ActiveSatelliteDescriptor {
  id: SatelliteId;
  side: 'left' | 'right';
}

const SATELLITE_EQ_BARS = [
  { heights: ['28%', '95%', '42%', '84%', '28%'], duration: 0.72, delay: 0 },
  { heights: ['40%', '64%', '100%', '48%', '40%'], duration: 0.86, delay: 0.1 },
  { heights: ['24%', '88%', '36%', '92%', '24%'], duration: 0.66, delay: 0.05 },
  { heights: ['36%', '96%', '52%', '70%', '36%'], duration: 0.8, delay: 0.14 },
];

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
  isMuted: boolean;
  telemetry: SystemTelemetryPayload;
  chargingFlash: boolean;
  wifiConnectedToast: { ssid: string } | null;
  reminderText: string;
  isPomodoroRunning: boolean;
  onTogglePlay: () => void;
  onClickReminder?: () => void;
}

export const SatellitePill: React.FC<SatellitePillProps> = ({
  id,
  registerRef,
  background,
  borderColor,
  accentColor,
  isGlass,
  isLightSurface,
  isFloating,
  glowMode,
  isMuted,
  telemetry,
  chargingFlash,
  wifiConnectedToast,
  reminderText,
  isPomodoroRunning,
  onTogglePlay,
  onClickReminder,
}) => {
  const [isWifiHovered, setIsWifiHovered] = useState(false);

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';

  const isWifiPulse = id === 'wifi' && Boolean(wifiConnectedToast);

  const pillBoxShadow = isWifiPulse
    ? `0 6px 20px rgba(0, 0, 0, 0.55), 0 0 14px rgba(34, 197, 94, 0.35)`
    : glowMode
      ? `0 6px 18px rgba(0, 0, 0, 0.5), 0 0 12px ${accentColor}2E`
      : isFloating
        ? '0 10px 26px rgba(0, 0, 0, 0.58)'
        : '0 4px 12px rgba(0, 0, 0, 0.38)';

  const isLowBattery =
    telemetry.hasBattery && !telemetry.isCharging && telemetry.batteryPercent < 20;

  const isAudioCircle = id === 'audio';

  return (
    <motion.div
      ref={(el) => registerRef(id, el)}
      layout
      initial={{ opacity: 0, scale: 0.72 }}
      animate={{
        opacity: 1,
        scale:
          (chargingFlash && id === 'battery') || isWifiPulse
            ? [1, 1.06, 1]
            : 1,
      }}
      exit={{ opacity: 0, scale: 0.72 }}
      transition={{
        type: 'spring',
        stiffness: 420,
        damping: 28,
        mass: 0.7,
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (id === 'audio') onTogglePlay();
        if (id === 'reminder') onClickReminder?.();
      }}
      onMouseEnter={() => {
        if (id === 'wifi') setIsWifiHovered(true);
      }}
      onMouseLeave={() => {
        if (id === 'wifi') setIsWifiHovered(false);
      }}
      style={{
        backgroundColor: background,
        border: `1px solid ${
          isWifiPulse
            ? '#22C55E'
            : id === 'battery' && chargingFlash
              ? accentColor
              : borderColor
        }`,
        boxShadow: pillBoxShadow,
      }}
      className={`pointer-events-auto h-[32px] min-w-[32px] rounded-full flex items-center justify-center gap-1.5 select-none shrink-0 ${
        isAudioCircle ? 'w-[32px] px-0' : 'px-3'
      } ${isGlass ? 'backdrop-blur-md' : ''} ${
        id === 'audio' || (id === 'reminder' && onClickReminder)
          ? 'cursor-pointer'
          : 'cursor-default'
      }`}
      title={
        id === 'audio'
          ? 'Klik untuk Play / Pause'
          : id === 'wifi'
            ? telemetry.networkName
            : id === 'battery'
              ? telemetry.hasBattery
                ? `Baterai ${telemetry.batteryPercent}%${telemetry.isCharging ? ' (Mengisi)' : ''}`
                : 'Daya AC'
              : reminderText
      }
    >
      {/* 1. Audio Visualizer Pill (32x32 Circular Pill) */}
      {id === 'audio' && (
        <div className="flex items-end gap-[2.5px] h-3.5" aria-label="Audio Visualizer">
          {SATELLITE_EQ_BARS.map((bar, idx) => (
            <motion.span
              key={idx}
              className="w-[2px] rounded-full"
              style={{
                backgroundColor: accentColor,
                boxShadow:
                  glowMode && !isMuted ? `0 0 6px ${accentColor}` : 'none',
              }}
              animate={!isMuted ? { height: bar.heights } : { height: '24%' }}
              transition={
                !isMuted
                  ? {
                      duration: bar.duration,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: bar.delay,
                    }
                  : { duration: 0.2 }
              }
            />
          ))}
        </div>
      )}

      {/* 2. Battery & Charging Pill */}
      {id === 'battery' && (
        <>
          {!telemetry.hasBattery ? (
            <PlugZap
              strokeWidth={1.75}
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: accentColor }}
            />
          ) : chargingFlash ? (
            <motion.span
              animate={{ scale: [1, 1.25, 1], opacity: [0.8, 1, 0.8] }}
              transition={{ duration: 0.7, repeat: Infinity }}
              className="flex items-center"
            >
              <Zap
                strokeWidth={2}
                className="w-3.5 h-3.5 fill-current shrink-0"
                style={{ color: accentColor }}
              />
            </motion.span>
          ) : telemetry.isCharging ? (
            <BatteryCharging
              strokeWidth={1.75}
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: accentColor }}
            />
          ) : isLowBattery ? (
            <BatteryWarning
              strokeWidth={1.75}
              className="w-3.5 h-3.5 text-amber-400 shrink-0"
            />
          ) : (
            <Battery
              strokeWidth={1.75}
              className={`w-3.5 h-3.5 shrink-0 ${textSecondary}`}
            />
          )}
          <span
            className={`text-[10.5px] font-medium tabular-nums leading-none ${
              chargingFlash
                ? ''
                : isLowBattery
                  ? 'text-amber-400'
                  : textPrimary
            }`}
            style={chargingFlash ? { color: accentColor } : undefined}
          >
            {telemetry.hasBattery ? `${telemetry.batteryPercent}%` : 'AC'}
          </span>
        </>
      )}

      {/* 3. Wi-Fi & Ping Pill (with Connected wave pulse expansion for 2.5s) */}
      {id === 'wifi' && (
        <>
          {isWifiPulse ? (
            <motion.span
              animate={{ scale: [1, 1.28, 1], opacity: [0.8, 1, 0.8] }}
              transition={{ duration: 0.75, repeat: Infinity }}
              className="relative flex items-center justify-center shrink-0"
            >
              <Wifi strokeWidth={2} className="w-3.5 h-3.5 text-emerald-400" />
            </motion.span>
          ) : telemetry.networkConnected ? (
            <Wifi
              strokeWidth={1.75}
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: accentColor }}
            />
          ) : (
            <WifiOff
              strokeWidth={1.75}
              className="w-3.5 h-3.5 text-rose-400 shrink-0"
            />
          )}
          <span
            className={`text-[10.5px] font-medium tabular-nums leading-none truncate ${
              isWifiPulse
                ? 'text-emerald-400 max-w-[155px]'
                : telemetry.networkConnected
                  ? `${textPrimary} max-w-[88px]`
                  : 'text-rose-400 max-w-[88px]'
            }`}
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

      {/* 4. Task / Reminder Pill */}
      {id === 'reminder' && (
        <>
          {isPomodoroRunning ? (
            <Timer
              strokeWidth={1.75}
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: accentColor }}
            />
          ) : (
            <Bell
              strokeWidth={1.75}
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: accentColor }}
            />
          )}
          <span
            className={`text-[10.5px] font-medium tabular-nums leading-none max-w-[104px] truncate ${textPrimary}`}
          >
            {reminderText}
          </span>
        </>
      )}
    </motion.div>
  );
};
