/**
 * Platform core tests: database boot + migrations + seeds, passwords, HTML sanitiser (XSS),
 * rate limiter, settings. Runs against a throw-away in-memory Postgres (PGlite) — never touches
 * the developer's real .data/ folder.
 *
 *   npm run test:platform-core
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const results = [];
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    results.push(`  ok   ${name}`);
  } catch (e) {
    failed++;
    results.push(`  FAIL ${name}\n         ${(e && e.message) || e}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg || "assertion failed");
};
const eq = (a, b, msg) =>
  assert(
    a === b,
    `${msg ?? "expected equal"}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`,
  );

const { getDb, q, q1, run, tx, dbInfo } = await import("@/server/db/client.server");
const { hashPassword, verifyPassword } = await import("@/server/auth/password.server");
const { sanitizeArticleHtml, markdownToHtml, plainText, plainMultiline, tocFromHtml } =
  await import("@/server/html/sanitize.server");
const { rateLimit, resetRateLimits } = await import("@/server/security/ratelimit.server");
const { getSetting, setSetting } = await import("@/server/services/settings.server");
const { slugify, formatAcademicYear, readingMinutes, htmlToText } =
  await import("@/lib/platform/text");
const { roleCan } = await import("@/lib/platform/constants");

const t0 = Date.now();
await check("database boots and runs migrations", async () => {
  const db = await getDb();
  eq(db.dialect, "pglite");
  const v = await q1("select max(version)::int as v from schema_migrations");
  assert(v.v >= 1, "migration recorded");
  eq(dbInfo().hasTrgm, true, "pg_trgm available");
});

await check("schema has every required table", async () => {
  const want = [
    "users",
    "sessions",
    "files",
    "universities",
    "faculties",
    "departments",
    "courses",
    "categories",
    "tags",
    "authors",
    "articles",
    "article_tags",
    "article_revisions",
    "exams",
    "exam_submissions",
    "bookmarks",
    "reading_history",
    "downloads",
    "comments",
    "reactions",
    "reports",
    "notifications",
    "search_docs",
    "search_queries",
    "site_settings",
    "seo_pages",
    "redirects",
    "promotions",
    "audit_logs",
    "page_views",
    "login_attempts",
    "password_resets",
  ];
  const have = new Set(
    (await q("select table_name from information_schema.tables where table_schema='public'")).map(
      (r) => r.table_name,
    ),
  );
  const missing = want.filter((t) => !have.has(t));
  assert(missing.length === 0, `missing tables: ${missing.join(", ")}`);
});

await check("seeds: taxonomy, categories, articles, dev users", async () => {
  const n = async (t) => (await q1(`select count(*)::int n from ${t}`)).n;
  assert((await n("universities")) >= 40, "universities");
  assert((await n("faculties")) >= 8, "faculties");
  assert((await n("departments")) >= 30, "departments");
  assert((await n("courses")) >= 15, "courses");
  eq(await n("categories"), 7);
  eq(await n("articles"), 5, "articles");
  assert((await n("users")) >= 8, "dev users");
  const dep = await q1(
    "select f.slug from departments d join faculties f on f.id=d.faculty_id where d.slug='computer-science'",
  );
  eq(dep.slug, "computing-and-informatics", "department→faculty link");
});

await check("seeded articles are sanitised HTML with tags and reading time", async () => {
  const a = await q1(
    "select * from articles where slug='how-to-prepare-for-the-exit-exam-in-8-weeks'",
  );
  assert(a.content_html.includes("<h2 id="), "headings have ids");
  assert(a.content_html.includes("<blockquote>"), "blockquote kept");
  assert(!/<script|onerror|javascript:/i.test(a.content_html), "no script");
  assert(a.reading_minutes >= 1 && a.word_count > 100, "reading stats");
  eq(a.view_count, 0, "views start at zero (no fake analytics)");
  const tags = await q(
    "select t.slug from article_tags x join tags t on t.id=x.tag_id where x.article_id=$1",
    [a.id],
  );
  assert(tags.length === 4, `tags: ${tags.length}`);
});

await check("search index built for published articles + taxonomy rules", async () => {
  const docs = await q("select entity_type, count(*)::int n from search_docs group by 1");
  const m = Object.fromEntries(docs.map((d) => [d.entity_type, d.n]));
  eq(m.article, 5, "5 article docs");
  assert(m.category >= 5, "categories with articles are searchable");
  assert(m.tag >= 10, "tags with articles are searchable");
  assert(!m.university, "universities with zero exams are NOT searchable (no dead ends)");
  assert(!m.course, "courses with zero exams are NOT searchable");
});

await check("search: english prefix, amharic, and weighting work in SQL", async () => {
  const en = await q(
    "select title from search_docs where tsv @@ to_tsquery('simple','flashc:*') and entity_type='article'",
  );
  assert(en.length >= 1, "prefix search finds 'flashcards'");
  await run(
    `update articles set title_am = 'ለመውጫ ፈተና ዝግጅት' where slug='how-to-prepare-for-the-exit-exam-in-8-weeks'`,
  );
  const { indexArticle } = await import("@/server/services/search-index.server");
  const db = await getDb();
  const a = await q1(
    "select id from articles where slug='how-to-prepare-for-the-exit-exam-in-8-weeks'",
  );
  await indexArticle(db, a.id);
  const am = await q(
    "select title from search_docs where entity_type='article' and (tsv @@ to_tsquery('simple', 'ፈተና:*') or lower(keywords) like '%ፈተና%')",
  );
  assert(am.length >= 1, "Amharic keyword search finds the article");
});

await check("transactions roll back on error", async () => {
  await run("create temp table t_tx (a int)").catch(() => {});
  let threw = false;
  try {
    await tx(async (t) => {
      await t.query("insert into tags (slug, name) values ('rollback-me', 'x')");
      throw new Error("boom");
    });
  } catch {
    threw = true;
  }
  assert(threw, "error propagated");
  eq((await q1("select count(*)::int n from tags where slug='rollback-me'")).n, 0, "rolled back");
});

await check("constraints reject bad data", async () => {
  let err = null;
  try {
    await run("insert into users (email, name, role) values ('x@y.z','X','superuser')");
  } catch (e) {
    err = e;
  }
  assert(err, "invalid role rejected");
  err = null;
  try {
    await run("insert into users (email, name) values ('ADMIN@study2earn.et','dup')");
  } catch (e) {
    err = e;
  }
  assert(err, "case-insensitive duplicate email rejected");
});

await check("passwords: scrypt hash, verify, wrong password, no plaintext", async () => {
  const h = await hashPassword("correct horse battery");
  assert(h.startsWith("scrypt$"), "format");
  assert(!h.includes("correct"), "no plaintext");
  eq(await verifyPassword("correct horse battery", h), true);
  eq(await verifyPassword("wrong", h), false);
  eq(await verifyPassword("x", null), false);
  const h2 = await hashPassword("correct horse battery");
  assert(h !== h2, "unique salt per hash");
  const dev = await q1("select password_hash from users where email='admin@study2earn.et'");
  eq(await verifyPassword("admin123", dev.password_hash), true, "seeded dev admin verifies");
});

await check("sanitiser blocks XSS vectors", async () => {
  const vectors = [
    `<script>alert(1)</script><p>hi</p>`,
    `<img src=x onerror=alert(1)>`,
    `<a href="javascript:alert(1)">x</a>`,
    `<a href="JaVaScRiPt:alert(1)">x</a>`,
    `<iframe src="https://evil.example"></iframe>`,
    `<svg onload=alert(1)></svg>`,
    `<p style="background:url(javascript:alert(1))">x</p>`,
    `<img src="data:text/html;base64,PHNjcmlwdD4=">`,
    `<form action="https://evil.example"><input name=x></form>`,
    `<h2 id="__proto__" onclick="x()">t</h2>`,
    `<object data="x"></object><embed src="x">`,
    `<style>*{display:none}</style>`,
    `<a href="//evil.example/x">proto-relative</a>`,
  ];
  for (const v of vectors) {
    const out = sanitizeArticleHtml(v);
    assert(
      !/<script|<iframe|<svg|<form|<object|<embed|<style|onerror|onload|onclick|javascript:/i.test(
        out,
      ),
      `leaked: ${v} -> ${out}`,
    );
    assert(!/src="data:/i.test(out), `data: image survived: ${out}`);
    assert(!/href="\/\//i.test(out), `protocol-relative link survived: ${out}`);
  }
  const keep = sanitizeArticleHtml(
    `<h2>Title</h2><p><strong>b</strong> <em>i</em> <a href="https://example.org">l</a></p><ul><li>x</li></ul><img src="https://example.org/a.png" alt="a">`,
  );
  assert(
    keep.includes("<strong>b</strong>") && keep.includes("<ul>") && keep.includes('alt="a"'),
    `allowed markup kept: ${keep}`,
  );
  assert(
    keep.includes('rel="noopener noreferrer"') && keep.includes('target="_blank"'),
    "external links hardened",
  );
  assert(keep.includes('loading="lazy"'), "images lazy");
  assert(/<h2 id="title">/.test(keep), `heading id added by us: ${keep}`);
  const ugc = sanitizeArticleHtml(`<a href="https://example.org">l</a>`, { ugc: true });
  assert(ugc.includes("nofollow") && ugc.includes("ugc"), "user-generated links are nofollow/ugc");
  const align = sanitizeArticleHtml(`<p style="text-align:center;color:red;position:fixed">x</p>`);
  assert(
    align.includes("text-align:center") && !/color|position/.test(align),
    `only text-align style survives: ${align}`,
  );
  const h1 = sanitizeArticleHtml(`<h1>Big</h1>`);
  assert(h1.startsWith("<h2"), "h1 demoted to h2 (the page already has one)");
});

await check("sanitiser: toc + markdown conversion + plain text helpers", async () => {
  const html = markdownToHtml("## One\n\ntext\n\n## One\n\n### Sub\n\nmore **bold**");
  const toc = tocFromHtml(html);
  eq(toc.length, 3);
  assert(new Set(toc.map((t) => t.id)).size === 3, "unique heading ids");
  eq(plainText("<b>Hi</b> <script>x</script>there &amp; 5 < 6"), "Hi there & 5 < 6");
  eq(plainMultiline("a\r\n\r\n\r\n\r\nb<i>c</i>"), "a\n\nbc");
});

await check("rate limiter: allows up to the limit, then blocks with retry-after", async () => {
  resetRateLimits();
  for (let i = 0; i < 3; i++) eq(rateLimit("k1", 3, 1000, 1000 + i).ok, true, `hit ${i}`);
  const blocked = rateLimit("k1", 3, 1000, 1010);
  eq(blocked.ok, false);
  assert(blocked.retryAfterSec >= 1, "retry-after set");
  eq(rateLimit("k1", 3, 1000, 2100).ok, true, "window slides");
  eq(rateLimit("other", 3, 1000, 1010).ok, true, "keys are independent");
});

await check("settings: defaults, patch persist, cache invalidation", async () => {
  const d = await getSetting("blog.submissions");
  eq(d.enabled, true);
  eq(d.minWords, 150);
  await setSetting("blog.submissions", { minWords: 99 }, null);
  eq((await getSetting("blog.submissions")).minWords, 99);
  eq((await getSetting("blog.submissions")).enabled, true, "other fields preserved");
});

await check("text helpers: slugs, academic years, reading time", async () => {
  eq(slugify("Logic & Critical Thinking (2nd ed.)"), "logic-and-critical-thinking-2nd-ed");
  eq(slugify("ፈተና"), "", "Ethiopic-only text yields empty slug (callers fall back)");
  eq(formatAcademicYear(2023), "2016 E.C. (2023/24)");
  eq(formatAcademicYear(2023, "am"), "2016 ዓ.ም (2023/24)");
  eq(formatAcademicYear(2099), "2092 E.C. (2099/00)");
  assert(readingMinutes("word ".repeat(450)) === 3, "450 words ≈ 3 min");
  eq(htmlToText("<p>a&nbsp;&amp;<br>b</p>"), "a & b");
});

await check("roles & permissions matrix", async () => {
  eq(roleCan("admin", "audit.view"), true);
  eq(roleCan("editor", "audit.view"), false, "editors cannot read the audit log");
  eq(roleCan("editor", "users.manage"), false);
  eq(roleCan("editor", "exam.manage"), true);
  eq(roleCan("author", "article.write"), true);
  eq(roleCan("author", "exam.manage"), false);
  eq(roleCan("contributor", "article.write"), false, "contributors cannot publish");
  eq(roleCan("contributor", "article.submit"), true);
  eq(roleCan("student", "article.manage"), false);
  eq(roleCan(null, "exam.submit"), false);
});

console.log(results.join("\n"));
console.log(`\n${results.length - failed}/${results.length} passed in ${Date.now() - t0}ms`);
process.exit(failed ? 1 : 0);
