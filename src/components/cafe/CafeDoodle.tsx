import * as React from 'react';
import { cn } from '@/lib/utils';

export const CAFE_DOODLE_NAMES = [
  'cafe-awning-cap',
  'cafe-bear-barista',
  'cafe-bear-hat',
  'cafe-bear-music-empty',
  'cafe-bear-search-empty',
  'cafe-bunting-strip',
  'cafe-coffee-ring',
  'cafe-croissant',
  'cafe-exam-clipboard',
  'cafe-garland-banner',
  'cafe-honey-star',
  'cafe-latte-mug',
  'cafe-leaf-corner',
  'cafe-menu-books',
  'cafe-service-bell',
  'cafe-sparkle-bean',
] as const;

export type CafeDoodleName = (typeof CAFE_DOODLE_NAMES)[number];

const rawCafeSvgs = import.meta.glob<string>(
  '../../assets/doodles/cafe/*.svg',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  }
);

const CAFE_DOODLE_SVGS: Record<CafeDoodleName, string> = Object.entries(
  rawCafeSvgs
).reduce((acc, [filePath, svgMarkup]) => {
  const match = filePath.match(/([^/\\]+)\.svg$/);
  if (match) {
    acc[match[1] as CafeDoodleName] = svgMarkup;
  }
  return acc;
}, {} as Record<CafeDoodleName, string>);

export interface CafeDoodleProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> {
  name: CafeDoodleName;
  className?: string;
}

/**
 * Inline SVG renderer for Bear Café Doodle illustrations.
 * Uses CSS variables (--doodle-ink, --doodle-shadow, --doodle-cafe-*) from doodle-cafe.css.
 */
export const CafeDoodle = React.forwardRef<HTMLSpanElement, CafeDoodleProps>(
  ({ name, className, 'aria-hidden': ariaHidden = true, ...props }, ref) => {
    const svgMarkup = CAFE_DOODLE_SVGS[name];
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

CafeDoodle.displayName = 'CafeDoodle';

export default CafeDoodle;
