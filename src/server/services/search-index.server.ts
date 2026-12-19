/**
 * Maintains `search_docs`, the single table behind unified search, live suggestions and filters.
 * Every function takes an explicit `db` (never calls getDb()) so the seeder — which runs while
 * the database is still initialising — can use it too.
 */
import {
  EXAM_TYPE_LABELS,
  SEMESTER_LABELS,
  type ExamType,
  type Semester,
} from "../../lib/platform/constants";
import { formatYearEc, formatYearGc, htmlToText } from "../../lib/platform/text";
import type { Db } from "../db/client.server";

/** Ethiopic punctuation would otherwise glue onto words and defeat prefix matching. */
export function normalizeIndexText(s: string): string {
  return s.replace(/[፠-፨]/g, " ").replace(/\s+/g, " ").trim();
}

export const fileUrl = (id: string | null | undefined) => (id ? `/api/files/${id}` : null);

async function removeDoc(db: Db, type: string, id: string) {
  await db.query(`delete from search_docs where entity_type = $1 and entity_id = $2`, [type, id]);
}

async function upsertDoc(
  db: Db,
  d: {
    type: string;
    id: string;
    title: string;
    subtitle?: string;
    url: string;
    body?: string;
    keywords?: string;
    boost?: number;
    meta?: Record<string, unknown>;
  },
) {
  await db.query(
    `insert into search_docs (entity_type, entity_id, title, subtitle, url, body, keywords, boost, meta, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, now())
     on conflict (entity_type, entity_id) do update set
       title = excluded.title, subtitle = excluded.subtitle, url = excluded.url, body = excluded.body,
       keywords = excluded.keywords, boost = excluded.boost, meta = excluded.meta, updated_at = now()`,
    [
      d.type,
      d.id,
      d.title,
      d.subtitle ?? null,
      d.url,
      normalizeIndexText(d.body ?? "").slice(0, 30_000),
      normalizeIndexText(d.keywords ?? ""),
      d.boost ?? 0,
      JSON.stringify(d.meta ?? {}),
    ],
  );
}

export async function indexArticle(db: Db, id: string) {
  const a = (
    await db.query<Record<string, any>>(
      `select a.*, c.name as category_name, c.name_am as category_name_am, c.slug as category_slug,
              au.name as author_name, au.slug as author_slug,
              coalesce((select string_agg(t.name || ' ' || coalesce(t.name_am, ''), ' ')
                          from article_tags x join tags t on t.id = x.tag_id where x.article_id = a.id), '') as tag_names,
              coalesce((select array_agg(t.slug) from article_tags x join tags t on t.id = x.tag_id where x.article_id = a.id), '{}') as tag_slugs
         from articles a
         left join categories c on c.id = a.category_id
         left join authors au on au.id = a.author_id
        where a.id = $1`,
      [id],
    )
  ).rows[0];
  if (!a || a.deleted_at || a.status !== "published") return removeDoc(db, "article", id);

  await upsertDoc(db, {
    type: "article",
    id,
    title: a.title,
    subtitle: a.category_name ?? "Article",
    url: `/blog/${a.slug}`,
    body: [
      a.excerpt,
      a.excerpt_am,
      htmlToText(a.content_html ?? ""),
      htmlToText(a.content_html_am ?? ""),
    ]
      .filter(Boolean)
      .join(" "),
    keywords: [a.title_am, a.tag_names, a.category_name, a.category_name_am, a.author_name]
      .filter(Boolean)
      .join(" "),
    boost: a.featured ? 6 : 0,
    meta: {
      slug: a.slug,
      kind: a.kind,
      category: a.category_name,
      categorySlug: a.category_slug,
      author: a.author_name,
      authorSlug: a.author_slug,
      tags: a.tag_slugs,
      publishedAt: a.published_at,
      readingMinutes: a.reading_minutes,
      cover: fileUrl(a.cover_file_id) ?? a.cover_url ?? null,
      excerpt: a.excerpt,
    },
  });
}

export async function indexExam(db: Db, id: string) {
  const e = (
    await db.query<Record<string, any>>(
      `select e.*, u.name as uni_name, u.name_am as uni_name_am, u.short_name as uni_short, u.slug as uni_slug,
              d.name as dept_name, d.name_am as dept_name_am, d.slug as dept_slug,
              f.name as fac_name, f.name_am as fac_name_am,
              c.slug as course_slug, fl.text_excerpt
         from exams e
         left join universities u on u.id = e.university_id
         left join departments d on d.id = e.department_id
         left join faculties f on f.id = coalesce(e.faculty_id, d.faculty_id)
         left join courses c on c.id = e.course_id
         left join files fl on fl.id = e.file_id
        where e.id = $1`,
      [id],
    )
  ).rows[0];
  if (!e || e.deleted_at || e.verification_status !== "verified") return removeDoc(db, "exam", id);

  const typeLabel = EXAM_TYPE_LABELS[e.exam_type as ExamType];
  await upsertDoc(db, {
    type: "exam",
    id,
    title: e.title,
    subtitle: [e.uni_name, typeLabel?.en, formatYearGc(e.year_start)].filter(Boolean).join(" · "),
    url: `/past-exams/${e.slug}`,
    body: [e.description, e.paper_text, e.text_excerpt].filter(Boolean).join(" "),
    keywords: [
      e.course_name,
      e.course_code,
      e.uni_name,
      e.uni_name_am,
      e.uni_short,
      e.dept_name,
      e.dept_name_am,
      e.fac_name,
      e.fac_name_am,
      typeLabel?.en,
      typeLabel?.am,
      SEMESTER_LABELS[e.semester as Semester]?.en,
      formatYearGc(e.year_start),
      formatYearEc(e.year_start),
      String(e.year_start),
      e.answer_file_id || e.answer_text ? "answer key solution" : "",
    ]
      .filter(Boolean)
      .join(" "),
    boost: e.answer_file_id || e.answer_text ? 3 : 0,
    meta: {
      slug: e.slug,
      university: e.uni_name,
      universitySlug: e.uni_slug,
      department: e.dept_name,
      departmentSlug: e.dept_slug,
      course: e.course_name,
      courseCode: e.course_code,
      courseSlug: e.course_slug,
      examType: e.exam_type,
      yearStart: e.year_start,
      semester: e.semester,
      language: e.language,
      pages: e.page_count,
      hasAnswer: !!(e.answer_file_id || e.answer_text),
      premium: e.access_tier === "premium",
      publishedAt: e.published_at,
    },
  });
}

export async function removeArticleDoc(db: Db, id: string) {
  await removeDoc(db, "article", id);
}
export async function removeExamDoc(db: Db, id: string) {
  await removeDoc(db, "exam", id);
}

/**
 * Courses, universities, departments, categories and tags are only searchable while they lead
 * somewhere useful (≥1 verified exam / published article) — otherwise results dead-end.
 * Recomputed set-wise: a few hundred rows, one transaction, always consistent.
 */
export async function reindexTaxonomy(db: Db) {
  await db.tx(async (tx) => {
    await tx.query(
      `delete from search_docs where entity_type in ('course','university','department','category','tag')`,
    );
    await tx.query(
      `insert into search_docs (entity_type, entity_id, title, subtitle, url, keywords, boost, meta)
       select 'course', c.id,
              c.name || coalesce(' (' || c.code || ')', ''),
              'Course · ' || x.n || ' past exam' || case when x.n = 1 then '' else 's' end,
              '/past-exams/course/' || c.slug,
              concat_ws(' ', c.code, c.name_am, c.name),
              4,
              jsonb_build_object('slug', c.slug, 'count', x.n, 'code', c.code)
         from courses c
         join (select course_id, count(*)::int n from exams
                where verification_status = 'verified' and deleted_at is null and course_id is not null
                group by course_id) x on x.course_id = c.id
        where c.is_active`,
    );
    await tx.query(
      `insert into search_docs (entity_type, entity_id, title, subtitle, url, keywords, boost, meta)
       select 'university', u.id, u.name,
              'University · ' || x.n || ' past exam' || case when x.n = 1 then '' else 's' end,
              '/past-exams/university/' || u.slug,
              concat_ws(' ', u.short_name, u.name_am, u.city),
              5,
              jsonb_build_object('slug', u.slug, 'count', x.n)
         from universities u
         join (select university_id, count(*)::int n from exams
                where verification_status = 'verified' and deleted_at is null and university_id is not null
                group by university_id) x on x.university_id = u.id
        where u.is_active`,
    );
    await tx.query(
      `insert into search_docs (entity_type, entity_id, title, subtitle, url, keywords, boost, meta)
       select 'department', d.id, d.name,
              'Department · ' || x.n || ' past exam' || case when x.n = 1 then '' else 's' end,
              '/past-exams/department/' || d.slug,
              concat_ws(' ', d.name_am),
              3,
              jsonb_build_object('slug', d.slug, 'count', x.n)
         from departments d
         join (select department_id, count(*)::int n from exams
                where verification_status = 'verified' and deleted_at is null and department_id is not null
                group by department_id) x on x.department_id = d.id
        where d.is_active`,
    );
    await tx.query(
      `insert into search_docs (entity_type, entity_id, title, subtitle, url, keywords, boost, meta)
       select 'category', c.id, c.name,
              'Category · ' || x.n || ' article' || case when x.n = 1 then '' else 's' end,
              '/blog/category/' || c.slug,
              concat_ws(' ', c.name_am, c.description),
              3,
              jsonb_build_object('slug', c.slug, 'count', x.n)
         from categories c
         join (select category_id, count(*)::int n from articles
                where status = 'published' and deleted_at is null and category_id is not null
                group by category_id) x on x.category_id = c.id
        where c.is_active`,
    );
    await tx.query(
      `insert into search_docs (entity_type, entity_id, title, subtitle, url, keywords, boost, meta)
       select 'tag', t.id, t.name,
              'Tag · ' || x.n || ' article' || case when x.n = 1 then '' else 's' end,
              '/blog/tag/' || t.slug,
              concat_ws(' ', t.name_am),
              1,
              jsonb_build_object('slug', t.slug, 'count', x.n)
         from tags t
         join (select at.tag_id, count(*)::int n from article_tags at
                 join articles a on a.id = at.article_id
                where a.status = 'published' and a.deleted_at is null
                group by at.tag_id) x on x.tag_id = t.id`,
    );
  });
}

export async function reindexAll(db: Db) {
  const articles = await db.query<{ id: string }>(
    `select id from articles where status = 'published' and deleted_at is null`,
  );
  for (const r of articles.rows) await indexArticle(db, r.id);
  const exams = await db.query<{ id: string }>(
    `select id from exams where verification_status = 'verified' and deleted_at is null`,
  );
  for (const r of exams.rows) await indexExam(db, r.id);
  await reindexTaxonomy(db);
  return { articles: articles.rows.length, exams: exams.rows.length };
}
