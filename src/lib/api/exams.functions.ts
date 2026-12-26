/**
 * The past-exam archive as server functions: browse / filter / detail / landing pages, view
 * counting, member submissions and the review queue. Every call returns an `ApiResult`.
 */
import { createServerFn } from "@tanstack/react-start";

import type {
  AccessTier,
  ExamLanguage,
  ExamStatus,
  ExamType,
  Semester,
} from "../platform/constants";
import type { ExamFormatFilter } from "../platform/exam-query";
import type { ExamInputDto } from "../platform/types";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  exams: await import("../../server/services/exams.server"),
  subs: await import("../../server/services/exam-submissions.server"),
  schemas: await import("../platform/schemas"),
});

export type ExamQuery = {
  q?: string;
  university?: string;
  faculty?: string;
  department?: string;
  course?: string;
  year?: number;
  semester?: Semester;
  type?: ExamType;
  language?: ExamLanguage;
  access?: AccessTier;
  answers?: boolean;
  format?: ExamFormatFilter;
  sort?: "newest" | "oldest" | "popular" | "title";
  page?: number;
  pageSize?: number;
};

// ── Public ──────────────────────────────────────────────────────────────────

export const listExamsFn = createServerFn({ method: "POST" })
  .validator(input<ExamQuery>())
  .handler(async ({ data }) => {
    const { apiRun, parse, exams, schemas } = await mods();
    return apiRun(async () => exams.listExams(parse(schemas.examQuerySchema, data ?? {})));
  });

/** Filter-sidebar choices with counts that respect the current selection. */
export const getExamFacetsFn = createServerFn({ method: "POST" })
  .validator(input<ExamQuery>())
  .handler(async ({ data }) => {
    const { apiRun, parse, exams, schemas } = await mods();
    return apiRun(async () => exams.getExamFacets(parse(schemas.examQuerySchema, data ?? {})));
  });

/** Universities / departments / courses for the submit form (including ones with no papers yet). */
export const getExamTaxonomyFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, exams } = await mods();
  return apiRun(async () => exams.getExamTaxonomy());
});

export const getExamFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, exams, schemas } = await mods();
    return apiRun(async (ctx) => exams.getExam(ctx, parse(schemas.slugSchema, data).slug));
  });

export const recordExamViewFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      examId: string;
      visitor?: string | null;
      referrer?: string | null;
      lang?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, exams, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.examViewSchema, data);
      return exams.recordExamView(ctx, v.examId, {
        visitor: v.visitor,
        referrer: v.referrer,
        lang: v.lang,
      });
    });
  });

export const getExamLandingFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      kind: "university" | "department" | "course";
      slug: string;
      page?: number;
      sort?: ExamQuery["sort"];
      year?: number;
      type?: ExamType;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, exams, schemas } = await mods();
    return apiRun(async () => {
      const v = parse(schemas.examLandingSchema, data);
      return exams.getExamLanding(v.kind, v.slug, {
        page: v.page,
        sort: v.sort,
        year: v.year,
        type: v.type,
      });
    });
  });

// ── Members ─────────────────────────────────────────────────────────────────

export const submitExamFn = createServerFn({ method: "POST" })
  .validator(input<ExamInputDto>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, subs, schemas } = await mods();
    return apiRun(async (ctx) =>
      subs.submitExam(
        ctx,
        ctxMod.requireUser(ctx),
        parse(schemas.examInputSchema, data) as ExamInputDto,
      ),
    );
  });

/** Edit a paper: staff any paper, the submitter their own pending/rejected one. Send only what changed. */
export const updateExamFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; patch: Partial<ExamInputDto> }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, subs, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.examUpdateSchema, data);
      return subs.updateExam(ctx, ctxMod.requireUser(ctx), v.id, v.patch as ExamInputDto);
    });
  });

export const getExamForEditFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, subs, schemas } = await mods();
    return apiRun(async (ctx) =>
      subs.getExamForEdit(ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id),
    );
  });

export const listMyExamsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, exams } = await mods();
  return apiRun(async (ctx) => exams.listMyExams(ctxMod.requireUser(ctx)));
});

/** Withdraw (member, own pending/rejected paper) or trash (staff). */
export const deleteExamFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, subs, schemas } = await mods();
    return apiRun(async (ctx) => {
      await subs.deleteExam(ctx, ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id);
      return { ok: true as const };
    });
  });

// ── Staff ───────────────────────────────────────────────────────────────────

export const reviewExamFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      id: string;
      decision: "verify" | "reject" | "archive" | "unarchive";
      reason?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, subs, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.examReviewSchema, data);
      return subs.reviewExam(ctx, ctxMod.requireUser(ctx), v.id, v.decision, { reason: v.reason });
    });
  });

export const restoreExamFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, subs, schemas } = await mods();
    return apiRun(async (ctx) => {
      await subs.restoreExam(ctx, ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id);
      return { ok: true as const };
    });
  });

export const listAdminExamsFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      status?: ExamStatus | "trashed" | "all";
      q?: string;
      university?: string;
      type?: ExamType;
      year?: number;
      access?: AccessTier;
      reported?: boolean;
      sort?: "newest" | "oldest" | "downloads" | "views" | "reports";
      page?: number;
      pageSize?: number;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, subs, schemas } = await mods();
    return apiRun(async (ctx) =>
      subs.listAdminExams(ctxMod.requireUser(ctx), parse(schemas.adminExamListSchema, data ?? {})),
    );
  });
