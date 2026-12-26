/** Server functions for cross-student Sponsor Ad analytics. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  analytics: await import("../../server/services/ad-analytics.server"),
});

const trackAdSchema = z.object({
  adId: z.string().trim().min(2).max(120),
  event: z.enum(["impression", "click"]),
});

const statsDaysSchema = z.object({ days: z.number().int().min(1).max(365).optional() }).optional();
const resetAdSchema = z.object({ adId: z.string().trim().min(1).max(120).nullish() }).optional();

export const trackSponsorAdFn = createServerFn({ method: "POST" })
  .validator(input<{ adId: string; event: "impression" | "click" }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, analytics } = await mods();
    return apiRun((ctx) => analytics.recordSponsorAdEvent(ctx, parse(trackAdSchema, data)));
  });

export const getSponsorAdStatsFn = createServerFn({ method: "POST" })
  .validator(input<{ days?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, analytics } = await mods();
    return apiRun((ctx) => {
      const parsed = parse(statsDaysSchema, data);
      return analytics.getSponsorAdStats(ctx, parsed?.days);
    });
  });

export const resetSponsorAdStatsFn = createServerFn({ method: "POST" })
  .validator(input<{ adId?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, analytics } = await mods();
    return apiRun((ctx) => {
      const parsed = parse(resetAdSchema, data);
      return analytics.resetSponsorAdStats(ctx, parsed?.adId ?? null);
    });
  });
