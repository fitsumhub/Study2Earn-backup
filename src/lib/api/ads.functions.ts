/** Server functions for cross-student Sponsor Ad analytics. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  analytics: await import("../../server/services/ad-analytics.server"),
});

export const trackSponsorAdFn = createServerFn({ method: "POST" })
  .validator(input<{ adId: string; event: "impression" | "click" }>())
  .handler(async ({ data }) => {
    const { apiRun, analytics } = await mods();
    const parsed = z
      .object({
        adId: z.string().trim().min(2).max(120),
        event: z.enum(["impression", "click"]),
      })
      .parse(data);
    return apiRun((ctx) => analytics.recordSponsorAdEvent(ctx, parsed));
  });

export const getSponsorAdStatsFn = createServerFn({ method: "POST" })
  .validator(input<{ days?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, analytics } = await mods();
    const days = data?.days;
    return apiRun((ctx) => analytics.getSponsorAdStats(ctx, days));
  });

export const resetSponsorAdStatsFn = createServerFn({ method: "POST" })
  .validator(input<{ adId?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, analytics } = await mods();
    const adId = data?.adId ? z.string().trim().max(120).parse(data.adId) : null;
    return apiRun((ctx) => analytics.resetSponsorAdStats(ctx, adId));
  });
