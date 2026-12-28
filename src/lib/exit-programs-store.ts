/**
 * Local admin store for custom / staged MoE Exit Exam degree programs.
 * Stored in localStorage (`study2earn-exit-programs`) so admins can plan and organize new programs
 * directly in `/admin?section=exitExams` without modifying database schemas, server rules, or
 * hardcoded `examCourses`.
 */
import { useCallback, useEffect, useState } from "react";

import { examCourses, type ExamCourse, type ExitDepartment } from "@/lib/exam-data";
import {
  ETHIOPIA_EXIT_EXAM_CATALOG,
  type ExitExamCategory,
  type ExitProgramCatalogEntry,
} from "@/lib/exit-exam-blueprints";

const STORAGE_KEY = "study2earn-exit-programs";
const CHANGE_EVENT = "exit-programs-change";

export type CustomExitProgram = {
  /** Stable course-like ID, e.g. `exit-it` or `exit-civil-engineering`. */
  id: string;
  /** Short MoE-style code, e.g. `IT-EXIT`. */
  code: string;
  /** Degree prefix, e.g. `BSc`, `BA`, `LL.B`, `BPharm`. */
  degree: string;
  /** Program name without degree prefix, e.g. `Information Technology`. */
  name: string;
  /** Academic field / category from `EXIT_EXAM_CATEGORIES`. */
  category: ExitExamCategory;
  /** Curriculum track. */
  track: "Natural Science" | "Social Science" | "Common";
  /** Default sitting duration in minutes. */
  durationMinutes: number;
  /** Default questions drawn per sitting. */
  questionsPerExam: number;
  /** Competency areas shown in the program directory and drill-down. */
  coreAreas: string[];
  /** Optional cover image URL; falls back to `<CourseCover>` generated gradient + icon. */
  coverUrl?: string;
  /** Optional source MoE catalog code if promoted from the 69-program list. */
  catalogCode?: string;
  createdAt: string;
  updatedAt: string;
};

export type CustomExitProgramInput = Omit<CustomExitProgram, "id" | "createdAt" | "updatedAt"> & {
  id?: string;
};

const KNOWN_EXIT_DEPTS = new Set<ExitDepartment>([
  "Computing",
  "Engineering",
  "Business",
  "Law",
  "Health",
]);

/** Convert a short slug/code into a clean `exit-*` ID. */
export function buildProgramId(codeOrName: string): string {
  const base = codeOrName
    .toLowerCase()
    .replace(/-?exit$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `exit-${base || "program"}`;
}

/** Suggest an `XXXX-EXIT` code from a program name. */
export function suggestProgramCode(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((w) => w && !["OF", "AND", "IN", "THE", "FOR"].includes(w));
  if (words.length === 0) return "PROG-EXIT";
  if (words.length === 1) return `${words[0].slice(0, 4)}-EXIT`;
  const initials = words
    .map((w) => w[0])
    .join("")
    .slice(0, 4);
  return `${initials.length >= 2 ? initials : words[0].slice(0, 4)}-EXIT`;
}

/** Map a custom program into an `ExamCourse` shape so `<CourseCover>` and summaries work cleanly. */
export function customProgramToCourse(prog: CustomExitProgram): ExamCourse {
  const dept: ExitDepartment | undefined = KNOWN_EXIT_DEPTS.has(prog.category as ExitDepartment)
    ? (prog.category as ExitDepartment)
    : undefined;
  return {
    id: prog.id,
    name: `${prog.degree} ${prog.name}`.trim(),
    short: `${prog.code.replace(/-EXIT$/i, "")} Exit`,
    category: prog.track,
    level: "exit",
    department: dept,
    courseCode: prog.code,
    durationMinutes: prog.durationMinutes,
    questionsPerExam: prog.questionsPerExam,
    coverUrl: prog.coverUrl || undefined,
    chapters: [],
  };
}

/** Map a custom program to an `ExitProgramCatalogEntry` for the MoE catalog directory. */
export function customProgramToCatalogEntry(prog: CustomExitProgram): ExitProgramCatalogEntry {
  return {
    code: prog.code,
    name: prog.name,
    degree: prog.degree,
    category: prog.category,
    track: prog.track,
    coreAreas: prog.coreAreas,
    liveCourseId: prog.id,
  };
}

function sanitize(raw: unknown): CustomExitProgram[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomExitProgram[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const p = item as Partial<CustomExitProgram>;
    if (!p.id || !p.name || !p.code) continue;
    const id = String(p.id).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      code: String(p.code).trim().toUpperCase(),
      degree: String(p.degree || "BSc").trim(),
      name: String(p.name).trim(),
      category: p.category ?? "Computing",
      track: p.track ?? "Natural Science",
      durationMinutes: Math.max(5, Math.min(300, Number(p.durationMinutes) || 45)),
      questionsPerExam: Math.max(1, Math.min(200, Number(p.questionsPerExam) || 20)),
      coreAreas: Array.isArray(p.coreAreas)
        ? p.coreAreas.map((s) => String(s).trim()).filter(Boolean)
        : [],
      coverUrl: typeof p.coverUrl === "string" && p.coverUrl.trim() ? p.coverUrl.trim() : undefined,
      catalogCode: typeof p.catalogCode === "string" ? p.catalogCode : undefined,
      createdAt: typeof p.createdAt === "string" ? p.createdAt : new Date().toISOString(),
      updatedAt: typeof p.updatedAt === "string" ? p.updatedAt : new Date().toISOString(),
    });
  }
  return out;
}

export function readCustomExitPrograms(): CustomExitProgram[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function writeCustomExitPrograms(next: CustomExitProgram[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function validateProgramCodeUnique(
  code: string,
  existingCustom: CustomExitProgram[],
  editingId?: string,
): string | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return "Program code is required.";
  const builtInMatch = examCourses.find(
    (c) => c.level === "exit" && c.courseCode?.toUpperCase() === normalized,
  );
  if (builtInMatch) {
    return `Code "${normalized}" is already used by built-in program ${builtInMatch.name}.`;
  }
  const customMatch = existingCustom.find(
    (p) => p.code.toUpperCase() === normalized && p.id !== editingId,
  );
  if (customMatch) {
    return `Code "${normalized}" is already used by ${customMatch.degree} ${customMatch.name}.`;
  }
  return null;
}

/** React hook keeping custom Exit Exam programs synced across components and browser tabs. */
export function useCustomExitPrograms() {
  const [programs, setPrograms] = useState<CustomExitProgram[]>(() => readCustomExitPrograms());

  useEffect(() => {
    const sync = () => setPrograms(readCustomExitPrograms());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const addProgram = useCallback((input: CustomExitProgramInput): CustomExitProgram => {
    const current = readCustomExitPrograms();
    const baseId = input.id?.trim() || buildProgramId(input.code || input.name);
    let uniqueId = baseId;
    const usedIds = new Set([...examCourses.map((c) => c.id), ...current.map((p) => p.id)]);
    let suffix = 2;
    while (usedIds.has(uniqueId)) {
      uniqueId = `${baseId}-${suffix}`;
      suffix += 1;
    }
    const now = new Date().toISOString();
    const created: CustomExitProgram = {
      ...input,
      id: uniqueId,
      code: input.code.trim().toUpperCase(),
      degree: input.degree.trim() || "BSc",
      name: input.name.trim(),
      coreAreas: input.coreAreas.map((s) => s.trim()).filter(Boolean),
      coverUrl: input.coverUrl?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    writeCustomExitPrograms([created, ...current]);
    return created;
  }, []);

  const updateProgram = useCallback((id: string, input: Partial<CustomExitProgramInput>) => {
    const current = readCustomExitPrograms();
    const now = new Date().toISOString();
    const next = current.map((p) =>
      p.id === id
        ? {
            ...p,
            ...input,
            id: p.id,
            code: input.code !== undefined ? input.code.trim().toUpperCase() : p.code,
            degree: input.degree !== undefined ? input.degree.trim() || p.degree : p.degree,
            name: input.name !== undefined ? input.name.trim() || p.name : p.name,
            coreAreas:
              input.coreAreas !== undefined
                ? input.coreAreas.map((s) => s.trim()).filter(Boolean)
                : p.coreAreas,
            coverUrl:
              input.coverUrl !== undefined ? input.coverUrl.trim() || undefined : p.coverUrl,
            updatedAt: now,
          }
        : p,
    );
    writeCustomExitPrograms(next);
  }, []);

  const removeProgram = useCallback((id: string) => {
    const current = readCustomExitPrograms();
    writeCustomExitPrograms(current.filter((p) => p.id !== id));
  }, []);

  return { programs, addProgram, updateProgram, removeProgram };
}

/** Planned MoE catalog entries that haven't been added to built-in or custom programs yet. */
export function getAvailableCatalogToPromote(
  customPrograms: CustomExitProgram[],
): ExitProgramCatalogEntry[] {
  const existingCodes = new Set([
    ...examCourses
      .filter((c) => c.level === "exit" && c.courseCode)
      .map((c) => c.courseCode!.toUpperCase()),
    ...customPrograms.flatMap((p) => [
      p.code.toUpperCase(),
      ...(p.catalogCode ? [p.catalogCode.toUpperCase()] : []),
    ]),
  ]);
  return ETHIOPIA_EXIT_EXAM_CATALOG.filter(
    (entry) => !entry.liveCourseId && !existingCodes.has(entry.code.toUpperCase()),
  );
}
