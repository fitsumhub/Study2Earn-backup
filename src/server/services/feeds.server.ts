/**
 * Machine-readable files built from the database: the XML sitemap index and its parts, the RSS
 * feed, robots.txt and ads.txt. Cached briefly per instance; the rules for what is listed match
 * the pages' own noindex rules (thin tag / landing pages and noindex articles stay out).
 */
import { examCourses } from "../../lib/exam-data";
import { libraryBooks } from "../../lib/mock-data";
import { q } from "../db/client.server";
import { maybePromoteScheduled } from "./articles.server";
import { cached } from "./cache.server";
import { getSetting } from "./settings.server";

export const SITEMAP_PARTS = ["pages", "articles", "exams", "topics"] as const;
export type SitemapPart = (typeof SITEMAP_PARTS)[number];

type Entry = {
  path: string;
  lastmod?: string | null;
  changefreq?: "daily" | "weekly" | "monthly";
  priority?: number;
};

const MAX_URLS = 45_000;
const LANDING_MIN_EXAMS = 2; // same threshold as the exam landing pages
const TAG_MIN_ARTICLES = 2; // same threshold as the tag pages

export const xmlEscape = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
const day = (d: unknown) => (d ? new Date(d as string).toISOString().slice(0, 10) : null);

/** Public pages that need no sign-in (sign-in-only pages would only waste crawl budget). */
const STATIC_PAGES: Entry[] = [
  { path: "/", changefreq: "daily", priority: 1 },
  { path: "/blog", changefreq: "daily", priority: 0.95 },
  { path: "/exams", changefreq: "weekly", priority: 0.9 },
  { path: "/library", changefreq: "weekly", priority: 0.9 },
  { path: "/ai-study", changefreq: "weekly", priority: 0.8 },
  { path: "/help", changefreq: "monthly", priority: 0.5 },
  { path: "/contact", changefreq: "monthly", priority: 0.6 },
  { path: "/register", changefreq: "monthly", priority: 0.4 },
  { path: "/login", changefreq: "monthly", priority: 0.3 },
  { path: "/privacy", changefreq: "monthly", priority: 0.2 },
  { path: "/terms", changefreq: "monthly", priority: 0.2 },
];

async function entries(part: SitemapPart): Promise<Entry[]> {
  switch (part) {
    case "pages":
      return [
        ...STATIC_PAGES,
        ...examCourses.map((c) => ({
          path: `/exams/${c.id}`,
          changefreq: "monthly" as const,
          priority: 0.7,
        })),
        ...libraryBooks.map((b) => ({
          path: `/library/read/${b.id}`,
          changefreq: "monthly" as const,
          priority: 0.6,
        })),
      ];
    case "articles": {
      await maybePromoteScheduled();
      const rows = await q<{ slug: string; updated_at: Date; featured: boolean }>(
        `select slug, updated_at, featured from articles
          where status = 'published' and deleted_at is null and not noindex
            and (canonical_url is null or canonical_url = '')
          order by published_at desc limit ${MAX_URLS}`,
      );
      return rows.map((r) => ({
        path: `/blog/${r.slug}`,
        lastmod: day(r.updated_at),
        changefreq: "weekly",
        priority: r.featured ? 0.85 : 0.75,
      }));
    }
    case "exams": {
      const rows = await q<{ slug: string; updated_at: Date }>(
        `select slug, updated_at from exams where verification_status = 'verified' and deleted_at is null
          order by year_start desc, published_at desc nulls last limit ${MAX_URLS}`,
      );
      return rows.map((r) => ({
        path: `/past-exams/${r.slug}`,
        lastmod: day(r.updated_at),
        changefreq: "monthly",
        priority: 0.75,
      }));
    }
    case "topics": {
      const live = `a.status = 'published' and a.deleted_at is null`;
      const exam = `e.verification_status = 'verified' and e.deleted_at is null`;
      const [cats, tags, authors, unis, deps, courses] = await Promise.all([
        q<{ slug: string; at: Date }>(
          `select c.slug, max(a.updated_at) as at from categories c join articles a on a.category_id = c.id and ${live} where c.is_active group by c.slug`,
        ),
        q<{ slug: string; at: Date }>(
          `select t.slug, max(a.updated_at) as at from tags t join article_tags x on x.tag_id = t.id join articles a on a.id = x.article_id and ${live}
            group by t.slug having count(*) >= ${TAG_MIN_ARTICLES}`,
        ),
        q<{ slug: string; at: Date }>(
          `select au.slug, max(a.updated_at) as at from authors au join articles a on a.author_id = au.id and ${live} where au.is_active group by au.slug`,
        ),
        q<{ slug: string; at: Date }>(
          `select u.slug, max(e.updated_at) as at from universities u join exams e on e.university_id = u.id and ${exam} where u.is_active group by u.slug having count(*) >= ${LANDING_MIN_EXAMS}`,
        ),
        q<{ slug: string; at: Date }>(
          `select d.slug, max(e.updated_at) as at from departments d join exams e on e.department_id = d.id and ${exam} where d.is_active group by d.slug having count(*) >= ${LANDING_MIN_EXAMS}`,
        ),
        q<{ slug: string; at: Date }>(
          `select c.slug, max(e.updated_at) as at from courses c join exams e on e.course_id = c.id and ${exam} where c.is_active group by c.slug having count(*) >= ${LANDING_MIN_EXAMS}`,
        ),
      ]);
      const map = (
        rows: Array<{ slug: string; at: Date }>,
        prefix: string,
        priority: number,
      ): Entry[] =>
        rows.map((r) => ({
          path: `${prefix}/${r.slug}`,
          lastmod: day(r.at),
          changefreq: "weekly",
          priority,
        }));
      return [
        ...map(cats, "/blog/category", 0.7),
        ...map(tags, "/blog/tag", 0.5),
        ...map(authors, "/blog/author", 0.5),
        ...map(unis, "/past-exams/university", 0.7),
        ...map(deps, "/past-exams/department", 0.65),
        ...map(courses, "/past-exams/course", 0.65),
      ];
    }
  }
}

export async function sitemapIndexXml(origin: string): Promise<string> {
  const latest = await cached("feeds:latest", 5 * 60_000, async () => {
    const r = await q<{ a: Date | null; e: Date | null }>(
      `select (select max(updated_at) from articles where status = 'published' and deleted_at is null) as a,
              (select max(updated_at) from exams where verification_status = 'verified' and deleted_at is null) as e`,
    );
    return { articles: day(r[0]?.a), exams: day(r[0]?.e) };
  });
  return buildSitemapIndex(origin, {
    articles: latest.articles,
    exams: latest.exams,
    topics: latest.articles ?? latest.exams,
  });
}

/** The index document itself (pure: no database). */
export function buildSitemapIndex(
  origin: string,
  lastmod: Partial<Record<SitemapPart, string | null>>,
): string {
  const body = SITEMAP_PARTS.map(
    (p) =>
      `  <sitemap><loc>${xmlEscape(`${origin}/sitemaps/${p}.xml`)}</loc>${lastmod[p] ? `<lastmod>${lastmod[p]}</lastmod>` : ""}</sitemap>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

export async function sitemapPartXml(part: SitemapPart, origin: string): Promise<string> {
  const list = await cached(`feeds:sitemap:${part}`, 5 * 60_000, () => entries(part));
  const body = list
    .map(
      (e) =>
        `  <url><loc>${xmlEscape(origin + e.path)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ""}${e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : ""}${
          e.priority !== undefined ? `<priority>${e.priority.toFixed(2)}</priority>` : ""
        }</url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** RSS 2.0 feed of the newest published articles. */
export async function rssXml(origin: string): Promise<string> {
  await maybePromoteScheduled();
  const site = await getSetting("site.identity");
  const rows = await cached("feeds:rss", 5 * 60_000, () =>
    q<{
      slug: string;
      title: string;
      excerpt: string;
      published_at: Date;
      author: string | null;
      category: string | null;
      cover_file_id: string | null;
      cover_url: string | null;
    }>(
      `select a.slug, a.title, a.excerpt, a.published_at, au.name as author, c.name as category, a.cover_file_id, a.cover_url
         from articles a left join authors au on au.id = a.author_id left join categories c on c.id = a.category_id
        where a.status = 'published' and a.deleted_at is null and not a.noindex
        order by a.published_at desc limit 30`,
    ),
  );
  const items = rows
    .map((r) => {
      const link = `${origin}/blog/${r.slug}`;
      const cover = r.cover_file_id
        ? `${origin}/api/files/${r.cover_file_id}`
        : r.cover_url && /^https:\/\//i.test(r.cover_url)
          ? r.cover_url
          : null;
      return [
        "    <item>",
        `      <title>${xmlEscape(r.title)}</title>`,
        `      <link>${xmlEscape(link)}</link>`,
        `      <guid isPermaLink="true">${xmlEscape(link)}</guid>`,
        `      <pubDate>${new Date(r.published_at).toUTCString()}</pubDate>`,
        r.author ? `      <dc:creator>${xmlEscape(r.author)}</dc:creator>` : "",
        r.category ? `      <category>${xmlEscape(r.category)}</category>` : "",
        `      <description>${xmlEscape(r.excerpt || "")}</description>`,
        cover ? `      <enclosure url="${xmlEscape(cover)}" type="image/jpeg" length="0" />` : "",
        "    </item>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");
  const last = rows[0]?.published_at
    ? new Date(rows[0].published_at).toUTCString()
    : new Date().toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${xmlEscape(`${site.name} Blog`)}</title>
    <link>${xmlEscape(`${origin}/blog`)}</link>
    <atom:link href="${xmlEscape(`${origin}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <description>${xmlEscape(site.description || site.tagline || site.name)}</description>
    <language>en</language>
    <lastBuildDate>${last}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

/** Built-in rules (kept from the site's previous static robots.txt) plus the studio's extra rules. */
export async function robotsTxt(origin: string): Promise<string> {
  const seo = await getSetting("seo.global");
  return buildRobots(origin, String(seo.robotsExtra ?? ""));
}

/** robots.txt from the built-in rules and the studio's extra lines (pure: no database). */
export function buildRobots(origin: string, extraRules: string): string {
  const base = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /cms",
    "Disallow: /admin",
    "Allow: /api/files/",
    "Disallow: /api/",
    "Disallow: /_serverFn/",
    "Disallow: /dashboard",
    "Disallow: /profile",
    "Disallow: /rewards/claim/",
    "Disallow: /exams/mistakes",
    "Disallow: /past-exams/mine",
    "Disallow: /past-exams/submit",
    "Disallow: /blog/write",
    "Disallow: /reset-password",
    "Disallow: /search?",
  ];
  const extra = extraRules
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return [
    ...base,
    "",
    ...(extra.length ? ["# Added in the studio", ...extra, ""] : []),
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

/** ads.txt for AdSense, or null when no publisher ID is set. */
export async function adsTxt(): Promise<string | null> {
  const id = String((await getSetting("seo.global")).adsensePublisherId ?? "");
  if (!id || !/^ca-pub-\d{10,20}$/.test(id)) return null;
  return `google.com, ${id.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`;
}
