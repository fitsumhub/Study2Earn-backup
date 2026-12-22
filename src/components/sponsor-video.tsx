/**
 * AdMob-style video ads: an in-page player and a full-screen interstitial. An ad with no video
 * file plays a short animated card built from its own logo and words.
 */
import { ExternalLink, Play, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { SponsorAd } from "@/lib/ad-store";
import { resolveMediaUrl } from "@/lib/media-store";
import { cn, safeHref } from "@/lib/utils";

export type VideoCreativeAd = Pick<
  SponsorAd,
  "sponsor" | "title" | "body" | "imageUrl" | "videoUrl" | "ctaLabel" | "ctaUrl"
>;

/** Length of the animated card, and the wait before a full-screen ad can be skipped. */
const MOTION_SECONDS = 10;
const SKIP_AFTER = 5;

const AdBadge = () => (
  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-slate-900">
    Ad
  </span>
);

function Logo({ ad, className }: { ad: VideoCreativeAd; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = resolveMediaUrl(ad.imageUrl);
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1 text-slate-900",
        className,
      )}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          className="size-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="font-serif text-lg font-bold">{ad.sponsor.slice(0, 2).toUpperCase()}</span>
      )}
    </span>
  );
}

function Screen({
  ad,
  className,
  loop,
  onEnded,
}: {
  ad: VideoCreativeAd;
  className?: string;
  loop?: boolean;
  onEnded?: () => void;
}) {
  const video = resolveMediaUrl(ad.videoUrl);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [run, setRun] = useState(0);
  const [onScreen, setOnScreen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const ended = useRef(onEnded);
  ended.current = onEnded;

  // Play only while at least half of the ad is on screen.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return setOnScreen(true);
    const io = new IntersectionObserver(([e]) => setOnScreen(e.intersectionRatio >= 0.5), {
      threshold: [0, 0.5, 1],
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = player.current;
    if (!el) return;
    if (onScreen && !done) void el.play().catch(() => {});
    else el.pause();
  }, [onScreen, done, run]);

  // The animated card keeps its own clock.
  useEffect(() => {
    if (video || !onScreen || done) return;
    const timer = window.setInterval(
      () => setProgress((p) => Math.min(1, p + 0.1 / MOTION_SECONDS)),
      100,
    );
    return () => window.clearInterval(timer);
  }, [video, onScreen, done, run]);

  useEffect(() => {
    if (video || progress < 1) return;
    ended.current?.();
    if (loop) setProgress(0);
    else setDone(true);
  }, [video, progress, loop]);

  const replay = () => {
    setDone(false);
    setProgress(0);
    setRun((r) => r + 1);
    if (player.current) player.current.currentTime = 0;
  };

  return (
    <div ref={box} className={cn("relative overflow-hidden bg-black text-white", className)}>
      {video ? (
        <video
          ref={player}
          src={video}
          poster={resolveMediaUrl(ad.imageUrl)}
          className="absolute inset-0 size-full object-contain"
          muted={muted}
          loop={loop}
          playsInline
          preload="metadata"
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration) setProgress(v.currentTime / v.duration);
          }}
          onEnded={() => {
            setDone(true);
            ended.current?.();
          }}
        />
      ) : (
        <div
          key={run}
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-brand-navy via-slate-900 to-brand-gold px-6 text-center"
        >
          <span className="s2e-ad-glow absolute size-56 rounded-full bg-white/15 blur-3xl" />
          <span className="s2e-ad-logo">
            <Logo ad={ad} className="size-20 p-2 shadow-2xl sm:size-24" />
          </span>
          <p className="s2e-ad-line font-serif text-xl font-bold sm:text-2xl">{ad.title}</p>
          <p className="s2e-ad-line s2e-ad-late max-w-md text-xs text-white/80 sm:text-sm">
            {ad.body}
          </p>
        </div>
      )}
      <span className="absolute left-2 top-2 flex items-center gap-2">
        <AdBadge />
        <span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-semibold">
          {ad.sponsor}
        </span>
      </span>
      {done && (
        <button
          type="button"
          onClick={replay}
          className="absolute inset-0 m-auto flex h-10 w-28 items-center justify-center gap-2 rounded-full bg-black/70 text-xs font-bold"
        >
          {progress >= 1 ? <RotateCcw className="size-4" /> : <Play className="size-4" />} Replay
        </button>
      )}
      {video && (
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? "Turn sound on" : "Mute"}
          className="absolute bottom-3 right-3 rounded-full bg-black/60 p-2"
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
      )}
      <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
        <span className="block h-full bg-amber-400" style={{ width: `${progress * 100}%` }} />
      </span>
    </div>
  );
}

function ActionBar({
  ad,
  preview,
  onCta,
}: {
  ad: VideoCreativeAd;
  preview?: boolean;
  onCta?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 bg-card p-3 text-foreground">
      <Logo ad={ad} className="size-11 border border-border" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{ad.title || "Your headline here"}</p>
        <p className="truncate text-xs text-muted-foreground">{ad.body || ad.sponsor}</p>
      </div>
      {ad.ctaLabel && (
        <a
          href={preview ? undefined : safeHref(ad.ctaUrl)}
          target={preview ? undefined : "_blank"}
          rel="noopener noreferrer sponsored"
          onClick={onCta}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
        >
          {ad.ctaLabel} <ExternalLink className="size-3.5" />
        </a>
      )}
    </div>
  );
}

export function VideoCreative({
  ad,
  preview,
  onCta,
}: {
  ad: VideoCreativeAd;
  preview?: boolean;
  onCta?: () => void;
}) {
  return (
    <>
      <Screen ad={ad} loop={!ad.videoUrl} className="aspect-video max-h-80 min-h-52 w-full" />
      <ActionBar ad={ad} preview={preview} onCta={onCta} />
    </>
  );
}

export function Interstitial({
  ad,
  onCta,
  onClose,
}: {
  ad: VideoCreativeAd;
  onCta?: () => void;
  onClose: () => void;
}) {
  const [left, setLeft] = useState(SKIP_AFTER);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal?.();
    const timer = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={`Advertisement from ${ad.sponsor}`}
      onCancel={(e) => {
        e.preventDefault();
        if (left === 0) onClose();
      }}
      className="m-auto w-[min(56rem,100vw)] max-w-none overflow-hidden bg-black p-0 backdrop:bg-black/90 sm:rounded-2xl"
    >
      <Screen ad={ad} className="aspect-video max-h-[75vh] min-h-72 w-full" />
      <ActionBar ad={ad} onCta={onCta} />
      <button
        type="button"
        disabled={left > 0}
        onClick={onClose}
        className="absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-80"
      >
        {left > 0 ? (
          `Skip ad in ${left}`
        ) : (
          <>
            Skip ad <X className="size-3.5" />
          </>
        )}
      </button>
    </dialog>
  );
}
