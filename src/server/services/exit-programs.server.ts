/**
 * Server service for DB-backed Exit Exam degree programs (`exit_exam_programs` table).
 *
 * Security & invariants:
 * - All admin mutations require the `exam.manage` permission (superadmin, admin, editor, content_manager).
 * - New and imported programs are ALWAYS created as `status = 'draft'` (unpublished, hidden from students).
 * - Only safe URL protocols (`https://`, `http://`, or site-relative `/`) are accepted for `coverUrl`.
 *   Browser-only `local:` pointers are rejected so broken images never enter Postgres.
 * - Hard delete is restricted to `status = 'draft'` rows; published/archived records must be archived.
 */
import { z } from "zod";

import { examCourses } from "../../lib/exam-data";
import { EXIT_EXAM_CATEGORIES, type ExitExamCategory } from "../../lib/exit-exam-blueprints";
import { ApiError } from "../../lib/platform/constants";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q, q1, run } from "../db/client.server";
import { audit } from "./audit.server";

export type ExitProgramStatus = "draft" | "published" | "archived";

export type DbExitProgram = {
  id: string;
  code: string;
  degree: string;
  name: string;
  category: ExitExamCategory;
  track: "Natural Science" | "Social Science" | "Common";
  durationMinutes: number;
  questionsPerExam: number;
  coreAreas: string[];
  coverUrl?: string;
  catalogCode?: string;
  status: ExitProgramStatus;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};

type ProgramRow = {
  id: string;
  code: string;
  degree: string;
  name: string;
  category: string;
  track: "Natural Science" | "Social Science" | "Common";
  duration_minutes: number;
  questions_per_exam: number;
  core_areas: unknown;
  cover_url: string | null;
  catalog_code: string | null;
  status: ExitProgramStatus;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  published_at: Date | string | null;
};

const iso = (v: Date | string | null | undefined) =>
  v ? (v instanceof Date ? v.toISOString() : String(v)) : null;

const safeCoverSchema = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .nullable()
  .refine(
    (val) => {
      if (!val) return true;
      return /^(https?:\/\/|\/)/i.test(val) && !/^\/\//.test(val);
    },
    { message: "Cover image must be an uploaded shared path (/) or https:// URL." },
  );

const baseFields = {
  degree: z.string().trim().min(1, "Degree is required.").max(20),
  name: z.string().trim().min(2, "Program name is required.").max(120),
  code: z
    .string()
    .trim()
    .min(2, "Program code is required.")
    .max(32)
    .transform((s) => s.toUpperCase())
    .refine((s) => /^[A-Z0-9-]+$/.test(s), {
      message: "Code may contain only letters, numbers, and hyphens.",
    }),
  category: z.enum(EXIT_EXAM_CATEGORIES),
  track: z.enum(["Natural Science", "Social Science", "Common"]),
  durationMinutes: z.coerce.number().int().min(5).max(300),
  questionsPerExam: z.coerce.number().int().min(1).max(200),
  coreAreas: z
    .array(z.string().trim().min(1).max(80))
    .max(20)
    .transform((list) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of list) {
        const key = item.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(item);
        }
      }
      return out;
    }),
  coverUrl: safeCoverSchema,
  catalogCode: z.string().trim().max(32).optional().nullable(),
};

export const createExitProgramSchema = z.object({
  id: z
    .string()
    .trim()
    .max(80)
    .optional()
    .refine((val) => !val || /^[a-z0-9-]+$/.test(val), {
      message: "Program ID may contain only lowercase letters, numbers, and hyphens.",
    }),
  ...baseFields,
  degree: baseFields.degree.default("BSc"),
  track: baseFields.track.default("Natural Science"),
  durationMinutes: baseFields.durationMinutes.default(45),
  questionsPerExam: baseFields.questionsPerExam.default(20),
  coreAreas: baseFields.coreAreas.default([]),
});

export const updateExitProgramSchema = z.object({
  id: z.string().trim().min(1).max(80),
  degree: baseFields.degree.optional(),
  name: baseFields.name.optional(),
  code: baseFields.code.optional(),
  category: baseFields.category.optional(),
  track: baseFields.track.optional(),
  durationMinutes: baseFields.durationMinutes.optional(),
  questionsPerExam: baseFields.questionsPerExam.optional(),
  coreAreas: baseFields.coreAreas.optional(),
  coverUrl: safeCoverSchema,
  catalogCode: baseFields.catalogCode,
});

export type CreateExitProgramInput = z.infer<typeof createExitProgramSchema>;
export type UpdateExitProgramInput = z.infer<typeof updateExitProgramSchema>;

function buildSlugId(codeOrName: string): string {
  const base = codeOrName
    .toLowerCase()
    .replace(/-?exit$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `exit-${base || "program"}`;
}

function rowToProgram(row: ProgramRow): DbExitProgram {
  const areas = Array.isArray(row.core_areas)
    ? row.core_areas.map((x) => String(x).trim()).filter(Boolean)
    : [];
  const validCat = (EXIT_EXAM_CATEGORIES as readonly string[]).includes(row.category)
    ? (row.category as ExitExamCategory)
    : "Computing";
  return {
    id: row.id,
    code: row.code,
    degree: row.degree,
    name: row.name,
    category: validCat,
    track: row.track,
    durationMinutes: row.duration_minutes,
    questionsPerExam: row.questions_per_exam,
    coreAreas: areas,
    coverUrl: row.cover_url || undefined,
    catalogCode: row.catalog_code || undefined,
    status: row.status,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
    publishedAt: iso(row.published_at),
  };
}

function assertNotBuiltInCode(code: string) {
  const match = examCourses.find(
    (c) => c.level === "exit" && c.courseCode?.toUpperCase() === code.toUpperCase(),
  );
  if (match) {
    throw new ApiError(
      409,
      "duplicate_code",
      `Code "${code}" is already used by built-in program ${match.name}.`,
    );
  }
}

async function resolveUniqueId(preferred: string): Promise<string> {
  const builtInIds = new Set(examCourses.map((c) => c.id.toLowerCase()));
  let candidate = preferred;
  let suffix = 2;
  while (true) {
    if (!builtInIds.has(candidate.toLowerCase())) {
      const existing = await q1<{ id: string }>(`select id from exit_exam_programs where id = $1`, [
        candidate,
      ]);
      if (!existing) return candidate;
    }
    candidate = `${preferred}-${suffix}`;
    suffix += 1;
  }
}

export async function listAdminExitPrograms(ctx: Ctx): Promise<DbExitProgram[]> {
  requirePerm(ctx, "exam.manage");
  const rows = await q<ProgramRow>(
    `select id, code, degree, name, category, track, duration_minutes, questions_per_exam,
            core_areas, cover_url, catalog_code, status, created_by, updated_by,
            created_at, updated_at, published_at
       from exit_exam_programs
      order by created_at desc, name asc`,
  );
  return rows.map(rowToProgram);
}

/** Public view of a published program: no staff identities, drafts and archived rows never appear. */
export type PublicExitProgram = Pick<
  DbExitProgram,
  | "id" | "code" | "degree" | "name" | "category" | "track"
  | "durationMinutes" | "questionsPerExam" | "coreAreas" | "coverUrl" | "catalogCode"
>;

export async function listPublishedExitPrograms(): Promise<PublicExitProgram[]> {
  const rows = await q<ProgramRow>(
    `select id, code, degree, name, category, track, duration_minutes, questions_per_exam,
            core_areas, cover_url, catalog_code, status, created_by, updated_by,
            created_at, updated_at, published_at
       from exit_exam_programs
      where status = 'published'
      order by published_at asc nulls last, name asc`,
  );
  return rows.map((row) => {
    const p = rowToProgram(row);
    return {
      id: p.id, code: p.code, degree: p.degree, name: p.name, category: p.category,
      track: p.track, durationMinutes: p.durationMinutes, questionsPerExam: p.questionsPerExam,
      coreAreas: p.coreAreas, coverUrl: p.coverUrl, catalogCode: p.catalogCode,
    };
  });
}

export async function createExitProgram(
  ctx: Ctx,
  rawInput: CreateExitProgramInput,
): Promise<DbExitProgram> {
  const user = requirePerm(ctx, "exam.manage");
  const parsed = createExitProgramSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ApiError(400, "invalid_input", parsed.error.issues[0]?.message ?? "Invalid program.");
  }
  const input = parsed.data;
  assertNotBuiltInCode(input.code);

  const dup = await q1<{ id: string; name: string }>(
    `select id, name from exit_exam_programs where upper(code) = upper($1)`,
    [input.code],
  );
  if (dup) {
    throw new ApiError(
      409,
      "duplicate_code",
      `Code "${input.code}" is already used by ${dup.name}.`,
    );
  }

  const id = await resolveUniqueId(input.id?.trim() || buildSlugId(input.code || input.name));
  const row = await q1<ProgramRow>(
    `insert into exit_exam_programs (
        id, code, degree, name, category, track, duration_minutes, questions_per_exam,
        core_areas, cover_url, catalog_code, status, created_by, updated_by
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, 'draft', $12, $12)
     returning id, code, degree, name, category, track, duration_minutes, questions_per_exam,
               core_areas, cover_url, catalog_code, status, created_by, updated_by,
               created_at, updated_at, published_at`,
    [
      id,
      input.code,
      input.degree,
      input.name,
      input.category,
      input.track,
      input.durationMinutes,
      input.questionsPerExam,
      JSON.stringify(input.coreAreas),
      input.coverUrl || null,
      input.catalogCode ? input.catalogCode.toUpperCase() : null,
      user.id,
    ],
  );
  if (!row) throw new ApiError(500, "create_failed", "Could not create program.");

  await audit(
    ctx,
    "exit_program.create",
    { type: "exit_exam_program", id: row.id },
    `Created draft program ${row.degree} ${row.name} (${row.code})`,
    { code: row.code, status: "draft" },
  );
  return rowToProgram(row);
}

export async function updateExitProgram(
  ctx: Ctx,
  rawInput: UpdateExitProgramInput,
): Promise<DbExitProgram> {
  const user = requirePerm(ctx, "exam.manage");
  const parsed = updateExitProgramSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ApiError(400, "invalid_input", parsed.error.issues[0]?.message ?? "Invalid update.");
  }
  const input = parsed.data;
  const existing = await q1<ProgramRow>(
    `select id, code, degree, name, category, track, duration_minutes, questions_per_exam,
            core_areas, cover_url, catalog_code, status, created_by, updated_by,
            created_at, updated_at, published_at
       from exit_exam_programs where id = $1`,
    [input.id],
  );
  if (!existing) throw new ApiError(404, "not_found", "Program not found.");

  const nextCode = input.code ?? existing.code;
  if (nextCode.toUpperCase() !== existing.code.toUpperCase()) {
    assertNotBuiltInCode(nextCode);
    const dup = await q1<{ id: string; name: string }>(
      `select id, name from exit_exam_programs where upper(code) = upper($1) and id <> $2`,
      [nextCode, existing.id],
    );
    if (dup) {
      throw new ApiError(
        409,
        "duplicate_code",
        `Code "${nextCode}" is already used by ${dup.name}.`,
      );
    }
  }

  const nextAreas =
    input.coreAreas !== undefined
      ? input.coreAreas
      : Array.isArray(existing.core_areas)
        ? existing.core_areas.map(String)
        : [];
  const nextCover = input.coverUrl === undefined ? existing.cover_url : input.coverUrl || null;
  const nextCatalogCode =
    input.catalogCode === undefined
      ? existing.catalog_code
      : input.catalogCode
        ? input.catalogCode.toUpperCase()
        : null;

  const row = await q1<ProgramRow>(
    `update exit_exam_programs
        set code = $2,
            degree = $3,
            name = $4,
            category = $5,
            track = $6,
            duration_minutes = $7,
            questions_per_exam = $8,
            core_areas = $9::jsonb,
            cover_url = $10,
            catalog_code = $11,
            updated_by = $12,
            updated_at = now()
      where id = $1
     returning id, code, degree, name, category, track, duration_minutes, questions_per_exam,
               core_areas, cover_url, catalog_code, status, created_by, updated_by,
               created_at, updated_at, published_at`,
    [
      existing.id,
      nextCode,
      input.degree ?? existing.degree,
      input.name ?? existing.name,
      input.category ?? existing.category,
      input.track ?? existing.track,
      input.durationMinutes ?? existing.duration_minutes,
      input.questionsPerExam ?? existing.questions_per_exam,
      JSON.stringify(nextAreas),
      nextCover,
      nextCatalogCode,
      user.id,
    ],
  );
  if (!row) throw new ApiError(500, "update_failed", "Could not update program.");

  await audit(
    ctx,
    "exit_program.update",
    { type: "exit_exam_program", id: row.id },
    `Updated program ${row.degree} ${row.name} (${row.code})`,
    { code: row.code },
  );
  return rowToProgram(row);
}

export async function setExitProgramStatus(
  ctx: Ctx,
  id: string,
  nextStatus: "draft" | "archived",
): Promise<DbExitProgram> {
  const user = requirePerm(ctx, "exam.manage");
  const row = await q1<ProgramRow>(
    `update exit_exam_programs
        set status = $2,
            updated_by = $3,
            updated_at = now()
      where id = $1
     returning id, code, degree, name, category, track, duration_minutes, questions_per_exam,
               core_areas, cover_url, catalog_code, status, created_by, updated_by,
               created_at, updated_at, published_at`,
    [id, nextStatus, user.id],
  );
  if (!row) throw new ApiError(404, "not_found", "Program not found.");

  await audit(
    ctx,
    nextStatus === "archived" ? "exit_program.archive" : "exit_program.restore",
    { type: "exit_exam_program", id: row.id },
    `${nextStatus === "archived" ? "Archived" : "Restored to draft"} program ${row.degree} ${row.name}`,
  );
  return rowToProgram(row);
}

export async function deleteDraftExitProgram(ctx: Ctx, id: string): Promise<{ deleted: true }> {
  requirePerm(ctx, "exam.manage");
  const existing = await q1<{
    id: string;
    status: ExitProgramStatus;
    degree: string;
    name: string;
  }>(`select id, status, degree, name from exit_exam_programs where id = $1`, [id]);
  if (!existing) throw new ApiError(404, "not_found", "Program not found.");
  if (existing.status !== "draft") {
    throw new ApiError(
      409,
      "cannot_delete_non_draft",
      "Only draft programs can be deleted. Archive this program instead.",
    );
  }
  await run(`delete from exit_exam_programs where id = $1`, [id]);
  await audit(
    ctx,
    "exit_program.delete",
    { type: "exit_exam_program", id },
    `Deleted draft program ${existing.degree} ${existing.name}`,
  );
  return { deleted: true };
}

export async function importLocalExitPrograms(
  ctx: Ctx,
  items: CreateExitProgramInput[],
): Promise<{
  imported: DbExitProgram[];
  skipped: { code: string; reason: string }[];
}> {
  requirePerm(ctx, "exam.manage");
  if (!Array.isArray(items) || items.length === 0) {
    return { imported: [], skipped: [] };
  }
  const imported: DbExitProgram[] = [];
  const skipped: { code: string; reason: string }[] = [];

  for (const raw of items.slice(0, 100)) {
    const label = String(raw?.code ?? raw?.name ?? "unknown").toUpperCase();
    try {
      const sanitized: CreateExitProgramInput = {
        ...raw,
        // Drop any browser-local cover URLs if the caller didn't upload them first.
        coverUrl: raw.coverUrl && /^local:/i.test(raw.coverUrl) ? undefined : raw.coverUrl,
      };
      const created = await createExitProgram(ctx, sanitized);
      imported.push(created);
    } catch (e) {
      skipped.push({
        code: label,
        reason: e instanceof Error ? e.message : "Could not import program.",
      });
    }
  }
  return { imported, skipped };
}
