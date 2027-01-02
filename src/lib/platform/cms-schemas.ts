/**
 * Input schemas for the studio (CMS) server functions. Shared by the browser (instant feedback)
 * and the server (the real gate) — the server always re-validates.
 */
import { z } from "zod";
import { HERO_SCENE_IDS, HERO_SHOWCASES } from "./hero-card";

const heroImage = z
  .string()
  .regex(/^$|^\/api\/files\/[0-9a-f-]{36}$/, "Upload the photo from this page.");

import { PROMO_KINDS, PROMO_PLACEMENTS } from "./constants";

export const TAXONOMY_KINDS = [
  "university",
  "faculty",
  "department",
  "course",
  "category",
  "tag",
  "author",
] as const;
export type TaxonomyKind = (typeof TAXONOMY_KINDS)[number];

export const COURSE_LEVELS = ["freshman", "department", "exit"] as const;
export const CATEGORY_COLORS = [
  "sky",
  "blue",
  "indigo",
  "violet",
  "emerald",
  "teal",
  "amber",
  "orange",
  "rose",
  "slate",
] as const;

const text = (max: number) => z.string().trim().max(max);
const opt = (max: number) => text(max).nullish();
const slug = z
  .string()
  .trim()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single dashes.")
  .or(z.literal(""))
  .nullish();

export const dashboardSchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((d) => [7, 30, 90].includes(d))
    .optional(),
});

export const auditListSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).optional(),
  action: opt(60),
  entityType: opt(40),
  actor: opt(80),
});

export const taxonomyListSchema = z.object({
  kind: z.enum(TAXONOMY_KINDS),
  q: opt(80),
  page: z.coerce.number().int().min(1).max(10_000).optional(),
  pageSize: z.coerce.number().int().min(5).max(200).optional(),
  /** Narrow departments by faculty / courses by department. */
  parentId: z.string().uuid().nullish(),
  inactive: z.boolean().optional(),
});

export const taxonomySaveSchema = z.object({
  kind: z.enum(TAXONOMY_KINDS),
  id: z.string().uuid().nullish(),
  name: z.string().trim().min(2, "Enter a name (at least 2 characters).").max(160),
  nameAm: opt(160),
  slug,
  // university
  shortName: opt(30),
  city: opt(80),
  region: opt(80),
  website: opt(300),
  // faculty / department / course
  facultyId: z.string().uuid().nullish(),
  departmentId: z.string().uuid().nullish(),
  code: opt(30),
  level: z.enum(COURSE_LEVELS).optional(),
  // category
  description: opt(400),
  descriptionAm: opt(400),
  color: z.enum(CATEGORY_COLORS).optional(),
  // author
  title: opt(120),
  bio: opt(1200),
  bioAm: opt(1200),
  avatarUrl: opt(400),
  telegram: opt(120),
  twitter: opt(60),
  userId: z.string().uuid().nullish(),
  // shared
  sortOrder: z.coerce.number().int().min(-1000).max(1000).optional(),
  isActive: z.boolean().optional(),
});
export type TaxonomySaveInput = z.infer<typeof taxonomySaveSchema>;

export const taxonomyRefSchema = z.object({ kind: z.enum(TAXONOMY_KINDS), id: z.string().uuid() });
export const taxonomyMergeSchema = z.object({
  kind: z.enum(TAXONOMY_KINDS),
  fromId: z.string().uuid(),
  intoId: z.string().uuid(),
});

const path = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine((p) => p.startsWith("/") && !p.startsWith("//"), "Paths start with a single “/”.");

export const redirectSaveSchema = z.object({
  id: z.string().uuid().nullish(),
  fromPath: path,
  /** A path on this site or a full https:// address. */
  toPath: z.string().trim().min(1).max(500),
  statusCode: z.union([z.literal(301), z.literal(302), z.literal(307), z.literal(308)]).optional(),
  isActive: z.boolean().optional(),
});
export const redirectListSchema = z.object({
  q: opt(120),
  page: z.coerce.number().int().min(1).max(10_000).optional(),
});

export const seoPageSaveSchema = z.object({
  path,
  title: opt(70),
  description: opt(170),
  ogImage: opt(400),
  noindex: z.boolean().optional(),
});
export const pathSchema = z.object({ path });

export const SETTINGS_KEYS = [
  "home.hero",
  "site.identity",
  "seo.global",
  "blog.submissions",
  "exams.submissions",
  "comments.policy",
  "features",
] as const;
export type SettingsKeyName = (typeof SETTINGS_KEYS)[number];

const ga4 = z
  .string()
  .trim()
  .regex(/^(G-[A-Z0-9]{4,16})?$/, "A GA4 measurement ID looks like G-XXXXXXXXXX.")
  .optional();
const verification = z
  .string()
  .trim()
  .max(120)
  .regex(/^[A-Za-z0-9_\-=.]*$/, "Paste only the content value of the verification meta tag.")
  .optional();

/** Partial patches per settings group; unknown keys are rejected. */
export const SETTINGS_PATCH_SCHEMAS = {
  "home.hero": z
    .object({
      showcase: z.enum(HERO_SHOWCASES).optional(),
      background: z.boolean().optional(),
      scenes: z
        .array(
          z
            .object({
              id: z.enum(HERO_SCENE_IDS),
              title: z.string().trim().min(1, "Give the design a title.").max(60),
              titleAm: z.string().trim().max(60),
              points: z
                .array(z.string().trim().min(1, "Fill in all three lines.").max(80))
                .length(3),
              imageUrl: heroImage,
            })
            .strict(),
        )
        .length(HERO_SCENE_IDS.length)
        .refine((s) => new Set(s.map((x) => x.id)).size === s.length, "Each design appears once.")
        .optional(),
    })
    .strict(),
  "site.identity": z
    .object({
      name: text(60).min(2).optional(),
      tagline: opt(120),
      description: opt(300),
      contactEmail: z
        .string()
        .trim()
        .max(254)
        .regex(/^$|^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Enter a valid email address.")
        .optional(),
      telegramUrl: opt(300),
      twitterHandle: z
        .string()
        .trim()
        .max(40)
        .regex(/^$|^@?[A-Za-z0-9_]{1,30}$/, "Use a handle like @Study2EarnET.")
        .optional(),
    })
    .strict(),
  "seo.global": z
    .object({
      titleSuffix: text(40).optional(),
      defaultOgImage: opt(400),
      ga4MeasurementId: ga4,
      googleSiteVerification: verification,
      bingSiteVerification: verification,
      adsensePublisherId: z
        .string()
        .trim()
        .regex(
          /^(ca-pub-\d{10,20})?$/,
          "An AdSense publisher ID looks like ca-pub-1234567890123456.",
        )
        .optional(),
      robotsExtra: text(2000).optional(),
    })
    .strict(),
  "blog.submissions": z
    .object({
      enabled: z.boolean().optional(),
      approvalMode: z.enum(["manual", "auto"]).optional(),
      minWords: z.coerce.number().int().min(0).max(5000).optional(),
      maxPendingPerUser: z.coerce.number().int().min(1).max(50).optional(),
      blockedUserIds: z.array(z.string().uuid()).max(500).optional(),
    })
    .strict(),
  "exams.submissions": z
    .object({
      enabled: z.boolean().optional(),
      approvalMode: z.enum(["manual", "auto"]).optional(),
      maxPendingPerUser: z.coerce.number().int().min(1).max(100).optional(),
      blockedUserIds: z.array(z.string().uuid()).max(500).optional(),
    })
    .strict(),
  "comments.policy": z
    .object({
      enabled: z.boolean().optional(),
      moderation: z.enum(["auto", "all"]).optional(),
      maxLinks: z.coerce.number().int().min(0).max(10).optional(),
      minSecondsBetween: z.coerce.number().int().min(0).max(3600).optional(),
    })
    .strict(),
  features: z
    .object({
      premiumEnabled: z.boolean().optional(),
      registrationOpen: z.boolean().optional(),
      maintenanceMode: z.boolean().optional(),
      maintenanceMessage: z.string().trim().min(1).max(280).optional(),
    })
    .strict(),
} as const;

export const settingsUpdateSchema = z.object({
  key: z.enum(SETTINGS_KEYS),
  patch: z.record(z.string(), z.unknown()),
});

export const promotionSaveSchema = z.object({
  id: z.string().uuid().nullish(),
  name: z.string().trim().min(2, "Give the placement an internal name.").max(120),
  kind: z.enum(PROMO_KINDS),
  placement: z.enum(PROMO_PLACEMENTS),
  title: opt(120),
  body: opt(400),
  imageUrl: opt(400),
  ctaLabel: opt(40),
  ctaUrl: opt(500),
  sponsorName: opt(120),
  adsenseSlot: z
    .string()
    .trim()
    .regex(/^(\d{6,20})?$/, "An ad slot ID is a number like 1234567890.")
    .nullish(),
  isActive: z.boolean().optional(),
  startsAt: z.string().datetime({ offset: true }).nullish().or(z.literal("")),
  endsAt: z.string().datetime({ offset: true }).nullish().or(z.literal("")),
});
export const promotionListSchema = z.object({ placement: z.enum(PROMO_PLACEMENTS).nullish() });
export const promotionsForSchema = z.object({
  placements: z.array(z.enum(PROMO_PLACEMENTS)).min(1).max(7),
});
export const promotionTrackSchema = z.object({
  id: z.string().uuid(),
  event: z.enum(["impression", "click"]),
});

export const mediaListSchema = z.object({
  kind: z.enum(["image", "pdf"]).nullish(),
  q: opt(120),
  unused: z.boolean().optional(),
  mine: z.boolean().optional(),
  page: z.coerce.number().int().min(1).max(10_000).optional(),
});
export const mediaUpdateSchema = z.object({ id: z.string().uuid(), alt: opt(200) });
