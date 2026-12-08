import React, { useMemo } from 'react';
import { ChristmasDoodle } from './ChristmasDoodle';
import { useChristmasSnow, useChristmasTheme } from '@/lib/seasonal-theme';
import { useIsMobile } from '@/hooks/use-mobile';

interface FlakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
}

const ALL_FLAKES: FlakeSpec[] = [
  { id: 1, leftPct: 4, sizePx: 16, durationSec: 13, delaySec: -2, driftPx: 18, opacity: 0.45 },
  { id: 2, leftPct: 11, sizePx: 20, durationSec: 16, delaySec: -9, driftPx: -14, opacity: 0.52 },
  { id: 3, leftPct: 18, sizePx: 14, durationSec: 12, delaySec: -5, driftPx: 22, opacity: 0.42 },
  { id: 4, leftPct: 26, sizePx: 18, durationSec: 15, delaySec: -11, driftPx: -18, opacity: 0.55 },
  { id: 5, leftPct: 33, sizePx: 15, durationSec: 14, delaySec: -3, driftPx: 16, opacity: 0.44 },
  { id: 6, leftPct: 41, sizePx: 22, durationSec: 18, delaySec: -14, driftPx: -20, opacity: 0.58 },
  { id: 7, leftPct: 49, sizePx: 16, durationSec: 13, delaySec: -7, driftPx: 14, opacity: 0.46 },
  { id: 8, leftPct: 57, sizePx: 19, durationSec: 17, delaySec: -1, driftPx: -16, opacity: 0.54 },
  { id: 9, leftPct: 64, sizePx: 14, durationSec: 12, delaySec: -8, driftPx: 20, opacity: 0.42 },
  { id: 10, leftPct: 72, sizePx: 21, durationSec: 16, delaySec: -4, driftPx: -15, opacity: 0.56 },
  { id: 11, leftPct: 79, sizePx: 15, durationSec: 14, delaySec: -12, driftPx: 18, opacity: 0.48 },
  { id: 12, leftPct: 86, sizePx: 18, durationSec: 15, delaySec: -6, driftPx: -22, opacity: 0.52 },
  { id: 13, leftPct: 93, sizePx: 16, durationSec: 13, delaySec: -10, driftPx: 15, opacity: 0.45 },
  { id: 14, leftPct: 22, sizePx: 14, durationSec: 17, delaySec: -15, driftPx: 12, opacity: 0.4 },
  { id: 15, leftPct: 53, sizePx: 17, durationSec: 14, delaySec: -13, driftPx: -12, opacity: 0.5 },
  { id: 16, leftPct: 83, sizePx: 20, durationSec: 18, delaySec: -3, driftPx: 16, opacity: 0.55 },
];

/**
 * Lightweight GPU-only snowfall overlay for the Home page.
 * Automatically disabled when prefers-reduced-motion: reduce or toggled off by the user.
 */
export function ChristmasSnowfall() {
  const isChristmas = useChristmasTheme();
  const [snowEnabled] = useChristmasSnow();
  const isMobile = useIsMobile();

  const flakes = useMemo(
    () => (isMobile ? ALL_FLAKES.slice(0, 9) : ALL_FLAKES),
    [isMobile]
  );

  if (!isChristmas || !snowEnabled) return null;

  return (
    <div
      aria-hidden="true"
      className="xmas-snowfall-layer fixed inset-0 pointer-events-none overflow-hidden z-20 select-none"
    >
      {flakes.map((f) => (
        <span
          key={f.id}
          className="xmas-snowflake-fall absolute top-0"
          style={
            {
              left: `${f.leftPct}%`,
              width: `${f.sizePx}px`,
              height: `${f.sizePx}px`,
              opacity: f.opacity,
              animationDuration: `${f.durationSec}s`,
              animationDelay: `${f.delaySec}s`,
              '--snow-drift': `${f.driftPx}px`,
            } as React.CSSProperties
          }
        >
          <ChristmasDoodle name="xmas-snowflake" className="w-full h-full" />
        </span>
      ))}
    </div>
  );
}

export default ChristmasSnowfall;
