import React from 'react';
import { cn } from '@/lib/utils';

interface AdminSkeletonProps {
  className?: string;
}

export function AdminSkeleton({ className }: AdminSkeletonProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] animate-pulse',
        className,
      )}
    />
  );
}

interface AdminSkeletonCardsProps {
  count?: number;
  className?: string;
}

export function AdminSkeletonCards({ count = 6, className }: AdminSkeletonCardsProps) {
  return (
    <div
      className={cn('grid gap-4', className)}
      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))' }}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-card)] p-4 space-y-3"
        >
          <div className="flex items-center gap-3">
            <AdminSkeleton className="w-9 h-9 rounded-[var(--admin-radius-control)] shrink-0" />
            <div className="flex-1 space-y-1.5">
              <AdminSkeleton className="h-3.5 w-3/4" />
              <AdminSkeleton className="h-3 w-1/2" />
            </div>
          </div>
          <div className="space-y-2">
            <AdminSkeleton className="h-3 w-full" />
            <AdminSkeleton className="h-3 w-5/6" />
          </div>
          <div className="flex gap-2 pt-1">
            <AdminSkeleton className="h-8 w-16" />
            <AdminSkeleton className="h-8 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminSkeletonRows({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2 p-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 px-3 py-2.5 rounded-[var(--admin-radius-control)]"
        >
          <AdminSkeleton className="w-8 h-8 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5">
            <AdminSkeleton className="h-3.5 w-1/3" />
            <AdminSkeleton className="h-3 w-1/4" />
          </div>
          <AdminSkeleton className="h-6 w-16 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function AdminSkeletonTable({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden">
      <div className="bg-[var(--admin-surface-subtle)] px-4 py-3 grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, c) => (
          <AdminSkeleton key={c} className="h-3.5 w-2/3" />
        ))}
      </div>
      <div className="divide-y divide-[var(--admin-border-subtle)]">
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="px-4 py-3.5 grid gap-4 items-center"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, c) => (
              <AdminSkeleton key={c} className={cn('h-4', c === 0 ? 'w-4/5' : 'w-3/5')} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
