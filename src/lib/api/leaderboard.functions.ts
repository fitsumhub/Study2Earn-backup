/** Leaderboard server functions. Return an `ApiResult` envelope; wrap calls in `unwrap()`. */
import { createServerFn } from "@tanstack/react-start";

import type {
  LeaderboardConfig,
  LeaderboardRangeDays,
  PrizeAwardStatus,
  StandingsStatusFilter,
} from "../leaderboard-config";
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

export const leaderboardHallOfFameFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await import("../../server/api/wrap.server");
  const { leaderboardHallOfFame } = await import("../../server/services/leaderboard.server");
  return apiRun(() => leaderboardHallOfFame());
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

export const adminLeaderboardStandingsFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      period?: LeaderboardCadence;
      search?: string;
      status?: StandingsStatusFilter;
      page?: number;
      pageSize?: number;
      sortBy?: "rank" | "xp" | "seconds" | "name";
      sortDir?: "asc" | "desc";
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminLeaderboardStandings } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminLeaderboardStandings(ctx, parse(schemas.adminLeaderboardStandingsSchema, data ?? {})),
    );
  });

export const adminExportLeaderboardCsvFn = createServerFn({ method: "POST" })
  .validator(
    input<{ period?: LeaderboardCadence; search?: string; status?: StandingsStatusFilter }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminExportLeaderboardCsv } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminExportLeaderboardCsv(ctx, parse(schemas.adminExportLeaderboardCsvSchema, data ?? {})),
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

export const adminBulkLeaderboardUsersFn = createServerFn({ method: "POST" })
  .validator(
    input<{ userIds: string[]; action: "exclude" | "include" | "mark_test" | "unmark_test" }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminBulkLeaderboardUsers } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminBulkLeaderboardUsers(ctx, parse(schemas.adminBulkLeaderboardUsersSchema, data)),
    );
  });

export const adminLeaderboardStudentDetailFn = createServerFn({ method: "POST" })
  .validator(input<{ userId: string; period?: LeaderboardCadence }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminLeaderboardStudentDetail } =
      await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminLeaderboardStudentDetail(ctx, parse(schemas.adminLeaderboardStudentDetailSchema, data)),
    );
  });

export const adminPreviewLeaderboardRulesFn = createServerFn({ method: "POST" })
  .validator(input<{ period?: LeaderboardCadence; patch: Partial<LeaderboardConfig> }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminPreviewLeaderboardRules } =
      await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminPreviewLeaderboardRules(ctx, parse(schemas.adminPreviewLeaderboardRulesSchema, data)),
    );
  });

export const adminLeaderboardAuditFn = createServerFn({ method: "POST" })
  .validator(
    input<
      | {
          page?: number;
          pageSize?: number;
          action?: "all" | "config" | "user" | "bulk" | "snapshot" | "prize";
        }
      | undefined
    >(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminLeaderboardAudit } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminLeaderboardAudit(ctx, parse(schemas.adminLeaderboardAuditSchema, data ?? {})),
    );
  });

export const adminListLeaderboardSnapshotsFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const { apiRun } = await import("../../server/api/wrap.server");
    const { adminListLeaderboardSnapshots } =
      await import("../../server/services/leaderboard.server");
    return apiRun((ctx) => adminListLeaderboardSnapshots(ctx));
  },
);

export const adminCreateLeaderboardSnapshotFn = createServerFn({ method: "POST" })
  .validator(input<{ period: LeaderboardCadence; label: string; topN?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminCreateLeaderboardSnapshot } =
      await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminCreateLeaderboardSnapshot(
        ctx,
        parse(schemas.adminCreateLeaderboardSnapshotSchema, data),
      ),
    );
  });

export const adminUpdatePrizeAwardFn = createServerFn({ method: "POST" })
  .validator(
    input<{ awardId: string; status: PrizeAwardStatus; reference?: string; notes?: string }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminUpdatePrizeAward } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminUpdatePrizeAward(ctx, parse(schemas.adminUpdatePrizeAwardSchema, data)),
    );
  });

export const adminRestoreSnapshotConfigFn = createServerFn({ method: "POST" })
  .validator(input<{ snapshotId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminRestoreSnapshotConfig } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminRestoreSnapshotConfig(ctx, parse(schemas.adminSnapshotIdSchema, data)),
    );
  });

export const adminDeleteLeaderboardSnapshotFn = createServerFn({ method: "POST" })
  .validator(input<{ snapshotId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminDeleteLeaderboardSnapshot } =
      await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminDeleteLeaderboardSnapshot(ctx, parse(schemas.adminSnapshotIdSchema, data)),
    );
  });

export const adminAwardSnapshotBonusFn = createServerFn({ method: "POST" })
  .validator(input<{ awardId: string; amount: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminAwardSnapshotBonus } = await import("../../server/services/leaderboard.server");
    return apiRun((ctx) =>
      adminAwardSnapshotBonus(ctx, parse(schemas.adminAwardSnapshotBonusSchema, data)),
    );
  });
