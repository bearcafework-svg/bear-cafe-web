import React from 'react';
import { cn } from '@/lib/utils';

interface AdminToolbarProps {
  title?: React.ReactNode;
  badge?: React.ReactNode;
  left?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Standardized top action bar for Admin pages.
 * Aligns title/count/status on the left and 36px control buttons on the right.
 */
export function AdminToolbar({
  title,
  badge,
  left,
  actions,
  className,
}: AdminToolbarProps) {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3',
        className,
      )}
    >
      <div className="flex items-center gap-2.5 flex-wrap min-w-0">
        {title && (
          <h2 className="text-lg font-bold text-[var(--admin-text-heading)] leading-tight">
            {title}
          </h2>
        )}
        {badge}
        {left}
      </div>
      {actions && (
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
