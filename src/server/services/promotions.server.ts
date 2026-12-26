/**
 * Promotions: house banners, sponsored placements and AdSense slots shown in fixed places on the
 * blog and the past-exam pages. Editors manage them in the studio; public pages ask for the
 * active ones per placement. Impressions / clicks are counted per instance and per visitor-free
 * event (no personal data).
 */
import {
  ApiError,
  PROMO_PLACEMENTS,
  roleCan,
  type PromoKind,
  type PromoPlacement,
  type SessionUser,
} from "../../lib/platform/constants";
import { safeUrl } from "../../lib/platform/text";
import type { PromotionDto } from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, type Row } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "./audit.server";
import { cached, invalidateCache } from "./cache.server";
import { getSetting } from "./settings.server";

export type PromotionAdminRow = PromotionDto & {
  name: string;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  impressions: number;
  clicks: number;
  createdAt: string;
  updatedAt: string;
  /** live = active and inside its dates. */
  state: "live" | "scheduled" | "ended" | "off";
};

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

function toDto(r: Row): PromotionDto {
  return {
    id: r.id,
    kind: r.kind,
    placement: r.placement,
    title: r.title,
    body: r.body,
    imageUrl: r.image_url,
    ctaLabel: r.cta_label,
    ctaUrl: r.cta_url,
    sponsorName: r.sponsor_name,
    adsenseSlot: r.adsense_slot,
  };
}

function stateOf(r: Row, now = Date.now()): PromotionAdminRow["state"] {
  if (!r.is_active) return "off";
  if (r.starts_at && new Date(r.starts_at).getTime() > now) return "scheduled";
  if (r.ends_at && new Date(r.ends_at).getTime() <= now) return "ended";
  return "live";
}

function toAdmin(r: Row): PromotionAdminRow {
  return {
    ...toDto(r),
    name: r.name,
    isActive: r.is_active,
    startsAt: iso(r.starts_at),
    endsAt: iso(r.ends_at),
    impressions: r.impressions,
    clicks: r.clicks,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
    state: stateOf(r),
  };
}

const need = (user: SessionUser) => {
  if (!roleCan(user.role, "promo.manage"))
    throw new ApiError(403, "forbidden", "You don't have permission to manage promotions.");
};

export async function listPromotions(
  user: SessionUser,
  opts: { placement?: PromoPlacement | null } = {},
) {
  need(user);
  const rows = await q(
    `select * from promotions ${opts.placement ? "where placement = $1" : ""} order by placement, is_active desc, updated_at desc`,
    opts.placement ? [opts.placement] : [],
  );
  return rows.map(toAdmin);
}

export type PromotionInput = {
  id?: string | null;
  name: string;
  kind: PromoKind;
  placement: PromoPlacement;
  title?: string | null;
  body?: string | null;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  sponsorName?: string | null;
  adsenseSlot?: string | null;
  isActive?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
};

export async function savePromotion(
  ctx: Ctx,
  user: SessionUser,
  v: PromotionInput,
): Promise<PromotionAdminRow> {
  need(user);
  const t = (s: string | null | undefined, max: number) => (s ? plainText(s, max) || null : null);
  const title = t(v.title, 120);
  const body = t(v.body, 400);
  const ctaLabel = t(v.ctaLabel, 40);
  const sponsorName = t(v.sponsorName, 120);
  const imageUrl = v.imageUrl ? safeUrl(v.imageUrl) : null;
  const ctaUrl = v.ctaUrl ? safeUrl(v.ctaUrl) : null;
  if (v.imageUrl && !imageUrl)
    throw new ApiError(400, "bad_url", "Image: use an uploaded image or a full https:// address.");
  if (v.ctaUrl && !ctaUrl)
    throw new ApiError(
      400,
      "bad_url",
      "Link: use a /path on this site or a full https:// address.",
    );
  const startsAt = v.startsAt ? new Date(v.startsAt) : null;
  const endsAt = v.endsAt ? new Date(v.endsAt) : null;
  if (startsAt && endsAt && endsAt <= startsAt)
    throw new ApiError(400, "bad_dates", "The end date must be after the start date.");

  if (v.kind === "adsense") {
    if (!v.adsenseSlot) throw new ApiError(400, "slot_required", "Enter the AdSense ad slot ID.");
    // Turning a unit off (or editing an off one) must still work after the publisher ID is removed.
    if (v.isActive !== false && !(await getSetting("seo.global")).adsensePublisherId) {
      throw new ApiError(400, "no_publisher", "AdSense isn't connected on this site.");
    }
  } else {
    if (!title) throw new ApiError(400, "title_required", "Give the promotion a headline.");
    if (!ctaUrl)
      throw new ApiError(400, "link_required", "Add the link people go to when they click.");
  }
  if (v.kind === "sponsored" && !sponsorName)
    throw new ApiError(400, "sponsor_required", "Sponsored placements must name the sponsor.");

  const cols = {
    name: plainText(v.name, 120),
    kind: v.kind,
    placement: v.placement,
    title: v.kind === "adsense" ? null : title,
    body: v.kind === "adsense" ? null : body,
    image_url: v.kind === "adsense" ? null : imageUrl,
    cta_label: v.kind === "adsense" ? null : ctaLabel,
    cta_url: v.kind === "adsense" ? null : ctaUrl,
    sponsor_name: v.kind === "sponsored" ? sponsorName : null,
    adsense_slot: v.kind === "adsense" ? v.adsenseSlot : null,
    is_active: v.isActive ?? true,
    starts_at: startsAt?.toISOString() ?? null,
    ends_at: endsAt?.toISOString() ?? null,
  };
  const names = Object.keys(cols);
  const values = Object.values(cols);
  let row: Row | null;
  if (v.id) {
    row = await q1(
      `update promotions set ${names.map((n, i) => `${n} = $${i + 2}`).join(", ")}, updated_at = now() where id = $1 returning *`,
      [v.id, ...values],
    );
    if (!row) throw new ApiError(404, "not_found", "That promotion no longer exists.");
  } else {
    row = await q1(
      `insert into promotions (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")}) returning *`,
      values,
    );
  }
  invalidateCache("promo:");
  await audit(
    ctx,
    v.id ? "promotion.update" : "promotion.create",
    { type: "promotion", id: row!.id },
    `${cols.name} (${cols.kind} @ ${cols.placement})`,
  );
  return toAdmin(row!);
}

export async function deletePromotion(ctx: Ctx, user: SessionUser, id: string) {
  need(user);
  const row = await q1<{ name: string }>(`delete from promotions where id = $1 returning name`, [
    id,
  ]);
  if (!row) throw new ApiError(404, "not_found", "That promotion no longer exists.");
  invalidateCache("promo:");
  await audit(ctx, "promotion.delete", { type: "promotion", id }, row.name);
}

/** Live promotions for the given placements (at most one per placement; newest wins). */
export async function getPromotionsFor(
  placements: PromoPlacement[],
): Promise<Partial<Record<PromoPlacement, PromotionDto>>> {
  const wanted = [...new Set(placements)]
    .filter((p) => (PROMO_PLACEMENTS as readonly string[]).includes(p))
    .sort();
  if (!wanted.length) return {};
  return cached(`promo:${wanted.join(",")}`, 60_000, async () => {
    const seo = await getSetting("seo.global");
    const rows = await q(
      `select distinct on (placement) * from promotions
        where placement = any($1::text[]) and is_active
          and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
          ${seo.adsensePublisherId ? "" : "and kind <> 'adsense'"}
        order by placement, updated_at desc`,
      [wanted],
    );
    return Object.fromEntries(rows.map((r) => [r.placement, toDto(r)]));
  });
}

export async function trackPromotion(id: string, event: "impression" | "click") {
  const col = event === "click" ? "clicks" : "impressions";
  await run(`update promotions set ${col} = ${col} + 1 where id = $1 and is_active`, [id]);
  return { ok: true as const };
}
