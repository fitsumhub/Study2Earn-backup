/**
 * Authoring side of the blog: drafts, submissions, review, publishing, scheduling, revisions,
 * slug redirects. Every rule that depends on WHO is asking lives here (never in the UI):
 *
 *   editor/admin  (article.manage)  anything, any article
 *   author        (article.write)   own articles, may publish/schedule their own; no SEO overrides,
 *                                   sponsorship, featuring
 *   contributor   (article.submit)  own drafts; can only submit for review (or auto-publish if the
 *                                   site setting says so)
 */
import {
  ARTICLE_KINDS,
  ApiError,
  LIMITS,
  RESERVED_ARTICLE_SLUGS,
  roleCan,
  type ArticleKind,
  type ArticleStatus,
  type SessionUser,
} from "../../lib/platform/constants";
import { countWords, htmlToText, randomSuffix, readingMinutes, safeUrl, slugify, truncate } from "../../lib/platform/text";
import type { AdminArticleRow, ArticleEditorDto, ArticleInputDto, Paged, RevisionDto } from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { getDb, q, q1, run, tx, type Db } from "../db/client.server";
import { addHeadingIds, plainText, sanitizeArticleHtml } from "../html/sanitize.server";
import { audit } from "./audit.server";
import { invalidateCache } from "./cache.server";
import { fileIdsInHtml, publishFiles } from "./files.server";
import { notifyStaff, notifyUser } from "./notifications.server";
import { indexArticle, reindexTaxonomy, removeArticleDoc } from "./search-index.server";
import { getSetting } from "./settings.server";

const can = (u: SessionUser, p: Parameters<typeof roleCan>[1]) => roleCan(u.role, p);

type ArticleRow = {
  id: string;
  slug: string;
  kind: ArticleKind;
  title: string;
  title_am: string | null;
  excerpt: string;
  excerpt_am: string | null;
  content_html: string;
  content_html_am: string | null;
  cover_file_id: string | null;
  cover_url: string | null;
  cover_alt: string | null;
  category_id: string | null;
  author_id: string | null;
  created_by: string | null;
  status: ArticleStatus;
  publish_at: string | null;
  published_at: string | null;
  featured: boolean;
  sponsor_name: string | null;
  sponsor_url: string | null;
  sponsor_disclosure: string | null;
  scholarship_deadline: string | null;
  scholarship_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  noindex: boolean;
  reject_reason: string | null;
  revision: number;
  updated_at: string;
};

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Every writer gets a public author profile (created on first use). */
export async function ensureAuthorProfile(user: SessionUser, db?: Db): Promise<string> {
  const conn = db ?? (await getDb());
  const found = await conn.query<{ id: string }>(`select id from authors where user_id = $1`, [user.id]);
  if (found.rows[0]) return found.rows[0].id;
  const base = slugify(user.name, 50) || "writer";
  let slug = base;
  for (let i = 0; i < 6; i++) {
    const taken = await conn.query(`select 1 from authors where slug = $1`, [slug]);
    if (!taken.rows.length) break;
    slug = `${base}-${randomSuffix(4)}`;
  }
  const ins = await conn.query<{ id: string }>(
    `insert into authors (user_id, slug, name, title) values ($1, $2, $3, $4) returning id`,
    [user.id, slug, user.name, user.role === "contributor" ? "Contributor" : user.role === "student" ? "Student" : null],
  );
  return ins.rows[0].id;
}

async function uniqueSlug(db: Db, base: string, excludeId?: string | null): Promise<string> {
  const root = (base || "article").slice(0, 70);
  let slug = base || `article-${randomSuffix(6)}`;
  for (let i = 0; i < 8; i++) {
    const reserved = (RESERVED_ARTICLE_SLUGS as readonly string[]).includes(slug);
    const r = await db.query(`select 1 from articles where slug = $1 and ($2::uuid is null or id <> $2)`, [slug, excludeId ?? null]);
    if (!reserved && !r.rows.length) return slug;
    slug = `${root}-${randomSuffix(4)}`;
  }
  return `${root.slice(0, 60)}-${randomSuffix(8)}`;
}

function normalizeTags(raw: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of raw ?? []) {
    const name = plainText(String(t), 40).replace(/^#/, "").trim();
    const key = slugify(name, 60) || name.toLowerCase();
    if (name.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= LIMITS.tagsMax) break;
  }
  return out;
}

export async function ensureTag(db: Db, name: string): Promise<string> {
  const slug = slugify(name, 60) || `tag-${randomSuffix(5)}`;
  const r = await db.query<{ id: string }>(
    `insert into tags (slug, name) values ($1, $2) on conflict (slug) do update set name = tags.name returning id`,
    [slug, name],
  );
  return r.rows[0].id;
}

async function addRedirect(db: Db, from: string, to: string, userId: string | null) {
  if (from === to) return;
  await db.query(`delete from redirects where from_path = $1`, [to]); // the new address must not redirect away
  await db.query(
    `insert into redirects (from_path, to_path, status_code, created_by) values ($1, $2, 301, $3)
     on conflict (from_path) do update set to_path = excluded.to_path, is_active = true`,
    [from, to, userId],
  );
  await db.query(`update redirects set to_path = $2 where to_path = $1`, [from, to]); // collapse chains
}

function validDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

// ── Save / submit / publish ─────────────────────────────────────────────────

export type SaveResult = { id: string; slug: string; status: ArticleStatus; revision: number; message: string };

export async function saveArticle(ctx: Ctx, user: SessionUser, input: ArticleInputDto): Promise<SaveResult> {
  const canManage = can(user, "article.manage");
  const canWrite = can(user, "article.write");
  const canSubmit = can(user, "article.submit");
  if (!canManage && !canWrite && !canSubmit) throw new ApiError(403, "forbidden", "You don't have permission to write articles.");
  const submissionOnly = !canManage && !canWrite;
  const settings = await getSetting("blog.submissions");
  if (submissionOnly && (!settings.enabled || settings.blockedUserIds.includes(user.id))) {
    throw new ApiError(403, "submissions_closed", "Article submissions are closed for your account right now.");
  }

  let existing: ArticleRow | null = null;
  if (input.id) {
    existing = await q1<ArticleRow>(`select * from articles where id = $1 and deleted_at is null`, [input.id]);
    if (!existing) throw new ApiError(404, "not_found", "That article no longer exists.");
    if (!canManage) {
      if (existing.created_by !== user.id) throw new ApiError(403, "forbidden", "You can only edit your own articles.");
      const live = existing.status === "published" || existing.status === "scheduled" || existing.status === "archived";
      if (live && !canWrite) {
        throw new ApiError(403, "forbidden", "Published articles can only be changed by an editor. Message the team to request an edit.");
      }
    }
  }
  const own = !existing || existing.created_by === user.id;

  // ── content
  const title = plainText(input.title, LIMITS.titleMax);
  if (title.length < 5) throw new ApiError(400, "invalid_title", "Give the article a title (at least 5 characters).");
  const rawHtml = String(input.contentHtml ?? "");
  if (rawHtml.length > 400_000) throw new ApiError(413, "too_long", "That article is too long. Split it into two parts.");
  const html = sanitizeArticleHtml(rawHtml, { ugc: submissionOnly });
  const text = htmlToText(html);
  const htmlAm = input.contentHtmlAm?.trim() ? sanitizeArticleHtml(String(input.contentHtmlAm).slice(0, 400_000), { ugc: submissionOnly }) : null;
  const textAm = htmlAm ? htmlToText(htmlAm) : "";
  const titleAm = input.titleAm?.trim() ? plainText(input.titleAm, LIMITS.titleMax) : null;
  const excerptRaw = plainText(input.excerpt ?? "", LIMITS.excerptMax);
  const excerpt = excerptRaw || truncate(text, 180);
  const excerptAm = input.excerptAm?.trim() ? plainText(input.excerptAm, LIMITS.excerptMax) : null;

  // ── workflow
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const action = input.action;
  let status: ArticleStatus = existing?.status ?? "draft";
  let publishedAt = existing?.published_at ?? null;
  let publishAt = existing?.publish_at ?? null;
  let rejectReason = existing?.reject_reason ?? null;
  let message = "Draft saved.";

  if (action === "submit" || action === "publish" || action === "schedule") {
    if (text.length < 100) throw new ApiError(400, "too_short", "The article body is nearly empty — write a bit more first.");
    if (!input.categoryId) throw new ApiError(400, "no_category", "Choose a category before sending this out.");
  }
  const mayPublish = canManage || (canWrite && own);
  switch (action) {
    case "save":
      if (status === "rejected") status = "draft";
      break;
    case "submit": {
      if (!canSubmit && !canManage) throw new ApiError(403, "forbidden", "You can't submit articles.");
      if (submissionOnly) {
        const words = countWords(text);
        if (words < settings.minWords) {
          throw new ApiError(400, "too_short", `Submissions need at least ${settings.minWords} words — yours has ${words}.`);
        }
        const pending = await q1<{ n: number }>(
          `select count(*)::int as n from articles where created_by = $1 and status = 'pending' and deleted_at is null and ($2::uuid is null or id <> $2)`,
          [user.id, existing?.id ?? null],
        );
        if ((pending?.n ?? 0) >= settings.maxPendingPerUser) {
          throw new ApiError(429, "too_many_pending", `You already have ${pending!.n} articles waiting for review. Please wait for those first.`);
        }
      }
      if (submissionOnly && settings.approvalMode === "auto") {
        status = "published";
        publishedAt = publishedAt ?? nowIso;
        message = "Published.";
      } else {
        status = "pending";
        message = "Submitted for review. We'll notify you when an editor has looked at it.";
      }
      rejectReason = null;
      break;
    }
    case "publish":
    case "schedule": {
      if (!mayPublish) throw new ApiError(403, "forbidden", "Only authors and editors can publish. Submit it for review instead.");
      const when = input.publishAt ? Date.parse(input.publishAt) : NaN;
      if (action === "schedule" && !(Number.isFinite(when) && when > now + 60_000)) {
        throw new ApiError(400, "bad_schedule", "Pick a publish time at least a minute from now.");
      }
      if (Number.isFinite(when) && when > now + 60_000) {
        status = "scheduled";
        publishAt = new Date(when).toISOString();
        message = "Scheduled.";
      } else {
        status = "published";
        publishedAt = publishedAt ?? nowIso;
        publishAt = null;
        message = existing?.status === "published" ? "Changes published." : "Published.";
      }
      rejectReason = null;
      break;
    }
    case "unpublish":
      if (!mayPublish) throw new ApiError(403, "forbidden", "You can't unpublish this article.");
      status = "draft";
      publishAt = null;
      message = "Moved back to drafts.";
      break;
    case "archive":
      if (!canManage) throw new ApiError(403, "forbidden", "Only editors can archive articles.");
      status = "archived";
      message = "Archived.";
      break;
  }

  // ── fields only editors may set
  const allowedKinds: readonly ArticleKind[] = canManage ? ARTICLE_KINDS : ARTICLE_KINDS.filter((k) => k !== "sponsored");
  const kind: ArticleKind = input.kind && allowedKinds.includes(input.kind) ? input.kind : (existing?.kind ?? "article");
  const featured = canManage ? (input.featured ?? existing?.featured ?? false) : (existing?.featured ?? false);
  const noindex = canManage ? (input.noindex ?? existing?.noindex ?? false) : (existing?.noindex ?? false);
  const canonical = canManage ? safeUrl(input.canonicalUrl ?? existing?.canonical_url) : (existing?.canonical_url ?? null);
  const sponsorName = canManage ? plainText(input.sponsorName ?? existing?.sponsor_name ?? "", 120) || null : (existing?.sponsor_name ?? null);
  const sponsorUrl = canManage ? safeUrl(input.sponsorUrl ?? existing?.sponsor_url) : (existing?.sponsor_url ?? null);
  const sponsorDisclosure = canManage
    ? plainText(input.sponsorDisclosure ?? existing?.sponsor_disclosure ?? "", 300) || null
    : (existing?.sponsor_disclosure ?? null);
  if (kind === "sponsored" && !sponsorName) throw new ApiError(400, "sponsor_required", "Sponsored articles must name the sponsor.");
  // `undefined` = not sent (e.g. restoring a revision) → keep; "" / null = clear.
  const seoTitle =
    canManage && input.seoTitle !== undefined ? plainText(input.seoTitle ?? "", 70) || null : (existing?.seo_title ?? null);
  const seoDescription =
    canManage && input.seoDescription !== undefined
      ? plainText(input.seoDescription ?? "", 170) || null
      : (existing?.seo_description ?? null);

  // ── references
  let categoryId: string | null = input.categoryId ?? existing?.category_id ?? null;
  if (input.categoryId !== undefined) categoryId = input.categoryId || null;
  if (categoryId && !(await q1(`select 1 as x from categories where id = $1 and is_active`, [categoryId]))) {
    throw new ApiError(400, "bad_category", "That category doesn't exist.");
  }
  let coverFileId: string | null = input.coverFileId === undefined ? (existing?.cover_file_id ?? null) : input.coverFileId || null;
  if (coverFileId && coverFileId !== existing?.cover_file_id) {
    const f = await q1<{ kind: string; uploaded_by: string | null }>(`select kind, uploaded_by from files where id = $1`, [coverFileId]);
    if (!f || f.kind !== "image") throw new ApiError(400, "bad_cover", "The cover must be an uploaded image.");
    if (!canManage && f.uploaded_by !== user.id) throw new ApiError(403, "forbidden", "You can only use images you uploaded.");
  }
  // Imported (pre-platform) articles may carry a cover address instead of a file; an explicit
  // `coverFileId: null` removes whichever cover the article has.
  const coverUrl = input.coverFileId === null ? null : (existing?.cover_url ?? null);
  const coverAlt = coverFileId || coverUrl ? plainText(input.coverAlt ?? existing?.cover_alt ?? "", 200) || title : null;
  const tagNames = input.tags === undefined ? undefined : normalizeTags(input.tags);
  const scholarshipDeadline = kind === "scholarship" ? validDate(input.scholarshipDeadline ?? existing?.scholarship_deadline) : null;
  const scholarshipUrl = kind === "scholarship" ? safeUrl(input.scholarshipUrl ?? existing?.scholarship_url) : null;

  const result = await tx(async (t) => {
    // author
    let authorId = existing?.author_id ?? null;
    if (canManage && input.authorId) {
      if (!(await t.query(`select 1 from authors where id = $1 and is_active`, [input.authorId])).rows.length) {
        throw new ApiError(400, "bad_author", "That author doesn't exist.");
      }
      authorId = input.authorId;
    }
    if (!authorId) authorId = await ensureAuthorProfile(user, t);

    // slug
    const wanted = input.slug ? slugify(input.slug, 80) : "";
    let slug = existing?.slug ?? "";
    let renamedFrom: string | null = null;
    if (!existing) {
      slug = await uniqueSlug(t, (canManage || canWrite) && wanted ? wanted : slugify(title) || "", null);
    } else if (wanted && wanted !== existing.slug && (canManage || (own && canWrite))) {
      slug = await uniqueSlug(t, wanted, existing.id);
      if (existing.status === "published" && slug !== existing.slug) renamedFrom = existing.slug;
    }

    const changed =
      !existing || existing.title !== title || existing.excerpt !== excerpt || existing.content_html !== html || existing.content_html_am !== htmlAm;
    const revision = (existing?.revision ?? 0) + (changed ? 1 : 0) || 1;
    const stats = { minutes: readingMinutes(text || textAm), words: countWords(text) };
    const cols = {
      slug, kind, title, title_am: titleAm, excerpt, excerpt_am: excerptAm, content_html: html, content_html_am: htmlAm,
      cover_file_id: coverFileId, cover_url: coverUrl, cover_alt: coverAlt, category_id: categoryId, author_id: authorId, status,
      publish_at: publishAt, published_at: publishedAt, featured, reading_minutes: stats.minutes, word_count: stats.words,
      sponsor_name: sponsorName, sponsor_url: sponsorUrl, sponsor_disclosure: sponsorDisclosure,
      scholarship_deadline: scholarshipDeadline, scholarship_url: scholarshipUrl, seo_title: seoTitle,
      seo_description: seoDescription, canonical_url: canonical, noindex, reject_reason: rejectReason, revision,
    };
    const names = Object.keys(cols);
    const values = Object.values(cols);
    let id: string;
    if (existing) {
      id = existing.id;
      await t.query(`update articles set ${names.map((n, i) => `${n} = $${i + 2}`).join(", ")}, updated_at = now() where id = $1`, [id, ...values]);
    } else {
      const r = await t.query<{ id: string }>(
        `insert into articles (${names.join(", ")}, created_by) values (${names.map((_, i) => `$${i + 1}`).join(", ")}, $${names.length + 1}) returning id`,
        [...values, user.id],
      );
      id = r.rows[0].id;
    }

    if (tagNames) {
      await t.query(`delete from article_tags where article_id = $1`, [id]);
      for (const name of tagNames) {
        await t.query(`insert into article_tags (article_id, tag_id) values ($1, $2) on conflict do nothing`, [id, await ensureTag(t, name)]);
      }
    }
    if (changed) {
      await t.query(
        `insert into article_revisions (article_id, revision, title, excerpt, content_html, saved_by, note) values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (article_id, revision) do nothing`,
        [id, revision, title, excerpt, html, user.id, input.note ? plainText(input.note, 200) : null],
      );
      await t.query(
        `delete from article_revisions where article_id = $1 and revision <= $2`,
        [id, revision - 40],
      );
    }
    if (renamedFrom) await addRedirect(t, `/blog/${renamedFrom}`, `/blog/${slug}`, user.id);
    return { id, slug, revision, renamedFrom };
  });

  // ── side effects (after commit)
  const db = await getDb();
  if (status === "published") {
    await publishFiles([coverFileId, ...fileIdsInHtml(html), ...fileIdsInHtml(htmlAm ?? "")]);
  }
  await indexArticle(db, result.id);
  // Category / tag pages (and their search entries) only change when public articles do.
  if (status === "published" || existing?.status === "published") await reindexTaxonomy(db);
  invalidateCache("blog:");

  const was = existing?.status;
  if (status === "pending" && was !== "pending") {
    await notifyStaff("submissions.review", { kind: "article.submitted", title: "Article awaiting review", body: title, link: `/cms/articles/${result.id}` }, user.id);
    await audit(ctx, "article.submit", { type: "article", id: result.id }, title);
  } else if (status === "published" && was !== "published") {
    await audit(ctx, "article.publish", { type: "article", id: result.id }, title);
    if (existing && existing.created_by && existing.created_by !== user.id) {
      await notifyUser(existing.created_by, { kind: "article.published", title: "Your article is live", body: title, link: `/blog/${result.slug}` });
    }
  } else if (status === "scheduled" && was !== "scheduled") {
    await audit(ctx, "article.schedule", { type: "article", id: result.id }, `${title} → ${publishAt}`);
  } else if (was && was !== status) {
    await audit(ctx, `article.${action}`, { type: "article", id: result.id }, title);
  }
  if (result.renamedFrom) await audit(ctx, "article.slug_changed", { type: "article", id: result.id }, `/blog/${result.renamedFrom} → /blog/${result.slug}`);

  return { id: result.id, slug: result.slug, status, revision: result.revision, message };
}

/** Editor decision on a pending submission. */
export async function reviewArticle(
  ctx: Ctx,
  actor: SessionUser,
  id: string,
  decision: "approve" | "reject",
  note?: string | null,
): Promise<{ status: ArticleStatus }> {
  if (!can(actor, "submissions.review") && !can(actor, "article.manage")) throw new ApiError(403, "forbidden", "You can't review submissions.");
  const a = await q1<ArticleRow>(`select * from articles where id = $1 and deleted_at is null`, [id]);
  if (!a) throw new ApiError(404, "not_found", "Article not found.");
  if (a.status !== "pending") throw new ApiError(409, "not_pending", "That article isn't waiting for review any more.");
  if (decision === "reject") {
    const reason = plainText(note ?? "", 500);
    if (reason.length < 5) throw new ApiError(400, "reason_required", "Tell the writer what to improve (at least a few words).");
    await run(`update articles set status = 'rejected', reject_reason = $2, updated_at = now() where id = $1`, [id, reason]);
    await notifyUser(a.created_by, { kind: "article.rejected", title: "Your article needs changes", body: reason, link: `/cms/articles/${id}` });
    await audit(ctx, "article.reject", { type: "article", id }, `${a.title}: ${reason}`);
    invalidateCache("blog:");
    return { status: "rejected" };
  }
  await run(`update articles set status = 'published', published_at = coalesce(published_at, now()), reject_reason = null, updated_at = now() where id = $1`, [id]);
  await publishFiles([a.cover_file_id, ...fileIdsInHtml(a.content_html), ...fileIdsInHtml(a.content_html_am ?? "")]);
  const db = await getDb();
  await indexArticle(db, id);
  await reindexTaxonomy(db);
  await notifyUser(a.created_by, { kind: "article.published", title: "Your article is live 🎉", body: a.title, link: `/blog/${a.slug}` });
  await audit(ctx, "article.approve", { type: "article", id }, a.title);
  invalidateCache("blog:");
  return { status: "published" };
}

export async function deleteArticle(ctx: Ctx, user: SessionUser, id: string) {
  const a = await q1<ArticleRow>(`select * from articles where id = $1 and deleted_at is null`, [id]);
  if (!a) throw new ApiError(404, "not_found", "Article not found.");
  const own = a.created_by === user.id;
  if (!can(user, "article.manage") && !(own && (a.status === "draft" || a.status === "rejected"))) {
    throw new ApiError(403, "forbidden", "You can only delete your own drafts.");
  }
  await run(`update articles set deleted_at = now(), status = case when status = 'published' then 'archived' else status end where id = $1`, [id]);
  const db = await getDb();
  await removeArticleDoc(db, id);
  if (a.status === "published") await reindexTaxonomy(db);
  await audit(ctx, "article.delete", { type: "article", id }, a.title);
  invalidateCache("blog:");
}

export async function restoreArticle(ctx: Ctx, user: SessionUser, id: string) {
  if (!can(user, "article.manage")) throw new ApiError(403, "forbidden", "Only editors can restore articles.");
  const n = await run(`update articles set deleted_at = null, status = 'draft' where id = $1 and deleted_at is not null`, [id]);
  if (!n) throw new ApiError(404, "not_found", "Nothing to restore.");
  await audit(ctx, "article.restore", { type: "article", id }, "Restored from trash");
}

export async function setFeatured(ctx: Ctx, user: SessionUser, id: string, featured: boolean) {
  if (!can(user, "article.manage")) throw new ApiError(403, "forbidden", "Only editors can feature articles.");
  const a = await q1<{ title: string }>(`update articles set featured = $2, updated_at = now() where id = $1 and deleted_at is null returning title`, [id, featured]);
  if (!a) throw new ApiError(404, "not_found", "Article not found.");
  await indexArticle(await getDb(), id);
  await audit(ctx, featured ? "article.feature" : "article.unfeature", { type: "article", id }, a.title);
  invalidateCache("blog:");
}

// ── Scheduling ──────────────────────────────────────────────────────────────

/** Publish everything whose time has come. Safe to call as often as you like. */
export async function promoteScheduled(): Promise<number> {
  const rows = await q<{ id: string; created_by: string | null; title: string; slug: string; cover_file_id: string | null; content_html: string; content_html_am: string | null }>(
    `update articles set status = 'published', published_at = coalesce(publish_at, now()), updated_at = now()
      where status = 'scheduled' and publish_at <= now() and deleted_at is null
      returning id, created_by, title, slug, cover_file_id, content_html, content_html_am`,
  );
  if (!rows.length) return 0;
  const db = await getDb();
  for (const r of rows) {
    await publishFiles([r.cover_file_id, ...fileIdsInHtml(r.content_html), ...fileIdsInHtml(r.content_html_am ?? "")]);
    await indexArticle(db, r.id);
    await reindexTaxonomy(db);
    await notifyUser(r.created_by, { kind: "article.published", title: "Your scheduled article is live", body: r.title, link: `/blog/${r.slug}` });
    await audit({ user: null }, "article.publish", { type: "article", id: r.id }, `${r.title} (scheduled)`);
  }
  invalidateCache("blog:");
  return rows.length;
}

type G = typeof globalThis & { __s2ePromoteAt?: number };
/** Cheap guard so public reads can call this on every request. */
export async function maybePromoteScheduled() {
  const g = globalThis as G;
  if (Date.now() - (g.__s2ePromoteAt ?? 0) < 30_000) return;
  g.__s2ePromoteAt = Date.now();
  try {
    await promoteScheduled();
  } catch (e) {
    console.error("[blog] promoting scheduled articles failed:", (e as Error).message);
  }
}

// ── Reading for the editor / admin lists ────────────────────────────────────

export async function getArticleForEdit(user: SessionUser, id: string): Promise<ArticleEditorDto> {
  const a = await q1<ArticleRow>(`select * from articles where id = $1 and deleted_at is null`, [id]);
  if (!a) throw new ApiError(404, "not_found", "That article no longer exists.");
  if (!can(user, "article.manage") && a.created_by !== user.id) throw new ApiError(403, "forbidden", "You can only open your own articles.");
  const tags = await q<{ name: string }>(`select t.name from article_tags x join tags t on t.id = x.tag_id where x.article_id = $1 order by t.name`, [id]);
  return {
    id: a.id,
    slug: a.slug,
    status: a.status,
    kind: a.kind,
    title: a.title,
    titleAm: a.title_am,
    excerpt: a.excerpt,
    excerptAm: a.excerpt_am,
    contentHtml: a.content_html,
    contentHtmlAm: a.content_html_am,
    coverFileId: a.cover_file_id,
    coverUrl: a.cover_file_id ? `/api/files/${a.cover_file_id}` : a.cover_url,
    coverAlt: a.cover_alt,
    categoryId: a.category_id,
    tags: tags.map((t) => t.name),
    authorId: a.author_id,
    sponsorName: a.sponsor_name,
    sponsorUrl: a.sponsor_url,
    sponsorDisclosure: a.sponsor_disclosure,
    scholarshipDeadline: a.scholarship_deadline ? String(a.scholarship_deadline).slice(0, 10) : null,
    scholarshipUrl: a.scholarship_url,
    featured: a.featured,
    seoTitle: a.seo_title,
    seoDescription: a.seo_description,
    canonicalUrl: a.canonical_url,
    noindex: a.noindex,
    publishAt: iso(a.publish_at),
    publishedAt: iso(a.published_at),
    rejectReason: a.reject_reason,
    revision: a.revision,
    createdBy: a.created_by,
    updatedAt: iso(a.updated_at)!,
  };
}

export async function listAdminArticles(
  user: SessionUser,
  opts: { status?: string; kind?: string; q?: string; categoryId?: string; trash?: boolean; mine?: boolean; page?: number; pageSize?: number },
): Promise<Paged<AdminArticleRow> & { counts: Record<ArticleStatus | "trash", number> }> {
  if (!can(user, "article.manage") && !can(user, "article.write") && !can(user, "article.submit")) {
    throw new ApiError(403, "forbidden", "You don't have access to articles.");
  }
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 20));
  const where: string[] = [opts.trash ? "a.deleted_at is not null" : "a.deleted_at is null"];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replace("?", `$${params.length}`));
  };
  if (!can(user, "article.manage") || opts.mine) add("a.created_by = ?", user.id);
  if (opts.status) add("a.status = ?", opts.status);
  if (opts.kind) add("a.kind = ?", opts.kind);
  if (opts.categoryId) add("a.category_id = ?", opts.categoryId);
  if (opts.q?.trim()) add("(lower(a.title) like ? )", `%${opts.q.trim().toLowerCase()}%`);
  const w = `where ${where.join(" and ")}`;
  const total = (await q1<{ n: number }>(`select count(*)::int as n from articles a ${w}`, params))!.n;
  const rows = await q<Record<string, any>>(
    `select a.id, a.slug, a.title, a.status, a.kind, a.featured, a.view_count, a.comment_count, a.publish_at, a.published_at, a.updated_at, a.reject_reason,
            c.name as category, au.name as author, u.name as created_by_name
       from articles a
       left join categories c on c.id = a.category_id
       left join authors au on au.id = a.author_id
       left join users u on u.id = a.created_by
       ${w}
      order by (a.status = 'pending') desc, a.updated_at desc
      limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  const own = !can(user, "article.manage") || opts.mine;
  const c = await q1<Record<string, number>>(
    `select (count(*) filter (where deleted_at is null and status = 'draft'))::int as draft,
            (count(*) filter (where deleted_at is null and status = 'pending'))::int as pending,
            (count(*) filter (where deleted_at is null and status = 'scheduled'))::int as scheduled,
            (count(*) filter (where deleted_at is null and status = 'published'))::int as published,
            (count(*) filter (where deleted_at is null and status = 'rejected'))::int as rejected,
            (count(*) filter (where deleted_at is null and status = 'archived'))::int as archived,
            (count(*) filter (where deleted_at is not null))::int as trash
       from articles ${own ? "where created_by = $1" : ""}`,
    own ? [user.id] : [],
  );
  const counts = { draft: 0, pending: 0, scheduled: 0, published: 0, rejected: 0, archived: 0, trash: 0, ...(c ?? {}) };
  return {
    counts,
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      status: r.status,
      kind: r.kind,
      category: r.category,
      author: r.author,
      createdByName: r.created_by_name,
      featured: r.featured,
      viewCount: r.view_count,
      commentCount: r.comment_count,
      publishAt: iso(r.publish_at),
      publishedAt: iso(r.published_at),
      updatedAt: iso(r.updated_at)!,
      rejectReason: r.reject_reason,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listRevisions(user: SessionUser, articleId: string): Promise<RevisionDto[]> {
  await getArticleForEdit(user, articleId); // same access rule as opening it
  const rows = await q<Record<string, any>>(
    `select r.id, r.revision, r.title, r.note, r.created_at, u.name as saved_by
       from article_revisions r left join users u on u.id = r.saved_by
      where r.article_id = $1 order by r.revision desc limit 40`,
    [articleId],
  );
  return rows.map((r) => ({ id: r.id, revision: r.revision, title: r.title, savedBy: r.saved_by, note: r.note, createdAt: iso(r.created_at)! }));
}

export async function restoreRevision(ctx: Ctx, user: SessionUser, articleId: string, revisionId: string): Promise<SaveResult> {
  const current = await getArticleForEdit(user, articleId);
  const rev = await q1<{ revision: number; title: string; excerpt: string | null; content_html: string }>(
    `select revision, title, excerpt, content_html from article_revisions where id = $1 and article_id = $2`,
    [revisionId, articleId],
  );
  if (!rev) throw new ApiError(404, "not_found", "That revision no longer exists.");
  const res = await saveArticle(ctx, user, {
    id: articleId,
    action: "save",
    title: rev.title,
    excerpt: rev.excerpt ?? "",
    contentHtml: rev.content_html,
    contentHtmlAm: current.contentHtmlAm,
    titleAm: current.titleAm,
    note: `Restored revision ${rev.revision}`,
  });
  return { ...res, message: `Restored revision ${rev.revision}.` };
}
