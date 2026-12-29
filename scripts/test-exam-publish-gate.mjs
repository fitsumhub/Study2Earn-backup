/**
 * The mock exam publish gate, run against the real services and a throw-away database.
 * Covers: drafts with the flag on and off, empty or failed publish data, XP for drafts and live
 * chapters, attempts that were already in progress, answers never sent early, and pass rates.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { paidExam, publishPaidExams } from "./lib/private-bank.mjs";
import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-gate-"));
const { check, assert, eq, rejects, finish } = makeHarness();

const users = await import("@/server/services/users.server");
const { q, q1, run } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");
const { invalidateCache } = await import("@/server/services/cache.server");
const published = await import("@/server/services/published.server");
const exams = await import("@/server/services/mock-exams.server");
const gate = await import("@/server/services/exam-access.server");
const access = await import("@/lib/exam-access");
const { examPassXp } = await import("@/lib/business-rules");
const { buildDefaultAdminExams } = await import("@/lib/admin-exam-data");

const ENV = "ENFORCE_MOCK_EXAM_PUBLISHED";
const withFlag = async (value, fn) => {
  const prev = process.env[ENV];
  if (value === undefined) delete process.env[ENV];
  else process.env[ENV] = value;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env[ENV];
    else process.env[ENV] = prev;
  }
};

const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "1.1.1.1",
    ipHash: "h",
    userAgent: "t",
    token: who?.token ?? null,
    origin: "http://x",
    secure: false,
  };
};

let n = 0;
async function newStudent() {
  n += 1;
  const res = await users.register(ctx(null), {
    name: `Gate ${n}`,
    email: `gate${n}@test.et`,
    password: "correct-horse-battery",
  });
  return { user: res.user, token: res.token };
}
const admin = await (async () => {
  const a = await newStudent();
  await run(`update users set role = 'admin' where id = $1`, [a.user.id]);
  return { user: { ...a.user, role: "admin" } };
})();
const balance = async (who) => {
  const row = await q1(
    `select coalesce(sum(amount), 0)::int as n from xp_ledger where user_id = $1`,
    [who.user.id],
  );
  return row.n;
};
const examPayments = async (who, course, chapter) =>
  q(
    `select amount from xp_ledger where user_id = $1 and reason = 'exam_pass' and reference_id = $2`,
    [who.user.id, `${course}:${chapter}`],
  );
async function correctAnswers(attemptId) {
  const row = await q1(`select paper from mock_exam_attempts where id = $1`, [attemptId]);
  return Object.fromEntries(row.paper.map((question) => [question.id, question.correctIndex]));
}
/** Pretend the attempt started `seconds` ago (the rushed-pass rule needs a real gap). */
const age = (attemptId, seconds) =>
  run(
    `update mock_exam_attempts set started_at = started_at - ($2 || ' seconds')::interval where id = $1`,
    [attemptId, String(seconds)],
  );
/** Publish the admin list with the given live chapters, and nothing else. */
async function publishList(entries) {
  const rev = (await published.getAdminPublished(ctx(admin)))["admin.exams"]?.revision ?? 0;
  await published.publish(ctx(admin), [
    { id: "admin.exams", value: JSON.stringify(entries), baseRevision: rev },
  ]);
  invalidateCache("published:");
}
/** Write the raw admin.exams row directly (used to simulate empty or unreadable data). */
async function setRawList(json) {
  await run(
    `insert into published_state (key, value, updated_by) values ('admin.exams', $1::jsonb, null)
     on conflict (key) do update set value = excluded.value, revision = published_state.revision + 1`,
    [JSON.stringify({ json })],
  );
  invalidateCache("published:");
}
/** The chapter is live and has private questions, so it pays. */
async function publishPaid({ courseId, chapterId }) {
  await publishPaidExams(run, [paidExam(courseId, chapterId)]);
  invalidateCache("published:");
}
async function clearList() {
  await run(`delete from published_state where key = 'admin.exams'`);
  invalidateCache("published:");
}
/** Collect what console.error prints while `fn` runs. */
async function capturingErrors(fn) {
  const original = console.error;
  const lines = [];
  console.error = (...args) => lines.push(args.map(String).join(" "));
  try {
    await fn();
  } finally {
    console.error = original;
  }
  return lines;
}

const LIVE = { courseId: "general-physics", chapterId: "ch-1" }; // built-in live default
const DRAFT = { courseId: "general-physics", chapterId: "ch-7" }; // a draft by default

// ── Rules (pure) ─────────────────────────────────────────────────────────────

await check(
  "the built-in live chapters are the same 12 exam ids the admin has always used",
  async () => {
    eq(access.DEFAULT_LIVE_CHAPTERS.length, 12);
    const ids = access.DEFAULT_LIVE_CHAPTERS.map((c) => c.examId);
    eq(ids[0], "EX-1000");
    eq(ids[11], "EX-1011");
    const live = buildDefaultAdminExams()
      .filter((e) => e.published)
      .map((e) => e.id);
    eq(live.join(","), ids.join(","), "buildDefaultAdminExams publishes exactly the same 12");
  },
);

await check("empty, unreadable or non-list publish data is unavailable, never live", async () => {
  eq(access.publishStateFromRow({ json: "[]" }).reason, "empty");
  eq(access.publishStateFromRow({ json: "not json" }).reason, "unreadable");
  eq(access.publishStateFromRow({ json: "{}" }).reason, "not_a_list");
  eq(access.publishStateFromRow({ json: undefined }).reason, "unreadable");
  eq(access.publishStateFromRow({}).status, "unavailable");
  eq(access.publishStateFromRow(null).source, "default", "no row at all uses the built-in 12");
});

await check("only published, unarchived entries are live", async () => {
  const state = access.publishStateFromRow({
    json: JSON.stringify([
      { courseId: "a", chapterId: "x", published: true },
      { courseId: "a", chapterId: "y", published: false },
      { courseId: "a", chapterId: "z", published: true, archived: true },
      { courseId: "a", chapterId: "w" },
    ]),
  });
  eq(state.status, "ok");
  eq([...state.live].join(","), "a:x");
});

await check(
  "a draft is practice only while drafts are open, and blocked once they are closed",
  async () => {
    eq(access.examStart("live", true), "start");
    eq(access.examStart("live", false), "start");
    eq(access.examStart("draft", false), "practice");
    eq(access.examStart("draft", true), "blocked");
    eq(access.examStart("unavailable", false), "unavailable");
    eq(access.examStart("unavailable", true), "unavailable");
  },
);

await check("a draft promises no XP; a live chapter promises the shared maximum", async () => {
  eq(access.xpPromise("draft", true), 0);
  eq(access.xpPromise("unavailable", true), 0);
  eq(access.xpPromise("live", false), 0, "public questions never pay");
  eq(access.xpPromise("live", true), 75);
  eq(access.MAX_EXAM_XP, examPassXp(100));
});

await check("the browser sees only what the server published", async () => {
  eq(access.clientAccess(null, "a:x"), "unavailable", "not loaded");
  eq(
    access.clientAccess({ state: "unavailable", draftPractice: true, live: [] }, "a:x"),
    "unavailable",
  );
  eq(access.clientAccess({ state: "ok", draftPractice: true, live: ["a:x"] }, "a:x"), "live");
  eq(access.clientAccess({ state: "ok", draftPractice: true, live: ["a:x"] }, "a:y"), "draft");
});

// ── Server gate (memory database) ────────────────────────────────────────────

await check(
  "with no saved list, the 12 built-in chapters are live and the rest are drafts",
  async () => {
    await clearList();
    const state = await gate.examPublishState();
    eq(state.status, "ok");
    eq(state.source, "default");
    eq(state.live.size, 12);
    eq(await gate.chapterAccess(LIVE.courseId, LIVE.chapterId), "live");
    eq(await gate.chapterAccess(DRAFT.courseId, DRAFT.chapterId), "draft");
  },
);

await check(
  "flag on: a draft cannot start, its intro says not open, and a live chapter still starts",
  async () => {
    await withFlag("true", async () => {
      const s = await newStudent();
      await rejects(() => exams.startAttempt(ctx(s), DRAFT), "unpublished_exam", 404);
      await rejects(() => exams.startAttempt(ctx(null), DRAFT), "unpublished_exam", 404);
      const shown = await exams.examInfo(ctx(s), DRAFT.courseId, DRAFT.chapterId);
      eq(shown.publication, "draft", "the intro shows the draft as not open");
      eq(shown.maxXp, 0, "and promises no XP");
      const ok = await exams.startAttempt(ctx(s), LIVE);
      assert(ok.attemptId, "live chapter starts");
      eq(ok.questions.length > 0, true);
    });
  },
);

await check(
  "default (unset env): drafts are blocked fail-closed, practice flag cannot bypass, admin preview works",
  async () => {
    await withFlag(undefined, async () => {
      const s = await newStudent();
      await rejects(() => exams.startAttempt(ctx(s), DRAFT), "unpublished_exam", 404);
      await rejects(() => exams.startAttempt(ctx(null), DRAFT), "unpublished_exam", 404);
      await rejects(
        () => exams.startAttempt(ctx(s), { ...DRAFT, practice: true }),
        "unpublished_exam",
        404,
      );
      await rejects(
        () => exams.startAttempt(ctx(null), { ...DRAFT, practice: true }),
        "unpublished_exam",
        404,
      );
      const preview = await exams.startAttempt(ctx(admin), { ...DRAFT, practice: true });
      assert(preview.attemptId, "admin preview can open draft");
      await age(preview.attemptId, 120);
      const gradedPreview = await exams.submitAttempt(ctx(admin), {
        attemptId: preview.attemptId,
        answers: await correctAnswers(preview.attemptId),
      });
      eq(gradedPreview.xpAwarded, 0, "admin preview never pays XP");
      eq(gradedPreview.xpReason, "draft");
    });
  },
);

await check("flag explicitly false: a draft can be practised, but it never pays XP", async () => {
  await withFlag("false", async () => {
    const s = await newStudent();
    const info = await exams.examInfo(ctx(s), DRAFT.courseId, DRAFT.chapterId);
    eq(info.publication, "draft");
    eq(info.practiceOnly, true);
    eq(info.maxXp, 0, "a draft promises no XP");
    const a = await exams.startAttempt(ctx(s), DRAFT);
    const row = await q1(`select xp_eligible from mock_exam_attempts where id = $1`, [a.attemptId]);
    eq(row.xp_eligible, false, "recorded as a draft at start");
    await age(a.attemptId, 120);
    const before = await balance(s);
    const r = await exams.submitAttempt(ctx(s), {
      attemptId: a.attemptId,
      answers: await correctAnswers(a.attemptId),
    });
    eq(r.score, 100, "graded like any practice");
    eq(r.passed, true);
    eq(r.xpAwarded, 0);
    eq(r.xpReason, "draft");
    eq(await balance(s), before, "balance unchanged");
    eq(
      (await examPayments(s, DRAFT.courseId, DRAFT.chapterId)).length,
      0,
      "no exam_pass ledger row",
    );
    eq(
      (await exams.countedAttempts(s.user.id)).length,
      0,
      "a draft run is not counted as progress",
    );
  });
});

await check("a live chapter is shown with its XP promise and starts as payable", async () => {
  await withFlag("true", async () => {
    await publishPaid(LIVE);
    const s = await newStudent();
    const info = await exams.examInfo(ctx(s), LIVE.courseId, LIVE.chapterId);
    eq(info.publication, "live");
    eq(info.practiceOnly, false);
    eq(info.maxXp, 75);
    const a = await exams.startAttempt(ctx(s), LIVE);
    const row = await q1(`select xp_eligible from mock_exam_attempts where id = $1`, [a.attemptId]);
    eq(row.xp_eligible, true);
  });
});

await check("a live chapter pays the correct XP once, and a retake pays nothing", async () => {
  await withFlag("true", async () => {
    await publishPaid(LIVE);
    const s = await newStudent();
    const first = await exams.startAttempt(ctx(s), LIVE);
    await age(first.attemptId, 120);
    const before = await balance(s);
    const r = await exams.submitAttempt(ctx(s), {
      attemptId: first.attemptId,
      answers: await correctAnswers(first.attemptId),
    });
    eq(r.xpAwarded, examPassXp(r.score), "the shared XP rule for this score");
    eq(r.xpAwarded, 75);
    eq(await balance(s), before + 75, "paid exactly once");
    const again = await exams.startAttempt(ctx(s), { ...LIVE, restart: true });
    await age(again.attemptId, 120);
    const second = await exams.submitAttempt(ctx(s), {
      attemptId: again.attemptId,
      answers: await correctAnswers(again.attemptId),
    });
    eq(second.xpAwarded, 0, "a retake of a paid chapter pays nothing");
    eq(second.xpReason, "already_paid");
    eq(await balance(s), before + 75, "balance still only one payment");
    eq((await examPayments(s, LIVE.courseId, LIVE.chapterId)).length, 1, "one ledger row");
    await clearList();
  });
});

await check(
  "an attempt started while live still submits and pays after the chapter is unpublished",
  async () => {
    await withFlag("true", async () => {
      await publishPaid(LIVE);
      const s = await newStudent();
      const a = await exams.startAttempt(ctx(s), LIVE);
      await publishList([{ courseId: LIVE.courseId, chapterId: LIVE.chapterId, published: false }]);
      await age(a.attemptId, 120);
      const r = await exams.submitAttempt(ctx(s), {
        attemptId: a.attemptId,
        answers: await correctAnswers(a.attemptId),
      });
      eq(r.xpAwarded, 75, "honours the decision made when it started");
      await clearList();
    });
  },
);

await check("an attempt started before the column existed keeps its payout rules", async () => {
  await withFlag("false", async () => {
    const s = await newStudent();
    const a = await exams.startAttempt(ctx(s), DRAFT);
    await run(`update mock_exam_attempts set xp_eligible = null where id = $1`, [a.attemptId]);
    await age(a.attemptId, 120);
    const r = await exams.submitAttempt(ctx(s), {
      attemptId: a.attemptId,
      answers: await correctAnswers(a.attemptId),
    });
    eq(r.xpAwarded, 75, "legacy rows are honoured as before");
    eq(r.xpReason, null);
  });
});

await check(
  "an open draft attempt cannot be resumed or submitted by a student once drafts are locked",
  async () => {
    const s = await newStudent();
    const a = await withFlag("false", () => exams.startAttempt(ctx(s), DRAFT));
    await withFlag(undefined, async () => {
      await age(a.attemptId, 120);
      const resumed = await exams.openAttempt(ctx(s), {
        courseId: DRAFT.courseId,
        chapterId: DRAFT.chapterId,
        attemptId: a.attemptId,
      });
      eq(resumed, null, "draft questions are not leaked on resume while locked");
      await rejects(
        () =>
          exams.submitAttempt(ctx(s), {
            attemptId: a.attemptId,
            answers: { fake: 0 },
          }),
        "unpublished_exam",
        404,
      );
      // Admin can still clean up or inspect preview, and discard works cleanly for the owner.
      const discarded = await exams.discardAttempt(ctx(s), { attemptId: a.attemptId });
      eq(discarded.discarded, true, "student can safely dismiss stale draft attempt");
    });
  },
);

await check(
  "server publish gate rejects newly publishing an exam with a repeating answer-key cycle",
  async () => {
    const cyclicBank = ("ABCD".repeat(12) + "AB").split("").map((ch, i) => ({
      id: `cyc-${i + 1}`,
      question: `Cyclic test question ${i + 1}: which option is valid?`,
      options: ["Alpha value", "Beta value", "Gamma value", "Delta value"],
      correctIndex: ch.charCodeAt(0) - 65,
      explanation: "Verified from fundamentals.",
    }));
    await rejects(
      () =>
        publishList([
          { courseId: LIVE.courseId, chapterId: LIVE.chapterId, published: true },
          {
            id: "EX-1103",
            courseId: "exit-cs",
            chapterId: "ch-2",
            title: "2019 E.C. Model II",
            questions: 20,
            duration: 45,
            passScore: 60,
            published: true,
            questionBank: cyclicBank,
          },
        ]),
      "exam_quality_blocked",
      400,
    );
    await clearList();
  },
);

await check(
  "server publish gate rejects invalid numeric settings (e.g. 999 questions) on newly published exams",
  async () => {
    await rejects(
      () =>
        publishList([
          { courseId: LIVE.courseId, chapterId: LIVE.chapterId, published: true },
          {
            id: "EX-1110",
            courseId: "exit-se",
            chapterId: "ch-1",
            title: "2019 E.C. Model Paper",
            questions: 999,
            duration: 45,
            passScore: 60,
            published: true,
            questionBank: [],
          },
        ]),
      "invalid_exam_settings",
      400,
    );
    await clearList();
  },
);

await check(
  "empty publish data refuses every start and logs why, with the flag on or off",
  async () => {
    const s = await newStudent();
    for (const flag of ["true", undefined]) {
      await withFlag(flag, async () => {
        await setRawList("[]");
        const lines = await capturingErrors(async () => {
          await rejects(() => exams.startAttempt(ctx(s), LIVE), "temporarily_unavailable", 503);
          const shown = await exams.examInfo(ctx(s), LIVE.courseId, LIVE.chapterId);
          eq(
            shown.publication,
            "unavailable",
            "the intro shows the exam as temporarily unavailable",
          );
          eq(shown.maxXp, 0, "and promises no XP");
          await rejects(() => exams.startAttempt(ctx(s), DRAFT), "temporarily_unavailable", 503);
        });
        assert(
          lines.some((l) => l.includes("publish list is empty")),
          "the empty list is logged",
        );
      });
    }
    await clearList();
  },
);

await check("unreadable publish data refuses every start", async () => {
  const s = await newStudent();
  await withFlag(undefined, async () => {
    await setRawList("this is not json");
    await rejects(() => exams.startAttempt(ctx(s), LIVE), "temporarily_unavailable", 503);
    await clearList();
  });
});

await check(
  "a failed read refuses every start, logs the error, and recovers when it returns",
  async () => {
    const s = await newStudent();
    await withFlag(undefined, async () => {
      await run(`alter table published_state rename to published_state_hidden`);
      try {
        const lines = await capturingErrors(async () => {
          await rejects(() => exams.startAttempt(ctx(s), LIVE), "temporarily_unavailable", 503);
        });
        assert(
          lines.some((l) => l.includes("failed to load")),
          "the failed read is logged",
        );
      } finally {
        await run(`alter table published_state_hidden rename to published_state`);
      }
      const ok = await exams.startAttempt(ctx(s), LIVE);
      assert(ok.attemptId, "starts again once the list loads");
    });
  },
);

await check(
  "a published exam is never paid for a draft's attempts, even when the list is re-saved",
  async () => {
    await withFlag("false", async () => {
      const s = await newStudent();
      await publishList([{ courseId: LIVE.courseId, chapterId: LIVE.chapterId, published: true }]);
      const draftRun = await exams.startAttempt(ctx(s), DRAFT);
      await publishList([
        { courseId: LIVE.courseId, chapterId: LIVE.chapterId, published: true },
        { courseId: DRAFT.courseId, chapterId: DRAFT.chapterId, published: true },
      ]);
      await age(draftRun.attemptId, 120);
      const r = await exams.submitAttempt(ctx(s), {
        attemptId: draftRun.attemptId,
        answers: await correctAnswers(draftRun.attemptId),
      });
      eq(r.xpAwarded, 0, "started as a draft, so it stays unpaid even after the chapter goes live");
      await clearList();
    });
  },
);

await check("correct answers never reach the browser before the student submits", async () => {
  await withFlag(undefined, async () => {
    const s = await newStudent();
    const started = await exams.startAttempt(ctx(s), LIVE);
    const info = await exams.examInfo(ctx(s), LIVE.courseId, LIVE.chapterId);
    const resumed = await exams.openAttempt(ctx(s), {
      courseId: LIVE.courseId,
      chapterId: LIVE.chapterId,
      attemptId: started.attemptId,
    });
    for (const payload of [started, info, resumed]) {
      const text = JSON.stringify(payload);
      assert(!text.includes("correctIndex"), "no correctIndex in a browser payload");
      assert(!text.includes("explanation"), "no explanation in a browser payload");
    }
  });
});

await check(
  "pass rates stay hidden under 20 students and show from 20, counting each student once",
  async () => {
    await withFlag(undefined, async () => {
      // A course and chapters that no other check touches, so the counts are exact.
      const COURSE = "emerging-tech";
      const GRADED = "ch-2";
      const DRAFT_RUN = "ch-4";
      invalidateCache("exam-pass");
      const insert = (userId, chapter, passed, eligible = true) =>
        run(
          `insert into mock_exam_attempts
           (user_id, course_id, chapter_id, paper, deadline_at, submitted_at, score, passed, xp_awarded, xp_reason, xp_eligible)
         values ($1, $2, $3, '[]'::jsonb, now(), now(), $4, $5, 0, null, $6)`,
          [userId, COURSE, chapter, passed ? 80 : 40, passed, eligible],
        );
      const students = [];
      for (let i = 0; i < 19; i += 1) students.push((await newStudent()).user.id);
      for (let i = 0; i < 19; i += 1) await insert(students[i], GRADED, i < 15);
      // A second attempt by the first student must not count again.
      await insert(students[0], GRADED, false);
      // Draft practice never counts, however many students run it.
      for (let i = 0; i < 25; i += 1) await insert(students[1], DRAFT_RUN, true, false);

      let stats = await gate.examPassStats();
      eq(stats.chapters[`${COURSE}:${GRADED}`].students, 19);
      eq(stats.chapters[`${COURSE}:${GRADED}`].passRate, null, "hidden under 20 students");
      eq(stats.chapters[`${COURSE}:${DRAFT_RUN}`], undefined, "draft practice excluded");

      invalidateCache("exam-pass");
      await insert((await newStudent()).user.id, GRADED, false);
      stats = await gate.examPassStats();
      eq(stats.chapters[`${COURSE}:${GRADED}`].students, 20);
      eq(stats.chapters[`${COURSE}:${GRADED}`].passRate, 75, "15 of 20 first attempts passed");
      eq(stats.courses[COURSE].passRate, 75);
      eq(stats.courses[COURSE].students, 20, "distinct students for the course");
    });
  },
);

await check("the database has the eligibility column", async () => {
  const rows = await q(
    `select column_name from information_schema.columns
      where table_name = 'mock_exam_attempts' and column_name = 'xp_eligible'`,
  );
  eq(rows.length, 1);
});

finish();
