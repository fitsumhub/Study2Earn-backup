/**
 * Public read side of the blog. Only published, non-deleted articles are ever returned — except
 * to their own author / an editor previewing a draft. Numbers (views, comments, …) are real
 * counters; nothing here fabricates popularity.
 */
import { roleCan, type ReactionKind } from "../../lib/platform/constants";
import type {
  ArticleCardDto,
  ArticleDetailDto,
  ArticleMini,
  AuthorDto,
  BlogHomeDto,
  CategoryDto,
  Paged,
  TagDto,
} from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, type Row } from "../db/client.server";
import { tocFromHtml } from "../html/sanitize.server";
import { maybePromoteScheduled } from "./articles.server";
import { cached } from "./cache.server";
import { getSetting } from "./settings.server";
import { isBot, recordPageView } from "./traffic.server";

const PUBLIC = `a.status = 'published' and a.deleted_at is null`;

const CARD_COLS = `a.id, a.slug, a.kind, a.title, a.title_am, a.excerpt, a.excerpt_am,
  a.cover_file_id, a.cover_url, a.cover_alt, f.width as cover_w, f.height as cover_h,
  a.published_at, a.updated_at, a.reading_minutes, a.view_count, a.comment_count, a.reaction_count, a.bookmark_count,
  a.featured, a.sponsor_name, a.scholarship_deadline,
  (a.content_html_am is not null and length(a.content_html_am) > 0) as has_am,
  c.slug as cat_slug, c.name as cat_name, c.name_am as cat_name_am, c.color as cat_color,
  au.slug as au_slug, au.name as au_name, au.name_am as au_name_am, au.avatar_url as au_avatar, au.title as au_title`;

const CARD_FROM = `from articles a
  left join categories c on c.id = a.category_id
  left join authors au on au.id = a.author_id
  left join files f on f.id = a.cover_file_id`;

type CardRow = Row;

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

export function mapCard(r: CardRow): ArticleCardDto {
  const cover = r.cover_file_id
    ? {
        url: `/api/files/${r.cover_file_id}`,
        alt: r.cover_alt ?? r.title,
        width: r.cover_w ?? null,
        height: r.cover_h ?? null,
      }
    : r.cover_url
      ? { url: r.cover_url as string, alt: r.cover_alt ?? r.title, width: null, height: null }
      : null;
  return {
    id: r.id,
    slug: r.slug,
    kind: r.kind,
    title: r.title,
    titleAm: r.title_am,
    excerpt: r.excerpt,
    excerptAm: r.excerpt_am,
    cover,
    category: r.cat_slug
      ? { slug: r.cat_slug, name: r.cat_name, nameAm: r.cat_name_am, color: r.cat_color }
      : null,
    author: r.au_slug
      ? {
          slug: r.au_slug,
          name: r.au_name,
          nameAm: r.au_name_am,
          avatarUrl: r.au_avatar,
          title: r.au_title,
        }
      : null,
    publishedAt: iso(r.published_at),
    updatedAt: iso(r.updated_at)!,
    readingMinutes: r.reading_minutes,
    viewCount: r.view_count,
    commentCount: r.comment_count,
    reactionCount: r.reaction_count,
    bookmarkCount: r.bookmark_count,
    featured: r.featured,
    sponsorName: r.sponsor_name,
    scholarshipDeadline: r.scholarship_deadline
      ? String(r.scholarship_deadline).slice(0, 10)
      : null,
    hasAmharic: !!r.has_am,
  };
}

const score = `(a.view_count + a.reaction_count * 3 + a.comment_count * 2 + a.bookmark_count * 3)`;

/** Public cards for specific articles (a student's saved / recent lists). Unpublished ones are simply absent. */
export async function articleCardsByIds(ids: string[]): Promise<Map<string, ArticleCardDto>> {
  if (!ids.length) return new Map();
  const rows = await q<CardRow>(
    `select ${CARD_COLS} ${CARD_FROM} where ${PUBLIC} and a.id = any($1::uuid[])`,
    [ids],
  );
  return new Map(rows.map((r) => [r.id as string, mapCard(r)]));
}

// ── Taxonomy ────────────────────────────────────────────────────────────────

export async function listCategories(): Promise<CategoryDto[]> {
  return cached("blog:categories", 60_000, async () => {
    const rows = await q<Row>(
      `select c.id, c.slug, c.name, c.name_am, c.description, c.description_am, c.color,
              (select count(*)::int from articles a where a.category_id = c.id and ${PUBLIC}) as count
         from categories c where c.is_active order by c.sort_order, c.name`,
    );
    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      nameAm: r.name_am,
      description: r.description,
      descriptionAm: r.description_am,
      color: r.color,
      count: r.count,
    }));
  });
}

export async function getCategory(slug: string): Promise<CategoryDto | null> {
  return (await listCategories()).find((c) => c.slug === slug) ?? null;
}

export async function listTags(limit = 24): Promise<TagDto[]> {
  return cached(`blog:tags:${limit}`, 60_000, async () => {
    const rows = await q<Row>(
      `select t.slug, t.name, t.name_am, count(*)::int as count
         from tags t join article_tags x on x.tag_id = t.id join articles a on a.id = x.article_id and ${PUBLIC}
        group by t.id order by count desc, t.name limit $1`,
      [limit],
    );
    return rows.map((r) => ({ slug: r.slug, name: r.name, nameAm: r.name_am, count: r.count }));
  });
}

export async function getTag(slug: string): Promise<TagDto | null> {
  const r = await q1<Row>(
    `select t.slug, t.name, t.name_am, (select count(*)::int from article_tags x join articles a on a.id = x.article_id and ${PUBLIC} where x.tag_id = t.id) as count
       from tags t where t.slug = $1`,
    [slug],
  );
  return r ? { slug: r.slug, name: r.name, nameAm: r.name_am, count: r.count } : null;
}

const AUTHOR_COLS = `au.id, au.slug, au.name, au.name_am, au.title, au.bio, au.bio_am, au.avatar_url, au.website, au.telegram, au.twitter,
  (select count(*)::int from articles a where a.author_id = au.id and ${PUBLIC}) as article_count`;

const mapAuthor = (r: Row): AuthorDto => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  nameAm: r.name_am,
  title: r.title,
  bio: r.bio,
  bioAm: r.bio_am,
  avatarUrl: r.avatar_url,
  website: r.website,
  telegram: r.telegram,
  twitter: r.twitter,
  articleCount: r.article_count,
});

export async function getAuthor(slug: string): Promise<AuthorDto | null> {
  const r = await q1<Row>(
    `select ${AUTHOR_COLS} from authors au where au.slug = $1 and au.is_active`,
    [slug],
  );
  return r ? mapAuthor(r) : null;
}

export async function listAuthors(): Promise<AuthorDto[]> {
  const rows = await q<Row>(
    `select ${AUTHOR_COLS} from authors au where au.is_active order by article_count desc, au.name`,
  );
  return rows.filter((r) => r.article_count > 0).map(mapAuthor);
}

// ── Lists ───────────────────────────────────────────────────────────────────

export type ArticleListOpts = {
  category?: string;
  tag?: string;
  author?: string;
  kind?: string;
  q?: string;
  sort?: "latest" | "oldest" | "popular";
  page?: number;
  pageSize?: number;
};

export async function listArticles(opts: ArticleListOpts = {}): Promise<Paged<ArticleCardDto>> {
  await maybePromoteScheduled();
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(48, Math.max(3, Math.floor(opts.pageSize ?? 12)));
  const where = [PUBLIC];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replaceAll("?", `$${params.length}`));
  };
  if (opts.category) add("c.slug = ?", opts.category);
  if (opts.author) add("au.slug = ?", opts.author);
  if (opts.kind) add("a.kind = ?", opts.kind);
  if (opts.tag)
    add(
      "exists (select 1 from article_tags x join tags t on t.id = x.tag_id where x.article_id = a.id and t.slug = ?)",
      opts.tag,
    );
  if (opts.q?.trim()) {
    add(
      "(a.title ilike ? or a.excerpt ilike ? or coalesce(a.title_am, '') ilike ?)",
      `%${opts.q.trim().replace(/[%_]/g, " ")}%`,
    );
  }
  const order =
    opts.sort === "popular"
      ? `${score} desc, a.published_at desc`
      : opts.sort === "oldest"
        ? "a.published_at asc"
        : "a.published_at desc";
  const w = where.join(" and ");
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n ${CARD_FROM} where ${w}`,
    params,
  ))!.n;
  const rows = await q<CardRow>(
    `select ${CARD_COLS} ${CARD_FROM} where ${w} order by ${order} limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return {
    items: rows.map(mapCard),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getBlogHome(): Promise<BlogHomeDto> {
  await maybePromoteScheduled();
  return cached("blog:home", 30_000, async () => {
    const featuredRows = await q<CardRow>(
      `select ${CARD_COLS} ${CARD_FROM} where ${PUBLIC} and a.featured
        order by a.pinned_rank asc nulls last, a.published_at desc limit 4`,
    );
    const featured = featuredRows.map(mapCard);
    const hero = featured[0] ?? null;

    // Trending = real recent reads + reactions, comments and saves. If nobody has engaged yet the
    // list is simply empty (the page hides the section) rather than pretending.
    const trendingRows = await q<CardRow>(
      `select * from (
         select ${CARD_COLS},
                ((select count(*) from page_views pv where pv.entity_type = 'article' and pv.entity_id = a.id and pv.created_at > now() - interval '14 days') * 2
                 + a.reaction_count * 3 + a.comment_count * 2 + a.bookmark_count * 3) as trend
           ${CARD_FROM} where ${PUBLIC}
       ) s where s.trend > 0 order by s.trend desc, s.published_at desc limit 5`,
    );

    const latestRows = await q<CardRow>(
      `select ${CARD_COLS} ${CARD_FROM} where ${PUBLIC} and ($1::uuid is null or a.id <> $1) order by a.published_at desc limit 9`,
      [hero?.id ?? null],
    );
    const scholarshipRows = await q<CardRow>(
      `select ${CARD_COLS} ${CARD_FROM} where ${PUBLIC} and a.kind = 'scholarship'
         and (a.scholarship_deadline is null or a.scholarship_deadline >= current_date)
       order by a.scholarship_deadline asc nulls last, a.published_at desc limit 3`,
    );
    const categories = await listCategories();
    const stats = await q1<{ articles: number; authors: number }>(
      `select count(*)::int as articles, count(distinct a.author_id)::int as authors from articles a where ${PUBLIC}`,
    );
    return {
      hero,
      featured: featured.slice(1),
      trending: trendingRows.map(mapCard),
      latest: latestRows.map(mapCard),
      categories,
      tags: await listTags(12),
      scholarships: scholarshipRows.map(mapCard),
      stats: {
        articles: stats?.articles ?? 0,
        categories: categories.filter((c) => c.count > 0).length,
        authors: stats?.authors ?? 0,
      },
    };
  });
}

// ── One article ─────────────────────────────────────────────────────────────

export type ArticleLookup = { article: ArticleDetailDto } | { redirect: string } | null;

export async function getArticle(ctx: Ctx, slug: string): Promise<ArticleLookup> {
  await maybePromoteScheduled();
  const clean = String(slug ?? "")
    .toLowerCase()
    .slice(0, 120);
  const row = await q1<CardRow>(
    `select ${CARD_COLS}, a.status, a.created_by, a.content_html, a.content_html_am, a.category_id, a.author_id, a.revision,
            a.sponsor_url, a.sponsor_disclosure, a.scholarship_url, a.seo_title, a.seo_description, a.canonical_url, a.noindex
       ${CARD_FROM} where a.slug = $1 and a.deleted_at is null`,
    [clean],
  );
  if (!row) {
    const red = await q1<{ id: string; to_path: string; status_code: number }>(
      `select id, to_path, status_code from redirects where from_path = $1 and is_active`,
      [`/blog/${clean}`],
    );
    if (red) {
      void run(`update redirects set hits = hits + 1, last_hit_at = now() where id = $1`, [
        red.id,
      ]).catch(() => {});
      return { redirect: red.to_path };
    }
    return null;
  }
  const user = ctx.user;
  const isLive = row.status === "published";
  const mayPreview = !!user && (roleCan(user.role, "article.manage") || row.created_by === user.id);
  if (!isLive && !mayPreview) return null;

  const tagRows = await q<Row>(
    `select t.id, t.slug, t.name, t.name_am from article_tags x join tags t on t.id = x.tag_id where x.article_id = $1 order by t.name`,
    [row.id],
  );
  const tagIds = tagRows.map((t) => t.id);

  const relatedRows = await q<CardRow>(
    `select ${CARD_COLS} ${CARD_FROM} where ${PUBLIC} and a.id <> $1
      order by ((select count(*) from article_tags x where x.article_id = a.id and x.tag_id = any($2::uuid[])) * 3
                + (case when $3::uuid is not null and a.category_id = $3 then 2 else 0 end)) desc, a.published_at desc
      limit 3`,
    [row.id, tagIds, row.category_id],
  );

  const mini = (r: Row | null): ArticleMini | null =>
    r ? { slug: r.slug, title: r.title, titleAm: r.title_am } : null;
  const prev = isLive
    ? await q1(
        `select slug, title, title_am from articles a where ${PUBLIC} and a.published_at < $1 and ($2::uuid is null or a.category_id = $2) order by a.published_at desc limit 1`,
        [row.published_at, row.category_id],
      )
    : null;
  const next = isLive
    ? await q1(
        `select slug, title, title_am from articles a where ${PUBLIC} and a.published_at > $1 and ($2::uuid is null or a.category_id = $2) order by a.published_at asc limit 1`,
        [row.published_at, row.category_id],
      )
    : null;

  let viewer: ArticleDetailDto["viewer"] = null;
  if (user) {
    const [bm, rx, hist] = await Promise.all([
      q1(
        `select 1 as x from bookmarks where user_id = $1 and entity_type = 'article' and entity_id = $2`,
        [user.id, row.id],
      ),
      q1<{ kind: ReactionKind }>(
        `select kind from reactions where user_id = $1 and entity_type = 'article' and entity_id = $2`,
        [user.id, row.id],
      ),
      q1<{ progress: number }>(
        `select progress from reading_history where user_id = $1 and entity_type = 'article' and entity_id = $2`,
        [user.id, row.id],
      ),
    ]);
    viewer = { bookmarked: !!bm, reaction: rx?.kind ?? null, progress: hist?.progress ?? 0 };
  }

  const authorFull = row.author_id
    ? await q1<Row>(`select ${AUTHOR_COLS} from authors au where au.id = $1`, [row.author_id])
    : null;
  const card = mapCard(row);
  const comments = await getSetting("comments.policy");
  const description = row.seo_description || row.excerpt;
  return {
    article: {
      ...card,
      status: row.status,
      contentHtml: row.content_html,
      contentHtmlAm: row.content_html_am,
      toc: tocFromHtml(row.content_html),
      tocAm: row.content_html_am ? tocFromHtml(row.content_html_am) : [],
      tags: tagRows.map((t) => ({ slug: t.slug, name: t.name, nameAm: t.name_am })),
      authorFull: authorFull ? mapAuthor(authorFull) : null,
      sponsor: row.sponsor_name
        ? { name: row.sponsor_name, url: row.sponsor_url, disclosure: row.sponsor_disclosure }
        : null,
      scholarship:
        row.kind === "scholarship"
          ? { deadline: card.scholarshipDeadline, url: row.scholarship_url }
          : null,
      seo: {
        title: row.seo_title || row.title,
        description: String(description).slice(0, 170),
        canonical: row.canonical_url,
        noindex: row.noindex || !isLive,
        ogImage: card.cover?.url ?? null,
      },
      revision: row.revision,
      related: relatedRows.map(mapCard),
      neighbors: { prev: mini(prev), next: mini(next) },
      viewer,
      commentsEnabled: comments.enabled && isLive,
    },
  };
}

// ── Counting reads ──────────────────────────────────────────────────────────

export { deviceFromUa } from "./traffic.server";

/** Count a read once per visitor per 30 minutes; ignore crawlers and unpublished previews. */
export async function recordArticleView(
  ctx: Ctx,
  articleId: string,
  input: { visitor?: string | null; referrer?: string | null; lang?: string | null } = {},
): Promise<{ counted: boolean }> {
  if (isBot(ctx.userAgent)) return { counted: false };
  const a = await q1<{ slug: string }>(
    `select slug from articles a where a.id = $1 and ${PUBLIC}`,
    [articleId],
  );
  if (!a) return { counted: false };
  const counted = await recordPageView(ctx, {
    entityType: "article",
    entityId: articleId,
    path: `/blog/${a.slug}`,
    ...input,
  });
  if (!counted) return { counted: false };
  await run(`update articles set view_count = view_count + 1 where id = $1`, [articleId]);
  if (ctx.user) {
    await run(
      `insert into reading_history (user_id, entity_type, entity_id) values ($1, 'article', $2)
       on conflict (user_id, entity_type, entity_id) do update set view_count = reading_history.view_count + 1, last_viewed_at = now()`,
      [ctx.user.id, articleId],
    );
  }
  return { counted: true };
}
