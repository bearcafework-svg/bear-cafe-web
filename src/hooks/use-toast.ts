import * as React from "react";
import { toast as sonnerToast, type ExternalToast } from "sonner";

export interface ToastOptions {
  id?: string | number;
  title?: React.ReactNode;
  description?: React.ReactNode;
  variant?: "default" | "destructive";
  action?: React.ReactNode;
  duration?: number;
  [key: string]: any;
}

/**
 * Polymorphic toast handler that supports both:
 * 1. Traditional shadcn call: toast({ title: "...", description: "...", variant: "destructive" })
 * 2. Sonner-style string call: toast("ข้อความ", { description: "..." })
 */
function toastFn(props: ToastOptions | string, extra?: ExternalToast) {
  if (typeof props === "string") {
    return sonnerToast(props, extra);
  }

  const { title, description, variant, action, duration, ...rest } = props;

  const options: ExternalToast = {
    description,
    duration,
    action: action
      ? {
          label: typeof action === "string" ? action : "ตกลง",
          onClick: () => {},
        }
      : undefined,
    ...rest,
  };

  const message = title || description || "";
  const opt = title && description ? options : { ...options, description: undefined };

  if (variant === "destructive") {
    return sonnerToast.error(message, opt);
  }

  return sonnerToast(message, opt);
}

// Attach all Sonner utility methods to the toast function
export const toast = Object.assign(toastFn, {
  success: sonnerToast.success,
  error: sonnerToast.error,
  info: sonnerToast.info,
  warning: sonnerToast.warning,
  message: sonnerToast.message,
  loading: sonnerToast.loading,
  promise: sonnerToast.promise,
  dismiss: sonnerToast.dismiss,
  custom: sonnerToast.custom,
});

/**
 * Hook backwards-compatible with shadcn `useToast()`
 * Any page calling `const { toast } = useToast()` automatically uses Sonner!
 */
export function useToast() {
  return {
    toast,
    dismiss: (toastId?: string | number) => sonnerToast.dismiss(toastId),
    toasts: [] as any[],
  };
}

export type ToastProps = ToastOptions;
export type ToastActionElement = React.ReactElement;
