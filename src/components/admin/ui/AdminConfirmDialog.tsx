import React, { useLayoutEffect } from 'react';
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AdminConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  variant?: 'destructive' | 'warning' | 'default';
  icon?: React.ReactNode;
}

/**
 * Standardized Admin confirmation dialog for destructive / moderation actions.
 * Radius 20px modal, 36px (h-9) controls, Bear Café warm surface tokens.
 */
export function AdminConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  onConfirm,
  loading = false,
  variant = 'destructive',
  icon,
}: AdminConfirmDialogProps) {
  // Blur any focused background element before Radix applies aria-hidden to #root
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [open]);

  const defaultIcon =
    variant === 'destructive' ? (
      <Trash2 className="w-5 h-5" />
    ) : (
      <AlertTriangle className="w-5 h-5" />
    );

  const iconBoxClasses =
    variant === 'destructive'
      ? 'bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger)] border-[var(--admin-status-danger-border)]'
      : variant === 'warning'
      ? 'bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning)] border-[var(--admin-status-warning-border)]'
      : 'bg-[var(--admin-accent-amber-soft)] text-[var(--admin-accent-amber)] border-[var(--admin-status-warning-border)]';

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!loading) onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent className="max-w-md rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-6">
        <AlertDialogHeader>
          <div className="flex items-start gap-3 text-left">
            <div
              className={cn(
                'w-10 h-10 rounded-[var(--admin-radius-control)] border flex items-center justify-center shrink-0',
                iconBoxClasses,
              )}
            >
              {icon ?? defaultIcon}
            </div>
            <div className="space-y-1.5 min-w-0">
              <AlertDialogTitle className="text-base font-bold text-[var(--admin-text-heading)]">
                {title}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-[var(--admin-text-muted)] leading-relaxed">
                {description}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        <AlertDialogFooter className="mt-2 gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-sm font-medium"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant === 'destructive' ? 'destructive' : 'default'}
            onClick={onConfirm}
            disabled={loading}
            className="h-9 rounded-[var(--admin-radius-control)] text-sm font-medium gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
