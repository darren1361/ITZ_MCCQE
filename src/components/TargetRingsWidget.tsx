import React from 'react';

interface RingData {
  label: string;
  pct: number; // 0..100
  color: string;
}

interface Props {
  rings: RingData[];
  size?: number;
  centerLabel?: string;
  centerSub?: string;
}

/**
 * Target App UI System v2.0 — Concentric Target Rings Widget
 * Outer -> Inner: Green (#10B981), Blue (#2563EB), Yellow (#FBBF24), Orange (#F97316), Red (#EF4444)
 */
export default function TargetRingsWidget({
  rings,
  size = 148,
  centerLabel,
  centerSub,
}: Props) {
  const cx = size / 2;
  const cy = size / 2;
  const stroke = Math.max(6, Math.round(size * 0.056));
  const gap = Math.max(3, Math.round(size * 0.028));
  const outerR = size / 2 - stroke / 2 - 4;

  const innerR = Math.max(0, outerR - Math.min(rings.length, 5) * (stroke + gap) + stroke / 2);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {rings.slice(0, 5).map((ring, i) => {
          const r = outerR - i * (stroke + gap);
          if (r <= 6) return null;
          const circ = 2 * Math.PI * r;
          const clamped = Math.max(0, Math.min(100, ring.pct));
          const offset = circ * (1 - clamped / 100);
          return (
            <g key={ring.label}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="#ede9f2"
                strokeWidth={stroke}
              />
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={ring.color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={offset}
                className="transition-all duration-700 ease-out"
              />
            </g>
          );
        })}
      </svg>
      {(centerLabel || centerSub) && innerR >= 18 && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none"
          style={{ padding: `${Math.max(8, size / 2 - innerR)}px` }}
        >
          {centerLabel && (
            <span
              className="font-display font-extrabold text-[#4A154B] leading-none tabular-nums"
              style={{ fontSize: `${Math.max(11, Math.min(18, Math.round(innerR * 0.52)))}px` }}
            >
              {centerLabel}
            </span>
          )}
          {centerSub && innerR >= 28 && (
            <span className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 mt-0.5 leading-tight">
              {centerSub}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
