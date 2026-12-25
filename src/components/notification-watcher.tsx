import { useEffect } from "react";
import { toast } from "sonner";

import { showBroadcastPopup } from "@/components/broadcast-popup";
import { useAuth } from "@/hooks/use-auth";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useNotificationPrefs } from "@/hooks/use-notification-prefs";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { useWithdrawals } from "@/hooks/use-withdrawals";
import { listNotificationsFn, markNotificationsReadFn } from "@/lib/api/hub.functions";
import { unwrap } from "@/lib/api/client";
import {
  categoryFromNotifKind,
  defaultSoundForCategory,
  installSoundUnlock,
  playNotificationSound,
} from "@/lib/notification-sound";
import {
  markStreakWarnedToday,
  readPoppedNotificationIds,
  readSeenWithdrawalStatuses,
  sendBrowserNotification,
  wasStreakWarnedToday,
  writePoppedNotificationIds,
  writeSeenWithdrawalStatuses,
} from "@/lib/notification-store";
import type { WithdrawalStatus } from "@/lib/withdrawal-data";

const STATUS_MESSAGES: Partial<
  Record<WithdrawalStatus, { title: string; tone: "success" | "error" }>
> = {
  approved: { title: "Withdrawal approved", tone: "success" },
  paid: { title: "Withdrawal paid", tone: "success" },
  rejected: { title: "Withdrawal rejected", tone: "error" },
};

const POPUP_POLL_MS = 25_000;
const FRESH_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Invisible component mounted at the root. Watches for live broadcast messages,
 * withdrawal status changes, and expiring streaks — surfacing animated popups
 * with Web Audio notification chimes (when sound is enabled) and optional
 * browser system notifications.
 */
export function NotificationWatcher() {
  const { loggedIn, user } = useAuth();
  const { user: serverUser } = usePlatformSession();
  const { myRequests } = useWithdrawals();
  const { getRecentAttempts } = useExamProgress();
  const { prefs, togglePref } = useNotificationPrefs();
  const soundEnabled = prefs.sound !== false;
  const serverUserId = serverUser?.id;

  // Unlock Web Audio cleanly on first click/tap/keydown
  useEffect(() => {
    installSoundUnlock();
  }, []);

  // Poll server notifications & pop up newly arrived unread broadcasts with sound
  useEffect(() => {
    if (!serverUserId) return;
    let cancelled = false;

    const check = async () => {
      if (cancelled || document.visibilityState !== "visible") return;
      try {
        const res = await unwrap(listNotificationsFn({ data: { page: 1, pageSize: 15 } }));
        if (cancelled) return;
        const { seeded, ids } = readPoppedNotificationIds();
        const seenSet = new Set(ids);
        const now = Date.now();
        const unreadFresh = res.items.filter(
          (n) =>
            !n.read &&
            !seenSet.has(n.id) &&
            now - new Date(n.createdAt).getTime() <= FRESH_WINDOW_MS,
        );

        // Remember every returned ID so old notifications never pop up later
        const nextIds = [...ids, ...res.items.map((n) => n.id)];

        // On first visit show at most 1 recent unread popup; on live polls show up to 2
        const toPop = unreadFresh.slice(0, seeded ? 2 : 1);
        if (toPop.length > 0 || !seeded) {
          writePoppedNotificationIds(nextIds);
        }

        for (const n of toPop) {
          const category = categoryFromNotifKind(n.kind);
          const soundTone = defaultSoundForCategory(category);
          showBroadcastPopup(
            {
              id: n.id,
              title: n.title,
              body: n.body ?? "",
              category,
              link: n.link,
              soundTone,
            },
            {
              soundEnabled,
              onToggleSound: () => togglePref("sound"),
              onOpen: () => {
                void markNotificationsReadFn({ data: { ids: [n.id] } }).catch(() => undefined);
              },
            },
          );
          sendBrowserNotification(`Study2Earn — ${n.title}`, n.body ?? "");
        }
      } catch {
        /* stay quiet when offline */
      }
    };

    void check();
    const timer = window.setInterval(() => void check(), POPUP_POLL_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [serverUserId, soundEnabled, togglePref]);

  // Withdrawal status transitions → "Withdrawal & reward updates" pref
  useEffect(() => {
    if (!loggedIn || !user) return;
    const seen = readSeenWithdrawalStatuses();
    const next: Record<string, string> = { ...seen };
    let changed = false;

    for (const req of myRequests) {
      const previous = seen[req.id];
      next[req.id] = req.status;
      if (previous === req.status) continue;
      changed = true;
      if (previous === undefined) continue;
      const message = STATUS_MESSAGES[req.status];
      if (!message || !prefs.rewards) continue;

      const body =
        req.status === "rejected"
          ? `${req.amountEtb} ETB to ${req.bankName} was rejected${req.adminNote ? ` — ${req.adminNote}` : ""}. Your XP has been released.`
          : req.status === "paid"
            ? `${req.amountEtb} ETB has been sent to your ${req.bankName} account.`
            : `${req.amountEtb} ETB to ${req.bankName} was approved and is being processed.`;

      if (message.tone === "success") {
        toast.success(message.title, { description: body });
        if (soundEnabled) playNotificationSound("bell");
      } else {
        toast.error(message.title, { description: body });
        if (soundEnabled) playNotificationSound("alert");
      }
      sendBrowserNotification(`Study2Earn — ${message.title}`, body);
    }

    if (changed) writeSeenWithdrawalStatuses(next);
  }, [loggedIn, user, myRequests, prefs.rewards, soundEnabled]);

  // Streak about to break → "Streak warning" pref, at most once per day
  useEffect(() => {
    if (!loggedIn || !prefs.streakWarning || wasStreakWarnedToday()) return;
    const attempts = getRecentAttempts(50);
    const days = new Set(attempts.map((a) => a.date.slice(0, 10)));
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const studiedToday = days.has(today.toISOString().slice(0, 10));
    const studiedYesterday = days.has(yesterday.toISOString().slice(0, 10));

    if (studiedYesterday && !studiedToday) {
      markStreakWarnedToday();
      const body =
        "You studied yesterday — take one quick mock exam today to keep your streak alive.";
      toast.warning("Your streak ends today", { description: body });
      if (soundEnabled) playNotificationSound("chime");
      sendBrowserNotification("Study2Earn — Your streak ends today", body);
    }
  }, [loggedIn, prefs.streakWarning, getRecentAttempts, soundEnabled]);

  return null;
}
