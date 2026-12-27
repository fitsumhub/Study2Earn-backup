/**
 * Unified search across articles, past exams, courses, universities, departments, categories
 * and tags — one table (`search_docs`, kept in step by search-index.server.ts).
 *
 * Matching is deliberately forgiving and works for English and Amharic alike:
 *   · every word must match (prefix match, so "calc" finds "Calculus"), either through Postgres
 *     full-text search or as a plain substring of the title/keywords — the substring route also
 *     covers databases whose locale can't tokenize Ethiopic text;
 *   · if nothing matches ALL words, results matching SOME words are shown (flagged `relaxed`);
 *   · if that is still empty, trigram similarity catches typos ("calculas") when pg_trgm exists.
 */
import { hasDedicatedPdf } from "../../lib/book-pdfs";
import { examCourses } from "../../lib/exam-data";
import { libraryBooks } from "../../lib/mock-data";
import { ApiError, LIMITS } from "../../lib/platform/constants";
import type {
  SearchEntity,
  SearchHitDto,
  SearchResultDto,
  SuggestDto,
  SuggestionDto,
} from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { dbInfo, q, q1, run, type Row } from "../db/client.server";
import { rateLimit } from "../security/ratelimit.server";
import { isBot } from "./traffic.server";

export const SEARCH_ENTITIES: readonly SearchEntity[] = [
  "article",
  "exam",
  "course",
  "book",
  "mock_exam",
  "university",
  "department",
  "category",
  "tag",
];

type CatalogEntry = {
  type: "book" | "mock_exam";
  id: string;
  title: string;
  subtitle: string;
  url: string;
  snippet: string | null;
  hay: string;
  boost: number;
};

let catalogCache: CatalogEntry[] | null = null;

function catalogEntries(): CatalogEntry[] {
  if (catalogCache) return catalogCache;
  const out: CatalogEntry[] = [];
  for (const b of libraryBooks) {
    if (!(b.resourceType === "sample" || hasDedicatedPdf(b)) || b.published === false) continue;
    const subtitle = `Library Book · ${b.category || "Textbook"}`;
    out.push({
      type: "book",
      id: b.id,
      title: b.name,
      subtitle,
      url: `/library/${b.id}`,
      snippet: b.description ? b.description.slice(0, 160) : null,
      hay: `${b.name} ${b.short ?? ""} ${b.courseCode ?? ""} ${b.category ?? ""} ${b.description ?? ""}`.toLowerCase(),
      boost: b.resourceType === "sample" ? 2 : 5,
    });
  }
  for (const c of examCourses) {
    out.push({
      type: "mock_exam",
      id: `course:${c.id}`,
      title: c.name,
      subtitle: `Mock Exam Course · ${c.category} · ${c.chapters.length} chapters`,
      url: `/exams/${c.id}`,
      snippet: `Practice ${c.name} (${c.short}) mock exams across ${c.chapters.length} chapters.`,
      hay: `${c.name} ${c.short} ${c.category} ${c.level ?? ""} ${c.id}`.toLowerCase(),
      boost: 6,
    });
    for (const ch of c.chapters) {
      out.push({
        type: "mock_exam",
        id: `${c.id}:${ch.id}`,
        title: `${c.short} — ${ch.title}`,
        subtitle: `Mock Exam · ${c.name}`,
        url: `/exams/${c.id}/${ch.id}`,
        snippet: `Interactive chapter mock exam for ${ch.title} in ${c.name}.`,
        hay: `${c.name} ${c.short} ${ch.title} ${c.category} mock exam`.toLowerCase(),
        boost: 4,
      });
    }
  }
  catalogCache = out;
  return out;
}

function matchCatalog(
  tokens: string[],
  mode: "all" | "any",
  typeFilter?: SearchEntity | "topic" | "all",
): { items: SearchHitDto[]; bookCount: number; mockCount: number } {
  if (!tokens.length) return { items: [], bookCount: 0, mockCount: 0 };
  const matches = catalogEntries()
    .map((entry) => {
      let score = 0;
      let matched = 0;
      const titleLow = entry.title.toLowerCase();
      for (const t of tokens) {
        if (titleLow.includes(t)) {
          score += 5;
          matched += 1;
        } else if (entry.hay.includes(t)) {
          score += 2;
          matched += 1;
        }
      }
      if (mode === "all" && matched < tokens.length) return null;
      if (mode === "any" && matched === 0) return null;
      return { entry, score: score + entry.boost };
    })
    .filter((x): x is { entry: CatalogEntry; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));

  const bookCount = matches.filter((m) => m.entry.type === "book").length;
  const mockCount = matches.filter((m) => m.entry.type === "mock_exam").length;
  const filtered =
    !typeFilter || typeFilter === "all"
      ? matches
      : typeFilter === "book" || typeFilter === "mock_exam"
        ? matches.filter((m) => m.entry.type === typeFilter)
        : [];
  const items: SearchHitDto[] = filtered.map(({ entry }) => ({
    type: entry.type,
    id: entry.id,
    title: entry.title,
    subtitle: entry.subtitle,
    url: entry.url,
    snippet: entry.snippet,
    meta: {},
  }));
  return { items, bookCount, mockCount };
}

export type SearchOpts = {
  q: string;
  /** "topic" = categories and tags together (one tab in the results page). */
  type?: SearchEntity | "topic" | "all";
  sort?: "relevance" | "newest";
  page?: number;
  pageSize?: number;
  // exam-tab filters
  university?: string;
  department?: string;
  course?: string;
  year?: number;
  examType?: string;
  answers?: boolean;
  // article-tab filters
  category?: string;
  kind?: string;
  tag?: string;
  author?: string;
  /** Record the query in the member's history / zero-result report (default true). */
  log?: boolean;
};

/** Words that are only letters/digits (any script) — so they are safe inside a tsquery and a LIKE. */
export function queryTokens(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const cleaned = String(raw ?? "")
    .toLowerCase()
    .replace(/(\d{4})\s*\/\s*\d{2,4}/g, "$1");
  for (const m of cleaned.matchAll(/[\p{L}\p{N}]+/gu)) {
    const t = m[0];
    if (seen.has(t) || (t.length < 2 && !/^\d$/.test(t))) continue;
    seen.add(t);
    out.push(t.slice(0, 40));
    if (out.length >= 6) break;
  }
  return out;
}

const HAY = `lower(d.title || ' ' || d.keywords || ' ' || coalesce(d.subtitle, ''))`;

type Where = { where: string; params: unknown[] };

/** Type + per-type filters (exam university/year/…, article category/…), shared by every match strategy. */
function filterClauses(
  opts: SearchOpts,
  withTypeFilter: boolean,
  p: (v: unknown) => string,
): string[] {
  const where: string[] = [];
  if (withTypeFilter && opts.type && opts.type !== "all") {
    if (opts.type === "topic") where.push(`d.entity_type in ('category', 'tag')`);
    else where.push(`d.entity_type = ${p(opts.type)}`);
  }
  const meta = (key: string, v: unknown) => where.push(`d.meta->>'${key}' = ${p(String(v))}`);
  if (opts.type === "exam") {
    if (opts.university) meta("universitySlug", opts.university);
    if (opts.department) meta("departmentSlug", opts.department);
    if (opts.course) meta("courseSlug", opts.course);
    if (opts.year && Number.isInteger(Number(opts.year))) meta("yearStart", Number(opts.year));
    if (opts.examType) meta("examType", opts.examType);
    if (opts.answers) where.push(`d.meta->>'hasAnswer' = 'true'`);
  }
  if (opts.type === "article") {
    if (opts.category) meta("categorySlug", opts.category);
    if (opts.kind) meta("kind", opts.kind);
    if (opts.author) meta("authorSlug", opts.author);
    if (opts.tag) where.push(`d.meta->'tags' ? ${p(opts.tag)}`);
  }
  return where;
}

/** The match condition (and filters) for a set of tokens. Parameters are only the ones it uses. */
function buildWhere(
  tokens: string[],
  mode: "all" | "any",
  opts: SearchOpts,
  withTypeFilter: boolean,
): Where {
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const conds = tokens.map((t) => {
    const k = p(t);
    return `(d.tsv @@ to_tsquery('simple', ${k} || ':*') or ${HAY} like '%' || ${k} || '%')`;
  });
  const where = [
    `(${conds.join(mode === "all" ? " and " : " or ")})`,
    ...filterClauses(opts, withTypeFilter, p),
  ];
  return { where: where.join(" and "), params };
}

/** Relevance expression; appends its own parameters to `params` (the caller's statement uses them all). */
function buildScore(tokens: string[], mode: "all" | "any", raw: string, params: unknown[]): string {
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const tsq = p(tokens.map((t) => `${t}:*`).join(mode === "all" ? " & " : " | "));
  const exact = p(raw.toLowerCase().trim());
  const prefix = p(`${tokens[0]}%`);
  const allInTitle = tokens.map((t) => `lower(d.title) like '%' || ${p(t)} || '%'`).join(" and ");
  return `(coalesce(ts_rank(d.tsv, to_tsquery('simple', ${tsq})), 0) * 10
      + (case when lower(d.title) = ${exact} then 40 else 0 end)
      + (case when lower(d.title) like ${prefix} then 12 else 0 end)
      + (case when ${allInTitle} then 8 else 0 end)
      + d.boost)`;
}

const snippetOf = (token: string) =>
  `case when d.body = '' then null
        when strpos(lower(d.body), '${token.replace(/'/g, "''")}') > 0
          then substr(d.body, greatest(strpos(lower(d.body), '${token.replace(/'/g, "''")}') - 70, 1), 190)
        else left(d.body, 160) end`;

const COLS = (token: string) =>
  `d.entity_type, d.entity_id, d.title, d.subtitle, d.url, d.meta, d.updated_at, ${snippetOf(token)} as snippet`;

const hit = (r: Row): SearchHitDto => ({
  type: r.entity_type,
  id: r.entity_id,
  title: r.title,
  subtitle: r.subtitle,
  url: r.url,
  snippet: r.snippet ? String(r.snippet).replace(/\s+/g, " ").trim() : null,
  meta: r.meta ?? {},
});

async function run3(
  tokens: string[],
  mode: "all" | "any",
  opts: SearchOpts,
  raw: string,
  page: number,
  pageSize: number,
) {
  const w = buildWhere(tokens, mode, opts, true);
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from search_docs d where ${w.where}`,
    w.params,
  ))!.n;
  if (!total) return { total, rows: [] as Row[] };
  const params = [...w.params];
  const score = buildScore(tokens, mode, raw, params);
  const order =
    opts.sort === "newest"
      ? `coalesce((d.meta->>'publishedAt')::timestamptz, d.updated_at) desc, score desc`
      : `score desc, d.updated_at desc`;
  const rows = await q<Row>(
    `select ${COLS(tokens[0])}, ${score} as score from search_docs d where ${w.where} order by ${order} limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return { total, rows };
}

async function countsByType(tokens: string[], mode: "all" | "any", opts: SearchOpts) {
  const w = buildWhere(tokens, mode, { ...opts, type: "all" }, false);
  const rows = await q<Row>(
    `select d.entity_type as t, count(*)::int as n from search_docs d where ${w.where} group by d.entity_type`,
    w.params,
  );
  const counts: Partial<Record<SearchEntity, number>> = {};
  for (const r of rows) counts[r.t as SearchEntity] = r.n;
  return counts;
}

export async function search(ctx: Ctx, opts: SearchOpts): Promise<SearchResultDto> {
  const raw = String(opts.q ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.searchQueryMax);
  const page = Math.max(1, Math.floor(Number(opts.page) || 1));
  const pageSize = Math.min(30, Math.max(3, Math.floor(Number(opts.pageSize) || 10)));
  const empty: SearchResultDto = {
    query: raw,
    total: 0,
    page,
    pageSize,
    pageCount: 1,
    items: [],
    counts: {},
    relaxed: false,
    suggestion: null,
  };
  const tokens = queryTokens(raw);
  if (!tokens.length) return empty;
  if (
    opts.type &&
    opts.type !== "all" &&
    opts.type !== "topic" &&
    !SEARCH_ENTITIES.includes(opts.type)
  ) {
    throw new ApiError(400, "bad_type", "Unknown search type.");
  }

  // Search is public, so it must be cheap to defend: a per-address limit well above human use.
  const rate = rateLimit(`search:${ctx.ipHash}`, 120, 60_000);
  if (!rate.ok)
    throw new ApiError(
      429,
      "rate_limited",
      "You're searching very fast — wait a few seconds and try again.",
    );

  let relaxed = false;
  let suggestion: string | null = null;
  let mode: "all" | "any" = "all";
  let total = 0;
  let rows: Row[] = [];
  let catalog = matchCatalog(tokens, "all", opts.type);

  if (opts.type === "book" || opts.type === "mock_exam") {
    const dbCounts = await countsByType(tokens, "all", opts);
    if (!catalog.items.length && tokens.length > 1) {
      mode = "any";
      catalog = matchCatalog(tokens, "any", opts.type);
      relaxed = catalog.items.length > 0;
    }
    const counts = {
      ...dbCounts,
      ...(catalog.bookCount ? { book: catalog.bookCount } : {}),
      ...(catalog.mockCount ? { mock_exam: catalog.mockCount } : {}),
    };
    const paged = catalog.items.slice((page - 1) * pageSize, page * pageSize);
    return {
      query: raw,
      total: catalog.items.length,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(catalog.items.length / pageSize)),
      items: paged,
      counts,
      relaxed,
      suggestion,
    };
  }

  ({ total, rows } = await run3(tokens, "all", opts, raw, page, pageSize));
  if (!total && !catalog.items.length && tokens.length > 1) {
    mode = "any";
    ({ total, rows } = await run3(tokens, "any", opts, raw, page, pageSize));
    catalog = matchCatalog(tokens, "any", opts.type);
    relaxed = total > 0 || catalog.items.length > 0;
  }
  if (!total && !catalog.items.length && dbInfo()?.hasTrgm) {
    // Typos: the closest titles by trigram similarity to the whole query.
    const params: unknown[] = [raw.toLowerCase()];
    const where = [
      `word_similarity($1, ${HAY}) > 0.5`,
      ...filterClauses(opts, true, (v) => (params.push(v), `$${params.length}`)),
    ].join(" and ");
    const near = await q<Row>(
      `select ${COLS(tokens[0])} from search_docs d where ${where} order by word_similarity($1, ${HAY}) desc, d.boost desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
      params,
    ).catch(() => [] as Row[]);
    if (near.length) {
      rows = near;
      total = near.length;
      relaxed = true;
      suggestion = near[0].title;
    }
  }
  const dbCounts = total ? await countsByType(tokens, mode, opts) : {};
  const counts = {
    ...dbCounts,
    ...(catalog.bookCount ? { book: catalog.bookCount } : {}),
    ...(catalog.mockCount ? { mock_exam: catalog.mockCount } : {}),
  };
  const includeCatalog = (!opts.type || opts.type === "all") && catalog.items.length > 0;
  const pageStart = (page - 1) * pageSize;
  const catalogOffset = Math.max(0, pageStart - total);
  const combinedItems: SearchHitDto[] = includeCatalog
    ? [...rows.map(hit), ...catalog.items.slice(catalogOffset)].slice(0, pageSize)
    : rows.map(hit);
  const combinedTotal = includeCatalog ? total + catalog.items.length : total;

  if (opts.log !== false && page === 1 && !isBot(ctx.userAgent)) {
    await logSearch(ctx, raw, combinedTotal).catch((e) =>
      console.error("[search] log failed:", (e as Error).message),
    );
  }
  return {
    query: raw,
    total: combinedTotal,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(combinedTotal / pageSize)),
    items: combinedItems,
    counts,
    relaxed,
    suggestion,
  };
}

// ── Typeahead ───────────────────────────────────────────────────────────────

const TYPE_RANK = `case d.entity_type when 'course' then 0 when 'university' then 1 when 'department' then 2 when 'exam' then 3 when 'article' then 4 when 'category' then 5 else 6 end`;

const sug = (r: Row): SuggestionDto => ({
  type: r.entity_type,
  title: r.title,
  subtitle: r.subtitle,
  url: r.url,
});

export async function suggest(ctx: Ctx, raw: string): Promise<SuggestDto> {
  const text = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.searchQueryMax);
  const tokens = queryTokens(text);
  const recent = ctx.user ? await listSearchHistory(ctx.user.id, 6) : [];
  if (!tokens.length) {
    const popular = await q<Row>(
      `select d.entity_type, d.title, d.subtitle, d.url from search_docs d
        where d.entity_type in ('course','university') order by coalesce((d.meta->>'count')::int, 0) desc, d.boost desc, d.title limit 6`,
    );
    return { items: [], recent, popular: popular.map(sug) };
  }
  if (!rateLimit(`suggest:${ctx.ipHash}`, 240, 60_000).ok)
    return { items: [], recent: [], popular: [] };
  const params: unknown[] = [];
  const p = (v: unknown) => (params.push(v), `$${params.length}`);
  const conds = tokens.map((t) => `${HAY} like '%' || ${p(t)} || '%'`).join(" and ");
  const first = p(`${tokens[0]}%`);
  const rows = await q<Row>(
    `select entity_type, title, subtitle, url from (
       select d.entity_type, d.title, d.subtitle, d.url,
              row_number() over (partition by d.entity_type order by (lower(d.title) like ${first}) desc, d.boost desc, d.title) as rn,
              (lower(d.title) like ${first}) as starts, d.boost,
              ${TYPE_RANK} as trank
         from search_docs d where ${conds}
     ) s where rn <= 3 order by starts desc, trank, boost desc, title limit 8`,
    params,
  );
  const catalogSugs: SuggestionDto[] = matchCatalog(tokens, "all")
    .items.slice(0, 3)
    .map((h) => ({ type: h.type, title: h.title, subtitle: h.subtitle, url: h.url }));
  const mine = recent.filter((r) => r.toLowerCase().includes(text.toLowerCase())).slice(0, 3);
  return { items: [...rows.map(sug), ...catalogSugs].slice(0, 8), recent: mine, popular: [] };
}

// ── History & zero-result tracking ──────────────────────────────────────────

/** Remember a search (members: their history; everyone: the zero-result report editors use). */
export async function logSearch(ctx: Ctx, query: string, resultCount: number) {
  if (query.length < 2 || !rateLimit(`searchlog:${ctx.ipHash}`, 40, 60_000).ok) return;
  const uid = ctx.user?.id ?? null;
  const dupe = await q1(
    `select 1 as x from search_queries where lower(query) = lower($1) and user_id is not distinct from $2::uuid and created_at > now() - interval '10 minutes'`,
    [query, uid],
  );
  if (dupe) return;
  await run(`insert into search_queries (user_id, query, result_count) values ($1, $2, $3)`, [
    uid,
    query,
    resultCount,
  ]);
  if (uid)
    await run(
      `delete from search_queries where user_id = $1 and id not in (select id from search_queries where user_id = $1 order by id desc limit 100)`,
      [uid],
    );
}

export async function listSearchHistory(userId: string, limit = 10): Promise<string[]> {
  const rows = await q<{ query: string }>(
    `select query from (
       select query, max(created_at) as at from search_queries where user_id = $1 group by lower(query), query
     ) s order by at desc limit ${Math.min(30, Math.max(1, Math.floor(limit)))}`,
    [userId],
  );
  const seen = new Set<string>();
  return rows
    .map((r) => r.query)
    .filter((s) => (seen.has(s.toLowerCase()) ? false : (seen.add(s.toLowerCase()), true)));
}

export async function clearSearchHistory(userId: string, query?: string | null) {
  if (query)
    await run(`delete from search_queries where user_id = $1 and lower(query) = lower($2)`, [
      userId,
      query,
    ]);
  else await run(`delete from search_queries where user_id = $1`, [userId]);
}

/** What people searched for and found nothing — a to-do list for editors (staff reports use this). */
export async function zeroResultQueries(
  days = 30,
  limit = 25,
): Promise<Array<{ query: string; searches: number; lastAt: string }>> {
  const rows = await q<Row>(
    `select lower(query) as query, count(*)::int as searches, max(created_at) as last_at from search_queries
      where result_count = 0 and created_at > now() - ($1 || ' days')::interval
      group by lower(query) order by searches desc, last_at desc limit ${Math.min(100, Math.max(1, Math.floor(limit)))}`,
    [String(Math.floor(days))],
  );
  return rows.map((r) => ({
    query: r.query,
    searches: r.searches,
    lastAt: new Date(r.last_at).toISOString(),
  }));
}
