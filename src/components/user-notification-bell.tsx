import { formatDistanceToNow } from "date-fns";
import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Coins,
  ExternalLink,
  Megaphone,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useUserNotifications, type UnifiedNotification } from "@/hooks/use-user-notifications";
import { cn, safeHref } from "@/lib/utils";

function iconFor(kind: string) {
  if (kind.startsWith("broadcast")) return Megaphone;
  if (kind === "xp-adjustment") return Coins;
  if (kind === "message" || kind === "admin_message") return MessageSquare;
  return Sparkles;
}

export function UserNotificationBell() {
  const { notifications, unreadCount, markRead, markAllRead, refresh } = useUserNotifications();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const handleOpen = () => {
    setOpen(true);
    void refresh();
  };

  const handleSelect = (n: UnifiedNotification) => {
    markRead(n.id, n.source);
    const safe = n.link ? safeHref(n.link) : undefined;
    if (!safe) return;
    setOpen(false);
    if (safe.startsWith("/")) {
      void navigate({ to: safe as "/" });
    } else {
      window.open(safe, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Open notifications"
        className="s2e-bell-btn relative inline-flex size-9 items-center justify-center rounded-xl text-slate-500 transition-all duration-200 hover:bg-sky-500/15 hover:text-sky-600 hover:ring-1 hover:ring-sky-400/45 hover:scale-110 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_-4px_rgba(14,165,233,0.3)] active:scale-90 dark:text-slate-400 dark:hover:bg-sky-400/20 dark:hover:text-sky-300"
      >
        <Bell className="s2e-bell-icon size-4" />
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center">
            <span
              aria-hidden="true"
              className="s2e-live-beacon absolute inline-flex h-full w-full rounded-full bg-brand-gold opacity-70"
            />
            <span className="relative flex size-4 items-center justify-center rounded-full bg-brand-gold text-[9px] font-bold text-white shadow-sm">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          </span>
        )}
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Notifications</SheetTitle>
            <SheetDescription>
              Announcements, broadcasts, messages, and XP updates from Study2Earn
            </SheetDescription>
          </SheetHeader>
          {notifications.length > 0 && unreadCount > 0 && (
            <div className="mt-4 flex justify-end">
              <Button variant="ghost" size="sm" onClick={markAllRead}>
                Mark all read
              </Button>
            </div>
          )}
          <div
            className="mt-2 space-y-2 overflow-y-auto pr-1"
            style={{ maxHeight: "calc(100vh - 12rem)" }}
          >
            {notifications.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">No notifications yet.</p>
            ) : (
              notifications.map((n) => {
                const Icon = iconFor(n.kind);
                const isBroadcast = n.kind.startsWith("broadcast");
                return (
                  <button
                    key={`${n.source}-${n.id}`}
                    type="button"
                    onClick={() => handleSelect(n)}
                    className={cn(
                      "w-full rounded-xl border p-4 text-left transition-all hover:shadow-sm cursor-pointer",
                      !n.read
                        ? "border-sky-300/80 bg-sky-50/70 hover:bg-sky-50 dark:border-sky-700/60 dark:bg-sky-950/35 dark:hover:bg-sky-950/55"
                        : "border-slate-200/80 bg-white hover:bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                          isBroadcast
                            ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                            : !n.read
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                              : "bg-slate-100 text-slate-400 dark:bg-slate-800",
                        )}
                      >
                        <Icon className="size-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                            {n.title}
                          </p>
                          {!n.read && (
                            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-sky-500" />
                          )}
                        </div>
                        {n.body && (
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {n.body}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                          <span>
                            {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                          </span>
                          {n.link && (
                            <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400">
                              Open <ExternalLink className="size-2.5" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
