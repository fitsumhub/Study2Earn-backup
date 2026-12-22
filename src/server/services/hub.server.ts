/**
 * The signed-in student's own corner: saved items, reading history, downloads and contributions.
 * Everything here is scoped to the user passed in and only ever returns PUBLIC content (an
 * article that was unpublished since it was saved quietly drops out of the list).
 */
import { ApiError } from "../../lib/platform/constants";
import type { SessionUser } from "../../lib/platform/constants";
import type {
  BookmarkItemDto,
  HistoryItemDto,
  HubSummaryDto,
  Paged,
} from "../../lib/platform/types";
import { q, q1, run, type Row } from "../db/client.server";
import { articleCardsByIds } from "./blog.server";
import { examCardsByIds } from "./exams.server";
import { unreadCount } from "./notifications.server";

const iso = (d: unknown) => new Date(d as string).toISOString();

const LIVE_ARTICLE = `exists (select 1 from articles a where a.id = b.entity_id and a.status = 'published' and a.deleted_at is null)`;
const LIVE_EXAM = `exists (select 1 from exams e where e.id = b.entity_id and e.verification_status = 'verified' and e.deleted_at is null)`;

export async function listBookmarks(
  user: SessionUser,
  opts: { type?: "article" | "exam" | "all"; page?: number; pageSize?: number } = {},
): Promise<Paged<BookmarkItemDto>> {
  const page = Math.max(1, Math.floor(Number(opts.page) || 1));
  const pageSize = Math.min(48, Math.max(3, Math.floor(Number(opts.pageSize) || 12)));
  const type = opts.type === "article" || opts.type === "exam" ? opts.type : null;
  const where = `b.user_id = $1 and ((b.entity_type = 'article' and ${LIVE_ARTICLE}) or (b.entity_type = 'exam' and ${LIVE_EXAM})) and ($2::text is null or b.entity_type = $2)`;
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from bookmarks b where ${where}`,
    [user.id, type],
  ))!.n;
  const rows = await q<Row>(
    `select b.entity_type, b.entity_id, b.created_at from bookmarks b where ${where} order by b.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    [user.id, type],
  );
  const [articles, exams] = await Promise.all([
    articleCardsByIds(rows.filter((r) => r.entity_type === "article").map((r) => r.entity_id)),
    examCardsByIds(rows.filter((r) => r.entity_type === "exam").map((r) => r.entity_id)),
  ]);
  const items: BookmarkItemDto[] = [];
  for (const r of rows) {
    if (r.entity_type === "article") {
      const article = articles.get(r.entity_id);
      if (article) items.push({ type: "article", savedAt: iso(r.created_at), article });
    } else {
      const exam = exams.get(r.entity_id);
      if (exam) items.push({ type: "exam", savedAt: iso(r.created_at), exam });
    }
  }
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Articles read + papers opened, most recent first (with how far through each article they got). */
export async function listReadingHistory(
  user: SessionUser,
  opts: { limit?: number } = {},
): Promise<HistoryItemDto[]> {
  const limit = Math.min(60, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const rows = await q<Row>(
    `select h.entity_type, h.entity_id, h.last_viewed_at, h.progress from reading_history h
      where h.user_id = $1
        and ((h.entity_type = 'article' and exists (select 1 from articles a where a.id = h.entity_id and a.status = 'published' and a.deleted_at is null))
          or (h.entity_type = 'exam' and exists (select 1 from exams e where e.id = h.entity_id and e.verification_status = 'verified' and e.deleted_at is null)))
      order by h.last_viewed_at desc limit ${limit}`,
    [user.id],
  );
  const [articles, exams] = await Promise.all([
    articleCardsByIds(rows.filter((r) => r.entity_type === "article").map((r) => r.entity_id)),
    examCardsByIds(rows.filter((r) => r.entity_type === "exam").map((r) => r.entity_id)),
  ]);
  const out: HistoryItemDto[] = [];
  for (const r of rows) {
    if (r.entity_type === "article") {
      const article = articles.get(r.entity_id);
      if (article)
        out.push({
          type: "article",
          at: iso(r.last_viewed_at),
          progress: Number(r.progress) || 0,
          article,
        });
    } else {
      const exam = exams.get(r.entity_id);
      if (exam) out.push({ type: "exam", at: iso(r.last_viewed_at), progress: 0, exam });
    }
  }
  return out;
}

export async function clearReadingHistory(user: SessionUser, type?: "article" | "exam" | null) {
  if (type && type !== "article" && type !== "exam")
    throw new ApiError(400, "bad_type", "Unknown history type.");
  await run(
    `delete from reading_history where user_id = $1 and ($2::text is null or entity_type = $2)`,
    [user.id, type ?? null],
  );
}

/** Counts for the hub header, in one round trip. */
export async function getHubSummary(user: SessionUser): Promise<HubSummaryDto> {
  const r = await q1<Row>(
    `select
       (select count(*)::int from bookmarks b where b.user_id = $1 and b.entity_type = 'article' and ${LIVE_ARTICLE}) as saved_articles,
       (select count(*)::int from bookmarks b where b.user_id = $1 and b.entity_type = 'exam' and ${LIVE_EXAM}) as saved_exams,
       (select count(*)::int from reading_history h where h.user_id = $1) as recent,
       (select count(*)::int from downloads d where d.user_id = $1) as downloads,
       (select count(*)::int from articles a where a.created_by = $1 and a.deleted_at is null) as my_articles,
       (select count(*)::int from exams e where e.submitted_by = $1 and e.deleted_at is null) as my_exams,
       (select count(*)::int from articles a where a.created_by = $1 and a.deleted_at is null and a.status = 'pending')
         + (select count(*)::int from exams e where e.submitted_by = $1 and e.deleted_at is null and e.verification_status = 'pending') as pending`,
    [user.id],
  );
  return {
    saved: { articles: r?.saved_articles ?? 0, exams: r?.saved_exams ?? 0 },
    recent: r?.recent ?? 0,
    downloads: r?.downloads ?? 0,
    contributions: {
      articles: r?.my_articles ?? 0,
      exams: r?.my_exams ?? 0,
      pending: r?.pending ?? 0,
    },
    unreadNotifications: await unreadCount(user.id),
  };
}
