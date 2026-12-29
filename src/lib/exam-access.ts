/**
 * Which mock exams a student may see, start and be paid for. Pure functions, shared by the server
 * (which decides) and the browser (which only shows what the server decided). Nothing here reads a
 * database, the environment or the clock.
 */
import { examPassXp } from "./business-rules";

/**
 * The chapters that are live before any admin has saved a publish list. They are named by course
 * and chapter, not by position, so reordering the catalog cannot change what is live. The exam ids
 * are the ids the admin has always used for these chapters (EX-1000 to EX-1011).
 */
export const DEFAULT_LIVE_CHAPTERS = [
  { examId: "EX-1000", courseId: "emerging-tech", chapterId: "ch-1" },
  { examId: "EX-1001", courseId: "emerging-tech", chapterId: "ch-2" },
  { examId: "EX-1002", courseId: "emerging-tech", chapterId: "ch-3" },
  { examId: "EX-1003", courseId: "emerging-tech", chapterId: "ch-4" },
  { examId: "EX-1004", courseId: "emerging-tech", chapterId: "ch-5" },
  { examId: "EX-1005", courseId: "emerging-tech", chapterId: "ch-6" },
  { examId: "EX-1006", courseId: "general-physics", chapterId: "ch-1" },
  { examId: "EX-1007", courseId: "general-physics", chapterId: "ch-2" },
  { examId: "EX-1008", courseId: "general-physics", chapterId: "ch-3" },
  { examId: "EX-1009", courseId: "general-physics", chapterId: "ch-4" },
  { examId: "EX-1010", courseId: "general-physics", chapterId: "ch-5" },
  { examId: "EX-1011", courseId: "general-physics", chapterId: "ch-6" },
] as const;

export const examKey = (courseId: string, chapterId: string): string => `${courseId}:${chapterId}`;

const DEFAULT_LIVE_KEYS: ReadonlySet<string> = new Set(
  DEFAULT_LIVE_CHAPTERS.map((c) => examKey(c.courseId, c.chapterId)),
);

/** True when this chapter is one of the built-in live defaults. */
export function isDefaultLive(courseId: string, chapterId: string): boolean {
  return DEFAULT_LIVE_KEYS.has(examKey(courseId, chapterId));
}

/** The shared XP rule's maximum for one chapter (a full score). Everything shown uses this. */
export const MAX_EXAM_XP = examPassXp(100);

export type PublishState =
  | { status: "ok"; live: ReadonlySet<string>; source: "saved" | "default" }
  | { status: "unavailable"; reason: "load_failed" | "unreadable" | "not_a_list" | "empty" };

/**
 * The publish state from the stored `admin.exams` row. `null` means there is no row at all, a
 * database that has never saved a publish list, so the built-in default applies. A row that is
 * empty, unreadable or not a list is "unavailable": nothing may start or pay until it loads again.
 */
export function publishStateFromRow(row: { json?: unknown } | null): PublishState {
  if (row === null) return { status: "ok", live: DEFAULT_LIVE_KEYS, source: "default" };
  if (typeof row.json !== "string") return { status: "unavailable", reason: "unreadable" };
  let list: unknown;
  try {
    list = JSON.parse(row.json);
  } catch {
    return { status: "unavailable", reason: "unreadable" };
  }
  if (!Array.isArray(list)) return { status: "unavailable", reason: "not_a_list" };
  if (list.length === 0) return { status: "unavailable", reason: "empty" };
  const live = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const e = item as {
      courseId?: unknown;
      chapterId?: unknown;
      published?: unknown;
      archived?: unknown;
    };
    if (typeof e.courseId !== "string" || typeof e.chapterId !== "string") continue;
    if (e.published === true && e.archived !== true) live.add(examKey(e.courseId, e.chapterId));
  }
  return { status: "ok", live, source: "saved" };
}

/** Live: published now. Draft: anything else that loaded. Unavailable: the publish list did not. */
export type ExamAccess = "live" | "draft" | "unavailable";

export function examAccess(state: PublishState, key: string): ExamAccess {
  if (state.status === "unavailable") return "unavailable";
  return state.live.has(key) ? "live" : "draft";
}

/** What a student may do when starting a chapter, given its access and whether drafts are blocked. */
export type ExamStart = "start" | "practice" | "blocked" | "unavailable";

export function examStart(access: ExamAccess, draftsBlocked: boolean): ExamStart {
  if (access === "live") return "start";
  if (access === "unavailable") return "unavailable";
  return draftsBlocked ? "blocked" : "practice";
}

/**
 * A chapter promises XP only while it is live and its questions are private (see
 * paid-questions.server.ts). Everything else shows "Practice · No XP".
 */
export function xpPromise(access: ExamAccess, pays: boolean): number {
  return access === "live" && pays ? MAX_EXAM_XP : 0;
}

/** The status the server publishes for the browser. Not the answers, and not the drafts' content. */
export type ExamAccessPayload = {
  state: "ok" | "unavailable";
  /** False when drafts are blocked: then a draft cannot be opened even for practice. */
  draftPractice: boolean;
  /** Keys (`courseId:chapterId`) of the chapters that are live now. */
  live: string[];
  /** Keys of the live chapters whose first pass pays XP. The other live chapters are practice. */
  paying: string[];
};

export function accessPayloadFrom(
  state: PublishState,
  draftsBlocked: boolean,
  paying: readonly string[] = [],
): ExamAccessPayload {
  if (state.status === "unavailable")
    return { state: "unavailable", draftPractice: !draftsBlocked, live: [], paying: [] };
  return {
    state: "ok",
    draftPractice: !draftsBlocked,
    live: [...state.live],
    paying: paying.filter((key) => state.live.has(key)),
  };
}

/** The browser's view of one chapter, from the status the server published (null = not loaded). */
export function clientAccess(
  payload: ExamAccessPayload | null | undefined,
  key: string,
): ExamAccess {
  if (!payload || payload.state !== "ok") return "unavailable";
  return payload.live.includes(key) ? "live" : "draft";
}

/** The most XP one chapter can pay, from the status the server published. */
export function clientXp(payload: ExamAccessPayload | null | undefined, key: string): number {
  const pays = payload?.state === "ok" && (payload.paying ?? []).includes(key);
  return xpPromise(clientAccess(payload, key), pays);
}
