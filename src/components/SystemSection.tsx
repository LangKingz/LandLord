import React, { useId } from 'react';
import { SystemStatsPayload } from '../types/dragonland';

interface SystemSectionProps {
  accentColor: string;
  isLightSurface: boolean;
  glowMode: boolean;
  stats: SystemStatsPayload;
  cpuHistory: number[];
  ramHistory: number[];
  windowSeconds: number;
}

function buildSparklinePaths(
  values: number[],
  width: number,
  height: number,
  maxPoints: number
): { linePath: string; areaPath: string; lastX: number; lastY: number } {
  const padTop = 3;
  const padBottom = 3;
  const usableH = Math.max(4, height - padTop - padBottom);

  const toY = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return padTop + usableH * (1 - clamped / 100);
  };

  if (values.length === 0) {
    const y = toY(0);
    return {
      linePath: `M 0 ${y} L ${width} ${y}`,
      areaPath: `M 0 ${height} L 0 ${y} L ${width} ${y} L ${width} ${height} Z`,
      lastX: width,
      lastY: y,
    };
  }

  if (values.length === 1) {
    const y = Number(toY(values[0]).toFixed(2));
    return {
      linePath: `M 0 ${y} L ${width} ${y}`,
      areaPath: `M 0 ${height} L 0 ${y} L ${width} ${y} L ${width} ${height} Z`,
      lastX: width,
      lastY: y,
    };
  }

  const totalSlots = Math.max(2, maxPoints);
  const stepX = width / (totalSlots - 1);
  const startOffset = Math.max(0, totalSlots - values.length);

  const pts = values.map((val, idx) => ({
    x: (startOffset + idx) * stepX,
    y: toY(val),
  }));

  let linePath = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const curr = pts[i];
    const next = pts[i + 1];
    const midX = ((curr.x + next.x) / 2).toFixed(2);
    const midY = ((curr.y + next.y) / 2).toFixed(2);
    linePath += ` Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}, ${midX} ${midY}`;
  }

  const last = pts[pts.length - 1];
  linePath += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;

  const firstX = pts[0].x.toFixed(2);
  const lastXNum = Number(last.x.toFixed(2));
  const lastYNum = Number(last.y.toFixed(2));
  const areaPath = `${linePath} L ${lastXNum} ${height} L ${firstX} ${height} Z`;

  return {
    linePath,
    areaPath,
    lastX: lastXNum,
    lastY: lastYNum,
  };
}

interface MetricSparklineCardProps {
  label: string;
  valueLabel: string;
  values: number[];
  maxPoints: number;
  accentColor: string;
  isLightSurface: boolean;
  glowMode: boolean;
}

const MetricSparkline: React.FC<MetricSparklineCardProps> = ({
  label,
  valueLabel,
  values,
  maxPoints,
  accentColor,
  isLightSurface,
  glowMode,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `spark-grad-${uid}`;
  const chartW = 296;
  const chartH = 42;
  const { linePath, areaPath, lastX, lastY } = buildSparklinePaths(
    values,
    chartW,
    chartH,
    maxPoints
  );

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-500';
  const guideStroke = isLightSurface
    ? 'rgba(15, 23, 42, 0.08)'
    : 'rgba(255, 255, 255, 0.07)';

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className={`text-[10.5px] font-medium ${textSecondary}`}>
          {label}
        </span>
        <span
          className={`text-[11.5px] font-semibold tabular-nums ${textPrimary}`}
        >
          {valueLabel}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        preserveAspectRatio="none"
        className="w-full h-[42px] overflow-visible"
        aria-label={`${label} sparkline`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity={glowMode ? 0.32 : 0.2} />
            <stop offset="100%" stopColor={accentColor} stopOpacity={0.01} />
          </linearGradient>
        </defs>

        {/* Baseline & 50% horizontal guide */}
        <line
          x1={0}
          y1={chartH / 2}
          x2={chartW}
          y2={chartH / 2}
          stroke={guideStroke}
          strokeWidth={0.75}
          strokeDasharray="2 3"
        />
        <line
          x1={0}
          y1={chartH - 1}
          x2={chartW}
          y2={chartH - 1}
          stroke={guideStroke}
          strokeWidth={0.75}
        />

        {/* Smooth area fill & stroke line */}
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={accentColor}
          strokeWidth={1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={
            glowMode
              ? { filter: `drop-shadow(0 0 5px ${accentColor}99)` }
              : undefined
          }
        />

        {/* Current point dot */}
        {values.length > 0 && (
          <circle
            cx={lastX}
            cy={lastY}
            r={2.3}
            fill={accentColor}
            style={
              glowMode
                ? { filter: `drop-shadow(0 0 5px ${accentColor})` }
                : undefined
            }
          />
        )}
      </svg>
    </div>
  );
};

export const SystemSection: React.FC<SystemSectionProps> = ({
  accentColor,
  isLightSurface,
  glowMode,
  stats,
  cpuHistory,
  ramHistory,
  windowSeconds,
}) => {
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-500';

  return (
    <div
      className="flex flex-col justify-between gap-2.5 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      <MetricSparkline
        label="CPU Usage"
        valueLabel={`${stats.cpuPercent}%`}
        values={cpuHistory}
        maxPoints={windowSeconds}
        accentColor={accentColor}
        isLightSurface={isLightSurface}
        glowMode={glowMode}
      />

      <MetricSparkline
        label="RAM Usage"
        valueLabel={`${stats.ramPercent}% · ${stats.ramUsedGb}/${stats.ramTotalGb} GB`}
        values={ramHistory}
        maxPoints={windowSeconds}
        accentColor={accentColor}
        isLightSurface={isLightSurface}
        glowMode={glowMode}
      />

      <div className="flex items-center justify-between pt-0.5">
        <span className={`text-[9px] ${textSecondary}`}>
          Riwayat real-time
        </span>
        <span className={`text-[9px] tabular-nums ${textSecondary}`}>
          {windowSeconds * 2}s
        </span>
      </div>
    </div>
  );
};
