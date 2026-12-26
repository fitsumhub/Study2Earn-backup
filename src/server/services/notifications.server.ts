/** In-app notifications: written by the platform, read by the signed-in student. */
import {
  ApiError,
  roleCan,
  ROLES,
  type Permission,
  type SessionUser,
} from "../../lib/platform/constants";
import type { NotificationDto, Paged } from "../../lib/platform/types";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q, q1, run } from "../db/client.server";
import { audit } from "./audit.server";

/**
 * A note from staff to one person; it appears in their notifications. Unlike the automatic ones
 * below it throws on failure, so the sender is never told it arrived when it did not.
 */
export async function messageStudent(ctx: Ctx, userId: string, message: string) {
  const actor = requirePerm(ctx, "users.manage");
  const target = await q1<{ email: string }>(`select email from users where id = $1`, [userId]);
  if (!target) throw new ApiError(404, "not_found", "User not found.");
  await run(
    `insert into notifications (user_id, kind, title, body) values ($1, 'admin_message', $2, $3)`,
    [userId, "Message from Study2Earn", message.slice(0, 500)],
  );
  await audit(
    { user: actor, ipHash: ctx.ipHash },
    "user.messaged",
    { type: "user", id: userId },
    target.email,
  );
  return { sent: true as const };
}

export type NotificationInput = {
  kind: string;
  title: string;
  body?: string | null;
  link?: string | null;
};

export async function notifyUser(userId: string | null | undefined, n: NotificationInput) {
  if (!userId) return;
  try {
    await run(
      `insert into notifications (user_id, kind, title, body, link) values ($1, $2, $3, $4, $5)`,
      [userId, n.kind, n.title.slice(0, 200), n.body ? n.body.slice(0, 500) : null, n.link ?? null],
    );
  } catch (e) {
    // A failed notification must never fail the action that caused it.
    console.error("[notify] failed:", (e as Error).message);
  }
}

/** Tell everyone who holds a permission (editors reviewing submissions, moderators…). */
export async function notifyStaff(
  perm: Permission,
  n: NotificationInput,
  exceptUserId?: string | null,
) {
  try {
    const roles = ROLES.filter((r) => roleCan(r, perm));
    if (!roles.length) return;
    const rows = await q<{ id: string }>(
      `select id from users where role = any($1::text[]) and status = 'active' and ($2::uuid is null or id <> $2) limit 50`,
      [roles, exceptUserId ?? null],
    );
    for (const r of rows) await notifyUser(r.id, n);
  } catch (e) {
    console.error("[notify] staff fan-out failed:", (e as Error).message);
  }
}

type Row = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function listNotifications(
  user: SessionUser,
  opts: { page?: number; pageSize?: number; unreadOnly?: boolean } = {},
): Promise<Paged<NotificationDto> & { unread: number }> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(5, opts.pageSize ?? 20));
  const where = `user_id = $1${opts.unreadOnly ? " and read_at is null" : ""}`;
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from notifications where ${where}`,
    [user.id],
  ))!.n;
  const rows = await q<Row>(
    `select id, kind, title, body, link, read_at, created_at from notifications where ${where}
      order by created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    [user.id],
  );
  return {
    items: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      link: r.link,
      read: !!r.read_at,
      createdAt: new Date(r.created_at).toISOString(),
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    unread: await unreadCount(user.id),
  };
}

export async function unreadCount(userId: string): Promise<number> {
  return (await q1<{ n: number }>(
    `select count(*)::int as n from notifications where user_id = $1 and read_at is null`,
    [userId],
  ))!.n;
}

export async function markRead(user: SessionUser, ids: string[] | "all") {
  if (ids === "all") {
    await run(`update notifications set read_at = now() where user_id = $1 and read_at is null`, [
      user.id,
    ]);
  } else if (ids.length) {
    await run(
      `update notifications set read_at = now() where user_id = $1 and id = any($2::uuid[]) and read_at is null`,
      [user.id, ids.slice(0, 100)],
    );
  }
  return unreadCount(user.id);
}

export async function pruneNotifications() {
  await run(`delete from notifications where created_at < now() - interval '90 days'`);
}
