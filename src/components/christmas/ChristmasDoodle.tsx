import * as React from 'react';
import { cn } from '@/lib/utils';
import { isChristmasThemeActive } from '@/lib/seasonal-theme';
import { CafeDoodle, type CafeDoodleName } from '@/components/cafe/CafeDoodle';

export const CHRISTMAS_DOODLE_NAMES = [
  'xmas-bear-scarf-empty',
  'xmas-books',
  'xmas-candy-cane',
  'xmas-cocoa-mug',
  'xmas-cozy-earmuffs-empty',
  'xmas-fairy-lights',
  'xmas-gift-star',
  'xmas-holly-corner',
  'xmas-jingle-bell',
  'xmas-pine-garland',
  'xmas-santa-hat',
  'xmas-snow-cap',
  'xmas-snowflake',
  'xmas-snowglobe-search-empty',
  'xmas-wreath-ring',
] as const;

export type ChristmasDoodleName = (typeof CHRISTMAS_DOODLE_NAMES)[number];

const XMAS_TO_CAFE_MAP: Record<ChristmasDoodleName, CafeDoodleName> = {
  'xmas-bear-scarf-empty': 'cafe-bear-barista',
  'xmas-books': 'cafe-menu-books',
  'xmas-candy-cane': 'cafe-croissant',
  'xmas-cocoa-mug': 'cafe-latte-mug',
  'xmas-cozy-earmuffs-empty': 'cafe-bear-music-empty',
  'xmas-fairy-lights': 'cafe-bunting-strip',
  'xmas-gift-star': 'cafe-honey-star',
  'xmas-holly-corner': 'cafe-leaf-corner',
  'xmas-jingle-bell': 'cafe-service-bell',
  'xmas-pine-garland': 'cafe-garland-banner',
  'xmas-santa-hat': 'cafe-bear-hat',
  'xmas-snow-cap': 'cafe-awning-cap',
  'xmas-snowflake': 'cafe-sparkle-bean',
  'xmas-snowglobe-search-empty': 'cafe-bear-search-empty',
  'xmas-wreath-ring': 'cafe-coffee-ring',
};

const rawChristmasSvgs = import.meta.glob<string>(
  '../../assets/doodles/christmas/*.svg',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  }
);

const CHRISTMAS_DOODLE_SVGS: Record<ChristmasDoodleName, string> = Object.entries(
  rawChristmasSvgs
).reduce((acc, [filePath, svgMarkup]) => {
  const match = filePath.match(/([^/\\]+)\.svg$/);
  if (match) {
    acc[match[1] as ChristmasDoodleName] = svgMarkup;
  }
  return acc;
}, {} as Record<ChristmasDoodleName, string>);

export interface ChristmasDoodleProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> {
  name: ChristmasDoodleName;
  className?: string;
}

/**
 * Inline SVG renderer for temporary Christmas doodles.
 * Uses CSS variables (--doodle-ink, --doodle-shadow, --doodle-xmas-*) from doodle-christmas.css.
 * Never edits SVG stroke-width; never uses <img> or background-image.
 */
export const ChristmasDoodle = React.forwardRef<HTMLSpanElement, ChristmasDoodleProps>(
  ({ name, className, 'aria-hidden': ariaHidden = true, ...props }, ref) => {
    // When Christmas season is off, automatically render the corresponding Bear Café Doodle SVG
    if (!isChristmasThemeActive()) {
      return (
        <CafeDoodle
          ref={ref}
          name={XMAS_TO_CAFE_MAP[name]}
          className={className}
          aria-hidden={ariaHidden}
          {...props}
        />
      );
    }

    const svgMarkup = CHRISTMAS_DOODLE_SVGS[name];
    if (!svgMarkup) return null;

    return (
      <span
        ref={ref}
        aria-hidden={ariaHidden}
        className={cn(
          'inline-flex items-center justify-center shrink-0 [&>svg]:w-full [&>svg]:h-full [&>svg]:block',
          className
        )}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
        {...props}
      />
    );
  }
);

ChristmasDoodle.displayName = 'ChristmasDoodle';

export default ChristmasDoodle;
