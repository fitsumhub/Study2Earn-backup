/**
 * Server functions for DB-backed Exit Exam programs (`exit_exam_programs`).
 * All staff functions check `exam.manage` inside the service.
 */
import { createServerFn } from "@tanstack/react-start";

import type {
  CreateExitProgramInput,
  UpdateExitProgramInput,
} from "../../server/services/exit-programs.server";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  exitPrograms: await import("../../server/services/exit-programs.server"),
});

export const adminListExitProgramsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun, exitPrograms } = await mods();
  return apiRun((ctx) => exitPrograms.listAdminExitPrograms(ctx));
});

/** Public: published DB-backed exit programs for the student /exams page. */
export const publicListPublishedExitProgramsFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const { apiRun, exitPrograms } = await mods();
    return apiRun(() => exitPrograms.listPublishedExitPrograms());
  },
);

export const adminCreateExitProgramFn = createServerFn({ method: "POST" })
  .validator(input<CreateExitProgramInput>())
  .handler(async ({ data }) => {
    const { apiRun, exitPrograms } = await mods();
    return apiRun((ctx) => exitPrograms.createExitProgram(ctx, data));
  });

export const adminUpdateExitProgramFn = createServerFn({ method: "POST" })
  .validator(input<UpdateExitProgramInput>())
  .handler(async ({ data }) => {
    const { apiRun, exitPrograms } = await mods();
    return apiRun((ctx) => exitPrograms.updateExitProgram(ctx, data));
  });

export const adminArchiveExitProgramFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, exitPrograms } = await mods();
    return apiRun((ctx) => exitPrograms.setExitProgramStatus(ctx, data.id, "archived"));
  });

export const adminRestoreExitProgramFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, exitPrograms } = await mods();
    return apiRun((ctx) => exitPrograms.setExitProgramStatus(ctx, data.id, "draft"));
  });

export const adminDeleteDraftExitProgramFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, exitPrograms } = await mods();
    return apiRun((ctx) => exitPrograms.deleteDraftExitProgram(ctx, data.id));
  });

export const adminImportLocalExitProgramsFn = createServerFn({ method: "POST" })
  .validator(input<{ items: CreateExitProgramInput[] }>())
  .handler(async ({ data }) => {
    const { apiRun, exitPrograms } = await mods();
    return apiRun((ctx) => exitPrograms.importLocalExitPrograms(ctx, data.items));
  });
