/**
 * Central AI Prompt Management, immutable versioning, unified generation configuration,
 * persisted sandbox test runs, and real SQL-backed quality telemetry.
 *
 * Security & Reliability:
 *  - Every admin read/write enforces `requirePerm(ctx, "academics.manage")` and logs `audit()`.
 *  - Never caches pending Promises globally (safe for Cloudflare Workers isolate reuse).
 *  - Falls back cleanly to registry defaults if migration `021_ai_prompt_management` has not
 *    been applied yet on a database, without crashing live student generation.
 *  - Never sends unresolved `{{variables}}` to an AI provider.
 */
import {
  DEFAULT_EXAM_QUIZ_CONFIG,
  DEFAULT_FLASHCARDS_CONFIG,
  DEFAULT_GENERATION_CONFIGS,
  DEFAULT_SHARED_PIPELINE_CONFIG,
  DEFAULT_SMART_NOTES_CONFIG,
  EXAM_QUESTION_TYPES,
  FLASHCARD_TYPES,
  PROMPT_DEFINITIONS,
  PROMPT_SLUGS,
  extractVariables,
  getPromptDefinition,
  renderPromptTemplate,
  validatePromptVariables,
  type AllGenerationConfigs,
  type ExamQuizConfig,
  type FlashcardsConfig,
  type GenerationFeatureKey,
  type PromptSlug,
  type SharedPipelineConfig,
  type SmartNotesConfig,
  type TemplateVariableKey,
} from "../../lib/ai-prompt-registry";
import { AiCallError, callModel } from "../../lib/ai-call.server";
import { resolveAiRoutes } from "../../lib/ai-call-params.server";
import { loadAiSettings } from "../../lib/ai-settings-store.server";
import { ApiError } from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { requirePerm } from "../auth/ctx.server";
import { q, q1, run, tx } from "../db/client.server";
import { listOfflineBuiltSets } from "./ai-study.server";
import { audit } from "./audit.server";

const iso = (d: unknown): string | null => {
  if (!d) return null;
  const t = d instanceof Date ? d : new Date(String(d));
  return Number.isNaN(t.getTime()) ? String(d) : t.toISOString();
};

const isMissingTableErr = (err: unknown): boolean => {
  const e = err as { code?: string; message?: string };
  return (
    e?.code === "42P01" ||
    /relation "(ai_prompts|ai_prompt_versions|ai_generation_configs|ai_prompt_test_runs|ai_generation_metrics)" does not exist/i.test(
      e?.message ?? "",
    )
  );
};

// Resolved-value-only caches (short TTL, safe for Workers — never cache Promises).
type PromptCacheEntry = { value: ResolvedPrompt; at: number };
type CacheState = typeof globalThis & {
  __s2ePromptCache?: Map<string, PromptCacheEntry>;
  __s2eGenConfigCache?: { value: AllGenerationConfigs; at: number };
};
const cacheHost = globalThis as CacheState;
const CACHE_TTL_MS = 10_000;
const DB_READ_TIMEOUT_MS = 800;

function withFastDbTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), DB_READ_TIMEOUT_MS);
      timer.unref?.();
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function promptCacheMap() {
  if (!cacheHost.__s2ePromptCache) cacheHost.__s2ePromptCache = new Map();
  return cacheHost.__s2ePromptCache;
}

export function clearPromptCaches(slug?: string) {
  if (slug) promptCacheMap().delete(slug);
  else cacheHost.__s2ePromptCache?.clear();
  cacheHost.__s2eGenConfigCache = undefined;
}

export type PromptVersionDTO = {
  id: string;
  promptId: string;
  version: number;
  content: string;
  status: "draft" | "active" | "archived";
  provider: string | null;
  model: string | null;
  temperature: number;
  maxOutputTokens: number;
  changeNote: string;
  lastTestedAt: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
};

export type PromptSummaryDTO = {
  id: string;
  slug: PromptSlug;
  name: string;
  category: string;
  description: string;
  requiredVars: string[];
  activeVersionId: string | null;
  activeVersion: number;
  activeStatus: "active" | "default";
  activeProvider: string | null;
  activeModel: string | null;
  activeTemperature: number;
  activeMaxOutputTokens: number;
  draftCount: number;
  latestDraftVersion: number | null;
  versionCount: number;
  testRunCount: number;
  lastTestedAt: string | null;
  updatedAt: string;
};

export type PromptTestValidation = {
  expectsJson?: boolean;
  validJson?: boolean | null;
  varsResolved?: string[];
  citationCount?: number;
  citations?: string[];
  outputChars?: number;
};

export type PromptTestRunDTO = {
  id: string;
  promptSlug: string;
  promptVersionId: string | null;
  promptVersion: number | null;
  provider: string;
  model: string;
  temperature: number | null;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  ok: boolean;
  errorMessage: string | null;
  validation: PromptTestValidation | null;
  inputSummary: string | null;
  outputPreview: string | null;
  createdAt: string;
};

export type ResolvedPrompt = {
  slug: PromptSlug;
  versionId: string | null;
  version: number;
  content: string;
  rendered: string;
  provider: string | null;
  model: string | null;
  temperature: number;
  maxOutputTokens: number;
  fromDb: boolean;
};

function mapVersion(row: Record<string, unknown>): PromptVersionDTO {
  return {
    id: String(row.id),
    promptId: String(row.prompt_id),
    version: Number(row.version),
    content: String(row.content),
    status: (row.status as PromptVersionDTO["status"]) ?? "draft",
    provider: row.provider ? String(row.provider) : null,
    model: row.model ? String(row.model) : null,
    temperature: Number(row.temperature ?? 0.3),
    maxOutputTokens: Number(row.max_output_tokens ?? 4096),
    changeNote: String(row.change_note ?? ""),
    lastTestedAt: iso(row.last_tested_at),
    createdBy: row.created_by ? String(row.created_by) : null,
    createdByName: row.created_by_name ? String(row.created_by_name) : null,
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

function mapTestRun(row: Record<string, unknown>): PromptTestRunDTO {
  let validation: PromptTestValidation | null = null;
  if (row.validation_json && typeof row.validation_json === "object") {
    validation = row.validation_json as PromptTestValidation;
  } else if (typeof row.validation_json === "string") {
    try {
      validation = JSON.parse(row.validation_json) as PromptTestValidation;
    } catch {
      validation = null;
    }
  }
  return {
    id: String(row.id),
    promptSlug: String(row.prompt_slug),
    promptVersionId: row.prompt_version_id ? String(row.prompt_version_id) : null,
    promptVersion:
      row.prompt_version === null || row.prompt_version === undefined
        ? null
        : Number(row.prompt_version),
    provider: String(row.provider ?? ""),
    model: String(row.model ?? ""),
    temperature:
      row.temperature === null || row.temperature === undefined ? null : Number(row.temperature),
    latencyMs: Number(row.latency_ms ?? 0),
    tokensIn: Number(row.tokens_in ?? 0),
    tokensOut: Number(row.tokens_out ?? 0),
    ok: Boolean(row.ok),
    errorMessage: row.error_message ? String(row.error_message) : null,
    validation,
    inputSummary: row.input_summary ? String(row.input_summary) : null,
    outputPreview: row.output_preview ? String(row.output_preview) : null,
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

/**
 * Idempotently seeds all 14 managed prompts + active v1 versions + 4 generation configs.
 * Safe to invoke repeatedly across concurrent requests.
 */
export async function ensureSeeded(): Promise<boolean> {
  try {
    await tx(async (db) => {
      await db.query(`select pg_advisory_xact_lock(727275)`);

      const existing = (
        await db.query<{ slug: string; active_version_id: string | null }>(
          `select slug, active_version_id from ai_prompts`,
        )
      ).rows;
      const have = new Map(existing.map((r) => [r.slug, r.active_version_id]));

      for (const def of PROMPT_DEFINITIONS) {
        if (!have.has(def.slug)) {
          const promptRow = (
            await db.query<{ id: string; active_version_id: string | null }>(
              `insert into ai_prompts (slug, name, category, description)
               values ($1, $2, $3, $4)
               on conflict (slug) do update set name = excluded.name
               returning id, active_version_id`,
              [def.slug, def.name, def.category, def.description],
            )
          ).rows[0];
          if (promptRow && !promptRow.active_version_id) {
            const ver = (
              await db.query<{ id: string }>(
                `insert into ai_prompt_versions
                   (prompt_id, version, content, status, temperature, max_output_tokens, change_note, created_by_name)
                 values ($1, 1, $2, 'active', $3, $4, 'Initial platform default prompt', 'Study2Earn System')
                 on conflict (prompt_id, version) do nothing
                 returning id`,
                [
                  promptRow.id,
                  def.defaultContent,
                  def.defaultTemperature,
                  def.defaultMaxOutputTokens,
                ],
              )
            ).rows[0];
            const activeId =
              ver?.id ??
              (
                await db.query<{ id: string }>(
                  `select id from ai_prompt_versions where prompt_id = $1 and version = 1`,
                  [promptRow.id],
                )
              ).rows[0]?.id;
            if (activeId) {
              await db.query(
                `update ai_prompts set active_version_id = $1, updated_at = now() where id = $2 and active_version_id is null`,
                [activeId, promptRow.id],
              );
            }
          }
        } else {
          // Upgrade untouched v1 platform defaults to v2 only when no v2+ version (including admin drafts) exists.
          const activeId = have.get(def.slug);
          if (activeId) {
            const cur = (
              await db.query<{
                prompt_id: string;
                version: number;
                content: string;
                change_note: string;
              }>(
                `select prompt_id, version, content, change_note from ai_prompt_versions where id = $1`,
                [activeId],
              )
            ).rows[0];
            if (
              cur &&
              cur.version === 1 &&
              cur.change_note === "Initial platform default prompt" &&
              cur.content !== def.defaultContent
            ) {
              const maxRow = (
                await db.query<{ max_v: number }>(
                  `select coalesce(max(version), 1)::int as max_v from ai_prompt_versions where prompt_id = $1`,
                  [cur.prompt_id],
                )
              ).rows[0];
              if (Number(maxRow?.max_v ?? 1) === 1) {
                const v2 = (
                  await db.query<{ id: string }>(
                    `insert into ai_prompt_versions
                       (prompt_id, version, content, status, temperature, max_output_tokens, change_note, created_by_name)
                     values ($1, 2, $2, 'active', $3, $4, 'Study2Earn v2 prompt upgrade', 'Study2Earn System')
                     on conflict (prompt_id, version) do nothing
                     returning id`,
                    [
                      cur.prompt_id,
                      def.defaultContent,
                      def.defaultTemperature,
                      def.defaultMaxOutputTokens,
                    ],
                  )
                ).rows[0];
                if (v2?.id) {
                  await db.query(
                    `update ai_prompt_versions set status = 'archived' where prompt_id = $1 and id <> $2 and status = 'active'`,
                    [cur.prompt_id, v2.id],
                  );
                  await db.query(
                    `update ai_prompts set active_version_id = $1, updated_at = now() where id = $2`,
                    [v2.id, cur.prompt_id],
                  );
                }
              }
            }
          }
        }
      }

      const existingCfgs = (
        await db.query<{ feature: string }>(`select feature from ai_generation_configs`)
      ).rows;
      const haveCfgs = new Set(existingCfgs.map((r) => r.feature));
      const defaults: Array<[GenerationFeatureKey, unknown]> = [
        ["notes", DEFAULT_SMART_NOTES_CONFIG],
        ["flashcards", DEFAULT_FLASHCARDS_CONFIG],
        ["exam", DEFAULT_EXAM_QUIZ_CONFIG],
        ["shared", DEFAULT_SHARED_PIPELINE_CONFIG],
      ];
      for (const [feature, cfg] of defaults) {
        if (!haveCfgs.has(feature)) {
          await db.query(
            `insert into ai_generation_configs (feature, config_json)
             values ($1, $2::jsonb)
             on conflict (feature) do nothing`,
            [feature, JSON.stringify(cfg)],
          );
        }
      }
    });
    return true;
  } catch (err) {
    if (isMissingTableErr(err)) return false;
    throw err;
  }
}

function defaultResolved(
  slug: PromptSlug,
  vars?: Partial<Record<TemplateVariableKey, string | number | undefined>>,
): ResolvedPrompt {
  const def = getPromptDefinition(slug) ?? PROMPT_DEFINITIONS[0];
  let rendered = def.defaultContent;
  if (vars) {
    const out = renderPromptTemplate(def.defaultContent, vars);
    if (out.unresolved.length) {
      throw new ApiError(
        400,
        "unresolved_variables",
        `Unresolved template variables in ${slug}: ${out.unresolved.join(", ")}`,
      );
    }
    rendered = out.rendered;
  }
  return {
    slug,
    versionId: null,
    version: 0,
    content: def.defaultContent,
    rendered,
    provider: null,
    model: null,
    temperature: def.defaultTemperature,
    maxOutputTokens: def.defaultMaxOutputTokens,
    fromDb: false,
  };
}

/**
 * Runtime resolver used by backend generation (`genNotes`, `genCards`, `genExam`, `verifyExam`, AI Tutor).
 * Validates that zero `{{variables}}` remain unresolved when `vars` are supplied.
 */
export async function resolveActivePrompt(
  slug: PromptSlug,
  vars?: Partial<Record<TemplateVariableKey, string | number | undefined>>,
): Promise<ResolvedPrompt> {
  const hit = promptCacheMap().get(slug);
  let base: ResolvedPrompt;
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    base = hit.value;
  } else {
    try {
      const row = await withFastDbTimeout(
        q1<{
          version_id: string | null;
          version: number | null;
          content: string | null;
          provider: string | null;
          model: string | null;
          temperature: number | null;
          max_output_tokens: number | null;
        }>(
          `select v.id as version_id, v.version, v.content, v.provider, v.model,
                v.temperature, v.max_output_tokens
           from ai_prompts p
           left join ai_prompt_versions v on v.id = p.active_version_id
          where p.slug = $1`,
          [slug],
        ),
        null,
      );
      if (row && row.content) {
        base = {
          slug,
          versionId: row.version_id,
          version: Number(row.version ?? 1),
          content: row.content,
          rendered: row.content,
          provider: row.provider,
          model: row.model,
          temperature: Number(row.temperature ?? 0.3),
          maxOutputTokens: Number(row.max_output_tokens ?? 4096),
          fromDb: true,
        };
      } else {
        base = defaultResolved(slug);
      }
      promptCacheMap().set(slug, { value: base, at: Date.now() });
    } catch (err) {
      if (isMissingTableErr(err)) return defaultResolved(slug, vars);
      return defaultResolved(slug, vars);
    }
  }

  if (!vars) return base;
  const out = renderPromptTemplate(base.content, vars);
  if (out.unresolved.length) {
    throw new ApiError(
      400,
      "unresolved_variables",
      `Blocked execution: unresolved variables in active prompt "${slug}" (v${base.version}): ${out.unresolved.map((v) => `{{${v}}}`).join(", ")}`,
    );
  }
  return { ...base, rendered: out.rendered };
}

function mergeConfig<T extends Record<string, unknown>>(defaults: T, raw: unknown): T {
  if (!raw || typeof raw !== "object") return { ...defaults };
  return { ...defaults, ...(raw as Partial<T>) };
}

/** Runtime resolver returning all 4 independent generation configs (cached 10s). */
export async function resolveFeatureConfigs(): Promise<AllGenerationConfigs> {
  const hit = cacheHost.__s2eGenConfigCache;
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  try {
    const rows = await withFastDbTimeout(
      q<{ feature: GenerationFeatureKey; config_json: unknown }>(
        `select feature, config_json from ai_generation_configs`,
      ),
      [],
    );
    if (!rows.length) return DEFAULT_GENERATION_CONFIGS;
    const byFeature = new Map(rows.map((r) => [r.feature, r.config_json]));
    const rawNotes = (byFeature.get("notes") ?? {}) as Partial<SmartNotesConfig>;
    const merged: AllGenerationConfigs = {
      notes: {
        ...mergeConfig(DEFAULT_SMART_NOTES_CONFIG, rawNotes),
        sections: {
          ...DEFAULT_SMART_NOTES_CONFIG.sections,
          ...(rawNotes.sections ?? {}),
        },
      },
      flashcards: mergeConfig(DEFAULT_FLASHCARDS_CONFIG, byFeature.get("flashcards")),
      exam: mergeConfig(DEFAULT_EXAM_QUIZ_CONFIG, byFeature.get("exam")),
      shared: mergeConfig(DEFAULT_SHARED_PIPELINE_CONFIG, byFeature.get("shared")),
    };
    cacheHost.__s2eGenConfigCache = { value: merged, at: Date.now() };
    return merged;
  } catch (err) {
    if (isMissingTableErr(err)) return DEFAULT_GENERATION_CONFIGS;
    return DEFAULT_GENERATION_CONFIGS;
  }
}

export type GenerationMetricInput = {
  userId?: string | null;
  feature: string;
  promptSlug: PromptSlug | string;
  promptVersion?: number;
  provider?: string;
  model?: string;
  ok: boolean;
  latencyMs: number;
  tokensIn?: number;
  tokensOut?: number;
  itemsGenerated?: number;
  itemsVerified?: number;
  itemsFlagged?: number;
  duplicatesRemoved?: number;
  regeneratedCount?: number;
  sourceChars?: number;
  errorMessage?: string | null;
};

/** Persists a real telemetry row into `ai_generation_metrics`. Never throws to break user flows. */
export async function recordGenerationMetric(m: GenerationMetricInput): Promise<void> {
  try {
    await run(
      `insert into ai_generation_metrics
         (user_id, feature, prompt_slug, prompt_version, provider, model, ok,
          latency_ms, tokens_in, tokens_out, items_generated, items_verified,
          items_flagged, duplicates_removed, regenerated_count, source_chars, error_message)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        m.userId ?? null,
        m.feature,
        m.promptSlug,
        Math.max(0, Math.round(m.promptVersion ?? 0)),
        (m.provider ?? "").slice(0, 80),
        (m.model ?? "").slice(0, 120),
        m.ok,
        Math.max(0, Math.round(m.latencyMs)),
        Math.max(0, Math.round(m.tokensIn ?? 0)),
        Math.max(0, Math.round(m.tokensOut ?? 0)),
        Math.max(0, Math.round(m.itemsGenerated ?? 0)),
        Math.max(0, Math.round(m.itemsVerified ?? 0)),
        Math.max(0, Math.round(m.itemsFlagged ?? 0)),
        Math.max(0, Math.round(m.duplicatesRemoved ?? 0)),
        Math.max(0, Math.round(m.regeneratedCount ?? 0)),
        Math.max(0, Math.round(m.sourceChars ?? 0)),
        m.errorMessage ? m.errorMessage.slice(0, 500) : null,
      ],
    );
  } catch (err) {
    if (!isMissingTableErr(err)) {
      console.error("[ai-metrics] record failed:", (err as Error).message);
    }
  }
}

// ── Admin Endpoints ──────────────────────────────────────────────────────────

function requireValidSlug(slug: string): PromptSlug {
  if (!(PROMPT_SLUGS as readonly string[]).includes(slug)) {
    throw new ApiError(400, "invalid_prompt_slug", `Unknown prompt category: ${slug}`);
  }
  return slug as PromptSlug;
}

export async function listPrompts(
  ctx: Ctx,
): Promise<{ migrationReady: boolean; prompts: PromptSummaryDTO[] }> {
  requirePerm(ctx, "academics.manage");
  const seeded = await ensureSeeded();
  if (!seeded) {
    return {
      migrationReady: false,
      prompts: PROMPT_DEFINITIONS.map((def) => ({
        id: def.slug,
        slug: def.slug,
        name: def.name,
        category: def.category,
        description: def.description,
        requiredVars: [...def.requiredVars],
        activeVersionId: null,
        activeVersion: 0,
        activeStatus: "default",
        activeProvider: null,
        activeModel: null,
        activeTemperature: def.defaultTemperature,
        activeMaxOutputTokens: def.defaultMaxOutputTokens,
        draftCount: 0,
        latestDraftVersion: null,
        versionCount: 0,
        testRunCount: 0,
        lastTestedAt: null,
        updatedAt: new Date(0).toISOString(),
      })),
    };
  }

  const rows = await q<Record<string, unknown>>(
    `select p.id, p.slug, p.name, p.category, p.description, p.active_version_id, p.updated_at,
            av.version as active_version, av.provider as active_provider, av.model as active_model,
            av.temperature as active_temperature, av.max_output_tokens as active_max_tokens,
            (select count(*)::int from ai_prompt_versions v where v.prompt_id = p.id) as version_count,
            (select count(*)::int from ai_prompt_versions v where v.prompt_id = p.id and v.status = 'draft') as draft_count,
            (select max(v.version)::int from ai_prompt_versions v where v.prompt_id = p.id and v.status = 'draft') as latest_draft_version,
            (select max(v.last_tested_at) from ai_prompt_versions v where v.prompt_id = p.id) as last_tested_at,
            (select count(*)::int from ai_prompt_test_runs t where t.prompt_slug = p.slug) as test_run_count
       from ai_prompts p
       left join ai_prompt_versions av on av.id = p.active_version_id`,
  );

  const bySlug = new Map(rows.map((r) => [String(r.slug), r]));
  const prompts: PromptSummaryDTO[] = PROMPT_DEFINITIONS.map((def) => {
    const r = bySlug.get(def.slug);
    return {
      id: r ? String(r.id) : def.slug,
      slug: def.slug,
      name: def.name,
      category: def.category,
      description: def.description,
      requiredVars: [...def.requiredVars],
      activeVersionId: r?.active_version_id ? String(r.active_version_id) : null,
      activeVersion: Number(r?.active_version ?? 1),
      activeStatus: r?.active_version_id ? "active" : "default",
      activeProvider: r?.active_provider ? String(r.active_provider) : null,
      activeModel: r?.active_model ? String(r.active_model) : null,
      activeTemperature: Number(r?.active_temperature ?? def.defaultTemperature),
      activeMaxOutputTokens: Number(r?.active_max_tokens ?? def.defaultMaxOutputTokens),
      draftCount: Number(r?.draft_count ?? 0),
      latestDraftVersion:
        r?.latest_draft_version === null || r?.latest_draft_version === undefined
          ? null
          : Number(r.latest_draft_version),
      versionCount: Number(r?.version_count ?? 0),
      testRunCount: Number(r?.test_run_count ?? 0),
      lastTestedAt: iso(r?.last_tested_at),
      updatedAt: iso(r?.updated_at) ?? new Date(0).toISOString(),
    };
  });

  return { migrationReady: true, prompts };
}

export async function getPromptDetail(ctx: Ctx, slugInput: string) {
  requirePerm(ctx, "academics.manage");
  const slug = requireValidSlug(slugInput);
  const def = getPromptDefinition(slug)!;
  const seeded = await ensureSeeded();
  if (!seeded) {
    return {
      migrationReady: false,
      prompt: {
        id: slug,
        slug,
        name: def.name,
        category: def.category,
        description: def.description,
        requiredVars: [...def.requiredVars],
        activeVersionId: null,
        updatedAt: new Date(0).toISOString(),
      },
      versions: [
        {
          id: `default-${slug}`,
          promptId: slug,
          version: 1,
          content: def.defaultContent,
          status: "active" as const,
          provider: null,
          model: null,
          temperature: def.defaultTemperature,
          maxOutputTokens: def.defaultMaxOutputTokens,
          changeNote: "Built-in fallback default (run migration 021 to persist edits)",
          lastTestedAt: null,
          createdBy: null,
          createdByName: "Study2Earn System",
          createdAt: new Date(0).toISOString(),
        },
      ],
      testRuns: [] as PromptTestRunDTO[],
    };
  }

  const promptRow = await q1<Record<string, unknown>>(
    `select id, slug, name, category, description, active_version_id, updated_at
       from ai_prompts where slug = $1`,
    [slug],
  );
  if (!promptRow) throw new ApiError(404, "not_found", `Prompt not found: ${slug}`);

  const versionRows = await q<Record<string, unknown>>(
    `select * from ai_prompt_versions where prompt_id = $1 order by version desc`,
    [promptRow.id],
  );
  const runRows = await q<Record<string, unknown>>(
    `select * from ai_prompt_test_runs where prompt_slug = $1 order by created_at desc limit 20`,
    [slug],
  );

  return {
    migrationReady: true,
    prompt: {
      id: String(promptRow.id),
      slug,
      name: String(promptRow.name),
      category: String(promptRow.category),
      description: String(promptRow.description ?? ""),
      requiredVars: [...def.requiredVars],
      activeVersionId: promptRow.active_version_id ? String(promptRow.active_version_id) : null,
      updatedAt: iso(promptRow.updated_at) ?? new Date().toISOString(),
    },
    versions: versionRows.map(mapVersion),
    testRuns: runRows.map(mapTestRun),
  };
}

export async function savePromptDraft(
  ctx: Ctx,
  input: {
    slug: string;
    content: string;
    provider?: string | null;
    model?: string | null;
    temperature?: number;
    maxOutputTokens?: number;
    changeNote?: string;
  },
) {
  const actor = requirePerm(ctx, "academics.manage");
  const slug = requireValidSlug(input.slug);
  const seeded = await ensureSeeded();
  if (!seeded) {
    throw new ApiError(
      503,
      "migration_pending",
      "Database migration 021_ai_prompt_management must be applied before saving prompt versions.",
    );
  }
  const content = input.content.trim();
  if (content.length < 20) {
    throw new ApiError(400, "prompt_too_short", "Prompt content must be at least 20 characters.");
  }
  const temperature = Math.max(0, Math.min(2, Number(input.temperature ?? 0.3)));
  const maxOutputTokens = Math.max(
    64,
    Math.min(32768, Math.round(Number(input.maxOutputTokens ?? 4096))),
  );
  const validation = validatePromptVariables(content, slug);

  const created = await tx(async (db) => {
    const promptRow = (
      await db.query<{ id: string }>(`select id from ai_prompts where slug = $1`, [slug])
    ).rows[0];
    if (!promptRow) throw new ApiError(404, "not_found", `Prompt not found: ${slug}`);

    const maxRow = (
      await db.query<{ max_v: number }>(
        `select coalesce(max(version), 0)::int as max_v from ai_prompt_versions where prompt_id = $1`,
        [promptRow.id],
      )
    ).rows[0];
    const nextVersion = Number(maxRow?.max_v ?? 0) + 1;

    const inserted = (
      await db.query<Record<string, unknown>>(
        `insert into ai_prompt_versions
           (prompt_id, version, content, status, provider, model, temperature, max_output_tokens, change_note, created_by, created_by_name)
         values ($1, $2, $3, 'draft', $4, $5, $6, $7, $8, $9, $10)
         returning *`,
        [
          promptRow.id,
          nextVersion,
          content,
          input.provider?.trim() || null,
          input.model?.trim() || null,
          temperature,
          maxOutputTokens,
          (input.changeNote ?? "").trim().slice(0, 300),
          actor.id,
          actor.name,
        ],
      )
    ).rows[0];

    await db.query(`update ai_prompts set updated_at = now() where id = $1`, [promptRow.id]);
    return mapVersion(inserted);
  });

  await audit(
    ctx,
    "ai_prompt.draft_saved",
    { type: "ai_prompt", id: created.id },
    `Saved draft v${created.version} for ${slug}`,
    { slug, version: created.version, missingRequired: validation.missingRequired },
  );

  return { version: created, validation };
}

async function syncAiTutorPolicyIfNeeded(ctx: Ctx, slug: PromptSlug, content: string) {
  if (slug !== "ai_tutor" || !ctx.user) return;
  try {
    const { saveAiStudyPolicy } = await import("./ai-study.server");
    await saveAiStudyPolicy(ctx, ctx.user, { systemPrompt: content.slice(0, 4000) });
  } catch (err) {
    console.error("[ai-prompts] failed syncing ai_tutor policy:", (err as Error).message);
  }
}

export async function publishPromptVersion(ctx: Ctx, input: { slug: string; versionId: string }) {
  requirePerm(ctx, "academics.manage");
  const slug = requireValidSlug(input.slug);
  const seeded = await ensureSeeded();
  if (!seeded) {
    throw new ApiError(503, "migration_pending", "Migration 021 must be applied first.");
  }

  const published = await tx(async (db) => {
    const promptRow = (
      await db.query<{ id: string }>(`select id from ai_prompts where slug = $1`, [slug])
    ).rows[0];
    if (!promptRow) throw new ApiError(404, "not_found", `Prompt not found: ${slug}`);

    const target = (
      await db.query<Record<string, unknown>>(
        `select * from ai_prompt_versions where id = $1 and prompt_id = $2`,
        [input.versionId, promptRow.id],
      )
    ).rows[0];
    if (!target) throw new ApiError(404, "not_found", "Prompt version not found.");

    const validation = validatePromptVariables(String(target.content), slug);
    if (validation.missingRequired.length > 0) {
      throw new ApiError(
        400,
        "missing_required_variables",
        `Cannot publish: missing required variables: ${validation.missingRequired.map((v) => `{{${v}}}`).join(", ")}`,
      );
    }
    if (validation.unknownVars.length > 0) {
      throw new ApiError(
        400,
        "unknown_variables",
        `Cannot publish: unknown template variables: ${validation.unknownVars.map((v) => `{{${v}}}`).join(", ")}`,
      );
    }

    await db.query(
      `update ai_prompt_versions set status = 'archived' where prompt_id = $1 and status = 'active' and id <> $2`,
      [promptRow.id, input.versionId],
    );
    const updated = (
      await db.query<Record<string, unknown>>(
        `update ai_prompt_versions set status = 'active' where id = $1 returning *`,
        [input.versionId],
      )
    ).rows[0];
    await db.query(
      `update ai_prompts set active_version_id = $1, updated_at = now() where id = $2`,
      [input.versionId, promptRow.id],
    );
    return mapVersion(updated);
  });

  clearPromptCaches(slug);
  await syncAiTutorPolicyIfNeeded(ctx, slug, published.content);
  await audit(
    ctx,
    "ai_prompt.published",
    { type: "ai_prompt", id: published.id },
    `Published v${published.version} as active prompt for ${slug}`,
    { slug, version: published.version },
  );
  return { version: published };
}

export async function rollbackPrompt(
  ctx: Ctx,
  input: { slug: string; targetVersionId: string; reason?: string },
) {
  requirePerm(ctx, "academics.manage");
  const slug = requireValidSlug(input.slug);
  const seeded = await ensureSeeded();
  if (!seeded) {
    throw new ApiError(503, "migration_pending", "Migration 021 must be applied first.");
  }

  const rolled = await tx(async (db) => {
    const promptRow = (
      await db.query<{ id: string; active_version_id: string | null }>(
        `select id, active_version_id from ai_prompts where slug = $1`,
        [slug],
      )
    ).rows[0];
    if (!promptRow) throw new ApiError(404, "not_found", `Prompt not found: ${slug}`);

    const target = (
      await db.query<Record<string, unknown>>(
        `select * from ai_prompt_versions where id = $1 and prompt_id = $2`,
        [input.targetVersionId, promptRow.id],
      )
    ).rows[0];
    if (!target) throw new ApiError(404, "not_found", "Target version not found.");

    const validation = validatePromptVariables(String(target.content), slug);
    if (validation.missingRequired.length > 0 || validation.unknownVars.length > 0) {
      throw new ApiError(
        400,
        "invalid_prompt_variables",
        "Target version contains invalid or missing required template variables.",
      );
    }

    await db.query(
      `update ai_prompt_versions set status = 'archived' where prompt_id = $1 and status = 'active' and id <> $2`,
      [promptRow.id, input.targetVersionId],
    );
    const reactivated = (
      await db.query<Record<string, unknown>>(
        `update ai_prompt_versions set status = 'active' where id = $1 returning *`,
        [input.targetVersionId],
      )
    ).rows[0];
    await db.query(
      `update ai_prompts set active_version_id = $1, updated_at = now() where id = $2`,
      [input.targetVersionId, promptRow.id],
    );
    return {
      previousVersionId: promptRow.active_version_id,
      version: mapVersion(reactivated),
    };
  });

  clearPromptCaches(slug);
  await syncAiTutorPolicyIfNeeded(ctx, slug, rolled.version.content);
  await audit(
    ctx,
    "ai_prompt.rolled_back",
    { type: "ai_prompt", id: rolled.version.id },
    `Rolled back ${slug} to v${rolled.version.version}${input.reason ? `: ${input.reason}` : ""}`,
    { slug, version: rolled.version.version, previousVersionId: rolled.previousVersionId },
  );
  return { version: rolled.version };
}

export async function duplicatePromptVersion(
  ctx: Ctx,
  input: { slug: string; versionId: string; changeNote?: string },
) {
  const actor = requirePerm(ctx, "academics.manage");
  const slug = requireValidSlug(input.slug);
  const seeded = await ensureSeeded();
  if (!seeded) {
    throw new ApiError(503, "migration_pending", "Migration 021 must be applied first.");
  }

  const copy = await tx(async (db) => {
    const promptRow = (
      await db.query<{ id: string }>(`select id from ai_prompts where slug = $1`, [slug])
    ).rows[0];
    if (!promptRow) throw new ApiError(404, "not_found", `Prompt not found: ${slug}`);

    const src = (
      await db.query<Record<string, unknown>>(
        `select * from ai_prompt_versions where id = $1 and prompt_id = $2`,
        [input.versionId, promptRow.id],
      )
    ).rows[0];
    if (!src) throw new ApiError(404, "not_found", "Source version not found.");

    const maxRow = (
      await db.query<{ max_v: number }>(
        `select coalesce(max(version), 0)::int as max_v from ai_prompt_versions where prompt_id = $1`,
        [promptRow.id],
      )
    ).rows[0];
    const nextVersion = Number(maxRow?.max_v ?? 0) + 1;

    const inserted = (
      await db.query<Record<string, unknown>>(
        `insert into ai_prompt_versions
           (prompt_id, version, content, status, provider, model, temperature, max_output_tokens, change_note, created_by, created_by_name)
         values ($1, $2, $3, 'draft', $4, $5, $6, $7, $8, $9, $10)
         returning *`,
        [
          promptRow.id,
          nextVersion,
          src.content,
          src.provider,
          src.model,
          src.temperature,
          src.max_output_tokens,
          input.changeNote?.trim() || `Duplicated from v${src.version}`,
          actor.id,
          actor.name,
        ],
      )
    ).rows[0];
    return mapVersion(inserted);
  });

  await audit(
    ctx,
    "ai_prompt.duplicated",
    { type: "ai_prompt", id: copy.id },
    `Duplicated ${slug} into draft v${copy.version}`,
    { slug, sourceVersionId: input.versionId, version: copy.version },
  );
  return { version: copy };
}

function sumEquals100(values: number[], label: string) {
  const total = values.reduce((acc, v) => acc + Math.round(Number(v) || 0), 0);
  if (total !== 100) {
    throw new ApiError(
      400,
      "invalid_distribution",
      `${label} percentages must total exactly 100% (currently ${total}%).`,
    );
  }
}

export async function getGenerationConfigs(ctx: Ctx) {
  requirePerm(ctx, "academics.manage");
  const seeded = await ensureSeeded();
  if (!seeded) {
    return { migrationReady: false, configs: DEFAULT_GENERATION_CONFIGS };
  }
  const configs = await resolveFeatureConfigs();
  return { migrationReady: true, configs };
}

export async function saveGenerationConfig(
  ctx: Ctx,
  input: { feature: GenerationFeatureKey; config: Record<string, unknown> },
) {
  const actor = requirePerm(ctx, "academics.manage");
  const seeded = await ensureSeeded();
  if (!seeded) {
    throw new ApiError(
      503,
      "migration_pending",
      "Migration 021_ai_prompt_management must be applied before saving generation configs.",
    );
  }

  let validated: SmartNotesConfig | FlashcardsConfig | ExamQuizConfig | SharedPipelineConfig;
  if (input.feature === "notes") {
    const raw = input.config as Partial<SmartNotesConfig>;
    validated = {
      ...DEFAULT_SMART_NOTES_CONFIG,
      ...raw,
      detailLevel: Math.max(1, Math.min(5, Math.round(Number(raw.detailLevel ?? 4)))),
      examplesPerTopic: Math.max(0, Math.min(10, Math.round(Number(raw.examplesPerTopic ?? 2)))),
      sections: {
        ...DEFAULT_SMART_NOTES_CONFIG.sections,
        ...(raw.sections ?? {}),
      },
    };
  } else if (input.feature === "flashcards") {
    const raw = input.config as Partial<FlashcardsConfig>;
    const minCards = Math.max(1, Math.min(100, Math.round(Number(raw.minCards ?? 8))));
    const maxCards = Math.max(minCards, Math.min(200, Math.round(Number(raw.maxCards ?? 60))));
    const defaultPerChapter = Math.round(Number(raw.defaultPerChapter ?? 32));
    if (defaultPerChapter < minCards || defaultPerChapter > maxCards) {
      throw new ApiError(
        400,
        "invalid_card_count",
        `Default cards per chapter (${defaultPerChapter}) must be between min (${minCards}) and max (${maxCards}).`,
      );
    }
    const cog = raw.cognitiveDist ?? DEFAULT_FLASHCARDS_CONFIG.cognitiveDist;
    sumEquals100(
      [cog.foundational, cog.conceptual, cog.application],
      "Flashcard cognitive distribution",
    );
    const diff = raw.difficultyDist ?? DEFAULT_FLASHCARDS_CONFIG.difficultyDist;
    sumEquals100([diff.easy, diff.medium, diff.hard], "Flashcard difficulty distribution");
    const validTypes = Array.isArray(raw.enabledTypes)
      ? raw.enabledTypes.filter((t) => (FLASHCARD_TYPES as readonly string[]).includes(t))
      : DEFAULT_FLASHCARDS_CONFIG.enabledTypes;
    if (validTypes.length === 0) {
      throw new ApiError(400, "invalid_card_types", "Enable at least one flashcard type.");
    }
    validated = {
      ...DEFAULT_FLASHCARDS_CONFIG,
      ...raw,
      defaultPerChapter,
      minCards,
      maxCards,
      enabledTypes: validTypes,
      cognitiveDist: {
        foundational: Math.round(cog.foundational),
        conceptual: Math.round(cog.conceptual),
        application: Math.round(cog.application),
      },
      difficultyDist: {
        easy: Math.round(diff.easy),
        medium: Math.round(diff.medium),
        hard: Math.round(diff.hard),
      },
    };
  } else if (input.feature === "exam") {
    const raw = input.config as Partial<ExamQuizConfig>;
    const diff = raw.difficultyDist ?? DEFAULT_EXAM_QUIZ_CONFIG.difficultyDist;
    sumEquals100(
      [diff.easy, diff.medium, diff.hard, diff.expert],
      "Exam quiz difficulty distribution",
    );
    const validTypes = Array.isArray(raw.enabledTypes)
      ? raw.enabledTypes.filter((t) => (EXAM_QUESTION_TYPES as readonly string[]).includes(t))
      : DEFAULT_EXAM_QUIZ_CONFIG.enabledTypes;
    if (validTypes.length === 0) {
      throw new ApiError(400, "invalid_question_types", "Enable at least one question type.");
    }
    validated = {
      ...DEFAULT_EXAM_QUIZ_CONFIG,
      ...raw,
      perChapter: Math.max(1, Math.min(100, Math.round(Number(raw.perChapter ?? 12)))),
      perCourse: Math.max(1, Math.min(300, Math.round(Number(raw.perCourse ?? 40)))),
      perDocument: Math.max(1, Math.min(200, Math.round(Number(raw.perDocument ?? 30)))),
      answerChoices: Math.max(2, Math.min(6, Math.round(Number(raw.answerChoices ?? 4)))),
      marksPerQuestion: Math.max(0.5, Math.min(20, Number(raw.marksPerQuestion ?? 1))),
      secondsPerQuestion: Math.max(
        15,
        Math.min(600, Math.round(Number(raw.secondsPerQuestion ?? 75))),
      ),
      enabledTypes: raw.strictMcqCompatibility ? ["mcq"] : validTypes,
      difficultyDist: {
        easy: Math.round(diff.easy),
        medium: Math.round(diff.medium),
        hard: Math.round(diff.hard),
        expert: Math.round(diff.expert),
      },
    };
  } else {
    const raw = input.config as Partial<SharedPipelineConfig>;
    validated = {
      ...DEFAULT_SHARED_PIPELINE_CONFIG,
      ...raw,
      maxSourceCharsPerChunk: Math.max(
        2000,
        Math.min(20000, Math.round(Number(raw.maxSourceCharsPerChunk ?? 9000))),
      ),
      requestTimeoutMs: Math.max(
        10_000,
        Math.min(120_000, Math.round(Number(raw.requestTimeoutMs ?? 40_000))),
      ),
      maxRetries: Math.max(0, Math.min(5, Math.round(Number(raw.maxRetries ?? 2)))),
      maxOutputTokens: Math.max(
        512,
        Math.min(32768, Math.round(Number(raw.maxOutputTokens ?? 6144))),
      ),
    };
  }

  await run(
    `insert into ai_generation_configs (feature, config_json, updated_by, updated_at)
     values ($1, $2::jsonb, $3, now())
     on conflict (feature) do update
       set config_json = excluded.config_json,
           updated_by = excluded.updated_by,
           updated_at = now()`,
    [input.feature, JSON.stringify(validated), actor.id],
  );
  cacheHost.__s2eGenConfigCache = undefined;

  await audit(
    ctx,
    "ai_generation_config.updated",
    { type: "ai_generation_config", id: input.feature },
    `Updated ${input.feature} generation configuration`,
    { feature: input.feature },
  );

  return { feature: input.feature, config: validated };
}

export async function listPromptTestRuns(ctx: Ctx, slug?: string, limit = 25) {
  requirePerm(ctx, "academics.manage");
  try {
    const cap = Math.max(1, Math.min(100, Math.round(limit)));
    const rows = slug
      ? await q<Record<string, unknown>>(
          `select * from ai_prompt_test_runs where prompt_slug = $1 order by created_at desc limit $2`,
          [requireValidSlug(slug), cap],
        )
      : await q<Record<string, unknown>>(
          `select * from ai_prompt_test_runs order by created_at desc limit $1`,
          [cap],
        );
    return { runs: rows.map(mapTestRun) };
  } catch (err) {
    if (isMissingTableErr(err)) return { runs: [] as PromptTestRunDTO[] };
    throw err;
  }
}

export async function runPromptSandboxTest(
  ctx: Ctx,
  input: {
    slug: string;
    versionId?: string | null;
    overrideContent?: string;
    variables: Partial<Record<TemplateVariableKey, string | number>>;
    provider?: string;
    model?: string;
    temperature?: number;
    maxOutputTokens?: number;
  },
) {
  const actor = requirePerm(ctx, "academics.manage");
  const slug = requireValidSlug(input.slug);
  const def = getPromptDefinition(slug)!;

  let promptId: string | null = null;
  let versionId: string | null = null;
  let versionNum: number | null = null;
  let content = input.overrideContent?.trim() || "";
  let temp = input.temperature ?? def.defaultTemperature;
  let maxTokens = input.maxOutputTokens ?? def.defaultMaxOutputTokens;
  let preferredProvider = input.provider?.trim() || undefined;
  let preferredModel = input.model?.trim() || undefined;

  const seeded = await ensureSeeded().catch(() => false);
  if (seeded) {
    const pRow = await q1<{ id: string; active_version_id: string | null }>(
      `select id, active_version_id from ai_prompts where slug = $1`,
      [slug],
    );
    if (pRow) promptId = pRow.id;
    const lookupId = input.versionId || pRow?.active_version_id;
    if (lookupId) {
      const vRow = await q1<Record<string, unknown>>(
        `select * from ai_prompt_versions where id = $1`,
        [lookupId],
      );
      if (vRow) {
        versionId = String(vRow.id);
        versionNum = Number(vRow.version);
        if (!content) content = String(vRow.content);
        if (input.temperature === undefined && vRow.temperature !== null) {
          temp = Number(vRow.temperature);
        }
        if (input.maxOutputTokens === undefined && vRow.max_output_tokens !== null) {
          maxTokens = Number(vRow.max_output_tokens);
        }
        if (!preferredProvider && vRow.provider) preferredProvider = String(vRow.provider);
        if (!preferredModel && vRow.model) preferredModel = String(vRow.model);
      }
    }
  }
  if (!content) content = def.defaultContent;

  // Validate variables — never send unresolved {{vars}} to an AI provider!
  const renderedOut = renderPromptTemplate(content, input.variables);
  if (renderedOut.unresolved.length > 0) {
    throw new ApiError(
      400,
      "unresolved_variables",
      `Unresolved template variables must be filled before testing: ${renderedOut.unresolved.map((v) => `{{${v}}}`).join(", ")}`,
    );
  }

  await loadAiSettings();
  const routes = await resolveAiRoutes({
    provider: preferredProvider,
    model: preferredModel,
  });
  const chosenRoutes = preferredProvider
    ? routes.filter((r) => r.provider === preferredProvider)
    : routes;
  const activeRoute = chosenRoutes[0] ?? routes[0];
  if (!activeRoute) {
    throw new ApiError(
      400,
      "no_ai_provider",
      "No active AI provider key configured on the server.",
    );
  }
  const modelToUse = preferredModel || activeRoute.model;
  const expectsJson =
    String(input.variables.output_format ?? "").toUpperCase() === "JSON" ||
    /respond (with only|strictly in) json/i.test(content);

  const t0 = Date.now();
  let ok = false;
  let errorMessage: string | null = null;
  let outputText = "";
  let tokensIn = 0;
  let tokensOut = 0;
  let validJson = false;
  let citationMatches: string[] = [];

  try {
    const reply = await callModel(activeRoute, modelToUse, renderedOut.rendered, {
      timeoutMs: 45_000,
      maxTokens: Math.max(256, Math.min(8192, maxTokens)),
      json: expectsJson,
      temperature: Math.max(0, Math.min(2, temp)),
      task: "prompt-test",
    });
    outputText = reply.text;
    tokensIn = reply.inTokens ?? Math.ceil(renderedOut.rendered.length / 4);
    tokensOut = reply.outTokens ?? Math.ceil(outputText.length / 4);
    ok = outputText.trim().length > 0;
    citationMatches = [...new Set(outputText.match(/\b(?:Slide|Page)\s+\d+\b/gi) ?? [])].slice(
      0,
      20,
    );
    if (expectsJson) {
      try {
        const cleaned = outputText
          .trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, "");
        JSON.parse(cleaned);
        validJson = true;
      } catch {
        validJson = false;
      }
    }
  } catch (err) {
    if (err instanceof AiCallError) {
      errorMessage = err.failure.message;
    } else {
      errorMessage = err instanceof Error ? err.message : "AI call failed.";
    }
  }

  const latencyMs = Date.now() - t0;
  const validation = {
    expectsJson,
    validJson: expectsJson ? validJson : null,
    varsResolved: extractVariables(content),
    citationCount: citationMatches.length,
    citations: citationMatches,
    outputChars: outputText.length,
  };
  const inputSummary = [
    input.variables.document_title,
    input.variables.chapter_title,
    input.variables.course_name,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 240);

  let savedRunId: string | null = null;
  if (seeded) {
    const inserted = await q1<{ id: string }>(
      `insert into ai_prompt_test_runs
         (prompt_id, prompt_version_id, prompt_slug, prompt_version, provider, model, temperature,
          latency_ms, tokens_in, tokens_out, ok, error_message, validation_json,
          input_summary, output_preview, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,$16)
       returning id`,
      [
        promptId,
        versionId,
        slug,
        versionNum,
        activeRoute.provider,
        modelToUse,
        temp,
        latencyMs,
        tokensIn,
        tokensOut,
        ok,
        errorMessage,
        JSON.stringify(validation),
        inputSummary || null,
        outputText.slice(0, 8000) || null,
        actor.id,
      ],
    );
    savedRunId = inserted?.id ?? null;
    if (versionId) {
      await run(`update ai_prompt_versions set last_tested_at = now() where id = $1`, [versionId]);
    }
  }

  return {
    id: savedRunId,
    slug,
    version: versionNum,
    provider: activeRoute.provider,
    model: modelToUse,
    temperature: temp,
    latencyMs,
    tokensIn,
    tokensOut,
    ok,
    errorMessage,
    validation,
    output: outputText,
    renderedPromptChars: renderedOut.rendered.length,
  };
}

/** Real SQL-aggregated AI Quality Control Dashboard — zero fabricated numbers. */
export async function getAiQualityDashboard(ctx: Ctx) {
  requirePerm(ctx, "academics.manage");
  const seeded = await ensureSeeded().catch(() => false);

  const safeCount = async (sql: string): Promise<number> => {
    try {
      const r = await q1<{ n: number }>(sql);
      return Number(r?.n ?? 0);
    } catch {
      return 0;
    }
  };

  const [documentsProcessed, studySetsTotal, totalJobs, completedJobs, failedJobs] =
    await Promise.all([
      safeCount(`select count(*)::int as n from ai_study_documents`),
      safeCount(`select count(*)::int as n from ai_study_sets`),
      safeCount(`select count(*)::int as n from ai_study_jobs`),
      safeCount(`select count(*)::int as n from ai_study_jobs where status = 'done'`),
      safeCount(`select count(*)::int as n from ai_study_jobs where status = 'failed'`),
    ]);

  const pct = (num: number, den: number): number | null =>
    den > 0 ? Math.round((num / den) * 1000) / 10 : null;

  const offlineSets = await listOfflineBuiltSets(50);

  if (!seeded) {
    return {
      migrationReady: false,
      offlineSets,
      overview: {
        documentsProcessed,
        studySetsTotal,
        totalJobs,
        completedJobs,
        failedJobs,
        totalCalls: 0,
        successfulCalls: 0,
        failedCalls: 0,
        needsReviewCount: 0,
        avgLatencyMs: null as number | null,
        avgTokensPerCall: null as number | null,
        avgSourceChars: null as number | null,
        notesGenerated: 0,
        flashcardsGenerated: 0,
        questionsGenerated: 0,
        itemsVerified: 0,
        itemsFlagged: 0,
        duplicatesRemoved: 0,
        regeneratedCount: 0,
        verificationPassRate: null as number | null,
        duplicateRate: null as number | null,
        regenerationRate: null as number | null,
        promptTestRuns: 0,
      },
      byProvider: [] as Array<{
        provider: string;
        calls: number;
        okCount: number;
        failedCount: number;
        successRate: number | null;
        avgLatencyMs: number;
        totalTokens: number;
      }>,
      byPromptVersion: [] as Array<{
        promptSlug: string;
        promptVersion: number;
        calls: number;
        okCount: number;
        successRate: number | null;
        avgLatencyMs: number;
        avgTokens: number;
        itemsGenerated: number;
        itemsVerified: number;
        itemsFlagged: number;
      }>,
      recentFailures: [] as Array<{
        id: string;
        promptSlug: string;
        provider: string;
        model: string;
        errorMessage: string;
        createdAt: string;
      }>,
    };
  }

  const agg = await q1<Record<string, unknown>>(
    `select
        count(*)::int as total_calls,
        count(*) filter (where ok)::int as successful_calls,
        count(*) filter (where not ok)::int as failed_calls,
        coalesce(round(avg(latency_ms)), 0)::int as avg_latency_ms,
        coalesce(round(avg(tokens_in + tokens_out)), 0)::int as avg_tokens,
        coalesce(round(avg(nullif(source_chars, 0))), 0)::int as avg_source_chars,
        coalesce(sum(items_generated) filter (where prompt_slug = 'smart_notes'), 0)::int as notes_generated,
        coalesce(sum(items_generated) filter (where prompt_slug = 'flashcards'), 0)::int as flashcards_generated,
        coalesce(sum(items_generated) filter (where prompt_slug = 'exam_mcq'), 0)::int as questions_generated,
        coalesce(sum(items_verified), 0)::int as items_verified,
        coalesce(sum(items_flagged), 0)::int as items_flagged,
        coalesce(sum(duplicates_removed), 0)::int as duplicates_removed,
        coalesce(sum(regenerated_count), 0)::int as regenerated_count
       from ai_generation_metrics`,
  );

  const testRunCount = await safeCount(`select count(*)::int as n from ai_prompt_test_runs`);

  const providerRows = await q<Record<string, unknown>>(
    `select provider,
            count(*)::int as calls,
            count(*) filter (where ok)::int as ok_count,
            count(*) filter (where not ok)::int as failed_count,
            coalesce(round(avg(latency_ms)), 0)::int as avg_latency_ms,
            coalesce(sum(tokens_in + tokens_out), 0)::int as total_tokens
       from ai_generation_metrics
       where provider <> ''
       group by provider
       order by calls desc`,
  );

  const versionRows = await q<Record<string, unknown>>(
    `select prompt_slug, prompt_version,
            count(*)::int as calls,
            count(*) filter (where ok)::int as ok_count,
            coalesce(round(avg(latency_ms)), 0)::int as avg_latency_ms,
            coalesce(round(avg(tokens_in + tokens_out)), 0)::int as avg_tokens,
            coalesce(sum(items_generated), 0)::int as items_generated,
            coalesce(sum(items_verified), 0)::int as items_verified,
            coalesce(sum(items_flagged), 0)::int as items_flagged
       from ai_generation_metrics
       group by prompt_slug, prompt_version
       order by prompt_slug asc, prompt_version desc`,
  );

  const failRows = await q<Record<string, unknown>>(
    `select id, prompt_slug, provider, model, coalesce(error_message, 'Unknown error') as error_message, created_at
       from ai_generation_metrics
       where not ok
       order by created_at desc
       limit 10`,
  );

  const totalCalls = Number(agg?.total_calls ?? 0);
  const notesGenerated = Number(agg?.notes_generated ?? 0);
  const flashcardsGenerated = Number(agg?.flashcards_generated ?? 0);
  const questionsGenerated = Number(agg?.questions_generated ?? 0);
  const totalGeneratedItems = notesGenerated + flashcardsGenerated + questionsGenerated;
  const itemsVerified = Number(agg?.items_verified ?? 0);
  const itemsFlagged = Number(agg?.items_flagged ?? 0);
  const duplicatesRemoved = Number(agg?.duplicates_removed ?? 0);
  const regeneratedCount = Number(agg?.regenerated_count ?? 0);

  return {
    migrationReady: true,
    offlineSets,
    overview: {
      documentsProcessed,
      studySetsTotal,
      totalJobs,
      completedJobs,
      failedJobs,
      totalCalls,
      successfulCalls: Number(agg?.successful_calls ?? 0),
      failedCalls: Number(agg?.failed_calls ?? 0),
      needsReviewCount: itemsFlagged,
      avgLatencyMs: totalCalls > 0 ? Number(agg?.avg_latency_ms ?? 0) : null,
      avgTokensPerCall: totalCalls > 0 ? Number(agg?.avg_tokens ?? 0) : null,
      avgSourceChars: Number(agg?.avg_source_chars ?? 0) > 0 ? Number(agg?.avg_source_chars) : null,
      notesGenerated,
      flashcardsGenerated,
      questionsGenerated,
      itemsVerified,
      itemsFlagged,
      duplicatesRemoved,
      regeneratedCount,
      verificationPassRate: pct(itemsVerified, itemsVerified + itemsFlagged),
      duplicateRate: pct(duplicatesRemoved, totalGeneratedItems + duplicatesRemoved),
      regenerationRate: pct(regeneratedCount, Math.max(totalCalls, totalGeneratedItems)),
      promptTestRuns: testRunCount,
    },
    byProvider: providerRows.map((r) => ({
      provider: String(r.provider),
      calls: Number(r.calls),
      okCount: Number(r.ok_count),
      failedCount: Number(r.failed_count),
      successRate: pct(Number(r.ok_count), Number(r.calls)),
      avgLatencyMs: Number(r.avg_latency_ms),
      totalTokens: Number(r.total_tokens),
    })),
    byPromptVersion: versionRows.map((r) => ({
      promptSlug: String(r.prompt_slug),
      promptVersion: Number(r.prompt_version),
      calls: Number(r.calls),
      okCount: Number(r.ok_count),
      successRate: pct(Number(r.ok_count), Number(r.calls)),
      avgLatencyMs: Number(r.avg_latency_ms),
      avgTokens: Number(r.avg_tokens),
      itemsGenerated: Number(r.items_generated),
      itemsVerified: Number(r.items_verified),
      itemsFlagged: Number(r.items_flagged),
    })),
    recentFailures: failRows.map((r) => ({
      id: String(r.id),
      promptSlug: String(r.prompt_slug),
      provider: String(r.provider),
      model: String(r.model),
      errorMessage: String(r.error_message),
      createdAt: iso(r.created_at) ?? new Date().toISOString(),
    })),
  };
}
