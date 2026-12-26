/**
 * Studio dashboard: work queues, content totals and analytics built from first-party data
 * (page_views for article/exam pages, downloads, search_queries, audit_logs).
 *
 * "Content views" are views of article and past-exam pages only — the site does not record every
 * page. Full-site traffic comes from GA4 once its measurement ID is set in SEO settings.
 */
import { ApiError, roleCan, type SessionUser } from "../../lib/platform/constants";
import type { AuditEntryDto, CmsBadgesDto, DashboardDto } from "../../lib/platform/types";
import { q, q1 } from "../db/client.server";
import { listAudit, type AuditRow } from "./audit.server";
import { zeroResultQueries } from "./search.server";
import { getSetting } from "./settings.server";

const n = async (sql: string, params: unknown[] = []) =>
  (await q1<{ n: number }>(sql, params))?.n ?? 0;

/** True if the user can open the studio at all (respects Superadmin console ON/OFF switch). */
export async function canUseStudio(user: SessionUser | null): Promise<boolean> {
  // Students can submit articles, but from /blog/write — not from the staff screens.
  if (!user || user.role === "student") return false;
  if (user.role !== "superadmin") {
    const policy = await getSetting("rbac.policy");
    const roleKey = user.role as keyof typeof policy.consoleAccess;
    if (policy.consoleAccess && policy.consoleAccess[roleKey] === false) return false;
  }
  return (
    roleCan(user.role, "article.submit") ||
    roleCan(user.role, "article.write") ||
    roleCan(user.role, "exam.manage") ||
    roleCan(user.role, "submissions.review") ||
    roleCan(user.role, "comment.moderate") ||
    roleCan(user.role, "payments.manage") ||
    roleCan(user.role, "users.manage")
  );
}

export async function getCmsBadges(user: SessionUser): Promise<CmsBadgesDto> {
  const can = (p: Parameters<typeof roleCan>[1]) => roleCan(user.role, p);
  const [
    pendingExams,
    pendingArticles,
    scheduledArticles,
    pendingComments,
    openReports,
    newInquiries,
    pendingRoleRequests,
  ] = await Promise.all([
    can("exam.manage") || can("submissions.review")
      ? n(
          `select count(*)::int as n from exams where verification_status = 'pending' and deleted_at is null`,
        )
      : 0,
    can("article.manage")
      ? n(
          `select count(*)::int as n from articles a where a.deleted_at is null and (a.status = 'pending' or exists (select 1 from article_edits e where e.article_id = a.id and e.status = 'pending'))`,
        )
      : 0,
    can("article.manage")
      ? n(
          `select count(*)::int as n from articles where status = 'scheduled' and deleted_at is null`,
        )
      : 0,
    can("comment.moderate")
      ? n(`select count(*)::int as n from comments where status = 'pending'`)
      : 0,
    can("report.manage")
      ? n(`select count(*)::int as n from reports where status in ('open', 'reviewing')`)
      : 0,
    can("promo.manage") || can("users.manage")
      ? n(`select count(*)::int as n from contact_inquiries where status = 'new'`)
      : 0,
    can("users.manage")
      ? n(`select count(*)::int as n from role_requests where status = 'pending'`)
      : 0,
  ]);
  return {
    pendingExams,
    pendingArticles,
    scheduledArticles,
    pendingComments,
    openReports,
    newInquiries,
    pendingRoleRequests,
  };
}

export function toAuditEntry(r: AuditRow): AuditEntryDto {
  return {
    id: Number(r.id),
    actor: r.actor_label,
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    summary: r.summary,
    at: new Date(r.created_at).toISOString(),
  };
}

export async function listAuditEntries(
  user: SessionUser,
  opts: { page?: number; action?: string; entityType?: string; actor?: string },
) {
  if (!roleCan(user.role, "audit.view"))
    throw new ApiError(403, "forbidden", "Only administrators can read the audit log.");
  const res = await listAudit({ ...opts, pageSize: 40 });
  return { ...res, items: res.items.map(toAuditEntry) };
}

export async function getDashboard(user: SessionUser, daysRaw?: number): Promise<DashboardDto> {
  if (!(await canUseStudio(user)))
    throw new ApiError(403, "forbidden", "You don't have access to the studio.");
  const days = [7, 30, 90].includes(Number(daysRaw)) ? Number(daysRaw) : 30;
  const out: DashboardDto = { days, badges: await getCmsBadges(user) };

  if (roleCan(user.role, "article.write") || roleCan(user.role, "article.submit")) {
    const rows = await q<{ status: string; n: number }>(
      `select status, count(*)::int as n from articles where created_by = $1 and deleted_at is null group by status`,
      [user.id],
    );
    const by = Object.fromEntries(rows.map((r) => [r.status, r.n]));
    out.mine = {
      draft: by.draft ?? 0,
      pending: by.pending ?? 0,
      scheduled: by.scheduled ?? 0,
      published: by.published ?? 0,
      rejected: by.rejected ?? 0,
    };
  }

  if (roleCan(user.role, "analytics.view")) {
    const since = `now() - ($1::int * interval '1 day')`;
    const [articles, exams, students, comments, downloads, contentViews] = await Promise.all([
      n(
        `select count(*)::int as n from articles where status = 'published' and deleted_at is null`,
      ),
      n(
        `select count(*)::int as n from exams where verification_status = 'verified' and deleted_at is null`,
      ),
      n(`select count(*)::int as n from users where role = 'student' and status = 'active'`),
      n(`select count(*)::int as n from comments where status = 'visible'`),
      n(`select count(*)::int as n from downloads`),
      n(`select count(*)::int as n from page_views`),
    ]);
    out.totals = { articles, exams, students, comments, downloads, contentViews };

    const series = await q<{ day: string; views: number; visitors: number }>(
      `select to_char(d, 'YYYY-MM-DD') as day, coalesce(v.views, 0)::int as views, coalesce(v.visitors, 0)::int as visitors
         from generate_series(date_trunc('day', now()) - (($1::int - 1) * interval '1 day'), date_trunc('day', now()), interval '1 day') as d
         left join (
           select date_trunc('day', created_at) as day, count(*) as views, count(distinct session_id) as visitors
             from page_views
            where created_at >= date_trunc('day', now()) - (($1::int - 1) * interval '1 day')
            group by 1
         ) v on v.day = d
        order by d`,
      [days],
    );
    const cur = await q1<{ views: number; visitors: number }>(
      `select count(*)::int as views, count(distinct session_id)::int as visitors from page_views where created_at >= ${since}`,
      [days],
    );
    const prev = await q1<{ views: number; visitors: number }>(
      `select count(*)::int as views, count(distinct session_id)::int as visitors from page_views
        where created_at >= now() - ($1::int * 2 * interval '1 day') and created_at < ${since}`,
      [days],
    );
    out.traffic = {
      series,
      views: cur?.views ?? 0,
      visitors: cur?.visitors ?? 0,
      prevViews: prev?.views ?? 0,
      prevVisitors: prev?.visitors ?? 0,
    };

    out.topArticles = await q(
      `select a.id, a.slug, a.title, count(*)::int as views
         from page_views pv join articles a on a.id = pv.entity_id
        where pv.entity_type = 'article' and pv.created_at >= ${since} and a.deleted_at is null
        group by a.id, a.slug, a.title order by views desc, a.title limit 8`,
      [days],
    );
    out.topExams = await q(
      `select e.id, e.slug, e.title,
              (select count(*)::int from page_views pv where pv.entity_type = 'exam' and pv.entity_id = e.id and pv.created_at >= ${since}) as views,
              (select count(*)::int from downloads d where d.exam_id = e.id and d.created_at >= ${since}) as downloads
         from exams e
        where e.verification_status = 'verified' and e.deleted_at is null
        order by downloads desc, views desc, e.title limit 8`,
      [days],
    );
    out.topExams = out.topExams.filter((x) => x.views > 0 || x.downloads > 0);
    out.sources = await q(
      `select coalesce(referrer_host, '(direct)') as host, count(*)::int as views from page_views
        where created_at >= ${since} group by 1 order by views desc limit 8`,
      [days],
    );
    out.devices = await q(
      `select coalesce(device, 'unknown') as device, count(*)::int as views from page_views where created_at >= ${since} group by 1 order by views desc`,
      [days],
    );
    out.languages = await q(
      `select coalesce(lang, 'en') as lang, count(*)::int as views from page_views where created_at >= ${since} group by 1 order by views desc`,
      [days],
    );
    const top = await q<{ query: string; searches: number }>(
      `select lower(query) as query, count(*)::int as searches from search_queries
        where created_at >= ${since} group by 1 order by searches desc, query limit 10`,
      [days],
    );
    out.searches = { top, zero: await zeroResultQueries(days, 10) };
  }

  if (roleCan(user.role, "audit.view")) {
    out.recent = (await listAudit({ pageSize: 8 })).items.map(toAuditEntry);
  }
  return out;
}
