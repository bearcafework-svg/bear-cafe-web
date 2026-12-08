import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AdminPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  itemLabel?: string;
  className?: string;
}

/**
 * Standardized Admin pagination bar.
 * Uses compact 32px (h-8) controls, 12px radius, and smart ellipsis.
 */
export function AdminPagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  itemLabel = 'รายการ',
  className,
}: AdminPaginationProps) {
  if (totalPages <= 1) return null;

  const safeCurrent = Math.min(Math.max(1, currentPage), totalPages);

  const pageTokens = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter((p) => {
      if (totalPages <= 5) return true;
      if (p === 1 || p === totalPages) return true;
      return Math.abs(p - safeCurrent) <= 1;
    })
    .reduce<(number | 'ellipsis')[]>((acc, p, i, arr) => {
      if (i > 0 && p - arr[i - 1] > 1) {
        acc.push('ellipsis');
      }
      acc.push(p);
      return acc;
    }, []);

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[var(--admin-border-subtle)]',
        className,
      )}
    >
      <p className="text-xs text-[var(--admin-text-muted)]">
        หน้า <span className="font-semibold text-[var(--admin-text-body)]">{safeCurrent}</span> / {totalPages}
        {totalItems !== undefined && (
          <span> ({totalItems.toLocaleString('th-TH')} {itemLabel})</span>
        )}
      </p>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onPageChange(Math.max(1, safeCurrent - 1))}
          disabled={safeCurrent <= 1}
          className="h-8 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-medium gap-1"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">ก่อนหน้า</span>
        </Button>

        {pageTokens.map((token, idx) =>
          token === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-xs text-[var(--admin-text-muted)] select-none"
            >
              …
            </span>
          ) : (
            <Button
              key={token}
              type="button"
              variant={safeCurrent === token ? 'default' : 'outline'}
              size="sm"
              onClick={() => onPageChange(token)}
              className={cn(
                'h-8 w-8 p-0 rounded-[var(--admin-radius-control)] text-xs font-semibold',
                safeCurrent !== token &&
                  'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)]',
              )}
            >
              {token}
            </Button>
          ),
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onPageChange(Math.min(totalPages, safeCurrent + 1))}
          disabled={safeCurrent >= totalPages}
          className="h-8 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-medium gap-1"
        >
          <span className="hidden sm:inline">ถัดไป</span>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
