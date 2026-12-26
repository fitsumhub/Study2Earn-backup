import { useCallback, useEffect, useMemo, useState } from "react";

import { useAuth } from "@/hooks/use-auth";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { listNotificationsFn, markNotificationsReadFn } from "@/lib/api/hub.functions";
import { unwrap } from "@/lib/api/client";
import type { NotificationDto } from "@/lib/platform/types";
import {
  markAllUserNotificationsRead,
  markUserNotificationRead,
  readUserNotifications,
  subscribeUserNotifications,
  type UserNotification,
} from "@/lib/user-notifications-store";

export type UnifiedNotification = {
  id: string;
  source: "server" | "local";
  kind: string;
  title: string;
  body: string;
  link?: string | null;
  read: boolean;
  createdAt: string;
};

/**
 * Live notification inbox merging real server notifications (broadcasts, staff messages, system
 * alerts) with browser-local notifications (instant XP adjustments).
 */
export function useUserNotifications() {
  const { user } = useAuth();
  const { user: serverUser } = usePlatformSession();
  const userId = user?.id;
  const serverUserId = serverUser?.id;

  const [localItems, setLocalItems] = useState<UserNotification[]>([]);
  const [serverItems, setServerItems] = useState<NotificationDto[]>([]);

  useEffect(() => {
    if (!userId) {
      setLocalItems([]);
      return;
    }
    setLocalItems(readUserNotifications(userId));
    return subscribeUserNotifications(() => setLocalItems(readUserNotifications(userId)));
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!serverUserId) {
      setServerItems([]);
      return;
    }
    try {
      const res = await unwrap(listNotificationsFn({ data: { page: 1, pageSize: 30 } }));
      setServerItems(res.items);
    } catch {
      /* fail silently — keep last known list */
    }
  }, [serverUserId]);

  useEffect(() => {
    if (!serverUserId) {
      setServerItems([]);
      return;
    }
    void refresh();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60_000);
    return () => window.clearInterval(id);
  }, [serverUserId, refresh]);

  const notifications = useMemo<UnifiedNotification[]>(() => {
    const mappedServer: UnifiedNotification[] = serverItems.map((n) => ({
      id: n.id,
      source: "server",
      kind: n.kind,
      title: n.title,
      body: n.body ?? "",
      link: n.link,
      read: n.read,
      createdAt: n.createdAt,
    }));
    const mappedLocal: UnifiedNotification[] = localItems.map((n) => ({
      id: n.id,
      source: "local",
      kind: n.kind,
      title: n.title,
      body: n.body,
      link: null,
      read: n.read,
      createdAt: n.createdAt,
    }));
    return [...mappedServer, ...mappedLocal].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [serverItems, localItems]);

  const markRead = useCallback(
    (id: string, source: "server" | "local" = "local") => {
      if (source === "server") {
        setServerItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
        void markNotificationsReadFn({ data: { ids: [id] } }).catch(() => undefined);
      } else if (userId) {
        markUserNotificationRead(userId, id);
      }
    },
    [userId],
  );

  const markAllRead = useCallback(() => {
    if (userId) markAllUserNotificationsRead(userId);
    if (serverUserId) {
      setServerItems((prev) => prev.map((n) => ({ ...n, read: true })));
      void markNotificationsReadFn({ data: { ids: "all" } }).catch(() => undefined);
    }
  }, [userId, serverUserId]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return { notifications, unreadCount, markRead, markAllRead, refresh };
}
