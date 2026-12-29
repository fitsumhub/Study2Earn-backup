/**
 * Everything readers DO: comment, react, bookmark, track reading progress, report problems —
 * plus the moderation queue for comments and reports. All of it is attached to a real account.
 */
import {
  ApiError,
  LIMITS,
  REACTION_KINDS,
  roleCan,
  type CommentStatus,
  type ReactionKind,
  type ReportEntity,
  type ReportReason,
  type ReportStatus,
  type Role,
  type SessionUser,
} from "../../lib/platform/constants";
import type { CommentDto, Paged, ReportDto } from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, tx, type Row } from "../db/client.server";
import { plainMultiline, plainText } from "../html/sanitize.server";
import { enforceRate, enforceSharedRate } from "../security/ratelimit.server";
import { audit } from "./audit.server";
import { invalidateCache } from "./cache.server";
import { integrityRules } from "./money-settings.server";
import { notifyStaff, notifyUser } from "./notifications.server";
import { getSetting } from "./settings.server";

const can = (u: SessionUser, p: Parameters<typeof roleCan>[1]) => roleCan(u.role, p);
const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

// ── Comments ────────────────────────────────────────────────────────────────

type CommentRow = {
  id: string;
  article_id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  status: CommentStatus;
  like_count: number;
  created_at: string;
  edited_at: string | null;
  name: string;
  avatar_url: string | null;
  role: Role;
  liked: boolean | null;
};

async function recountComments(articleId: string) {
  await run(
    `update articles set comment_count = (select count(*)::int from comments where article_id = $1 and status = 'visible') where id = $1`,
    [articleId],
  );
}

export async function listComments(
  ctx: Ctx,
  articleId: string,
): Promise<{ items: CommentDto[]; total: number }> {
  const uid = ctx.user?.id ?? null;
  const moderator = !!ctx.user && can(ctx.user, "comment.moderate");
  const rows = await q<CommentRow>(
    `select c.id, c.article_id, c.user_id, c.parent_id, c.body, c.status, c.like_count, c.created_at, c.edited_at,
            u.name, u.avatar_url, u.role,
            exists (select 1 from reactions r where r.user_id = $2 and r.entity_type = 'comment' and r.entity_id = c.id) as liked
       from comments c join users u on u.id = c.user_id
      where c.article_id = $1 and (c.status = 'visible' or ($2::uuid is not null and c.user_id = $2) or $3::boolean)
      order by c.created_at asc limit 400`,
    [articleId, uid, moderator],
  );
  const items = rows.map(
    (r): CommentDto => ({
      id: r.id,
      parentId: r.parent_id,
      body: r.body,
      status: r.status,
      likeCount: r.like_count,
      createdAt: iso(r.created_at)!,
      editedAt: iso(r.edited_at),
      author: { id: r.user_id, name: r.name, avatarUrl: r.avatar_url, role: r.role },
      likedByViewer: !!r.liked,
      mine: r.user_id === uid,
    }),
  );
  return { items, total: items.filter((c) => c.status === "visible").length };
}

function countLinks(s: string) {
  return (s.match(/https?:\/\/|www\./gi) ?? []).length;
}

export async function addComment(
  ctx: Ctx,
  user: SessionUser,
  input: { articleId: string; body: string; parentId?: string | null },
): Promise<CommentDto> {
  const policy = await getSetting("comments.policy");
  if (!policy.enabled)
    throw new ApiError(403, "comments_closed", "Comments are turned off right now.");
  const muteRow = await q1<{ comment_muted_until: Date | string | null }>(
    `select comment_muted_until from users where id = $1`,
    [user.id],
  );
  if (
    muteRow?.comment_muted_until &&
    new Date(muteRow.comment_muted_until).getTime() > Date.now()
  ) {
    throw new ApiError(
      403,
      "comment_muted",
      `Your commenting privileges are temporarily paused until ${new Date(muteRow.comment_muted_until).toISOString().slice(0, 16).replace("T", " ")} UTC.`,
    );
  }
  const shields = await integrityRules();
  await enforceSharedRate(`comment:${user.id}`, 20, 3_600_000, "comments");

  const body = plainMultiline(input.body, LIMITS.commentMax).trim();
  if (body.length < LIMITS.commentMin)
    throw new ApiError(400, "too_short", "Write a little more before posting.");
  const article = await q1<{ id: string; title: string; slug: string; created_by: string | null }>(
    `select id, title, slug, created_by from articles where id = $1 and status = 'published' and deleted_at is null`,
    [input.articleId],
  );
  if (!article) throw new ApiError(404, "not_found", "That article isn't open for comments.");

  const dupe = await q1(
    `select 1 as x from comments where user_id = $1 and article_id = $2 and body = $3 and created_at > now() - interval '1 day'`,
    [user.id, article.id, body],
  );
  if (dupe) throw new ApiError(409, "duplicate", "You already posted that comment.");
  const minCooldownSec = shields.commentSpam.enabled
    ? Math.max(policy.minSecondsBetween, shields.commentSpam.minSeconds)
    : policy.minSecondsBetween;
  const last = await q1<{ created_at: string }>(
    `select created_at from comments where user_id = $1 order by created_at desc limit 1`,
    [user.id],
  );
  if (last && Date.now() - new Date(last.created_at).getTime() < minCooldownSec * 1000) {
    throw new ApiError(429, "too_fast", `Please wait ${minCooldownSec} seconds between comments.`);
  }

  let parentId: string | null = null;
  let parentAuthor: string | null = null;
  if (input.parentId) {
    const p = await q1<{
      id: string;
      parent_id: string | null;
      user_id: string;
      article_id: string;
      status: string;
    }>(`select id, parent_id, user_id, article_id, status from comments where id = $1`, [
      input.parentId,
    ]);
    if (!p || p.article_id !== article.id || p.status !== "visible")
      throw new ApiError(400, "bad_parent", "You can't reply to that comment.");
    parentId = p.parent_id ?? p.id; // one level of nesting keeps threads readable on phones
    parentAuthor = p.user_id;
  }

  const moderator = can(user, "comment.moderate");
  const effectiveMaxLinks = shields.commentSpam.enabled
    ? Math.min(policy.maxLinks, shields.commentSpam.maxLinks)
    : policy.maxLinks;
  const linkCount = countLinks(body);
  const spamFlagged = !moderator && shields.commentSpam.enabled && linkCount > effectiveMaxLinks;
  let newAccountHeld = false;
  if (!moderator && !spamFlagged && shields.newAccountCommentDelayMinutes > 0) {
    const acct = await q1<{ age_min: number }>(
      `select extract(epoch from (now() - created_at))::float8 / 60 as age_min from users where id = $1`,
      [user.id],
    );
    if (acct && acct.age_min < shields.newAccountCommentDelayMinutes) newAccountHeld = true;
  }
  const held =
    !moderator && (policy.moderation === "all" || linkCount > policy.maxLinks || newAccountHeld);
  const status: CommentStatus = spamFlagged ? "spam" : held ? "pending" : "visible";
  const row = await q1<{ id: string; created_at: string }>(
    `insert into comments (article_id, user_id, parent_id, body, status, ip_hash) values ($1,$2,$3,$4,$5,$6) returning id, created_at`,
    [article.id, user.id, parentId, body, status, ctx.ipHash],
  );
  if (status === "visible") {
    await recountComments(article.id);
    invalidateCache("blog:");
    if (parentAuthor && parentAuthor !== user.id) {
      await notifyUser(parentAuthor, {
        kind: "comment.reply",
        title: `${user.name} replied to your comment`,
        body: body.slice(0, 120),
        link: `/blog/${article.slug}#comment-${row!.id}`,
      });
    } else if (!parentId && article.created_by && article.created_by !== user.id) {
      await notifyUser(article.created_by, {
        kind: "comment.new",
        title: `New comment on “${article.title}”`,
        body: body.slice(0, 120),
        link: `/blog/${article.slug}#comment-${row!.id}`,
      });
    }
  } else {
    await notifyStaff(
      "comment.moderate",
      {
        kind: "comment.held",
        title: "A comment is waiting for review",
        body: body.slice(0, 120),
        link: `/blog/${article.slug}#comment-${row!.id}`,
      },
      user.id,
    );
  }
  return {
    id: row!.id,
    parentId,
    body,
    status,
    likeCount: 0,
    createdAt: iso(row!.created_at)!,
    editedAt: null,
    author: { id: user.id, name: user.name, avatarUrl: user.avatarUrl, role: user.role },
    likedByViewer: false,
    mine: true,
  };
}

export async function editComment(
  user: SessionUser,
  id: string,
  bodyRaw: string,
): Promise<{ body: string }> {
  const c = await q1<{ user_id: string; created_at: string; article_id: string }>(
    `select user_id, created_at, article_id from comments where id = $1`,
    [id],
  );
  if (!c) throw new ApiError(404, "not_found", "Comment not found.");
  if (c.user_id !== user.id)
    throw new ApiError(403, "forbidden", "You can only edit your own comments.");
  if (Date.now() - new Date(c.created_at).getTime() > 15 * 60_000)
    throw new ApiError(403, "too_late", "Comments can only be edited for 15 minutes.");
  const body = plainMultiline(bodyRaw, LIMITS.commentMax).trim();
  if (body.length < LIMITS.commentMin)
    throw new ApiError(400, "too_short", "Write a little more before saving.");
  await run(`update comments set body = $2, edited_at = now() where id = $1`, [id, body]);
  return { body };
}

export async function deleteComment(ctx: Ctx, user: SessionUser, id: string) {
  const c = await q1<{ user_id: string; article_id: string; body: string }>(
    `select user_id, article_id, body from comments where id = $1`,
    [id],
  );
  if (!c) throw new ApiError(404, "not_found", "Comment not found.");
  const moderator = can(user, "comment.moderate");
  if (c.user_id !== user.id && !moderator)
    throw new ApiError(403, "forbidden", "You can only delete your own comments.");
  await run(`delete from comments where id = $1`, [id]); // replies go with it (ON DELETE CASCADE)
  await recountComments(c.article_id);
  invalidateCache("blog:");
  if (moderator && c.user_id !== user.id)
    await audit(ctx, "comment.delete", { type: "comment", id }, c.body.slice(0, 120));
}

export async function toggleCommentLike(
  user: SessionUser,
  id: string,
): Promise<{ liked: boolean; likeCount: number }> {
  const c = await q1(`select 1 as x from comments where id = $1 and status = 'visible'`, [id]);
  if (!c) throw new ApiError(404, "not_found", "Comment not found.");
  const had = await q1(
    `select 1 as x from reactions where user_id = $1 and entity_type = 'comment' and entity_id = $2`,
    [user.id, id],
  );
  if (had)
    await run(
      `delete from reactions where user_id = $1 and entity_type = 'comment' and entity_id = $2`,
      [user.id, id],
    );
  else
    await run(
      `insert into reactions (user_id, entity_type, entity_id, kind) values ($1, 'comment', $2, 'like')`,
      [user.id, id],
    );
  const n = await q1<{ n: number }>(
    `update comments set like_count = (select count(*)::int from reactions where entity_type = 'comment' and entity_id = $1) where id = $1 returning like_count as n`,
    [id],
  );
  return { liked: !had, likeCount: n?.n ?? 0 };
}

// Moderation queue ----------------------------------------------------------

export type AdminCommentRow = {
  id: string;
  body: string;
  status: CommentStatus;
  createdAt: string;
  author: string;
  authorEmail: string;
  articleTitle: string;
  articleSlug: string;
  reports: number;
};

export async function listCommentsAdmin(
  user: SessionUser,
  opts: { status?: string; q?: string; page?: number; pageSize?: number },
): Promise<Paged<AdminCommentRow>> {
  if (!can(user, "comment.moderate"))
    throw new ApiError(403, "forbidden", "You can't moderate comments.");
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 20));
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.status) {
    params.push(opts.status);
    where.push(`c.status = $${params.length}`);
  }
  if (opts.q?.trim()) {
    params.push(`%${opts.q.trim().toLowerCase()}%`);
    where.push(`(lower(c.body) like $${params.length} or lower(u.name) like $${params.length})`);
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from comments c join users u on u.id = c.user_id ${w}`,
    params,
  ))!.n;
  const rows = await q<Row>(
    `select c.id, c.body, c.status, c.created_at, u.name, u.email, a.title, a.slug,
            (select count(*)::int from reports r where r.entity_type = 'comment' and r.entity_id = c.id and r.status in ('open','reviewing')) as reports
       from comments c join users u on u.id = c.user_id join articles a on a.id = c.article_id ${w}
      order by (c.status = 'pending') desc, reports desc, c.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return {
    items: rows.map((r) => ({
      id: r.id,
      body: r.body,
      status: r.status,
      createdAt: iso(r.created_at)!,
      author: r.name,
      authorEmail: r.email,
      articleTitle: r.title,
      articleSlug: r.slug,
      reports: r.reports,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function moderateComment(
  ctx: Ctx,
  actor: SessionUser,
  id: string,
  action: "approve" | "hide" | "spam",
) {
  if (!can(actor, "comment.moderate"))
    throw new ApiError(403, "forbidden", "You can't moderate comments.");
  const status: CommentStatus =
    action === "approve" ? "visible" : action === "hide" ? "hidden" : "spam";
  const c = await q1<{ article_id: string; user_id: string; body: string }>(
    `update comments set status = $2 where id = $1 returning article_id, user_id, body`,
    [id, status],
  );
  if (!c) throw new ApiError(404, "not_found", "Comment not found.");
  await recountComments(c.article_id);
  invalidateCache("blog:");
  await run(
    `update reports set status = 'resolved', resolved_by = $2, resolved_at = now(), resolution_note = $3 where entity_type = 'comment' and entity_id = $1 and status in ('open','reviewing')`,
    [id, actor.id, `Comment ${status}`],
  );
  await audit(ctx, `comment.${action}`, { type: "comment", id }, c.body.slice(0, 120));
  if (status === "visible")
    await notifyUser(c.user_id, {
      kind: "comment.approved",
      title: "Your comment is now visible",
      body: c.body.slice(0, 120),
    });
}

// ── Reactions ───────────────────────────────────────────────────────────────

export async function setArticleReaction(
  user: SessionUser,
  articleId: string,
  kind: ReactionKind | null,
): Promise<{ reaction: ReactionKind | null; count: number }> {
  if (kind !== null && !REACTION_KINDS.includes(kind))
    throw new ApiError(400, "bad_reaction", "Unknown reaction.");
  const a = await q1(
    `select 1 as x from articles where id = $1 and status = 'published' and deleted_at is null`,
    [articleId],
  );
  if (!a) throw new ApiError(404, "not_found", "Article not found.");
  enforceRate(`react:${user.id}`, 120, 3_600_000, "reactions");
  if (kind === null) {
    await run(
      `delete from reactions where user_id = $1 and entity_type = 'article' and entity_id = $2`,
      [user.id, articleId],
    );
  } else {
    await run(
      `insert into reactions (user_id, entity_type, entity_id, kind) values ($1, 'article', $2, $3)
       on conflict (user_id, entity_type, entity_id) do update set kind = excluded.kind, created_at = now()`,
      [user.id, articleId, kind],
    );
  }
  const n = await q1<{ n: number }>(
    `update articles set reaction_count = (select count(*)::int from reactions where entity_type = 'article' and entity_id = $1) where id = $1 returning reaction_count as n`,
    [articleId],
  );
  invalidateCache("blog:");
  return { reaction: kind, count: n?.n ?? 0 };
}

// ── Bookmarks & progress ────────────────────────────────────────────────────

export async function setBookmark(
  user: SessionUser,
  type: "article" | "exam",
  id: string,
  on: boolean,
): Promise<{ bookmarked: boolean; count: number }> {
  const table = type === "article" ? "articles" : "exams";
  const live = type === "article" ? `status = 'published'` : `verification_status = 'verified'`;
  const target = await q1(
    `select 1 as x from ${table} where id = $1 and ${live} and deleted_at is null`,
    [id],
  );
  if (!target) throw new ApiError(404, "not_found", "That item isn't available to save.");
  enforceRate(`bookmark:${user.id}`, 200, 3_600_000, "saves");
  if (on) {
    await run(
      `insert into bookmarks (user_id, entity_type, entity_id) values ($1,$2,$3) on conflict do nothing`,
      [user.id, type, id],
    );
  } else {
    await run(`delete from bookmarks where user_id = $1 and entity_type = $2 and entity_id = $3`, [
      user.id,
      type,
      id,
    ]);
  }
  const n = await q1<{ n: number }>(
    `update ${table} set bookmark_count = (select count(*)::int from bookmarks where entity_type = $2 and entity_id = $1) where id = $1 returning bookmark_count as n`,
    [id, type],
  );
  if (type === "article") invalidateCache("blog:");
  return { bookmarked: on, count: n?.n ?? 0 };
}

export async function saveReadingProgress(user: SessionUser, articleId: string, progress: number) {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  await run(
    `insert into reading_history (user_id, entity_type, entity_id, progress) values ($1, 'article', $2, $3)
     on conflict (user_id, entity_type, entity_id) do update set progress = excluded.progress, last_viewed_at = now()`,
    [user.id, articleId, p],
  );
}

// ── Reports ─────────────────────────────────────────────────────────────────

const REPORT_TABLE: Record<ReportEntity, string> = {
  article: "articles",
  comment: "comments",
  exam: "exams",
};

export async function createReport(
  ctx: Ctx,
  user: SessionUser,
  input: {
    entityType: ReportEntity;
    entityId: string;
    reason: ReportReason;
    details?: string | null;
  },
): Promise<{ ok: true }> {
  await enforceSharedRate(`report:${user.id}`, 20, 3_600_000, "reports");
  const table = REPORT_TABLE[input.entityType];
  if (!table) throw new ApiError(400, "bad_entity", "You can't report that.");
  const target = await q1<{ title?: string; body?: string; slug?: string }>(
    input.entityType === "comment"
      ? `select c.body, a.slug from comments c join articles a on a.id = c.article_id where c.id = $1`
      : `select title from ${table} where id = $1`,
    [input.entityId],
  );
  if (!target) throw new ApiError(404, "not_found", "That item no longer exists.");
  const details = input.details ? plainMultiline(input.details, LIMITS.reportDetailsMax) : null;
  const exists = await q1(
    `select 1 as x from reports where reporter_id = $1 and entity_type = $2 and entity_id = $3`,
    [user.id, input.entityType, input.entityId],
  );
  if (exists)
    throw new ApiError(
      409,
      "already_reported",
      "You've already reported this — thank you, the team will look at it.",
    );
  const shields = await integrityRules();
  let autoHiddenArticleId: string | null = null;
  await tx(async (t) => {
    await t.query(
      `insert into reports (entity_type, entity_id, reporter_id, reason, details) values ($1,$2,$3,$4,$5)`,
      [input.entityType, input.entityId, user.id, input.reason, details],
    );
    if (input.entityType === "exam") {
      await t.query(`update exams set report_count = report_count + 1 where id = $1`, [
        input.entityId,
      ]);
    } else if (input.entityType === "comment" && Number.isFinite(shields.reportAutoHideThreshold)) {
      const cnt = await t.query<{ n: number }>(
        `select count(distinct reporter_id)::int as n from reports
          where entity_type = 'comment' and entity_id = $1 and status = 'open'`,
        [input.entityId],
      );
      if ((cnt.rows[0]?.n ?? 0) >= shields.reportAutoHideThreshold) {
        const hidden = await t.query<{ article_id: string }>(
          `update comments set status = 'hidden'
            where id = $1 and status = 'visible'
            returning article_id`,
          [input.entityId],
        );
        if (hidden.rows[0]) {
          autoHiddenArticleId = hidden.rows[0].article_id;
          await audit(
            ctx,
            "moderation.shield.report_autohide",
            { type: "comment", id: input.entityId },
            `Auto-hid comment after ${cnt.rows[0].n} distinct student report(s)`,
            { reports: cnt.rows[0].n, threshold: shields.reportAutoHideThreshold },
            t,
          );
        }
      }
    }
  });
  if (autoHiddenArticleId) {
    await recountComments(autoHiddenArticleId);
    invalidateCache("blog:");
  }
  await notifyStaff(
    "report.manage",
    {
      kind: "report.new",
      title: `New report: ${input.entityType} (${input.reason})`,
      body: (target.title ?? target.body ?? "").slice(0, 120),
      link:
        input.entityType === "exam"
          ? "/admin?section=pastExams&reported=true"
          : input.entityType === "comment"
            ? `/blog/${target.slug}#comment-${input.entityId}`
            : `/admin?section=blog&item=${input.entityId}`,
    },
    user.id,
  );
  return { ok: true };
}

export async function listReports(
  user: SessionUser,
  opts: { status?: string; entityType?: string; page?: number; pageSize?: number },
): Promise<Paged<ReportDto>> {
  if (!can(user, "report.manage"))
    throw new ApiError(403, "forbidden", "You can't manage reports.");
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 20));
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.status) {
    params.push(opts.status);
    where.push(`r.status = $${params.length}`);
  }
  if (opts.entityType) {
    params.push(opts.entityType);
    where.push(`r.entity_type = $${params.length}`);
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const total = (await q1<{ n: number }>(`select count(*)::int as n from reports r ${w}`, params))!
    .n;
  const rows = await q<Row>(
    `select r.id, r.entity_type, r.entity_id, r.reason, r.details, r.status, r.created_at, r.resolution_note, u.name as reporter,
            case r.entity_type
              when 'article' then (select title from articles where id = r.entity_id)
              when 'exam' then (select title from exams where id = r.entity_id)
              else (select left(body, 100) from comments where id = r.entity_id) end as entity_title,
            case r.entity_type
              when 'article' then (select '/blog/' || slug from articles where id = r.entity_id)
              when 'exam' then (select '/past-exams/' || slug from exams where id = r.entity_id)
              else (select '/blog/' || a.slug from comments c join articles a on a.id = c.article_id where c.id = r.entity_id) end as entity_link
       from reports r left join users u on u.id = r.reporter_id ${w}
      order by (r.status = 'open') desc, r.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return {
    items: rows.map((r) => ({
      id: r.id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      entityTitle: r.entity_title,
      entityLink: r.entity_link,
      reason: r.reason,
      details: r.details,
      status: r.status,
      reporter: r.reporter,
      createdAt: iso(r.created_at)!,
      resolutionNote: r.resolution_note,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function resolveReport(
  ctx: Ctx,
  actor: SessionUser,
  id: string,
  status: ReportStatus,
  note?: string | null,
) {
  if (!can(actor, "report.manage"))
    throw new ApiError(403, "forbidden", "You can't manage reports.");
  const r = await q1<{ entity_type: string; entity_id: string; reporter_id: string | null }>(
    `update reports set status = $2, resolved_by = $3, resolution_note = $4, resolved_at = case when $2 in ('resolved','dismissed') then now() else null end
      where id = $1 returning entity_type, entity_id, reporter_id`,
    [id, status, actor.id, note ? plainText(note, 300) : null],
  );
  if (!r) throw new ApiError(404, "not_found", "Report not found.");
  await audit(ctx, `report.${status}`, { type: "report", id }, `${r.entity_type} ${r.entity_id}`);
  if ((status === "resolved" || status === "dismissed") && r.reporter_id) {
    await notifyUser(r.reporter_id, {
      kind: "report.closed",
      title: "Thanks — your report was reviewed",
      body: note
        ? plainText(note, 200)
        : status === "resolved"
          ? "We took action."
          : "We reviewed it and made no changes.",
    });
  }
}
