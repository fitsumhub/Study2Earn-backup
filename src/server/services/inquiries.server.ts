/**
 * Contact, promotion/advertising, partnership, and support inquiries.
 * Public submissions are stored in `contact_inquiries` (RLS on) with an honest best-effort email
 * notification when RESEND_API_KEY + CONTACT_NOTIFY_EMAIL (or ADMIN_EMAIL) are configured.
 * Staff with `promo.manage` or `users.manage` (admins & editors) manage the inbox.
 */
import crypto from "node:crypto";

import { ApiError, roleCan, type SessionUser } from "../../lib/platform/constants";
import {
  INQUIRY_PLACEMENT_LABELS,
  INQUIRY_TOPIC_META,
  type InquiryAdminDto,
  type InquiryCountsDto,
  type InquiryListResponse,
  type InquiryPlacement,
  type InquiryStatus,
  type InquiryTopic,
} from "../../lib/platform/contact-schemas";
import { safeUrl } from "../../lib/platform/text";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, type Row } from "../db/client.server";
import { env } from "../env.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "./audit.server";
import { sendMail } from "./mail.server";

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeRefCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) code += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  return `S2E-${code}`;
}

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

function toDto(r: Row): InquiryAdminDto {
  return {
    id: r.id,
    refCode: r.ref_code,
    topic: r.topic as InquiryTopic,
    name: r.name,
    email: r.email,
    phone: r.phone ?? null,
    organization: r.organization ?? null,
    subject: r.subject,
    message: r.message,
    budgetEtb: r.budget_etb ?? null,
    placement: (r.placement as InquiryPlacement | null) ?? null,
    durationDays: r.duration_days ?? null,
    websiteUrl: r.website_url ?? null,
    userId: r.user_id ?? null,
    status: r.status as InquiryStatus,
    adminNotes: r.admin_notes ?? null,
    handledBy: r.handled_by ?? null,
    handledAt: iso(r.handled_at),
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

const canManage = (user: SessionUser) =>
  roleCan(user.role, "promo.manage") || roleCan(user.role, "users.manage");

const need = (user: SessionUser) => {
  if (!canManage(user)) {
    throw new ApiError(403, "forbidden", "You don't have permission to view inquiries.");
  }
};

export async function submitInquiry(
  ctx: Ctx,
  v: {
    topic: InquiryTopic;
    name: string;
    email: string;
    phone?: string | null;
    organization?: string | null;
    subject: string;
    message: string;
    budgetEtb?: number | null;
    placement?: InquiryPlacement | null;
    durationDays?: number | null;
    websiteUrl?: string | null;
    companyTrap?: string | null;
  },
): Promise<{ refCode: string; notified: boolean }> {
  // Honeypot triggered: accept silently without storing spam or alerting staff.
  if (v.companyTrap && v.companyTrap.trim().length > 0) {
    return { refCode: makeRefCode(), notified: false };
  }

  let websiteUrl: string | null = null;
  if (v.websiteUrl) {
    const candidate = /^https?:\/\//i.test(v.websiteUrl)
      ? v.websiteUrl
      : v.websiteUrl.startsWith("/")
        ? v.websiteUrl
        : `https://${v.websiteUrl}`;
    websiteUrl = safeUrl(candidate);
    if (!websiteUrl || !/^https?:\/\//i.test(websiteUrl)) {
      throw new ApiError(
        400,
        "bad_url",
        "Website or channel link: enter a valid https:// address.",
      );
    }
  }

  const isPromo = v.topic === "promotion";
  const cleanName = plainText(v.name, 100);
  const cleanEmail = v.email.trim().toLowerCase().slice(0, 254);
  const cleanPhone = v.phone ? plainText(v.phone, 80) || null : null;
  const cleanOrg = v.organization ? plainText(v.organization, 120) || null : null;
  const cleanSubject = plainText(v.subject, 140);
  const cleanMessage = plainText(v.message, 3000);
  const budgetEtb = isPromo && v.budgetEtb != null ? v.budgetEtb : null;
  const placement = isPromo && v.placement ? v.placement : null;
  const durationDays = isPromo && v.durationDays != null ? v.durationDays : null;

  if (!cleanName || cleanName.length < 2) {
    throw new ApiError(400, "bad_name", "Enter your name.");
  }
  if (!cleanSubject || cleanSubject.length < 3) {
    throw new ApiError(400, "bad_subject", "Enter a short subject line.");
  }
  if (!cleanMessage || cleanMessage.length < 15) {
    throw new ApiError(400, "bad_message", "Write at least 15 characters in your message.");
  }

  // Retry on the astronomically rare ref_code collision.
  let row: Row | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const refCode = makeRefCode();
    try {
      row = await q1(
        `insert into contact_inquiries (
           ref_code, topic, name, email, phone, organization, subject, message,
           budget_etb, placement, duration_days, website_url, user_id, ip_hash, user_agent
         ) values (
           $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10, $11, $12, $13, $14, $15
         ) returning ref_code, created_at`,
        [
          refCode,
          v.topic,
          cleanName,
          cleanEmail,
          cleanPhone,
          cleanOrg,
          cleanSubject,
          cleanMessage,
          budgetEtb,
          placement,
          durationDays,
          websiteUrl,
          ctx.user?.id ?? null,
          ctx.ipHash ?? null,
          ctx.userAgent ? ctx.userAgent.slice(0, 300) : null,
        ],
      );
      if (row) break;
    } catch (e) {
      if (attempt === 3 || !String((e as Error).message).includes("ref_code")) throw e;
    }
  }
  if (!row) throw new ApiError(500, "insert_failed", "Could not save your message. Try again.");

  const savedRef = row.ref_code as string;

  // Best-effort staff email alert; never fails submission if email is unconfigured.
  let notified = false;
  const notifyTo = (env("CONTACT_NOTIFY_EMAIL") ?? env("ADMIN_EMAIL") ?? "").trim();
  if (notifyTo) {
    const topicLabel = INQUIRY_TOPIC_META[v.topic].label;
    const lines = [
      `Reference: ${savedRef}`,
      `Category: ${topicLabel}`,
      `From: ${cleanName} <${cleanEmail}>`,
      cleanPhone ? `Phone / Telegram: ${cleanPhone}` : null,
      cleanOrg ? `Organization: ${cleanOrg}` : null,
      placement ? `Placement: ${INQUIRY_PLACEMENT_LABELS[placement]}` : null,
      budgetEtb != null ? `Estimated Budget: ${budgetEtb.toLocaleString()} ETB` : null,
      durationDays != null ? `Duration: ${durationDays} day(s)` : null,
      websiteUrl ? `Website / Link: ${websiteUrl}` : null,
      "",
      `Subject: ${cleanSubject}`,
      "",
      cleanMessage,
    ].filter((l): l is string => l !== null);
    try {
      const res = await sendMail({
        to: notifyTo,
        subject: `[Study2Earn ${topicLabel}] ${savedRef} — ${cleanSubject}`,
        text: lines.join("\n"),
      });
      notified = res.delivered;
    } catch {
      notified = false;
    }
  }

  return { refCode: savedRef, notified };
}

export async function getInquiryCounts(user: SessionUser): Promise<InquiryCountsDto> {
  need(user);
  const r = await q1<{
    total: number;
    new_count: number;
    reviewing_count: number;
    replied_count: number;
    promotion_count: number;
  }>(
    `select
       count(*)::int as total,
       count(*) filter (where status = 'new')::int as new_count,
       count(*) filter (where status = 'reviewing')::int as reviewing_count,
       count(*) filter (where status = 'replied')::int as replied_count,
       count(*) filter (where topic = 'promotion')::int as promotion_count
     from contact_inquiries`,
  );
  return {
    total: r?.total ?? 0,
    newCount: r?.new_count ?? 0,
    reviewingCount: r?.reviewing_count ?? 0,
    repliedCount: r?.replied_count ?? 0,
    promotionCount: r?.promotion_count ?? 0,
  };
}

export async function listInquiries(
  user: SessionUser,
  opts: {
    status?: InquiryStatus | null;
    topic?: InquiryTopic | null;
    q?: string | null;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<InquiryListResponse> {
  need(user);
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 25));
  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.status) {
    params.push(opts.status);
    where.push(`status = $${params.length}`);
  }
  if (opts.topic) {
    params.push(opts.topic);
    where.push(`topic = $${params.length}`);
  }
  if (opts.q && opts.q.trim()) {
    params.push(`%${opts.q.trim().toLowerCase()}%`);
    const p = `$${params.length}`;
    where.push(
      `(lower(name) like ${p} or lower(email) like ${p} or lower(subject) like ${p} or lower(ref_code) like ${p} or lower(coalesce(organization, '')) like ${p})`,
    );
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";

  const totalRow = await q1<{ n: number }>(
    `select count(*)::int as n from contact_inquiries ${w}`,
    params,
  );
  const total = totalRow?.n ?? 0;
  const rows = await q(
    `select * from contact_inquiries ${w}
      order by case status when 'new' then 0 when 'reviewing' then 1 when 'replied' then 2 else 3 end,
               created_at desc
      limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  const counts = await getInquiryCounts(user);

  return {
    items: rows.map(toDto),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    counts,
  };
}

export async function updateInquiry(
  ctx: Ctx,
  user: SessionUser,
  v: { id: string; status: InquiryStatus; adminNotes?: string | null },
): Promise<InquiryAdminDto> {
  need(user);
  const notes = v.adminNotes ? plainText(v.adminNotes, 2000) || null : null;
  const row = await q1(
    `update contact_inquiries
        set status = $2,
            admin_notes = $3,
            handled_by = $4,
            handled_at = case when $2 in ('replied','archived') then coalesce(handled_at, now()) else handled_at end,
            updated_at = now()
      where id = $1
      returning *`,
    [v.id, v.status, notes, user.id],
  );
  if (!row) throw new ApiError(404, "not_found", "That inquiry no longer exists.");
  await audit(
    ctx,
    "inquiry.update",
    { type: "inquiry", id: row.id },
    `${row.ref_code} → ${v.status}`,
  );
  return toDto(row);
}

export async function deleteInquiry(ctx: Ctx, user: SessionUser, id: string): Promise<void> {
  need(user);
  const row = await q1<{ ref_code: string; subject: string }>(
    `delete from contact_inquiries where id = $1 returning ref_code, subject`,
    [id],
  );
  if (!row) throw new ApiError(404, "not_found", "That inquiry no longer exists.");
  await audit(
    ctx,
    "inquiry.delete",
    { type: "inquiry", id },
    `${row.ref_code} (${row.subject})`,
  );
}
