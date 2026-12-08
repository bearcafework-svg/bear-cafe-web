import React from 'react';
import { cn } from '@/lib/utils';
import { AdminSkeletonRows } from './AdminSkeleton';

export const AdminTable = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement>
>(({ className, ...props }, ref) => (
  <table
    ref={ref}
    className={cn('w-full border-collapse text-left text-sm', className)}
    {...props}
  />
));
AdminTable.displayName = 'AdminTable';

export const AdminTableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead
    ref={ref}
    className={cn(
      'bg-[var(--admin-surface-subtle)] border-b border-[var(--admin-border-default)]',
      className,
    )}
    {...props}
  />
));
AdminTableHeader.displayName = 'AdminTableHeader';

export const AdminTableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn('divide-y divide-[var(--admin-border-subtle)]', className)}
    {...props}
  />
));
AdminTableBody.displayName = 'AdminTableBody';

export const AdminTableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement> & { clickable?: boolean }
>(({ className, clickable, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn(
      'transition-colors duration-150 hover:bg-[var(--admin-surface-subtle)]/40',
      clickable && 'cursor-pointer',
      className,
    )}
    {...props}
  />
));
AdminTableRow.displayName = 'AdminTableRow';

export const AdminTableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      'py-3 px-4 text-xs font-semibold text-[var(--admin-text-heading)] whitespace-nowrap align-middle',
      className,
    )}
    {...props}
  />
));
AdminTableHead.displayName = 'AdminTableHead';

export const AdminTableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn(
      'py-3 px-4 text-sm text-[var(--admin-text-body)] align-middle',
      className,
    )}
    {...props}
  />
));
AdminTableCell.displayName = 'AdminTableCell';

interface AdminDataTableProps {
  children: React.ReactNode;
  loading?: boolean;
  skeletonRows?: number;
  isEmpty?: boolean;
  emptyState?: React.ReactNode;
  pagination?: React.ReactNode;
  className?: string;
}

/**
 * Self-contained Admin data table shell with responsive horizontal scroll,
 * built-in loading skeleton, empty state, and optional pagination bar.
 * Does not rely on global CSS table overrides.
 */
export function AdminDataTable({
  children,
  loading = false,
  skeletonRows = 6,
  isEmpty = false,
  emptyState,
  pagination,
  className,
}: AdminDataTableProps) {
  if (loading) {
    return (
      <div
        className={cn(
          'rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden',
          className,
        )}
      >
        <AdminSkeletonRows count={skeletonRows} />
      </div>
    );
  }

  if (isEmpty && emptyState) {
    return (
      <div
        className={cn(
          'rounded-[var(--admin-radius-card)] border border-dashed border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]/60',
          className,
        )}
      >
        {emptyState}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        className={cn(
          'rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden',
          className,
        )}
      >
        <div className="overflow-x-auto">{children}</div>
      </div>
      {pagination}
    </div>
  );
}
