/**
 * First-party, privacy-light traffic counting shared by articles and exams: crawlers are ignored,
 * a visitor is a salted hash (never an IP or an id in the clear) and counts once per 30 minutes.
 */
import { createHash } from "node:crypto";

import type { Ctx } from "../auth/ctx.server";
import { q1, run } from "../db/client.server";

const BOT_RE =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|pagespeed|monitor|uptime|curl|wget|python-requests/i;

export function isBot(ua: string | null | undefined): boolean {
  return !!ua && BOT_RE.test(ua);
}

export function deviceFromUa(ua: string | null): "mobile" | "tablet" | "desktop" {
  if (!ua) return "desktop";
  if (/ipad|tablet|kindle|silk/i.test(ua)) return "tablet";
  if (/mobi|android|iphone|ipod/i.test(ua)) return "mobile";
  return "desktop";
}

export function visitorKey(ctx: Ctx, hint?: string | null): string {
  return createHash("sha256")
    .update(`${ctx.user?.id ?? hint ?? ctx.ipHash}|${ctx.ipHash}`)
    .digest("hex")
    .slice(0, 24);
}

export function referrerHost(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).host.slice(0, 80);
  } catch {
    return null;
  }
}

/**
 * Record one page view of an article / exam unless the same visitor already counted in the last
 * 30 minutes. Returns whether it was counted; the caller bumps its own counter column.
 */
export async function recordPageView(
  ctx: Ctx,
  view: {
    entityType: "article" | "exam";
    entityId: string;
    path: string;
    visitor?: string | null;
    referrer?: string | null;
    lang?: string | null;
  },
): Promise<boolean> {
  if (isBot(ctx.userAgent)) return false;
  const visitor = visitorKey(ctx, view.visitor);
  const dupe = await q1(
    `select 1 as x from page_views where entity_type = $1 and entity_id = $2 and session_id = $3 and created_at > now() - interval '30 minutes'`,
    [view.entityType, view.entityId, visitor],
  );
  if (dupe) return false;
  await run(
    `insert into page_views (path, entity_type, entity_id, session_id, user_id, referrer_host, device, lang) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      view.path,
      view.entityType,
      view.entityId,
      visitor,
      ctx.user?.id ?? null,
      referrerHost(view.referrer),
      deviceFromUa(ctx.userAgent),
      view.lang === "am" ? "am" : "en",
    ],
  );
  return true;
}
