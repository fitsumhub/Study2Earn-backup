/**
 * Studio: manage the academic taxonomy (universities, faculties, departments, courses) and the
 * editorial one (categories, tags, authors).
 *
 *  - every change re-indexes the search entries for taxonomy pages and clears the read caches
 *  - renaming a slug keeps the old public address working (301 in `redirects`)
 *  - renaming a university / course refreshes the denormalised course name and the generated
 *    titles of its exams (titles an editor typed by hand are left alone)
 *  - entries in use can't be deleted — deactivate them, or merge them into another entry
 */
import { ApiError, roleCan, type SessionUser } from "../../lib/platform/constants";
import type { TaxonomyKind, TaxonomySaveInput } from "../../lib/platform/cms-schemas";
import { plainText } from "../html/sanitize.server";
import { randomSuffix, safeUrl, slugify } from "../../lib/platform/text";
import type { Ctx } from "../auth/ctx.server";
import { getDb, q, q1, tx, type Db, type Row } from "../db/client.server";
import { audit } from "./audit.server";
import { invalidateCache } from "./cache.server";
import { generateExamTitle } from "./exams.server";
import { indexArticle, indexExam, reindexTaxonomy } from "./search-index.server";

type Def = {
  table: string;
  label: string;
  perm: "taxonomy.manage" | "authors.manage";
  /** Public page for one entry (used for redirects after slug changes / merges). */
  url?: (slug: string) => string;
  /** SQL that counts what still points at the entry `$1`. */
  usage: string;
};

const DEFS: Record<TaxonomyKind, Def> = {
  university: {
    table: "universities",
    label: "university",
    perm: "taxonomy.manage",
    url: (s) => `/past-exams/university/${s}`,
    usage: `(select count(*) from exams where university_id = $1 and deleted_at is null)`,
  },
  faculty: {
    table: "faculties",
    label: "faculty",
    perm: "taxonomy.manage",
    usage: `(select count(*) from departments where faculty_id = $1) + (select count(*) from exams where faculty_id = $1 and deleted_at is null)`,
  },
  department: {
    table: "departments",
    label: "department",
    perm: "taxonomy.manage",
    url: (s) => `/past-exams/department/${s}`,
    usage: `(select count(*) from courses where department_id = $1) + (select count(*) from exams where department_id = $1 and deleted_at is null)`,
  },
  course: {
    table: "courses",
    label: "course",
    perm: "taxonomy.manage",
    url: (s) => `/past-exams/course/${s}`,
    usage: `(select count(*) from exams where course_id = $1 and deleted_at is null)`,
  },
  category: {
    table: "categories",
    label: "category",
    perm: "taxonomy.manage",
    url: (s) => `/blog/category/${s}`,
    usage: `(select count(*) from articles where category_id = $1 and deleted_at is null)`,
  },
  tag: {
    table: "tags",
    label: "tag",
    perm: "taxonomy.manage",
    url: (s) => `/blog/tag/${s}`,
    usage: `(select count(*) from article_tags x join articles a on a.id = x.article_id where x.tag_id = $1 and a.deleted_at is null)`,
  },
  author: {
    table: "authors",
    label: "author",
    perm: "authors.manage",
    url: (s) => `/blog/author/${s}`,
    usage: `(select count(*) from articles where author_id = $1 and deleted_at is null)`,
  },
};

function guard(user: SessionUser, kind: TaxonomyKind): Def {
  const def = DEFS[kind];
  if (!def) throw new ApiError(400, "bad_kind", "Unknown list.");
  if (!roleCan(user.role, def.perm))
    throw new ApiError(403, "forbidden", "You don't have permission to manage this list.");
  return def;
}

export type TaxonomyRow = {
  id: string;
  slug: string;
  name: string;
  nameAm: string | null;
  isActive: boolean;
  usage: number;
  createdAt: string;
  url: string | null;
  // kind-specific (null when not applicable)
  shortName: string | null;
  city: string | null;
  region: string | null;
  website: string | null;
  facultyId: string | null;
  facultyName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  code: string | null;
  level: string | null;
  description: string | null;
  descriptionAm: string | null;
  color: string | null;
  title: string | null;
  bio: string | null;
  bioAm: string | null;
  avatarUrl: string | null;
  telegram: string | null;
  twitter: string | null;
  userId: string | null;
  userEmail: string | null;
  sortOrder: number | null;
};

const SELECT: Record<TaxonomyKind, string> = {
  university: `select t.*, null::uuid as faculty_id, null as faculty_name, null::uuid as department_id, null as department_name from universities t`,
  faculty: `select t.*, null as faculty_name, null as department_name from faculties t`,
  department: `select t.*, f.name as faculty_name, null as department_name from departments t left join faculties f on f.id = t.faculty_id`,
  course: `select t.*, d.name as department_name, null as faculty_name from courses t left join departments d on d.id = t.department_id`,
  category: `select t.* from categories t`,
  tag: `select t.*, true as is_active from tags t`,
  author: `select t.*, u.email as user_email from authors t left join users u on u.id = t.user_id`,
};

const ORDER: Record<TaxonomyKind, string> = {
  university: "t.sort_order, t.name",
  faculty: "t.sort_order, t.name",
  department: "t.name",
  course: "t.name, t.code",
  category: "t.sort_order, t.name",
  tag: "t.name",
  author: "t.name",
};

function mapRow(kind: TaxonomyKind, r: Row): TaxonomyRow {
  const v = <T>(k: string): T | null => (r[k] === undefined ? null : (r[k] as T));
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    nameAm: v("name_am"),
    isActive: r.is_active !== false,
    usage: Number(r.usage ?? 0),
    createdAt: new Date(r.created_at).toISOString(),
    url: DEFS[kind].url?.(r.slug) ?? null,
    shortName: v("short_name"),
    city: v("city"),
    region: v("region"),
    website: v("website"),
    facultyId: v("faculty_id"),
    facultyName: v("faculty_name"),
    departmentId: v("department_id"),
    departmentName: v("department_name"),
    code: v("code"),
    level: v("level"),
    description: v("description"),
    descriptionAm: v("description_am"),
    color: v("color"),
    title: v("title"),
    bio: v("bio"),
    bioAm: v("bio_am"),
    avatarUrl: v("avatar_url"),
    telegram: v("telegram"),
    twitter: v("twitter"),
    userId: v("user_id"),
    userEmail: v("user_email"),
    sortOrder: v("sort_order"),
  };
}

export async function listTaxonomy(
  user: SessionUser,
  opts: {
    kind: TaxonomyKind;
    q?: string | null;
    page?: number;
    pageSize?: number;
    parentId?: string | null;
    inactive?: boolean;
  },
) {
  const def = guard(user, opts.kind);
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(200, Math.max(5, opts.pageSize ?? 50));
  const where: string[] = [];
  const params: unknown[] = [];
  const term = opts.q?.trim().toLowerCase();
  if (term) {
    params.push(`%${term}%`);
    const cols = ["t.name", "coalesce(t.name_am, '')", "t.slug"];
    if (opts.kind === "university") cols.push("coalesce(t.short_name, '')");
    if (opts.kind === "course") cols.push("coalesce(t.code, '')");
    where.push(`(${cols.map((c) => `lower(${c}) like $${params.length}`).join(" or ")})`);
  }
  if (opts.parentId && (opts.kind === "department" || opts.kind === "course")) {
    params.push(opts.parentId);
    where.push(
      `t.${opts.kind === "department" ? "faculty_id" : "department_id"} = $${params.length}`,
    );
  }
  if (opts.inactive && opts.kind !== "tag") where.push("t.is_active = false");
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const usage = def.usage.replaceAll("$1", "t.id");
  const base = SELECT[opts.kind];
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from (${base} ${w}) x`,
    params,
  ))!.n;
  const rows = await q<Row>(
    `select z.*, ${usage.replaceAll("t.id", "z.id")} as usage from (${base} ${w} order by ${ORDER[opts.kind]} limit ${pageSize} offset ${(page - 1) * pageSize}) z`,
    params,
  );
  return {
    items: rows.map((r) => mapRow(opts.kind, r)),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

// ── save ────────────────────────────────────────────────────────────────────

const clean = (s: string | null | undefined, max: number) =>
  s == null ? null : plainText(s, max) || null;

async function uniqueSlugFor(
  db: Db,
  table: string,
  wanted: string,
  excludeId: string | null,
): Promise<string> {
  const base = wanted.slice(0, 70) || `item-${randomSuffix(5)}`;
  let slug = base;
  for (let i = 0; i < 8; i++) {
    const r = await db.query(
      `select 1 from ${table} where slug = $1 and ($2::uuid is null or id <> $2)`,
      [slug, excludeId],
    );
    if (!r.rows.length) return slug;
    slug = `${base}-${randomSuffix(4)}`;
  }
  return `${base.slice(0, 60)}-${randomSuffix(8)}`;
}

async function addRedirect(db: Db, from: string, to: string, userId: string | null) {
  if (from === to) return;
  await db.query(`delete from redirects where from_path = $1`, [to]);
  await db.query(
    `insert into redirects (from_path, to_path, status_code, created_by) values ($1, $2, 301, $3)
     on conflict (from_path) do update set to_path = excluded.to_path, is_active = true`,
    [from, to, userId],
  );
  await db.query(`update redirects set to_path = $2 where to_path = $1`, [from, to]);
}

async function exists(db: Db, table: string, id: string | null | undefined) {
  if (!id) return true;
  return (await db.query(`select 1 from ${table} where id = $1`, [id])).rows.length > 0;
}

/** Fields per kind → db columns (only the ones that kind has). */
function columnsFor(kind: TaxonomyKind, v: TaxonomySaveInput, existing: Row | null) {
  const keep = <T>(val: T | undefined, col: string, fallback: unknown = null) =>
    val === undefined ? (existing?.[col] ?? fallback) : val;
  const c: Record<string, unknown> = {
    name: plainText(v.name, 160),
    name_am: keep(v.nameAm === undefined ? undefined : clean(v.nameAm, 160), "name_am"),
  };
  if (kind !== "tag") c.is_active = keep(v.isActive, "is_active", true);
  switch (kind) {
    case "university":
      c.short_name = keep(
        v.shortName === undefined ? undefined : clean(v.shortName, 30),
        "short_name",
      );
      c.city = keep(v.city === undefined ? undefined : clean(v.city, 80), "city");
      c.region = keep(v.region === undefined ? undefined : clean(v.region, 80), "region");
      c.website = keep(v.website === undefined ? undefined : safeUrl(v.website), "website");
      c.sort_order = keep(v.sortOrder, "sort_order", 0);
      break;
    case "faculty":
      c.sort_order = keep(v.sortOrder, "sort_order", 0);
      break;
    case "department":
      c.faculty_id = keep(
        v.facultyId === undefined ? undefined : v.facultyId || null,
        "faculty_id",
      );
      break;
    case "course":
      c.department_id = keep(
        v.departmentId === undefined ? undefined : v.departmentId || null,
        "department_id",
      );
      c.code = keep(
        v.code === undefined
          ? undefined
          : (clean(v.code, 30)?.toUpperCase().replace(/\s+/g, " ") ?? null),
        "code",
      );
      c.level = keep(v.level, "level", "freshman");
      break;
    case "category":
      c.description = keep(
        v.description === undefined ? undefined : clean(v.description, 400),
        "description",
      );
      c.description_am = keep(
        v.descriptionAm === undefined ? undefined : clean(v.descriptionAm, 400),
        "description_am",
      );
      c.color = keep(v.color, "color", "sky");
      c.sort_order = keep(v.sortOrder, "sort_order", 0);
      break;
    case "author":
      c.title = keep(v.title === undefined ? undefined : clean(v.title, 120), "title");
      c.bio = keep(v.bio === undefined ? undefined : clean(v.bio, 1200), "bio");
      c.bio_am = keep(v.bioAm === undefined ? undefined : clean(v.bioAm, 1200), "bio_am");
      c.avatar_url = keep(
        v.avatarUrl === undefined ? undefined : safeUrl(v.avatarUrl),
        "avatar_url",
      );
      c.website = keep(v.website === undefined ? undefined : safeUrl(v.website), "website");
      c.telegram = keep(v.telegram === undefined ? undefined : clean(v.telegram, 120), "telegram");
      c.twitter = keep(
        v.twitter === undefined ? undefined : (clean(v.twitter, 60)?.replace(/^@/, "") ?? null),
        "twitter",
      );
      c.user_id = keep(v.userId === undefined ? undefined : v.userId || null, "user_id");
      break;
  }
  return c;
}

export async function saveTaxonomy(
  ctx: Ctx,
  user: SessionUser,
  v: TaxonomySaveInput,
): Promise<TaxonomyRow> {
  const def = guard(user, v.kind);
  const existing = v.id ? await q1<Row>(`select * from ${def.table} where id = $1`, [v.id]) : null;
  if (v.id && !existing)
    throw new ApiError(404, "not_found", `That ${def.label} no longer exists.`);

  const affectedExams: string[] = [];
  const affectedArticles: string[] = [];
  const result = await tx(async (t) => {
    const cols = columnsFor(v.kind, v, existing);
    if (!(await exists(t, "faculties", cols.faculty_id as string | null)))
      throw new ApiError(400, "bad_parent", "That faculty doesn't exist.");
    if (!(await exists(t, "departments", cols.department_id as string | null)))
      throw new ApiError(400, "bad_parent", "That department doesn't exist.");
    if (cols.user_id) {
      if (!(await exists(t, "users", cols.user_id as string)))
        throw new ApiError(400, "bad_user", "That account doesn't exist.");
      const taken = await t.query(
        `select 1 from authors where user_id = $1 and ($2::uuid is null or id <> $2)`,
        [cols.user_id, v.id ?? null],
      );
      if (taken.rows.length)
        throw new ApiError(409, "user_taken", "That account already has an author profile.");
    }
    if (v.kind === "course" && cols.code) {
      const dup = await t.query<{ name: string }>(
        `select name from courses where lower(code) = lower($1) and coalesce(department_id::text, '') = coalesce($2::text, '') and ($3::uuid is null or id <> $3) limit 1`,
        [cols.code, cols.department_id ?? null, v.id ?? null],
      );
      if (dup.rows[0])
        throw new ApiError(
          409,
          "duplicate",
          `${cols.code} is already used by “${dup.rows[0].name}”. Merge them instead.`,
        );
    }
    const dupName = await t.query<{ id: string }>(
      `select id from ${def.table} where lower(name) = lower($1) and ($2::uuid is null or id <> $2)
         ${v.kind === "course" ? "and coalesce(department_id::text, '') = coalesce($3::text, '') and coalesce(lower(code), '') = coalesce(lower($4), '')" : ""}
         ${v.kind === "department" ? "and coalesce(faculty_id::text, '') = coalesce($3::text, '')" : ""} limit 1`,
      v.kind === "course"
        ? [cols.name, v.id ?? null, cols.department_id ?? null, cols.code ?? null]
        : v.kind === "department"
          ? [cols.name, v.id ?? null, cols.faculty_id ?? null]
          : [cols.name, v.id ?? null],
    );
    if (dupName.rows[0])
      throw new ApiError(
        409,
        "duplicate",
        `There is already a ${def.label} called “${cols.name}”.`,
      );

    const wanted =
      slugify(v.slug || "", 80) || (existing ? existing.slug : slugify(String(cols.name), 70));
    const slug =
      existing && wanted === existing.slug
        ? existing.slug
        : await uniqueSlugFor(t, def.table, wanted, v.id ?? null);
    cols.slug = slug;

    const names = Object.keys(cols);
    const values = Object.values(cols);
    let id: string;
    if (existing) {
      id = existing.id;
      await t.query(
        `update ${def.table} set ${names.map((n, i) => `${n} = $${i + 2}`).join(", ")} where id = $1`,
        [id, ...values],
      );
      if (slug !== existing.slug && def.url)
        await addRedirect(t, def.url(existing.slug), def.url(slug), user.id);
    } else {
      const r = await t.query<{ id: string }>(
        `insert into ${def.table} (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
        values,
      );
      id = r.rows[0].id;
    }

    // Keep exam titles / course names in step with a renamed university or course.
    if (
      existing &&
      v.kind === "university" &&
      (existing.name !== cols.name || existing.short_name !== cols.short_name)
    ) {
      const oldLabel = existing.short_name || existing.name;
      const newLabel = (cols.short_name as string | null) || (cols.name as string);
      const exams = await t.query<Row>(`select * from exams where university_id = $1`, [id]);
      for (const e of exams.rows) {
        const m = {
          courseName: e.course_name,
          courseCode: e.course_code,
          examType: e.exam_type,
          yearStart: e.year_start,
          semester: e.semester,
        };
        if (e.title === generateExamTitle({ ...m, university: oldLabel })) {
          await t.query(`update exams set title = $2, updated_at = now() where id = $1`, [
            e.id,
            generateExamTitle({ ...m, university: newLabel }),
          ]);
        }
        affectedExams.push(e.id);
      }
    }
    if (
      existing &&
      v.kind === "course" &&
      (existing.name !== cols.name || existing.code !== cols.code)
    ) {
      const exams = await t.query<Row>(
        `select e.*, u.name as uni_name, u.short_name as uni_short from exams e left join universities u on u.id = e.university_id where e.course_id = $1`,
        [id],
      );
      for (const e of exams.rows) {
        const uni = e.uni_short || e.uni_name || null;
        const before = {
          courseName: e.course_name,
          courseCode: e.course_code,
          examType: e.exam_type,
          yearStart: e.year_start,
          semester: e.semester,
          university: uni,
        };
        const courseName = e.course_name === existing.name ? (cols.name as string) : e.course_name;
        const courseCode =
          (e.course_code ?? null) === (existing.code ?? null)
            ? ((cols.code as string | null) ?? null)
            : e.course_code;
        const title =
          e.title === generateExamTitle(before)
            ? generateExamTitle({ ...before, courseName, courseCode })
            : e.title;
        await t.query(
          `update exams set course_name = $2, course_code = $3, title = $4, updated_at = now() where id = $1`,
          [e.id, courseName, courseCode, title],
        );
        affectedExams.push(e.id);
      }
    }
    if (
      existing &&
      (v.kind === "department" || v.kind === "faculty") &&
      existing.name !== cols.name
    ) {
      const col = v.kind === "department" ? "department_id" : "faculty_id";
      affectedExams.push(
        ...(await t.query<{ id: string }>(`select id from exams where ${col} = $1`, [id])).rows.map(
          (r) => r.id,
        ),
      );
    }
    if (
      existing &&
      (v.kind === "category" || v.kind === "author") &&
      (existing.name !== cols.name || existing.slug !== slug)
    ) {
      const col = v.kind === "category" ? "category_id" : "author_id";
      affectedArticles.push(
        ...(
          await t.query<{ id: string }>(`select id from articles where ${col} = $1`, [id])
        ).rows.map((r) => r.id),
      );
    }
    return { id, slug };
  });

  await afterChange(affectedExams, affectedArticles);
  await audit(
    ctx,
    `taxonomy.${existing ? "update" : "create"}`,
    { type: v.kind, id: result.id },
    existing && existing.slug !== result.slug
      ? `${v.name} (/${existing.slug} → /${result.slug})`
      : v.name,
  );
  const row = (
    await listTaxonomy(user, { kind: v.kind, q: result.slug, pageSize: 200 })
  ).items.find((x) => x.id === result.id);
  return row!;
}

async function afterChange(examIds: string[], articleIds: string[]) {
  const db = await getDb();
  for (const id of new Set(examIds)) await indexExam(db, id);
  for (const id of new Set(articleIds)) await indexArticle(db, id);
  await reindexTaxonomy(db);
  invalidateCache("");
}

// ── delete / merge ──────────────────────────────────────────────────────────

export async function deleteTaxonomy(ctx: Ctx, user: SessionUser, kind: TaxonomyKind, id: string) {
  const def = guard(user, kind);
  const row = await q1<{ name: string; slug: string }>(
    `select name, slug from ${def.table} where id = $1`,
    [id],
  );
  if (!row) throw new ApiError(404, "not_found", `That ${def.label} no longer exists.`);
  const used = Number((await q1<{ n: number }>(`select ${def.usage} as n`, [id]))?.n ?? 0);
  const affectedArticles: string[] = [];
  if (kind === "tag") {
    // Tags are labels: deleting one simply takes it off its articles.
    affectedArticles.push(
      ...(
        await q<{ article_id: string }>(`select article_id from article_tags where tag_id = $1`, [
          id,
        ])
      ).map((r) => r.article_id),
    );
  } else if (used > 0) {
    throw new ApiError(
      409,
      "in_use",
      `“${row.name}” is still used ${used} time${used === 1 ? "" : "s"}. Deactivate it to hide it, or merge it into another ${def.label}.`,
      { usage: used },
    );
  }
  await tx(async (t) => {
    if (kind === "author")
      await t.query(`update articles set author_id = null where author_id = $1`, [id]); // trashed articles
    await t.query(`delete from ${def.table} where id = $1`, [id]);
  });
  await afterChange([], affectedArticles);
  await audit(ctx, "taxonomy.delete", { type: kind, id }, row.name);
}

export async function mergeTaxonomy(
  ctx: Ctx,
  user: SessionUser,
  kind: TaxonomyKind,
  fromId: string,
  intoId: string,
) {
  const def = guard(user, kind);
  if (fromId === intoId) throw new ApiError(400, "same", "Pick a different entry to merge into.");
  const from = await q1<Row>(`select * from ${def.table} where id = $1`, [fromId]);
  const into = await q1<Row>(`select * from ${def.table} where id = $1`, [intoId]);
  if (!from || !into) throw new ApiError(404, "not_found", `That ${def.label} no longer exists.`);

  const exams: string[] = [];
  const articles: string[] = [];
  await tx(async (t) => {
    const ids = async (sql: string) =>
      (await t.query<{ id: string }>(sql, [fromId])).rows.map((r) => r.id);
    switch (kind) {
      case "university":
        exams.push(...(await ids(`select id from exams where university_id = $1`)));
        await t.query(`update exams set university_id = $2 where university_id = $1`, [
          fromId,
          intoId,
        ]);
        break;
      case "faculty":
        exams.push(...(await ids(`select id from exams where faculty_id = $1`)));
        await t.query(`update departments set faculty_id = $2 where faculty_id = $1`, [
          fromId,
          intoId,
        ]);
        await t.query(`update exams set faculty_id = $2 where faculty_id = $1`, [fromId, intoId]);
        break;
      case "department":
        exams.push(...(await ids(`select id from exams where department_id = $1`)));
        await t.query(`update courses set department_id = $2 where department_id = $1`, [
          fromId,
          intoId,
        ]);
        await t.query(`update exams set department_id = $2 where department_id = $1`, [
          fromId,
          intoId,
        ]);
        break;
      case "course":
        exams.push(...(await ids(`select id from exams where course_id = $1`)));
        await t.query(
          `update exams set course_id = $2,
                  course_name = case when course_name = $3 then $4 else course_name end,
                  course_code = case when coalesce(course_code, '') = coalesce($5, '') then $6 else course_code end
            where course_id = $1`,
          [fromId, intoId, from.name, into.name, from.code, into.code],
        );
        break;
      case "category":
        articles.push(...(await ids(`select id from articles where category_id = $1`)));
        await t.query(`update articles set category_id = $2 where category_id = $1`, [
          fromId,
          intoId,
        ]);
        break;
      case "tag":
        articles.push(
          ...(await ids(`select article_id as id from article_tags where tag_id = $1`)),
        );
        await t.query(
          `insert into article_tags (article_id, tag_id) select article_id, $2 from article_tags where tag_id = $1 on conflict do nothing`,
          [fromId, intoId],
        );
        break;
      case "author":
        articles.push(...(await ids(`select id from articles where author_id = $1`)));
        await t.query(`update articles set author_id = $2 where author_id = $1`, [fromId, intoId]);
        break;
    }
    await t.query(`delete from ${def.table} where id = $1`, [fromId]);
    if (def.url) await addRedirect(t, def.url(from.slug), def.url(into.slug), user.id);
  });
  await afterChange(exams, articles);
  await audit(ctx, "taxonomy.merge", { type: kind, id: intoId }, `${from.name} → ${into.name}`, {
    fromId,
    moved: exams.length + articles.length,
  });
  return { moved: exams.length + articles.length };
}

/** Rebuild every search entry (articles, exams, taxonomy pages). For after bulk imports. */
export async function reindexEverything(ctx: Ctx, user: SessionUser) {
  if (!roleCan(user.role, "settings.manage"))
    throw new ApiError(403, "forbidden", "Only administrators can rebuild the search index.");
  const { reindexAll } = await import("./search-index.server");
  const started = Date.now();
  const res = await reindexAll(await getDb());
  invalidateCache("");
  await audit(ctx, "search.reindex", null, `Rebuilt search index in ${Date.now() - started} ms`);
  return { ms: Date.now() - started, ...(typeof res === "object" && res ? res : {}) };
}
