import React, { memo } from 'react';
import { motion } from 'framer-motion';

interface CircularBatteryRingProps {
  percent: number;
  hasBattery: boolean;
  isCharging?: boolean;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  showPercentTooltip?: boolean;
}

export const CircularBatteryRing: React.FC<CircularBatteryRingProps> = memo(({
  percent,
  hasBattery,
  isCharging = false,
  size = 16,
  strokeWidth = 2.1,
  trackColor = 'rgba(255, 255, 255, 0.16)',
  showPercentTooltip = true,
}) => {
  const clamped = hasBattery ? Math.max(0, Math.min(100, percent)) : 100;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  const ringColor = !hasBattery
    ? '#22C55E'
    : clamped <= 19
      ? '#EF4444'
      : clamped <= 34
        ? '#F59E0B'
        : '#22C55E';

  const title = hasBattery
    ? `Baterai ${clamped}%${isCharging ? ' (Mengisi)' : ''}`
    : 'Daya AC';

  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      title={showPercentTooltip ? title : undefined}
      aria-label={title}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="block"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{
            transition: 'stroke-dashoffset 0.35s ease, stroke 0.25s ease',
          }}
        />
      </svg>
      {isCharging && hasBattery && (
        <span
          className="absolute rounded-full"
          style={{
            width: Math.max(3, Math.round(size * 0.24)),
            height: Math.max(3, Math.round(size * 0.24)),
            backgroundColor: ringColor,
          }}
        />
      )}
    </span>
  );
});

const WAVEFORM_5_BARS = [
  { heights: ['30%', '88%', '42%', '74%', '30%'], duration: 0.72, delay: 0 },
  { heights: ['46%', '68%', '100%', '48%', '46%'], duration: 0.88, delay: 0.08 },
  { heights: ['28%', '96%', '36%', '86%', '28%'], duration: 0.66, delay: 0.14 },
  { heights: ['42%', '76%', '94%', '38%', '42%'], duration: 0.82, delay: 0.04 },
  { heights: ['26%', '82%', '46%', '68%', '26%'], duration: 0.76, delay: 0.12 },
];

interface AudioWaveformBarsProps {
  isPlaying: boolean;
  isMuted?: boolean;
  color?: string;
  height?: number;
  barWidth?: number;
  gap?: number;
}

export const AudioWaveformBars: React.FC<AudioWaveformBarsProps> = memo(({
  isPlaying,
  isMuted = false,
  color = '#FFFFFF',
  height = 13,
  barWidth = 2,
  gap = 2,
}) => {
  const active = isPlaying && !isMuted;

  return (
    <div
      className="flex items-center shrink-0"
      style={{ height, gap }}
      aria-hidden="true"
    >
      {WAVEFORM_5_BARS.map((bar, idx) => (
        <motion.span
          key={idx}
          className="rounded-full"
          style={{
            width: barWidth,
            backgroundColor: color,
            opacity: active ? 0.95 : 0.4,
          }}
          animate={active ? { height: bar.heights } : { height: '24%' }}
          transition={
            active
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
  );
});
