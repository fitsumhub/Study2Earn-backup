/** Leaderboard server functions. Return an `ApiResult` envelope; wrap calls in `unwrap()`. */
import { createServerFn } from "@tanstack/react-start";

import type { LeaderboardCadence } from "../leaderboard-period";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  schemas: await import("../platform/schemas"),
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
