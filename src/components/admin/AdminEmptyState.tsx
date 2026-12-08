import React from 'react';
import { cn } from '@/lib/utils';

interface AdminEmptyStateProps {
  icon?: React.ElementType;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Standardized Admin empty state.
 * Uses Bear Café warm tokens, 24px (w-6 h-6) icon, 14px title, 12px description.
 */
export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: AdminEmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center py-12 px-6 text-center select-none',
        className,
      )}
    >
      {Icon && (
        <div className="w-12 h-12 rounded-[var(--admin-radius-card)] bg-[var(--admin-accent-amber-soft)] border border-[var(--admin-status-warning-border)] text-[var(--admin-accent-amber)] flex items-center justify-center mb-3.5">
          <Icon className="w-6 h-6" strokeWidth={1.75} />
        </div>
      )}
      <p className="text-sm font-semibold text-[var(--admin-text-body)] leading-snug">
        {title}
      </p>
      {description && (
        <p className="text-xs text-[var(--admin-text-muted)] mt-1.5 max-w-xs leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
