import { ExternalLink, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Interstitial, VideoCreative } from "@/components/sponsor-video";
import { useActiveAds } from "@/hooks/use-ads";
import { usePerks } from "@/hooks/use-perks";
import { trackSponsorAdFn } from "@/lib/api/ads.functions";
import {
  intervalMs,
  recordClick,
  recordImpression,
  withUtm,
  type AdPlacement,
  type SponsorAd as SponsorAdType,
} from "@/lib/ad-store";
import { resolveMediaUrl } from "@/lib/media-store";
import { cn, safeHref } from "@/lib/utils";

type CreativeAd = Pick<
  SponsorAdType,
  | "sponsor"
  | "title"
  | "body"
  | "format"
  | "imageUrl"
  | "videoUrl"
  | "adCode"
  | "ctaLabel"
  | "ctaUrl"
>;

function initials(sponsor: string) {
  return sponsor
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const FRAME =
  "relative overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-sm transition-colors";

function SponsoredChip({ label = "Sponsored" }: { label?: string }) {
  return (
    <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
      {label}
    </span>
  );
}

function DismissButton({ onDismiss }: { onDismiss?: () => void }) {
  if (!onDismiss) return null;
  return (
    <button
      type="button"
      onClick={onDismiss}
      aria-label="Dismiss ad"
      className="absolute right-2 top-2 z-10 rounded-lg bg-card/80 p-1 text-muted-foreground backdrop-blur transition hover:bg-muted hover:text-foreground"
    >
      <X className="size-3.5" />
    </button>
  );
}

function CtaLink({
  ad,
  preview,
  onCta,
  className,
}: {
  ad: CreativeAd;
  preview?: boolean;
  onCta?: () => void;
  className?: string;
}) {
  if (!ad.ctaLabel) return null;
  return (
    <a
      href={preview ? undefined : safeHref(ad.ctaUrl)}
      target={preview ? undefined : "_blank"}
      rel="noopener noreferrer sponsored"
      onClick={(e) => {
        if (preview) {
          e.preventDefault();
          return;
        }
        onCta?.();
      }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition hover:brightness-110 active:scale-95",
        className,
      )}
    >
      {ad.ctaLabel}
      <ExternalLink className="size-3.5" />
    </a>
  );
}

/* ── Format: Banner ─────────────────────────────────────────────── */
function BannerAd({ ad, onCta, onDismiss, preview, className }: CardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedImage = resolveMediaUrl(ad.imageUrl);
  const showImage = resolvedImage && !imgFailed;
  return (
    <aside aria-label={`Sponsored message from ${ad.sponsor}`} className={cn(FRAME, className)}>
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5">
        <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl sm:h-24 sm:w-40">
          {showImage ? (
            <img
              src={resolvedImage}
              alt={ad.sponsor}
              className="h-full w-full object-cover"
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-navy to-brand-gold">
              <span className="font-serif text-2xl font-bold text-white/90">
                {initials(ad.sponsor)}
              </span>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SponsoredChip />
            <span className="truncate text-xs font-semibold text-foreground">{ad.sponsor}</span>
          </div>
          <p className="mt-1.5 font-serif text-base font-bold leading-snug text-foreground sm:text-lg">
            {ad.title || "Your headline here"}
          </p>
          {ad.body && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{ad.body}</p>}
        </div>
        <CtaLink ad={ad} preview={preview} onCta={onCta} />
      </div>
      <DismissButton onDismiss={onDismiss} />
    </aside>
  );
}

/* ── Format: Image ──────────────────────────────────────────────── */
function ImageAd({ ad, onCta, onDismiss, preview, className }: CardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedImage = resolveMediaUrl(ad.imageUrl);
  const showImage = resolvedImage && !imgFailed;
  return (
    <aside aria-label={`Sponsored image from ${ad.sponsor}`} className={cn(FRAME, className)}>
      <a
        href={preview ? undefined : safeHref(ad.ctaUrl)}
        target={preview ? undefined : "_blank"}
        rel="noopener noreferrer sponsored"
        onClick={(e) => {
          if (preview) {
            e.preventDefault();
            return;
          }
          onCta?.();
        }}
        className="group block"
      >
        <div className="relative min-h-[9rem] bg-muted sm:min-h-[12rem]">
          {showImage ? (
            <img
              src={resolvedImage}
              alt={ad.title || ad.sponsor}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-brand-navy to-brand-gold">
              <span className="font-serif text-3xl font-bold text-white/90">
                {initials(ad.sponsor)}
              </span>
            </div>
          )}
          {/* label + copy overlay */}
          <div className="absolute left-2 top-2 flex items-center gap-2">
            <SponsoredChip />
            <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
              {ad.sponsor}
            </span>
          </div>
          {(ad.title || ad.ctaLabel) && (
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/70 to-transparent p-4">
              <p className="font-serif text-lg font-bold text-white drop-shadow">{ad.title}</p>
              {ad.ctaLabel && (
                <span className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-brand-navy shadow transition group-hover:bg-brand-gold group-hover:text-white">
                  {ad.ctaLabel}
                </span>
              )}
            </div>
          )}
        </div>
      </a>
      <DismissButton onDismiss={onDismiss} />
    </aside>
  );
}

/* ── Format: Video (and the in-page preview of full-screen) ─────── */
function VideoAd({ ad, onCta, onDismiss, preview, className }: CardProps) {
  return (
    <aside aria-label={`Sponsored video from ${ad.sponsor}`} className={cn(FRAME, className)}>
      <VideoCreative ad={ad} preview={preview} onCta={onCta} />
      <DismissButton onDismiss={onDismiss} />
    </aside>
  );
}

/* ── Format: Google / embed ─────────────────────────────────────── */
function GoogleAdSlot({ adCode }: { adCode?: string }) {
  if (!adCode) {
    // Placeholder ad slot (no code configured yet).
    return (
      <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 py-6">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#4285F4]" />
          <span className="size-2.5 rounded-full bg-[#EA4335]" />
          <span className="size-2.5 rounded-full bg-[#FBBC05]" />
          <span className="size-2.5 rounded-full bg-[#34A853]" />
        </div>
        <p className="text-xs font-semibold text-muted-foreground">Google Ads slot</p>
        <p className="text-[10px] text-muted-foreground/80">
          Fills programmatically · paste ad code in admin
        </p>
      </div>
    );
  }
  // Admin-provided embed runs inside a sandboxed, cross-origin iframe rather
  // than the live page: scripts execute (so real ad networks still fill),
  // but they can't reach this origin's cookies, localStorage, or DOM.
  return (
    <iframe
      title="Advertisement"
      srcDoc={adCode}
      sandbox="allow-scripts allow-popups"
      className="w-full overflow-hidden border-0"
      style={{ minHeight: 120 }}
    />
  );
}

function GoogleAd({ ad, onDismiss, className }: CardProps) {
  return (
    <aside aria-label="Advertisement" className={cn(FRAME, className)}>
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Ad · {ad.sponsor}
        </span>
      </div>
      <div className="p-3">
        <GoogleAdSlot adCode={ad.adCode} />
      </div>
      <DismissButton onDismiss={onDismiss} />
    </aside>
  );
}

type CardProps = {
  ad: CreativeAd;
  onCta?: () => void;
  onDismiss?: () => void;
  preview?: boolean;
  className?: string;
};

/**
 * Presentational sponsor creative, rendered by format. Used on the public site
 * (wrapped by <SponsorAd /> / <SponsorInterstitial /> for tracking) and in the
 * admin dialog as a live preview.
 */
export function SponsorAdCard(props: CardProps) {
  switch (props.ad.format) {
    case "image":
      return <ImageAd {...props} />;
    case "video":
    case "interstitial":
      return <VideoAd {...props} />;
    case "google":
      return <GoogleAd {...props} />;
    default:
      return <BannerAd {...props} />;
  }
}

/**
 * Renders the sponsor ad slot for a placement, or nothing if the admin hasn't
 * set an active ad there. When several ads share the placement, the slot rotates
 * through them on a time interval — each ad shows for its own `rotateEvery`
 * interval before the next takes over. Records an impression each time an ad
 * becomes visible and a click on the CTA, and can be dismissed for the session.
 */
export function SponsorAd({
  placement,
  className,
}: {
  placement: AdPlacement;
  className?: string;
}) {
  const { adFreeActive } = usePerks();
  const all = useActiveAds(placement);
  const ads = all.filter((a) => a.format !== "interstitial");
  const fullScreen = all.find((a) => a.format === "interstitial");
  const dismissKey = `study2earn-ad-dismissed:${placement}`;
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem(dismissKey) === "1";
    } catch {
      return false;
    }
  });
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const impressedId = useRef<string | null>(null);

  // Keep the index within range as ads are added/removed.
  useEffect(() => {
    if (ads.length > 0) setIndex((i) => i % ads.length);
  }, [ads.length]);

  const current = ads.length > 0 ? ads[index % ads.length] : null;

  // Rotate after the current ad's interval — but not while the student is
  // hovering or focusing the ad.
  useEffect(() => {
    if (!current || ads.length <= 1 || paused) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % ads.length), intervalMs(current));
    return () => clearTimeout(t);
  }, [current, ads.length, paused]);

  // Track whether the slot is actually on screen (at least half visible).
  const hasSlot = !adFreeActive && !dismissed && !!current;
  useEffect(() => {
    const el = wrapRef.current;
    if (!hasSlot || !el || typeof IntersectionObserver === "undefined") {
      setVisible(hasSlot);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= 0.5), {
      threshold: [0, 0.5, 1],
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasSlot]);

  // A billable impression = the ad was on screen for a full second (not just mounted).
  useEffect(() => {
    if (!hasSlot || !current || !visible || impressedId.current === current.id) return;
    const t = setTimeout(() => {
      impressedId.current = current.id;
      recordImpression(current.id);
      void trackSponsorAdFn({ data: { adId: current.id, event: "impression" } }).catch(
        () => undefined,
      );
    }, 1000);
    return () => clearTimeout(t);
  }, [hasSlot, current, visible]);

  const overlay =
    !adFreeActive && fullScreen ? <FullScreenAd key={fullScreen.id} ad={fullScreen} /> : null;
  if (adFreeActive || dismissed || !current) return overlay;

  const shown = { ...current, ctaUrl: withUtm(current.ctaUrl, current.id) };

  return (
    <div
      ref={wrapRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div key={current.id} className="animate-in fade-in duration-500">
        <SponsorAdCard
          ad={shown}
          className={className}
          onCta={() => {
            recordClick(current.id);
            void trackSponsorAdFn({ data: { adId: current.id, event: "click" } }).catch(
              () => undefined,
            );
          }}
          onDismiss={() => {
            try {
              sessionStorage.setItem(dismissKey, "1");
            } catch {
              /* ignore */
            }
            setDismissed(true);
          }}
        />
      </div>
      {ads.length > 1 && (
        <div
          className="mt-2 flex items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Sponsored messages"
        >
          {ads.map((ad, i) => (
            <button
              key={ad.id}
              type="button"
              role="tab"
              aria-selected={i === index % ads.length}
              aria-label={`Show sponsored message ${i + 1} of ${ads.length}`}
              onClick={() => setIndex(i)}
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === index % ads.length
                  ? "w-5 bg-primary"
                  : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50",
              )}
            />
          ))}
        </div>
      )}
      {overlay}
    </div>
  );
}

/** Shown once per browser session, a moment after the page opens. */
function FullScreenAd({ ad }: { ad: SponsorAdType }) {
  const key = `study2earn-interstitial:${ad.id}`;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(key, "1");
      setOpen(true);
      recordImpression(ad.id);
      void trackSponsorAdFn({ data: { adId: ad.id, event: "impression" } }).catch(() => undefined);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [ad.id, key]);

  if (!open) return null;
  return (
    <Interstitial
      ad={{ ...ad, ctaUrl: withUtm(ad.ctaUrl, ad.id) }}
      onCta={() => {
        recordClick(ad.id);
        void trackSponsorAdFn({ data: { adId: ad.id, event: "click" } }).catch(() => undefined);
      }}
      onClose={() => setOpen(false)}
    />
  );
}
