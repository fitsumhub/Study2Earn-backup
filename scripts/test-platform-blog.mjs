/**
 * Platform blog tests: authoring workflow per role, review queue, scheduling, slug redirects,
 * revisions, public reads/filters/home feed, view counting, comments + moderation, reactions,
 * bookmarks, reading progress, reports and notifications.
 *
 *   npm run test:platform-blog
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
    results.push(
      `  FAIL ${name}\n         ${(e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e) || e}`,
    );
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
async function rejects(fn, code, status) {
  try {
    await fn();
  } catch (e) {
    assert(e && e.name === "ApiError", `expected ApiError, got ${e && e.name}: ${e && e.message}`);
    if (code) eq(e.code, code, "error code");
    if (status) eq(e.status, status, "error status");
    return e;
  }
  throw new Error(`expected rejection${code ? ` (${code})` : ""}`);
}

const { q, q1, run } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const A = await import("@/server/services/articles.server");
const blog = await import("@/server/services/blog.server");
const eng = await import("@/server/services/engagement.server");
const notif = await import("@/server/services/notifications.server");
const { invalidateCache } = await import("@/server/services/cache.server");
const { setSetting } = await import("@/server/services/settings.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

let n = 0;
const ctx = (who, over = {}) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "10.0.0.1",
    ipHash: `iphash-${++n}`,
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
    token: who?.token ?? null,
    secure: false,
    origin: "http://localhost:3002",
    ...over,
  };
};
const login = (email, password) => users.login(ctx(null), { email, password });
const body = (words = 220, extra = "") =>
  `<h2>Plan your week</h2><p>${"Study hard and practice past papers every single week. ".repeat(Math.ceil(words / 10))}</p>${extra}`;
const cat = async (slug) => (await q1("select id from categories where slug = $1", [slug])).id;
const save = (who, input) => A.saveArticle(ctx(who), who.user, input);
/** Pretend an hour has passed (keeps comment ordering; gets past the per-user speed limit). */
const age = () => run("update comments set created_at = created_at - interval '1 hour'");

const editor = await login("editor@study2earn.et", "editor123");
const admin = await login("admin@study2earn.et", "admin123");
const author = await login("author@study2earn.et", "author123");
const contrib = await login("contributor@study2earn.et", "contributor123");
const student = await login("selamawit@aau.edu.et", "student123");
const other = await login("yonas@ju.edu.et", "student123");
const study = await cat("study-skills");
const exitCat = await cat("exit-exam-tips");

const t0 = Date.now();
let main; // the editor's flagship article

// ── authoring: editor ───────────────────────────────────────────────────────

await check("editor publishes: slug, stats, tags de-duplicated, searchable, public", async () => {
  main = await save(editor, {
    action: "publish",
    title: "How to Study for Finals",
    contentHtml: body(),
    categoryId: study,
    tags: ["exam tips", "Study Skills", "exam tips"],
  });
  eq(main.status, "published");
  eq(main.slug, "how-to-study-for-finals");
  eq(main.revision, 1);
  const row = await q1(
    "select reading_minutes, word_count, author_id, created_by, published_at from articles where id = $1",
    [main.id],
  );
  assert(row.word_count >= 200 && row.reading_minutes >= 1, "stats computed");
  assert(row.author_id, "author profile attached");
  eq(row.created_by, editor.user.id);
  assert(row.published_at, "published_at set");
  const tags = (
    await q(
      "select t.slug from article_tags x join tags t on t.id = x.tag_id where x.article_id = $1 order by 1",
      [main.id],
    )
  ).map((t) => t.slug);
  eq(tags.join(","), "exam-tips,study-skills");
  assert(
    await q1("select 1 as x from search_docs where entity_type = 'article' and entity_id = $1", [
      main.id,
    ]),
    "indexed for search",
  );
  const list = await blog.listArticles({});
  assert(
    list.items.some((i) => i.slug === main.slug),
    "visible in the public list",
  );
});

await check(
  "content is sanitised: scripts, handlers and javascript: links never reach readers",
  async () => {
    const r = await save(editor, {
      action: "publish",
      title: "Security Probe Article",
      categoryId: study,
      contentHtml: body(
        40,
        `<script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">click</a><iframe src="https://evil"></iframe><img src="/api/files/0a1b2c3d-1111-4222-8333-444455556666" alt="ok"><p style="position:fixed;text-align:center">styled</p>`,
      ),
    });
    const html = (await q1("select content_html from articles where id = $1", [r.id])).content_html;
    assert(
      !/<script|onerror|javascript:|<iframe|position:fixed/i.test(html),
      `unsafe markup survived: ${html.slice(0, 300)}`,
    );
    assert(html.includes('src="/api/files/0a1b2c3d'), "our own file URLs are kept");
    assert(html.includes("text-align:center"), "alignment is kept");
  },
);

await check("slugs: reserved words and Amharic-only titles get safe unique slugs", async () => {
  const w = await save(editor, {
    action: "save",
    title: "Write",
    contentHtml: body(30),
    categoryId: study,
  });
  assert(w.slug !== "write" && w.slug.startsWith("write-"), `reserved slug avoided: ${w.slug}`);
  const am = await save(editor, {
    action: "save",
    title: "የዩኒቨርሲቲ ፈተና ዝግጅት መመሪያ",
    contentHtml: body(30),
    categoryId: study,
  });
  assert(/^article-[a-z0-9]+$/.test(am.slug), `fallback slug: ${am.slug}`);
  const dup = await save(editor, {
    action: "save",
    title: "How to Study for Finals",
    contentHtml: body(30),
    categoryId: study,
  });
  assert(
    dup.slug.startsWith("how-to-study-for-finals-") && dup.slug !== main.slug,
    `unique slug: ${dup.slug}`,
  );
});

await check(
  "validation: titles, empty bodies and categories are refused before publishing",
  async () => {
    await rejects(
      () => save(editor, { action: "save", title: "Hey", contentHtml: body(30) }),
      "invalid_title",
      400,
    );
    await rejects(
      () =>
        save(editor, {
          action: "publish",
          title: "A Fine Title Here",
          contentHtml: "<p>short</p>",
          categoryId: study,
        }),
      "too_short",
      400,
    );
    await rejects(
      () => save(editor, { action: "publish", title: "A Fine Title Here", contentHtml: body(40) }),
      "no_category",
      400,
    );
    await rejects(
      () =>
        save(editor, {
          action: "publish",
          title: "A Fine Title Here",
          contentHtml: body(40),
          categoryId: "00000000-0000-4000-8000-000000000000",
        }),
      "bad_category",
      400,
    );
    await rejects(
      () =>
        save(editor, {
          action: "save",
          title: "Sponsored thing",
          contentHtml: body(40),
          kind: "sponsored",
        }),
      "sponsor_required",
      400,
    );
    await rejects(
      () =>
        save(editor, { action: "save", title: "Too long body", contentHtml: "x".repeat(400_001) }),
      "too_long",
      413,
    );
  },
);

await check("sponsored and scholarship articles carry their extra fields", async () => {
  const s = await save(editor, {
    action: "publish",
    title: "Sponsored: Laptop Deals for Students",
    contentHtml: body(40),
    categoryId: study,
    kind: "sponsored",
    sponsorName: "Acme Laptops",
    sponsorUrl: "https://acme.example/deals",
    sponsorDisclosure: "Paid partnership with Acme Laptops.",
  });
  const home = await blog.getArticle(ctx(null), s.slug);
  eq(home.article.sponsor.name, "Acme Laptops");
  eq(home.article.sponsor.url, "https://acme.example/deals");
  const sc = await save(editor, {
    action: "publish",
    title: "Fully Funded Masters Scholarship",
    contentHtml: body(40),
    categoryId: study,
    kind: "scholarship",
    scholarshipDeadline: "2099-03-31",
    scholarshipUrl: "https://scholarships.example/apply",
  });
  const got = await blog.getArticle(ctx(null), sc.slug);
  eq(got.article.scholarship.deadline, "2099-03-31", "date kept as a plain string");
  eq(got.article.scholarship.url, "https://scholarships.example/apply");
  await save(editor, {
    action: "save",
    title: "Bad Scholarship",
    contentHtml: body(40),
    kind: "scholarship",
    scholarshipUrl: "javascript:alert(1)",
  }).then(async (b) => {
    eq((await A.getArticleForEdit(editor.user, b.id)).scholarshipUrl, null, "unsafe url dropped");
  });
});

// ── authoring: other roles ──────────────────────────────────────────────────

await check(
  "author: publishes own work but cannot feature, noindex, sponsor or edit others",
  async () => {
    const r = await save(author, {
      action: "publish",
      title: "An Author's Own Article",
      contentHtml: body(),
      categoryId: exitCat,
      featured: true,
      noindex: true,
      canonicalUrl: "https://evil.example/x",
      kind: "sponsored",
      sponsorName: "Sneaky Inc",
    });
    eq(r.status, "published");
    const e = await A.getArticleForEdit(author.user, r.id);
    eq(e.featured, false, "featured ignored");
    eq(e.noindex, false, "noindex ignored");
    eq(e.canonicalUrl, null, "canonical ignored");
    eq(e.kind, "article", "sponsored kind refused");
    eq(e.sponsorName, null);
    await rejects(
      () =>
        save(author, {
          id: main.id,
          action: "save",
          title: "Hijacked Title Here",
          contentHtml: body(),
        }),
      "forbidden",
      403,
    );
    await rejects(() => A.getArticleForEdit(author.user, main.id), "forbidden", 403);
    await rejects(() => A.setFeatured(ctx(author), author.user, r.id, true), "forbidden", 403);
    const mine = await A.listAdminArticles(author.user, {});
    assert(
      mine.items.length >= 1 && mine.items.every((i) => i.createdByName === author.user.name),
      "authors only list their own",
    );
    const all = await A.listAdminArticles(editor.user, {});
    assert(all.total > mine.total, "editors see everything");
  },
);

await check(
  "students write drafts with their own pictures only, and cannot publish themselves",
  async () => {
    const draft = { action: "save", title: "Student Draft Title", contentHtml: body(40) };
    const d = await save(student, draft);
    eq(d.status, "draft");
    await rejects(
      () => save(student, { ...draft, id: d.id, action: "publish", categoryId: study }),
      undefined,
    );
    for (const src of [
      "https://example.com/swap-me.jpg",
      "/api/files/00000000-0000-4000-8000-000000000000",
    ])
      await rejects(
        () => save(student, { ...draft, id: d.id, contentHtml: body(40, `<img src="${src}">`) }),
        "bad_image",
        400,
      );
    const list = await A.listAdminArticles(student.user, {});
    assert(
      list.items.every((i) => i.id === d.id),
      "students only see their own",
    );
    await A.deleteArticle(ctx(student), student.user, d.id);
  },
);

await check(
  "a writer's change to a live article shows only after an admin approves it",
  async () => {
    const fields = {
      title: "Live Article By A Student",
      contentHtml: body(200),
      categoryId: study,
    };
    const d = await save(student, { ...fields, action: "submit" });
    await A.reviewArticle(ctx(admin), admin.user, d.id, "approve");
    const live = async () => (await A.getArticleForEdit(admin.user, d.id)).title;
    const change = { ...fields, id: d.id, title: "Live Article, Edited", action: "submit" };

    await rejects(() => save(student, { ...change, action: "save" }), "forbidden", 403);
    const r = await save(student, change);
    eq(r.status, "published");
    eq(await live(), fields.title, "readers still see the approved version");
    const waiting = await A.listAdminArticles(admin.user, { status: "pending" });
    eq(waiting.items.find((i) => i.id === d.id)?.editStatus, "pending");
    await rejects(
      () => A.reviewArticleEdit(ctx(student), student.user, d.id, "approve"),
      "forbidden",
      403,
    );

    await A.reviewArticleEdit(ctx(admin), admin.user, d.id, "reject", "Please keep the old title");
    eq(await live(), fields.title);
    const sentBack = (await A.getArticleForEdit(student.user, d.id)).edit;
    eq(sentBack.status, "rejected");
    eq(sentBack.reason, "Please keep the old title");

    await save(student, change);
    await A.reviewArticleEdit(ctx(admin), admin.user, d.id, "approve");
    eq(await live(), "Live Article, Edited");
    eq((await A.getArticleForEdit(admin.user, d.id)).edit, null);
    await A.deleteArticle(ctx(admin), admin.user, d.id);
  },
);

await check("admin can pause submissions and block one writer", async () => {
  const C = await import("../src/server/services/submission-controls.server.ts");
  const draft = { action: "save", title: "Blocked Draft Title", contentHtml: body(40) };
  const set = (change) => C.saveSubmissionControls(ctx(admin), admin.user, change);
  await rejects(() => C.getSubmissionControls(student.user), "forbidden", 403);
  await rejects(() => C.getSubmissionControls(editor.user), "forbidden", 403);

  await set({ writerId: student.user.id, blocked: true });
  const state = await C.getSubmissionControls(admin.user, student.user.id);
  eq(state.writer.blocked, true);
  eq(state.blocked.map((w) => w.id).join(), student.user.id);
  eq(await C.canSubmitNow(student.user), false);
  await rejects(() => save(student, draft), "submissions_closed", 403);
  eq((await C.getSubmissionControls(admin.user, editor.user.id)).writer, null, "staff");

  await set({ writerId: student.user.id, blocked: false });
  eq(await C.canSubmitNow(student.user), true);
  await set({ enabled: false });
  await rejects(() => save(student, draft), "submissions_closed", 403);
  eq(await C.canSubmitNow(editor.user), true, "pausing never stops staff");
  await set({ enabled: true });
});

let pendingId;
await check(
  "contributor: saves drafts, submits for review, cannot publish; links are nofollow",
  async () => {
    const d = await save(contrib, {
      action: "save",
      title: "My First Submission",
      contentHtml: body(220, '<p><a href="https://example.org/ref">a source</a></p>'),
      categoryId: study,
    });
    eq(d.status, "draft");
    assert(
      (await q1("select content_html from articles where id = $1", [d.id])).content_html.includes(
        "nofollow ugc",
      ),
      "ugc rel on external links",
    );
    await rejects(
      () =>
        save(contrib, {
          id: d.id,
          action: "publish",
          title: "My First Submission",
          contentHtml: body(220),
          categoryId: study,
        }),
      "forbidden",
      403,
    );
    await rejects(
      () =>
        save(contrib, {
          id: d.id,
          action: "submit",
          title: "My First Submission",
          contentHtml: body(30),
          categoryId: study,
        }),
      "too_short",
      400,
    );
    const s = await save(contrib, {
      id: d.id,
      action: "submit",
      title: "My First Submission",
      contentHtml: body(220),
      categoryId: study,
    });
    eq(s.status, "pending");
    pendingId = d.id;
    const note = (await notif.listNotifications(editor.user, { unreadOnly: true })).items.find(
      (x) => x.kind === "article.submitted",
    );
    assert(note && note.body === "My First Submission", "editors are told");
    await rejects(
      () =>
        save(contrib, {
          id: "00000000-0000-4000-8000-000000000000",
          action: "save",
          title: "Ghost article",
          contentHtml: body(30),
        }),
      "not_found",
      404,
    );
  },
);

await check(
  "contributor: can't touch featured/SEO fields, others' articles, or published work",
  async () => {
    await rejects(
      () =>
        save(contrib, {
          id: main.id,
          action: "save",
          title: "Hijack Attempt Here",
          contentHtml: body(),
        }),
      "forbidden",
      403,
    );
    const d = await save(contrib, {
      action: "save",
      title: "Tries SEO Fields",
      contentHtml: body(40),
      featured: true,
      noindex: true,
      seoTitle: "Buy pills",
      canonicalUrl: "https://spam.example",
    });
    const e = await A.getArticleForEdit(contrib.user, d.id);
    eq(e.featured, false);
    eq(e.noindex, false);
    eq(e.seoTitle, null);
    eq(e.canonicalUrl, null);
    await rejects(() => A.deleteArticle(ctx(contrib), contrib.user, pendingId), "forbidden", 403); // pending: only an editor can pull it
    await A.deleteArticle(ctx(contrib), contrib.user, d.id); // own draft: fine
    await rejects(() => A.getArticleForEdit(contrib.user, d.id), "not_found", 404);
  },
);

await check("submission rules: pending cap and the admin switch are enforced", async () => {
  for (let i = 0; i < 2; i++) {
    const d = await save(contrib, {
      action: "save",
      title: `Extra Submission Number ${i + 2}`,
      contentHtml: body(220),
      categoryId: study,
    });
    await save(contrib, {
      id: d.id,
      action: "submit",
      title: `Extra Submission Number ${i + 2}`,
      contentHtml: body(220),
      categoryId: study,
    });
  }
  const over = await save(contrib, {
    action: "save",
    title: "One Submission Too Many",
    contentHtml: body(220),
    categoryId: study,
  });
  await rejects(
    () =>
      save(contrib, {
        id: over.id,
        action: "submit",
        title: "One Submission Too Many",
        contentHtml: body(220),
        categoryId: study,
      }),
    "too_many_pending",
    429,
  );
  await setSetting("blog.submissions", { enabled: false }, null);
  await rejects(
    () => save(contrib, { action: "save", title: "Closed For Business", contentHtml: body(40) }),
    "submissions_closed",
    403,
  );
  await setSetting("blog.submissions", { enabled: true, blockedUserIds: [contrib.user.id] }, null);
  await rejects(
    () =>
      save(contrib, {
        id: over.id,
        action: "save",
        title: "Blocked Writer Here",
        contentHtml: body(40),
      }),
    "submissions_closed",
    403,
  );
  await setSetting("blog.submissions", { enabled: true, blockedUserIds: [] }, null);
  await A.deleteArticle(ctx(contrib), contrib.user, over.id);
});

await check(
  "review: approve publishes + notifies; reject needs a reason, notifies, and reopens for edits",
  async () => {
    await rejects(
      () => A.reviewArticle(ctx(contrib), contrib.user, pendingId, "approve"),
      "forbidden",
      403,
    );
    await rejects(
      () => A.reviewArticle(ctx(editor), editor.user, pendingId, "reject", "no"),
      "reason_required",
      400,
    );
    const rej = await A.reviewArticle(
      ctx(editor),
      editor.user,
      pendingId,
      "reject",
      "Needs sources and a clearer introduction.",
    );
    eq(rej.status, "rejected");
    const note = (await notif.listNotifications(contrib.user)).items.find(
      (x) => x.kind === "article.rejected",
    );
    assert(note && note.body.includes("sources"), "writer sees the reason");
    const row = await A.getArticleForEdit(contrib.user, pendingId);
    eq(row.rejectReason, "Needs sources and a clearer introduction.");
    const fixed = await save(contrib, {
      id: pendingId,
      action: "save",
      title: "My First Submission",
      contentHtml: body(230),
      categoryId: study,
    });
    eq(fixed.status, "draft", "editing a rejected article reopens it");
    await save(contrib, {
      id: pendingId,
      action: "submit",
      title: "My First Submission",
      contentHtml: body(230),
      categoryId: study,
    });
    const ok = await A.reviewArticle(ctx(editor), editor.user, pendingId, "approve");
    eq(ok.status, "published");
    await rejects(
      () => A.reviewArticle(ctx(editor), editor.user, pendingId, "approve"),
      "not_pending",
      409,
    );
    const live = await blog.getArticle(ctx(null), "my-first-submission");
    assert(live.article, "now public");
    assert(
      (await notif.listNotifications(contrib.user)).items.some(
        (x) => x.kind === "article.published",
      ),
      "writer told it's live",
    );
    await rejects(
      () =>
        save(contrib, {
          id: pendingId,
          action: "save",
          title: "Editing Published Work",
          contentHtml: body(230),
        }),
      "forbidden",
      403,
    );
  },
);

await check("auto-approve mode publishes contributor submissions instantly", async () => {
  await setSetting("blog.submissions", { approvalMode: "auto" }, null);
  const d = await save(contrib, {
    action: "save",
    title: "Auto Approved Piece Here",
    contentHtml: body(220),
    categoryId: study,
  });
  const s = await save(contrib, {
    id: d.id,
    action: "submit",
    title: "Auto Approved Piece Here",
    contentHtml: body(220),
    categoryId: study,
  });
  eq(s.status, "published");
  await setSetting("blog.submissions", { approvalMode: "manual" }, null);
});

// ── scheduling, slugs, revisions, trash ─────────────────────────────────────

await check("scheduling: invisible until its time, then published by the scheduler", async () => {
  const when = new Date(Date.now() + 2 * 3_600_000).toISOString();
  await rejects(
    () =>
      save(editor, {
        action: "schedule",
        title: "Scheduled Post Title",
        contentHtml: body(40),
        categoryId: study,
        publishAt: new Date(Date.now() - 1000).toISOString(),
      }),
    "bad_schedule",
    400,
  );
  const s = await save(editor, {
    action: "schedule",
    title: "Scheduled Post Title",
    contentHtml: body(40),
    categoryId: study,
    publishAt: when,
  });
  eq(s.status, "scheduled");
  assert(
    !(await blog.listArticles({})).items.some((i) => i.slug === s.slug),
    "not in the public list yet",
  );
  eq(await blog.getArticle(ctx(null), s.slug), null, "not reachable by URL either");
  assert(
    (await blog.getArticle(ctx(editor), s.slug)).article.seo.noindex,
    "editor preview is noindex",
  );
  eq(await A.promoteScheduled(), 0, "nothing due yet");
  await run("update articles set publish_at = now() - interval '5 minutes' where id = $1", [s.id]);
  eq(await A.promoteScheduled(), 1);
  const live = await blog.getArticle(ctx(null), s.slug);
  eq(live.article.status, "published");
  assert(
    Math.abs(new Date(live.article.publishedAt) - Date.now()) < 10 * 60_000,
    "published_at is the scheduled time",
  );
  assert(
    (await notif.listNotifications(editor.user)).items.some(
      (x) => x.kind === "article.published" && x.title.includes("scheduled"),
    ),
    "creator told",
  );
  const viaPublish = await save(editor, {
    action: "publish",
    title: "Publish Later Via Date",
    contentHtml: body(40),
    categoryId: study,
    publishAt: when,
  });
  eq(viaPublish.status, "scheduled", "publish with a future date schedules instead");
});

await check("changing a published slug leaves a 301 redirect, collapsing chains", async () => {
  const r = await save(editor, {
    action: "publish",
    title: "Redirect Source Article",
    contentHtml: body(40),
    categoryId: study,
  });
  const old = r.slug;
  await save(editor, {
    id: r.id,
    action: "publish",
    title: "Redirect Source Article",
    contentHtml: body(40),
    categoryId: study,
    slug: "redirect-target",
  });
  const hit = await blog.getArticle(ctx(null), old);
  eq(hit.redirect, "/blog/redirect-target");
  await save(editor, {
    id: r.id,
    action: "publish",
    title: "Redirect Source Article",
    contentHtml: body(40),
    categoryId: study,
    slug: "final-destination",
  });
  eq(
    (await blog.getArticle(ctx(null), old)).redirect,
    "/blog/final-destination",
    "chain collapsed",
  );
  eq((await blog.getArticle(ctx(null), "redirect-target")).redirect, "/blog/final-destination");
  assert(
    (await blog.getArticle(ctx(null), "final-destination")).article,
    "new address serves the article",
  );
  eq(
    (await q1("select hits from redirects where from_path = $1", ["/blog/" + old])).hits >= 1,
    true,
    "hits counted",
  );
  eq(await blog.getArticle(ctx(null), "never-existed"), null);
});

await check(
  "revisions: every content change is kept, and any revision can be restored",
  async () => {
    const r = await save(editor, {
      action: "publish",
      title: "Revision Tracked Piece",
      contentHtml: body(40),
      categoryId: study,
    });
    const r2 = await save(editor, {
      id: r.id,
      action: "publish",
      title: "Revision Tracked Piece",
      contentHtml: body(60),
      categoryId: study,
      note: "Expanded",
    });
    eq(r2.revision, 2);
    const same = await save(editor, {
      id: r.id,
      action: "publish",
      title: "Revision Tracked Piece",
      contentHtml: body(60),
      categoryId: study,
    });
    eq(same.revision, 2, "no change → no new revision");
    const revs = await A.listRevisions(editor.user, r.id);
    eq(revs.length, 2);
    eq(revs[0].revision, 2);
    eq(revs[0].note, "Expanded");
    const first = revs[1];
    const restored = await A.restoreRevision(ctx(editor), editor.user, r.id, first.id);
    eq(restored.revision, 3);
    const e = await A.getArticleForEdit(editor.user, r.id);
    assert(
      e.contentHtml.length <
        (
          await q1(
            "select content_html from article_revisions where article_id = $1 and revision = 2",
            [r.id],
          )
        ).content_html.length,
      "content went back to the shorter version",
    );
    await rejects(
      () =>
        A.restoreRevision(ctx(editor), editor.user, r.id, "00000000-0000-4000-8000-000000000000"),
      "not_found",
      404,
    );
    await rejects(() => A.listRevisions(contrib.user, r.id), "forbidden", 403);
  },
);

await check("trash: deleting hides from readers and search; editors can restore", async () => {
  const r = await save(editor, {
    action: "publish",
    title: "To Be Trashed Soon",
    contentHtml: body(40),
    categoryId: study,
  });
  assert(await blog.getArticle(ctx(null), r.slug), "live first");
  await A.deleteArticle(ctx(editor), editor.user, r.id);
  eq(await blog.getArticle(ctx(null), r.slug), null);
  eq(
    await q1("select 1 as x from search_docs where entity_id = $1", [r.id]),
    null,
    "removed from search",
  );
  assert(
    (await A.listAdminArticles(editor.user, { trash: true })).items.some((i) => i.id === r.id),
    "shows in trash",
  );
  await rejects(() => A.restoreArticle(ctx(contrib), contrib.user, r.id), "forbidden", 403);
  await A.restoreArticle(ctx(editor), editor.user, r.id);
  eq(
    (await A.getArticleForEdit(editor.user, r.id)).status,
    "draft",
    "restored as a draft, not auto-published",
  );
});

await check("drafts: visible only to their writer and editors", async () => {
  const d = await save(author, {
    action: "save",
    title: "Private Draft Work",
    contentHtml: body(40),
  });
  eq(await blog.getArticle(ctx(null), d.slug), null, "anonymous");
  eq(await blog.getArticle(ctx(other), d.slug), null, "another student");
  eq(await blog.getArticle(ctx(contrib), d.slug), null, "another writer");
  const own = await blog.getArticle(ctx(author), d.slug);
  assert(own.article && own.article.seo.noindex, "owner preview (noindex)");
  assert((await blog.getArticle(ctx(editor), d.slug)).article, "editor");
  assert(
    !(await blog.listArticles({ q: "Private Draft" })).items.length,
    "never in the public list",
  );
});

// ── public reads ────────────────────────────────────────────────────────────

await check("lists: category, tag, author, text filters, sorting and pagination", async () => {
  const byCat = await blog.listArticles({ category: "exit-exam-tips" });
  assert(byCat.items.length >= 1 && byCat.items.every((i) => i.category.slug === "exit-exam-tips"));
  const byTag = await blog.listArticles({ tag: "exam-tips" });
  assert(byTag.items.some((i) => i.slug === main.slug));
  const byQ = await blog.listArticles({ q: "finals" });
  assert(byQ.items.some((i) => i.slug === main.slug));
  const noLike = await blog.listArticles({ q: "100%" });
  eq(noLike.items.length, 0, "LIKE wildcards in the query are neutralised");
  const authorSlug = (await blog.getArticle(ctx(null), main.slug)).article.author.slug;
  assert((await blog.listArticles({ author: authorSlug })).items.length >= 1);
  const p1 = await blog.listArticles({ pageSize: 3, page: 1 });
  const p2 = await blog.listArticles({ pageSize: 3, page: 2 });
  eq(p1.items.length, 3);
  assert(p1.items[0].id !== p2.items[0].id && p1.pageCount >= 3);
  const oldest = await blog.listArticles({ sort: "oldest", pageSize: 3 });
  assert(
    new Date(oldest.items[0].publishedAt) <= new Date(oldest.items[1].publishedAt),
    "oldest first",
  );
  const latest = await blog.listArticles({ sort: "latest", pageSize: 3 });
  assert(
    new Date(latest.items[0].publishedAt) >= new Date(latest.items[1].publishedAt),
    "newest first",
  );
  eq((await blog.listArticles({ pageSize: 9999 })).pageSize, 48, "page size is capped");
  const cats = await blog.listCategories();
  assert(
    cats.length === 7 && cats.find((c) => c.slug === "study-skills").count >= 3,
    "category counts",
  );
  assert((await blog.listTags(5)).length >= 1);
  assert(await blog.getTag("exam-tips"), "tag lookup");
  eq(await blog.getTag("nope-nope"), null);
  assert((await blog.listAuthors()).length >= 2);
});

let heroBefore;
await check(
  "home feed: hero, latest without the hero, no invented 'trending', real scholarships",
  async () => {
    invalidateCache("blog:");
    const home = await blog.getBlogHome();
    assert(home.hero && home.hero.featured, "a featured article leads");
    assert(!home.latest.some((a) => a.id === home.hero.id), "hero not repeated in latest");
    eq(home.trending.length, 0, "no engagement yet → no trending section");
    assert(
      home.scholarships.length >= 1 && home.scholarships[0].kind === "scholarship",
      "open scholarships",
    );
    assert(home.categories.length === 7 && home.stats.articles >= 5 && home.stats.authors >= 2);
    heroBefore = home.hero.id;
    assert(heroBefore !== main.id, "an unfeatured article doesn't lead");
    await A.setFeatured(ctx(editor), editor.user, main.id, true);
    eq(
      (await blog.getBlogHome()).hero.id,
      main.id,
      "featuring the newest article puts it first (and the cache was refreshed)",
    );
    await A.setFeatured(ctx(editor), editor.user, main.id, false);
    eq((await blog.getBlogHome()).hero.id, heroBefore, "unfeaturing restores the previous lead");
  },
);

await check("article page data: tags, author, related, neighbours, SEO, toc", async () => {
  const { article } = await blog.getArticle(ctx(null), main.slug);
  eq(article.title, "How to Study for Finals");
  assert(article.toc.length >= 1 && article.toc[0].id, "table of contents with ids");
  eq(article.tags.length, 2);
  assert(article.authorFull && article.authorFull.articleCount >= 1);
  assert(
    article.related.length >= 1 && article.related.every((r) => r.id !== article.id),
    "related excludes itself",
  );
  eq(article.seo.title, "How to Study for Finals");
  eq(article.seo.noindex, false);
  eq(article.viewer, null, "anonymous has no viewer state");
  eq(article.commentsEnabled, true);
  assert(article.neighbors.prev || article.neighbors.next, "has a neighbour");
  const seeded = await blog.getArticle(ctx(null), "how-to-prepare-for-the-exit-exam-in-8-weeks");
  assert(seeded.article.titleAm, "the carried-over article keeps its Amharic title");
});

// ── views ───────────────────────────────────────────────────────────────────

await check(
  "views: counted once per visitor per 30 minutes; crawlers, drafts and previews don't count",
  async () => {
    const c1 = ctx(null);
    eq(
      (
        await blog.recordArticleView(c1, main.id, {
          visitor: "v1",
          referrer: "https://t.me/somechannel/12",
        })
      ).counted,
      true,
    );
    eq(
      (await blog.recordArticleView(c1, main.id, { visitor: "v1" })).counted,
      false,
      "same visitor again",
    );
    eq(
      (await blog.recordArticleView(ctx(null, { ipHash: "other-ip" }), main.id, { visitor: "v2" }))
        .counted,
      true,
      "different visitor",
    );
    eq(
      (
        await blog.recordArticleView(
          ctx(null, { userAgent: "Googlebot/2.1 (+http://www.google.com/bot.html)" }),
          main.id,
          { visitor: "bot" },
        )
      ).counted,
      false,
      "crawler",
    );
    const draft = await save(author, {
      action: "save",
      title: "Unpublished Counting Test",
      contentHtml: body(40),
    });
    eq(
      (await blog.recordArticleView(ctx(null), draft.id, { visitor: "v3" })).counted,
      false,
      "draft",
    );
    eq((await q1("select view_count from articles where id = $1", [main.id])).view_count, 2);
    const pv = await q1(
      "select referrer_host, device from page_views where entity_id = $1 order by id limit 1",
      [main.id],
    );
    eq(pv.referrer_host, "t.me");
    eq(pv.device, "desktop");
    eq(
      (
        await blog.recordArticleView(
          ctx(student, { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile" }),
          main.id,
        )
      ).counted,
      true,
    );
    eq(
      (
        await q1("select view_count from reading_history where user_id = $1 and entity_id = $2", [
          student.user.id,
          main.id,
        ])
      ).view_count,
      1,
      "signed-in reads feed the history",
    );
    eq(
      (
        await q1("select device from page_views where user_id = $1 order by id desc limit 1", [
          student.user.id,
        ])
      ).device,
      "mobile",
    );
  },
);

// ── comments ────────────────────────────────────────────────────────────────

let c1;
await check(
  "comments: post, reply (one level), counts, notifications, duplicates and speed limit",
  async () => {
    c1 = await eng.addComment(ctx(student), student.user, {
      articleId: main.id,
      body: "This was really helpful, thank you!",
    });
    eq(c1.status, "visible");
    eq(c1.author.name, student.user.name);
    const reply = await eng.addComment(ctx(other), other.user, {
      articleId: main.id,
      body: "Agreed — the weekly plan works.",
      parentId: c1.id,
    });
    eq(reply.parentId, c1.id);
    // While both comments are fresh: duplicates and rapid-fire posting are refused.
    await rejects(
      () =>
        eng.addComment(ctx(other), other.user, {
          articleId: main.id,
          body: "Agreed — the weekly plan works.",
          parentId: c1.id,
        }),
      "duplicate",
      409,
    );
    await rejects(
      () =>
        eng.addComment(ctx(other), other.user, {
          articleId: main.id,
          body: "Another one straight away",
        }),
      "too_fast",
      429,
    );
    await age();
    const nested = await eng.addComment(ctx(student), student.user, {
      articleId: main.id,
      body: "Glad it helps both of us.",
      parentId: reply.id,
    });
    eq(nested.parentId, c1.id, "replies to replies attach to the top-level comment");
    eq((await q1("select comment_count from articles where id = $1", [main.id])).comment_count, 3);
    assert(
      (await notif.listNotifications(student.user)).items.some((x) => x.kind === "comment.reply"),
      "reply author notified",
    );
    assert(
      (await notif.listNotifications(editor.user)).items.some((x) => x.kind === "comment.new"),
      "article creator notified of top-level comment",
    );
    await rejects(
      () => eng.addComment(ctx(student), student.user, { articleId: main.id, body: "x" }),
      "too_short",
      400,
    );
    await rejects(
      () =>
        eng.addComment(ctx(student), student.user, {
          articleId: "00000000-0000-4000-8000-000000000000",
          body: "Hello there",
        }),
      "not_found",
      404,
    );
    const draft = await save(author, {
      action: "save",
      title: "Comment On Draft Test",
      contentHtml: body(40),
    });
    await rejects(
      () =>
        eng.addComment(ctx(student), student.user, {
          articleId: draft.id,
          body: "Can I comment here?",
        }),
      "not_found",
      404,
    );
    const list = await eng.listComments(ctx(null), main.id);
    eq(list.total, 3);
    assert(list.items[0].createdAt <= list.items[1].createdAt, "oldest first");
  },
);

await check(
  "comments: HTML is stripped, links hold a comment for review, moderators approve",
  async () => {
    await age();
    const x = await eng.addComment(ctx(other), other.user, {
      articleId: main.id,
      body: "<script>alert(1)</script>Nice <b>post</b>",
    });
    eq(x.body, "Nice post");
    await age();
    const spam = await eng.addComment(ctx(other), other.user, {
      articleId: main.id,
      body: "Cheap pills here http://spam.example and https://spam2.example now",
    });
    eq(spam.status, "pending");
    eq(
      (await eng.listComments(ctx(null), main.id)).items.some((c) => c.id === spam.id),
      false,
      "hidden from the public",
    );
    eq(
      (await eng.listComments(ctx(other), main.id)).items.some((c) => c.id === spam.id),
      true,
      "…but the poster sees it",
    );
    eq(
      (await eng.listComments(ctx(editor), main.id)).items.some((c) => c.id === spam.id),
      true,
      "…and moderators",
    );
    assert(
      (await notif.listNotifications(editor.user)).items.some((x) => x.kind === "comment.held"),
      "moderators notified",
    );
    const queue = await eng.listCommentsAdmin(editor.user, { status: "pending" });
    assert(queue.items.some((c) => c.id === spam.id));
    await rejects(() => eng.listCommentsAdmin(student.user, {}), "forbidden", 403);
    await rejects(
      () => eng.moderateComment(ctx(student), student.user, spam.id, "approve"),
      "forbidden",
      403,
    );
    await eng.moderateComment(ctx(editor), editor.user, spam.id, "spam");
    eq((await q1("select status from comments where id = $1", [spam.id])).status, "spam");
    await eng.moderateComment(ctx(editor), editor.user, spam.id, "approve");
    eq(
      (await eng.listComments(ctx(null), main.id)).items.some((c) => c.id === spam.id),
      true,
      "approved → public",
    );
    eq(
      (await q1("select comment_count from articles where id = $1", [main.id])).comment_count,
      5,
      "count follows moderation",
    );
    await eng.moderateComment(ctx(editor), editor.user, spam.id, "hide");
    eq((await q1("select comment_count from articles where id = $1", [main.id])).comment_count, 4);
    await setSetting("comments.policy", { moderation: "all" }, null);
    await age();
    eq(
      (
        await eng.addComment(ctx(other), other.user, {
          articleId: main.id,
          body: "Held because moderation is on",
        })
      ).status,
      "pending",
    );
    eq(
      (
        await eng.addComment(ctx(editor), editor.user, {
          articleId: main.id,
          body: "Moderators skip the queue",
        })
      ).status,
      "visible",
    );
    await setSetting("comments.policy", { moderation: "auto", enabled: false }, null);
    await rejects(
      () =>
        eng.addComment(ctx(student), student.user, {
          articleId: main.id,
          body: "Comments are off now",
        }),
      "comments_closed",
      403,
    );
    await setSetting("comments.policy", { enabled: true }, null);
  },
);

await check("comments: edit window, ownership, likes, delete cascades to replies", async () => {
  await run("update comments set created_at = now() where id = $1", [c1.id]); // earlier tests aged it
  const e = await eng.editComment(student.user, c1.id, "Edited: really helpful!");
  eq(e.body, "Edited: really helpful!");
  await rejects(() => eng.editComment(other.user, c1.id, "Not yours to edit"), "forbidden", 403);
  await run("update comments set created_at = now() - interval '20 minutes' where id = $1", [
    c1.id,
  ]);
  await rejects(() => eng.editComment(student.user, c1.id, "Too late now"), "too_late", 403);
  const like = await eng.toggleCommentLike(other.user, c1.id);
  eq(like.liked, true);
  eq(like.likeCount, 1);
  eq((await eng.toggleCommentLike(other.user, c1.id)).likeCount, 0, "toggles back off");
  await eng.toggleCommentLike(other.user, c1.id);
  eq(
    (await eng.listComments(ctx(other), main.id)).items.find((c) => c.id === c1.id).likedByViewer,
    true,
  );
  await rejects(() => eng.deleteComment(ctx(other), other.user, c1.id), "forbidden", 403);
  const before = (await q1("select count(*)::int n from comments where article_id = $1", [main.id]))
    .n;
  await eng.deleteComment(ctx(student), student.user, c1.id);
  const after = (await q1("select count(*)::int n from comments where article_id = $1", [main.id]))
    .n;
  assert(after < before - 1, `replies removed with their parent (${before} → ${after})`);
  await rejects(() => eng.deleteComment(ctx(student), student.user, c1.id), "not_found", 404);
});

// ── reactions, bookmarks, progress ──────────────────────────────────────────

await check("reactions: one per person, switchable, removable, counted", async () => {
  eq((await eng.setArticleReaction(student.user, main.id, "like")).count, 1);
  eq((await eng.setArticleReaction(other.user, main.id, "helpful")).count, 2);
  const sw = await eng.setArticleReaction(student.user, main.id, "insightful");
  eq(sw.count, 2, "switching doesn't double count");
  eq((await blog.getArticle(ctx(student), main.slug)).article.viewer.reaction, "insightful");
  eq((await eng.setArticleReaction(student.user, main.id, null)).count, 1);
  await rejects(() => eng.setArticleReaction(student.user, main.id, "love"), "bad_reaction", 400);
  await rejects(
    () => eng.setArticleReaction(student.user, "00000000-0000-4000-8000-000000000000", "like"),
    "not_found",
    404,
  );
});

await check("bookmarks and progress persist per account and show up on the article", async () => {
  eq((await eng.setBookmark(student.user, "article", main.id, true)).count, 1);
  eq((await eng.setBookmark(student.user, "article", main.id, true)).count, 1, "idempotent");
  eq((await eng.setBookmark(other.user, "article", main.id, true)).count, 2);
  await eng.saveReadingProgress(student.user, main.id, 0.62);
  const v = (await blog.getArticle(ctx(student), main.slug)).article.viewer;
  eq(v.bookmarked, true);
  eq(v.progress, 0.62);
  eq(
    (await blog.getArticle(ctx(contrib), main.slug)).article.viewer.bookmarked,
    false,
    "per-account",
  );
  eq((await eng.setBookmark(student.user, "article", main.id, false)).bookmarked, false);
  eq((await q1("select bookmark_count from articles where id = $1", [main.id])).bookmark_count, 1);
  await rejects(
    () => eng.setBookmark(student.user, "article", "00000000-0000-4000-8000-000000000000", true),
    "not_found",
    404,
  );
  const draft = await save(author, {
    action: "save",
    title: "Bookmark Draft Test",
    contentHtml: body(40),
  });
  await rejects(() => eng.setBookmark(student.user, "article", draft.id, true), "not_found", 404);
  await eng.saveReadingProgress(student.user, main.id, 7);
  eq(
    (await blog.getArticle(ctx(student), main.slug)).article.viewer.progress,
    1,
    "progress is clamped to 0–1",
  );
});

await check("trending appears only once there is real engagement", async () => {
  invalidateCache("blog:");
  const home = await blog.getBlogHome();
  assert(
    home.trending.length >= 1 && home.trending[0].id === main.id,
    "the engaged article trends",
  );
  assert(
    home.trending.every(
      (a) => a.viewCount + a.reactionCount + a.commentCount + a.bookmarkCount > 0,
    ),
    "nothing without engagement",
  );
});

// ── reports ─────────────────────────────────────────────────────────────────

await check("reports: filed once per person, staff notified, resolved with feedback", async () => {
  await eng.createReport(ctx(student), student.user, {
    entityType: "article",
    entityId: main.id,
    reason: "incorrect",
    details: "<b>Date</b> in paragraph 2 looks wrong",
  });
  await rejects(
    () =>
      eng.createReport(ctx(student), student.user, {
        entityType: "article",
        entityId: main.id,
        reason: "spam",
      }),
    "already_reported",
    409,
  );
  await rejects(
    () =>
      eng.createReport(ctx(student), student.user, {
        entityType: "article",
        entityId: "00000000-0000-4000-8000-000000000000",
        reason: "spam",
      }),
    "not_found",
    404,
  );
  await rejects(
    () =>
      eng.createReport(ctx(student), student.user, {
        entityType: "user",
        entityId: main.id,
        reason: "spam",
      }),
    "bad_entity",
    400,
  );
  assert(
    (await notif.listNotifications(editor.user)).items.some((x) => x.kind === "report.new"),
    "moderators notified",
  );
  const list = await eng.listReports(editor.user, { status: "open" });
  const rep = list.items.find((r) => r.entityId === main.id);
  assert(
    rep && rep.entityTitle === "How to Study for Finals" && rep.entityLink === `/blog/${main.slug}`,
    "report resolves its target",
  );
  eq(rep.details, "Date in paragraph 2 looks wrong", "details sanitised");
  await rejects(() => eng.listReports(student.user, {}), "forbidden", 403);
  await rejects(
    () => eng.resolveReport(ctx(student), student.user, rep.id, "resolved"),
    "forbidden",
    403,
  );
  await eng.resolveReport(ctx(editor), editor.user, rep.id, "resolved", "Fixed the date.");
  eq(
    (await eng.listReports(editor.user, { status: "open" })).items.some((r) => r.id === rep.id),
    false,
  );
  assert(
    (await notif.listNotifications(student.user)).items.some(
      (x) => x.kind === "report.closed" && x.body === "Fixed the date.",
    ),
    "reporter hears back",
  );
  await age();
  const cm = await eng.addComment(ctx(editor), editor.user, {
    articleId: main.id,
    body: "A comment someone will report",
  });
  await eng.createReport(ctx(other), other.user, {
    entityType: "comment",
    entityId: cm.id,
    reason: "inappropriate",
  });
  eq(
    (await eng.listCommentsAdmin(editor.user, {})).items.find((c) => c.id === cm.id).reports,
    1,
    "comment queue shows report counts",
  );
  await eng.moderateComment(ctx(editor), editor.user, cm.id, "hide");
  eq(
    (await q1("select status from reports where entity_id = $1", [cm.id])).status,
    "resolved",
    "moderating closes its reports",
  );
});

await check("notifications: list, unread count, mark read", async () => {
  const before = await notif.listNotifications(editor.user);
  assert(before.unread >= 3 && before.items.length >= 3);
  const first = before.items.find((i) => !i.read);
  eq(await notif.markRead(editor.user, [first.id]), before.unread - 1);
  eq(await notif.markRead(editor.user, "all"), 0);
  eq((await notif.listNotifications(editor.user, { unreadOnly: true })).items.length, 0);
  eq((await notif.listNotifications(other.user, { pageSize: 5 })).pageSize, 5);
  assert(
    !(await notif.listNotifications(other.user)).items.some((i) =>
      i.title.includes("Moderators skip"),
    ),
    "per-user",
  );
});

console.log(results.join("\n"));
const total = results.length;
console.log(`\n${total - failed}/${total} passed in ${Date.now() - t0}ms`);
process.exit(failed ? 1 : 0);
