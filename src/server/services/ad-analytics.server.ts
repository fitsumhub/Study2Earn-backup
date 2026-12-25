/**
 * Server-side Sponsor Ad delivery telemetry stored in Postgres (`sponsor_ad_daily_stats`).
 * Tracks cross-student impressions and clicks across Cloudflare Worker isolates with bot filtering
 * and per-visitor rate limiting.
 */
import { ApiError } from "../../lib/platform/constants";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q, run } from "../db/client.server";
import { rateLimit } from "../security/ratelimit.server";
import { audit } from "./audit.server";
import { isBot } from "./traffic.server";

const AD_ID_RE = /^[a-z0-9][a-z0-9_-]{1,120}$/i;

export type SponsorAdStatsMap = Record<
  string,
  {
    impressions: number;
    clicks: number;
    daily: Record<string, { i: number; c: number }>;
  }
>;

export type SponsorAdStatsResponse = {
  days: number;
  byAd: SponsorAdStatsMap;
  updatedAt: string;
};

function assertAdId(adId: string): string {
  const clean = String(adId ?? "").trim();
  if (!AD_ID_RE.test(clean)) {
    throw new ApiError(400, "bad_ad_id", "Invalid sponsor ad identifier.");
  }
  return clean;
}

/** Public, bot-filtered, rate-limited impression/click counter. */
export async function recordSponsorAdEvent(
  ctx: Ctx,
  input: { adId: string; event: "impression" | "click" },
): Promise<{ recorded: boolean }> {
  const adId = assertAdId(input.adId);
  if (input.event !== "impression" && input.event !== "click") {
    throw new ApiError(400, "bad_event", "Event must be impression or click.");
  }
  if (isBot(ctx.userAgent)) return { recorded: false };

  const limit = input.event === "click" ? 5 : 30;
  const rl = rateLimit(`spad:${ctx.ipHash}:${adId}:${input.event}`, limit, 10 * 60_000);
  if (!rl.ok) return { recorded: false };

  const incImp = input.event === "impression" ? 1 : 0;
  const incClk = input.event === "click" ? 1 : 0;

  await run(
    `insert into sponsor_ad_daily_stats (ad_id, day, impressions, clicks)
     values ($1, current_date, $2, $3)
     on conflict (ad_id, day) do update
       set impressions = sponsor_ad_daily_stats.impressions + excluded.impressions,
           clicks = sponsor_ad_daily_stats.clicks + excluded.clicks`,
    [adId, incImp, incClk],
  );
  return { recorded: true };
}

/** Admin-only cross-student totals + daily breakdown per ad ID. */
export async function getSponsorAdStats(ctx: Ctx, days = 14): Promise<SponsorAdStatsResponse> {
  requirePerm(ctx, "settings.manage");
  const windowDays = Math.min(90, Math.max(7, Math.round(Number(days) || 14)));

  const totals = await q<{ ad_id: string; impressions: number; clicks: number }>(
    `select ad_id, coalesce(sum(impressions), 0)::int as impressions, coalesce(sum(clicks), 0)::int as clicks
       from sponsor_ad_daily_stats
      group by ad_id`,
  );

  const dailyRows = await q<{ ad_id: string; day: string; impressions: number; clicks: number }>(
    `select ad_id, to_char(day, 'YYYY-MM-DD') as day, impressions::int as impressions, clicks::int as clicks
       from sponsor_ad_daily_stats
      where day >= current_date - ($1::int - 1)
      order by day asc`,
    [windowDays],
  );

  const byAd: SponsorAdStatsMap = {};
  for (const row of totals) {
    byAd[row.ad_id] = {
      impressions: row.impressions,
      clicks: row.clicks,
      daily: {},
    };
  }
  for (const row of dailyRows) {
    const entry = (byAd[row.ad_id] ??= { impressions: 0, clicks: 0, daily: {} });
    entry.daily[row.day] = { i: row.impressions, c: row.clicks };
  }

  return {
    days: windowDays,
    byAd,
    updatedAt: new Date().toISOString(),
  };
}

/** Admin-only reset for one ad or all sponsor ad analytics. */
export async function resetSponsorAdStats(
  ctx: Ctx,
  adId?: string | null,
): Promise<{ cleared: boolean }> {
  requirePerm(ctx, "settings.manage");
  if (adId) {
    const clean = assertAdId(adId);
    await run(`delete from sponsor_ad_daily_stats where ad_id = $1`, [clean]);
    await audit(ctx, "ads.stats_reset", { type: "setting", id: clean }, `Reset stats for ${clean}`);
  } else {
    await run(`delete from sponsor_ad_daily_stats`);
    await audit(
      ctx,
      "ads.stats_reset",
      { type: "setting", id: "sponsor_ad_daily_stats" },
      "Reset all sponsor ad stats",
    );
  }
  return { cleared: true };
}
