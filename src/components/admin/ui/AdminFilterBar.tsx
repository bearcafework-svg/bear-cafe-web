import React from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AdminFilterBarProps {
  title?: string;
  children: React.ReactNode;
  onReset?: () => void;
  hasActiveFilters?: boolean;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Standardized filter bar container for Admin tables & tabbed views.
 * Radius 16px, warm subtle surface, optional header & reset button.
 */
export function AdminFilterBar({
  title = 'ค้นหาและตัวกรอง',
  children,
  onReset,
  hasActiveFilters = false,
  actions,
  className,
}: AdminFilterBarProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--admin-radius-card)] border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-subtle)]/55 p-3.5 sm:p-4 space-y-3',
        className,
      )}
    >
      {(title || actions || (onReset && hasActiveFilters)) && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--admin-text-muted)]">
            <Search className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" />
            <span>{title}</span>
          </div>
          <div className="flex items-center gap-2">
            {actions}
            {onReset && hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onReset}
                className="h-8 px-2.5 rounded-[var(--admin-radius-control)] text-xs font-medium text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] hover:bg-[var(--admin-surface-card)] gap-1.5 transition-colors duration-150"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                ล้างตัวกรอง
              </Button>
            )}
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
