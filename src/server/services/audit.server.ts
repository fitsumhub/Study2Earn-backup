/** Append-only audit trail of every staff / security-relevant action. */
import type { Db } from "../db/client.server";
import { getDb, q } from "../db/client.server";
import type { Ctx } from "../auth/ctx.server";

export type AuditActor = Pick<Ctx, "user" | "ipHash"> | { user: null; ipHash?: string | null };

async function writeAudit(
  conn: Db,
  actor: AuditActor,
  action: string,
  entity?: { type: string; id?: string | null } | null,
  summary?: string,
  metadata?: Record<string, unknown>,
) {
  await conn.query(
    `insert into audit_logs (actor_id, actor_label, action, entity_type, entity_id, summary, metadata, ip_hash)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      actor.user?.id ?? null,
      actor.user ? `${actor.user.name} <${actor.user.email}>` : "system",
      action,
      entity?.type ?? null,
      entity?.id ?? null,
      (summary ?? "").slice(0, 500) || null,
      JSON.stringify(metadata ?? {}),
      actor.ipHash ?? null,
    ],
  );
}

export async function audit(
  actor: AuditActor,
  action: string,
  entity?: { type: string; id?: string | null } | null,
  summary?: string,
  metadata?: Record<string, unknown>,
  db?: Db,
): Promise<void> {
  try {
    await writeAudit(db ?? (await getDb()), actor, action, entity, summary, metadata);
  } catch (e) {
    // Auditing must never take the real action down with it, but it must never fail silently.
    console.error("[audit] failed to record", action, (e as Error).message);
  }
}

/** For money: written in the same transaction, so the change and its record exist together or not at all. */
export async function auditMoney(
  db: Db,
  actor: AuditActor,
  action: string,
  entity: { type: string; id: string },
  summary: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  await writeAudit(db, actor, action, entity, summary, metadata);
}

export type AuditRow = {
  id: number;
  actor_id: string | null;
  actor_label: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export async function listAudit(opts: {
  page?: number;
  pageSize?: number;
  action?: string;
  entityType?: string;
  actor?: string;
}) {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 30));
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.action) {
    params.push(`${opts.action}%`);
    where.push(`action like $${params.length}`);
  }
  if (opts.entityType) {
    params.push(opts.entityType);
    where.push(`entity_type = $${params.length}`);
  }
  if (opts.actor) {
    params.push(`%${opts.actor.toLowerCase()}%`);
    where.push(`lower(coalesce(actor_label, '')) like $${params.length}`);
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const total = (
    await q<{ n: number }>(`select count(*)::int as n from audit_logs ${w}`, params)
  )[0].n;
  const items = await q<AuditRow>(
    `select id, actor_id, actor_label, action, entity_type, entity_id, summary, metadata, created_at
       from audit_logs ${w} order by id desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}
