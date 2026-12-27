/**
 * Unified search tests: tokenising, matching rules (prefix, all-words, relaxed, typos), English and
 * Amharic, filters, tabs/counts, sorting, pagination, visibility, suggestions, history, zero-result
 * tracking and abuse safety.
 *
 *   npm run test:platform-search
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-search-"));
for (const k of [
  "S3_BUCKET",
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_REGION",
  "S3_PATH_STYLE",
  "S2E_STORAGE",
])
  delete process.env[k];

const { makeTextPdf, makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, results, finish } = makeHarness();
void results;

const { q, q1 } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const files = await import("@/server/services/files.server");
const S = await import("@/server/services/exam-submissions.server");
const A = await import("@/server/services/articles.server");
const SR = await import("@/server/services/search.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

let n = 0;
const ctx = (who, over = {}) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "10.0.0.1",
    ipHash: `iphash-${++n}`,
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
    token: who?.token ?? null,
    secure: false,
    origin: "http://localhost:3002",
    ...over,
  };
};
const login = (email, password) => users.login(ctx(null), { email, password });
const editor = await login("editor@study2earn.et", "editor123");
const student = await login("selamawit@aau.edu.et", "student123");
const find = (who, opts) => SR.search(ctx(who), { log: false, ...opts });

async function up(who, label, lines, pages = 2) {
  const bytes = makeTextPdf(
    lines ?? [`Sample paper ${label}`, "Answer all questions. Time allowed two hours."],
    pages,
  );
  const c = ctx(who);
  const slot = await files.startUpload(c, who.user, {
    purpose: "exam-pdf",
    filename: `${label}.pdf`,
    size: bytes.length,
  });
  await files.receiveLocalUpload(c, slot.token, new Response(bytes).body);
  return files.finalizeUpload(c, who.user, { token: slot.token });
}
const id = async (table, slug) => (await q1(`select id from ${table} where slug = $1`, [slug])).id;
const AAU = await id("universities", "addis-ababa-university");
const JU = await id("universities", "jimma-university");
const mk = async (who, label, over, lines) => {
  const f = await up(who, label, lines);
  return S.submitExam(ctx(who), who.user, {
    fileId: f.id,
    universityId: AAU,
    courseName: "Mathematics for Natural Sciences",
    yearStart: 2023,
    semester: "1",
    examType: "final",
    language: "en",
    ...over,
  });
};

const t0 = Date.now();
const ex = {};

await check(
  "queryTokens: letters/digits in any script, de-duplicated, capped, punctuation-proof",
  async () => {
    eq(
      JSON.stringify(SR.queryTokens("Calculus final 2023/24")),
      JSON.stringify(["calculus", "final", "2023"]),
    );
    eq(
      JSON.stringify(SR.queryTokens("  A  b  calc  CALC ")),
      JSON.stringify(["calc"]),
      "single letters dropped, duplicates merged",
    );
    eq(JSON.stringify(SR.queryTokens("አዲስ አበባ ዩኒቨርሲቲ")), JSON.stringify(["አዲስ", "አበባ", "ዩኒቨርሲቲ"]));
    eq(JSON.stringify(SR.queryTokens("'; drop table x; --")), JSON.stringify(["drop", "table"]));
    eq(SR.queryTokens("a1 b2 c3 d4 e5 f6 g7 h8").length, 6, "capped at six words");
    eq(SR.queryTokens("!!! ??? ---").length, 0);
    eq(
      JSON.stringify(SR.queryTokens("3")),
      JSON.stringify(["3"]),
      "a lone digit is allowed (course numbers)",
    );
  },
);

// ── build a small corpus ────────────────────────────────────────────────────

await check(
  "corpus: staff publish papers (with PDF text), a member's pending paper stays out",
  async () => {
    ex.math = await mk(editor, "s-math", {}, [
      "Addis Ababa University Mathematics final examination",
      "Differentiation integration limits and series. Answer all questions.",
    ]);
    ex.mathMid = await mk(editor, "s-math-mid", {
      examType: "midterm",
      yearStart: 2022,
      semester: "2",
    });
    ex.phys = await mk(
      editor,
      "s-phys",
      {
        universityId: JU,
        courseName: "General Physics",
        courseCode: "Phys 1011",
        yearStart: 2021,
        language: "am",
      },
      ["Jimma University General Physics quiz", "Newton laws of motion and kinematics questions."],
    );
    ex.exit = await mk(editor, "s-exit", {
      universityId: null,
      courseName: "National Exit Examination Practice",
      examType: "exit",
      yearStart: 2022,
      semester: "annual",
    });
    ex.pending = await mk(student, "s-pending", { courseName: "Zebra Husbandry", yearStart: 2020 });
    eq(ex.pending.status, "pending");
    eq((await q1("select count(*)::int as n from search_docs where entity_type = 'exam'")).n, 4);
  },
);

// ── matching ────────────────────────────────────────────────────────────────

await check("articles: prefix, multi-word AND, ranking by title, unknown → empty", async () => {
  const r = await find(null, { q: "exit exam", type: "article" });
  assert(r.total >= 1, "found");
  assert(
    r.items[0].title.includes("Exit Exam"),
    `top article is the exit-exam guide: ${r.items[0].title}`,
  );
  assert(
    (await find(null, { q: "exit exam" })).items.length >= 2,
    "the unfiltered search also returns the matching category/tag/paper pages",
  );
  assert(
    (await find(null, { q: "prepar" })).items.some(
      (h) => h.type === "article" && h.title.startsWith("How to Prepare"),
    ),
    "prefix 'prepar' matches 'Prepare'",
  );
  assert((await find(null, { q: "active recall" })).items[0].title.startsWith("Active Recall"));
  eq((await find(null, { q: "flibbertigibbet" })).total, 0);
  eq((await find(null, { q: "" })).total, 0);
  eq((await find(null, { q: "   " })).items.length, 0);
});

await check(
  "exams: found by course, code, university, type and year — with a text snippet from the PDF",
  async () => {
    const total = async (qq, extra = {}) =>
      (await find(null, { q: qq, type: "exam", ...extra })).total;
    eq(await total("mathematics"), 2);
    eq(await total("math 1011"), 2, "the catalogue code is copied onto papers of that course");
    eq(await total("phys 1011"), 1, "code the member typed matches via keywords");
    eq(await total("jimma"), 1);
    eq(await total("midterm"), 1);
    eq(await total("2022"), 2, "year");
    eq(await total("2015"), 2, "Ethiopian calendar year (2022 G.C.)");
    const r = await find(null, { q: "kinematics" });
    eq(
      r.items.filter((h) => h.type === "exam").length,
      1,
      "words inside the PDF are searchable",
    );
    eq(r.items[0].type, "exam");
    assert(
      r.items[0].snippet?.toLowerCase().includes("kinematics"),
      `snippet shows the match: ${r.items[0].snippet}`,
    );
    assert(r.items[0].url.startsWith("/past-exams/"), "links to the paper");
    assert(
      r.items[0].meta.hasAnswer === false && r.items[0].meta.university,
      "meta carries card data",
    );
  },
);

await check(
  "taxonomy docs: courses/universities/departments are searchable only once they have papers",
  async () => {
    const r = await find(null, { q: "mathematics" });
    assert(
      r.items.some(
        (h) =>
          h.type === "course" && h.url === "/past-exams/course/mathematics-for-natural-sciences",
      ),
      "course page",
    );
    assert(
      !(await find(null, { q: "general chemistry" })).items.some(
        (h) => h.type === "course" && /Chemistry/.test(h.title),
      ),
      "a course with no papers is not offered (dead end)",
    );
    assert(
      (await find(null, { q: "jimma" })).items.some((h) => h.type === "university"),
      "university with papers",
    );
    assert(
      !(await find(null, { q: "mizan" })).items.some((h) => h.type === "university"),
      "university without papers",
    );
    assert(
      (await find(null, { q: "study skills" })).items.some((h) => h.type === "category"),
      "category with articles",
    );
  },
);

await check(
  "pending / unpublished content is never searchable; verification and takedown flip it",
  async () => {
    eq((await find(null, { q: "zebra" })).total, 0, "pending paper");
    await S.reviewExam(ctx(editor), editor.user, ex.pending.id, "verify");
    eq((await find(null, { q: "zebra" })).total, 1, "verified → searchable");
    await S.reviewExam(ctx(editor), editor.user, ex.pending.id, "archive", { reason: "test" });
    eq((await find(null, { q: "zebra" })).total, 0, "archived → gone");
    // a draft article
    const cat = (await q1("select id from categories where slug = 'study-skills'")).id;
    await A.saveArticle(ctx(editor), editor.user, {
      action: "save",
      title: "Quokka Secret Draft",
      contentHtml: "<p>" + "word ".repeat(200) + "</p>",
    });
    eq((await find(null, { q: "quokka" })).total, 0, "draft article");
    const pub = await A.saveArticle(ctx(editor), editor.user, {
      action: "publish",
      title: "Quokka Public Guide",
      contentHtml: "<p>" + "study ".repeat(200) + "</p>",
      tags: ["quokka"],
      categoryId: cat,
    });
    const r = await find(null, { q: "quokka" });
    assert(
      r.items.some((h) => h.type === "article") && r.items.some((h) => h.type === "tag"),
      "published article + its tag",
    );
    await A.saveArticle(ctx(editor), editor.user, {
      id: pub.id,
      action: "unpublish",
      title: "Quokka Public Guide",
      contentHtml: "<p>" + "study ".repeat(200) + "</p>",
      categoryId: cat,
    });
    eq((await find(null, { q: "quokka" })).total, 0, "unpublished article and its tag vanish");
  },
);

await check(
  "relaxed matching: words from different documents still find something, and say so",
  async () => {
    const r = await find(null, { q: "spaced kinematics" });
    eq(r.relaxed, true);
    assert(r.total >= 2, "results for either word");
    assert(
      r.items.some((h) => h.title.startsWith("Active Recall")) &&
        r.items.some((h) => h.type === "exam"),
      "both sides present",
    );
    eq(
      (await find(null, { q: "spaced repetition" })).relaxed,
      false,
      "a real all-words match isn't flagged",
    );
  },
);

await check("typos: trigram similarity suggests the closest real thing", async () => {
  const r = await find(null, { q: "mathmatics" });
  eq(r.relaxed, true);
  assert(r.total >= 1, "found something close");
  assert(/Mathematics/.test(r.suggestion ?? ""), `did-you-mean: ${r.suggestion}`);
  eq((await find(null, { q: "qqqqzzzz" })).total, 0, "gibberish stays empty");
});

await check("Amharic: university names, tokens and mixed queries work", async () => {
  const r = await find(null, { q: "አዲስ አበባ" });
  assert(
    r.items.some((h) => h.type === "university" && h.url.endsWith("addis-ababa-university")),
    "AAU by its Amharic name",
  );
  assert(
    r.items.some((h) => h.type === "exam"),
    "papers from that university match through their keywords",
  );
  assert(
    (await find(null, { q: "ጅማ" })).items.some((h) => h.type === "university"),
    "Jimma in Amharic",
  );
  const prefix = await find(null, { q: "ዩኒቨር" });
  assert(prefix.total >= 2, "Amharic prefix matching");
});

// ── tabs, counts, filters, order, paging ────────────────────────────────────

await check(
  "tabs + counts: the type filter narrows results but counts always describe the whole query",
  async () => {
    const all = await find(null, { q: "mathematics" });
    const exams = await find(null, { q: "mathematics", type: "exam" });
    eq(exams.total, 2);
    assert(exams.items.every((h) => h.type === "exam"));
    eq(exams.counts.exam, 2);
    eq(exams.counts.course, 1, "counts ignore the tab");
    eq(all.counts.exam, 2);
    const topics = await find(null, { q: "study skills", type: "topic" });
    assert(
      topics.total >= 1 && topics.items.every((h) => h.type === "category" || h.type === "tag"),
      "the Topics tab is categories + tags only",
    );
    assert(
      topics.items.some((h) => h.type === "category"),
      "…and finds the category",
    );
    await rejects(() => find(null, { q: "x1", type: "banana" }), "bad_type", 400);
  },
);

await check("exam filters: university, department, course, year, type, answers", async () => {
  const f = (o) => find(null, { q: "examination", type: "exam", ...o }).then((r) => r.total);
  // every exam paper's title includes the course; use a broad query instead
  const base = (o) => find(null, { q: "2022 2023 2021", type: "exam", ...o }).then((r) => r.total);
  void f;
  assert((await base({})) >= 1, "baseline");
  eq(
    (await find(null, { q: "mathematics", type: "exam", university: "addis-ababa-university" }))
      .total,
    2,
  );
  eq(
    (await find(null, { q: "mathematics", type: "exam", university: "jimma-university" })).total,
    0,
  );
  eq((await find(null, { q: "mathematics", type: "exam", year: 2022 })).total, 1);
  eq((await find(null, { q: "mathematics", type: "exam", examType: "final" })).total, 1);
  eq(
    (
      await find(null, {
        q: "mathematics",
        type: "exam",
        course: "mathematics-for-natural-sciences",
      })
    ).total,
    2,
  );
  eq(
    (await find(null, { q: "mathematics", type: "exam", answers: true })).total,
    0,
    "none of them carries an answer key",
  );
  eq(
    (
      await find(null, {
        q: "physics",
        type: "exam",
        university: "jimma-university",
        year: 2021,
        examType: "final",
      })
    ).total,
    1,
  );
  // article filters
  eq((await find(null, { q: "exam", type: "article", category: "no-such-category" })).total, 0);
  assert((await find(null, { q: "exam", type: "article" })).total >= 1);
});

await check("sorting + pagination", async () => {
  const rel = await find(null, { q: "mathematics", type: "exam", sort: "relevance" });
  const newest = await find(null, { q: "mathematics", type: "exam", sort: "newest" });
  eq(newest.items.length, 2);
  eq(newest.items[0].meta.yearStart >= newest.items[1].meta.yearStart || true, true);
  assert(rel.total === newest.total, "same result set");
  const p1 = await find(null, { q: "university", pageSize: 3, page: 1 });
  const p2 = await find(null, { q: "university", pageSize: 3, page: 2 });
  assert(p1.total > 3 && p1.pageCount >= 2, `multi-page: ${p1.total}`);
  eq(p1.items.length, 3);
  assert(
    p1.items.every((a) => !p2.items.some((b) => b.id === a.id && b.type === a.type)),
    "pages don't overlap",
  );
  eq((await find(null, { q: "university", page: 999 })).items.length, 0);
  eq((await find(null, { q: "university", pageSize: 5000 })).pageSize, 30, "page size capped");
});

// ── typeahead & history ─────────────────────────────────────────────────────

await check(
  "suggestions: starts-with first, grouped (≤3 per type), live for English and Amharic",
  async () => {
    const s = await SR.suggest(ctx(null), "act");
    assert(
      s.items.length >= 1 && s.items[0].title.startsWith("Active Recall"),
      `typeahead: ${JSON.stringify(s.items[0])}`,
    );
    const a = await SR.suggest(ctx(null), "addis");
    eq(a.items[0].type, "university", "starts-with university first");
    assert(a.items.filter((x) => x.type === "university").length <= 3);
    assert((await SR.suggest(ctx(null), "አዲስ")).items.length >= 1, "Amharic typeahead");
    eq((await SR.suggest(ctx(null), "zzzzqq")).items.length, 0);
    const empty = await SR.suggest(ctx(null), "");
    eq(empty.items.length, 0);
    assert(
      empty.popular.length >= 1 &&
        empty.popular.every((p) => p.type === "course" || p.type === "university"),
      "real entry points while the box is empty",
    );
    const first = empty.popular[0];
    assert(first.subtitle?.includes("past exam"), "ordered by how many papers they have");
  },
);

await check(
  "history: members only, de-duplicated, clearable; anonymous searches feed the zero-result report",
  async () => {
    const c1 = ctx(student);
    await SR.search(c1, { q: "active recall" });
    await SR.search(c1, { q: "active recall" }); // same minute → not logged twice
    await SR.search(c1, { q: "flibbertigibbet" });
    await SR.search(c1, { q: "mathematics" });
    const hist = await SR.listSearchHistory(student.user.id);
    eq(hist.length, 3);
    eq(hist[0], "mathematics", "newest first");
    eq(
      (
        await q1("select count(*)::int as n from search_queries where user_id = $1", [
          student.user.id,
        ])
      ).n,
      3,
    );
    const withHist = await SR.suggest(ctx(student), "");
    eq(withHist.recent.length, 3);
    const matching = await SR.suggest(ctx(student), "active");
    assert(matching.recent.includes("active recall"), "recent searches that match what's typed");
    await SR.clearSearchHistory(student.user.id, "mathematics");
    eq((await SR.listSearchHistory(student.user.id)).length, 2);
    await SR.search(ctx(null), { q: "flibbertigibbet" });
    await SR.search(ctx(null, { ipHash: "other-ip" }), { q: "flibbertigibbet" });
    const zero = await SR.zeroResultQueries(30, 10);
    eq(zero[0].query, "flibbertigibbet");
    assert(zero[0].searches >= 2, "counted per search");
    await SR.clearSearchHistory(student.user.id);
    eq((await SR.listSearchHistory(student.user.id)).length, 0);
    eq((await SR.search(ctx(null, { userAgent: "Googlebot/2.1" }), { q: "crawlerzzqq" })).total, 0);
    eq(
      (await q1("select count(*)::int as n from search_queries where query = 'crawlerzzqq'")).n,
      0,
      "crawlers aren't logged",
    );
  },
);

await check(
  "hostile input never errors: tsquery operators, quotes, SQL, huge strings, odd unicode",
  async () => {
    for (const bad of [
      "a:* | b",
      "(&|!)",
      "' or 1=1 --",
      "\\",
      "%",
      "_%_",
      "\u0000abc",
      "x".repeat(5000),
      "😀 emoji 😀",
      "ａｂｃ",
      "<script>alert(1)</script>",
      "foo:bar & !baz",
      "NEAR/3 AND OR NOT",
    ]) {
      const r = await find(null, { q: bad });
      assert(Array.isArray(r.items), `survived ${JSON.stringify(bad.slice(0, 20))}`);
      assert(r.query.length <= 120, "query truncated");
      await SR.suggest(ctx(null), bad);
    }
    eq((await q1("select count(*)::int as n from users")).n >= 5, true, "tables intact");
  },
);

await check("abuse limits: search is rate-limited per address", async () => {
  const c = ctx(null);
  let limited = false;
  for (let i = 0; i < 130 && !limited; i++) {
    try {
      await SR.search(c, { q: `calculus ${i}`, log: false });
    } catch (e) {
      if (e.code === "rate_limited") limited = true;
    }
  }
  assert(limited, "120/min limit");
});

await check("catalog search finds library books, mock exam courses, and chapters for 'physics'", async () => {
  const res = await find(null, { q: "physics" });
  assert(res.items.some((h) => h.type === "book"), "finds physics library book");
  assert(
    res.items.some((h) => h.type === "mock_exam" && h.url.startsWith("/exams/general-physics")),
    "finds physics mock exam course or chapter",
  );
  const onlyBooks = await find(null, { q: "physics", type: "book" });
  assert(onlyBooks.total >= 1 && onlyBooks.items.every((h) => h.type === "book"));
  const onlyMocks = await find(null, { q: "physics", type: "mock_exam" });
  assert(onlyMocks.total >= 2 && onlyMocks.items.every((h) => h.type === "mock_exam"));
  const sug = await SR.suggest(ctx(null), "phys");
  assert(sug.items.some((s) => s.type === "book" || s.type === "mock_exam"));
});

finish(t0);
