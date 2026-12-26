/**
 * End-to-end acceptance tests for the Central AI Prompt Management System (migration 021).
 * Uses real embedded Postgres (PGlite memory) and intercepts global `fetch` to prove that
 * published prompts, generation configs, rollback, feature isolation, variable blocking,
 * and real SQL quality metrics work across the entire backend stack.
 */
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
const root = process.cwd();
register(pathToFileURL(join(root, "scripts/lib/stub-start-loader.mjs")).href);
const load = (p) => import(pathToFileURL(join(root, p)).href);

const t0 = Date.now();
const h = makeHarness();

const { q } = await load("src/server/db/client.server.ts");
const users = await load("src/server/services/users.server.ts");
const svc = await load("src/server/services/ai-prompts.server.ts");
const aiStudy = await load("src/server/services/ai-study.server.ts");
const aplus = await load("src/lib/aplus/aplus.server.ts");
const reg = await load("src/lib/ai-prompt-registry.ts");

const baseCtx = {
  user: null,
  ipHash: "test",
  userAgent: null,
  token: null,
  secure: false,
  origin: "http://localhost",
  ip: "127.0.0.1",
};

const studentReg = await users.register(baseCtx, {
  name: "Prompt Student",
  email: "prompt-student@example.test",
  password: "password-1234",
});
const adminReg = await users.register(baseCtx, {
  name: "Prompt Superadmin",
  email: "prompt-admin@example.test",
  password: "password-1234",
});
await q(`update users set role = 'superadmin' where id = $1`, [adminReg.user.id]);
const adminUser = { ...adminReg.user, role: "superadmin" };
const studentCtx = { ...baseCtx, user: studentReg.user };
const adminCtx = { ...baseCtx, user: adminUser };

const statusOf = async (fn) => {
  try {
    await fn();
    return 200;
  } catch (e) {
    return e?.status ?? e?.message;
  }
};

// Mock OpenAI-compatible HTTP endpoint so zero real network calls occur.
const realFetch = globalThis.fetch;
const capturedPrompts = [];
let nextReply = JSON.stringify({
  markdown:
    "## Virtual Memory & Paging\n\nDetailed university lecture notes grounded in [Slide 1] and [Slide 2]. ".repeat(
      6,
    ),
});
globalThis.fetch = async (url, init) => {
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  const promptText = body?.messages?.[0]?.content ?? "";
  capturedPrompts.push({ url: String(url), promptText, temperature: body?.temperature });
  return new Response(
    JSON.stringify({
      id: "chatcmpl-test",
      object: "chat.completion",
      choices: [
        { index: 0, message: { role: "assistant", content: nextReply }, finish_reason: "stop" },
      ],
      usage: { prompt_tokens: 120, completion_tokens: 80 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
};

const testCreds = {
  provider: "openai",
  apiKey: "sk-test-local-only",
  baseUrl: "http://mock-ai.local/v1",
  model: "mock-model",
};

const sampleChunk = {
  key: "c1",
  chapterId: "ch1",
  chapterTitle: "Virtual Memory & Paging",
  range: "Slides 1-4",
  text: "[Slide 1] Virtual memory decouples logical addresses from physical RAM. [Slide 2] Paging maps pages to frames.",
};

try {
  await h.check("migration 021 creates all 5 tables with RLS enabled", async () => {
    const rows = await q(
      `select c.relname as name, c.relrowsecurity as rls
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname in ('ai_prompts','ai_prompt_versions','ai_generation_configs','ai_prompt_test_runs','ai_generation_metrics')
        order by c.relname`,
    );
    h.eq(rows.length, 5);
    for (const r of rows) h.assert(r.rls === true, `${r.name} missing RLS`);
  });

  await h.check("auto-seeds all 14 prompt categories, v1 active, and 4 configs", async () => {
    const listed = await svc.listPrompts(adminCtx);
    h.eq(listed.migrationReady, true);
    h.eq(listed.prompts.length, 14);
    for (const p of listed.prompts) {
      h.eq(p.activeStatus, "active");
      h.eq(p.activeVersion, 1);
    }
    const cfgs = await svc.getGenerationConfigs(adminCtx);
    h.eq(cfgs.migrationReady, true);
    h.eq(cfgs.configs.flashcards.defaultPerChapter, 32);
    h.eq(cfgs.configs.exam.difficultyDist.easy, 30);
    h.eq(cfgs.configs.exam.difficultyDist.medium, 40);
    h.eq(cfgs.configs.exam.difficultyDist.hard, 20);
    h.eq(cfgs.configs.exam.difficultyDist.expert, 10);
  });

  await h.check("RBAC blocks signed-out (401) and students (403)", async () => {
    h.eq(await statusOf(() => svc.listPrompts(baseCtx)), 401);
    h.eq(await statusOf(() => svc.listPrompts(studentCtx)), 403);
    h.eq(
      await statusOf(() =>
        svc.savePromptDraft(studentCtx, {
          slug: "smart_notes",
          content: "Hack {{chapter_title}} {{chapter_content}}",
        }),
      ),
      403,
    );
    h.eq(
      await statusOf(() => svc.saveGenerationConfig(studentCtx, { feature: "exam", config: {} })),
      403,
    );
    h.eq(await statusOf(() => svc.getAiQualityDashboard(studentCtx)), 403);
  });

  await h.check(
    "variable validation blocks missing required and unknown placeholders on publish",
    async () => {
      const missingDraft = await svc.savePromptDraft(adminCtx, {
        slug: "smart_notes",
        content: "Missing required vars — only {{chapter_title}} is here.",
        changeNote: "Invalid missing var test",
      });
      h.assert(missingDraft.validation.missingRequired.includes("chapter_content"));
      h.eq(
        await statusOf(() =>
          svc.publishPromptVersion(adminCtx, {
            slug: "smart_notes",
            versionId: missingDraft.version.id,
          }),
        ),
        400,
      );

      const unknownDraft = await svc.savePromptDraft(adminCtx, {
        slug: "smart_notes",
        content: "Has {{chapter_title}} and {{chapter_content}} plus {{not_a_real_var}}.",
        changeNote: "Invalid unknown var test",
      });
      h.assert(unknownDraft.validation.unknownVars.includes("not_a_real_var"));
      h.eq(
        await statusOf(() =>
          svc.publishPromptVersion(adminCtx, {
            slug: "smart_notes",
            versionId: unknownDraft.version.id,
          }),
        ),
        400,
      );
    },
  );

  await h.check("draft isolation: saving v4 draft does NOT affect live v1", async () => {
    const v4 = await svc.savePromptDraft(adminCtx, {
      slug: "smart_notes",
      content:
        "DRAFT_V4_MARKER\nCourse: {{course_name}}\nChapter: {{chapter_title}}\n{{chapter_content}}",
      temperature: 0.42,
      changeNote: "Draft v4 marker",
    });
    h.eq(v4.version.status, "draft");
    const live = await svc.resolveActivePrompt("smart_notes", {
      document_title: "OS Notes",
      course_name: "OS",
      chapter_title: "Paging",
      chapter_content: "Text",
      source_pages: "Slides 1-2",
      academic_level: "Undergraduate",
      language: "English",
      previously_generated_content: "None",
      output_format: "JSON",
    });
    h.eq(live.version, 1);
    h.assert(!live.rendered.includes("DRAFT_V4_MARKER"));
  });

  let v1Id = "";
  let v4Id = "";
  await h.check(
    "publish switches live genNotes backend prompt + temperature + logs metric",
    async () => {
      const detail = await svc.getPromptDetail(adminCtx, "smart_notes");
      v1Id = detail.versions.find((v) => v.version === 1).id;
      const v4 = detail.versions.find((v) => v.content.includes("DRAFT_V4_MARKER"));
      v4Id = v4.id;

      await svc.publishPromptVersion(adminCtx, { slug: "smart_notes", versionId: v4Id });
      capturedPrompts.length = 0;

      const out = await aplus.genNotes(testCreds, sampleChunk, {
        courseTitle: "COSC 3012",
        userId: adminUser.id,
      });
      h.eq(out.promptVersion, v4.version);
      h.assert(capturedPrompts.length === 1);
      h.assert(
        capturedPrompts[0].promptText.includes("DRAFT_V4_MARKER"),
        "Published prompt text must reach backend AI call",
      );
      h.assert(
        Math.abs(capturedPrompts[0].temperature - 0.42) < 0.01,
        `Expected temp 0.42, got ${capturedPrompts[0].temperature}`,
      );
    },
  );

  await h.check("rollback restores v1 without deleting v4 history", async () => {
    await svc.rollbackPrompt(adminCtx, {
      slug: "smart_notes",
      targetVersionId: v1Id,
      reason: "Testing safe rollback",
    });
    const detail = await svc.getPromptDetail(adminCtx, "smart_notes");
    const v1After = detail.versions.find((v) => v.id === v1Id);
    const v4After = detail.versions.find((v) => v.id === v4Id);
    h.eq(v1After.status, "active");
    h.assert(!!v4After && v4After.status === "archived", "v4 must remain archived, never deleted");

    const live = await svc.resolveActivePrompt("smart_notes");
    h.eq(live.version, 1);
  });

  await h.check(
    "feature isolation: changing flashcards prompt/config never alters exam_mcq",
    async () => {
      const fcDraft = await svc.savePromptDraft(adminCtx, {
        slug: "flashcards",
        content: "FLASHCARD_CUSTOM_V2 write {{card_count}} cards from {{chapter_content}}",
        changeNote: "Custom flashcards prompt",
      });
      await svc.publishPromptVersion(adminCtx, {
        slug: "flashcards",
        versionId: fcDraft.version.id,
      });

      const examBefore = await svc.resolveActivePrompt("exam_mcq");
      h.eq(examBefore.version, 1);
      h.assert(!examBefore.content.includes("FLASHCARD_CUSTOM_V2"));

      nextReply = JSON.stringify({
        cards: [
          { front: "What is paging?", back: "Mapping pages to frames.", sourceRef: "Slide 2" },
        ],
        questions: [
          {
            type: "mcq",
            question: "What decouples logical and physical memory?",
            options: ["Virtual memory", "Cache", "ALU", "Bus"],
            correctIndex: 0,
            explanation: "Slide 1 states virtual memory separates them.",
          },
        ],
      });
      capturedPrompts.length = 0;
      const studyOut = await aplus.genStudyItems(testCreds, sampleChunk, 4, 4, {
        userId: adminUser.id,
      });
      h.eq(studyOut.promptVersions.flashcards, fcDraft.version.version);
      h.eq(studyOut.promptVersions.exam, 1);
      h.assert(capturedPrompts[0].promptText.includes("FLASHCARD_CUSTOM_V2"));
    },
  );

  await h.check(
    "distribution validation enforces 100% totals and strictMcqCompatibility",
    async () => {
      h.eq(
        await statusOf(() =>
          svc.saveGenerationConfig(adminCtx, {
            feature: "flashcards",
            config: {
              ...reg.DEFAULT_FLASHCARDS_CONFIG,
              cognitiveDist: { foundational: 50, conceptual: 30, application: 10 },
            },
          }),
        ),
        400,
      );
      await svc.saveGenerationConfig(adminCtx, {
        feature: "flashcards",
        config: {
          ...reg.DEFAULT_FLASHCARDS_CONFIG,
          defaultPerChapter: 20,
          cognitiveDist: { foundational: 40, conceptual: 35, application: 25 },
        },
      });
      h.eq(
        await statusOf(() =>
          svc.saveGenerationConfig(adminCtx, {
            feature: "exam",
            config: {
              ...reg.DEFAULT_EXAM_QUIZ_CONFIG,
              difficultyDist: { easy: 50, medium: 50, hard: 20, expert: 0 },
            },
          }),
        ),
        400,
      );
      const savedExam = await svc.saveGenerationConfig(adminCtx, {
        feature: "exam",
        config: {
          ...reg.DEFAULT_EXAM_QUIZ_CONFIG,
          strictMcqCompatibility: true,
          difficultyDist: { easy: 30, medium: 40, hard: 20, expert: 10 },
        },
      });
      h.eq(JSON.stringify(savedExam.config.enabledTypes), JSON.stringify(["mcq"]));
    },
  );

  await h.check("unresolved variables throw before hitting AI provider", async () => {
    const before = capturedPrompts.length;
    const status = await statusOf(() =>
      svc.resolveActivePrompt("smart_notes", { chapter_title: "Only title" }),
    );
    h.eq(status, 400);
    h.eq(capturedPrompts.length, before);
  });

  await h.check("verifyExam + quality dashboard calculate exact real SQL ratios", async () => {
    nextReply = JSON.stringify({
      results: [
        { id: "q1", answerIndex: 0, supported: true, ambiguous: false },
        { id: "q2", answerIndex: 1, supported: true, ambiguous: false },
        { id: "q3", answerIndex: 2, supported: false, ambiguous: true },
      ],
    });
    const vRes = await aplus.verifyExam(
      testCreds,
      sampleChunk.text,
      [
        { id: "q1", question: "Q1?", options: ["A", "B", "C", "D"] },
        { id: "q2", question: "Q2?", options: ["A", "B", "C", "D"] },
        { id: "q3", question: "Q3?", options: ["A", "B", "C", "D"] },
      ],
      { userId: adminUser.id },
    );
    h.eq(vRes.results.length, 3);
    // Allow fire-and-forget metric insert promise microtask/IO to finish
    await new Promise((r) => setTimeout(r, 80));

    const dash = await svc.getAiQualityDashboard(adminCtx);
    h.eq(dash.migrationReady, true);
    h.eq(dash.overview.itemsVerified, 2);
    h.eq(dash.overview.itemsFlagged, 1);
    h.eq(dash.overview.needsReviewCount, 1);
    h.eq(dash.overview.verificationPassRate, 66.7);
    h.assert(dash.overview.totalCalls >= 4);
    h.assert(dash.byProvider.some((p) => p.provider === "openai"));
    h.assert(dash.byPromptVersion.some((p) => p.promptSlug === "smart_notes"));
  });

  await h.check("publishing ai_tutor syncs site_settings policy prompt", async () => {
    const tDraft = await svc.savePromptDraft(adminCtx, {
      slug: "ai_tutor",
      content: "CUSTOM_TUTOR_POLICY_V2 — guide students clearly through university exams.",
      changeNote: "Tutor sync test",
    });
    await svc.publishPromptVersion(adminCtx, { slug: "ai_tutor", versionId: tDraft.version.id });
    const policy = await aiStudy.getAiStudyPolicy();
    h.assert(policy.systemPrompt.includes("CUSTOM_TUTOR_POLICY_V2"));
  });

  await h.check(
    "sandbox test run persists to ai_prompt_test_runs and updates last_tested_at",
    async () => {
      const prevKey = process.env.OPENAI_API_KEY;
      const prevBase = process.env.OPENAI_BASE_URL;
      const prevFreeOnly = process.env.AI_FREE_ONLY;
      process.env.OPENAI_API_KEY = "sk-test-local-only";
      process.env.OPENAI_BASE_URL = "http://mock-ai.local/v1";
      process.env.AI_FREE_ONLY = "false";
      try {
        nextReply = JSON.stringify({ subject: "OS", summary: "Paging basics." });
        const res = await svc.runPromptSandboxTest(adminCtx, {
          slug: "doc_understanding",
          variables: {
            document_title: "OS.pdf",
            source_pages: "Pages 1-2",
            academic_level: "Undergraduate",
            language: "English",
            output_format: "JSON",
            chapter_content: sampleChunk.text,
          },
          provider: "openai",
          model: "mock-model",
        });
        h.eq(res.ok, true);
        h.assert(!!res.id);
        const runs = await svc.listPromptTestRuns(adminCtx, "doc_understanding", 5);
        h.eq(runs.runs.length, 1);
        h.eq(runs.runs[0].ok, true);
      } finally {
        if (prevKey === undefined) delete process.env.OPENAI_API_KEY;
        else process.env.OPENAI_API_KEY = prevKey;
        if (prevBase === undefined) delete process.env.OPENAI_BASE_URL;
        else process.env.OPENAI_BASE_URL = prevBase;
        if (prevFreeOnly === undefined) delete process.env.AI_FREE_ONLY;
        else process.env.AI_FREE_ONLY = prevFreeOnly;
      }
    },
  );
  await h.check("seeding twice keeps an existing admin v2 draft unchanged", async () => {
    const slug = "smart_notes";
    const row = (
      await q(`select id, active_version_id from ai_prompts where slug = $1`, [slug])
    )[0];
    // Reset this prompt back to an untouched v1 active + an admin-saved v2 draft.
    await q(`update ai_prompts set active_version_id = null where id = $1`, [row.id]);
    await q(`delete from ai_prompt_versions where prompt_id = $1`, [row.id]);
    const v1 = (
      await q(
        `insert into ai_prompt_versions
           (prompt_id, version, content, status, temperature, max_output_tokens, change_note, created_by_name)
         values ($1, 1, 'OLD_V1_CONTENT_FOR_DRAFT_TEST_000000000000', 'active', 0.3, 4096, 'Initial platform default prompt', 'Study2Earn System')
         returning id`,
        [row.id],
      )
    )[0];
    await q(`update ai_prompts set active_version_id = $1 where id = $2`, [v1.id, row.id]);
    const draft = (
      await q(
        `insert into ai_prompt_versions
           (prompt_id, version, content, status, temperature, max_output_tokens, change_note, created_by_name)
         values ($1, 2, 'ADMIN_DRAFT_V2_MUST_STAY_INTACT_0000000000', 'draft', 0.4, 2048, 'Admin draft', 'Admin')
         returning id`,
        [row.id],
      )
    )[0];

    await Promise.all([svc.ensureSeeded(), svc.ensureSeeded()]);

    const versions = await q(
      `select id, version, status, content from ai_prompt_versions where prompt_id = $1 order by version asc`,
      [row.id],
    );
    const afterPrompt = (
      await q(`select active_version_id from ai_prompts where id = $1`, [row.id])
    )[0];
    h.eq(versions.length, 2, "no duplicate versions should be created");
    h.eq(versions[1].id, draft.id);
    h.eq(versions[1].status, "draft");
    h.eq(versions[1].content, "ADMIN_DRAFT_V2_MUST_STAY_INTACT_0000000000");
    h.eq(
      afterPrompt.active_version_id,
      v1.id,
      "active prompt must not change when v2 draft exists",
    );
  });
} finally {
  globalThis.fetch = realFetch;
}

h.finish(t0);
