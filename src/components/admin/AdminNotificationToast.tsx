"use client";

import React, { createContext, useContext, useCallback } from "react";
import { toast } from "sonner";

export interface AdminNotificationItem {
  id: string;
  name: string;
  description: string;
  icon?: string | React.ReactNode;
  color?: string;
  time?: string;
  duration?: number;
}

interface AdminNotificationContextValue {
  notifications: AdminNotificationItem[];
  showNotification: (item: Omit<AdminNotificationItem, "id" | "time">) => void;
  dismiss: (id: string) => void;
  notify: {
    error: (name: string, description: string, duration?: number) => void;
    success: (name: string, description: string, duration?: number) => void;
    warning: (name: string, description: string, duration?: number) => void;
    info: (name: string, description: string, duration?: number) => void;
  };
}

const AdminNotificationContext = createContext<AdminNotificationContextValue | null>(null);

const fallbackNotify = {
  error: (name: string, description: string, duration?: number) => {
    toast.error(name, { description, duration: duration || 4000 });
  },
  success: (name: string, description: string, duration?: number) => {
    toast.success(name, { description, duration: duration || 4000 });
  },
  warning: (name: string, description: string, duration?: number) => {
    toast.warning(name, { description, duration: duration || 4000 });
  },
  info: (name: string, description: string, duration?: number) => {
    toast.info(name, { description, duration: duration || 4000 });
  },
};

export function useAdminNotification(): AdminNotificationContextValue {
  const ctx = useContext(AdminNotificationContext);
  if (!ctx) {
    return {
      notifications: [],
      showNotification: (item) => {
        toast(item.name, { description: item.description, duration: item.duration || 4000 });
      },
      dismiss: (id: string) => {
        toast.dismiss(id);
      },
      notify: fallbackNotify,
    };
  }
  return ctx;
}

export function AdminNotificationProvider({ children }: { children: React.ReactNode }) {
  const dismiss = useCallback((id: string) => {
    toast.dismiss(id);
  }, []);

  const showNotification = useCallback(
    ({ name, description, duration = 4000 }: Omit<AdminNotificationItem, "id" | "time">) => {
      toast(name, { description, duration });
    },
    []
  );

  const notify = {
    error: useCallback((name: string, description: string, duration?: number) => {
      toast.error(name, { description, duration: duration || 4000 });
    }, []),
    success: useCallback((name: string, description: string, duration?: number) => {
      toast.success(name, { description, duration: duration || 4000 });
    }, []),
    warning: useCallback((name: string, description: string, duration?: number) => {
      toast.warning(name, { description, duration: duration || 4000 });
    }, []),
    info: useCallback((name: string, description: string, duration?: number) => {
      toast.info(name, { description, duration: duration || 4000 });
    }, []),
  };

  return (
    <AdminNotificationContext.Provider value={{ notifications: [], showNotification, dismiss, notify }}>
      {children}
    </AdminNotificationContext.Provider>
  );
}

export default AdminNotificationProvider;
