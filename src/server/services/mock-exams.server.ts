/**
 * Chapter mock exams. The server draws the paper, keeps the answers to itself until the student
 * submits, times the sitting with its own clock, grades it and pays the XP.
 *
 * The question banks are imported only here, so they are never part of the browser bundle.
 */
import { randomInt } from "node:crypto";

import { RULES } from "../../lib/business-rules";
import { calcExamPassXp } from "../../lib/rewards-control-store";
import { examAccess, examKey, publishStateFromRow, xpPromise } from "../../lib/exam-access";
import {
  examCourses,
  getCourseById,
  isBuiltInChapter,
  type ExamCourse,
  type MCQuestion,
} from "../../lib/exam-data";
import {
  mergeMockCourses,
  resolveMockChapter,
  resolveMockCourse,
  sanitizeMockCourseConfigs,
  type MockCourseConfig,
} from "../../lib/mock-courses";
import {
  getCachedChapterQuestions,
  hasCuratedBank,
  loadCourseExamBank,
} from "../../lib/exam-banks/loader";
import {
  drawPaper,
  examMinutesFor,
  paperLengths,
  scorePaper,
  type PaperQuestion,
} from "../../lib/exam-paper";
import {
  buildModelPapers,
  coursesInModelCategory,
  getModelCategory,
  MODEL_CATEGORIES,
  MODEL_COURSE_ID,
  modelExamsConfig,
  parseModelPaperId,
  type ModelCatalog,
  type ModelCatalogCategory,
  type ModelExamsConfig,
  type ModelSource,
} from "../../lib/model-exams";
import { shuffleOptions } from "../../lib/question-gen/select";
import { ApiError, roleCan } from "../../lib/platform/constants";
import {
  combineQuestionPool,
  hasGeneratedCourse,
  isIndependentlyChecked,
  loadGeneratedChapter,
} from "../../lib/question-gen";
import {
  evaluateExamQuality,
  isTemplateQuestion,
  type ExamQualityReport,
} from "../../lib/exam-quality";
import { requirePerm, requireUser, type Ctx } from "../auth/ctx.server";
import { q, q1, run, tx } from "../db/client.server";
import { enforceRate } from "../security/ratelimit.server";
import { credit } from "./ledger.server";
import { earningRules, integrityRules, publishedJson } from "./money-settings.server";
import {
  chapterAccess,
  draftsBlocked,
  examPublishState,
  liveExamEdit,
  savedCustomCourses,
  type LiveExamEdit,
} from "./exam-access.server";

export type XpReason =
  | "not_passed"
  | "too_fast"
  | "tab_switches"
  | "already_paid"
  | "signed_out"
  | "abandoned"
  | "practice"
  /** Started while the chapter was a draft (or practice only): never pays. */
  | "draft";

type AttemptRow = {
  id: string;
  user_id: string | null;
  course_id: string;
  chapter_id: string;
  paper: PaperQuestion[];
  answers: Record<string, number>;
  started_at: Date | string;
  deadline_at: Date | string;
  submitted_at: Date | string | null;
  score: number | null;
  passed: boolean | null;
  xp_awarded: number | null;
  xp_reason: XpReason | null;
  /** Decided when the attempt started. NULL: started before this column existed, so it keeps the
   *  payout rules it started under. FALSE: a draft, which never pays. */
  xp_eligible: boolean | null;
};

export type PublicQuestion = Pick<
  PaperQuestion,
  "id" | "question" | "options" | "origin" | "checked"
>;

/** An attempt in progress, as the browser may see it: no answers, no explanations. */
export type PublicAttempt = {
  attemptId: string;
  courseId: string;
  chapterId: string;
  questions: PublicQuestion[];
  answers: Record<string, number>;
  secondsLeft: number;
  durationSeconds: number;
};

export type GradedAttempt = {
  attemptId: string;
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  xpAwarded: number;
  xpReason: XpReason | null;
  questions: PaperQuestion[];
  answers: Record<string, number>;
};

function canManageExams(ctx: Ctx): boolean {
  return Boolean(ctx.user && roleCan(ctx.user.role, "exam.manage"));
}

async function publishedMockCourses(): Promise<MockCourseConfig[]> {
  try {
    return sanitizeMockCourseConfigs(await publishedJson<unknown>("mock-courses", []), {
      allowDataUrl: false,
    });
  } catch (err) {
    console.error("[exams] failed to read mock-courses:", err);
    return [];
  }
}

async function resolveCourseAndChapter(
  courseId: string,
  chapterId: string,
  opts?: { includeArchived?: boolean },
) {
  const [configs, customCourses] = await Promise.all([
    publishedMockCourses(),
    savedCustomCourses({ publishedOnly: false }),
  ]);
  const found = resolveMockChapter(
    [...examCourses, ...customCourses],
    configs,
    String(courseId),
    String(chapterId),
    { includeArchived: true },
  );
  if (!found) {
    const customCourse = customCourses.find((c) => c.id === String(courseId));
    const customChapter = customCourse?.chapters.find((ch) => ch.id === String(chapterId));
    if (customCourse && customChapter) return { course: customCourse, chapter: customChapter };
    throw new ApiError(404, "not_found", "That exam does not exist.");
  }
  if (found.course.archived && !opts?.includeArchived) {
    throw new ApiError(404, "archived_course", "This course is currently archived.");
  }
  return found;
}

type Pool = { version: string; questions: MCQuestion[]; handWritten: number };
const pools = new Map<string, Pool>();

/**
 * Every question a chapter can draw from: the hand-written bank (as the admin last published it),
 * then the generated questions.
 */
async function poolFor(
  courseId: string,
  chapterId: string,
  edit: LiveExamEdit | null = null,
): Promise<Pool> {
  const key = `${courseId}:${chapterId}`;
  const version = edit?.questions ? edit.version : "built-in";
  const cached = pools.get(key);
  if (cached?.version === version) return cached;
  const builtIn = isBuiltInChapter(courseId, chapterId) && hasCuratedBank(courseId);
  if (builtIn) await loadCourseExamBank(courseId);
  const handWritten =
    edit?.questions ?? (builtIn ? (getCachedChapterQuestions(courseId, chapterId) ?? []) : []);
  const generated = hasGeneratedCourse(courseId)
    ? await loadGeneratedChapter(courseId, chapterId)
    : null;
  const questions = generated?.length ? combineQuestionPool(handWritten, generated) : handWritten;
  const pool: Pool = {
    version,
    questions,
    handWritten: Math.min(handWritten.length, questions.length),
  };
  if (questions.length) pools.set(key, pool);
  return pool;
}

/** The course's paper length and time, with what the admin published for this chapter. */
function chapterTiming(course: ExamCourse, edit: LiveExamEdit | null) {
  return {
    questionsPerExam: edit?.questionsPerExam ?? course.questionsPerExam,
    durationMinutes: edit?.durationMinutes ?? course.durationMinutes,
  };
}

/**
 * Map of `${courseId}:${chapterId}` → true for each chapter that is live now. Chapters that are not
 * live are absent. The gate itself uses exam-access.server.ts; this is for the tests and the tools.
 */
export async function publishedExamMap(): Promise<Map<string, boolean>> {
  const state = await examPublishState();
  const map = new Map<string, boolean>();
  if (state.status === "ok") for (const key of state.live) map.set(key, true);
  return map;
}

/** Single server-backed catalog of all chapters with real pool sizes (no answer keys). */
export async function listServerExamCatalog() {
  const map = await publishedExamMap();
  const out: {
    courseId: string;
    courseName: string;
    category: string;
    chapterId: string;
    chapterTitle: string;
    poolSize: number;
    published: boolean;
  }[] = [];
  const configs = await publishedMockCourses();
  const allCourses = [
    ...mergeMockCourses(examCourses, configs, { includeArchived: false }),
    ...examCourses.filter((c) => c.level === "exit"),
  ];
  for (const course of allCourses) {
    for (const ch of course.chapters) {
      const pool = await poolFor(course.id, ch.id, await liveExamEdit(course.id, ch.id));
      const key = `${course.id}:${ch.id}`;
      out.push({
        courseId: course.id,
        courseName: course.name,
        category: course.category,
        chapterId: ch.id,
        chapterTitle: ch.title,
        poolSize: pool.questions.length,
        published: map.get(key) === true,
      });
    }
  }
  return out;
}

/**
 * A model category: its settings, its papers, and the hand-written banks behind them. Built from
 * the banks each time, so a paper always matches the current settings and banks.
 */
async function modelBuild(categoryId: string, config?: ModelExamsConfig) {
  const category = getModelCategory(String(categoryId));
  if (!category) throw new ApiError(404, "not_found", "That exam does not exist.");
  const saved = config ?? modelExamsConfig(await publishedJson<unknown>("model-exams", {}));
  const settings = saved.categories[category.id];
  // Only published sittings feed a paper. A draft sitting's questions never reach a student, and an
  // unreadable publish list (state "unavailable") builds nothing.
  const publish = await examPublishState();
  const sources: ModelSource[] = [];
  let publishedSittings = 0;
  // Hand-written banks only: they are the reviewed questions.
  for (const course of coursesInModelCategory(category)) {
    await loadCourseExamBank(course.id);
    for (const ch of course.chapters) {
      if (examAccess(publish, examKey(course.id, ch.id)) !== "live") continue;
      publishedSittings += 1;
      const questions = getCachedChapterQuestions(course.id, ch.id) ?? [];
      if (questions.length)
        sources.push({ courseId: course.id, chapterId: ch.id, yearEc: ch.yearEc, questions });
    }
  }
  const papers = buildModelPapers(category, sources, settings);
  return {
    category,
    settings,
    publishedSittings,
    // Open only when the admin has it on AND it has papers to give: a category with no published
    // sitting says so instead of offering an empty paper list.
    open: saved.enabled && settings.enabled && papers.length > 0,
    papers,
    sources,
  };
}

/** A paper's details, and whether its category is open. A closed category is not an error here. */
async function modelPaperInfo(paperId: string) {
  const parsed = parseModelPaperId(String(paperId));
  if (!parsed) throw new ApiError(404, "not_found", "That exam does not exist.");
  const build = await modelBuild(parsed.categoryId);
  const paper = build.papers.find((p) => p.id === paperId);
  if (!paper) throw new ApiError(404, "not_found", "That exam does not exist.");
  return { build, paper, open: build.open };
}

/** A paper with its questions in paper order, ready to start. Refused while its category is closed. */
async function modelPaper(paperId: string) {
  const { build, paper, open } = await modelPaperInfo(paperId);
  if (!open) throw new ApiError(409, "not_available", "This model exam is not open right now.");
  const byId = new Map<string, MCQuestion>();
  for (const s of build.sources) for (const q of s.questions) byId.set(q.id, q);
  const questions = paper.questionIds.map((id) => byId.get(id));
  if (questions.some((q) => !q))
    throw new ApiError(409, "not_available", "This paper is out of date. Try again later.");
  return { paper, questions: questions as MCQuestion[] };
}

/** Numbers for the intro screen. No question text. */
export async function examInfo(ctx: Ctx, courseId: string, chapterId: string) {
  if (courseId === MODEL_COURSE_ID) {
    const { paper, open } = await modelPaperInfo(chapterId);
    const size = open ? paper.questionCount : 0;
    return {
      poolSize: size,
      handWritten: size,
      generated: 0,
      checked: 0,
      lengths: size ? [paper.questionCount] : [],
      minutes: paper.minutes,
      standard: undefined,
      minSeconds: (await integrityRules()).minExamSeconds,
      maxXp: 0,
      xpPaid: 0 as number | null,
    };
  }
  const { course } = await resolveCourseAndChapter(courseId, chapterId, {
    includeArchived: canManageExams(ctx),
  });
  const access = await chapterAccess(courseId, chapterId); // The intro shows the state; only startAttempt refuses.
  const edit = await liveExamEdit(courseId, chapterId);
  const { questions: pool, handWritten } = await poolFor(courseId, chapterId, edit);
  const timing = chapterTiming(course, edit);
  const rules = await integrityRules();
  // What this chapter has already paid the signed-in student (it pays once). null = signed out.
  let xpPaid: number | null = null;
  if (ctx.user) {
    const paid = await q1<{ amount: number }>(
      `select amount from xp_ledger
        where user_id = $1 and reason = 'exam_pass' and reference_id = $2`,
      [ctx.user.id, `${courseId}:${chapterId}`],
    );
    xpPaid = paid ? Number(paid.amount) : 0;
  }
  const draftBlockedNow = access === "draft" && draftsBlocked() && !canManageExams(ctx);
  return {
    minutes: undefined as number | undefined,
    /** The standard paper: what the admin published, or the course's own numbers. */
    standard: timing as { questionsPerExam: number; durationMinutes: number } | undefined,
    poolSize: pool.length,
    handWritten,
    generated: pool.length - handWritten,
    checked: pool.reduce((n, question) => n + (isIndependentlyChecked(question) ? 1 : 0), 0),
    lengths: paperLengths(timing, pool.length),
    minSeconds: rules.minExamSeconds,
    // Only a live chapter promises XP. A draft never promises XP.
    maxXp: xpPromise(access),
    publication: access,
    practiceOnly: access !== "live" && !draftBlockedNow,
    draftBlocked: draftBlockedNow,
    xpPaid,
  };
}

const secondsBetween = (from: Date | string, to: Date | string) =>
  (new Date(to).getTime() - new Date(from).getTime()) / 1000;

function publicAttempt(row: AttemptRow, now: Date | string): PublicAttempt {
  return {
    attemptId: row.id,
    courseId: row.course_id,
    chapterId: row.chapter_id,
    questions: row.paper.map(({ id, question, options, origin, checked }) => ({
      id,
      question,
      options,
      origin,
      ...(checked ? { checked } : {}),
    })),
    answers: row.answers ?? {},
    secondsLeft: Math.max(0, Math.ceil(secondsBetween(now, row.deadline_at))),
    durationSeconds: Math.round(secondsBetween(row.started_at, row.deadline_at)),
  };
}

function graded(row: AttemptRow): GradedAttempt {
  const result = scorePaper(row.paper, row.answers ?? {});
  return {
    attemptId: row.id,
    score: row.score ?? result.percent,
    passed: !!row.passed,
    correct: result.correct,
    total: result.total,
    xpAwarded: row.xp_awarded ?? 0,
    xpReason: row.xp_reason,
    questions: row.paper,
    answers: row.answers ?? {},
  };
}

/** Keep only answers that name a question on this paper and one of its options. */
function cleanAnswers(paper: PaperQuestion[], input: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!input || typeof input !== "object") return out;
  for (const question of paper) {
    const value = (input as Record<string, unknown>)[question.id];
    if (
      Number.isInteger(value) &&
      (value as number) >= 0 &&
      (value as number) < question.options.length
    )
      out[question.id] = value as number;
  }
  return out;
}

const SELECT = `select *, now() as now from mock_exam_attempts`;

/** A signed-in user's attempt is theirs alone; signed-out practice is whoever holds its id. */
function assertOwner(row: AttemptRow | null | undefined, ctx: Ctx): asserts row is AttemptRow {
  if (row && row.user_id !== null && !ctx.user)
    throw new ApiError(401, "unauthenticated", "Your session ended. Sign in again to continue.");
  if (!row || (row.user_id !== null && row.user_id !== ctx.user?.id))
    throw new ApiError(404, "not_found", "That attempt was not found.");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findAttempt(ctx: Ctx, attemptId: string) {
  const row = UUID.test(String(attemptId))
    ? await q1<AttemptRow & { now: Date }>(`${SELECT} where id = $1`, [attemptId])
    : null;
  assertOwner(row, ctx);
  return row as AttemptRow & { now: Date };
}

export async function startAttempt(
  ctx: Ctx,
  input: {
    courseId: string;
    chapterId: string;
    questionCount?: number;
    restart?: boolean;
    /** A theme preview: graded like anyone's practice, never paid. */
    practice?: boolean;
  },
): Promise<PublicAttempt> {
  const isModel = input.courseId === MODEL_COURSE_ID;
  // Admin preview is allowed only for signed-in staff with `exam.manage`, never via raw practice flag.
  const isAdminPreview = Boolean(input.practice && canManageExams(ctx));
  let payable = false;
  if (!isModel) {
    const access = await chapterAccess(input.courseId, input.chapterId);
    if (access === "unavailable") {
      throw new ApiError(
        503,
        "temporarily_unavailable",
        "Exams are temporarily unavailable. Please try again in a few minutes.",
      );
    }
    if (access === "draft" && draftsBlocked() && !isAdminPreview) {
      throw new ApiError(404, "unpublished_exam", "This exam is not published yet.");
    }
    payable = access === "live" && !input.practice;
  }
  const course = isModel
    ? null
    : (
        await resolveCourseAndChapter(input.courseId, input.chapterId, {
          includeArchived: isAdminPreview,
        })
      ).course;
  const model = isModel ? await modelPaper(input.chapterId) : null;
  // Starting an exam needs a valid server session (live preview/practice and admin preview aside).
  const user = input.practice ? (isAdminPreview ? ctx.user : null) : requireUser(ctx);
  enforceRate(`exam-start:${user?.id ?? ctx.ipHash}`, user ? 40 : 20, 600_000, "new exam papers");

  if (user) {
    const open = await q1<AttemptRow & { now: Date }>(
      `${SELECT} where user_id = $1 and course_id = $2 and chapter_id = $3 and submitted_at is null`,
      [user.id, input.courseId, input.chapterId],
    );
    if (open) {
      const expired = secondsBetween(open.deadline_at, open.now) > RULES.examGraceSeconds;
      if (!expired && !input.restart) return publicAttempt(open, open.now);
      // Out of time: grade what was saved. Restarted: close it without a result.
      if (expired) await submitAttempt(ctx, { attemptId: open.id });
      else
        await run(
          `update mock_exam_attempts set submitted_at = now(), xp_awarded = 0, xp_reason = 'abandoned'
            where id = $1 and submitted_at is null`,
          [open.id],
        );
    }
  }

  const seed = randomInt(1, 2 ** 31);
  let paper: PaperQuestion[];
  let seconds: number;
  if (model) {
    // The paper's questions in its fixed order; the options are shuffled for each attempt.
    paper = model.questions.map((q, i) => {
      const shuffled = shuffleOptions(q, seed + i * 997);
      return {
        id: shuffled.id,
        question: shuffled.question,
        options: shuffled.options,
        correctIndex: shuffled.correctIndex,
        explanation: shuffled.explanation,
        origin: "hand-written" as const,
      };
    });
    seconds = model.paper.minutes * 60;
  } else {
    const edit = await liveExamEdit(input.courseId, input.chapterId);
    const { questions: pool } = await poolFor(input.courseId, input.chapterId, edit);
    const timing = chapterTiming(course!, edit);
    if (!pool.length) throw new ApiError(409, "no_questions", "This chapter has no questions yet.");
    const lengths = paperLengths(timing, pool.length);
    const count = lengths.includes(Number(input.questionCount))
      ? Number(input.questionCount)
      : Math.min(timing.questionsPerExam, pool.length);
    paper = drawPaper(pool, count, seed, isIndependentlyChecked);
    seconds = examMinutesFor(timing, paper.length) * 60;
  }
  if (!paper.length) throw new ApiError(409, "no_questions", "This exam has no questions yet.");

  const inserted = await q1<AttemptRow & { now: Date }>(
    `insert into mock_exam_attempts (user_id, course_id, chapter_id, paper, deadline_at, xp_eligible)
     values ($1, $2, $3, $4::jsonb, now() + ($5 || ' seconds')::interval, $6)
     on conflict do nothing
     returning *, now() as now`,
    [
      user?.id ?? null,
      input.courseId,
      input.chapterId,
      JSON.stringify(paper),
      String(seconds),
      payable,
    ],
  );
  if (inserted) return publicAttempt(inserted, inserted.now);
  // A second tab started this chapter at the same moment: hand back that attempt.
  const open = await openAttempt(ctx, input);
  if (!open) throw new ApiError(409, "try_again", "Please start the exam again.");
  return open;
}

/** The attempt to resume, if there is one. */
export async function openAttempt(
  ctx: Ctx,
  input: { courseId: string; chapterId: string; attemptId?: string | null },
): Promise<PublicAttempt | null> {
  const usable = (row: (AttemptRow & { now: Date }) | null) =>
    !!row &&
    !row.submitted_at &&
    row.course_id === input.courseId &&
    row.chapter_id === input.chapterId &&
    (row.user_id === null || row.user_id === ctx.user?.id);

  // The id this browser remembers (the only handle on a signed-out attempt) ...
  let row: (AttemptRow & { now: Date }) | null = null;
  if (input.attemptId && UUID.test(input.attemptId))
    row = await q1<AttemptRow & { now: Date }>(`${SELECT} where id = $1`, [input.attemptId]);
  // ... and for a signed-in student, whatever is open on the server, started on any device.
  if (!usable(row) && ctx.user)
    row = await q1<AttemptRow & { now: Date }>(
      `${SELECT} where user_id = $1 and course_id = $2 and chapter_id = $3 and submitted_at is null`,
      [ctx.user.id, input.courseId, input.chapterId],
    );
  if (!usable(row)) return null;
  // Never return draft question content on resume when drafts are locked for non-staff callers.
  if (
    row!.course_id !== MODEL_COURSE_ID &&
    row!.xp_eligible === false &&
    draftsBlocked() &&
    !canManageExams(ctx)
  ) {
    const access = await chapterAccess(row!.course_id, row!.chapter_id);
    if (access !== "live") return null;
  }
  return publicAttempt(row!, row!.now);
}

/** Give up an unfinished attempt: it is closed without a result and can never pay. */
export async function discardAttempt(
  ctx: Ctx,
  input: { attemptId: string },
): Promise<{ discarded: boolean }> {
  const row = await findAttempt(ctx, input.attemptId);
  if (row.submitted_at) return { discarded: false };
  await run(
    `update mock_exam_attempts set submitted_at = now(), xp_awarded = 0, xp_reason = 'abandoned'
      where id = $1 and submitted_at is null`,
    [row.id],
  );
  return { discarded: true };
}

/** Autosave. Refused once the time is up, so late answers can never count. */
export async function saveAnswers(
  ctx: Ctx,
  input: { attemptId: string; answers: Record<string, number> },
): Promise<{ saved: boolean }> {
  enforceRate(`exam-save:${ctx.user?.id ?? ctx.ipHash}`, 600, 600_000, "saves");
  const row = await findAttempt(ctx, input.attemptId);
  if (row.submitted_at || secondsBetween(row.deadline_at, row.now) > RULES.examGraceSeconds)
    return { saved: false };
  await run(
    `update mock_exam_attempts set answers = $2::jsonb where id = $1 and submitted_at is null`,
    [row.id, JSON.stringify(cleanAnswers(row.paper, input.answers))],
  );
  return { saved: true };
}

/** Grade and pay. Calling it again returns the first result without paying again. */
export async function submitAttempt(
  ctx: Ctx,
  input: { attemptId: string; answers?: Record<string, number>; tabSwitches?: number },
): Promise<GradedAttempt> {
  const [rules, earning] = await Promise.all([integrityRules(), earningRules()]);
  await findAttempt(ctx, input.attemptId);

  return tx(async (db) => {
    const { rows } = await db.query<AttemptRow & { now: Date }>(
      `${SELECT} where id = $1 for update`,
      [input.attemptId],
    );
    const row = rows[0];
    assertOwner(row, ctx);
    if (row.submitted_at) return graded(row);

    // Block submitting unpublished draft attempts when drafts are locked (live/legacy runs still honour grading).
    if (
      row.course_id !== MODEL_COURSE_ID &&
      row.xp_eligible === false &&
      draftsBlocked() &&
      !canManageExams(ctx)
    ) {
      const pub = await db.query<{ value: { json?: unknown } | null }>(
        `select value from published_state where key = 'admin.exams'`,
      );
      const state = publishStateFromRow(pub.rows[0] ? (pub.rows[0].value ?? {}) : null);
      const access = examAccess(state, examKey(row.course_id, row.chapter_id));
      if (access !== "live") {
        throw new ApiError(
          404,
          "unpublished_exam",
          "This exam is not published yet and cannot be submitted.",
        );
      }
    }

    const late = secondsBetween(row.deadline_at, rows[0].now) > RULES.examGraceSeconds;
    const answers =
      late || !input.answers ? (row.answers ?? {}) : cleanAnswers(row.paper, input.answers);
    const { percent } = scorePaper(row.paper, answers);
    const passed = percent >= earning.examPassPercent;
    const rushed = secondsBetween(row.started_at, rows[0].now) < rules.minExamSeconds;
    // Reported by the browser, so it can only ever take XP away.
    const tooManyTabs = Number(input.tabSwitches) >= rules.maxTabSwitches;

    let xp = 0;
    let reason: XpReason | null = null;
    if (row.course_id === MODEL_COURSE_ID) reason = "practice";
    // Nobody was signed in, so there is no account to pay.
    else if (!row.user_id) reason = "signed_out";
    // Started as a draft: graded and shown, but it never pays. NULL (started earlier) pays as before.
    else if (row.xp_eligible === false) reason = "draft";
    else if (!passed) reason = "not_passed";
    else if (rushed) reason = "too_fast";
    else if (tooManyTabs) reason = "tab_switches";
    else {
      const amount = calcExamPassXp(percent, earning);
      const paid =
        amount > 0
          ? await credit(
              db,
              row.user_id,
              amount,
              "exam_pass",
              `${row.course_id}:${row.chapter_id}`,
              `${percent}% in ${row.course_id} ${row.chapter_id}`,
            )
          : null;
      if (paid) xp = amount;
      else if (amount > 0) reason = "already_paid";
    }
    const updated = await db.query<AttemptRow>(
      `update mock_exam_attempts
          set submitted_at = now(), answers = $2::jsonb, score = $3, passed = $4,
              xp_awarded = $5, xp_reason = $6
        where id = $1 returning *`,
      [row.id, JSON.stringify(answers), percent, passed, xp, reason],
    );
    return graded(updated.rows[0]);
  });
}

export type ServerBankReport = {
  count: number;
  report: ExamQualityReport;
};

const bankReportCache = new Map<string, ServerBankReport>();

/**
 * Staff-only summary of real curated server question banks for every chapter/sitting.
 * Returns counts and quality reports only — never question text, options, or answer keys.
 */
export async function adminExamBankReports(ctx: Ctx): Promise<Record<string, ServerBankReport>> {
  requirePerm(ctx, "exam.manage");
  const out: Record<string, ServerBankReport> = {};
  const configs = await publishedMockCourses();
  const allCourses = [
    ...mergeMockCourses(examCourses, configs, { includeArchived: false }),
    ...examCourses.filter((c) => c.level === "exit"),
  ];
  for (const course of allCourses) {
    await loadCourseExamBank(course.id);
    for (const ch of course.chapters) {
      const key = `${course.id}:${ch.id}`;
      let entry = bankReportCache.get(key);
      if (!entry) {
        const qs = getCachedChapterQuestions(course.id, ch.id) ?? [];
        if (qs.length === 0) continue;
        entry = {
          count: qs.length,
          report: evaluateExamQuality({
            id: key,
            questions: course.questionsPerExam,
            questionBank: qs,
          }),
        };
        bankReportCache.set(key, entry);
      }
      out[key] = entry;
    }
  }
  return out;
}

/**
 * Staff-only loader for one chapter/sitting's real curated hand-written questions.
 * Used when an admin explicitly clicks "Load real server bank" in the exam editor.
 */
export async function adminCuratedChapterQuestions(ctx: Ctx, courseId: string, chapterId: string) {
  requirePerm(ctx, "exam.manage");
  await resolveCourseAndChapter(courseId, chapterId, { includeArchived: true });
  if (!isBuiltInChapter(courseId, chapterId) || !hasCuratedBank(courseId)) return [];
  await loadCourseExamBank(courseId);
  const qs = getCachedChapterQuestions(courseId, chapterId) ?? [];
  return qs.map((q) => ({
    id: q.id,
    question: q.question,
    options: [...q.options],
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  }));
}

/** True when a saved exam bank is empty or contains solely shipped placeholder templates. */
export function isPlaceholderOnlyBank(
  bank:
    | readonly { question: string; options: readonly string[]; correctIndex: number }[]
    | undefined,
): boolean {
  if (!Array.isArray(bank) || bank.length === 0) return true;
  return bank.every((q) => isTemplateQuestion(q));
}

/** Graded attempts that count as study: not abandoned and not withheld for integrity. */
export async function countedAttempts(userId: string) {
  return q<{
    id: string;
    course_id: string;
    chapter_id: string;
    score: number;
    passed: boolean;
    xp_awarded: number;
    submitted_at: Date | string;
  }>(
    `select id, course_id, chapter_id, score, passed, coalesce(xp_awarded, 0) as xp_awarded, submitted_at
       from mock_exam_attempts
      where user_id = $1 and submitted_at is not null and score is not null
        and course_id <> $2
        and xp_eligible is not false
        and coalesce(xp_reason, '') not in ('too_fast', 'tab_switches')
      order by submitted_at desc limit 500`,
    [userId, MODEL_COURSE_ID],
  );
}

/**
 * Complete exam progress, recent attempts, and mistakes derived directly from Postgres
 * `mock_exam_attempts` (plus any manual practice resolution markers in `user_state`).
 */
export async function examHistory(ctx: Ctx) {
  const user = requireUser(ctx);
  const rows = await q<{
    id: string;
    course_id: string;
    chapter_id: string;
    paper: PaperQuestion[];
    answers: Record<string, number>;
    score: number;
    passed: boolean;
    xp_awarded: number;
    xp_reason: XpReason | null;
    xp_eligible: boolean | null;
    submitted_at: Date | string;
  }>(
    `select id, course_id, chapter_id, paper, answers, score, passed,
            coalesce(xp_awarded, 0) as xp_awarded, xp_reason, xp_eligible, submitted_at
       from mock_exam_attempts
      where user_id = $1 and submitted_at is not null and score is not null
        and course_id <> $2
        and coalesce(xp_reason, '') <> 'abandoned'
      order by submitted_at asc limit 500`,
    [user.id, MODEL_COURSE_ID],
  );
  const overrideRow = await q1<{ value_json: unknown }>(
    `select value_json from user_state where user_id = $1 and state_key = 'exam:mistake_overrides'`,
    [user.id],
  );
  const overrides = (overrideRow?.value_json ?? {}) as Record<
    string,
    { resolved?: boolean; extraMisses?: number; lastMissedAt?: string; cleared?: boolean }
  >;

  const chapterProgress: Record<
    string,
    {
      completed: boolean;
      bestScore: number;
      attempts: number;
      lastAttempt: string;
      lastScore: number;
    }
  > = {};
  const mistakesById = new Map<
    string,
    {
      questionId: string;
      courseId: string;
      chapterId: string;
      courseName: string;
      chapterTitle: string;
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
      missCount: number;
      lastMissedAt: string;
      resolved: boolean;
    }
  >();

  const attempts: Array<{
    id: string;
    courseId: string;
    chapterId: string;
    courseName: string;
    chapterTitle: string;
    score: number;
    xp: number;
    passed: boolean;
    date: string;
  }> = [];

  const [mockCourseConfigs, customCourses] = await Promise.all([
    publishedMockCourses(),
    savedCustomCourses({ publishedOnly: false }),
  ]);
  const combinedBase = [...examCourses, ...customCourses];
  for (const r of rows) {
    const resolved = resolveMockChapter(
      combinedBase,
      mockCourseConfigs,
      r.course_id,
      r.chapter_id,
      { includeArchived: true },
    );
    const customFallbackCourse = customCourses.find((c) => c.id === r.course_id);
    const customFallbackChapter = customFallbackCourse?.chapters.find(
      (ch) => ch.id === r.chapter_id,
    );
    const course =
      resolved?.course ??
      customFallbackCourse ??
      resolveMockCourse(combinedBase, mockCourseConfigs, r.course_id, { includeArchived: true }) ??
      getCourseById(r.course_id);
    const chapter = resolved?.chapter ?? customFallbackChapter;
    const courseName = course?.name ?? r.course_id;
    const chapterTitle = chapter?.title ?? r.chapter_id;
    const date = new Date(r.submitted_at).toISOString();
    const withheld = r.xp_reason === "too_fast" || r.xp_reason === "tab_switches";
    const practice = r.xp_eligible === false || r.xp_reason === "draft";
    const key = `${r.course_id}:${r.chapter_id}`;
    const prev = chapterProgress[key];
    chapterProgress[key] = {
      completed: (!practice && !withheld && !!r.passed) || (prev?.completed ?? false),
      bestScore: Math.max(Number(r.score) || 0, prev?.bestScore ?? 0),
      attempts: (prev?.attempts ?? 0) + 1,
      lastAttempt: date,
      lastScore: Number(r.score) || 0,
    };
    attempts.push({
      id: r.id,
      courseId: r.course_id,
      chapterId: r.chapter_id,
      courseName,
      chapterTitle,
      score: Number(r.score) || 0,
      xp: Number(r.xp_awarded) || 0,
      passed: !!r.passed,
      date,
    });
    const ans = r.answers ?? {};
    for (const qItem of Array.isArray(r.paper) ? r.paper : []) {
      const missed = ans[qItem.id] !== qItem.correctIndex;
      const existing = mistakesById.get(qItem.id);
      if (missed) {
        mistakesById.set(qItem.id, {
          questionId: qItem.id,
          courseId: r.course_id,
          chapterId: r.chapter_id,
          courseName,
          chapterTitle,
          question: qItem.question,
          options: [...qItem.options],
          correctIndex: qItem.correctIndex,
          explanation: qItem.explanation,
          missCount: (existing?.missCount ?? 0) + 1,
          lastMissedAt: date,
          resolved: false,
        });
      } else if (existing && !existing.resolved) {
        mistakesById.set(qItem.id, { ...existing, resolved: true });
      }
    }
  }

  for (const [qid, ov] of Object.entries(overrides)) {
    const m = mistakesById.get(qid);
    if (!m) continue;
    if (ov.cleared) {
      mistakesById.delete(qid);
      continue;
    }
    mistakesById.set(qid, {
      ...m,
      missCount: m.missCount + (Number(ov.extraMisses) || 0),
      resolved: typeof ov.resolved === "boolean" ? ov.resolved : m.resolved,
      lastMissedAt: ov.lastMissedAt ?? m.lastMissedAt,
    });
  }

  const ordered = attempts.reverse();
  const totalXp = ordered.reduce((sum, a) => sum + a.xp, 0);
  return {
    chapterProgress,
    attempts: ordered,
    totalXp,
    totalAttempts: ordered.length,
    mistakes: Array.from(mistakesById.values()),
  };
}

/**
 * Every model category and its papers, for the browser. No question ids and no answers. Each paper
 * carries every student's submitted results (community) and the signed-in student's own (you).
 */
export async function modelCatalog(ctx: Ctx): Promise<ModelCatalog> {
  const config = modelExamsConfig(await publishedJson<unknown>("model-exams", {}));
  const community = new Map(
    (
      await q<{ chapter_id: string; attempts: number; passed: number }>(
        `select chapter_id, count(*)::int as attempts, count(*) filter (where passed)::int as passed
           from mock_exam_attempts
          where course_id = $1 and submitted_at is not null and score is not null
          group by chapter_id`,
        [MODEL_COURSE_ID],
      )
    ).map((r) => [r.chapter_id, r] as const),
  );
  const mine = new Map(
    ctx.user
      ? (
          await q<{ chapter_id: string; attempts: number; best: number; passed: boolean }>(
            `select chapter_id, count(*)::int as attempts, max(score)::int as best, bool_or(passed) as passed
               from mock_exam_attempts
              where user_id = $1 and course_id = $2 and submitted_at is not null and score is not null
              group by chapter_id`,
            [ctx.user.id, MODEL_COURSE_ID],
          )
        ).map((r) => [r.chapter_id, r] as const)
      : [],
  );
  const categories: ModelCatalogCategory[] = [];
  for (const category of MODEL_CATEGORIES) {
    const build = await modelBuild(category.id, config);
    categories.push({
      id: category.id,
      name: category.name,
      level: category.level,
      code: category.code,
      publishedSittings: build.publishedSittings,
      open: build.open,
      questions: build.settings.questions,
      minutes: build.settings.minutes,
      papers: build.papers.map((p) => {
        const c = community.get(p.id);
        const m = mine.get(p.id);
        return {
          id: p.id,
          categoryId: p.categoryId,
          year: p.year,
          label: p.label,
          questionCount: p.questionCount,
          minutes: p.minutes,
          community: { attempts: c?.attempts ?? 0, passed: c?.passed ?? 0 },
          you: m ? { attempts: m.attempts, best: m.best, passed: m.passed === true } : null,
        };
      }),
    });
  }
  return { enabled: config.enabled, categories };
}
