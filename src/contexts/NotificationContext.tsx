import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type NotificationType = "success" | "info" | "warning" | "error";

export const NOTIFICATION_DURATIONS_MS: Record<NotificationType, number> = {
  success: 3000,
  info: 3500,
  warning: 5000,
  error: 5000,
};

export interface NotificationItem {
  id: string;
  key?: string;
  type: NotificationType;
  title?: string;
  message: string;
  durationMs: number;
  createdAt: number;
}

export interface NotifyOptions {
  type: NotificationType;
  title?: string;
  message: string;
  key?: string;
  durationMs?: number;
}

interface NotificationContextValue {
  notifications: NotificationItem[];
  notify: (options: NotifyOptions) => string;
  notifySuccess: (message: string, title?: string, key?: string) => string;
  notifyInfo: (message: string, title?: string, key?: string) => string;
  notifyWarning: (message: string, title?: string, key?: string) => string;
  notifyError: (message: string, title?: string, key?: string) => string;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

const MAX_VISIBLE_NOTIFICATIONS = 5;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const counterRef = useRef(0);

  const clearTimerForId = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissNotification = useCallback(
    (id: string) => {
      clearTimerForId(id);
      setNotifications((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimerForId]
  );

  const clearNotifications = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      clearTimeout(timer);
    }
    timersRef.current.clear();
    setNotifications([]);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const notify = useCallback(
    (options: NotifyOptions): string => {
      const durationMs =
        options.durationMs && options.durationMs > 0
          ? options.durationMs
          : NOTIFICATION_DURATIONS_MS[options.type];

      const dedupeKey =
        options.key ?? `${options.type}:${options.title ?? ""}:${options.message}`;

      counterRef.current += 1;
      const newId = `toast-${Date.now()}-${counterRef.current}`;

      setNotifications((prev) => {
        const filtered: NotificationItem[] = [];
        for (const item of prev) {
          const itemKey =
            item.key ?? `${item.type}:${item.title ?? ""}:${item.message}`;
          if (itemKey === dedupeKey) {
            clearTimerForId(item.id);
          } else {
            filtered.push(item);
          }
        }

        const nextItem: NotificationItem = {
          id: newId,
          key: dedupeKey,
          type: options.type,
          title: options.title,
          message: options.message,
          durationMs,
          createdAt: Date.now(),
        };

        const combined = [...filtered, nextItem];
        if (combined.length > MAX_VISIBLE_NOTIFICATIONS) {
          const overflowCount = combined.length - MAX_VISIBLE_NOTIFICATIONS;
          for (let i = 0; i < overflowCount; i++) {
            clearTimerForId(combined[i].id);
          }
          return combined.slice(overflowCount);
        }
        return combined;
      });

      const timer = setTimeout(() => {
        timersRef.current.delete(newId);
        setNotifications((prev) => prev.filter((item) => item.id !== newId));
      }, durationMs);
      timersRef.current.set(newId, timer);

      return newId;
    },
    [clearTimerForId]
  );

  const notifySuccess = useCallback(
    (message: string, title?: string, key?: string) =>
      notify({ type: "success", message, title, key }),
    [notify]
  );

  const notifyInfo = useCallback(
    (message: string, title?: string, key?: string) =>
      notify({ type: "info", message, title, key }),
    [notify]
  );

  const notifyWarning = useCallback(
    (message: string, title?: string, key?: string) =>
      notify({ type: "warning", message, title, key }),
    [notify]
  );

  const notifyError = useCallback(
    (message: string, title?: string, key?: string) =>
      notify({ type: "error", message, title, key }),
    [notify]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      notify,
      notifySuccess,
      notifyInfo,
      notifyWarning,
      notifyError,
      dismissNotification,
      clearNotifications,
    }),
    [
      notifications,
      notify,
      notifySuccess,
      notifyInfo,
      notifyWarning,
      notifyError,
      dismissNotification,
      clearNotifications,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within a NotificationProvider.");
  }
  return ctx;
}
