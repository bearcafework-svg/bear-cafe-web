import * as React from 'react';
import { cn } from '@/lib/utils';

export const DOODLE_NAMES = [
  'arrow-right-text',
  'arrow-up-bump',
  'audio-pause',
  'audio-play',
  'bear-avatar-fallback',
  'bgm-volume-high',
  'bgm-volume-low',
  'bgm-volume-mute',
  'bubble-tail',
  'check-double',
  'check-mark',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'chevron-up',
  'clock-time',
  'close-x',
  'coffee-cup-small',
  'crown-vip',
  'decor-sparkles',
  'flame-popular',
  'gamepad-bot',
  'gear-settings',
  'globe-all-categories',
  'handshake-partner',
  'headphones-voice',
  'heart-save',
  'kuma-gamepad',
  'kuma-happy',
  'kuma-point',
  'kuma-smile',
  'link-invite',
  'loading-spinner',
  'login-door',
  'logout-door',
  'music-note',
  'notification-bell',
  'plus-add',
  'pointer-arrow',
  'prop-bump',
  'prop-headphones',
  'prop-link',
  'prop-toggle',
  'refresh-sync',
  'rocket-bump',
  'search-magnifier',
  'sort-up-down',
  'sparkles-magic',
  'spotlight-ring',
  'star-rating',
  'status-error-circle',
  'status-info-circle',
  'status-rejected-circle',
  'status-success-circle',
  'sticker-burst',
  'theme-moon',
  'theme-sun',
  'trash-bin',
  'users-members',
  'verified-shield',
  'warning-triangle',
] as const;

export type DoodleName = (typeof DOODLE_NAMES)[number];

const rawSvgModules = import.meta.glob<string>(
  [
    '../../assets/doodles/*.svg',
    '../../assets/doodles/tour/*.svg',
    '../../assets/doodles/minigame/*.svg',
  ],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  }
);

const DOODLE_SVGS: Record<DoodleName, string> = Object.entries(rawSvgModules).reduce(
  (acc, [filePath, svgMarkup]) => {
    const match = filePath.match(/([^/\\]+)\.svg$/);
    if (match) {
      acc[match[1] as DoodleName] = svgMarkup;
    }
    return acc;
  },
  {} as Record<DoodleName, string>
);

export interface DoodleProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> {
  name: DoodleName;
  className?: string;
}

export const Doodle = React.forwardRef<HTMLSpanElement, DoodleProps>(
  ({ name, className, style, 'aria-hidden': ariaHidden = true, ...props }, ref) => {
    const svgMarkup = DOODLE_SVGS[name];

    if (!svgMarkup) {
      return null;
    }

    const isFilled = Boolean(className && /\bfill-current\b/.test(className));
    const twoStateStyle: Record<string, string> = {};
    if (name === 'star-rating') {
      twoStateStyle['--doodle-yellow'] = isFilled ? 'currentColor' : 'none';
    } else if (name === 'heart-save') {
      twoStateStyle['--doodle-pink'] = isFilled ? 'currentColor' : 'none';
    }

    return (
      <span
        ref={ref}
        aria-hidden={ariaHidden}
        className={cn(
          'inline-flex items-center justify-center shrink-0 [&>svg]:w-full [&>svg]:h-full [&>svg]:block',
          className
        )}
        style={
          {
            '--doodle-ink': 'currentColor',
            '--doodle-shadow': 'color-mix(in srgb, currentColor 20%, transparent)',
            ...twoStateStyle,
            ...style,
          } as React.CSSProperties
        }
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
        {...props}
      />
    );
  }
);

Doodle.displayName = 'Doodle';

export default Doodle;
