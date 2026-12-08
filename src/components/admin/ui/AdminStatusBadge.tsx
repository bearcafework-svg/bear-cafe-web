import React from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Info,
  Crown,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type AdminStatusBadgeVariant =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'open'
  | 'investigating'
  | 'resolved'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'owner'
  | 'neutral';

interface AdminStatusBadgeProps {
  variant?: AdminStatusBadgeVariant;
  icon?: React.ReactNode;
  showDefaultIcon?: boolean;
  size?: 'sm' | 'md';
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<AdminStatusBadgeVariant, string> = {
  approved:
    'bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success)] border-[var(--admin-status-success-border)]',
  resolved:
    'bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success)] border-[var(--admin-status-success-border)]',
  success:
    'bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success)] border-[var(--admin-status-success-border)]',

  pending:
    'bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning)] border-[var(--admin-status-warning-border)]',
  warning:
    'bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning)] border-[var(--admin-status-warning-border)]',
  owner:
    'bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning)] border-[var(--admin-status-warning-border)]',

  rejected:
    'bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger)] border-[var(--admin-status-danger-border)]',
  danger:
    'bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger)] border-[var(--admin-status-danger-border)]',

  open:
    'bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info)] border-[var(--admin-status-info-border)]',
  investigating:
    'bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info)] border-[var(--admin-status-info-border)]',
  info:
    'bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info)] border-[var(--admin-status-info-border)]',

  neutral:
    'bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] border-[var(--admin-border-default)]',
};

const DEFAULT_ICONS: Partial<Record<AdminStatusBadgeVariant, React.ReactNode>> = {
  approved: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  resolved: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  success: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  pending: <Clock className="w-3.5 h-3.5 shrink-0" />,
  warning: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
  owner: <Crown className="w-3.5 h-3.5 shrink-0" />,
  rejected: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  danger: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  open: <Info className="w-3.5 h-3.5 shrink-0" />,
  investigating: <Search className="w-3.5 h-3.5 shrink-0" />,
  info: <Info className="w-3.5 h-3.5 shrink-0" />,
};

/**
 * Unified pill status badge for Bear Café Admin.
 * Minimum 12px font size, consistent rounded-full pill shape, semantic tokens.
 */
export function AdminStatusBadge({
  variant = 'neutral',
  icon,
  showDefaultIcon = false,
  size = 'md',
  children,
  className,
}: AdminStatusBadgeProps) {
  const renderedIcon = icon ?? (showDefaultIcon ? DEFAULT_ICONS[variant] : null);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border text-xs font-semibold leading-none whitespace-nowrap transition-colors duration-150',
        size === 'sm' ? 'px-2 py-1' : 'px-2.5 py-1',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {renderedIcon}
      <span>{children}</span>
    </span>
  );
}
