import React, { useEffect, useRef, useState } from 'react';
import { ChristmasDoodle, type ChristmasDoodleName } from './ChristmasDoodle';
import { cn } from '@/lib/utils';

interface ChristmasTileStripProps {
  name: Extract<ChristmasDoodleName, 'xmas-fairy-lights' | 'xmas-pine-garland'>;
  /** Height in px on desktop (sm+) */
  desktopHeight?: number;
  /** Height in px on mobile (< sm) */
  mobileHeight?: number;
  className?: string;
}

/**
 * Seamlessly repeats a 4:1 horizontal Christmas SVG inline based on container width.
 * Never uses CSS repeat-x or background-image, so SVG CSS variables adapt to light/dark themes.
 */
export function ChristmasTileStrip({
  name,
  desktopHeight = 22,
  mobileHeight = 18,
  className,
}: ChristmasTileStripProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tileMetrics, setTileMetrics] = useState<{ count: number; height: number }>({
    count: 16,
    height: desktopHeight,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const width = el.clientWidth || window.innerWidth || 1280;
      const isMobile = window.innerWidth < 640;
      const h = isMobile ? mobileHeight : desktopHeight;
      const tileWidth = h * 4; // Both fairy-lights (176x44) and pine-garland (160x40) are exact 4:1
      const count = Math.max(2, Math.ceil(width / tileWidth) + 1);
      setTileMetrics((prev) =>
        prev.count === count && prev.height === h ? prev : { count, height: h }
      );
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [desktopHeight, mobileHeight]);

  const tileWidth = tileMetrics.height * 4;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        'w-full flex flex-nowrap items-start overflow-hidden pointer-events-none select-none',
        className
      )}
      style={{ height: `${tileMetrics.height}px` }}
    >
      {Array.from({ length: tileMetrics.count }).map((_, i) => (
        <ChristmasDoodle
          key={i}
          name={name}
          className="shrink-0"
          style={{
            width: `${tileWidth}px`,
            height: `${tileMetrics.height}px`,
          }}
        />
      ))}
    </div>
  );
}

export default ChristmasTileStrip;
