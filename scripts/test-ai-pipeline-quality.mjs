/**
 * Regression & quality tests for the AI Study generation pipeline:
 *  - Provider failover (Gemini -> Groq -> OpenRouter) inside Vercel time budget + awaited metric logging
 *  - Text cleaning (broken lines, hyphenation, page numbers, repeated headers, headings, lists, tables,
 *    formulas, code blocks, Amharic / mixed English-Amharic)
 *  - Context-aware single validator (rejects every broken RM-IT-Chapter 5 example; passes valid items)
 *  - Rejected-item-only regeneration capped at 2 retries (keeps fewer good items over bad ones)
 *  - Cloze answer masking (never leaks before submit, handles multiple brackets and leaky hints)
 *  - Queued job atomic claim, double-processing prevention, retry limit -> failed, snapshot restore,
 *    and unchanged-ID preservation without attaching old progress to changed questions
 */
import assert from "node:assert/strict";

import { analyzeDocument } from "../src/lib/aplus/analyze.ts";
import {
  AiPipelineError,
  completeJson,
  PROVIDER_RESERVE_MS,
  TOTAL_BUDGET_MS,
} from "../src/lib/aplus/aplus.server.ts";
import { cleanExtractedText } from "../src/lib/aplus/extract.ts";
import { offlineChunk } from "../src/lib/aplus/offline.ts";
import {
  clozeLeaksAnswer,
  hasValidSourceRef,
  isCircularDefinition,
  isIncompleteSentence,
  maskClozeSentence,
  redactStudentAplusExam,
  redactStudentStudySetData,
  stableItemSignature,
  validateBatch,
  validateCard,
  validateQuestion,
  validateTerm,
} from "../src/lib/aplus/validate.ts";
import { AiCallError } from "../src/lib/ai-call.server.ts";
import { resetRouterState } from "../src/lib/ai-router.server.ts";

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    resetRouterState();
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err instanceof Error ? err.stack : err}`);
  }
}

// ── 1. Failover & Awaited Metric Logging ──────────────────────────────────────

await test("completeJson fits all 3 providers inside Vercel 60s budget", () => {
  assert.ok(TOTAL_BUDGET_MS <= 55_000, `TOTAL_BUDGET_MS=${TOTAL_BUDGET_MS} exceeds safe 60s limit`);
  assert.ok(PROVIDER_RESERVE_MS >= 8_000, "Must reserve meaningful time for fallback providers");
});

await test("failover reaches Groq and OpenRouter when Gemini fails, and logs every attempt", async () => {
  const routes = [
    {
      provider: "gemini",
      apiKey: "gem-test",
      baseUrl: "https://g.example",
      model: "gemini-3.5-flash-lite",
      source: "env",
      rpm: 0,
    },
    {
      provider: "groq",
      apiKey: "groq-test",
      baseUrl: "https://gr.example",
      model: "openai/gpt-oss-120b",
      source: "env",
      rpm: 0,
    },
    {
      provider: "openrouter",
      apiKey: "or-test",
      baseUrl: "https://or.example",
      model: "meta-llama/llama-3.3-70b-instruct:free",
      source: "env",
      rpm: 0,
    },
  ];
  const seen = [];
  const metrics = [];
  const res = await completeJson(
    routes,
    "exam",
    "Generate questions",
    { arrayKey: "questions" },
    {
      skipQuotaSync: true,
      callImpl: async (route, model, _prompt, callOpts) => {
        seen.push(route.provider);
        if (route.provider === "gemini") {
          throw new AiCallError({ kind: "busy", status: 503, message: "HTTP 503 overloaded" });
        }
        if (route.provider === "groq") {
          throw new AiCallError({
            kind: "rate-limit",
            status: 429,
            message: "HTTP 429 rate limit",
          });
        }
        const reply = {
          text: JSON.stringify({ questions: [{ question: "Q1" }] }),
          model,
          provider: route.provider,
          inTokens: 100,
          outTokens: 40,
        };
        callOpts?.check?.(reply);
        return reply;
      },
      recordMetricImpl: async (m) => {
        metrics.push(m);
      },
    },
  );
  assert.equal(res.meta.provider, "openrouter");
  assert.ok(seen.includes("gemini"), "Gemini should be tried first");
  assert.ok(seen.includes("groq"), "Groq should be tried second");
  assert.ok(seen.includes("openrouter"), "OpenRouter should be reached third");
  assert.ok(
    res.meta.fallbackReason?.includes("gemini"),
    "Fallback reason must name failed provider",
  );
  assert.ok(res.meta.fallbackReason?.includes("groq"), "Fallback reason must name Groq failure");
  assert.ok(
    metrics.some((m) => m.provider === "gemini" && !m.ok),
    "Gemini failure must be logged",
  );
  assert.ok(
    metrics.some((m) => m.provider === "groq" && !m.ok),
    "Groq failure must be logged",
  );
});

await test("metric logging error never breaks generation", async () => {
  const routes = [
    {
      provider: "groq",
      apiKey: "groq-test",
      baseUrl: "https://gr.example",
      model: "openai/gpt-oss-120b",
      source: "env",
      rpm: 0,
    },
  ];
  const res = await completeJson(
    routes,
    "exam",
    "Generate",
    { arrayKey: "questions" },
    {
      skipQuotaSync: true,
      callImpl: async (route, model, _prompt, callOpts) => {
        const reply = {
          text: JSON.stringify({ questions: [{ ok: true }] }),
          model,
          provider: route.provider,
        };
        callOpts?.check?.(reply);
        return reply;
      },
      recordMetricImpl: async () => {
        throw new Error("DB write failed");
      },
    },
  );
  assert.equal(res.meta.provider, "groq");
});

await test("all providers failing throws AiPipelineError carrying redacted fallbackReason", async () => {
  const routes = [
    {
      provider: "gemini",
      apiKey: "AIzaSecret1234567890",
      baseUrl: "https://g.example",
      model: "gemini-3.5-flash-lite",
      source: "env",
      rpm: 0,
    },
    {
      provider: "groq",
      apiKey: "gsk_Secret9876543210",
      baseUrl: "https://gr.example",
      model: "openai/gpt-oss-120b",
      source: "env",
      rpm: 0,
    },
  ];
  await assert.rejects(
    () =>
      completeJson(
        routes,
        "notes",
        "Prompt",
        { textKey: "markdown" },
        {
          skipQuotaSync: true,
          callImpl: async (route) => {
            throw new AiCallError({
              kind: "auth",
              status: 401,
              message: `Bad key ${route.apiKey}`,
            });
          },
          recordMetricImpl: async () => {},
        },
      ),
    (err) => {
      assert.ok(err instanceof AiPipelineError);
      assert.ok(!err.fallbackReason.includes("AIzaSecret"));
      assert.ok(!err.fallbackReason.includes("gsk_Secret"));
      assert.ok(err.fallbackReason.includes("gemini"));
      assert.ok(err.fallbackReason.includes("groq"));
      return true;
    },
  );
});

// ── 2. Text Cleaning & Heading Detection ─────────────────────────────────────

await test("cleanExtractedText joins broken lines, removes page numbers & repeated headers, preserves structure", () => {
  const raw = [
    "--- [Page 1 of 4] ---",
    "Addis Ababa University - Research Methods",
    "“41 .",
    "# Chapter 5: Data Presentation",
    "Numerical data are values that can be",
    "introduc-",
    "tion to statistical scales.",
    "- First bullet item",
    "- Second bullet item",
    "Name | Score | Grade",
    "x = (a + b) / 2",
    "```ts",
    "const a = 1;",
    "const b = 2;",
    "```",
    "41",
    "--- [Page 2 of 4] ---",
    "Addis Ababa University - Research Methods",
    "Page 2 of 4",
    "This paragraph describes grouped",
    "frequency distributions clearly.",
    "--- [Page 3 of 4] ---",
    "Addis Ababa University - Research Methods",
    "More content about categorical data.",
    "--- [Page 4 of 4] ---",
    "Addis Ababa University - Research Methods",
    "Final summary of presentation methods.",
  ].join("\n");

  const cleaned = cleanExtractedText(raw);
  assert.ok(
    !cleaned.includes("Addis Ababa University - Research Methods"),
    "Repeated header should be stripped",
  );
  assert.ok(!cleaned.includes("“41 ."), "OCR stray page marker should be stripped");
  assert.ok(!cleaned.includes("\n41\n"), "Standalone page number should be stripped");
  assert.ok(cleaned.includes("# Chapter 5: Data Presentation"), "Heading must remain separate");
  assert.ok(
    cleaned.includes("introduction to statistical scales."),
    "Hyphenated wrap must be joined",
  );
  assert.ok(
    cleaned.includes("- First bullet item\n- Second bullet item"),
    "List items must not merge",
  );
  assert.ok(cleaned.includes("Name | Score | Grade"), "Table rows must stay intact");
  assert.ok(cleaned.includes("x = (a + b) / 2"), "Formulas must stay intact");
  assert.ok(
    cleaned.includes("```ts\nconst a = 1;\nconst b = 2;\n```"),
    "Code block must stay intact",
  );
  assert.ok(
    cleaned.includes("grouped frequency distributions clearly."),
    "Broken prose lines must join",
  );
});

await test("cleanExtractedText & analyzeDocument handle Amharic headings and mixed text", () => {
  const raw = [
    "--- [Page 1 of 2] ---",
    "ምዕራፍ 5: የመረጃ አቀራረብ",
    "ቁጥራዊ መረጃ በመለኪያ የሚገለጽ",
    "እሴት ነው።",
    "--- [Page 2 of 2] ---",
    "ምዕራፍ 6: ማጠቃለያ",
    "This chapter summarizes the key statistical measures used in surveys.",
  ].join("\n");
  const analysis = analyzeDocument(raw);
  assert.ok(analysis.chapters[0].title.includes("ምዕራፍ 5"));
  assert.ok(analysis.chapters[1].title.includes("ምዕራፍ 6"));
  assert.ok(analysis.units[0].text.includes("ቁጥራዊ መረጃ በመለኪያ የሚገለጽ እሴት ነው።"));
});

await test("analyzeDocument never uses “41 . or prose as chapter title", () => {
  const sample =
    "--- [Page 1 of 10] ---\n“41 .\nThis sentence explains the background of research methods.\n" +
    Array.from(
      { length: 9 },
      (_, i) =>
        `--- [Page ${i + 2} of 10] ---\nContent on page ${i + 2} describes variables and measurements.`,
    ).join("\n\n");
  const titles = analyzeDocument(sample).chapters.map((c) => c.title);
  assert.ok(
    titles.every((t) => !t.includes("41")),
    `Bad chapter title found: ${titles}`,
  );
  assert.ok(
    titles.every((t) => !/Content on page/i.test(t)),
    `Prose promoted to title: ${titles}`,
  );
});

// ── 3. Context-Aware Single Pre-Save Validator ───────────────────────────────

await test("rejects every broken RM-IT-Chapter 5 example", () => {
  // Invalid terms
  assert.ok(validateTerm("They"), '"They" must fail as a term');
  assert.ok(validateTerm("Tables"), '"Tables" must fail as a bare generic term');

  // Valid qualified term & definition
  assert.equal(validateTerm("Database table"), null, '"Database table" must pass');
  assert.equal(validateTerm("Frequency table"), null, '"Frequency table" must pass');
  assert.equal(
    isIncompleteSentence("A database table stores data in rows and columns."),
    false,
    "Complete definition must pass",
  );

  // Cut-off definition
  assert.equal(
    isIncompleteSentence("A table showing the count"),
    true,
    "Cut-off definition must fail",
  );

  // Broken verb phrasing & cloze leak
  assert.equal(
    isIncompleteSentence("[Numerical Data] is represents quantities measured on a scale."),
    true,
  );
  assert.equal(
    validateQuestion({
      id: "q-bad-1",
      chapterId: "ch-1",
      chapterTitle: "Ch 5",
      type: "fill-blank",
      difficulty: "medium",
      question: "Fill in the blank: ____ is represents quantities measured on a scale.",
      answer: "Numerical Data",
      explanation: "Broken verb sentence from fallback.",
      sourceRef: "Page 2",
    }).ok,
    false,
  );

  // Circular definition
  assert.equal(isCircularDefinition("Frequency table", "A table for frequency."), true);

  // 1-line written question with 10 marks
  const shortWritten = validateQuestion({
    id: "q-w-1",
    chapterId: "ch-1",
    chapterTitle: "Ch 5",
    type: "short-answer",
    difficulty: "hard",
    question: "Explain frequency distribution and why it matters in research.",
    answer: "Frequency distribution: A table showing counts.",
    explanation: "Should list counts and intervals clearly.",
    sourceRef: "Page 3",
    marks: 10,
  });
  assert.equal(shortWritten.ok, false);
  assert.ok(shortWritten.reasons.some((r) => /short/i.test(r)));

  // Missing sourceRef
  assert.equal(hasValidSourceRef(""), false);
  assert.equal(hasValidSourceRef("Page 4"), true);
  assert.equal(hasValidSourceRef("Slide 2"), true);
  assert.equal(hasValidSourceRef("Section 1"), true);

  // MCQ answer leaked in question stem
  const leakedMcq = validateQuestion({
    id: "q-leak",
    chapterId: "ch-1",
    chapterTitle: "Ch 5",
    type: "mcq",
    difficulty: "easy",
    question: "How does a Histogram display continuous data intervals using a Histogram?",
    options: ["Histogram", "Pie chart", "Scatter plot", "Bar chart"],
    correctIndex: 0,
    answer: "Histogram",
    explanation: "Histograms group continuous numerical intervals into adjacent bars.",
    sourceRef: "Page 5",
  });
  assert.equal(leakedMcq.ok, false);
  assert.ok(leakedMcq.reasons.includes("answer revealed in question"));

  // MCQ with invalid key index
  const badKey = validateQuestion({
    id: "q-key",
    chapterId: "ch-1",
    chapterTitle: "Ch 5",
    type: "mcq",
    difficulty: "easy",
    question: "Which chart best displays continuous numerical distributions?",
    options: ["Histogram", "Pie chart", "Map", "Timeline"],
    correctIndex: 4,
    answer: "Histogram",
    explanation: "Histograms bin continuous values cleanly across intervals.",
    sourceRef: "Page 5",
  });
  assert.equal(badKey.ok, false);
});

await test("accepts valid flashcards, MCQs, written answers, and qualified definitions", () => {
  const goodCard = validateCard({
    front: 'What is a "Database table"?',
    back: "A database table stores data in rows and columns with typed schemas.",
    topic: "Ch 5",
    sourceRef: "Slide 4",
  });
  assert.equal(goodCard.ok, true, goodCard.reasons.join(", "));

  const goodMcq = validateQuestion({
    id: "q-ok-mcq",
    chapterId: "ch-1",
    chapterTitle: "Ch 5",
    type: "mcq",
    difficulty: "medium",
    question: "Which structured view organizes continuous observations into adjacent class bins?",
    options: ["Histogram", "Pie chart", "Pictogram", "Stem plot"],
    correctIndex: 0,
    answer: "Histogram",
    explanation: "Adjacent bars without gaps represent continuous class intervals clearly.",
    sourceRef: "Page 6",
  });
  assert.equal(goodMcq.ok, true, goodMcq.reasons.join(", "));

  const goodWritten = validateQuestion({
    id: "q-ok-w",
    chapterId: "ch-1",
    chapterTitle: "Ch 5",
    type: "short-answer",
    difficulty: "hard",
    question: "Compare categorical and numerical variables with concrete research examples.",
    answer:
      "Categorical variables classify observations into distinct named groups such as blood type or faculty, whereas numerical variables measure quantities on an ordered scale such as age or exam score. Researchers summarize categorical variables with bar charts and proportions, while numerical variables use histograms, means, and standard deviations to capture central tendency and spread.",
    explanation: "Awards full marks for defining both types and naming appropriate summaries.",
    sourceRef: "Section 2",
    marks: 10,
  });
  assert.equal(goodWritten.ok, true, goodWritten.reasons.join(", "));
});

await test("offlineChunk itself no longer produces They, Tables, cut-off defs, or is represents", () => {
  const chunk = {
    key: "rm5",
    chapterId: "ch-1",
    chapterTitle: "Chapter 5: Data Presentation",
    range: "Pages 1–4",
    text: [
      "[Page 1]",
      "Numerical Data is represents quantities that can be measured on a scale.",
      "[Page 2]",
      "Frequency table: A table showing the count",
      "[Page 3]",
      "They are useful for summarizing raw observations into groups.",
      "[Page 4]",
      "Tables are a way of arranging numerical observations neatly.",
    ].join("\n"),
  };
  const r = offlineChunk(
    chunk,
    ["Numerical Data", "Frequency table", "Histogram", "Bar chart"],
    () => 0.5,
  );
  assert.equal(
    r.cards.length,
    0,
    `Expected broken lines rejected, got: ${JSON.stringify(r.cards)}`,
  );
  assert.equal(
    r.questions.length,
    0,
    `Expected broken questions rejected, got: ${JSON.stringify(r.questions)}`,
  );
});

await test("validateBatch removes duplicates while keeping distinct good items", () => {
  const c1 = {
    front: 'Define "Frequency distribution"',
    back: "A summary showing how often each observation interval appears in a dataset.",
    topic: "Ch 5",
    sourceRef: "Page 2",
  };
  const c2 = { ...c1 };
  const c3 = {
    front: 'Define "Bar chart"',
    back: "A visual chart representing categorical frequencies using separated rectangular bars.",
    topic: "Ch 5",
    sourceRef: "Page 3",
  };
  const out = validateBatch([c1, c2, c3], []);
  assert.equal(out.validCards.length, 2);
  assert.equal(out.duplicatesRemoved, 1);
});

// ── 4. Cloze Answer Masking ──────────────────────────────────────────────────

await test("maskClozeSentence hides answer everywhere and preserves multi-bracket sentences", () => {
  const res = maskClozeSentence(
    "In statistics, [Histogram] plots continuous bins and differs from a Histogram chart [extra].",
    "Histogram",
  );
  const rendered = res.segments.join("__________");
  assert.ok(!/histogram/i.test(rendered), `Answer leaked: ${rendered}`);
  assert.equal(res.hadLeak, true);
  assert.ok(rendered.includes("plots continuous bins"), "Middle text must not be dropped");
  assert.equal(clozeLeaksAnswer("Define ____ using Histogram", "Histogram"), true);
  assert.equal(clozeLeaksAnswer("Define ____ using bars", "Histogram", "Hint: Histogram"), true);
  assert.equal(
    clozeLeaksAnswer("Define ____ using adjacent bars", "Histogram", "Shows continuous bins"),
    false,
  );
});

// ── 5. Rebuild ID Preservation Safety ────────────────────────────────────────

await test("stableItemSignature preserves IDs only for unchanged items", () => {
  const orig = stableItemSignature({
    question: "Which chart plots continuous data intervals?",
    options: ["Histogram", "Pie chart", "Map", "Table"],
  });
  const same = stableItemSignature({
    question: "Which chart plots continuous data intervals?",
    options: ["Histogram", "Pie chart", "Map", "Table"],
  });
  const changed = stableItemSignature({
    question: "Which chart plots nominal categories?",
    options: ["Bar chart", "Histogram", "Box plot", "Line chart"],
  });
  assert.equal(orig, same);
  assert.notEqual(orig, changed);
});

// ── 6. Rejected-Item Regeneration (Max 2 Retries) & Server Queue / Snapshot ──

await test("buildVerifiedStudyMaterials regenerates ONLY rejected items, max 2 retries, keeps good items only", async () => {
  const { buildVerifiedStudyMaterials } =
    await import("../src/server/services/ai-study-queue.server.ts");
  const regenCalls = [];
  const res = await buildVerifiedStudyMaterials({
    extractedText:
      "--- [Page 1 of 2] ---\n# Chapter 5: Data Presentation\nA database table stores data in rows and columns with explicit primary keys.\n--- [Page 2 of 2] ---\nHistograms display continuous numerical data grouped into adjacent class intervals.",
    courseTitle: "RM-IT-Chapter 5",
    deps: {
      routes: [
        {
          provider: "gemini",
          apiKey: "test-key",
          baseUrl: "https://g.example",
          model: "gemini-3.5-flash-lite",
          source: "env",
          rpm: 0,
        },
      ],
      genNotesFn: async () => ({
        markdown:
          "## Chapter 5: Data Presentation\n\nA database table stores data in rows and columns. Histograms display continuous numerical distributions across adjacent class intervals.\n\n| Term | Definition |\n| --- | --- |\n| **Database table** | A database table stores data in rows and columns with explicit primary keys. |",
        via: "gemini · gemini-3.5-flash-lite",
        promptVersion: 1,
      }),
      genStudyItemsFn: async () => ({
        cards: [
          {
            front: 'What is a "Database table"?',
            back: "A database table stores data in rows and columns with typed schemas.",
            sourceRef: "Page 1",
          },
          {
            front: 'Define "They"',
            back: "A table showing the count",
            sourceRef: "Page 1",
          },
        ],
        questions: [
          {
            type: "mcq",
            difficulty: "medium",
            question: "Which chart plots continuous numerical intervals using adjacent bars?",
            options: ["Histogram", "Pie chart", "Map", "Timeline"],
            correctIndex: 0,
            answer: "Histogram",
            explanation: "Adjacent bars without gaps represent continuous class intervals.",
            sourceRef: "Page 2",
          },
          {
            type: "fill-blank",
            difficulty: "medium",
            question: "Fill in the blank: ____ is represents quantities measured on a scale.",
            answer: "Numerical data",
            explanation: "Broken verb sentence should be rejected.",
            sourceRef: "Page 1",
          },
        ],
        via: "gemini · gemini-3.5-flash-lite",
        promptVersions: { flashcards: 1, exam: 1 },
      }),
      regenerateFn: async (_routes, _chunk, kind, rejected, opts) => {
        regenCalls.push({ kind, count: rejected.length, retry: opts?.retryNumber });
        // Always return unfixable junk so retries hit the max-2 cap and drop bad items.
        return {
          cards:
            kind === "cards"
              ? [
                  {
                    front: 'Define "Tables"',
                    back: "A table showing the count",
                    sourceRef: "Page 1",
                  },
                ]
              : [],
          questions:
            kind === "questions"
              ? [
                  {
                    type: "short-answer",
                    difficulty: "hard",
                    question: "Explain tables.",
                    answer: "Too short.",
                    explanation: "Stub answer.",
                    sourceRef: "Page 1",
                  },
                ]
              : [],
          via: "groq · openai/gpt-oss-120b",
        };
      },
    },
  });
  assert.equal(res.ok, true);
  assert.equal(res.flashcards.length, 1, "Only valid card kept");
  assert.equal(res.quizzes.length, 1, "Only valid MCQ kept");
  assert.equal(res.fillBlanks.length, 0, "Unfixable fill-blank dropped");
  assert.equal(
    regenCalls.filter((c) => c.kind === "cards").length,
    2,
    "Card regeneration capped at 2 retries",
  );
  assert.equal(
    regenCalls.filter((c) => c.kind === "questions").length,
    2,
    "Question regeneration capped at 2 retries",
  );
  assert.ok(
    regenCalls.every((c) => c.count === 1),
    "Only rejected item sent for regeneration",
  );
});

await test("migration 028, queued-job lock (no double processing), retry cap, and snapshot restore on PGlite", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { MIGRATIONS } = await import("../src/server/db/migrations/index.ts");
  const pg = new PGlite();
  try {
    for (const m of MIGRATIONS) {
      await pg.exec(m.sql);
    }
    // Idempotent check: running 028 twice must succeed cleanly.
    const m028 = MIGRATIONS.find((m) => m.version === 28);
    assert.ok(m028, "migration 028 must be registered");
    await pg.exec(m028.sql);

    // Seed user, study set, document, progress rows, and queued job.
    const userRes = await pg.query(
      `insert into users (name, email, role) values ('Student', 'stu@example.com', 'student') returning id`,
    );
    const userId = userRes.rows[0].id;
    await pg.query(
      `insert into ai_study_sets (id, user_id, title, data_json, aplus_notes_json)
       values ('set-rm5', $1, 'RM-IT-Chapter 5', '{"flashcards":[{"id":"fc-1","front":"Q","back":"A"}]}'::jsonb, '{"chapters":[{"title":"Old Title","engine":"offline"}]}'::jsonb)`,
      [userId],
    );
    await pg.query(
      `insert into ai_study_flashcard_progress (user_id, study_set_id, card_id, mastery, review_count)
       values ($1, 'set-rm5', 'fc-1', 'mastered', 4)`,
      [userId],
    );
    await pg.query(
      `insert into ai_study_jobs (id, user_id, study_set_id, fingerprint, file_name, status, stage, retry_count)
       values ('job-rm5', $1, 'set-rm5', 'fp-1', 'RM-IT-Chapter 5.pdf', 'queued', 'queued', 0)`,
      [userId],
    );

    // Atomic claim prevents double processing.
    const claimSql = `
      update ai_study_jobs
         set status = 'running', locked_at = now(), locked_by = $1, retry_count = coalesce(retry_count, 0) + 1
       where id = (
         select id from ai_study_jobs
          where status = 'queued'
            and coalesce(retry_count, 0) < 5
            and (next_retry_at is null or next_retry_at <= now())
            and (locked_at is null or locked_at < now() - interval '5 minutes')
          order by next_retry_at nulls first, updated_at asc
          limit 1
          for update skip locked
       )
       returning id, retry_count`;
    const first = await pg.query(claimSql, ["worker-a"]);
    const second = await pg.query(claimSql, ["worker-b"]);
    assert.equal(first.rows.length, 1);
    assert.equal(second.rows.length, 0, "Second concurrent worker must not double-claim");

    // Snapshot backup + rebuild + restore leaves student progress intact.
    await pg.query(
      `update ai_study_sets
          set previous_snapshot_json = jsonb_build_object('data', data_json, 'aplusNotes', aplus_notes_json),
              data_json = '{"flashcards":[{"id":"fc-1","front":"Q","back":"A"}]}'::jsonb,
              aplus_notes_json = '{"chapters":[{"title":"Chapter 5: Data Presentation","engine":"ai"}]}'::jsonb
        where id = 'set-rm5'`,
    );
    const prog = await pg.query(
      `select mastery, review_count from ai_study_flashcard_progress where user_id = $1 and study_set_id = 'set-rm5' and card_id = 'fc-1'`,
      [userId],
    );
    assert.equal(prog.rows[0].mastery, "mastered");
    assert.equal(prog.rows[0].review_count, 4);

    // Restore old snapshot cleanly.
    await pg.query(
      `update ai_study_sets
          set data_json = previous_snapshot_json->'data',
              aplus_notes_json = previous_snapshot_json->'aplusNotes'
        where id = 'set-rm5'`,
    );
    const restored = await pg.query(
      `select aplus_notes_json->'chapters'->0->>'title' as title from ai_study_sets where id = 'set-rm5'`,
    );
    assert.equal(restored.rows[0].title, "Old Title");
  } finally {
    await pg.close();
  }
});

// ── 7. Cloze Serialized Payload Redaction & Cron Auth ────────────────────────

await test("serialized student payloads never leak blankAnswer, acceptedAlternatives, explanation, or answer word", () => {
  const data = {
    title: "RM-IT-Chapter 5",
    fillBlanks: [
      {
        id: "fb-1",
        sentenceWithBlank: "A [Histogram] displays continuous distributions across adjacent bins.",
        blankAnswer: "Histogram",
        acceptedAlternatives: ["histogram chart"],
        hint: "Starts with H, unlike Histogram alternatives",
        explanation: "Histogram uses adjacent rectangular bars with zero gap.",
        topic: "Ch 5",
      },
      {
        id: "fb-2",
        sentenceWithBlank: "A [Frequency table] summarizes observations per interval.",
        blankAnswer: "Frequency table",
        explanation: "Shows counts per interval.",
        topic: "Ch 5",
        userAnswer: "Frequency table",
        isCorrect: true,
      },
    ],
  };
  const redactedData = redactStudentStudySetData(data);
  const jsonUnsubmitted = JSON.stringify(redactedData.fillBlanks[0]);
  assert.ok(
    !/histogram/i.test(jsonUnsubmitted),
    `Leaked answer in serialized payload: ${jsonUnsubmitted}`,
  );
  assert.equal(redactedData.fillBlanks[0].blankAnswer, undefined);
  assert.equal(redactedData.fillBlanks[0].acceptedAlternatives, undefined);
  assert.equal(redactedData.fillBlanks[0].explanation, undefined);
  assert.equal(redactedData.fillBlanks[0].hint, undefined);
  assert.equal(redactedData.fillBlanks[0].redacted, true);
  // Already-submitted item retains feedback.
  assert.equal(redactedData.fillBlanks[1].blankAnswer, "Frequency table");

  const redactedExam = redactStudentAplusExam({
    questions: [
      {
        id: "q-fb",
        type: "fill-blank",
        question: "A ____ displays [Histogram] adjacent bars.",
        answer: "Histogram",
        acceptable: ["histogram"],
        explanation: "Histogram shows continuous data.",
        hint: "Think Histogram",
      },
    ],
  });
  const examJson = JSON.stringify(redactedExam);
  assert.ok(!/histogram/i.test(examJson), `Leaked answer in serialized exam: ${examJson}`);
});

await test("cron route rejects missing, wrong, and unset/short CRON_SECRET (fail-closed)", async () => {
  const { handleCronAiStudyJobs, isCronAuthorized } =
    await import("../src/routes/api.cron.ai-study-jobs.ts");
  const secret = "super-secret-cron-token-12345";
  const reqNone = new Request("https://study2earn.vercel.app/api/cron/ai-study-jobs");
  const reqWrong = new Request("https://study2earn.vercel.app/api/cron/ai-study-jobs", {
    headers: { authorization: "Bearer wrong-token-0000000000" },
  });
  const reqGood = new Request("https://study2earn.vercel.app/api/cron/ai-study-jobs", {
    headers: { authorization: `Bearer ${secret}` },
  });

  assert.equal(isCronAuthorized(reqGood, undefined), false, "Unset CRON_SECRET must fail closed");
  assert.equal(isCronAuthorized(reqGood, "too-short"), false, "Short CRON_SECRET must fail closed");
  assert.equal(isCronAuthorized(reqNone, secret), false, "Missing header must fail");
  assert.equal(isCronAuthorized(reqWrong, secret), false, "Wrong secret must fail");
  assert.equal(isCronAuthorized(reqGood, secret), true, "Exact bearer secret must pass");
  assert.equal((await handleCronAiStudyJobs(reqNone, secret)).status, 401);
  assert.equal((await handleCronAiStudyJobs(reqWrong, secret)).status, 401);
  assert.equal((await handleCronAiStudyJobs(reqGood, undefined)).status, 401);
});

// ── 8. Large Documents (9 and 20 chunks, failure & resume, zero duplicates) ──

await test("9-chunk and 20-chunk documents continue incrementally without duplicates or completing early", async () => {
  const { buildVerifiedStudyMaterials } =
    await import("../src/server/services/ai-study-queue.server.ts");
  const makeDoc = (n) =>
    Array.from(
      { length: n },
      (_, i) =>
        `--- [Page ${i + 1} of ${n}] ---\n# Chapter ${i + 1}: Topic ${i + 1} Analysis\nTopic ${i + 1} defines structured variable measurement across university research surveys with quantitative indicators.`,
    ).join("\n\n");

  const makeDeps = (seenKeys, failOnKey = null) => ({
    routes: [
      {
        provider: "gemini",
        apiKey: "test-key",
        baseUrl: "https://g.example",
        model: "gemini-3.5-flash-lite",
        source: "env",
        rpm: 0,
      },
    ],
    genNotesFn: async (_routes, chunk) => {
      seenKeys.push(chunk.key);
      if (failOnKey && seenKeys.length === failOnKey) {
        throw new Error("Simulated transient provider outage");
      }
      return {
        markdown: `## ${chunk.chapterTitle}\n\nSummary for ${chunk.chapterTitle} with complete definitions from ${chunk.range}.`,
        via: "gemini · gemini-3.5-flash-lite",
        promptVersion: 1,
      };
    },
    genStudyItemsFn: async (_routes, chunk) => ({
      cards: [
        {
          front: `What is defined in "${chunk.chapterTitle}"?`,
          back: `${chunk.chapterTitle} explains structured variable measurement across empirical research surveys.`,
          sourceRef: chunk.range,
        },
      ],
      questions: [
        {
          type: "mcq",
          difficulty: "medium",
          question: `Which concept is introduced in ${chunk.chapterTitle} (${chunk.range})?`,
          options: [
            `Measurement concept ${chunk.chapterId}`,
            "Unrelated topic alpha",
            "Unrelated topic beta",
            "Unrelated topic gamma",
          ],
          correctIndex: 0,
          answer: `Measurement concept ${chunk.chapterId}`,
          explanation: `Grounded directly in ${chunk.chapterTitle}.`,
          sourceRef: chunk.range,
        },
      ],
      via: "gemini · gemini-3.5-flash-lite",
      promptVersions: { flashcards: 1, exam: 1 },
    }),
  });

  // 9-chunk test (batches of 4 -> 4/9 partial, 8/9 partial, 9/9 done).
  const doc9 = makeDoc(9);
  const seen9 = [];
  const r1 = await buildVerifiedStudyMaterials({
    extractedText: doc9,
    courseTitle: "Nine Chapters",
    maxChunksPerRun: 4,
    deps: makeDeps(seen9),
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.partial, true);
  assert.equal(r1.completedChunks, 4);
  assert.equal(r1.totalChunks, 9);

  const r2 = await buildVerifiedStudyMaterials({
    extractedText: doc9,
    courseTitle: "Nine Chapters",
    priorChunkResults: r1.chunkResults,
    maxChunksPerRun: 4,
    deps: makeDeps(seen9),
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.partial, true);
  assert.equal(r2.completedChunks, 8);
  assert.equal(r2.totalChunks, 9);

  const r3 = await buildVerifiedStudyMaterials({
    extractedText: doc9,
    courseTitle: "Nine Chapters",
    priorChunkResults: r2.chunkResults,
    maxChunksPerRun: 4,
    deps: makeDeps(seen9),
  });
  assert.equal(r3.ok, true);
  assert.equal(r3.partial, false);
  assert.equal(r3.completedChunks, 9);
  assert.equal(r3.totalChunks, 9);
  assert.equal(r3.flashcards.length, 9, "No duplicate flashcards across 3 batches");
  assert.equal(r3.quizzes.length, 9, "No duplicate quizzes across 3 batches");
  assert.equal(new Set(seen9).size, 9, "Each chunk processed exactly once");

  // 20-chunk test with failure midway and resume.
  const doc20 = makeDoc(20);
  const seen20 = [];
  const p1 = await buildVerifiedStudyMaterials({
    extractedText: doc20,
    courseTitle: "Twenty Chapters",
    maxChunksPerRun: 6,
    deps: makeDeps(seen20),
  });
  assert.equal(p1.ok, true);
  assert.equal(p1.partial, true);
  assert.equal(p1.completedChunks, 6);

  // Run 2 fails on its 2nd chunk (chunk #8 overall); chunk #7 must be preserved!
  const seenFail = [];
  const pFail = await buildVerifiedStudyMaterials({
    extractedText: doc20,
    courseTitle: "Twenty Chapters",
    priorChunkResults: p1.chunkResults,
    maxChunksPerRun: 6,
    deps: makeDeps(seenFail, 2),
  });
  assert.equal(pFail.ok, false);
  assert.equal(pFail.completedChunks, 7, "Chunk completed before failure must be preserved");
  assert.equal(pFail.totalChunks, 20);

  // Resume from saved chunks until finished.
  let stateChunks = pFail.chunkResults;
  let last = null;
  const seenResume = [];
  for (let i = 0; i < 4; i++) {
    last = await buildVerifiedStudyMaterials({
      extractedText: doc20,
      courseTitle: "Twenty Chapters",
      priorChunkResults: stateChunks,
      maxChunksPerRun: 5,
      deps: makeDeps(seenResume),
    });
    assert.equal(last.ok, true);
    stateChunks = last.chunkResults;
    if (!last.partial) break;
  }
  assert.equal(last.partial, false);
  assert.equal(last.completedChunks, 20);
  assert.equal(last.totalChunks, 20);
  assert.equal(last.flashcards.length, 20, "Zero duplicate flashcards across resume");
  assert.equal(last.quizzes.length, 20, "Zero duplicate quizzes across resume");
  assert.equal(new Set(seenResume).size, 13, "Resume must process only remaining 13 chunks");
});

// ── 9. One time limit per cron run, killed runs, and lock ownership (real queue, in-memory DB) ──

process.env.S2E_DB = "memory";
delete process.env.DATABASE_URL;

/** Runs `fn` with Date.now() under the test's control; `clock.advance` stands in for slow AI calls. */
async function withFakeClock(fn) {
  const realNow = Date.now;
  let offset = 0;
  const frozen = realNow();
  Date.now = () => frozen + offset;
  try {
    return await fn({ start: frozen, now: () => frozen + offset, advance: (ms) => (offset += ms) });
  } finally {
    Date.now = realNow;
  }
}

const queueRoute = {
  provider: "gemini",
  apiKey: "test-key",
  baseUrl: "https://g.example",
  model: "gemini-3.5-flash-lite",
  source: "env",
  rpm: 0,
};

/** AI stand-ins that take `notesMs` / `itemsMs` of fake time and record what they were given. */
function slowDeps(clock, { notesMs = 0, itemsMs = 0, onNotes } = {}) {
  const calls = { notes: [], items: [], deadlines: [] };
  return {
    calls,
    deps: {
      routes: [queueRoute],
      genNotesFn: async (_r, chunk, ctx) => {
        calls.notes.push(chunk.key);
        calls.deadlines.push(ctx.deadlineAt);
        clock?.advance(notesMs);
        await onNotes?.(calls.notes.length);
        return {
          markdown: `## ${chunk.chapterTitle}\n\nComplete summary of ${chunk.chapterTitle} from ${chunk.range}.`,
          via: "gemini · test",
          promptVersion: 1,
        };
      },
      genStudyItemsFn: async (_r, chunk, _c, _q, o) => {
        calls.items.push(chunk.key);
        calls.deadlines.push(o.deadlineAt);
        clock?.advance(itemsMs);
        return {
          cards: [
            {
              front: `What is defined in "${chunk.chapterTitle}"?`,
              back: `${chunk.chapterTitle} explains structured variable measurement across empirical research surveys.`,
              sourceRef: chunk.range,
            },
          ],
          questions: [],
          via: "gemini · test",
          promptVersions: { flashcards: 1, exam: 1 },
        };
      },
    },
  };
}

async function seedQueueJob(id, sections, fields = {}) {
  const { q1, run } = await import("../src/server/db/client.server.ts");
  await run(`delete from ai_study_jobs`);
  const user = await q1(
    `insert into users (name, email, role) values ('Queue Student', $1, 'student') returning id`,
    [`${id}@example.com`],
  );
  const text = Array.from(
    { length: sections },
    (_, i) =>
      `--- [Page ${i + 1} of ${sections}] ---\n# Chapter ${i + 1}: Topic ${i + 1} Analysis\nTopic ${i + 1} defines structured variable measurement across university research surveys with quantitative indicators.`,
  ).join("\n\n");
  await run(
    `insert into ai_study_documents (id, user_id, title, file_name, file_ext, sha256, extracted_text)
     values ($1, $2, 'Queue', 'Queue.pdf', 'pdf', $1, $3)`,
    [`doc-${id}`, user.id, text],
  );
  await run(
    `insert into ai_study_jobs (id, user_id, document_id, fingerprint, file_name, status, stage, retry_count, results_json)
     values ($1, $2, $3, $1, 'Queue.pdf', $4, 'queued', $5, '{"browserKey":{"ok":true}}'::jsonb)`,
    [id, user.id, `doc-${id}`, fields.status ?? "queued", fields.retryCount ?? 0],
  );
}

const jobRow = async (id) => {
  const { q1 } = await import("../src/server/db/client.server.ts");
  return q1(`select * from ai_study_jobs where id = $1`, [id]);
};
const makeDue = async (id) => {
  const { run } = await import("../src/server/db/client.server.ts");
  await run(`update ai_study_jobs set next_retry_at = null where id = $1`, [id]);
};
const ageLock = async (id) => {
  const { run } = await import("../src/server/db/client.server.ts");
  await run(`update ai_study_jobs set locked_at = now() - interval '9 minutes' where id = $1`, [
    id,
  ]);
};
const queue = () => import("../src/server/services/ai-study-queue.server.ts");

await test("an AI call never runs past the run deadline, and is not sent when no time is left", async () => {
  await withFakeClock(async (clock) => {
    const timeouts = [];
    const routes = ["gemini", "groq", "openrouter"].map((provider) => ({
      ...queueRoute,
      provider,
    }));
    const opts = {
      deadlineAt: clock.start + 20_000,
      skipQuotaSync: true,
      recordMetricImpl: async () => {},
      callImpl: async (_route, _model, _prompt, o) => {
        timeouts.push(o.timeoutMs);
        assert.ok(
          clock.now() + o.timeoutMs <= clock.start + 20_000,
          "attempt would pass the deadline",
        );
        clock.advance(o.timeoutMs);
        throw new AiCallError({ kind: "timeout", message: "timed out" });
      },
    };
    await assert.rejects(() => completeJson(routes, "notes", "x", {}, opts), AiPipelineError);
    assert.ok(timeouts.length > 0);
    assert.ok(clock.now() <= clock.start + 20_000);
    const sent = timeouts.length;
    resetRouterState();
    clock.advance(20_000);
    await assert.rejects(
      () => completeJson(routes, "notes", "x", {}, opts),
      /Run time limit reached/,
    );
    assert.equal(timeouts.length, sent, "no call may start after the deadline");
  });
});

await test("two slow chunks: the second is not started, the first is saved, and the lock is released", async () => {
  const { drainQueuedJobs, RUN_LIMIT_MS, DB_RESERVE_MS } = await queue();
  assert.ok(RUN_LIMIT_MS < 300_000 && DB_RESERVE_MS >= 8_000);
  await seedQueueJob("job-slow", 2);
  await withFakeClock(async (clock) => {
    const { calls, deps } = slowDeps(clock, { notesMs: 135_000, itemsMs: 120_000 });
    // 5s of the request are already gone when the queue starts: they count too.
    const res = await drainQueuedJobs({ startedAt: clock.start - 5_000, deps });
    assert.equal(calls.notes.length, 1, "only one 255s section fits");
    assert.equal(res.requeued, 1);
    assert.ok(
      calls.deadlines.every((d) => d === clock.start - 5_000 + RUN_LIMIT_MS - DB_RESERVE_MS),
    );
    assert.ok(clock.now() - (clock.start - 5_000) <= RUN_LIMIT_MS - DB_RESERVE_MS);
  });
  let job = await jobRow("job-slow");
  assert.equal(job.status, "queued");
  assert.equal(job.locked_by, null);
  assert.equal(job.locked_at, null);
  assert.equal(job.message, "Partial: 1 of 2 sections");
  assert.equal(Object.keys(job.results_json.__chunkResults).length, 1);

  await makeDue("job-slow");
  await withFakeClock(async (clock) => {
    const { calls, deps } = slowDeps(clock, { notesMs: 135_000, itemsMs: 120_000 });
    const res = await drainQueuedJobs({ startedAt: clock.start, deps });
    assert.equal(res.succeeded, 1);
    assert.equal(calls.notes.length, 1, "the saved section is not generated again");
  });
  job = await jobRow("job-slow");
  assert.equal(job.status, "done");
  assert.equal(job.locked_by, null);
  assert.equal(job.results_json.__chunkResults, undefined, "working data is cleared when done");
  assert.equal(job.results_json.__chunkDrafts, undefined);
  assert.deepEqual(job.results_json.browserKey, { ok: true }, "other saved results are kept");
  const { q1 } = await import("../src/server/db/client.server.ts");
  const set = await q1(`select data_json from ai_study_sets where id = $1`, [job.study_set_id]);
  assert.equal(set.data_json.flashcards.length, 2, "no lost or duplicate cards");
  assert.equal(set.data_json.aplus.partial, false);
});

await test("a section whose notes use up the run continues with its cards next time", async () => {
  const { drainQueuedJobs } = await queue();
  await seedQueueJob("job-draft", 1);
  await withFakeClock(async (clock) => {
    const { calls, deps } = slowDeps(clock, { notesMs: 255_000 });
    const res = await drainQueuedJobs({ startedAt: clock.start, deps });
    assert.equal(res.requeued, 1);
    assert.equal(calls.items.length, 0);
  });
  const paused = await jobRow("job-draft");
  assert.equal(paused.status, "queued");
  assert.equal(paused.retry_count, 0, "running out of time is not a failed attempt");
  assert.equal(paused.error, null);
  assert.equal(Object.keys(paused.results_json.__chunkDrafts).length, 1);
  await makeDue("job-draft");
  await withFakeClock(async (clock) => {
    const { calls, deps } = slowDeps(clock, { itemsMs: 255_000 });
    const res = await drainQueuedJobs({ startedAt: clock.start, deps });
    assert.equal(res.succeeded, 1);
    assert.equal(calls.notes.length, 0, "saved notes are reused");
    assert.equal(calls.items.length, 1);
  });
});

await test("a run killed midway is taken over once its lock is stale, and the old run cannot write", async () => {
  const { drainQueuedJobs } = await queue();
  await seedQueueJob("job-killed", 3);
  let release;
  let reached;
  const hangs = new Promise((r) => (reached = r));
  const first = slowDeps(null, {
    onNotes: (n) => {
      if (n !== 2) return;
      reached();
      return new Promise((r) => (release = r));
    },
  });
  // Section 1 is saved, then the run stops inside section 2, as when Vercel ends the function.
  const killed = drainQueuedJobs({ maxChunksPerRun: 3, deps: first.deps });
  await hangs;
  const midway = await jobRow("job-killed");
  assert.equal(midway.status, "running");
  assert.equal(Object.keys(midway.results_json.__chunkResults).length, 1, "saved as it finished");

  const early = slowDeps(null);
  assert.equal(
    (await drainQueuedJobs({ deps: early.deps })).processed,
    0,
    "a fresh lock is respected",
  );

  await ageLock("job-killed");
  const second = slowDeps(null);
  const res = await drainQueuedJobs({ maxChunksPerRun: 3, deps: second.deps });
  assert.equal(res.succeeded, 1);
  assert.equal(second.calls.notes.length, 2, "only the two unsaved sections are generated");
  const done = await jobRow("job-killed");
  assert.equal(done.status, "done");

  release();
  const late = await killed;
  assert.equal(late.succeeded + late.requeued + late.failed, 0);
  assert.equal(late.details[0].outcome, "skipped");
  const after = await jobRow("job-killed");
  assert.equal(after.status, "done", "the old run must not reopen the job");
  assert.equal(after.results_json.__chunkResults, undefined);
  const { q } = await import("../src/server/db/client.server.ts");
  const sets = await q(`select data_json from ai_study_sets where id = $1`, [done.study_set_id]);
  assert.equal(sets.length, 1);
  const fronts = sets[0].data_json.flashcards.map((c) => c.front);
  assert.equal(fronts.length, 3, "no lost sections");
  assert.equal(new Set(fronts).size, 3, "no duplicate sections");
});

await test("abandoned jobs at the retry limit are closed; browser runs are never taken over", async () => {
  const { drainQueuedJobs } = await queue();
  const { run } = await import("../src/server/db/client.server.ts");
  await seedQueueJob("job-dead", 1, { status: "running", retryCount: 5 });
  await run(
    `update ai_study_jobs set locked_by = 'cron-old', locked_at = now() - interval '9 minutes'`,
  );
  const { deps } = slowDeps(null);
  assert.equal((await drainQueuedJobs({ deps })).processed, 0);
  assert.equal((await jobRow("job-dead")).status, "failed");

  await seedQueueJob("job-browser", 1, { status: "running" });
  await run(`update ai_study_jobs set updated_at = now() - interval '1 hour'`);
  assert.equal((await drainQueuedJobs({ deps })).processed, 0);
  assert.equal((await jobRow("job-browser")).status, "running");
});

await test("a provider failure still uses up retries and releases the lock", async () => {
  const { drainQueuedJobs } = await queue();
  await seedQueueJob("job-down", 2, { retryCount: 4 });
  const { deps } = slowDeps(null, {
    onNotes: () => {
      throw new Error("provider down");
    },
  });
  assert.equal((await drainQueuedJobs({ deps })).failed, 1);
  const job = await jobRow("job-down");
  assert.equal(job.status, "failed");
  assert.equal(job.locked_by, null);
});

await test("the cron route answers GET and POST with the same auth", async () => {
  const { Route } = await import("../src/routes/api.cron.ai-study-jobs.ts");
  const { run } = await import("../src/server/db/client.server.ts");
  await run(`delete from ai_study_jobs`);
  const before = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "test-cron-secret-0123456789";
  try {
    const { GET, POST } = Route.options.server.handlers;
    for (const [method, handler] of Object.entries({ GET, POST })) {
      const req = (token) =>
        new Request("http://localhost/api/cron/ai-study-jobs", {
          method,
          headers: token ? { authorization: `Bearer ${token}` } : {},
        });
      assert.equal((await handler({ request: req() })).status, 401);
      assert.equal((await handler({ request: req("wrong-secret-0123456789") })).status, 401);
      const ok = await handler({ request: req(process.env.CRON_SECRET) });
      assert.equal(ok.status, 200);
      assert.equal((await ok.json()).processed, 0);
    }
  } finally {
    if (before === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = before;
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
