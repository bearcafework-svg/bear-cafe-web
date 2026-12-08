import React from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface AdminSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  loading?: boolean;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
}

/**
 * Unified Admin search input (36px height, 12px radius, 16px icon, 28px clear control).
 */
export function AdminSearch({
  value,
  onChange,
  placeholder = 'ค้นหา...',
  loading = false,
  className,
  inputClassName,
  ariaLabel,
}: AdminSearchProps) {
  return (
    <div className={cn('relative flex-1 min-w-[180px]', className)}>
      {loading ? (
        <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--admin-accent-amber)] animate-spin pointer-events-none" />
      ) : (
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--admin-text-muted)] pointer-events-none" />
      )}
      <Input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={cn(
          '!pl-9 !pr-8 h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-sm text-[var(--admin-text-body)] placeholder:text-[var(--admin-text-muted)] focus-visible:ring-2 focus-visible:ring-[var(--admin-accent-amber)]/25 focus-visible:border-[var(--admin-accent-amber)]/60 transition-colors duration-150',
          inputClassName,
        )}
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="ล้างคำค้นหา"
          className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] hover:bg-[var(--admin-surface-subtle)] transition-colors duration-150"
          onClick={() => onChange('')}
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      )}
    </div>
  );
}
