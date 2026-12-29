/**
 * Admin Broadcast Notification System.
 * Strictly restricted to administrators holding `users.manage`.
 * Fans out inside Postgres with a single INSERT ... SELECT statement so delivery scales cleanly
 * inside Cloudflare Workers' CPU budget.
 */
import { ApiError, ROLES, roleCan, type SessionUser } from "../../lib/platform/constants";
import type {
  BroadcastAudience,
  BroadcastCategory,
  BroadcastDto,
  BroadcastListResponse,
  BroadcastUniversityOption,
} from "../../lib/platform/broadcast-schemas";
import { safeUrl } from "../../lib/platform/text";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, type Row } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "./audit.server";

const needAdmin = (user: SessionUser) => {
  if (!roleCan(user.role, "users.manage")) {
    throw new ApiError(403, "forbidden", "Only administrators can send broadcast notifications.");
  }
};

function buildAudienceWhere(
  audience: BroadcastAudience,
  targetValue: string | null | undefined,
  targetUserIds?: string[],
): { sql: string; params: unknown[] } {
  const clean = (targetValue ?? "").trim();
  switch (audience) {
    case "all":
      return { sql: `status = 'active'`, params: [] };
    case "students":
      return { sql: `status = 'active' and role = 'student'`, params: [] };
    case "staff":
      return {
        sql: `status = 'active' and role in ('superadmin','admin','editor','content_manager','payment_manager','author')`,
        params: [],
      };
    case "role":
      if (!(ROLES as readonly string[]).includes(clean)) {
        throw new ApiError(400, "bad_target", "Select a valid target role.");
      }
      return { sql: `status = 'active' and role = $1`, params: [clean] };
    case "university":
      if (!clean) {
        throw new ApiError(400, "bad_target", "Select a target university.");
      }
      return {
        sql: `status = 'active' and lower(coalesce(university, '')) = lower($1)`,
        params: [clean],
      };
    case "user_ids": {
      const ids = [...new Set((targetUserIds ?? []).filter(Boolean))];
      if (ids.length === 0) {
        throw new ApiError(400, "bad_target", "Provide at least one target user ID.");
      }
      return { sql: `status = 'active' and id::text = any($1::text[])`, params: [ids] };
    }
  }
}

function toDto(r: Row): BroadcastDto {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    link: r.link ?? null,
    category: r.category as BroadcastCategory,
    audience: r.audience as BroadcastAudience,
    targetValue: r.target_value ?? null,
    recipientCount: Number(r.recipient_count ?? 0),
    readCount: Number(r.read_count ?? 0),
    sentBy: r.sent_by ?? null,
    sentByName: r.sent_by_name ?? null,
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

export async function previewBroadcastAudience(
  user: SessionUser,
  v: { audience: BroadcastAudience; targetValue?: string | null },
): Promise<{ count: number }> {
  needAdmin(user);
  const w = buildAudienceWhere(v.audience, v.targetValue);
  const row = await q1<{ n: number }>(
    `select count(*)::int as n from users where ${w.sql}`,
    w.params,
  );
  return { count: row?.n ?? 0 };
}

export async function listBroadcasts(user: SessionUser): Promise<BroadcastListResponse> {
  needAdmin(user);
  const [rows, uniRows] = await Promise.all([
    q(
      `select b.*,
              (select count(*)::int from notifications n where n.broadcast_id = b.id and n.read_at is not null) as read_count
         from broadcast_notifications b
        order by b.created_at desc
        limit 50`,
    ),
    q<{ university: string; count: number }>(
      `select university, count(*)::int as count
         from users
        where status = 'active' and university is not null and btrim(university) <> ''
        group by university
        order by count desc, university asc
        limit 100`,
    ),
  ]);
  return {
    items: rows.map(toDto),
    universities: uniRows as BroadcastUniversityOption[],
  };
}

export async function sendBroadcast(
  ctx: Ctx,
  actor: SessionUser,
  v: {
    title: string;
    body: string;
    link?: string | null;
    category: BroadcastCategory;
    audience: BroadcastAudience;
    targetValue?: string | null;
    targetUserIds?: string[];
  },
): Promise<BroadcastDto> {
  needAdmin(actor);
  const title = plainText(v.title, 120);
  const body = plainText(v.body, 600);
  if (title.length < 3) throw new ApiError(400, "bad_title", "Enter a short headline.");
  if (body.length < 10)
    throw new ApiError(400, "bad_body", "Write a message of at least 10 characters.");

  let link: string | null = null;
  if (v.link) {
    link = safeUrl(v.link);
    if (!link) {
      throw new ApiError(
        400,
        "bad_url",
        "Optional link must be a /path on this site or an https:// address.",
      );
    }
  }

  const targetValue =
    v.audience === "role" || v.audience === "university"
      ? (v.targetValue ?? "").trim() || null
      : v.audience === "user_ids"
        ? `${(v.targetUserIds ?? []).length} selected`
        : null;
  const w = buildAudienceWhere(v.audience, targetValue, v.targetUserIds);

  const countRow = await q1<{ n: number }>(
    `select count(*)::int as n from users where ${w.sql}`,
    w.params,
  );
  const recipientCount = countRow?.n ?? 0;
  if (recipientCount === 0) {
    throw new ApiError(400, "no_recipients", "No active accounts match that audience filter.");
  }

  const created = await q1(
    `insert into broadcast_notifications (
       title, body, link, category, audience, target_value, recipient_count, sent_by, sent_by_name
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     returning *`,
    [title, body, link, v.category, v.audience, targetValue, recipientCount, actor.id, actor.name],
  );
  if (!created) throw new ApiError(500, "insert_failed", "Could not create broadcast.");

  // Single set-based INSERT ... SELECT fan-out inside Postgres.
  const shiftSql = (sql: string) => sql.replace(/\$(\d+)/g, (_, num) => `$${Number(num) + 5}`);

  const delivered = await q1<{ n: number }>(
    `with inserted as (
       insert into notifications (user_id, kind, title, body, link, broadcast_id)
       select id, $1, $2, $3, $4, $5
         from users
        where ${shiftSql(w.sql)}
       returning 1
     )
     select count(*)::int as n from inserted`,
    [`broadcast:${v.category}`, title, body, link, created.id, ...w.params],
  );
  const exactCount = delivered?.n ?? recipientCount;
  if (exactCount !== recipientCount) {
    await run(`update broadcast_notifications set recipient_count = $2 where id = $1`, [
      created.id,
      exactCount,
    ]);
  }

  await audit(
    ctx,
    "broadcast.sent",
    { type: "broadcast", id: created.id },
    `${v.category} → ${v.audience}${targetValue ? ` (${targetValue})` : ""}: "${title}" (${exactCount} users)`,
  );

  return toDto({ ...created, recipient_count: exactCount, read_count: 0 });
}

export async function deleteBroadcast(ctx: Ctx, actor: SessionUser, id: string): Promise<void> {
  needAdmin(actor);
  const row = await q1<{ title: string; recipient_count: number }>(
    `delete from broadcast_notifications where id = $1 returning title, recipient_count`,
    [id],
  );
  if (!row) throw new ApiError(404, "not_found", "That broadcast no longer exists.");
  await audit(
    ctx,
    "broadcast.deleted",
    { type: "broadcast", id },
    `Retracted "${row.title}" (${row.recipient_count} recipients)`,
  );
}
