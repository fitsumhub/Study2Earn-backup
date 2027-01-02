import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useAuth } from "@/hooks/use-auth";
import { READING_KEY } from "@/hooks/use-reading-time";
import { useRefreshWallet, useServerUser } from "@/hooks/use-server-account";
import { errorMessage, unwrap } from "@/lib/api/client";
import { readingBeatFn, readingSummaryFn } from "@/lib/api/money.functions";
import { addReadingSeconds, penalizeReadingSeconds, readingDayKey } from "@/lib/reading-time-store";
import { addBookReadingSeconds } from "@/lib/library-store";
import { readIntegrityRules, recordIntegrityEvent } from "@/lib/integrity-store";

const TICK_SECONDS = 30;

type Summary = Extract<Awaited<ReturnType<typeof readingSummaryFn>>, { ok: true }>["data"];

/**
 * While a PDF is open and in view, tells the server every half minute that reading is going on.
 * The server keeps the clock and pays the XP; the browser cannot name a number of seconds.
 * Pass bookId to also keep the per-book progress bar.
 *
 * Anti-abuse: honours the `idleReading` integrity rule. If the student stops interacting for longer
 * than the configured timeout, the messages stop, so the time is not counted, and a violation is
 * logged so admins can see it.
 */
export function useReadingTimer(active: boolean, bookId?: string, bookName?: string) {
  const { loggedIn, user } = useAuth();
  const userId = loggedIn && user ? user.id : "";
  const userName = loggedIn && user ? user.name : "";
  const serverId = useServerUser().user?.id;
  const qc = useQueryClient();
  const refreshWallet = useRefreshWallet();
  const activeRef = useRef(active);
  activeRef.current = active;

  const lastActivity = useRef(Date.now());
  const idleStruck = useRef(false);
  const warned = useRef(false);

  useEffect(() => {
    if (!userId || !active) return;

    /** `start` resets the server's clock, so time away from the page is never counted. */
    const beat = async (start: boolean) => {
      if (!serverId) return;
      try {
        const state = await unwrap(readingBeatFn({ data: { start } }));
        warned.current = false;
        qc.setQueryData<Summary>([...READING_KEY, serverId], (old) =>
          old
            ? {
                ...old,
                totalSeconds: state.totalSeconds,
                secondsToNextXp: state.secondsToNextXp,
                xpPerBlock: state.xpPerBlock,
                blockMinutes: state.blockMinutes,
                days: [
                  { day: readingDayKey(), seconds: state.todaySeconds },
                  ...old.days.filter((d) => d.day !== readingDayKey()),
                ],
              }
            : old,
        );
        if (state.xpEarned > 0) {
          toast.success(`+${state.xpEarned} XP for ${state.blockMinutes} minutes of reading`);
          void refreshWallet();
        }
      } catch (e) {
        if (!warned.current) {
          warned.current = true;
          toast.error("Reading time isn't being counted right now", {
            description: errorMessage(e),
          });
        }
      }
    };

    // Any real interaction counts as "still reading" and resets the idle clock.
    const markActive = () => {
      lastActivity.current = Date.now();
      idleStruck.current = false;
    };
    lastActivity.current = Date.now();
    idleStruck.current = false;
    const activityEvents: (keyof WindowEventMap)[] = [
      "pointerdown",
      "pointermove",
      "keydown",
      "wheel",
      "touchstart",
      "click",
    ];
    for (const ev of activityEvents) window.addEventListener(ev, markActive, { passive: true });
    window.addEventListener("scroll", markActive, { passive: true, capture: true });

    const tick = () => {
      if (!activeRef.current || document.visibilityState !== "visible") return;

      const rules = readIntegrityRules();
      const idle = rules.idleReading;
      if (idle.enabled) {
        const idleMs = Date.now() - lastActivity.current;
        if (idleMs >= idle.threshold * 60_000) {
          // Student has walked away — do NOT count this time.
          if (!idleStruck.current) {
            idleStruck.current = true;
            const removedSeconds = Math.round(idle.penalty * 60);
            if (removedSeconds > 0) penalizeReadingSeconds(userId, removedSeconds);
            recordIntegrityEvent({
              rule: "idleReading",
              student: userName || "A student",
              detail: `Idle ${idle.threshold}m while "${bookName ?? "a book"}" was open — counting paused`,
              penalty: idle.penalty,
              severity: "medium",
            });
          }
          return;
        }
      }

      void beat(false);
      // This device's own record: the admin analytics on this browser and the per-book bar.
      addReadingSeconds(userId, TICK_SECONDS);
      if (bookId) addBookReadingSeconds(userId, bookId, TICK_SECONDS);
    };

    if (document.visibilityState === "visible") void beat(true);
    const interval = window.setInterval(tick, TICK_SECONDS * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible" && activeRef.current) {
        markActive();
        void beat(true);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      for (const ev of activityEvents) window.removeEventListener(ev, markActive);
      window.removeEventListener("scroll", markActive, { capture: true } as EventListenerOptions);
    };
  }, [userId, userName, serverId, active, bookId, bookName, qc, refreshWallet]);
}
