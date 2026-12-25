/**
 * Studio (CMS) service tests: who may open what, dashboard numbers from real rows, badges, the
 * audit log, taxonomy management (slug redirects, title refresh on rename, in-use protection,
 * merges), redirects (normalising, loops, protected paths, resolution + hit counting), settings
 * validation per role, promotions (rules, scheduling, tracking) and the media library.
 *
 *   npm run test:platform-cms
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-cms-"));
for (const k of [
  "S3_BUCKET",
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_REGION",
  "S3_PATH_STYLE",
  "S2E_STORAGE",
])
  delete process.env[k];

const { makeTextPdf, makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q, q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const files = await import("@/server/services/files.server");
const S = await import("@/server/services/exam-submissions.server");
const X = await import("@/server/services/exams.server");
const A = await import("@/server/services/articles.server");
const D = await import("@/server/services/dashboard.server");
const T = await import("@/server/services/taxonomy-admin.server");
const SEO = await import("@/server/services/seo-admin.server");
const P = await import("@/server/services/promotions.server");
const M = await import("@/server/services/media.server");
const { getSetting } = await import("@/server/services/settings.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

let n = 0;
const ctx = (who, over = {}) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "10.0.0.9",
    ipHash: `iphash-${++n}`,
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
    token: who?.token ?? null,
    secure: false,
    origin: "http://localhost:3002",
    ...over,
  };
};
const login = (email, password) => users.login(ctx(null), { email, password });
const admin = await login("admin@study2earn.et", "admin123");
const editor = await login("editor@study2earn.et", "editor123");
const author = await login("author@study2earn.et", "author123");
const contributor = await login("contributor@study2earn.et", "contributor123");
const student = await login("selamawit@aau.edu.et", "student123");

async function upPdf(who, label) {
  const bytes = makeTextPdf([`CMS test paper ${label}`, "Answer all questions."], 2);
  const c = ctx(who);
  const slot = await files.startUpload(c, who.user, {
    purpose: "exam-pdf",
    filename: `${label}.pdf`,
    size: bytes.length,
  });
  await files.receiveLocalUpload(c, slot.token, new Response(bytes).body);
  return files.finalizeUpload(c, who.user, { token: slot.token });
}
const idOf = async (table, slug) =>
  (await q1(`select id from ${table} where slug = $1`, [slug])).id;
const AAU = await idOf("universities", "addis-ababa-university");

const t0 = Date.now();
const st = {};

// ── access ──────────────────────────────────────────────────────────────────

await check("studio access: students can't open it; contributors+ can", async () => {
  eq(await D.canUseStudio(student.user), false);
  eq(await D.canUseStudio(null), false);
  for (const who of [contributor, author, editor, admin])
    eq(await D.canUseStudio(who.user), true, who.user.role);
  await rejects(() => D.getDashboard(student.user, 30), "forbidden", 403);
});

await check("badges: pending submissions are counted only for those who review them", async () => {
  const f = await upPdf(student, "badge");
  st.pending = await S.submitExam(ctx(student), student.user, {
    fileId: f.id,
    universityId: AAU,
    courseName: "Badge Course",
    yearStart: 2022,
    semester: "1",
    examType: "final",
    language: "en",
  });
  eq(st.pending.status, "pending");
  const ed = await D.getCmsBadges(editor.user);
  assert(ed.pendingExams >= 1, "editor sees the pending paper");
  const co = await D.getCmsBadges(contributor.user);
  eq(
    co.pendingExams + co.pendingArticles + co.pendingComments + co.openReports,
    0,
    "contributor sees no queues",
  );
});

// ── dashboard ───────────────────────────────────────────────────────────────

await check(
  "dashboard: traffic series, prev-period comparison, top content, sources/devices/languages",
  async () => {
    const art = await q1(
      `select id, slug, title from articles where status = 'published' order by published_at desc limit 1`,
    );
    const f = await upPdf(editor, "dash");
    st.exam = await S.submitExam(ctx(editor), editor.user, {
      fileId: f.id,
      universityId: AAU,
      courseName: "Dashboard Statistics",
      yearStart: 2021,
      semester: "2",
      examType: "midterm",
      language: "en",
    });
    const ins = (entity, id, session, daysAgo, extra = {}) =>
      run(
        `insert into page_views (path, entity_type, entity_id, session_id, referrer_host, device, lang, created_at) values ($1,$2,$3,$4,$5,$6,$7, now() - ($8::int * interval '1 day'))`,
        [
          `/${entity}/x`,
          entity,
          id,
          session,
          extra.ref ?? null,
          extra.device ?? "mobile",
          extra.lang ?? "en",
          daysAgo,
        ],
      );
    await ins("article", art.id, "v1", 0, { ref: "google.com" });
    await ins("article", art.id, "v2", 1, { ref: "google.com", device: "desktop" });
    await ins("article", art.id, "v1", 2, { lang: "am" });
    await ins("exam", st.exam.id, "v3", 0, { ref: "t.me" });
    await ins("article", art.id, "old", 10); // previous 7-day period
    await run(`insert into downloads (exam_id, kind) values ($1, 'paper'), ($1, 'paper')`, [
      st.exam.id,
    ]);

    const d = await D.getDashboard(editor.user, 7);
    eq(d.days, 7);
    eq(d.traffic.series.length, 7, "one point per day");
    eq(d.traffic.views, 4);
    eq(d.traffic.visitors, 3, "distinct sessions");
    eq(d.traffic.prevViews, 1);
    eq(d.traffic.series.at(-1).views, 2, "today = 2 views");
    eq(d.topArticles[0].id, art.id);
    eq(d.topArticles[0].views, 3);
    const ex = d.topExams.find((x) => x.id === st.exam.id);
    assert(ex && ex.views === 1 && ex.downloads === 2, `exam stats: ${JSON.stringify(ex)}`);
    eq(d.sources[0].host, "google.com");
    eq(d.sources[0].views, 2);
    assert(
      d.devices.some((x) => x.device === "desktop" && x.views === 1),
      "devices",
    );
    assert(
      d.languages.some((x) => x.lang === "am" && x.views === 1),
      "languages",
    );
    assert(d.totals.articles >= 1 && d.totals.exams >= 1 && d.totals.downloads >= 2, "totals");
    eq(d.recent, undefined, "editors don't get the audit feed");
    const bad = await D.getDashboard(editor.user, 12345);
    eq(bad.days, 30, "unknown ranges fall back to 30 days");
  },
);

await check(
  "dashboard: writers get their own article counts but no site analytics; admins get the audit feed",
  async () => {
    await A.saveArticle(ctx(contributor), contributor.user, {
      action: "save",
      title: "My contributor draft",
      contentHtml: "<p>Hello</p>",
    });
    const c = await D.getDashboard(contributor.user, 30);
    eq(c.mine.draft, 1);
    eq(c.totals, undefined);
    eq(c.traffic, undefined);
    const a = await D.getDashboard(admin.user, 30);
    assert(Array.isArray(a.recent) && a.recent.length > 0, "admin sees recent activity");
    assert(typeof a.recent[0].at === "string" && a.recent[0].at.endsWith("Z"), "ISO dates");
  },
);

await check("audit log: administrators only, filterable", async () => {
  await rejects(() => D.listAuditEntries(editor.user, {}), "forbidden", 403);
  const all = await D.listAuditEntries(admin.user, {});
  assert(all.total > 0);
  const subs = await D.listAuditEntries(admin.user, { action: "exam." });
  assert(
    subs.items.length > 0 && subs.items.every((x) => x.action.startsWith("exam.")),
    "prefix filter",
  );
});

// ── taxonomy ────────────────────────────────────────────────────────────────

await check("taxonomy: permissions per list", async () => {
  await rejects(() => T.listTaxonomy(author.user, { kind: "university" }), "forbidden", 403);
  await rejects(
    () => T.saveTaxonomy(ctx(contributor), contributor.user, { kind: "tag", name: "Nope" }),
    "forbidden",
    403,
  );
  const list = await T.listTaxonomy(editor.user, { kind: "university", q: "addis ababa" });
  assert(
    list.items.some((x) => x.slug === "addis-ababa-university" && x.usage >= 1),
    "usage counted",
  );
});

await check(
  "taxonomy: create with auto slug, duplicate names refused, slug change leaves a redirect",
  async () => {
    const u = await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "university",
      name: "Studio Test University",
      shortName: "STU",
      city: "Hawassa",
    });
    eq(u.slug, "studio-test-university");
    eq(u.shortName, "STU");
    st.uni = u;
    await rejects(
      () =>
        T.saveTaxonomy(ctx(editor), editor.user, {
          kind: "university",
          name: "studio test university",
        }),
      "duplicate",
      409,
    );
    const renamed = await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "university",
      id: u.id,
      name: u.name,
      slug: "studio-u",
    });
    eq(renamed.slug, "studio-u");
    const red = await q1(
      `select to_path from redirects where from_path = '/past-exams/university/studio-test-university'`,
    );
    eq(red?.to_path, "/past-exams/university/studio-u");
    eq(renamed.city, "Hawassa", "untouched fields are kept");
  },
);

await check(
  "taxonomy: renaming a university / course refreshes generated exam titles but keeps hand-written ones",
  async () => {
    const course = await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "course",
      name: "Studio Algebra",
      code: "Math 777",
    });
    const f1 = await upPdf(editor, "t1");
    const f2 = await upPdf(editor, "t2");
    const e1 = await S.submitExam(ctx(editor), editor.user, {
      fileId: f1.id,
      universityId: st.uni.id,
      courseId: course.id,
      yearStart: 2022,
      semester: "1",
      examType: "final",
      language: "en",
    });
    const e2 = await S.submitExam(ctx(editor), editor.user, {
      fileId: f2.id,
      universityId: st.uni.id,
      courseId: course.id,
      yearStart: 2021,
      semester: "1",
      examType: "quiz",
      language: "en",
      title: "Hand-written title for the quiz",
    });
    assert(
      (await q1(`select title from exams where id = $1`, [e1.id])).title.includes("STU"),
      "generated title uses the short name",
    );
    await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "university",
      id: st.uni.id,
      name: "Studio Test University",
      shortName: "STUX",
    });
    const t1 = (await q1(`select title from exams where id = $1`, [e1.id])).title;
    assert(t1.includes("STUX") && !t1.includes("STU)"), `refreshed: ${t1}`);
    eq(
      (await q1(`select title from exams where id = $1`, [e2.id])).title,
      "Hand-written title for the quiz",
    );
    await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "course",
      id: course.id,
      name: "Studio Linear Algebra",
      code: "Math 778",
    });
    const r1 = await q1(`select title, course_name, course_code from exams where id = $1`, [e1.id]);
    eq(r1.course_name, "Studio Linear Algebra");
    eq(r1.course_code, "MATH 778");
    assert(r1.title.startsWith("Studio Linear Algebra (MATH 778)"), r1.title);
    const doc = await q1(
      `select title from search_docs where entity_type = 'exam' and entity_id = $1`,
      [e1.id],
    );
    eq(doc.title, r1.title, "search index follows");
    st.course = course;
    st.e1 = e1;
  },
);

await check(
  "taxonomy: in-use entries can't be deleted; unused ones can; tags come off their articles",
  async () => {
    const e = await rejects(
      () => T.deleteTaxonomy(ctx(editor), editor.user, "university", st.uni.id),
      "in_use",
      409,
    );
    assert(/Deactivate/.test(e.message));
    const spare = await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "faculty",
      name: "Studio Spare Faculty",
    });
    await T.deleteTaxonomy(ctx(editor), editor.user, "faculty", spare.id);
    eq(await q1(`select 1 as x from faculties where id = $1`, [spare.id]), null);
    const art = await A.saveArticle(ctx(editor), editor.user, {
      action: "save",
      title: "Tagged studio article",
      contentHtml: "<p>x</p>",
      tags: ["Studio Tag Z"],
    });
    const tag = await q1(`select id from tags where slug = 'studio-tag-z'`);
    await T.deleteTaxonomy(ctx(editor), editor.user, "tag", tag.id);
    eq(
      (await q1(`select count(*)::int as n from article_tags where article_id = $1`, [art.id])).n,
      0,
    );
  },
);

await check(
  "taxonomy: deactivate hides from pickers; merge moves papers, deletes the source and redirects",
  async () => {
    const dup = await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "course",
      name: "Studio Algebra Duplicate",
      code: "Math 779",
    });
    const f = await upPdf(editor, "t3");
    const e3 = await S.submitExam(ctx(editor), editor.user, {
      fileId: f.id,
      universityId: st.uni.id,
      courseId: dup.id,
      yearStart: 2020,
      semester: "2",
      examType: "final",
      language: "en",
    });
    const off = await T.saveTaxonomy(ctx(editor), editor.user, {
      kind: "course",
      id: dup.id,
      name: dup.name,
      isActive: false,
    });
    eq(off.isActive, false);
    const picker = await X.getExamTaxonomy();
    assert(
      !picker.courses.some((c) => c.id === dup.id),
      "inactive course hidden from the submit form",
    );
    assert(
      picker.courses.some((c) => c.id === st.course.id),
      "active course still offered",
    );
    const res = await T.mergeTaxonomy(ctx(editor), editor.user, "course", dup.id, st.course.id);
    eq(res.moved, 1);
    const row = await q1(`select course_id, course_name, course_code from exams where id = $1`, [
      e3.id,
    ]);
    eq(row.course_id, st.course.id);
    eq(row.course_name, "Studio Linear Algebra", "denormalised name follows the merge");
    eq(await q1(`select 1 as x from courses where id = $1`, [dup.id]), null);
    eq(
      (
        await q1(`select to_path from redirects where from_path = $1`, [
          `/past-exams/course/${dup.slug}`,
        ])
      )?.to_path,
      `/past-exams/course/${st.course.slug}`,
    );
    await rejects(
      () => T.mergeTaxonomy(ctx(editor), editor.user, "course", st.course.id, st.course.id),
      "same",
      400,
    );
  },
);

await check("taxonomy: authors (authors.manage) can be linked to one account only", async () => {
  const a1 = await T.saveTaxonomy(ctx(editor), editor.user, {
    kind: "author",
    name: "Guest Writer",
    title: "Lecturer",
    twitter: "@guestw",
    userId: student.user.id,
  });
  eq(a1.twitter, "guestw");
  eq(a1.userEmail, "selamawit@aau.edu.et");
  await rejects(
    () =>
      T.saveTaxonomy(ctx(editor), editor.user, {
        kind: "author",
        name: "Guest Writer Two",
        userId: student.user.id,
      }),
    "user_taken",
    409,
  );
  const a2 = await T.saveTaxonomy(ctx(editor), editor.user, {
    kind: "author",
    name: "Bad Link",
    avatarUrl: "javascript:alert(1)",
    website: "https://example.org",
  });
  eq(a2.avatarUrl, null, "unsafe URLs are dropped");
  eq(a2.website, "https://example.org/");
  await rejects(() => T.listTaxonomy(author.user, { kind: "author" }), "forbidden", 403);
});

// ── redirects ───────────────────────────────────────────────────────────────

await check(
  "redirects: normalised, protected paths and loops refused, duplicates refused",
  async () => {
    eq(SEO.normalizePath("blog//Old-Post/?utm=1#x"), "/blog/Old-Post");
    eq(SEO.normalizePath("/"), "/");
    await rejects(
      () =>
        SEO.saveRedirect(ctx(editor), editor.user, { fromPath: "/api/files/x", toPath: "/blog" }),
      "protected_path",
      400,
    );
    await rejects(
      () => SEO.saveRedirect(ctx(editor), editor.user, { fromPath: "/", toPath: "/blog" }),
      "protected_path",
      400,
    );
    await rejects(
      () =>
        SEO.saveRedirect(ctx(editor), editor.user, {
          fromPath: "/x",
          toPath: "javascript:alert(1)",
        }),
      "bad_target",
      400,
    );
    await rejects(
      () => SEO.saveRedirect(ctx(editor), editor.user, { fromPath: "/same/", toPath: "/same" }),
      "loop",
      400,
    );
    const r = await SEO.saveRedirect(ctx(editor), editor.user, {
      fromPath: "/old-guide/",
      toPath: "/blog/new-guide?ref=old",
      statusCode: 308,
    });
    eq(r.fromPath, "/old-guide");
    eq(r.toPath, "/blog/new-guide?ref=old");
    eq(r.statusCode, 308);
    await rejects(
      () =>
        SEO.saveRedirect(ctx(editor), editor.user, {
          fromPath: "/blog/new-guide",
          toPath: "/old-guide",
        }),
      "loop",
      400,
    );
    await rejects(
      () =>
        SEO.saveRedirect(ctx(editor), editor.user, {
          fromPath: "/old-guide",
          toPath: "/elsewhere",
        }),
      "duplicate",
      409,
    );
    await rejects(() => SEO.listRedirects(author.user, {}), "forbidden", 403);
    st.redirect = r;
  },
);

await check(
  "redirects: resolution (case/trailing-slash tolerant), hit counting, switching off, deleting",
  async () => {
    const hit = await SEO.resolveRedirect("/OLD-GUIDE/");
    eq(hit?.to, "/blog/new-guide?ref=old");
    eq(hit?.status, 308);
    eq(await SEO.resolveRedirect("/nothing-here"), null);
    await new Promise((r) => setTimeout(r, 30));
    eq((await q1(`select hits from redirects where id = $1`, [st.redirect.id])).hits, 1);
    await SEO.saveRedirect(ctx(editor), editor.user, {
      id: st.redirect.id,
      fromPath: "/old-guide",
      toPath: "/blog/new-guide",
      isActive: false,
    });
    eq(await SEO.resolveRedirect("/old-guide"), null, "inactive redirects don't fire");
    await SEO.deleteRedirect(ctx(editor), editor.user, st.redirect.id);
    await rejects(
      () => SEO.deleteRedirect(ctx(editor), editor.user, st.redirect.id),
      "not_found",
      404,
    );
  },
);

// ── settings ────────────────────────────────────────────────────────────────

await check(
  "settings: editors manage SEO, only admins the rest; values are validated",
  async () => {
    const ed = await SEO.getSettingsForStudio(editor.user);
    assert(ed["seo.global"] && !ed.features, "editor sees SEO but not features");
    await rejects(() => SEO.getSettingsForStudio(student.user), "forbidden", 403);
    await rejects(
      () => SEO.updateSettings(ctx(editor), editor.user, "features", { premiumEnabled: true }),
      "forbidden",
      403,
    );
    await rejects(
      () =>
        SEO.updateSettings(ctx(editor), editor.user, "seo.global", { ga4MeasurementId: "UA-123" }),
      "invalid_input",
      400,
    );
    await rejects(
      () =>
        SEO.updateSettings(ctx(editor), editor.user, "seo.global", {
          robotsExtra: "Disallow: /tmp\nrm -rf /",
        }),
      "bad_robots",
      400,
    );
    await rejects(
      () => SEO.updateSettings(ctx(editor), editor.user, "seo.global", { surprise: 1 }),
      "invalid_input",
      400,
    );
    const next = await SEO.updateSettings(ctx(editor), editor.user, "seo.global", {
      ga4MeasurementId: "G-TEST12345",
      robotsExtra: "Disallow: /tmp",
    });
    eq(next.ga4MeasurementId, "G-TEST12345");
    eq((await getSetting("seo.global")).robotsExtra, "Disallow: /tmp");
    eq((await SEO.getPublicSiteConfig()).ga4MeasurementId, "G-TEST12345");
    const f = await SEO.updateSettings(ctx(admin), admin.user, "comments.policy", {
      moderation: "all",
    });
    eq(f.moderation, "all");
    await SEO.updateSettings(ctx(admin), admin.user, "comments.policy", { moderation: "auto" });
  },
);

// ── promotions ──────────────────────────────────────────────────────────────

await check(
  "promotions: rules per kind, schedule window, one live promo per placement, tracking",
  async () => {
    await rejects(() => P.listPromotions(author.user), "forbidden", 403);
    await rejects(
      () =>
        P.savePromotion(ctx(editor), editor.user, {
          name: "No title",
          kind: "house",
          placement: "blog_sidebar",
          ctaUrl: "/past-exams",
        }),
      "title_required",
      400,
    );
    await rejects(
      () =>
        P.savePromotion(ctx(editor), editor.user, {
          name: "Bad link",
          kind: "house",
          placement: "blog_sidebar",
          title: "Hi",
          ctaUrl: "javascript:x",
        }),
      "bad_url",
      400,
    );
    await rejects(
      () =>
        P.savePromotion(ctx(editor), editor.user, {
          name: "Sponsor",
          kind: "sponsored",
          placement: "blog_sidebar",
          title: "Hi",
          ctaUrl: "/x",
        }),
      "sponsor_required",
      400,
    );
    await rejects(
      () =>
        P.savePromotion(ctx(editor), editor.user, {
          name: "Ads",
          kind: "adsense",
          placement: "blog_sidebar",
          adsenseSlot: "1234567890",
        }),
      "no_publisher",
      400,
    );
    const live = await P.savePromotion(ctx(editor), editor.user, {
      name: "Submit papers",
      kind: "house",
      placement: "blog_sidebar",
      title: "Share a past paper",
      ctaLabel: "Submit",
      ctaUrl: "/past-exams/submit",
    });
    eq(live.state, "live");
    const future = await P.savePromotion(ctx(editor), editor.user, {
      name: "Next month",
      kind: "house",
      placement: "exams_top",
      title: "Coming soon",
      ctaUrl: "/blog",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    eq(future.state, "scheduled");
    await rejects(
      () =>
        P.savePromotion(ctx(editor), editor.user, {
          name: "Bad dates",
          kind: "house",
          placement: "exams_top",
          title: "x",
          ctaUrl: "/x",
          startsAt: "2026-01-02T00:00:00Z",
          endsAt: "2026-01-01T00:00:00Z",
        }),
      "bad_dates",
      400,
    );
    const got = await P.getPromotionsFor(["blog_sidebar", "exams_top"]);
    eq(got.blog_sidebar?.id, live.id);
    eq(got.exams_top, undefined, "not before its start date");
    await P.trackPromotion(live.id, "impression");
    await P.trackPromotion(live.id, "click");
    const row = await q1(`select impressions, clicks from promotions where id = $1`, [live.id]);
    eq(row.impressions, 1);
    eq(row.clicks, 1);
    await SEO.updateSettings(ctx(editor), editor.user, "seo.global", {
      adsensePublisherId: "ca-pub-1234567890123456",
    });
    const ad = await P.savePromotion(ctx(editor), editor.user, {
      name: "AdSense sidebar",
      kind: "adsense",
      placement: "exam_detail",
      adsenseSlot: "1234567890",
      title: "ignored",
    });
    eq(ad.title, null, "AdSense slots carry no house copy");
    eq((await P.getPromotionsFor(["exam_detail"])).exam_detail?.adsenseSlot, "1234567890");
    await P.deletePromotion(ctx(editor), editor.user, future.id);
  },
);

// ── feeds, server entry ─────────────────────────────────────────────────────

const F = await import("@/server/services/feeds.server");
const { invalidateCache } = await import("@/server/services/cache.server");

await check(
  "feeds: sitemap index + parts follow noindex rules; robots carries studio rules; ads.txt follows the publisher ID",
  async () => {
    const origin = "https://example.test";
    invalidateCache("feeds:");
    const idx = await F.sitemapIndexXml(origin);
    for (const part of F.SITEMAP_PARTS)
      assert(idx.includes(`<loc>${origin}/sitemaps/${part}.xml</loc>`), `index lists ${part}`);
    const pub = await q1(
      `select id, slug from articles where status = 'published' and deleted_at is null and not noindex order by published_at desc limit 1`,
    );
    assert(pub, "the test data has a published article");
    assert(
      (await F.sitemapPartXml("articles", origin)).includes(
        `<loc>${origin}/blog/${pub.slug}</loc>`,
      ),
      "published article listed",
    );
    await run(`update articles set noindex = true where id = $1`, [pub.id]);
    invalidateCache("feeds:");
    assert(
      !(await F.sitemapPartXml("articles", origin)).includes(`/blog/${pub.slug}<`),
      "noindex article left out",
    );
    assert(
      !(await F.rssXml(origin)).includes(`/blog/${pub.slug}<`),
      "noindex article left out of RSS",
    );
    await run(`update articles set noindex = false where id = $1`, [pub.id]);
    invalidateCache("feeds:");
    const rss = await F.rssXml(origin);
    assert(
      rss.includes(`<link>${origin}/blog/${pub.slug}</link>`) && rss.includes('<rss version="2.0"'),
      "RSS lists the article",
    );
    const exam = await q1(
      `select slug from exams where verification_status = 'verified' and deleted_at is null limit 1`,
    );
    if (exam)
      assert(
        (await F.sitemapPartXml("exams", origin)).includes(`/past-exams/${exam.slug}<`),
        "verified exam listed",
      );
    const pending = await q1(
      `select slug from exams where verification_status = 'pending' and deleted_at is null limit 1`,
    );
    if (pending)
      assert(
        !(await F.sitemapPartXml("exams", origin)).includes(`/past-exams/${pending.slug}<`),
        "pending exam left out",
      );
    const robots = await F.robotsTxt(origin);
    assert(robots.includes("# Added in the studio\nDisallow: /tmp"), "studio rules appended");
    assert(
      robots.includes(`Sitemap: ${origin}/sitemap.xml`) && robots.includes("Disallow: /cms"),
      "built-in rules and sitemap",
    );
    eq(await F.adsTxt(), "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
  },
);

await check(
  "promotions: an AdSense unit can still be switched off after the publisher ID is removed",
  async () => {
    const ad = await q1(`select * from promotions where kind = 'adsense' limit 1`);
    await SEO.updateSettings(ctx(editor), editor.user, "seo.global", { adsensePublisherId: "" });
    eq(await F.adsTxt(), null, "no publisher → no ads.txt");
    eq(
      (await P.getPromotionsFor(["exam_detail"])).exam_detail,
      undefined,
      "no publisher → unit not served",
    );
    const input = {
      id: ad.id,
      name: ad.name,
      kind: "adsense",
      placement: ad.placement,
      adsenseSlot: ad.adsense_slot,
    };
    eq(
      (await P.savePromotion(ctx(editor), editor.user, { ...input, isActive: false })).state,
      "off",
    );
    await rejects(
      () => P.savePromotion(ctx(editor), editor.user, { ...input, isActive: true }),
      "no_publisher",
      400,
    );
  },
);

await check(
  "server entry: studio redirects answer before the app, keep the query string, carry security headers",
  async () => {
    await SEO.saveRedirect(ctx(editor), editor.user, {
      fromPath: "/entry-old",
      toPath: "/blog/entry-new",
      statusCode: 301,
    });
    const entry = (await import("../src/server.ts")).default;
    const res = await entry.fetch(new Request("http://localhost/Entry-Old/?utm_source=x"), {}, {});
    eq(res.status, 301);
    eq(res.headers.get("location"), "/blog/entry-new?utm_source=x");
    eq(res.headers.get("x-content-type-options"), "nosniff");
    eq(res.headers.get("x-frame-options"), "SAMEORIGIN");
    eq(res.headers.get("strict-transport-security"), null, "no HSTS on plain http / localhost");
  },
);

await check("server entry: a missing build file or book is a plain 404", async () => {
  const entry = (await import("../src/server.ts")).default;
  for (const path of ["/pdfs/Not%20There.pdf", "/assets/old-chunk.js"]) {
    const res = await entry.fetch(new Request(`http://localhost${path}`), {}, {});
    eq(res.status, 404, path);
    eq(await res.text(), "Not found", path);
    eq(res.headers.get("x-content-type-options"), "nosniff", path);
  }
});

// ── media ───────────────────────────────────────────────────────────────────

await check(
  "media: lists files with where they are used; unused filter; authors see only their own",
  async () => {
    const lib = await M.listMedia(editor.user, { kind: "pdf" });
    const used = lib.items.find((x) => x.uses.some((u) => u.type === "exam" && u.id === st.e1.id));
    assert(used, "the exam PDF shows its exam");
    const orphan = await upPdf(editor, "orphan");
    const unused = await M.listMedia(editor.user, { unused: true });
    assert(
      unused.items.some((x) => x.id === orphan.id),
      "orphan listed as unused",
    );
    assert(!unused.items.some((x) => x.id === used.id), "used file not listed as unused");
    st.orphan = orphan;
    st.usedFile = used;
    const mine = await M.listMedia(author.user, {});
    assert(
      mine.items.every((x) => x.uploadedById === author.user.id),
      "authors only see their uploads",
    );
    await rejects(() => M.listMedia(contributor.user, {}), "forbidden", 403);
  },
);

await check("media: alt text, in-use protection, deleting an unused file removes it", async () => {
  const r = await M.updateMediaAlt(
    ctx(editor),
    editor.user,
    st.orphan.id,
    "  Scanned <b>page</b> ",
  );
  eq(r.alt, "Scanned page");
  await rejects(
    () => M.updateMediaAlt(ctx(author), author.user, st.orphan.id, "x"),
    "forbidden",
    403,
  );
  await rejects(() => M.deleteMedia(ctx(editor), editor.user, st.usedFile.id), "in_use", 409);
  await M.deleteMedia(ctx(editor), editor.user, st.orphan.id);
  eq(await q1(`select 1 as x from files where id = $1`, [st.orphan.id]), null);
});

void q;
await check("site content: saved on the server, validated, no silent overwrites", async () => {
  const C = await import("@/server/services/site-content.server");
  const { DEFAULT_SITE_CONTENT: D } = await import("@/lib/site-content-store");
  const first = await C.getSiteContent();
  eq(first.revision, 0);
  eq(first.content.hero.headline, D.hero.headline);
  const next = { ...D, hero: { ...D.hero, headline: "Server headline" } };
  for (const who of [editor, student]) {
    await rejects(() => C.saveSiteContent(ctx(who), next, 0), "forbidden", 403);
  }
  await rejects(() => C.saveSiteContent(ctx(null), next, 0), "unauthenticated", 401);
  eq((await C.saveSiteContent(ctx(admin), next, 0)).revision, 1);
  eq((await C.getSiteContent()).content.hero.headline, "Server headline");
  await rejects(() => C.saveSiteContent(ctx(admin), D, 0), "stale_content", 409);
  eq((await C.saveSiteContent(ctx(admin), next, 1)).revision, 2);
  for (const bad of [
    { ...D, surprise: 1 },
    { ...D, announcement: { ...D.announcement, linkUrl: "javascript:alert(1)" } },
    { ...D, hero: { ...D.hero, headline: "x".repeat(5000) } },
    { ...D, faqs: Array(61).fill(D.faqs[0]) },
    { hero: D.hero },
  ]) {
    await rejects(() => C.saveSiteContent(ctx(admin), bad, 2), "invalid_content", 400);
  }
});

await check("homepage hero: five scenes, admins manage them, old settings convert", async () => {
  const H = await import("@/lib/platform/hero-card");
  const start = await getSetting("home.hero");
  eq(start.showcase, "rotate");
  eq(start.scenes.map((s) => s.id).join(), H.HERO_SCENE_IDS.join());
  const old = H.normalizeHero({
    showcase: "photo",
    enabled: true,
    imageUrl: "/api/files/11111111-1111-1111-1111-111111111111",
    slides: [],
    scenes: [{ id: "tibeb", title: "Old" }],
  });
  eq(JSON.stringify(old), JSON.stringify(H.DEFAULT_HERO));
  const patch = (p, who = admin) => SEO.updateSettings(ctx(who), who.user, "home.hero", p);
  await rejects(() => patch({ showcase: "ai" }, editor), "forbidden", 403);
  await rejects(() => patch({ showcase: "ai" }, student), "forbidden", 403);
  const scenes = H.DEFAULT_HERO.scenes;
  const first = (change) => ({ scenes: [{ ...scenes[0], ...change }, ...scenes.slice(1)] });
  for (const bad of [
    { showcase: "photo" },
    { showcase: "disco" },
    { slides: [] },
    { scenes: scenes.slice(0, 4) },
    { scenes: [scenes[0], ...scenes.slice(0, 4)] },
    first({ points: ["a"] }),
    first({ title: "" }),
    first({ imageUrl: "https://evil.example/x.png" }),
    first({ imageUrl: "javascript:alert(1)" }),
  ]) {
    await rejects(() => patch(bad), "invalid_input", 400);
  }
  await patch({ showcase: "ai", ...first({ title: "Mine" }) });
  const saved = await getSetting("home.hero");
  eq(saved.showcase, "ai");
  eq(saved.scenes[0].title, "Mine");
});

finish(t0);
