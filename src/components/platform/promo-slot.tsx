/**
 * One advertising / promotion slot. Renders nothing unless the studio has a live promotion for the
 * placement, so pages can include it freely. House and sponsored cards are plain links (sponsored
 * ones are labelled and use rel="sponsored"); AdSense units load Google's script once, only when a
 * publisher ID is configured.
 */
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { getPromotionsFn, trackPromotionFn } from "@/lib/api/cms.functions";
import { unwrap } from "@/lib/api/client";
import type { PromoPlacement } from "@/lib/platform/constants";
import type { PromotionDto } from "@/lib/platform/types";
import { cn } from "@/lib/utils";

const rootApi = getRouteApi("__root__");
const ADSENSE_ID = "s2e-adsense";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

function track(id: string, event: "impression" | "click") {
  void trackPromotionFn({ data: { id, event } }).catch(() => undefined);
}

export function PromoSlot({
  placement,
  className,
}: {
  placement: PromoPlacement;
  className?: string;
}) {
  const promo = useQuery({
    queryKey: ["platform", "promo", placement],
    queryFn: async () =>
      (await unwrap(getPromotionsFn({ data: { placements: [placement] } })))[placement] ?? null,
    staleTime: 60_000,
    retry: false,
  });
  const p = promo.data;
  if (!p) return null;
  return p.kind === "adsense" ? (
    <AdSenseUnit promo={p} className={className} />
  ) : (
    <PromoCard promo={p} className={className} />
  );
}

function useImpression(id: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let sent = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!sent && entries.some((e) => e.isIntersecting)) {
          sent = true;
          track(id, "impression");
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  return ref;
}

/** Exported for the studio's live preview. */
export function PromoCard({
  promo,
  className,
  preview,
}: {
  promo: Pick<
    PromotionDto,
    "id" | "kind" | "title" | "body" | "imageUrl" | "ctaLabel" | "ctaUrl" | "sponsorName"
  >;
  className?: string;
  preview?: boolean;
}) {
  const ref = useImpression(preview ? "" : promo.id);
  const href = promo.ctaUrl ?? "#";
  const external = /^https?:\/\//i.test(href);
  const sponsored = promo.kind === "sponsored";
  return (
    <div ref={preview ? undefined : ref} className={cn("not-prose", className)}>
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={
          [external && "noopener noreferrer", sponsored && "sponsored"].filter(Boolean).join(" ") ||
          undefined
        }
        onClick={(e) => {
          if (preview) e.preventDefault();
          else track(promo.id, "click");
        }}
        className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 sm:flex-row"
      >
        {promo.imageUrl && (
          <img
            src={promo.imageUrl}
            alt=""
            loading="lazy"
            className="aspect-[16/9] w-full object-cover sm:aspect-auto sm:w-48 sm:shrink-0"
          />
        )}
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {sponsored
              ? `Sponsored${promo.sponsorName ? ` · ${promo.sponsorName}` : ""}`
              : "From Study2Earn"}
          </p>
          {promo.title && (
            <p className="font-serif text-lg font-bold leading-snug text-slate-900 group-hover:text-sky-800 dark:text-slate-50 dark:group-hover:text-sky-300">
              {promo.title}
            </p>
          )}
          {promo.body && <p className="text-sm text-slate-600 dark:text-slate-400">{promo.body}</p>}
          {promo.ctaLabel && (
            <span className="mt-1 inline-flex w-fit items-center rounded-full bg-sky-600 px-3.5 py-1.5 text-sm font-semibold text-white group-hover:bg-sky-700">
              {promo.ctaLabel} →
            </span>
          )}
        </div>
      </a>
    </div>
  );
}

function AdSenseUnit({ promo, className }: { promo: PromotionDto; className?: string }) {
  const site = rootApi.useLoaderData()?.site ?? null;
  const publisher =
    site?.adsensePublisherId && /^ca-pub-\d{10,20}$/.test(site.adsensePublisherId)
      ? site.adsensePublisherId
      : null;
  const ref = useImpression(promo.id);
  const pushed = useRef(false);

  useEffect(() => {
    if (!publisher || !promo.adsenseSlot || pushed.current) return;
    const present =
      document.getElementById(ADSENSE_ID) ||
      document.querySelector('script[src*="adsbygoogle.js"]');
    if (!present) {
      const s = document.createElement("script");
      s.id = ADSENSE_ID;
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisher}`;
      document.head.appendChild(s);
    }
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushed.current = true;
    } catch {
      /* blocked by an ad blocker: leave the space empty */
    }
  }, [publisher, promo.adsenseSlot]);

  if (!publisher || !promo.adsenseSlot) return null;
  return (
    <div ref={ref} className={cn("not-prose", className)}>
      <p className="mb-1 text-center text-[10px] uppercase tracking-widest text-slate-400">
        Advertisement
      </p>
      <ins
        className="adsbygoogle block"
        style={{ display: "block" }}
        data-ad-client={publisher}
        data-ad-slot={promo.adsenseSlot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
