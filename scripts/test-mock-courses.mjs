/**
 * End-to-end test for dynamic Mock Exam courses & chapters (`mock-courses` slice).
 * Runs in an isolated in-memory PGlite DB — never touches `.data/pglite`.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.ENFORCE_MOCK_EXAM_PUBLISHED = "true";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-mock-courses-"));
const { check, assert, eq, rejects, finish } = makeHarness();

const { getDb, run } = await import("../src/server/db/client.server.ts");
const { publish } = await import("../src/server/services/published.server.ts");
const mockExams = await import("../src/server/services/mock-exams.server.ts");
const { examCourses } = await import("../src/lib/exam-data.ts");
const {
  buildChapterId,
  buildUniqueCourseId,
  isSafeCourseCoverUrl,
  mergeMockCourses,
  suggestCourseCode,
  validateMockCourseInput,
} = await import("../src/lib/mock-courses.ts");

await getDb();

const insertUser = async (email, role) => {
  const r = await (
    await getDb()
  ).query(
    `insert into users (email, name, role, email_verified) values ($1, $2, $3, true) returning id`,
    [email, email.split("@")[0], role],
  );
  return {
    user: { id: r.rows[0].id, email, name: email.split("@")[0], role },
    ipHash: "test-ip",
    userAgent: "test",
    origin: "http://localhost:3000",
  };
};

const admin = await insertUser("admin-mc@test.edu", "admin");
const contentMgr = await insertUser("content-mc@test.edu", "content_manager");
const payMgr = await insertUser("pay-mc@test.edu", "payment_manager");
const student = await insertUser("student-mc@test.edu", "student");

await check(
  "pure mergeMockCourses handles overrides, chapter edits, archive, and custom courses",
  () => {
    const custom = {
      id: "applied-calculus",
      name: "Applied Calculus I",
      short: "App Calc",
      courseCode: "CALC-101",
      category: "Natural Science",
      durationMinutes: 30,
      questionsPerExam: 5,
      description: "Limits and derivatives.",
      coverUrl: "/api/shared/11111111-1111-1111-1111-111111111111.webp",
      chapters: [
        { id: "ch-1", title: "Limits & Continuity" },
        { id: "ch-2", title: "Derivatives" },
      ],
    };
    const physicsOverride = {
      id: "general-physics",
      name: "University Physics I",
      short: "Univ Physics",
      category: "Natural Science",
      durationMinutes: 35,
      questionsPerExam: 12,
      chapters: [
        { id: "ch-1", title: "Measurements & Vectors" },
        { id: "ch-2", title: "Kinematics", removed: true },
        { id: "ch-11", title: "Optics (New)" },
      ],
      isBuiltInOverride: true,
    };

    const visible = mergeMockCourses(examCourses, [custom, physicsOverride], {
      includeArchived: false,
    });
    const calc = visible.find((c) => c.id === "applied-calculus");
    assert(Boolean(calc?.isCustom), "custom course should be marked isCustom");
    eq(calc.chapters.length, 2);

    const phys = visible.find((c) => c.id === "general-physics");
    assert(Boolean(phys?.isOverridden), "built-in override should be marked isOverridden");
    eq(phys.name, "University Physics I");
    eq(phys.chapters[0].title, "Measurements & Vectors");
    assert(!phys.chapters.some((ch) => ch.id === "ch-2"), "removed chapter should be hidden");
    assert(
      phys.removedChapters.some((ch) => ch.id === "ch-2"),
      "removed chapter should stay recoverable",
    );
    assert(
      phys.chapters.some((ch) => ch.id === "ch-11"),
      "added chapter should appear",
    );

    const hidden = mergeMockCourses(examCourses, [{ ...custom, archived: true }], {
      includeArchived: false,
    });
    assert(!hidden.some((c) => c.id === "applied-calculus"), "archived course should be hidden");

    eq(buildUniqueCourseId("Exit CS", ["exit-cs"]), "mock-exit-cs");
    eq(buildChapterId("New Topic", ["ch-1", "ch-2"]), "ch-3");
    eq(suggestCourseCode("Applied Calculus"), "AC-101");
    eq(isSafeCourseCoverUrl("//evil.example/a.png"), false);
    eq(isSafeCourseCoverUrl("javascript:alert(1)"), false);
    eq(isSafeCourseCoverUrl("data:image/svg+xml;base64,PHN2Zz4="), false);
    eq(isSafeCourseCoverUrl("/covers/exams/physics.webp"), true);
    assert(
      Boolean(
        validateMockCourseInput(
          {
            id: "exit-custom",
            name: "Bad",
            short: "Bad",
            category: "Common",
            durationMinutes: 20,
            questionsPerExam: 5,
            chapters: [],
          },
          [],
        ),
      ),
      "exit-* mock course IDs must be rejected",
    );
  },
);

await check(
  "mock-courses publish enforces RBAC and rejects unsafe cover URLs or exit collisions",
  async () => {
    const valid = [
      {
        id: "applied-calculus",
        name: "Applied Calculus I",
        short: "App Calc",
        courseCode: "CALC-101",
        category: "Natural Science",
        durationMinutes: 30,
        questionsPerExam: 2,
        chapters: [{ id: "ch-1", title: "Limits & Continuity" }],
      },
    ];
    await rejects(() =>
      publish(student, [{ id: "mock-courses", value: JSON.stringify(valid), baseRevision: 0 }]),
    );
    await rejects(() =>
      publish(payMgr, [{ id: "mock-courses", value: JSON.stringify(valid), baseRevision: 0 }]),
    );
    await rejects(() =>
      publish(contentMgr, [
        {
          id: "mock-courses",
          value: JSON.stringify([{ ...valid[0], coverUrl: "javascript:alert(1)" }]),
          baseRevision: 0,
        },
      ]),
    );
    await rejects(() =>
      publish(contentMgr, [
        {
          id: "mock-courses",
          value: JSON.stringify([{ ...valid[0], coverUrl: "local:abc123" }]),
          baseRevision: 0,
        },
      ]),
    );
    await rejects(() =>
      publish(contentMgr, [
        {
          id: "mock-courses",
          value: JSON.stringify([{ ...valid[0], id: "exit-hack" }]),
          baseRevision: 0,
        },
      ]),
    );
    const revs = await publish(contentMgr, [
      { id: "mock-courses", value: JSON.stringify(valid), baseRevision: 0 },
    ]);
    eq(revs["mock-courses"], 1);
  },
);

await check(
  "custom course and chapter run end-to-end (examInfo, startAttempt, submitAttempt, archive)",
  async () => {
    const customQuestions = [
      {
        id: "calc-q1",
        question: "What is the limit of (x^2 - 1)/(x - 1) as x approaches 1?",
        options: ["0", "1", "2", "Undefined"],
        correctIndex: 2,
        explanation: "Factoring gives x + 1, which approaches 2.",
      },
      {
        id: "calc-q2",
        question: "What is the derivative of x^3?",
        options: ["x^2", "2x^2", "3x^2", "3x"],
        correctIndex: 2,
        explanation: "By the power rule, d/dx(x^3) = 3x^2.",
      },
      {
        id: "calc-q3",
        question: "Which function is continuous everywhere on R?",
        options: ["1/x", "tan(x)", "sin(x)", "floor(x)"],
        correctIndex: 2,
        explanation: "sin(x) is smooth and continuous on all real numbers.",
      },
      {
        id: "calc-q4",
        question: "What is the integral of 2x dx?",
        options: ["x^2 + C", "2x^2 + C", "x + C", "2 + C"],
        correctIndex: 0,
        explanation: "The derivative of x^2 + C is 2x.",
      },
      {
        id: "calc-q5",
        question: "What is d/dx(e^x)?",
        options: ["xe^(x-1)", "e^x", "ln(x)", "1/e^x"],
        correctIndex: 1,
        explanation: "The exponential function is its own derivative.",
      },
    ];
    const customExam = {
      id: "EX-9901",
      title: "App Calc — Limits & Continuity",
      subject: "Natural Science",
      difficulty: "Intermediate",
      duration: 30,
      questions: 2,
      published: true,
      courseId: "applied-calculus",
      chapterId: "ch-1",
      chapterTitle: "Limits & Continuity",
      description: "First chapter mock exam.",
      passScore: 60,
      xpReward: 75,
      etbReward: 25,
      questionBank: customQuestions,
      attempts: 0,
    };
    const revs = await publish(admin, [
      { id: "admin.exams", value: JSON.stringify([customExam]), baseRevision: 0 },
    ]);
    eq(revs["admin.exams"], 1);

    const info = await mockExams.examInfo(student, "applied-calculus", "ch-1");
    eq(info.poolSize, 5);
    eq(info.publication, "live");

    const started = await mockExams.startAttempt(student, {
      courseId: "applied-calculus",
      chapterId: "ch-1",
      questionCount: 2,
    });
    eq(started.questions.length, 2);

    await run(
      `update mock_exam_attempts set started_at = now() - interval '5 minutes' where id = $1`,
      [started.attemptId],
    );
    const graded = await mockExams.submitAttempt(student, {
      attemptId: started.attemptId,
      answers: {},
    });
    eq(graded.total, 2);
    eq(graded.score, 0);

    const archivedCourse = [
      {
        id: "applied-calculus",
        name: "Applied Calculus I",
        short: "App Calc",
        courseCode: "CALC-101",
        category: "Natural Science",
        durationMinutes: 30,
        questionsPerExam: 2,
        archived: true,
        chapters: [{ id: "ch-1", title: "Limits & Continuity" }],
      },
    ];
    await publish(admin, [
      { id: "mock-courses", value: JSON.stringify(archivedCourse), baseRevision: 1 },
    ]);
    await rejects(
      () =>
        mockExams.startAttempt(student, {
          courseId: "applied-calculus",
          chapterId: "ch-1",
        }),
      "archived_course",
    );
  },
);

finish();
