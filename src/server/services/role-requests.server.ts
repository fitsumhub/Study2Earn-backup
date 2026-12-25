/**
 * Role-based access request workflow.
 * Any signed-in user may request a higher role (`contributor`, `author`, `editor`, or `admin`).
 * Only administrators holding `users.manage` can list, approve, or reject requests.
 */
import crypto from "node:crypto";

import { ApiError, ROLE_LABELS, roleCan, type Role, type SessionUser } from "../../lib/platform/constants";
import { isConsoleRole, ROLE_RANK } from "../../lib/platform/admin-access";
import {
  DEFAULT_RBAC_POLICY,
  type RbacPolicyDto,
  type RequestableRole,
  type RoleCountsDto,
  type RoleRequestDto,
  type RoleRequestsListResponse,
  type RoleRequestStatus,
  TOGGLEABLE_CONSOLE_ROLES,
} from "../../lib/platform/role-requests-schemas";
import { safeUrl } from "../../lib/platform/text";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, type Row } from "../db/client.server";
import { env } from "../env.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "./audit.server";
import { destroyUserSessions } from "../auth/session.server";
import { sendMail } from "./mail.server";
import { getSetting, setSetting } from "./settings.server";

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeRefCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) code += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  return `REQ-${code}`;
}

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

function toDto(r: Row): RoleRequestDto {
  return {
    id: r.id,
    refCode: r.ref_code,
    userId: r.user_id,
    userName: r.user_name ?? undefined,
    userEmail: r.user_email ?? undefined,
    userUniversity: r.user_university ?? null,
    requestedRole: r.requested_role as RequestableRole,
    currentRole: r.role_before as Role,
    organization: r.organization ?? null,
    experience: r.experience ?? null,
    reason: r.reason,
    status: r.status as RoleRequestStatus,
    reviewerId: r.reviewer_id ?? null,
    reviewerName: r.reviewer_name ?? null,
    reviewNote: r.review_note ?? null,
    reviewedAt: iso(r.reviewed_at),
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

const needAdmin = (user: SessionUser) => {
  if (!roleCan(user.role, "users.manage")) {
    throw new ApiError(403, "forbidden", "Only administrators can manage role requests.");
  }
};

const needSuperadmin = (user: SessionUser) => {
  if (!roleCan(user.role, "rbac.manage")) {
    throw new ApiError(403, "forbidden", "Only a Superadmin can change RBAC access controls.");
  }
};

/** Read live RBAC ON/OFF policy (merged safely with defaults). */
export async function getRbacPolicy(): Promise<RbacPolicyDto> {
  const raw = await getSetting("rbac.policy");
  return {
    roleRequestsEnabled:
      typeof raw.roleRequestsEnabled === "boolean"
        ? raw.roleRequestsEnabled
        : DEFAULT_RBAC_POLICY.roleRequestsEnabled,
    roleRequestsClosedMessage:
      typeof raw.roleRequestsClosedMessage === "string" && raw.roleRequestsClosedMessage.trim()
        ? raw.roleRequestsClosedMessage
        : DEFAULT_RBAC_POLICY.roleRequestsClosedMessage,
    requestableRoles: {
      ...DEFAULT_RBAC_POLICY.requestableRoles,
      ...(raw.requestableRoles ?? {}),
    },
    consoleAccess: {
      ...DEFAULT_RBAC_POLICY.consoleAccess,
      ...(raw.consoleAccess ?? {}),
    },
  };
}

/**
 * Superadmin-only: update RBAC ON/OFF controls.
 * Immediately revokes active sessions for any console role switched from ON → OFF so access stops
 * right away. `superadmin` can never be turned off.
 */
export async function saveRbacPolicy(
  ctx: Ctx,
  actor: SessionUser,
  next: RbacPolicyDto,
): Promise<RbacPolicyDto> {
  needSuperadmin(actor);
  const prev = await getRbacPolicy();
  const closedMsg =
    plainText(next.roleRequestsClosedMessage, 300) ||
    DEFAULT_RBAC_POLICY.roleRequestsClosedMessage;

  const saved = await setSetting(
    "rbac.policy",
    {
      roleRequestsEnabled: Boolean(next.roleRequestsEnabled),
      roleRequestsClosedMessage: closedMsg,
      requestableRoles: {
        contributor: Boolean(next.requestableRoles.contributor),
        author: Boolean(next.requestableRoles.author),
        payment_manager: Boolean(next.requestableRoles.payment_manager),
        content_manager: Boolean(next.requestableRoles.content_manager),
        editor: Boolean(next.requestableRoles.editor),
        admin: Boolean(next.requestableRoles.admin),
      },
      consoleAccess: {
        admin: Boolean(next.consoleAccess.admin),
        editor: Boolean(next.consoleAccess.editor),
        payment_manager: Boolean(next.consoleAccess.payment_manager),
        content_manager: Boolean(next.consoleAccess.content_manager),
        author: Boolean(next.consoleAccess.author),
      },
    },
    actor.id,
  );

  // Immediately revoke active sessions for any role whose console access was just switched OFF.
  const disabledRoles: string[] = [];
  for (const role of TOGGLEABLE_CONSOLE_ROLES) {
    if (prev.consoleAccess[role] && !saved.consoleAccess[role]) {
      disabledRoles.push(role);
      await run(`delete from sessions where user_id in (select id from users where role = $1)`, [
        role,
      ]);
    }
  }

  await audit(
    ctx,
    "rbac.policy_updated",
    { type: "setting", id: "rbac.policy" },
    `requests=${saved.roleRequestsEnabled ? "ON" : "OFF"}; disabled_consoles=${disabledRoles.join(",") || "none"}`,
  );

  return saved;
}

export async function submitRoleRequest(
  ctx: Ctx,
  user: SessionUser,
  v: {
    requestedRole: RequestableRole;
    organization?: string | null;
    experience?: string | null;
    reason: string;
  },
): Promise<RoleRequestDto> {
  if (user.role === "superadmin" || user.role === "admin") {
    throw new ApiError(400, "already_highest", "Your account already has administrator access.");
  }
  const policy = await getRbacPolicy();
  if (!policy.roleRequestsEnabled) {
    throw new ApiError(403, "role_requests_closed", policy.roleRequestsClosedMessage);
  }
  if (!policy.requestableRoles[v.requestedRole]) {
    throw new ApiError(
      403,
      "role_disabled",
      `Requests for ${ROLE_LABELS[v.requestedRole].en} are currently paused.`,
    );
  }
  if (ROLE_RANK[v.requestedRole] <= ROLE_RANK[user.role]) {
    throw new ApiError(
      400,
      "already_has_role",
      `Your account already has the ${ROLE_LABELS[user.role].en} role or higher.`,
    );
  }

  const existing = await q1<{ id: string; ref_code: string }>(
    `select id, ref_code from role_requests where user_id = $1 and status = 'pending' limit 1`,
    [user.id],
  );
  if (existing) {
    throw new ApiError(
      409,
      "duplicate_pending",
      `You already have a pending request (${existing.ref_code}). Wait for review or cancel it first.`,
    );
  }

  let experience: string | null = null;
  if (v.experience) {
    const raw = plainText(v.experience, 300);
    if (/^javascript:|^data:|^vbscript:/i.test(raw)) {
      throw new ApiError(400, "bad_url", "Enter a plain link (https://…) or short note.");
    }
    if (/^https?:\/\//i.test(raw)) {
      const checked = safeUrl(raw);
      if (!checked) throw new ApiError(400, "bad_url", "Enter a valid https:// link.");
      experience = checked;
    } else {
      experience = raw || null;
    }
  }

  const cleanOrg = v.organization ? plainText(v.organization, 140) || null : null;
  const cleanReason = plainText(v.reason, 2000);
  if (cleanReason.length < 20) {
    throw new ApiError(400, "bad_reason", "Explain why you need this role (at least 20 characters).");
  }

  let row: Row | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const refCode = makeRefCode();
    try {
      row = await q1(
        `insert into role_requests (
           ref_code, user_id, requested_role, role_before, organization, experience, reason
         ) values ($1, $2, $3, $4, $5, $6, $7)
         returning *`,
        [refCode, user.id, v.requestedRole, user.role, cleanOrg, experience, cleanReason],
      );
      if (row) break;
    } catch (e) {
      const msg = String((e as Error).message);
      if (msg.includes("role_requests_one_pending_uq")) {
        throw new ApiError(409, "duplicate_pending", "You already have a pending role request.");
      }
      if (attempt === 3 || !msg.includes("ref_code")) throw e;
    }
  }
  if (!row) throw new ApiError(500, "insert_failed", "Could not submit your request. Try again.");

  await audit(
    ctx,
    "role_request.created",
    { type: "role_request", id: row.id },
    `${user.email} requested ${v.requestedRole} (${row.ref_code})`,
  );

  // Best-effort email notification to platform admin; never fails submission.
  const notifyTo = (env("CONTACT_NOTIFY_EMAIL") ?? env("ADMIN_EMAIL") ?? "").trim();
  if (notifyTo) {
    try {
      await sendMail({
        to: notifyTo,
        subject: `[Study2Earn Role Request] ${row.ref_code} — ${user.name} (${v.requestedRole})`,
        text: [
          `Reference: ${row.ref_code}`,
          `Applicant: ${user.name} <${user.email}>`,
          `Current role: ${user.role}`,
          `Requested role: ${v.requestedRole}`,
          cleanOrg ? `University / Org: ${cleanOrg}` : null,
          experience ? `Experience / Link: ${experience}` : null,
          "",
          cleanReason,
        ]
          .filter((l): l is string => l !== null)
          .join("\n"),
      });
    } catch {
      /* best-effort only */
    }
  }

  return toDto(row);
}

export async function getMyRoleRequests(user: SessionUser): Promise<RoleRequestDto[]> {
  const rows = await q(
    `select rr.*, rv.name as reviewer_name
       from role_requests rr
       left join users rv on rv.id = rr.reviewer_id
      where rr.user_id = $1
      order by rr.created_at desc
      limit 15`,
    [user.id],
  );
  return rows.map(toDto);
}

export async function cancelMyRoleRequest(
  ctx: Ctx,
  user: SessionUser,
  id: string,
): Promise<void> {
  const row = await q1<{ id: string; ref_code: string; user_id: string; status: string }>(
    `select id, ref_code, user_id, status from role_requests where id = $1`,
    [id],
  );
  if (!row || row.user_id !== user.id) {
    throw new ApiError(404, "not_found", "Role request not found.");
  }
  if (row.status !== "pending") {
    throw new ApiError(400, "not_pending", "Only pending requests can be cancelled.");
  }
  await run(
    `update role_requests set status = 'cancelled', updated_at = now() where id = $1 and user_id = $2`,
    [id, user.id],
  );
  await audit(
    ctx,
    "role_request.cancelled",
    { type: "role_request", id },
    `${user.email} cancelled ${row.ref_code}`,
  );
}

export async function getRoleCounts(user: SessionUser): Promise<RoleCountsDto> {
  needAdmin(user);
  const [reqRow, userRow] = await Promise.all([
    q1<{ pending: number }>(
      `select count(*)::int as pending from role_requests where status = 'pending'`,
    ),
    q1<{
      superadmins: number;
      admins: number;
      editors: number;
      payment_managers: number;
      content_managers: number;
      authors: number;
      contributors: number;
      students: number;
    }>(
      `select
         count(*) filter (where role = 'superadmin')::int as superadmins,
         count(*) filter (where role = 'admin')::int as admins,
         count(*) filter (where role = 'editor')::int as editors,
         count(*) filter (where role = 'payment_manager')::int as payment_managers,
         count(*) filter (where role = 'content_manager')::int as content_managers,
         count(*) filter (where role = 'author')::int as authors,
         count(*) filter (where role = 'contributor')::int as contributors,
         count(*) filter (where role = 'student')::int as students
       from users`,
    ),
  ]);
  return {
    pendingRequests: reqRow?.pending ?? 0,
    superadmins: userRow?.superadmins ?? 0,
    admins: userRow?.admins ?? 0,
    editors: userRow?.editors ?? 0,
    paymentManagers: userRow?.payment_managers ?? 0,
    contentManagers: userRow?.content_managers ?? 0,
    authors: userRow?.authors ?? 0,
    contributors: userRow?.contributors ?? 0,
    students: userRow?.students ?? 0,
  };
}

export async function listRoleRequests(
  user: SessionUser,
  opts: {
    status?: RoleRequestStatus | null;
    role?: RequestableRole | null;
    q?: string | null;
  } = {},
): Promise<RoleRequestsListResponse> {
  needAdmin(user);
  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.status) {
    params.push(opts.status);
    where.push(`rr.status = $${params.length}`);
  }
  if (opts.role) {
    params.push(opts.role);
    where.push(`rr.requested_role = $${params.length}`);
  }
  if (opts.q && opts.q.trim()) {
    params.push(`%${opts.q.trim().toLowerCase()}%`);
    const p = `$${params.length}`;
    where.push(
      `(lower(u.name) like ${p} or lower(u.email) like ${p} or lower(rr.ref_code) like ${p} or lower(coalesce(rr.organization, '')) like ${p})`,
    );
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";

  const [rows, counts] = await Promise.all([
    q(
      `select rr.*,
              u.name as user_name,
              u.email as user_email,
              u.university as user_university,
              rv.name as reviewer_name
         from role_requests rr
         join users u on u.id = rr.user_id
         left join users rv on rv.id = rr.reviewer_id
         ${w}
        order by case rr.status when 'pending' then 0 when 'approved' then 1 when 'rejected' then 2 else 3 end,
                 rr.created_at desc
        limit 100`,
      params,
    ),
    getRoleCounts(user),
  ]);

  return { items: rows.map(toDto), counts };
}

export async function reviewRoleRequest(
  ctx: Ctx,
  actor: SessionUser,
  v: { id: string; decision: "approved" | "rejected"; reviewNote?: string | null },
): Promise<RoleRequestDto> {
  needAdmin(actor);
  const existing = await q1<{
    id: string;
    ref_code: string;
    user_id: string;
    requested_role: RequestableRole;
    status: string;
    user_email: string;
    user_role: Role;
  }>(
    `select rr.id, rr.ref_code, rr.user_id, rr.requested_role, rr.status,
            u.email as user_email, u.role as user_role
       from role_requests rr
       join users u on u.id = rr.user_id
      where rr.id = $1`,
    [v.id],
  );
  if (!existing) throw new ApiError(404, "not_found", "Role request not found.");
  if (existing.user_id === actor.id) {
    throw new ApiError(400, "self_review", "You can't review your own role request.");
  }
  if (existing.status !== "pending") {
    throw new ApiError(400, "already_reviewed", "This request has already been reviewed.");
  }
  if (existing.requested_role === "admin" && !roleCan(actor.role, "rbac.manage")) {
    throw new ApiError(
      403,
      "forbidden",
      "Only a Superadmin can approve or decline Administrator role requests.",
    );
  }

  const note = v.reviewNote ? plainText(v.reviewNote, 1000) || null : null;

  // Claim the pending row atomically so two admins clicking simultaneously cannot double-apply.
  const updated = await q1(
    `update role_requests
        set status = $2,
            reviewer_id = $3,
            review_note = $4,
            reviewed_at = now(),
            updated_at = now()
      where id = $1 and status = 'pending'
      returning *`,
    [v.id, v.decision, actor.id, note],
  );
  if (!updated) throw new ApiError(409, "already_reviewed", "This request was just reviewed.");

  if (v.decision === "approved") {
    // Only upgrade — never accidentally downgrade a user already promoted higher.
    if (ROLE_RANK[existing.requested_role] > ROLE_RANK[existing.user_role]) {
      await run(`update users set role = $2, updated_at = now() where id = $1`, [
        existing.user_id,
        existing.requested_role,
      ]);
      // Force fresh sign-in so elevated console accounts receive a role-scoped session lifetime (24h admin/payment_manager, 7d editor/author).
      if (isConsoleRole(existing.requested_role)) {
        await destroyUserSessions(existing.user_id);
      }
      await audit(
        ctx,
        "user.role_changed",
        { type: "user", id: existing.user_id },
        `${existing.user_email}: ${existing.user_role} → ${existing.requested_role} (via ${existing.ref_code})`,
      );
    }
  }

  await audit(
    ctx,
    v.decision === "approved" ? "role_request.approved" : "role_request.rejected",
    { type: "role_request", id: existing.id },
    `${existing.ref_code} ${existing.user_email} (${existing.requested_role})`,
  );

  // Best-effort notification to the applicant if email is configured.
  try {
    await sendMail({
      to: existing.user_email,
      subject:
        v.decision === "approved"
          ? `Your Study2Earn ${ROLE_LABELS[existing.requested_role].en} request was approved`
          : `Update on your Study2Earn role request (${existing.ref_code})`,
      text: [
        `Reference: ${existing.ref_code}`,
        `Requested role: ${ROLE_LABELS[existing.requested_role].en}`,
        `Decision: ${v.decision === "approved" ? "Approved" : "Declined"}`,
        note ? `Note from admin: ${note}` : null,
      ]
        .filter((l): l is string => l !== null)
        .join("\n"),
    });
  } catch {
    /* best-effort only */
  }

  const enriched = await q1(
    `select rr.*, u.name as user_name, u.email as user_email, u.university as user_university, rv.name as reviewer_name
       from role_requests rr
       join users u on u.id = rr.user_id
       left join users rv on rv.id = rr.reviewer_id
      where rr.id = $1`,
    [v.id],
  );
  return toDto(enriched ?? updated);
}
