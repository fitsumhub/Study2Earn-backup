/**
 * Studio media library: every uploaded image and PDF with where it is used, alt-text editing and
 * safe deletion (only files nothing points at any more).
 */
import { ApiError, roleCan, type SessionUser } from "../../lib/platform/constants";
import type { Paged } from "../../lib/platform/types";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, type Row } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "./audit.server";
import { deleteFile, fileUrl } from "./files.server";

export type MediaUse = {
  type: "exam" | "article" | "avatar" | "author" | "promotion" | "hero";
  id: string;
  title: string;
  link: string | null;
};

export type MediaItem = {
  id: string;
  url: string;
  kind: "pdf" | "image";
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  pageCount: number | null;
  alt: string | null;
  visibility: "public" | "private";
  uploadedBy: string | null;
  uploadedById: string | null;
  createdAt: string;
  uses: MediaUse[];
};

/** SQL for "is this file referenced anywhere" against the outer alias `f`. */
const USED_SQL = `(
  exists (select 1 from exams e where (e.file_id = f.id or e.answer_file_id = f.id) and e.deleted_at is null)
  or exists (select 1 from articles a where a.deleted_at is null and (a.cover_file_id = f.id
             or a.content_html like '%/api/files/' || f.id::text || '%' or coalesce(a.content_html_am, '') like '%/api/files/' || f.id::text || '%'))
  or exists (select 1 from users u where u.avatar_url = '/api/files/' || f.id::text)
  or exists (select 1 from authors au where au.avatar_url = '/api/files/' || f.id::text)
  or exists (select 1 from promotions p where p.image_url = '/api/files/' || f.id::text)
  or exists (select 1 from site_settings s where s.key = 'home.hero' and s.value::text like '%/api/files/' || f.id::text || '%')
)`;

async function usesOf(ids: string[]): Promise<Map<string, MediaUse[]>> {
  const out = new Map<string, MediaUse[]>(ids.map((id) => [id, []]));
  if (!ids.length) return out;
  const add = (fid: string, u: MediaUse) => out.get(fid)?.push(u);
  const exams = await q<{ fid: string; id: string; title: string; slug: string }>(
    `select f.id as fid, e.id, e.title, e.slug from unnest($1::uuid[]) as f(id)
       join exams e on (e.file_id = f.id or e.answer_file_id = f.id) and e.deleted_at is null`,
    [ids],
  );
  for (const r of exams)
    add(r.fid, {
      type: "exam",
      id: r.id,
      title: r.title,
      link: `/admin?section=pastExams&item=${r.id}`,
    });
  const arts = await q<{ fid: string; id: string; title: string }>(
    `select f.id as fid, a.id, a.title from unnest($1::uuid[]) as f(id)
       join articles a on a.deleted_at is null and (a.cover_file_id = f.id
            or a.content_html like '%/api/files/' || f.id::text || '%' or coalesce(a.content_html_am, '') like '%/api/files/' || f.id::text || '%')`,
    [ids],
  );
  for (const r of arts)
    add(r.fid, {
      type: "article",
      id: r.id,
      title: r.title,
      link: `/admin?section=blog&item=${r.id}`,
    });
  const people = await q<{ fid: string; id: string; name: string; t: "avatar" | "author" }>(
    `select f.id as fid, u.id, u.name, 'avatar' as t from unnest($1::uuid[]) as f(id) join users u on u.avatar_url = '/api/files/' || f.id::text
     union all
     select f.id, au.id, au.name, 'author' from unnest($1::uuid[]) as f(id) join authors au on au.avatar_url = '/api/files/' || f.id::text`,
    [ids],
  );
  for (const r of people)
    add(r.fid, {
      type: r.t,
      id: r.id,
      title: r.name,
      link: null,
    });
  const promos = await q<{ fid: string; id: string; name: string }>(
    `select f.id as fid, p.id, p.name from unnest($1::uuid[]) as f(id) join promotions p on p.image_url = '/api/files/' || f.id::text`,
    [ids],
  );
  for (const r of promos) add(r.fid, { type: "promotion", id: r.id, title: r.name, link: null });
  const hero = await q<{ fid: string }>(
    `select f.id as fid from unnest($1::uuid[]) as f(id)
       join site_settings s on s.key = 'home.hero' and s.value::text like '%/api/files/' || f.id::text || '%'`,
    [ids],
  );
  for (const r of hero)
    add(r.fid, {
      type: "hero",
      id: "home.hero",
      title: "Homepage hero",
      link: "/admin?section=siteContent",
    });
  return out;
}

export async function listMedia(
  user: SessionUser,
  opts: {
    kind?: "image" | "pdf" | null;
    q?: string | null;
    unused?: boolean;
    mine?: boolean;
    page?: number;
  },
): Promise<Paged<MediaItem>> {
  const manager =
    roleCan(user.role, "media.manage") &&
    (roleCan(user.role, "article.manage") || roleCan(user.role, "exam.manage"));
  if (!roleCan(user.role, "media.manage"))
    throw new ApiError(403, "forbidden", "You don't have access to the media library.");
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = 24;
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replaceAll("?", `$${params.length}`));
  };
  // Authors see their own uploads; editors see everything.
  if (!manager || opts.mine) add("f.uploaded_by = ?", user.id);
  if (opts.kind) add("f.kind = ?", opts.kind);
  if (opts.q?.trim())
    add(
      "(lower(f.original_name) like ? or lower(coalesce(f.alt, '')) like ?)",
      `%${opts.q.trim().toLowerCase()}%`,
    );
  if (opts.unused) where.push(`not ${USED_SQL}`);
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const total = (await q1<{ n: number }>(`select count(*)::int as n from files f ${w}`, params))!.n;
  const rows = await q<Row>(
    `select f.*, u.name as uploader from files f left join users u on u.id = f.uploaded_by ${w}
      order by f.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  const uses = await usesOf(rows.map((r) => r.id));
  return {
    items: rows.map((r) => ({
      id: r.id,
      url: fileUrl(r.id),
      kind: r.kind,
      name: r.original_name,
      mime: r.mime,
      size: r.size_bytes,
      width: r.width,
      height: r.height,
      pageCount: r.page_count,
      alt: r.alt,
      visibility: r.visibility,
      uploadedBy: r.uploader,
      uploadedById: r.uploaded_by,
      createdAt: new Date(r.created_at).toISOString(),
      uses: uses.get(r.id) ?? [],
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

async function ownOrManager(user: SessionUser, id: string) {
  if (!roleCan(user.role, "media.manage"))
    throw new ApiError(403, "forbidden", "You don't have access to the media library.");
  const f = await q1<{ uploaded_by: string | null; original_name: string; kind: string }>(
    `select uploaded_by, original_name, kind from files where id = $1`,
    [id],
  );
  if (!f) throw new ApiError(404, "not_found", "That file no longer exists.");
  const manager = roleCan(user.role, "article.manage") || roleCan(user.role, "exam.manage");
  if (!manager && f.uploaded_by !== user.id)
    throw new ApiError(403, "forbidden", "You can only change your own uploads.");
  return f;
}

export async function updateMediaAlt(
  ctx: Ctx,
  user: SessionUser,
  id: string,
  alt: string | null | undefined,
) {
  const f = await ownOrManager(user, id);
  const clean = alt ? plainText(alt, 200) || null : null;
  await run(`update files set alt = $2 where id = $1`, [id, clean]);
  await audit(ctx, "file.alt", { type: "file", id }, `${f.original_name}: ${clean ?? "(cleared)"}`);
  return { alt: clean };
}

export async function deleteMedia(ctx: Ctx, user: SessionUser, id: string) {
  await ownOrManager(user, id);
  const used = (await usesOf([id])).get(id) ?? [];
  if (used.length) {
    throw new ApiError(
      409,
      "in_use",
      `This file is still used (${used
        .map((u) => u.title)
        .slice(0, 2)
        .join(", ")}${used.length > 2 ? "…" : ""}). Remove it there first.`,
    );
  }
  await deleteFile(ctx, id);
}
