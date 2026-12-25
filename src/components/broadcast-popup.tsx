import {
  Bell,
  ExternalLink,
  Megaphone,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  ClipboardCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  playNotificationSound,
  soundToneLabel,
  type NotificationSoundTone,
} from "@/lib/notification-sound";
import { BROADCAST_CATEGORY_META, type BroadcastCategory } from "@/lib/platform/broadcast-schemas";
import { cn, safeHref } from "@/lib/utils";

export type BroadcastPopupPayload = {
  id?: string;
  title: string;
  body: string;
  category: BroadcastCategory;
  link?: string | null;
  soundTone?: NotificationSoundTone;
  isPreview?: boolean;
};

const CATEGORY_ICON: Record<BroadcastCategory, typeof Megaphone> = {
  announcement: Megaphone,
  update: Sparkles,
  exam: ClipboardCheck,
  reward: Bell,
  maintenance: Wrench,
};

const CATEGORY_ACCENT: Record<BroadcastCategory, { bar: string; iconBg: string; border: string }> =
  {
    announcement: {
      bar: "from-sky-500 via-blue-500 to-cyan-400",
      iconBg: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
      border: "border-sky-500/35",
    },
    update: {
      bar: "from-indigo-500 via-violet-500 to-sky-400",
      iconBg: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
      border: "border-indigo-500/35",
    },
    exam: {
      bar: "from-violet-500 via-purple-500 to-fuchsia-400",
      iconBg: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
      border: "border-violet-500/35",
    },
    reward: {
      bar: "from-amber-500 via-yellow-400 to-emerald-500",
      iconBg: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      border: "border-amber-500/40",
    },
    maintenance: {
      bar: "from-rose-500 via-orange-500 to-amber-400",
      iconBg: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
      border: "border-rose-500/40",
    },
  };

export function BroadcastPopupCard({
  payload,
  soundEnabled = true,
  onToggleSound,
  onOpen,
  onDismiss,
}: {
  payload: BroadcastPopupPayload;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onOpen?: () => void;
  onDismiss: () => void;
}) {
  const Icon = CATEGORY_ICON[payload.category] ?? Megaphone;
  const accent = CATEGORY_ACCENT[payload.category] ?? CATEGORY_ACCENT.announcement;
  const meta = BROADCAST_CATEGORY_META[payload.category] ?? BROADCAST_CATEGORY_META.announcement;
  const href = payload.link?.trim() ? safeHref(payload.link.trim()) : null;
  const isInternal = Boolean(payload.link?.trim().startsWith("/"));
  const tone = payload.soundTone ?? "chime";

  return (
    <div
      role="alert"
      className={cn(
        "relative w-[min(92vw,390px)] overflow-hidden rounded-2xl border bg-white/95 p-4 text-slate-900 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.28)] backdrop-blur-xl animate-in slide-in-from-top-4 fade-in duration-300 dark:bg-slate-950/95 dark:text-slate-100",
        accent.border,
      )}
    >
      <div
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", accent.bar)}
      />

      <div className="flex items-start gap-3">
        <div
          className={cn(
            "relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl",
            accent.iconBg,
          )}
        >
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-xl ring-2 ring-current opacity-20 animate-ping"
          />
          <Icon className="size-4.5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 pr-6">
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                meta.badgeClass,
              )}
            >
              {meta.label}
            </span>
            {payload.isPreview && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
                Preview
              </span>
            )}
            <span className="ml-auto text-[10px] font-medium text-muted-foreground">
              {soundEnabled && tone !== "silent" ? soundToneLabel(tone) : "Muted"}
            </span>
          </div>

          <p className="mt-1.5 text-sm font-bold leading-snug text-slate-900 dark:text-white">
            {payload.title}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
            {payload.body}
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {href && (
                <a
                  href={href}
                  target={isInternal ? undefined : "_blank"}
                  rel={isInternal ? undefined : "noopener noreferrer"}
                  onClick={() => {
                    onOpen?.();
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  Open <ExternalLink className="size-3" />
                </a>
              )}
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex cursor-pointer items-center rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                Dismiss
              </button>
            </div>

            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={
                  soundEnabled ? "Mute notification sounds" : "Unmute notification sounds"
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                    Sound on
                  </>
                ) : (
                  <>
                    <VolumeX className="size-3.5" />
                    Muted
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close popup notification"
          className="absolute right-2.5 top-2.5 cursor-pointer rounded-lg p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

/** Shows the animated popup notification and optionally plays the matching Web Audio chime. */
export function showBroadcastPopup(
  payload: BroadcastPopupPayload,
  opts: {
    soundEnabled?: boolean;
    onToggleSound?: () => void;
    onOpen?: () => void;
    duration?: number;
  } = {},
) {
  const soundEnabled = opts.soundEnabled !== false;
  const tone = payload.soundTone ?? "chime";
  if (soundEnabled && tone !== "silent") {
    playNotificationSound(tone);
  }
  return toast.custom(
    (id) => (
      <BroadcastPopupCard
        payload={payload}
        soundEnabled={soundEnabled}
        onToggleSound={opts.onToggleSound}
        onOpen={opts.onOpen}
        onDismiss={() => toast.dismiss(id)}
      />
    ),
    {
      duration: opts.duration ?? 9000,
      position: "top-right",
    },
  );
}
