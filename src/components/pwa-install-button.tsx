import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Monitor,
  MonitorDown,
  MoreVertical,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  SquarePlus,
  WifiOff,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { BrandMark } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { use3DCardTilt } from "@/hooks/use-3d-card-tilt";
import { usePwaInstall, type PwaPlatform } from "@/hooks/use-pwa-install";
import { triggerClickBurst } from "@/lib/click-burst";
import { cn } from "@/lib/utils";

type PwaInstallButtonProps = {
  className?: string;
  /** "pill" for compact footer/toolbars; "hero" for prominent landing showcase CTAs. */
  variant?: "pill" | "hero";
  label?: string;
};

const INSTALL_FEATURES = [
  { icon: Zap, label: "Instant Launch" },
  { icon: WifiOff, label: "Offline Ready" },
  { icon: Sparkles, label: "Native Feel" },
  { icon: ShieldCheck, label: "Free & Secure" },
] as const;

const PLATFORM_TABS: { id: PwaPlatform; label: string; icon: typeof Smartphone }[] = [
  { id: "android", label: "Android", icon: Smartphone },
  { id: "ios", label: "iPhone / iPad", icon: Smartphone },
  { id: "desktop", label: "Desktop", icon: Monitor },
];

/**
 * Fully animated, professional "Download as App" PWA CTA with:
 * - Animated conic light border, diagonal sheen sweep, and hover arrow bounce
 * - One-click native Chromium install prompt with installing spinner & toast feedback
 * - Interactive 3D Install Studio guide dialog for iOS Safari, Android, Desktop, and in-app browsers
 */
export function PwaInstallButton({
  className,
  variant = "pill",
  label = "Download as App",
}: PwaInstallButtonProps) {
  const { canInstall, isInstalled, installing, platform, browser, promptInstall } = usePwaInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PwaPlatform>("android");
  const [copied, setCopied] = useState(false);
  const { ref: iconStageRef, tiltHandlers: iconTilt } = use3DCardTilt<HTMLDivElement>({
    maxDeg: 10,
  });

  useEffect(() => {
    setActiveTab(platform);
  }, [platform]);

  const handleInstallClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickBurst(e, "#f97316", { sparkCount: 9, radius: 64 });
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        toast.success("Study2Earn app installed!", {
          description: "Launch it anytime directly from your home screen or desktop.",
        });
        setGuideOpen(false);
      } else if (outcome === "dismissed") {
        toast.info("Install cancelled", {
          description: "You can install Study2Earn anytime from this button.",
        });
      }
      return;
    }
    setActiveTab(platform);
    setGuideOpen(true);
  };

  const handleCopyUrl = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      toast.success("App link copied!", {
        description: "Open Safari or Chrome and paste the link to install.",
      });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link automatically");
    }
  };

  if (isInstalled) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/12 dark:text-emerald-300",
          variant === "hero" && "h-10 px-4 text-xs",
          className,
        )}
      >
        <CheckCircle2 className="size-3.5 shrink-0" />
        <span>App Installed</span>
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => void handleInstallClick(e)}
        disabled={installing}
        aria-label={label}
        className={cn(
          "pwa-install-btn group cursor-pointer rounded-full disabled:opacity-75",
          variant === "hero"
            ? "pwa-install-btn--hero h-11 gap-2.5 px-4 pr-5 text-xs font-bold"
            : "h-8 gap-2 px-3 text-[11px] font-bold",
          className,
        )}
      >
        <span aria-hidden="true" className="pwa-install-btn__surface" />

        {variant === "hero" ? (
          <>
            <span className="relative z-10 grid size-7 shrink-0 place-items-center overflow-hidden rounded-lg ring-1 ring-white/25 shadow-sm">
              <BrandMark variant="app-icon" className="size-7" />
            </span>
            <span className="relative z-10 flex flex-col items-start leading-tight text-left">
              <span className="text-[12px] font-extrabold tracking-tight text-white">{label}</span>
              <span className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/95">
                {installing ? "Installing…" : canInstall ? "1-Click Install" : "iOS · Android · PC"}
              </span>
            </span>
            <span className="relative z-10 ml-1 grid size-6 place-items-center rounded-full bg-orange-500 text-white shadow-md shadow-orange-950/40">
              {installing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="pwa-arrow-icon size-3.5" />
              )}
            </span>
          </>
        ) : (
          <>
            <span className="relative z-10 grid size-4.5 place-items-center rounded-full bg-orange-500 text-white shadow-xs">
              {installing ? (
                <Loader2 className="size-2.5 animate-spin" />
              ) : (
                <Download className="pwa-arrow-icon size-2.5" />
              )}
            </span>
            <span className="relative z-10 whitespace-nowrap tracking-tight text-white">
              {installing ? "Installing…" : label}
            </span>
            <span
              aria-hidden="true"
              className="relative z-10 size-1.5 rounded-full bg-orange-400 animate-pulse"
            />
          </>
        )}
      </button>

      {/* ── Luxury 3D Install Studio Guide Dialog ── */}
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-w-md overflow-hidden rounded-3xl border border-white/20 p-0 bg-card shadow-2xl">
          {/* Deep Navy Velvet Header with 3D Floating App Icon */}
          <div
            ref={iconStageRef}
            {...iconTilt}
            style={{ ["--frame-accent" as string]: "#f97316" }}
            className="frame-3d-card frame-3d-stage group relative flex flex-col items-center gap-3 overflow-hidden bg-[radial-gradient(circle_at_50%_35%,#173566_0%,#091224_70%,#050911_100%)] px-6 pb-6 pt-8 text-center text-white"
          >
            <div className="h-1.5 w-full absolute inset-x-0 top-0 bg-gradient-to-r from-[#ea580c] via-amber-400 to-[#ea580c]" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-500/35 blur-3xl"
            />
            <span aria-hidden="true" className="frame-3d-orbit-ring" />
            <span
              aria-hidden="true"
              className="frame-3d-orbit-ring frame-3d-orbit-ring--secondary"
            />

            <div className="frame-3d-avatar-lift relative z-10 rounded-[22px] p-1 bg-gradient-to-br from-orange-400/70 via-white/30 to-sky-400/50 shadow-[0_20px_45px_-12px_rgba(234,88,12,0.65)]">
              <BrandMark variant="app-icon" className="size-18 rounded-[18px]" />
            </div>

            <DialogHeader className="relative z-10 items-center space-y-1 text-center">
              <DialogTitle className="font-serif text-xl font-bold text-white">
                Install Study2Earn App
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-300">
                Put Ethiopia&apos;s exam prep &amp; rewards platform right on your home screen.
              </DialogDescription>
            </DialogHeader>

            <div className="relative z-10 flex flex-wrap justify-center gap-1.5 pt-1">
              {INSTALL_FEATURES.map(({ icon: Icon, label: feat }) => (
                <span
                  key={feat}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-100 backdrop-blur-sm"
                >
                  <Icon className="size-3 text-orange-300" />
                  {feat}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-4 p-5 sm:p-6">
            {/* In-app browser warning (Telegram / Instagram / TikTok WebView) */}
            {browser === "inapp" && (
              <div className="flex items-start gap-2.5 rounded-xl border border-orange-500/35 bg-orange-500/10 p-3 text-xs text-orange-900 dark:text-orange-200">
                <ExternalLink className="mt-0.5 size-4 shrink-0 text-[#ea580c]" />
                <p>
                  You&apos;re inside an in-app browser. Copy the link below and open it in{" "}
                  <strong>Safari</strong> (iPhone) or <strong>Chrome</strong> (Android / Desktop) to
                  install.
                </p>
              </div>
            )}

            {/* Instant Native Install CTA if prompt becomes available while open */}
            {canInstall && (
              <Button
                type="button"
                disabled={installing}
                onClick={(e) => void handleInstallClick(e)}
                className="s2e-lux-press admin-sheen-btn h-11 w-full gap-2 rounded-xl bg-[#ea580c] text-sm font-bold text-white hover:bg-[#c2410c] cursor-pointer"
              >
                {installing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                {installing ? "Opening Installer…" : "Install Study2Earn Now"}
              </Button>
            )}

            {/* Platform Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-muted/50 p-1">
              {PLATFORM_TABS.map(({ id, label: tabLabel, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-bold transition-all cursor-pointer",
                      active
                        ? "bg-[#0b1f3f] text-white shadow-xs dark:bg-[#ea580c]"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" />
                    <span className="truncate">{tabLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Platform Step-by-Step Instructions */}
            {activeTab === "android" && (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0b1f3f] text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    Open Study2Earn in <strong>Chrome</strong> or <strong>Samsung Internet</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0b1f3f] text-[11px] font-bold text-white">
                    2
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    Tap the browser menu <MoreVertical className="size-3.5 text-[#ea580c]" /> at the
                    top-right corner.
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#ea580c] text-[11px] font-bold text-white">
                    3
                  </span>
                  <span>
                    Choose <strong>&ldquo;Install app&rdquo;</strong> or{" "}
                    <strong>&ldquo;Add to Home screen&rdquo;</strong> and confirm.
                  </span>
                </li>
              </ol>
            )}

            {activeTab === "ios" && (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0b1f3f] text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    Open Study2Earn in <strong>Safari</strong> on your iPhone or iPad.
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0b1f3f] text-[11px] font-bold text-white">
                    2
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    Tap the Share icon <Share className="size-3.5 text-[#ea580c]" /> in
                    Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#ea580c] text-[11px] font-bold text-white">
                    3
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    Scroll down, tap <SquarePlus className="size-3.5 text-[#ea580c]" />{" "}
                    <strong>&ldquo;Add to Home Screen&rdquo;</strong>, then tap <strong>Add</strong>
                    .
                  </span>
                </li>
              </ol>
            )}

            {activeTab === "desktop" && (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0b1f3f] text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    Open Study2Earn in <strong>Chrome</strong>, <strong>Edge</strong>, or{" "}
                    <strong>Safari (macOS)</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0b1f3f] text-[11px] font-bold text-white">
                    2
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    Click the install icon <MonitorDown className="size-3.5 text-[#ea580c]" /> in
                    the right side of your address bar (or File → Add to Dock on Safari).
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#ea580c] text-[11px] font-bold text-white">
                    3
                  </span>
                  <span>
                    Confirm <strong>&ldquo;Install&rdquo;</strong> to launch Study2Earn in its own
                    dedicated app window.
                  </span>
                </li>
              </ol>
            )}

            {/* Utility Action Row */}
            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyUrl()}
                className="s2e-lux-press h-9 flex-1 gap-1.5 text-xs font-semibold cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 text-emerald-500" /> Copied Link!
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" /> Copy App Link
                  </>
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setGuideOpen(false)}
                className="s2e-lux-press h-9 px-5 bg-[#0b1f3f] text-xs font-bold text-white hover:bg-[#132b54] cursor-pointer"
              >
                Done
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
