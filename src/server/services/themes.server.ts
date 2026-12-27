/**
 * Platform themes: what every visitor sees, and the studio operations that change it.
 * All writes are permission-checked here, recorded in the theme history and the audit log.
 */
import { ApiError } from "../../lib/platform/constants";
import { slugify } from "../../lib/platform/text";
import {
  BUILTIN_BY_SLUG,
  BUILTIN_THEMES,
  CLASSIC,
  CLASSIC_SLUG,
  DEFAULT_THEME_SLUG,
} from "../../lib/theme/builtin-themes";
import { diffConfig, fingerprint, mergeConfig } from "../../lib/theme/engine";
import { resolveTheme, validateRule } from "../../lib/theme/schedule";
import type {
  ActivationState,
  PublicTheme,
  ResolvedTheme,
  ScheduleRule,
  ThemeChoiceSettings,
  ThemeEvent,
  ThemeEventKind,
  ThemeOverrides,
  ThemeRecord,
  ThemeSchedule,
} from "../../lib/theme/types";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q, q1, run } from "../db/client.server";
import { audit } from "./audit.server";

const ACTIVE_KEY = "appearance.theme";
const EFFECTIVE_KEY = "appearance.effective";
const CHOICE_KEY = "appearance.choice";
const MAX_CUSTOM_THEMES = 40;
const MAX_SCHEDULES = 100;

// Cached for 60s per instance to avoid hammering Postgres on every page view. Writes clear it at
// once on this instance; other instances catch up within a minute.
const TTL_MS = 60_000;
type Snapshot = {
  themes: ThemeRecord[];
  activation: ActivationState;
  schedules: ThemeSchedule[];
  choice: ThemeChoiceSettings;
};
type G = typeof globalThis & {
  __s2eThemes?: { at: number; data: Promise<Snapshot> };
  /** The schedule state this instance last saw recorded, so most requests skip that query. */
  __s2eThemeSeen?: { key: string; at: number };
};
const g = globalThis as G;

export function clearThemeCache() {
  g.__s2eThemes = undefined;
  g.__s2eThemeSeen = undefined;
}

type CustomRow = {
  slug: string;
  builtin: boolean;
  source_slug: string | null;
  name: string | null;
  name_am: string | null;
  description: string | null;
  overrides: ThemeOverrides;
  enabled: boolean;
  updated_at: Date | string;
};

const iso = (v: Date | string) => new Date(v).toISOString();

async function loadThemes(): Promise<ThemeRecord[]> {
  const rows = await q<CustomRow>(
    `select slug, builtin, source_slug, name, name_am, description, overrides, enabled, updated_at from theme_custom`,
  );
  const bySlug = new Map(rows.map((r) => [r.slug, r]));

  const builtins: ThemeRecord[] = BUILTIN_THEMES.map((t) => {
    const row = bySlug.get(t.slug);
    const config = mergeConfig(t.config, row?.overrides);
    return {
      ...t,
      config,
      builtin: true,
      // Classic is the safety net and can never be switched off.
      enabled: t.slug === CLASSIC_SLUG ? true : (row?.enabled ?? true),
      customized: Object.keys(diffConfig(t.config, config)).length > 0,
      sourceSlug: null,
      updatedAt: row ? iso(row.updated_at) : null,
    };
  });

  const custom: ThemeRecord[] = rows
    .filter((r) => !r.builtin && !BUILTIN_BY_SLUG.has(r.slug))
    .map((r) => {
      const source = BUILTIN_BY_SLUG.get(r.source_slug ?? "") ?? CLASSIC;
      return {
        slug: r.slug,
        name: r.name ?? r.slug,
        nameAm: r.name_am ?? "",
        category: "custom" as const,
        description: r.description ?? "",
        suggestedRule: source.suggestedRule ?? null,
        config: mergeConfig(source.config, r.overrides),
        builtin: false,
        enabled: r.enabled,
        customized: false,
        sourceSlug: source.slug,
        updatedAt: iso(r.updated_at),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return [...builtins, ...custom];
}

async function readActivation(): Promise<ActivationState> {
  const row = await q1<{ value: Partial<ActivationState> }>(
    `select value from site_settings where key = $1`,
    [ACTIVE_KEY],
  );
  return {
    slug: typeof row?.value?.slug === "string" ? row.value.slug : DEFAULT_THEME_SLUG,
    activatedAt: row?.value?.activatedAt ?? null,
    activatedBy: row?.value?.activatedBy ?? null,
  };
}

async function readChoice(): Promise<ThemeChoiceSettings> {
  const row = await q1<{ value: Partial<ThemeChoiceSettings> }>(
    `select value from site_settings where key = $1`,
    [CHOICE_KEY],
  );
  const slugs = row?.value?.slugs;
  return {
    slugs: Array.isArray(slugs) ? slugs.filter((s) => typeof s === "string") : [],
    scheduleOverrides: row?.value?.scheduleOverrides !== false,
  };
}

type ScheduleRow = {
  id: string;
  theme_slug: string;
  title: string;
  rule: ScheduleRule;
  timezone: string;
  priority: number;
  enabled: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

async function loadSchedules(): Promise<ThemeSchedule[]> {
  const rows = await q<ScheduleRow>(
    `select id, theme_slug, title, rule, timezone, priority, enabled, created_at, updated_at
       from theme_schedules order by priority desc, created_at`,
  );
  return rows.map((r) => ({
    id: r.id,
    themeSlug: r.theme_slug,
    title: r.title,
    rule: r.rule,
    timezone: r.timezone,
    priority: r.priority,
    enabled: r.enabled,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }));
}

function snapshot(): Promise<Snapshot> {
  const hit = g.__s2eThemes;
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  const data = Promise.all([loadThemes(), readActivation(), loadSchedules(), readChoice()]).then(
    ([themes, activation, schedules, choice]) => ({ themes, activation, schedules, choice }),
  );
  g.__s2eThemes = { at: Date.now(), data };
  data.catch(() => clearThemeCache()); // never cache a failure
  return data;
}

function resolve(s: Snapshot, now: number): ResolvedTheme {
  const available = new Set(s.themes.filter((t) => t.enabled).map((t) => t.slug));
  return resolveTheme({
    activation: s.activation,
    schedules: s.schedules,
    isAvailable: (slug) => available.has(slug),
    now,
  });
}

const occurrenceKey = (r: ResolvedTheme) =>
  r.occurrence ? `${r.occurrence.scheduleId}:${r.occurrence.start}` : "default";

async function addEvent(e: {
  slug: string;
  name: string;
  kind: ThemeEventKind;
  actorId?: string | null;
  actorLabel?: string;
  note?: string;
  dedupe?: string | null;
  at?: string;
}) {
  await run(
    `insert into theme_events (theme_slug, theme_name, kind, actor_id, actor_label, note, dedupe_key, at)
     values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (dedupe_key) do nothing`,
    [
      e.slug,
      e.name,
      e.kind,
      e.actorId ?? null,
      e.actorLabel ?? "Scheduler",
      (e.note ?? "").slice(0, 300),
      e.dedupe ?? null,
      e.at ?? new Date().toISOString(),
    ],
  );
}

/**
 * Schedules start and end without anyone clicking, so the change is written to the history by the
 * first request that notices it (no cron job needed).
 */
async function noteTransition(s: Snapshot, resolved: ResolvedTheme, now: number) {
  const key = occurrenceKey(resolved);
  if (g.__s2eThemeSeen?.key === key && Date.now() - g.__s2eThemeSeen.at < 60_000) return;
  const row = await q1<{ value: { key?: string; slug?: string; end?: string | null } }>(
    `select value from site_settings where key = $1`,
    [EFFECTIVE_KEY],
  );
  const previous = row?.value;
  if ((previous?.key ?? "default") === key) {
    g.__s2eThemeSeen = { key, at: Date.now() };
    return;
  }

  const nameOf = (slug: string) => s.themes.find((t) => t.slug === slug)?.name ?? slug;
  if (previous?.key && previous.key !== "default" && previous.slug) {
    const ended =
      previous.end && Date.parse(previous.end) <= now ? previous.end : new Date(now).toISOString();
    await addEvent({
      slug: previous.slug,
      name: nameOf(previous.slug),
      kind: "schedule_end",
      dedupe: `end:${previous.key}`,
      at: ended,
      note: `Back to ${nameOf(resolved.slug)}`,
    });
  }
  if (resolved.occurrence) {
    await addEvent({
      slug: resolved.slug,
      name: nameOf(resolved.slug),
      kind: "schedule_start",
      dedupe: `start:${key}`,
      at: resolved.occurrence.start,
      note: resolved.occurrence.title,
    });
  }
  await run(
    `insert into site_settings (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [
      EFFECTIVE_KEY,
      JSON.stringify({ key, slug: resolved.slug, end: resolved.occurrence?.end ?? null }),
    ],
  );
  g.__s2eThemeSeen = { key, at: Date.now() };
}

function toPublic(s: Snapshot, resolved: ResolvedTheme, picked?: string | null): PublicTheme {
  const platform =
    s.themes.find((t) => t.slug === resolved.slug) ??
    s.themes.find((t) => t.slug === CLASSIC_SLUG)!;
  const offered = s.themes.filter((t) => t.enabled && s.choice.slugs.includes(t.slug));
  const locked = resolved.source === "schedule" && s.choice.scheduleOverrides;
  const mine = locked ? undefined : offered.find((t) => t.slug === picked);
  const theme = mine ?? platform;
  const until = mine ? null : (resolved.occurrence?.end ?? null);
  const choices = offered.map((t) => ({
    slug: t.slug,
    name: t.name,
    nameAm: t.nameAm,
    swatches: [t.config.colors.background, t.config.colors.primary, t.config.colors.accent] as [
      string,
      string,
      string,
    ],
  }));
  return {
    slug: theme.slug,
    name: theme.name,
    nameAm: theme.nameAm,
    config: theme.config,
    source: mine ? "personal" : resolved.source,
    until,
    nextChangeAt: resolved.nextChangeAt,
    platformName: platform.name,
    choices,
    locked,
    version: fingerprint([theme.slug, theme.config, until, platform.name, choices, locked]),
  };
}

/** The theme this visitor should see right now; `picked` is their own choice, if any. */
export async function getPublicTheme(
  now = Date.now(),
  picked?: string | null,
): Promise<PublicTheme> {
  const s = await snapshot();
  const resolved = resolve(s, now);
  try {
    await noteTransition(s, resolved, now);
  } catch (e) {
    console.error("[themes] could not record a schedule change:", (e as Error).message);
  }
  return toPublic(s, resolved, picked);
}

// ── Studio ──────────────────────────────────────────────────────────────────

export async function listThemeEvents(ctx: Ctx, limit = 60): Promise<ThemeEvent[]> {
  requirePerm(ctx, "theme.manage");
  const rows = await q<{
    id: number;
    theme_slug: string;
    theme_name: string;
    kind: ThemeEventKind;
    actor_label: string;
    note: string;
    at: Date | string;
  }>(
    `select id, theme_slug, theme_name, kind, actor_label, note, at from theme_events order by at desc, id desc limit $1`,
    [Math.min(200, Math.max(1, limit))],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    themeSlug: r.theme_slug,
    themeName: r.theme_name,
    kind: r.kind,
    actorLabel: r.actor_label,
    note: r.note,
    at: iso(r.at),
  }));
}

export async function getThemeStudio(ctx: Ctx, now = Date.now()) {
  requirePerm(ctx, "theme.manage");
  clearThemeCache(); // the studio must show the truth, not a cached copy
  const s = await snapshot();
  const resolved = resolve(s, now);
  await noteTransition(s, resolved, now).catch(() => {});
  const events = await listThemeEvents(ctx, 80);
  return {
    themes: s.themes,
    activation: s.activation,
    current: resolved,
    schedules: s.schedules,
    choice: s.choice,
    events,
    now: new Date(now).toISOString(),
  };
}

export type ThemeStudio = Awaited<ReturnType<typeof getThemeStudio>>;

async function findTheme(slug: string): Promise<ThemeRecord> {
  const theme = (await loadThemes()).find((t) => t.slug === slug);
  if (!theme) throw new ApiError(404, "not_found", "That theme doesn't exist any more.");
  return theme;
}

async function record(
  ctx: Ctx,
  theme: { slug: string; name: string },
  kind: ThemeEventKind,
  note: string,
) {
  const user = ctx.user!;
  await addEvent({
    slug: theme.slug,
    name: theme.name,
    kind,
    actorId: user.id,
    actorLabel: `${user.name} <${user.email}>`,
    note,
  });
  await audit(
    ctx,
    `theme.${kind}`,
    { type: "theme", id: theme.slug },
    `${theme.name}${note ? ` — ${note}` : ""}`,
  );
  clearThemeCache();
}

async function writeActivation(ctx: Ctx, slug: string) {
  const value: ActivationState = {
    slug,
    activatedAt: new Date().toISOString(),
    activatedBy: ctx.user!.name,
  };
  await run(
    `insert into site_settings (key, value, updated_by, updated_at) values ($1, $2::jsonb, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [ACTIVE_KEY, JSON.stringify(value), ctx.user!.id],
  );
  clearThemeCache();
}

async function writeChoice(ctx: Ctx, value: ThemeChoiceSettings) {
  await run(
    `insert into site_settings (key, value, updated_by, updated_at) values ($1, $2::jsonb, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [CHOICE_KEY, JSON.stringify(value), ctx.user!.id],
  );
  clearThemeCache();
}

/** Let users pick this theme, or withdraw it. */
export async function setThemeOffered(ctx: Ctx, slug: string, offered: boolean) {
  requirePerm(ctx, "theme.manage");
  const theme = await findTheme(slug);
  if (offered && !theme.enabled)
    throw new ApiError(409, "theme_disabled", "Enable this theme before offering it to users.");
  const current = await readChoice();
  const others = current.slugs.filter((s) => s !== slug);
  await writeChoice(ctx, { ...current, slugs: offered ? [...others, slug] : others });
  await audit(
    ctx,
    offered ? "theme.offer" : "theme.withdraw",
    { type: "theme", id: slug },
    theme.name,
  );
}

/** Whether a running schedule replaces users' own picks. */
export async function setScheduleOverrides(ctx: Ctx, scheduleOverrides: boolean) {
  requirePerm(ctx, "theme.manage");
  await writeChoice(ctx, { ...(await readChoice()), scheduleOverrides });
  await audit(
    ctx,
    "theme.schedule_override",
    { type: "setting", id: CHOICE_KEY },
    scheduleOverrides ? "Scheduled themes override user picks" : "User picks beat schedules",
  );
}

export async function activateTheme(ctx: Ctx, slug: string) {
  requirePerm(ctx, "theme.manage");
  const theme = await findTheme(slug);
  if (!theme.enabled)
    throw new ApiError(409, "theme_disabled", "Enable this theme before activating it.");
  await writeActivation(ctx, theme.slug);
  await record(ctx, theme, "activate", "Activated as the platform theme");
  return getPublicTheme();
}

export async function resetToDefault(ctx: Ctx) {
  requirePerm(ctx, "theme.manage");
  const fallback = await findTheme(DEFAULT_THEME_SLUG);
  await writeActivation(ctx, DEFAULT_THEME_SLUG);
  await record(ctx, fallback, "reset", "Platform reset to the default theme");
  return getPublicTheme();
}

async function upsertCustom(
  ctx: Ctx,
  row: {
    slug: string;
    builtin: boolean;
    sourceSlug: string | null;
    name: string | null;
    nameAm: string | null;
    description: string | null;
    overrides: ThemeOverrides;
    enabled: boolean;
  },
) {
  await run(
    `insert into theme_custom (slug, builtin, source_slug, name, name_am, description, overrides, enabled, created_by, updated_by)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $9)
     on conflict (slug) do update set name = excluded.name, name_am = excluded.name_am, description = excluded.description,
       overrides = excluded.overrides, enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = now()`,
    [
      row.slug,
      row.builtin,
      row.sourceSlug,
      row.name,
      row.nameAm,
      row.description,
      JSON.stringify(row.overrides),
      row.enabled,
      ctx.user!.id,
    ],
  );
}

/** The stored form of a theme: built-ins keep only what differs, duplicates keep everything. */
function storedRow(
  theme: ThemeRecord,
  config: ThemeRecord["config"],
  patch: Partial<Pick<ThemeRecord, "name" | "nameAm" | "description" | "enabled">> = {},
) {
  const builtin = theme.builtin;
  return {
    slug: theme.slug,
    builtin,
    sourceSlug: theme.sourceSlug,
    name: builtin ? null : (patch.name ?? theme.name),
    nameAm: builtin ? null : (patch.nameAm ?? theme.nameAm),
    description: builtin ? null : (patch.description ?? theme.description),
    overrides: (builtin
      ? diffConfig(BUILTIN_BY_SLUG.get(theme.slug)!.config, config)
      : config) as ThemeOverrides,
    enabled: patch.enabled ?? theme.enabled,
  };
}

export async function saveTheme(
  ctx: Ctx,
  input: {
    slug: string;
    config: Record<string, unknown>;
    name?: string;
    nameAm?: string;
    description?: string;
  },
) {
  requirePerm(ctx, "theme.manage");
  const theme = await findTheme(input.slug);
  const config = mergeConfig(theme.config, input.config as ThemeOverrides);
  await upsertCustom(
    ctx,
    storedRow(theme, config, {
      name: input.name,
      nameAm: input.nameAm,
      description: input.description,
    }),
  );
  await record(
    ctx,
    { slug: theme.slug, name: input.name && !theme.builtin ? input.name : theme.name },
    "customize",
    "Customisation saved",
  );
  return findTheme(theme.slug);
}

export async function resetThemeCustomisation(ctx: Ctx, slug: string) {
  requirePerm(ctx, "theme.manage");
  const theme = await findTheme(slug);
  const source = theme.builtin
    ? BUILTIN_BY_SLUG.get(theme.slug)!
    : (BUILTIN_BY_SLUG.get(theme.sourceSlug ?? "") ?? CLASSIC);
  await upsertCustom(ctx, storedRow(theme, source.config));
  await record(
    ctx,
    theme,
    "customize_reset",
    theme.builtin ? "Restored the built-in design" : `Restored the ${source.name} design`,
  );
  return findTheme(slug);
}

export async function duplicateTheme(ctx: Ctx, input: { slug: string; name: string }) {
  requirePerm(ctx, "theme.manage");
  const source = await findTheme(input.slug);
  const all = await loadThemes();
  if (all.filter((t) => !t.builtin).length >= MAX_CUSTOM_THEMES) {
    throw new ApiError(
      409,
      "too_many_themes",
      `You can keep up to ${MAX_CUSTOM_THEMES} custom themes. Delete one first.`,
    );
  }
  const taken = new Set(all.map((t) => t.slug));
  const base = slugify(input.name, 48) || `${source.slug}-copy`;
  let slug = base;
  for (let i = 2; taken.has(slug) || slug.length < 2; i++) slug = `${base}-${i}`;
  const sourceSlug = source.builtin ? source.slug : (source.sourceSlug ?? CLASSIC_SLUG);
  await upsertCustom(ctx, {
    slug,
    builtin: false,
    sourceSlug,
    name: input.name,
    nameAm: source.nameAm,
    description: `Copy of ${source.name}.`,
    overrides: source.config as ThemeOverrides,
    enabled: true,
  });
  await record(ctx, { slug, name: input.name }, "duplicate", `Copied from ${source.name}`);
  return findTheme(slug);
}

export async function deleteTheme(ctx: Ctx, slug: string) {
  requirePerm(ctx, "theme.manage");
  const theme = await findTheme(slug);
  if (theme.builtin)
    throw new ApiError(409, "builtin_theme", "Built-in themes can be disabled but not deleted.");
  if ((await readActivation()).slug === slug)
    throw new ApiError(
      409,
      "theme_active",
      "This is the platform theme. Activate another one first.",
    );
  const choice = await readChoice();
  if (choice.slugs.includes(slug))
    await writeChoice(ctx, { ...choice, slugs: choice.slugs.filter((s) => s !== slug) });
  await run(`delete from theme_schedules where theme_slug = $1`, [slug]);
  await run(`delete from theme_custom where slug = $1 and builtin = false`, [slug]);
  await record(ctx, theme, "delete", "Deleted, with its schedules");
}

export async function setThemeEnabled(ctx: Ctx, slug: string, enabled: boolean) {
  requirePerm(ctx, "theme.manage");
  const theme = await findTheme(slug);
  if (!enabled && slug === CLASSIC_SLUG)
    throw new ApiError(
      409,
      "classic_required",
      "The classic theme is the safety net and stays on.",
    );
  if (!enabled && slug === DEFAULT_THEME_SLUG)
    throw new ApiError(409, "theme_required", "This is the default theme and stays on.");
  if (!enabled && (await readActivation()).slug === slug) {
    throw new ApiError(
      409,
      "theme_active",
      "This is the platform theme. Activate another one first.",
    );
  }
  if (theme.enabled === enabled) return theme;
  await upsertCustom(ctx, storedRow(theme, theme.config, { enabled }));
  await record(
    ctx,
    theme,
    enabled ? "enable" : "disable",
    enabled ? "Enabled" : "Disabled; its schedules are paused",
  );
  return findTheme(slug);
}

export async function saveSchedule(
  ctx: Ctx,
  input: {
    id?: string | null;
    themeSlug: string;
    title: string;
    rule: ScheduleRule;
    timezone: string;
    priority: number;
    enabled: boolean;
  },
): Promise<ThemeSchedule> {
  requirePerm(ctx, "theme.manage");
  const theme = await findTheme(input.themeSlug);
  if (input.enabled && !theme.enabled)
    throw new ApiError(409, "theme_disabled", "Enable this theme before scheduling it.");
  const problem = validateRule(input.rule, input.timezone);
  if (problem) throw new ApiError(400, "invalid_rule", problem);

  let id = input.id ?? null;
  if (id) {
    const changed = await run(
      `update theme_schedules set theme_slug = $2, title = $3, rule = $4::jsonb, timezone = $5, priority = $6, enabled = $7, updated_at = $8
        where id = $1`,
      [
        id,
        theme.slug,
        input.title,
        JSON.stringify(input.rule),
        input.timezone,
        input.priority,
        input.enabled,
        new Date().toISOString(),
      ],
    );
    if (!changed) throw new ApiError(404, "not_found", "That schedule was already removed.");
  } else {
    const count = (await q<{ n: number }>(`select count(*)::int as n from theme_schedules`))[0].n;
    if (count >= MAX_SCHEDULES)
      throw new ApiError(
        409,
        "too_many_schedules",
        `You can keep up to ${MAX_SCHEDULES} schedules. Delete old ones first.`,
      );
    const now = new Date().toISOString();
    const row = await q1<{ id: string }>(
      `insert into theme_schedules (theme_slug, title, rule, timezone, priority, enabled, created_by, created_at, updated_at)
       values ($1, $2, $3::jsonb, $4, $5, $6, $7, $8, $8) returning id`,
      [
        theme.slug,
        input.title,
        JSON.stringify(input.rule),
        input.timezone,
        input.priority,
        input.enabled,
        ctx.user!.id,
        now,
      ],
    );
    id = row!.id;
  }
  await record(ctx, theme, "schedule_saved", `${input.title}${input.enabled ? "" : " (paused)"}`);
  return (await loadSchedules()).find((s) => s.id === id)!;
}

export async function deleteSchedule(ctx: Ctx, id: string) {
  requirePerm(ctx, "theme.manage");
  const row = await q1<{ theme_slug: string; title: string }>(
    `delete from theme_schedules where id = $1 returning theme_slug, title`,
    [id],
  );
  if (!row) throw new ApiError(404, "not_found", "That schedule was already removed.");
  const theme = (await loadThemes()).find((t) => t.slug === row.theme_slug);
  await record(
    ctx,
    { slug: row.theme_slug, name: theme?.name ?? row.theme_slug },
    "schedule_deleted",
    row.title,
  );
}
