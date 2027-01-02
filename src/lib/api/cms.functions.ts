/**
 * The studio (CMS) as server functions: dashboard & badges, audit log, taxonomy, redirects,
 * settings, promotions and the media library — plus the two public reads the site itself needs
 * (head config, live promotions). Every call returns an `ApiResult`; permissions are enforced in
 * the services.
 */
import { createServerFn } from "@tanstack/react-start";

import type { PromoKind, PromoPlacement, SessionUser } from "../platform/constants";
import type { SettingsKeyName, TaxonomyKind, TaxonomySaveInput } from "../platform/cms-schemas";
import { input } from "./client";

/** Settings values are plain JSON: strings, numbers, booleans and lists of ids. */
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type SettingsGroup = Record<string, Json>;

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  schemas: await import("../platform/cms-schemas"),
  base: await import("../platform/schemas"),
});

// ── Dashboard ───────────────────────────────────────────────────────────────

export const getDashboardFn = createServerFn({ method: "POST" })
  .validator(input<{ days?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const dash = await import("../../server/services/dashboard.server");
    return apiRun(async (ctx) =>
      dash.getDashboard(ctxMod.requireUser(ctx), parse(schemas.dashboardSchema, data ?? {}).days),
    );
  });

/** Counts for the studio menu; `access: false` for members who can't use the studio. */
export const getCmsBadgesFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod } = await mods();
  const dash = await import("../../server/services/dashboard.server");
  return apiRun(async (ctx) => {
    const user = ctxMod.requireUser(ctx);
    if (!(await dash.canUseStudio(user))) return { access: false as const };
    return { access: true as const, ...(await dash.getCmsBadges(user)) };
  });
});

export const listAuditFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      page?: number;
      action?: string | null;
      entityType?: string | null;
      actor?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const dash = await import("../../server/services/dashboard.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.auditListSchema, data ?? {});
      return dash.listAuditEntries(ctxMod.requireUser(ctx), {
        page: v.page,
        action: v.action ?? undefined,
        entityType: v.entityType ?? undefined,
        actor: v.actor ?? undefined,
      });
    });
  });

export const getZeroResultSearchesFn = createServerFn({ method: "POST" })
  .validator(input<{ days?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const search = await import("../../server/services/search.server");
    return apiRun(async (ctx) => {
      const user = ctxMod.requireUser(ctx);
      if (!ctxMod.can(user, "seo.manage") && !ctxMod.can(user, "analytics.view")) {
        const { ApiError } = await import("../platform/constants");
        throw new ApiError(403, "forbidden", "You don't have access to search reports.");
      }
      return search.zeroResultQueries(parse(schemas.dashboardSchema, data ?? {}).days ?? 30, 50);
    });
  });

// ── Taxonomy ────────────────────────────────────────────────────────────────

export const listTaxonomyFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      kind: TaxonomyKind;
      q?: string | null;
      page?: number;
      pageSize?: number;
      parentId?: string | null;
      inactive?: boolean;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const tax = await import("../../server/services/taxonomy-admin.server");
    return apiRun(async (ctx) =>
      tax.listTaxonomy(ctxMod.requireUser(ctx), parse(schemas.taxonomyListSchema, data)),
    );
  });

export const saveTaxonomyFn = createServerFn({ method: "POST" })
  .validator(input<TaxonomySaveInput>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const tax = await import("../../server/services/taxonomy-admin.server");
    return apiRun(async (ctx) =>
      tax.saveTaxonomy(ctx, ctxMod.requireUser(ctx), parse(schemas.taxonomySaveSchema, data)),
    );
  });

export const deleteTaxonomyFn = createServerFn({ method: "POST" })
  .validator(input<{ kind: TaxonomyKind; id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const tax = await import("../../server/services/taxonomy-admin.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.taxonomyRefSchema, data);
      await tax.deleteTaxonomy(ctx, ctxMod.requireUser(ctx), v.kind, v.id);
      return { ok: true as const };
    });
  });

export const mergeTaxonomyFn = createServerFn({ method: "POST" })
  .validator(input<{ kind: TaxonomyKind; fromId: string; intoId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const tax = await import("../../server/services/taxonomy-admin.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.taxonomyMergeSchema, data);
      return tax.mergeTaxonomy(ctx, ctxMod.requireUser(ctx), v.kind, v.fromId, v.intoId);
    });
  });

export const reindexSearchFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod } = await mods();
  const tax = await import("../../server/services/taxonomy-admin.server");
  return apiRun(async (ctx) => tax.reindexEverything(ctx, ctxMod.requireUser(ctx)));
});

// ── SEO: redirects & settings ───────────────────────────────────────────────

export const listRedirectsFn = createServerFn({ method: "POST" })
  .validator(input<{ q?: string | null; page?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const seo = await import("../../server/services/seo-admin.server");
    return apiRun(async (ctx) =>
      seo.listRedirects(ctxMod.requireUser(ctx), parse(schemas.redirectListSchema, data ?? {})),
    );
  });

export const saveRedirectFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      id?: string | null;
      fromPath: string;
      toPath: string;
      statusCode?: 301 | 302 | 307 | 308;
      isActive?: boolean;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const seo = await import("../../server/services/seo-admin.server");
    return apiRun(async (ctx) =>
      seo.saveRedirect(ctx, ctxMod.requireUser(ctx), parse(schemas.redirectSaveSchema, data)),
    );
  });

export const deleteRedirectFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, base } = await mods();
    const seo = await import("../../server/services/seo-admin.server");
    return apiRun(async (ctx) => {
      await seo.deleteRedirect(ctx, ctxMod.requireUser(ctx), parse(base.idSchema, data).id);
      return { ok: true as const };
    });
  });

export const getStudioSettingsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod } = await mods();
  const seo = await import("../../server/services/seo-admin.server");
  return apiRun(
    async (ctx) =>
      (await seo.getSettingsForStudio(ctxMod.requireUser(ctx))) as Record<string, SettingsGroup>,
  );
});

export const updateSettingsFn = createServerFn({ method: "POST" })
  .validator(input<{ key: SettingsKeyName; patch: SettingsGroup }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const seo = await import("../../server/services/seo-admin.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.settingsUpdateSchema, data);
      return (await seo.updateSettings(
        ctx,
        ctxMod.requireUser(ctx),
        v.key,
        v.patch as Record<string, unknown>,
      )) as unknown as SettingsGroup;
    });
  });

/** Public: analytics / verification IDs every page's <head> needs. */
export const getPublicSiteConfigFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const seo = await import("../../server/services/seo-admin.server");
  const { cached } = await import("../../server/services/cache.server");
  return apiRun(async () => cached("site:head", 60_000, () => seo.getPublicSiteConfig()));
});

/** Public: whether the site is in maintenance for the caller (staff who may change settings bypass). */
export const getSiteAccessFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const seo = await import("../../server/services/seo-admin.server");
  return apiRun(async (ctx) => seo.getSiteAccess((ctx.user as SessionUser | null) ?? null));
});

/** Public: the homepage photo and sample-payout card. */
export const getHeroCardFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { getSetting } = await import("../../server/services/settings.server");
  return apiRun(async () => getSetting("home.hero"));
});

// ── Promotions ──────────────────────────────────────────────────────────────

export const listPromotionsFn = createServerFn({ method: "POST" })
  .validator(input<{ placement?: PromoPlacement | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const promos = await import("../../server/services/promotions.server");
    return apiRun(async (ctx) =>
      promos.listPromotions(
        ctxMod.requireUser(ctx),
        parse(schemas.promotionListSchema, data ?? {}),
      ),
    );
  });

export const savePromotionFn = createServerFn({ method: "POST" })
  .validator(
    input<{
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
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const promos = await import("../../server/services/promotions.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.promotionSaveSchema, data);
      return promos.savePromotion(ctx, ctxMod.requireUser(ctx), {
        ...v,
        startsAt: v.startsAt || null,
        endsAt: v.endsAt || null,
      });
    });
  });

export const deletePromotionFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, base } = await mods();
    const promos = await import("../../server/services/promotions.server");
    return apiRun(async (ctx) => {
      await promos.deletePromotion(ctx, ctxMod.requireUser(ctx), parse(base.idSchema, data).id);
      return { ok: true as const };
    });
  });

/** Public: the live promotion (if any) for each requested placement. */
export const getPromotionsFn = createServerFn({ method: "POST" })
  .validator(input<{ placements: PromoPlacement[] }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const promos = await import("../../server/services/promotions.server");
    return apiRun(async () =>
      promos.getPromotionsFor(parse(schemas.promotionsForSchema, data).placements),
    );
  });

/** Public: count an impression / click (rate-limited per visitor address). */
export const trackPromotionFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; event: "impression" | "click" }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const promos = await import("../../server/services/promotions.server");
    const { rateLimit } = await import("../../server/security/ratelimit.server");
    const { isBot } = await import("../../server/services/traffic.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.promotionTrackSchema, data);
      if (
        isBot(ctx.userAgent) ||
        !rateLimit(
          `promo:${ctx.ipHash}:${v.id}:${v.event}`,
          v.event === "click" ? 5 : 30,
          10 * 60_000,
        ).ok
      ) {
        return { ok: true as const };
      }
      return promos.trackPromotion(v.id, v.event);
    });
  });

// ── Media library ───────────────────────────────────────────────────────────

export const listMediaFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      kind?: "image" | "pdf" | null;
      q?: string | null;
      unused?: boolean;
      mine?: boolean;
      page?: number;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const media = await import("../../server/services/media.server");
    return apiRun(async (ctx) =>
      media.listMedia(ctxMod.requireUser(ctx), parse(schemas.mediaListSchema, data ?? {})),
    );
  });

export const updateMediaAltFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; alt?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, schemas } = await mods();
    const media = await import("../../server/services/media.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.mediaUpdateSchema, data);
      return media.updateMediaAlt(ctx, ctxMod.requireUser(ctx), v.id, v.alt);
    });
  });

export const deleteMediaFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, base } = await mods();
    const media = await import("../../server/services/media.server");
    return apiRun(async (ctx) => {
      await media.deleteMedia(ctx, ctxMod.requireUser(ctx), parse(base.idSchema, data).id);
      return { ok: true as const };
    });
  });
