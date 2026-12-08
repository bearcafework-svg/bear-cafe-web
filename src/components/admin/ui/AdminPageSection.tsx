import React from 'react';
import { cn } from '@/lib/utils';

interface AdminPageSectionProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ElementType;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  noPadding?: boolean;
}

/**
 * Standardized Admin outer section container.
 * Uses Bear Café Admin tokens: radius 20px, warm surface, 20–24px padding.
 */
export function AdminPageSection({
  title,
  description,
  icon: Icon,
  badge,
  actions,
  children,
  className,
  headerClassName,
  contentClassName,
  noPadding = false,
}: AdminPageSectionProps) {
  const hasHeader = Boolean(title || description || Icon || badge || actions);

  return (
    <section
      className={cn(
        'rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] text-[var(--admin-text-body)] shadow-sm transition-shadow duration-200',
        className,
      )}
    >
      {hasHeader && (
        <div
          className={cn(
            'flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 sm:px-6 border-b border-[var(--admin-border-subtle)]',
            headerClassName,
          )}
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            {Icon && (
              <div className="w-9 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-amber-soft)] border border-[var(--admin-status-warning-border)] text-[var(--admin-accent-amber)] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              {title && (
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-bold text-[var(--admin-text-heading)] leading-snug">
                    {title}
                  </h2>
                  {badge}
                </div>
              )}
              {description && (
                <div className="text-xs text-[var(--admin-text-muted)] mt-0.5 leading-relaxed">
                  {description}
                </div>
              )}
            </div>
          </div>

          {actions && (
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {actions}
            </div>
          )}
        </div>
      )}

      <div className={cn(!noPadding && 'p-5 sm:p-6', contentClassName)}>
        {children}
      </div>
    </section>
  );
}
