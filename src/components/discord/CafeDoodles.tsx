import React from 'react';
import { cn } from '@/lib/utils';

interface DoodleProps {
  className?: string;
}

/** Cute minimal hand-drawn steaming coffee cup */
export function DoodleCoffeeCup({ className }: DoodleProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('w-5 h-5', className)}
    >
      {/* Steam wisps */}
      <path d="M11 8.5c0-1.5 1.2-2.2 1.2-3.5" />
      <path d="M16 7.5c0-1.5 1.2-2.2 1.2-3.5" />
      {/* Cup body */}
      <path d="M6.5 13h14.5v7.5a5.5 5.5 0 0 1-5.5 5.5h-3.5a5.5 5.5 0 0 1-5.5-5.5V13Z" />
      {/* Handle */}
      <path d="M21 15h2.2a2.8 2.8 0 0 1 0 5.6H21" />
      {/* Saucer line */}
      <path d="M5 27.5c4.5 1 13.5 1 18 0" />
    </svg>
  );
}

/** Organic hand-drawn wavy underline for hero accent words */
export function DoodleUnderline({ className }: DoodleProps) {
  return (
    <svg
      viewBox="0 0 180 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn('w-full h-3', className)}
    >
      <path d="M3 10.5C38 4.2 82 2.8 124 6.4C146 8.3 163 7.5 177 5" />
      <path d="M18 12.2C56 7.8 112 7.5 162 10.2" strokeWidth="1.6" opacity="0.55" />
    </svg>
  );
}

/** Playful hand-drawn 4-point café sparkle */
export function DoodleSparkle({ className }: DoodleProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('w-4 h-4', className)}
    >
      <path d="M12 3c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7Z" />
    </svg>
  );
}

/** Empty State Doodle: Cozy bear mug with floating heart (Saved Servers) */
export function DoodleEmptyCup({ className }: DoodleProps) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('w-20 h-20', className)}
    >
      {/* Floating heart */}
      <path
        d="M48 25c-2.5-4.5-9.5-3.5-9.5 1.5 0 4.5 9.5 10.5 9.5 10.5s9.5-6 9.5-10.5c0-5-7-6-9.5-1.5Z"
        className="text-rose-500"
        stroke="currentColor"
      />
      {/* Bear ears on mug rim */}
      <circle cx="33" cy="44" r="4.5" />
      <circle cx="61" cy="44" r="4.5" />
      {/* Mug body */}
      <path d="M26 47h42v17a14 14 0 0 1-14 14H40a14 14 0 0 1-14-14V47Z" />
      {/* Mug handle */}
      <path d="M68 52h6a6.5 6.5 0 0 1 0 13h-6" />
      {/* Cute sleepy bear face */}
      <path d="M40 59c1.2 1.2 2.8 1.2 4 0" />
      <path d="M51 59c1.2 1.2 2.8 1.2 4 0" />
      <path d="M45.5 63.5c1 1 2 1 3 0" />
      {/* Coaster line */}
      <path d="M22 83c16 2.5 36 2.5 52 0" strokeDasharray="4 4" opacity="0.6" />
    </svg>
  );
}

/** Empty State Doodle: Headphones resting on café table (No Live Voice) */
export function DoodleHeadphones({ className }: DoodleProps) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('w-20 h-20', className)}
    >
      {/* Headband */}
      <path d="M24 54V46a24 24 0 0 1 48 0v8" />
      <path d="M29 48a19 19 0 0 1 38 0" strokeWidth="1.5" opacity="0.5" />
      {/* Left & Right earcups */}
      <rect x="19" y="50" width="11" height="20" rx="5.5" />
      <rect x="66" y="50" width="11" height="20" rx="5.5" />
      {/* Quiet zzz / music wave */}
      <path d="M43 57h8l-7 8h8" strokeWidth="1.8" opacity="0.7" />
      <path d="M56 46h5l-4.5 5h5" strokeWidth="1.6" opacity="0.55" />
      {/* Table line */}
      <path d="M18 78c19 2 41 2 60 0" strokeDasharray="4 4" opacity="0.6" />
    </svg>
  );
}

/** Empty State Doodle: Magnifying glass with coffee bean (Search Not Found) */
export function DoodleMagnifier({ className }: DoodleProps) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('w-20 h-20', className)}
    >
      {/* Magnifying glass circle */}
      <circle cx="44" cy="44" r="21" />
      <circle cx="44" cy="44" r="16" strokeWidth="1.3" strokeDasharray="3 4" opacity="0.5" />
      {/* Handle */}
      <path d="M59.5 59.5 75 75" strokeWidth="3.2" />
      {/* Tiny coffee bean inside */}
      <ellipse cx="44" cy="44" rx="6.5" ry="9" transform="rotate(-24 44 44)" />
      <path d="M41.5 36.5c2 4.5 1.5 9.5 5 15" strokeWidth="1.6" />
      {/* Tiny sparkle */}
      <path d="M72 24v6M69 27h6" strokeWidth="1.8" opacity="0.65" />
      <path d="M22 72v4M20 74h4" strokeWidth="1.6" opacity="0.5" />
    </svg>
  );
}
