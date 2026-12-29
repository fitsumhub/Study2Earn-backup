/**
 * Integration test for AI Study Postgres persistence, per-user isolation,
 * 11-stage job lifecycle, document validation (.txt/pdf/pptx/docx), cascade deletion,
 * flashcard SRS sync, quiz attempts, mistakes notebook, and quota limits.
 *
 * Uses in-memory PGlite (S2E_DB="memory") — safe to run alongside the live dev server.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.AI_STUDY_DAILY_CALL_LIMIT = "25";

import assert from "node:assert/strict";

const { getDb, q, q1 } = await import("@/server/db/client.server");
const svc = await import("@/server/services/ai-study.server");
const { requirePerm } = await import("@/server/auth/ctx.server");
const { ApiError } = await import("@/lib/platform/constants");
const { extractForAplus, validateUpload } = await import("@/lib/aplus/extract");

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("\n=== AI Study Backend DB, Security & Extraction Integration Tests ===");

let userA;
let userB;
let ctxA;
let ctxB;

await check("Database boots with migration 006_ai_study and all 10 ai_study_* tables", async () => {
  await getDb();
  const ver = await q1(`select max(version)::int as v from schema_migrations`);
  assert.ok(ver && ver.v >= 6, `Expected migration >= 6, got ${ver?.v}`);
  const want = [
    "ai_study_folders",
    "ai_study_sets",
    "ai_study_documents",
    "ai_study_jobs",
    "ai_study_flashcard_progress",
    "ai_study_quiz_attempts",
    "ai_study_mistakes",
    "ai_study_notes_progress",
    "ai_study_chat_sessions",
    "ai_study_usage_quotas",
  ];
  const have = new Set(
    (await q(`select table_name from information_schema.tables where table_schema='public'`)).map(
      (r) => r.table_name,
    ),
  );
  const missing = want.filter((t) => !have.has(t));
  assert.equal(missing.length, 0, `Missing tables: ${missing.join(", ")}`);

  const users = await q(`select id, email, name, role from users order by created_at asc limit 3`);
  assert.ok(users.length >= 2, "Need at least 2 seeded users for isolation testing");
  userA = { id: users[0].id, email: users[0].email, name: users[0].name, role: users[0].role };
  userB = { id: users[1].id, email: users[1].email, name: users[1].name, role: users[1].role };
  ctxA = {
    user: userA,
    ip: "127.0.0.1",
    ipHash: "h1",
    userAgent: "test",
    token: null,
    secure: false,
    origin: "http://localhost",
  };
  ctxB = {
    user: userB,
    ip: "127.0.0.1",
    ipHash: "h2",
    userAgent: "test",
    token: null,
    secure: false,
    origin: "http://localhost",
  };
});

await check(
  "Client upload extraction supports .txt and rejects empty, corrupt, and disguised files",
  async () => {
    const sampleTxt = [
      "Chapter 1: Distributed Consensus",
      "",
      "Paxos and Raft achieve fault-tolerant state machine replication across unreliable networks by electing a leader and replicating append-only logs across a majority quorum.",
      "",
      "Chapter 2: Two-Phase Commit",
      "",
      "Two-phase commit coordinates atomic transactions across distributed resource managers through a prepare phase and a commit or abort phase.",
    ].join("\n");
    const txtFile = new File([sampleTxt], "distributed-systems.txt", { type: "text/plain" });
    const res = await extractForAplus(txtFile, { legacyFallback: async () => "" });
    assert.ok(res.unitCount >= 1);
    assert.ok(res.text.includes("Paxos and Raft"));

    await assert.rejects(
      () => extractForAplus(new File([""], "empty.txt"), { legacyFallback: async () => "" }),
      (err) => err?.code === "empty",
    );
    await assert.rejects(
      () =>
        extractForAplus(new File([new Uint8Array([0x00, 0x01, 0x02, 0x00])], "bad.txt"), {
          legacyFallback: async () => "",
        }),
      (err) => err?.code === "mismatch" || err?.code === "corrupt",
    );
    assert.throws(
      () => validateUpload("virus.exe", 100, new Uint8Array([0x4d, 0x5a])),
      (err) => err?.code === "unsupported",
    );
  },
);

await check(
  "Server document validation rejects bad extensions, oversize, and <10 usable words",
  async () => {
    await assert.rejects(
      () =>
        svc.saveDocument(ctxA, userA, {
          fileName: "malware.sh",
          sizeBytes: 50,
          extractedText: "echo hello world this has enough words",
        }),
      (err) => err instanceof ApiError && err.code === "unsupported_type",
    );
    await assert.rejects(
      () =>
        svc.saveDocument(ctxA, userA, {
          fileName: "tiny.txt",
          sizeBytes: 20,
          extractedText: "only four words",
        }),
      (err) => err instanceof ApiError && err.code === "empty_document",
    );
  },
);

const SET_A = "set-test-isolation-a";
const JOB_A = "job-test-isolation-a";
const CHAT_A = "chat-test-isolation-a";

await check(
  "User A persists folder, set, A+ blobs, document, 11-stage job, SRS card, attempt, mistake, notes progress, and chat",
  async () => {
    const folder = await svc.createFolder(userA, { name: "CS Systems", color: "#0284C7" });
    await svc.saveStudySet(userA, {
      id: SET_A,
      folderId: folder.id,
      title: "Operating Systems Midterm",
      subject: "Computer Science",
      courseCode: "CS 3010",
      description: "Paging and virtual memory",
      data: {
        flashcards: [
          {
            id: "fc-1",
            front: "What is TLB?",
            back: "Translation Lookaside Buffer",
            topic: "Memory",
            mastery: "learning",
            reviewCount: 1,
          },
        ],
        quizzes: [],
        writtenTests: [],
        fillBlanks: [],
        notes: {
          summary: "Virtual memory overview",
          learningObjectives: [],
          keyConcepts: [],
          definitions: [],
          formulasAndRules: [],
          studyTips: [],
        },
        weakTopics: ["Paging"],
        progress: {
          overallPct: 50,
          flashcardsMastered: 0,
          quizAccuracyPct: 50,
          writtenTestsCompleted: 0,
          fillBlanksCompleted: 0,
          lastStudiedMode: "quiz",
        },
      },
      aplusNotes: {
        chapters: [
          {
            chapterId: "c1",
            title: "Memory",
            range: "Page 1",
            markdown: "## Memory\nPaging.",
            engine: "ai",
          },
        ],
      },
      aplusExam: {
        questions: [
          {
            id: "q1",
            chapterId: "c1",
            chapterTitle: "Memory",
            type: "mcq",
            difficulty: "easy",
            question: "What is a frame?",
            options: ["Physical block", "Disk sector", "Register", "Cache"],
            correctIndex: 0,
            answer: "Physical block",
            explanation: "Physical frame in RAM",
          },
        ],
      },
    });

    const doc = await svc.saveDocument(ctxA, userA, {
      studySetId: SET_A,
      fileName: "os-notes.txt",
      sizeBytes: 512,
      extractedText:
        "Chapter 1 Virtual Memory\nPaging translates virtual pages to physical frames via page tables and TLB caches for fast address lookup across user processes.",
      unitCount: 1,
      unitKind: "section",
      language: "en",
    });
    assert.ok(doc.id);

    const dup = await svc.findDuplicateDocument(userA, doc.sha256);
    assert.equal(dup?.kind, "completed");
    assert.equal(dup?.setId, SET_A);

    await svc.upsertJob(userA, {
      id: JOB_A,
      studySetId: SET_A,
      documentId: doc.id,
      fingerprint: doc.sha256,
      fileName: "os-notes.txt",
      fileSize: 512,
      status: "done",
      stage: "done",
      percent: 100,
      message: "Generation complete",
      tasks: { notes: "done", flashcards: "done", exam: "done" },
      stages: {
        upload: "done",
        validate: "done",
        extract: "done",
        chapters: "done",
        objectives: "done",
        notes: "done",
        flashcards: "done",
        exam: "done",
        verify: "done",
        save: "done",
        done: "done",
      },
    });

    await svc.syncFlashcardProgress(userA, {
      studySetId: SET_A,
      cardId: "fc-1",
      mastery: "familiar",
      reviewCount: 3,
      starred: true,
      srs: { due: Date.now() + 86_400_000, interval: 2, ease: 2.5, reps: 3 },
    });

    await svc.recordQuizAttempt(userA, {
      studySetId: SET_A,
      mode: "practice",
      totalQuestions: 2,
      correctCount: 1,
      scorePct: 50,
      durationSec: 45,
      weakTopics: ["Memory"],
      wrongIds: ["q1"],
      mistakes: [
        {
          questionId: "q1",
          chapterTitle: "Memory",
          questionText: "What is a frame?",
          correctAnswer: "Physical block",
          userAnswer: "Disk sector",
          explanation: "A frame is a fixed-size block of physical RAM.",
          sourceRef: "Page 1",
        },
      ],
    });

    await svc.saveNotesProgress(userA, {
      studySetId: SET_A,
      active: "c1",
      read: ["c1"],
      bookmarks: ["c1#0"],
      scroll: { c1: 120 },
    });

    await svc.upsertChatSession(userA, {
      id: CHAT_A,
      studySetId: SET_A,
      title: "OS Tutor",
      activeMode: "tutor",
      messages: [{ id: "m1", sender: "user", content: "Explain TLB", timestamp: "10:00" }],
    });

    const detail = await svc.getStudySetDetail(userA, SET_A);
    assert.equal(detail.documents.length, 1);
    assert.equal(detail.quizAttempts.length, 1);
    assert.equal(detail.notesProgress?.bookmarks[0], "c1#0");
    assert.equal(detail.aplusNotes.chapters.length, 1);
  },
);

await check(
  "timestamps leave the service as ISO strings, never Date objects (the browser sorts on them)",
  async () => {
    const isIso = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v)) && v.endsWith("Z");
    const state = await svc.listStudySets(userA);
    const mine = state.sets.find((s) => s.id === SET_A);
    assert.ok(mine, "saved set is listed");
    assert.ok(
      isIso(mine.createdAt) && isIso(mine.updatedAt) && isIso(mine.lastStudiedAt),
      "set timestamps",
    );
    for (const d of state.documents) assert.ok(isIso(d.createdAt), "document createdAt");
    const detail = await svc.getStudySetDetail(userA, SET_A);
    assert.ok(
      isIso(detail.createdAt) && isIso(detail.updatedAt) && isIso(detail.lastStudiedAt),
      "detail timestamps",
    );
    // the browser merge sorts sets by updatedAt: this is the exact call that used to throw on a Date
    assert.doesNotThrow(() =>
      [...state.sets].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")),
    );
    const folders = await svc.listFolders(userA);
    for (const f of folders) assert.ok(isIso(f.created_at), "folder created_at");
  },
);

await check(
  "User B is strictly isolated and cannot read, overwrite, or delete User A's data",
  async () => {
    const bState = await svc.listStudySets(userB);
    assert.equal(
      bState.sets.some((s) => s.id === SET_A),
      false,
    );
    const bJobs = await svc.listJobs(userB);
    assert.equal(
      bJobs.some((j) => j.id === JOB_A),
      false,
    );
    const bMistakes = await svc.listMistakes(userB);
    assert.equal(bMistakes.length, 0);

    await assert.rejects(
      () => svc.getStudySetDetail(userB, SET_A),
      (err) => err instanceof ApiError && err.status === 404,
    );
    await assert.rejects(
      () => svc.saveStudySet(userB, { id: SET_A, title: "Hijack", data: {} }),
      (err) => err instanceof ApiError && err.status === 403,
    );
    await assert.rejects(
      () => svc.deleteStudySet(ctxB, userB, SET_A),
      (err) => err instanceof ApiError && err.status === 404,
    );
    await assert.rejects(
      () => svc.getJobDetail(userB, JOB_A),
      (err) => err instanceof ApiError && err.status === 404,
    );
    await assert.rejects(
      () =>
        svc.upsertJob(userB, {
          id: JOB_A,
          fingerprint: "x",
          fileName: "x.txt",
          fileSize: 10,
          status: "failed",
          stage: "save",
          percent: 0,
        }),
      (err) => err instanceof ApiError && err.status === 403,
    );
    await assert.rejects(
      () => svc.setMistakeResolved(userB, SET_A, "q1", true),
      (err) => err instanceof ApiError && err.status === 404,
    );
    await assert.rejects(
      () =>
        svc.upsertChatSession(userB, {
          id: CHAT_A,
          studySetId: null,
          title: "Hijacked",
          activeMode: "tutor",
          messages: [],
        }),
      (err) => err instanceof ApiError && err.status === 403,
    );
  },
);

await check("Mistakes notebook resolution and user analytics work accurately", async () => {
  const analyticsBefore = await svc.getStudyAnalytics(userA);
  assert.equal(analyticsBefore.unresolvedMistakes.length, 1);
  assert.equal(analyticsBefore.cardsReviewed, 1);

  await svc.setMistakeResolved(userA, SET_A, "q1", true);
  const analyticsAfter = await svc.getStudyAnalytics(userA);
  assert.equal(analyticsAfter.unresolvedMistakes.length, 0);
  assert.equal(analyticsAfter.resolvedMistakesCount, 1);
});

await check(
  "Cascade delete removes study set and all child documents, jobs, progress, mistakes, and chats safely",
  async () => {
    const del = await svc.deleteStudySet(ctxA, userA, SET_A);
    assert.equal(del.ok, true);
    assert.equal(del.deleted.sets, 1);
    assert.equal(del.deleted.documents, 1);
    assert.equal(del.deleted.jobs, 1);

    const remainDocs = await q(
      `select count(*)::int n from ai_study_documents where study_set_id = $1`,
      [SET_A],
    );
    const remainJobs = await q(
      `select count(*)::int n from ai_study_jobs where study_set_id = $1`,
      [SET_A],
    );
    const remainMistakes = await q(
      `select count(*)::int n from ai_study_mistakes where study_set_id = $1`,
      [SET_A],
    );
    assert.equal(remainDocs[0].n, 0);
    assert.equal(remainJobs[0].n, 0);
    assert.equal(remainMistakes[0].n, 0);
  },
);

await check("Per-user daily AI call quota enforces 429 limit", async () => {
  for (let i = 0; i < 25; i++) {
    await svc.consumeUserQuota(userB.id, "ai_call", 10);
  }
  await assert.rejects(
    () => svc.consumeUserQuota(userB.id, "ai_call", 10),
    (err) => err instanceof ApiError && err.status === 429 && err.code === "ai_quota_exceeded",
  );
});

await check(
  "Admin RBAC blocks unauthenticated (401) and students (403) while persisting AI policy, overview, and curriculum edits in Postgres",
  async () => {
    const adminRow = await q1(
      `select id, email, name, role from users where role = 'admin' order by created_at asc limit 1`,
    );
    const studentRow = await q1(
      `select id, email, name, role from users where role = 'student' order by created_at asc limit 1`,
    );
    assert.ok(adminRow, "Expected seeded admin user in users table");
    assert.ok(studentRow, "Expected seeded student user in users table");
    const adminCtx = {
      user: adminRow,
      ip: "127.0.0.1",
      ipHash: "hadmin",
      userAgent: "test",
      token: null,
      secure: false,
      origin: "http://localhost",
    };
    const studentCtx = {
      user: studentRow,
      ip: "127.0.0.1",
      ipHash: "hstudent",
      userAgent: "test",
      token: null,
      secure: false,
      origin: "http://localhost",
    };
    const anonCtx = {
      user: null,
      ip: "127.0.0.1",
      ipHash: "hanon",
      userAgent: "test",
      token: null,
      secure: false,
      origin: "http://localhost",
    };

    assert.throws(
      () => requirePerm(anonCtx, "settings.manage"),
      (err) => err instanceof ApiError && err.status === 401,
    );
    assert.throws(
      () => requirePerm(studentCtx, "settings.manage"),
      (err) => err instanceof ApiError && err.status === 403,
    );
    const authorized = requirePerm(adminCtx, "settings.manage");
    assert.equal(authorized.id, adminRow.id);

    const savedPolicy = await svc.saveAiStudyPolicy(adminCtx, authorized, {
      aiEnabled: false,
      tutorPersona: "strict_exam",
      tutorTone: "exam_prep",
      enableAmharicSupport: false,
      maxQuestionLimit: 12,
      fallbackMode: "strict_error",
      suggestedPrompts: ["Explain exit exam traps for this chapter"],
    });
    assert.equal(savedPolicy.aiEnabled, false);
    assert.equal(savedPolicy.tutorPersona, "strict_exam");
    assert.equal(savedPolicy.maxQuestionLimit, 12);
    assert.equal(savedPolicy.suggestedPrompts[0], "Explain exit exam traps for this chapter");

    const loadedPolicy = await svc.getAiStudyPolicy();
    assert.equal(loadedPolicy.aiEnabled, false);
    assert.equal(loadedPolicy.enableAmharicSupport, false);

    const restoredPolicy = await svc.saveAiStudyPolicy(adminCtx, authorized, {
      aiEnabled: true,
      tutorPersona: "socratic",
      tutorTone: "academic",
      enableAmharicSupport: true,
      maxQuestionLimit: 20,
      fallbackMode: "question_bank",
    });
    assert.equal(restoredPolicy.aiEnabled, true);

    const ADMIN_SET = "set-admin-db-test";
    await svc.adminSaveStudySet(adminCtx, authorized, {
      id: ADMIN_SET,
      title: "Admin Verified Mechanics Set",
      subject: "Physics",
      courseCode: "PHYS 2100",
      description: "Persisted via adminSaveStudySet",
      data: {
        flashcards: [
          {
            id: "afc-1",
            front: "F = ?",
            back: "ma",
            topic: "Dynamics",
            mastery: "unfamiliar",
            reviewCount: 0,
          },
        ],
        quizzes: [],
        writtenTests: [],
        fillBlanks: [],
        notes: {
          summary: "Newton's laws",
          learningObjectives: [],
          keyConcepts: [],
          definitions: [],
          formulasAndRules: [],
          studyTips: [],
        },
      },
    });

    const overview = await svc.adminGetOverview();
    assert.ok(overview.summary.totalSets >= 1);
    assert.ok(overview.sets.some((s) => s.id === ADMIN_SET && s.flashcards?.length === 1));
    assert.ok(overview.quotasToday.some((qRow) => qRow.userId === userB.id && qRow.aiCalls >= 25));

    const delRes = await svc.adminDeleteStudySet(adminCtx, authorized, ADMIN_SET);
    assert.equal(delRes.ok, true);
    const overviewAfter = await svc.adminGetOverview();
    assert.equal(
      overviewAfter.sets.some((s) => s.id === ADMIN_SET),
      false,
    );
  },
);

await check(
  "Saving a redacted client snapshot never wipes fill-blank or aplusExam grading keys in Postgres",
  async () => {
    const GRADE_SET = "set-grading-preserve-test";
    await svc.saveStudySet(userA, {
      id: GRADE_SET,
      title: "Grading Integrity Set",
      subject: "Physics",
      courseCode: "PHYS 1011",
      description: "Verifies redacted saves preserve grading keys",
      data: {
        fillBlanks: [
          {
            id: "fb-phys-1",
            sentenceWithBlank: "Net ____ equals rate of change of momentum.",
            blankAnswer: "force",
            acceptedAlternatives: ["net force"],
            explanation: "F_net = dp/dt.",
            topic: "Newton Laws",
          },
        ],
      },
      aplusExam: {
        questions: [
          {
            id: "ap-fb-1",
            chapterId: "ch1",
            chapterTitle: "Motion",
            type: "fill-blank",
            difficulty: "medium",
            question: "SI unit of force is the ____.",
            answer: "newton",
            acceptable: ["N"],
            explanation: "1 N = 1 kg·m/s².",
          },
        ],
      },
    });

    // Client loads redacted study set & detail.
    const detail = await svc.getStudySetDetail(userA, GRADE_SET);
    assert.equal(detail.data.fillBlanks[0].redacted, true);
    assert.equal(detail.data.fillBlanks[0].blankAnswer, undefined);
    assert.equal(detail.aplusExam.questions[0].redacted, true);
    assert.equal(detail.aplusExam.questions[0].answer, undefined);

    // Client later saves redacted snapshot (e.g., after toggling favorite or reviewing a card).
    await svc.saveStudySet(userA, {
      id: GRADE_SET,
      title: "Grading Integrity Set",
      subject: "Physics",
      courseCode: "PHYS 1011",
      description: "Verifies redacted saves preserve grading keys",
      isFavorite: true,
      data: detail.data,
      aplusExam: detail.aplusExam,
    });

    // Grading both fillBlanks and aplusExam fill-blank still marks correct answers right.
    const g1 = await svc.gradeFillBlank(userA, {
      studySetId: GRADE_SET,
      blankId: "fb-phys-1",
      answer: "  Force. ",
    });
    assert.equal(g1.isCorrect, true);
    assert.equal(g1.blankAnswer, "force");
    assert.equal(g1.explanation, "F_net = dp/dt.");

    const g1Wrong = await svc.gradeFillBlank(userA, {
      studySetId: GRADE_SET,
      blankId: "fb-phys-1",
      answer: "velocity",
    });
    assert.equal(g1Wrong.isCorrect, false);

    const g2 = await svc.gradeFillBlank(userA, {
      studySetId: GRADE_SET,
      blankId: "ap-fb-1",
      answer: "Newton",
    });
    assert.equal(g2.isCorrect, true);
    assert.equal(g2.blankAnswer, "newton");
    assert.equal(g2.explanation, "1 N = 1 kg·m/s².");

    await svc.deleteStudySet(ctxA, userA, GRADE_SET);
  },
);

await check(
  "Per-user Postgres user_state persists, isolates by user, validates prefixes, and deletes cleanly",
  async () => {
    await svc.putUserState(userA, "quiz_attempt:set-phys-1011", {
      currentIndex: 2,
      selectedAnswers: { q1: 1 },
    });
    await svc.putUserState(userA, "coach:goal", 35);
    await svc.putUserState(userA, "notes_reader_prefs", {
      theme: "sepia",
      font: "serif",
      scale: "lg",
    });

    const aState = await svc.listUserState(userA);
    assert.equal(aState["quiz_attempt:set-phys-1011"].currentIndex, 2);
    assert.equal(aState["coach:goal"], 35);
    assert.equal(aState["notes_reader_prefs"].theme, "sepia");

    const bState = await svc.listUserState(userB);
    assert.equal(bState["quiz_attempt:set-phys-1011"], undefined);
    assert.equal(bState["coach:goal"], undefined);

    await assert.rejects(
      () => svc.putUserState(userA, "arbitrary:evil_key", { x: 1 }),
      (err) => err instanceof ApiError && err.status === 400,
    );

    await svc.deleteUserState(userA, "quiz_attempt:set-phys-1011");
    const afterDel = await svc.listUserState(userA, ["quiz_attempt:"]);
    assert.deepEqual(afterDel, {});
  },
);

console.log(`\n🎉 All ${passed} AI Study backend DB & security integration tests PASSED!\n`);
