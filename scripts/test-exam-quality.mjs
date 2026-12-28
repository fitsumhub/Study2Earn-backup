/** Unit tests for shared pure exam quality checks, full template matching, skew rules, and safe shuffling. */
import { makeHarness } from "./lib/test-kit.mjs";

const t0 = Date.now();
const { check, assert, eq, finish } = makeHarness();

const Q = await import("@/lib/exam-quality");
const { examCourses, buildQuestionBank, questionTemplates } = await import("@/lib/exam-data");
const { examPassXp } = await import("@/lib/business-rules");

function realQuestion(
  id,
  stem,
  correctIndex = 0,
  explanation = "Calculated from first principles.",
) {
  return {
    id,
    question: stem,
    options: ["Alpha value", "Beta value", "Gamma value", "Delta value"],
    correctIndex,
    explanation,
  };
}

function balancedBank(count = 8) {
  return Array.from({ length: count }, (_, i) =>
    realQuestion(
      `q-${i + 1}`,
      `Physics problem ${i + 1}: compute the net quantity for setup ${i + 1}.`,
      i % 4,
      "Apply Newton's second law directly to the given values.",
    ),
  );
}

await check(
  "answer skew uses single named constants (5+ bank, warn >=50%, block >=75%)",
  async () => {
    eq(Q.ANSWER_SKEW_MIN_QUESTIONS, 5);
    eq(Q.ANSWER_SKEW_WARN_RATIO, 0.5);
    eq(Q.ANSWER_SKEW_BLOCK_RATIO, 0.75);

    // Bank of 4 all-A: below minimum threshold of 5 → no skew warning or block
    const bank4 = Array.from({ length: 4 }, (_, i) =>
      realQuestion(`q4-${i}`, `Unique kinematics question ${i}?`, 0),
    );
    const r4 = Q.evaluateExamQuality({ id: "E4", questions: 4, questionBank: bank4 });
    eq(r4.canPublish, true);
    assert(!r4.warnings.some((w) => w.code === "answer_skew_warn"));

    // 5 questions with 2/5 (40%) → clean
    const bank40 = [0, 0, 1, 2, 3].map((ci, i) => realQuestion(`q40-${i}`, `Unique Q40 ${i}?`, ci));
    const r40 = Q.evaluateExamQuality({ id: "E40", questions: 5, questionBank: bank40 });
    eq(r40.canPublish, true);
    assert(!r40.warnings.some((w) => w.code.startsWith("answer_skew")));

    // 6 questions with 3/6 (50%) → warn only, still publishable
    const bank50 = [0, 0, 0, 1, 2, 3].map((ci, i) =>
      realQuestion(`q50-${i}`, `Unique Q50 ${i}?`, ci),
    );
    const r50 = Q.evaluateExamQuality({ id: "E50", questions: 5, questionBank: bank50 });
    eq(r50.canPublish, true);
    assert(r50.warnings.some((w) => w.code === "answer_skew_warn"));

    // 5 questions with 3/5 (60%) → warn only, still publishable
    const bank60 = [1, 1, 1, 2, 3].map((ci, i) => realQuestion(`q60-${i}`, `Unique Q60 ${i}?`, ci));
    const r60 = Q.evaluateExamQuality({ id: "E60", questions: 5, questionBank: bank60 });
    eq(r60.canPublish, true);
    assert(r60.warnings.some((w) => w.code === "answer_skew_warn"));

    // 8 questions with 6/8 (75%) → BLOCKED
    const bank75 = [2, 2, 2, 2, 2, 2, 0, 1].map((ci, i) =>
      realQuestion(`q75-${i}`, `Unique Q75 ${i}?`, ci),
    );
    const r75 = Q.evaluateExamQuality({ id: "E75", questions: 5, questionBank: bank75 });
    eq(r75.canPublish, false);
    assert(r75.blocking.some((b) => b.code === "answer_skew_block"));
  },
);

await check(
  "template detection matches full known template stems + options, NOT real prefixes",
  async () => {
    const course = examCourses[0];
    const chapter = course.chapters[0];
    const generatedTemplates = buildQuestionBank(course, chapter);
    eq(generatedTemplates.length, questionTemplates.length);
    for (const tq of generatedTemplates) {
      assert(Q.isTemplateQuestion(tq), `Expected shipped template to match: ${tq.question}`);
    }

    // Real questions that share opening prefixes MUST pass
    const realPrefixQuestions = [
      realQuestion(
        "r1",
        "The relationship between voltage and current in an ohmic resistor at constant temperature is:",
        0,
      ),
      realQuestion(
        "r2",
        "Time management during a timed mock exam is unaffected by which physical constant?",
        1,
      ),
      realQuestion(
        "r3",
        "Which statement best describes the main focus of Newton's Third Law in classical mechanics?",
        2,
      ),
      // Even an identical template stem with real physics options MUST pass (both stem + option set required)
      {
        id: "r4",
        question: `The relationship between "${chapter.title}" and other modules in ${course.name} is:`,
        options: [
          "Ohm's Law gives V = IR",
          "Faraday's Law relates flux and EMF",
          "Gauss's Law relates flux and charge",
          "Hooke's Law gives F = -kx",
        ],
        correctIndex: 0,
        explanation: "Ohm's Law connects voltage and current linearly.",
      },
      realQuestion(
        "r5",
        "In Ethiopia, what is the role of the House of Peoples' Representatives?",
        3,
      ),
    ];

    for (const rq of realPrefixQuestions) {
      assert(
        !Q.isTemplateQuestion(rq),
        `Real question falsely flagged as template: ${rq.question}`,
      );
    }

    const report = Q.evaluateExamQuality({
      id: "REAL-PREFIX",
      questions: 5,
      xpReward: examPassXp(100),
      questionBank: realPrefixQuestions,
    });
    eq(report.canPublish, true);
    eq(report.templateCount, 0);
  },
);

await check(
  "blocking checks catch empty bank, short bank, blank options, invalid answers; XP warns vs server rule",
  async () => {
    const empty = Q.evaluateExamQuality({ id: "E0", questions: 5, questionBank: [] });
    eq(empty.canPublish, false);
    assert(empty.blocking.some((b) => b.code === "empty_bank"));

    const tooFew = Q.evaluateExamQuality({
      id: "E1",
      questions: 10,
      questionBank: balancedBank(5),
    });
    eq(tooFew.canPublish, false);
    assert(tooFew.blocking.some((b) => b.code === "too_few_questions"));

    const badOptions = balancedBank(5);
    badOptions[2] = { ...badOptions[2], options: ["A", "", "C", "D"] };
    badOptions[3] = { ...badOptions[3], correctIndex: 9 };
    const rBad = Q.evaluateExamQuality({
      id: "E2",
      questions: 5,
      xpReward: 100,
      questionBank: badOptions,
    });
    eq(rBad.canPublish, false);
    assert(rBad.blocking.some((b) => b.code === "empty_option"));
    assert(rBad.blocking.some((b) => b.code === "invalid_correct_answer"));

    const serverMax = examPassXp(100);
    assert(
      rBad.warnings.some(
        (w) => w.code === "xp_above_server_max" && w.message.includes(String(serverMax)),
      ),
    );

    const okXp = Q.evaluateExamQuality({
      id: "E3",
      questions: 5,
      xpReward: serverMax,
      questionBank: balancedBank(5),
    });
    eq(okXp.canPublish, true);
    assert(!okXp.warnings.some((w) => w.code === "xp_above_server_max"));
  },
);

await check(
  "safe shuffle keeps correct answer linked and skips position-dependent/letter-referencing questions",
  async () => {
    const questions = [
      {
        id: "safe-1",
        question: "What is the SI unit of force?",
        options: ["Joule", "Newton", "Watt", "Pascal"],
        correctIndex: 1,
        explanation:
          "Force is measured in newtons, defined as a kilogram meter per second squared.",
      },
      {
        id: "skip-all",
        question: "Which of these is a mammal?",
        options: ["Whale", "Bat", "Elephant", "All of the above"],
        correctIndex: 3,
        explanation: "Whales, bats, and elephants are all mammals.",
      },
      {
        id: "skip-both",
        question: "Which laws describe motion?",
        options: ["First law", "Second law", "Both A and B", "None of these"],
        correctIndex: 2,
        explanation: "Both describe motion.",
      },
      {
        id: "skip-exp",
        question: "Pick the prime number.",
        options: ["4", "6", "7", "9"],
        correctIndex: 2,
        explanation: "Option C is the only prime number in the list.",
      },
    ];

    // Deterministic PRNG
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const result = Q.shuffleQuestionOptions(questions, rng);
    eq(result.shuffledCount, 1);
    eq(result.skipped.length, 3);
    eq(result.questions[0].options[result.questions[0].correctIndex], "Newton");
    eq(result.questions[1], questions[1]);
    eq(result.questions[2], questions[2]);
    eq(result.questions[3], questions[3]);
    assert(result.skipped.some((s) => s.id === "skip-all"));
    assert(result.skipped.some((s) => s.id === "skip-both"));
    assert(result.skipped.some((s) => s.id === "skip-exp"));
  },
);

await check(
  "findNewlyPublishedBlockedExams skips already-live exams; partitionBulkPublish splits valid/skipped",
  async () => {
    const liveBroken = {
      id: "EX-LIVE",
      title: "Live Legacy",
      published: true,
      questions: 5,
      questionBank: [],
    };
    const newBroken = {
      id: "EX-NEW",
      title: "New Draft",
      published: true,
      questions: 5,
      questionBank: [],
    };
    const newValid = {
      id: "EX-OK",
      title: "Valid Draft",
      published: true,
      questions: 5,
      questionBank: balancedBank(5),
    };

    const baseline = new Map([
      ["EX-LIVE", { published: true }],
      ["EX-NEW", { published: false }],
    ]);

    const blocked = Q.findNewlyPublishedBlockedExams([liveBroken, newBroken, newValid], baseline);
    eq(blocked.length, 1);
    eq(blocked[0].id, "EX-NEW");
    eq(blocked[0].title, "New Draft");
    assert(blocked[0].reasons.length > 0);

    const part = Q.partitionBulkPublish([
      { ...newBroken, published: false },
      { ...newValid, published: false },
      { ...liveBroken, published: true },
    ]);
    eq(part.publishable.length, 1);
    eq(part.publishable[0].id, "EX-OK");
    eq(part.skipped.length, 1);
    eq(part.skipped[0].id, "EX-NEW");
  },
);

await check(
  "search haystack matches course name, freshman course code, partial name, and exam ID (Bug 3)",
  async () => {
    const { buildDefaultAdminExams } = await import("@/lib/admin-exam-data");
    const { getCourseById } = await import("@/lib/exam-data");
    const { getExamThumbnail } = await import("@/lib/exam-thumbnails");

    const allExams = buildDefaultAdminExams();
    const matchCount = (query) => {
      const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
      return allExams.filter((e) => {
        const course = getCourseById(e.courseId);
        const displayCode =
          course?.courseCode ?? (course ? getExamThumbnail(e.courseId).courseCode : "");
        const haystack = [
          e.id,
          e.title,
          e.chapterTitle,
          e.courseId,
          e.subject,
          course?.department ?? "",
          displayCode,
          course?.name ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      }).length;
    };

    assert(matchCount("General Physics") > 0, "expected General Physics matches");
    assert(matchCount("Phys 1011") > 0, "expected Phys 1011 matches via thumbnail courseCode");
    assert(matchCount("emerging technologies") > 0, "expected emerging technologies matches");
    eq(matchCount("EX-1012"), 1, "expected exact EX-1012 match by exam ID");
  },
);

await check("placement validation blocks empty courseId or chapterId (Bug 5)", async () => {
  assert(Q.getExamPlacementError("", "ch-1") !== null, "empty courseId must fail");
  assert(Q.getExamPlacementError("exit-se", "") !== null, "empty chapterId must fail");
  assert(Q.getExamPlacementError("   ", "ch-1") !== null, "whitespace courseId must fail");
  assert(Q.getExamPlacementError("exit-se", "   ") !== null, "whitespace chapterId must fail");
  eq(Q.getExamPlacementError("exit-se", "ch-1"), null, "valid placement must pass");
});

await check(
  "cycle detection flags EX-1020 ABCD, EX-1103 CBDDACDD, near-exact cycles, and p=1 repeats",
  async () => {
    const seqToBank = (seq) =>
      seq
        .split("")
        .map((ch, i) =>
          realQuestion(`cyc-${i}`, `Unique cycle question ${i + 1}?`, ch.charCodeAt(0) - 65),
        );

    // Biology Ch. 1 (EX-1020) style: ABCD repeated 12.5 times (50 Qs)
    const bio = Q.evaluateExamQuality({
      id: "EX-1020",
      questions: 10,
      questionBank: seqToBank("ABCD".repeat(12) + "AB"),
    });
    eq(bio.canPublish, false);
    eq(bio.cycle?.pattern, "ABCD");
    eq(bio.cycle?.exact, true);
    assert(bio.blocking.some((b) => b.code === "answer_cycle_block"));

    // CS 2019 Model II (EX-1103) style: CBDDACDD repeated 6.25 times (50 Qs, D=48% < 50% skew warn)
    const cs = Q.evaluateExamQuality({
      id: "EX-1103",
      questions: 20,
      questionBank: seqToBank("CBDDACDD".repeat(6) + "CB"),
    });
    eq(cs.canPublish, false);
    eq(cs.cycle?.pattern, "CBDDACDD");
    eq(cs.cycle?.exact, true);
    assert(!cs.warnings.some((w) => w.code === "answer_skew_warn"));
    assert(cs.blocking.some((b) => b.code === "answer_cycle_block"));

    // Near-exact cycle (46/50 = 92%)
    const nearSeq = ("ACBD".repeat(12) + "AC").split("");
    nearSeq[0] = "B";
    nearSeq[1] = "B";
    const near = Q.detectAnswerKeyCycle(seqToBank(nearSeq.join("")));
    assert(Boolean(near));
    eq(near?.exact, false);

    // Single-letter repeat (6 Qs all C)
    const single = Q.detectAnswerKeyCycle(seqToBank("CCCCCC"));
    assert(Boolean(single));
    eq(single?.period, 1);

    // Non-cyclic random 50-question bank passes cleanly
    let s = 202604;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const randomBank = Array.from({ length: 50 }, (_, i) =>
      realQuestion(`rnd-${i}`, `Random question ${i + 1}?`, Math.floor(rand() * 4)),
    );
    eq(Q.detectAnswerKeyCycle(randomBank), null);
  },
);

await check(
  "validateExamSettings enforces whole numbers, bank size limit, duration, and passScore",
  async () => {
    const r999 = Q.validateExamSettings({
      questions: 999,
      duration: 45,
      passScore: 60,
      bankSize: 50,
    });
    eq(r999.ok, false);
    assert(Boolean(r999.errors.questions));

    const rOverBank = Q.validateExamSettings({
      questions: 51,
      duration: 45,
      passScore: 60,
      bankSize: 50,
    });
    eq(rOverBank.ok, false);
    assert(rOverBank.errors.questions?.includes("50"));

    const rFrac = Q.validateExamSettings({
      questions: "10.5",
      duration: 45,
      passScore: 60,
      bankSize: 50,
    });
    eq(rFrac.ok, false);
    assert(Boolean(rFrac.errors.questions));

    const rBadLimits = Q.validateExamSettings({
      questions: 0,
      duration: 2,
      passScore: 10,
      bankSize: 50,
    });
    eq(rBadLimits.ok, false);
    assert(Boolean(rBadLimits.errors.questions));
    assert(Boolean(rBadLimits.errors.duration));
    assert(Boolean(rBadLimits.errors.passScore));

    const rOk = Q.validateExamSettings({
      questions: 20,
      duration: 45,
      passScore: 60,
      bankSize: 50,
    });
    eq(rOk.ok, true);
    eq(rOk.summary.length, 0);
  },
);

finish(t0);
