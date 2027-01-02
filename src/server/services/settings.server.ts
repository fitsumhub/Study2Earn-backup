/** Typed site settings stored as JSON in `site_settings`, with defaults and a short cache. */
import {
  DEFAULT_LEADERBOARD_CONFIG,
  normalizeLeaderboardConfig,
  type LeaderboardConfig,
} from "../../lib/leaderboard-config";
import type { PermissionOverrides } from "../../lib/platform/constants";
import { DEFAULT_HERO, normalizeHero, type HeroCard } from "../../lib/platform/hero-card";
import { DEFAULT_RBAC_POLICY, type RbacPolicyDto } from "../../lib/platform/role-requests-schemas";
import { q, q1, run } from "../db/client.server";

export const SETTING_DEFAULTS = {
  "home.hero": DEFAULT_HERO as HeroCard,
  "site.identity": {
    name: "Study2Earn",
    tagline: "Master your exams. Earn your future.",
    description:
      "Past exams, study guides and exit-exam preparation for Ethiopian university students.",
    contactEmail: "",
    telegramUrl: "https://t.me/Study2EarnEthiopia",
    twitterHandle: "@Study2EarnET",
  },
  "seo.global": {
    titleSuffix: "Study2Earn",
    defaultOgImage: "/og-image.jpg",
    ga4MeasurementId: "",
    googleSiteVerification: "",
    bingSiteVerification: "",
    adsensePublisherId: "",
    robotsExtra: "",
  },
  "blog.submissions": {
    enabled: true,
    approvalMode: "manual" as "manual" | "auto",
    minWords: 150,
    maxPendingPerUser: 3,
    blockedUserIds: [] as string[],
  },
  "exams.submissions": {
    enabled: true,
    approvalMode: "manual" as "manual" | "auto",
    maxPendingPerUser: 5,
    blockedUserIds: [] as string[],
  },
  "comments.policy": {
    enabled: true,
    /** auto = publish immediately unless it looks like spam; all = hold every comment for review. */
    moderation: "auto" as "auto" | "all",
    maxLinks: 1,
    minSecondsBetween: 15,
  },
  features: {
    premiumEnabled: false,
    registrationOpen: true,
    /** Maintenance: visitors see the message; staff who can change settings still get in. */
    maintenanceMode: false as boolean,
    maintenanceMessage: "We are doing some maintenance. Please check back shortly." as string,
  },
  "rbac.policy": DEFAULT_RBAC_POLICY as RbacPolicyDto,
  "rbac.permissions": { overrides: {} as PermissionOverrides },
  "leaderboard.config": DEFAULT_LEADERBOARD_CONFIG as LeaderboardConfig,
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
// Widen literal types ("manual") back to their declared unions while keeping shapes.
export type SettingValue<K extends SettingKey> = {
  -readonly [P in keyof (typeof SETTING_DEFAULTS)[K]]: (typeof SETTING_DEFAULTS)[K][P] extends readonly (infer U)[]
    ? U[]
    : (typeof SETTING_DEFAULTS)[K][P];
};

type G = typeof globalThis & { __s2eSettings?: Map<string, { v: unknown; at: number }> };
const g = globalThis as G;
const TTL_MS = 15_000;

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const cache = (g.__s2eSettings ??= new Map());
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v as SettingValue<K>;
  const row = await q1<{ value: Record<string, unknown> }>(
    `select value from site_settings where key = $1`,
    [key],
  );
  const merged = (
    key === "home.hero"
      ? normalizeHero(row?.value)
      : key === "leaderboard.config"
        ? normalizeLeaderboardConfig(row?.value)
        : { ...(SETTING_DEFAULTS[key] as object), ...(row?.value ?? {}) }
  ) as SettingValue<K>;
  cache.set(key, { v: merged, at: Date.now() });
  return merged;
}

export async function setSetting<K extends SettingKey>(
  key: K,
  patch: Partial<SettingValue<K>>,
  userId: string | null,
): Promise<SettingValue<K>> {
  const current = await getSetting(key);
  const next = { ...current, ...patch };
  await run(
    `insert into site_settings (key, value, updated_by, updated_at) values ($1, $2::jsonb, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [key, JSON.stringify(next), userId],
  );
  g.__s2eSettings?.delete(key);
  return next;
}

/** Forget a cached value, so the next read comes from the database. */
export const dropCachedSetting = (key: SettingKey) => void g.__s2eSettings?.delete(key);

export async function allSettings() {
  const rows = await q<{ key: string; updated_at: Date }>(
    `select key, updated_at from site_settings`,
  );
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(SETTING_DEFAULTS) as SettingKey[]) out[k] = await getSetting(k);
  return { values: out, updatedAt: Object.fromEntries(rows.map((r) => [r.key, r.updated_at])) };
}
