/** Server functions for the admin Students Directory & Category Management Hub. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { StudentsDirectoryQuery } from "../students-directory-types";
import { input } from "./client";

const categorySchema = z.enum([
  "all",
  "active",
  "suspended",
  "new_7d",
  "top_earners",
  "cashout_ready",
  "exam_takers",
  "readers",
  "zero_xp",
  "verified",
  "unverified",
  "premium",
  "staff",
  "restricted",
  "flagged",
  "leaderboard_hidden",
  "test_accounts",
  "missing_profile",
]);

const querySchema = z.object({
  category: categorySchema.optional(),
  search: z.string().trim().max(120).optional(),
  university: z.string().trim().max(120).optional(),
  program: z.string().trim().max(120).optional(),
  role: z.string().trim().max(40).optional(),
  xpTier: z.enum(["all", "zero", "low", "mid", "high"]).optional(),
  sort: z
    .enum([
      "newest",
      "oldest",
      "xp_desc",
      "xp_asc",
      "reading_desc",
      "exams_desc",
      "name_asc",
      "last_login_desc",
    ])
    .optional(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
});

const exportSchema = querySchema.extend({
  selectedIds: z.array(z.string().uuid()).max(500).optional(),
});

const wrap = async () => ({
  ...(await import("../../server/api/wrap.server")),
  svc: await import("../../server/services/students-admin.server"),
});

export const adminStudentsDirectoryFn = createServerFn({ method: "POST" })
  .validator(input<StudentsDirectoryQuery | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.listStudentsDirectory(ctx, parse(querySchema, data ?? {})));
  });

export const exportStudentsDirectoryCsvFn = createServerFn({ method: "POST" })
  .validator(input<(StudentsDirectoryQuery & { selectedIds?: string[] }) | undefined>())
  .handler(async ({ data }) => {
    const { apiRun, parse, svc } = await wrap();
    return apiRun((ctx) => svc.exportStudentsDirectoryCsv(ctx, parse(exportSchema, data ?? {})));
  });
