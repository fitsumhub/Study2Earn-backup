/**
 * End-to-end test for inline custom courses (`AdminExam.customCourse` in `admin.exams`).
 * Strictly isolated in-memory PGlite (`S2E_DB=memory`) — never touches `.data/pglite`.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.ENFORCE_MOCK_EXAM_PUBLISHED = "true";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-custom-courses-"));
const { check, assert, eq, rejects, finish } = makeHarness();

const { getDb, run } = await import("../src/server/db/client.server.ts");
const { publish, getPublished } = await import("../src/server/services/published.server.ts");
const mockExams = await import("../src/server/services/mock-exams.server.ts");
const adminStats = await import("../src/server/services/admin-stats.server.ts");
const certs = await import("../src/server/services/certificates.server.ts");
const { examCourses, getChapter, getCourseById, isBuiltInChapter } =
  await import("../src/lib/exam-data.ts");
const { isBuiltInExam, mergeExamWithCourseDefaults } =
  await import("../src/lib/admin-exam-data.ts");
const {
  buildCustomCourses,
  customChapterId,
  customCourseId,
  findExistingCourseByName,
  registerCustomCourses,
  sanitizeCustomCourseMeta,
} = await import("../src/lib/custom-courses.ts");
const { MAX_EXAM_XP } = await import("../src/lib/exam-access.ts");

await getDb();

const makeUser = async (email, role) => {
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

const admin = await makeUser("admin-cc@test.edu", "admin");
const student = await makeUser("student-cc@test.edu", "student");

const validQuestions = (prefix) => [
  {
    id: `${prefix}-q1`,
    question: "Which subatomic particle carries a negative electric charge?",
    options: ["Proton", "Neutron", "Electron", "Positron"],
    correctIndex: 2,
    explanation: "Electrons carry a unit negative charge (-1).",
  },
  {
    id: `${prefix}-q2`,
    question: "Which number uniquely identifies a chemical element?",
    options: ["Atomic number (protons)", "Mass number", "Neutron count", "Electron shells"],
    correctIndex: 0,
    explanation: "The atomic number equals the number of protons in the nucleus.",
  },
  {
    id: `${prefix}-q3`,
    question: "Which bond is formed when atoms share one or more pairs of electrons?",
    options: ["Ionic bond", "Covalent bond", "Metallic bond", "Hydrogen bond"],
    correctIndex: 1,
    explanation: "Covalent bonds result from electron sharing between atoms.",
  },
  {
    id: `${prefix}-q4`,
    question: "Where are protons and neutrons located in an atom?",
    options: ["Valence shell", "Electron cloud", "Nucleus", "Orbital node"],
    correctIndex: 2,
    explanation: "Both nucleons reside inside the dense central nucleus.",
  },
  {
    id: `${prefix}-q5`,
    question: "What is the charge of a neutron?",
    options: ["Positive", "Negative", "Neutral (0)", "Variable"],
    correctIndex: 2,
    explanation: "Neutrons are electrically neutral particles.",
  },
  {
    id: `${prefix}-q6`,
    question: "Which particle determines the isotope of an element?",
    options: ["Neutron", "Proton", "Electron", "Photon"],
    correctIndex: 0,
    explanation: "Isotopes differ in their number of neutrons.",
  },
  {
    id: `${prefix}-q7`,
    question: "What is the maximum number of electrons in the first energy shell (n=1)?",
    options: ["1", "2", "4", "8"],
    correctIndex: 1,
    explanation: "The K-shell holds at most 2n^2 = 2 electrons.",
  },
  {
    id: `${prefix}-q8`,
    question: "Which element has atomic number 1?",
    options: ["Helium", "Lithium", "Hydrogen", "Carbon"],
    correctIndex: 2,
    explanation: "Hydrogen has a single proton.",
  },
  {
    id: `${prefix}-q9`,
    question: "What type of bond forms sodium chloride (NaCl)?",
    options: ["Covalent", "Ionic", "Metallic", "Van der Waals"],
    correctIndex: 1,
    explanation: "Sodium transfers an electron to chlorine, forming an ionic bond.",
  },
  {
    id: `${prefix}-q10`,
    question: "Which group on the periodic table contains the noble gases?",
    options: ["Group 1", "Group 2", "Group 17", "Group 18"],
    correctIndex: 3,
    explanation: "Group 18 elements have complete valence shells.",
  },
];

await check("IDs are safe and distinct for Amharic names and C vs C++", () => {
  const baseCount = examCourses.length;
  const cId = customCourseId("C");
  const cppId = customCourseId("C++");
  const amharicA = customCourseId("ኬሚስትሪ");
  const amharicB = customCourseId("ባዮሎጂ");
  const amharicCh = customChapterId("አቶሚክ መዋቅር");

  assert(/^custom-[a-z0-9-]+-[0-9a-f]{8}$/.test(cId), `bad cId: ${cId}`);
  assert(/^custom-[a-z0-9-]+-[0-9a-f]{8}$/.test(cppId), `bad cppId: ${cppId}`);
  assert(/^custom-[a-z0-9-]+-[0-9a-f]{8}$/.test(amharicA), `bad amharicA: ${amharicA}`);
  assert(/^ch-[a-z0-9-]+-[0-9a-f]{8}$/.test(amharicCh), `bad amharicCh: ${amharicCh}`);
  assert(cId !== cppId, `"C" and "C++" must have distinct IDs`);
  assert(amharicA !== amharicB, "Distinct Amharic names must produce distinct IDs");
  eq(examCourses.length, baseCount);
});

await check(
  "registry, getCourseById, getChapter, isBuiltInChapter, mergeExamWithCourseDefaults",
  () => {
    const baseCount = examCourses.length;
    const cid = customCourseId("General Chemistry");
    const chId = customChapterId("Atomic Structure");
    const exam = {
      id: "EX-9001",
      title: "General Chemistry — Atomic Structure",
      subject: "Natural Science",
      difficulty: "Intermediate",
      duration: 25,
      questions: 5,
      published: true,
      courseId: cid,
      chapterId: chId,
      chapterTitle: "Atomic Structure",
      description: "Atoms and particles.",
      passScore: 60,
      xpReward: 75,
      customCourse: { name: "General Chemistry", code: "CHEM 1012", category: "Natural Science" },
      questionBank: [],
      attempts: 0,
    };
    const customList = buildCustomCourses([exam], { includeArchived: true });
    registerCustomCourses(customList);

    eq(examCourses.length, baseCount);
    eq(getCourseById(cid)?.name, "General Chemistry");
    eq(getChapter(cid, chId)?.title, "Atomic Structure");
    eq(isBuiltInChapter(cid, chId), false);
    eq(isBuiltInChapter("general-physics", "ch-1"), true);
    eq(isBuiltInExam(exam, [exam]), false);

    const merged = mergeExamWithCourseDefaults(exam);
    eq(merged.customCourse?.name, "General Chemistry");
    eq(merged.customCourse?.code, "CHEM 1012");
    assert(Boolean(findExistingCourseByName("general physics", examCourses, customList)));
    assert(Boolean(findExistingCourseByName("General Chemistry", examCourses, customList)));
    eq(sanitizeCustomCourseMeta({ name: "  ", category: "Common" }), undefined);
  },
);

await check(
  "publish gate, public sanitization, revision refresh, XP cap, history, stats, certs",
  async () => {
    const cid = customCourseId("General Chemistry");
    const ch1 = customChapterId("Atomic Structure");
    const ch2 = customChapterId("Chemical Bonding");
    const meta = { name: "General Chemistry", code: "CHEM 1012", category: "Natural Science" };

    const draftExam1 = {
      id: "EX-9001",
      title: "General Chemistry — Atomic Structure",
      subject: "Natural Science",
      difficulty: "Intermediate",
      duration: 25,
      questions: 5,
      published: false,
      courseId: cid,
      chapterId: ch1,
      chapterTitle: "Atomic Structure",
      description: "Atomic theory.",
      passScore: 60,
      xpReward: MAX_EXAM_XP,
      customCourse: meta,
      questionBank: validQuestions("ch1"),
      attempts: 0,
    };

    // Draft saved: public slice strips it, student startAttempt is blocked.
    await publish(admin, [
      { id: "admin.exams", value: JSON.stringify([draftExam1]), baseRevision: 0 },
    ]);
    const pubDraft = JSON.parse((await getPublished())["admin.exams"].value);
    eq(pubDraft.length, 0);
    await rejects(
      () => mockExams.startAttempt(student, { courseId: cid, chapterId: ch1 }),
      "unpublished_exam",
    );

    // Publish ch1 with valid questions, keep ch2 as draft.
    const liveExam1 = { ...draftExam1, published: true };
    const draftExam2 = {
      id: "EX-9002",
      title: "General Chemistry — Chemical Bonding",
      subject: "Natural Science",
      difficulty: "Intermediate",
      duration: 25,
      questions: 5,
      published: false,
      courseId: cid,
      chapterId: ch2,
      chapterTitle: "Chemical Bonding",
      description: "Ionic and covalent bonds.",
      passScore: 60,
      xpReward: MAX_EXAM_XP,
      customCourse: meta,
      questionBank: validQuestions("ch2"),
      attempts: 0,
    };
    await publish(admin, [
      { id: "admin.exams", value: JSON.stringify([liveExam1, draftExam2]), baseRevision: 1 },
    ]);

    const pubLive = JSON.parse((await getPublished())["admin.exams"].value);
    eq(pubLive.length, 1);
    eq(pubLive[0].customCourse?.name, "General Chemistry");
    eq(pubLive[0].customCourse?.code, "CHEM 1012");
    eq("questionBank" in pubLive[0], false);

    // Admin curated bank loader accepts custom courses (returns [] cleanly without built-in bank error).
    const curated = await mockExams.adminCuratedChapterQuestions(admin, cid, ch1);
    eq(curated.length, 0);

    // Student sees ch1 live and ch2 blocked.
    const info1 = await mockExams.examInfo(student, cid, ch1);
    eq(info1.publication, "live");
    eq(info1.poolSize, 10);
    eq(info1.maxXp, MAX_EXAM_XP);
    eq(MAX_EXAM_XP, 75);
    await rejects(
      () => mockExams.startAttempt(student, { courseId: cid, chapterId: ch2 }),
      "unpublished_exam",
    );

    // Take ch1, answer all correctly, verify XP paid (75 XP max) + history shows real names.
    const started = await mockExams.startAttempt(student, {
      courseId: cid,
      chapterId: ch1,
      questionCount: 5,
    });
    eq(started.questions.length, 5);
    const raw = await (
      await getDb()
    ).query(`select paper from mock_exam_attempts where id = $1`, [started.attemptId]);
    const answers = {};
    for (const q of raw.rows[0].paper) answers[q.id] = q.correctIndex;
    await run(
      `update mock_exam_attempts set started_at = now() - interval '5 minutes' where id = $1`,
      [started.attemptId],
    );
    const graded = await mockExams.submitAttempt(student, {
      attemptId: started.attemptId,
      answers,
    });
    eq(graded.score, 100);
    eq(graded.passed, true);
    eq(graded.xpAwarded, 75);

    const hist = await mockExams.examHistory(student);
    eq(hist.attempts[0].courseName, "General Chemistry");
    eq(hist.attempts[0].chapterTitle, "Atomic Structure");

    // Trigger a withheld attempt to confirm admin-stats.withheldExams shows real names.
    await run(
      `insert into mock_exam_attempts (user_id, course_id, chapter_id, paper, deadline_at, submitted_at, score, passed, xp_awarded, xp_reason, xp_eligible)
     values ($1, $2, $3, '[]'::jsonb, now() + interval '10 min', now(), 100, true, 0, 'too_fast', true)`,
      [student.user.id, cid, ch1],
    );
    const withheld = await adminStats.withheldExams(admin);
    assert(
      withheld.some((w) => w.exam === "General Chemistry · Atomic Structure"),
      `expected real course name in withheldExams, got: ${withheld.map((w) => w.exam).join(", ")}`,
    );

    // Admin stats records + certificates also resolve custom course names.
    const records = await adminStats.adminRecords(admin);
    assert(
      records.attempts.some(
        (a) => a.courseName === "General Chemistry" && a.chapterTitle === "Atomic Structure",
      ),
      "expected real course name in adminRecords",
    );
    const certMetrics = await certs.myStudyMetrics(student);
    eq(certMetrics.attempts[0].courseName, "General Chemistry");
    eq(certMetrics.attempts[0].chapterTitle, "Atomic Structure");

    // Publish ch2 on next revision: cache refreshes automatically so startAttempt succeeds immediately.
    const liveExam2 = { ...draftExam2, published: true };
    await publish(admin, [
      { id: "admin.exams", value: JSON.stringify([liveExam1, liveExam2]), baseRevision: 2 },
    ]);
    const info2 = await mockExams.examInfo(student, cid, ch2);
    eq(info2.publication, "live");
    eq(info2.poolSize, 10);
  },
);

finish();
