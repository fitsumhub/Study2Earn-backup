/** Leaderboard server functions. Return an `ApiResult` envelope; wrap calls in `unwrap()`. */
import { createServerFn } from "@tanstack/react-start";

import type { LeaderboardConfig, LeaderboardRangeDays } from "../leaderboard-config";
import type { LeaderboardCadence } from "../leaderboard-period";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  schemas: await import("../platform/schemas"),
});

export const getLeaderboardConfigFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await import("../../server/api/wrap.server");
  const { getPublicLeaderboardConfig } = await import("../../server/services/leaderboard.server");
  return apiRun(() => getPublicLeaderboardConfig());
});

export const leaderboardFn = createServerFn({ method: "POST" })
  .validator(input<{ period: LeaderboardCadence }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { leaderboard } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) => leaderboard(ctx, parse(schemas.leaderboardSchema, data)));
  });

export const universityBoardFn = createServerFn({ method: "POST" })
  .validator(input<{ period: LeaderboardCadence; university: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { universityStudents } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) => universityStudents(ctx, parse(schemas.universityBoardSchema, data)));
  });

export const adminLeaderboardOverviewFn = createServerFn({ method: "POST" })
  .validator(input<{ period?: LeaderboardCadence; rangeDays?: LeaderboardRangeDays } | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminLeaderboardOverview } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminLeaderboardOverview(ctx, parse(schemas.adminLeaderboardOverviewSchema, data ?? {})),
    );
  });

export const adminSaveLeaderboardConfigFn = createServerFn({ method: "POST" })
  .validator(input<Partial<LeaderboardConfig>>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminSaveLeaderboardConfig } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminSaveLeaderboardConfig(ctx, parse(schemas.leaderboardConfigPatchSchema, data)),
    );
  });

export const adminToggleLeaderboardUserFn = createServerFn({ method: "POST" })
  .validator(
    input<{ userId: string; action: "exclude" | "include" | "mark_test" | "unmark_test" }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminToggleLeaderboardUser } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminToggleLeaderboardUser(ctx, parse(schemas.adminToggleLeaderboardUserSchema, data)),
    );
  });
