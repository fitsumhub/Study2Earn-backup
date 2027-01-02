/**
 * Studio: redirects (enforced for every request by the server entry), site-wide SEO / analytics
 * settings and the other site settings groups.
 */
import { ApiError, roleCan, type Permission, type SessionUser } from "../../lib/platform/constants";
import { SETTINGS_PATCH_SCHEMAS, type SettingsKeyName } from "../../lib/platform/cms-schemas";
import { safeUrl } from "../../lib/platform/text";
import type { Paged } from "../../lib/platform/types";
import { parse } from "../api/envelope.server";
import type { Ctx } from "../auth/ctx.server";
import { q, q1, run, type Row } from "../db/client.server";
import { audit } from "./audit.server";
import { invalidateCache } from "./cache.server";
import { getSetting, setSetting, type SettingKey } from "./settings.server";

const need = (user: SessionUser, perm: Permission) => {
  if (!roleCan(user.role, perm))
    throw new ApiError(403, "forbidden", "You don't have permission to do that.");
};

// ── Redirects ───────────────────────────────────────────────────────────────

export type RedirectRow = {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302 | 307 | 308;
  isActive: boolean;
  hits: number;
  lastHitAt: string | null;
  createdAt: string;
  createdBy: string | null;
};

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

/** "/Blog/Old-Post/?x=1#top" → "/Blog/Old-Post" (query and hash never take part in matching). */
export function normalizePath(raw: string): string {
  let p = String(raw ?? "").trim();
  const cut = p.search(/[?#]/);
  if (cut >= 0) p = p.slice(0, cut);
  try {
    p = decodeURI(p);
  } catch {
    /* keep as typed */
  }
  if (!p.startsWith("/")) p = `/${p}`;
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p;
}

/** Paths a redirect may never hijack. */
const PROTECTED = [
  /^\/$/,
  /^\/api(\/|$)/,
  /^\/_serverFn(\/|$)/,
  /^\/cms(\/|$)/,
  /^\/admin(\/|$)/,
  /^\/assets\//,
  /^\/@/,
  /^\/(robots\.txt|sitemap.*\.xml|rss\.xml|favicon\.ico)$/,
];

function mapRedirect(r: Row): RedirectRow {
  return {
    id: r.id,
    fromPath: r.from_path,
    toPath: r.to_path,
    statusCode: r.status_code,
    isActive: r.is_active,
    hits: r.hits,
    lastHitAt: iso(r.last_hit_at),
    createdAt: iso(r.created_at)!,
    createdBy: r.created_by_name ?? null,
  };
}

export async function listRedirects(
  user: SessionUser,
  opts: { q?: string | null; page?: number },
): Promise<Paged<RedirectRow>> {
  need(user, "seo.manage");
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = 50;
  const params: unknown[] = [];
  let w = "";
  if (opts.q?.trim()) {
    params.push(`%${opts.q.trim().toLowerCase()}%`);
    w = `where lower(r.from_path) like $1 or lower(r.to_path) like $1`;
  }
  const total = (await q1<{ n: number }>(
    `select count(*)::int as n from redirects r ${w}`,
    params,
  ))!.n;
  const rows = await q(
    `select r.*, u.name as created_by_name from redirects r left join users u on u.id = r.created_by ${w}
      order by r.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    params,
  );
  return {
    items: rows.map(mapRedirect),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function saveRedirect(
  ctx: Ctx,
  user: SessionUser,
  input: {
    id?: string | null;
    fromPath: string;
    toPath: string;
    statusCode?: 301 | 302 | 307 | 308;
    isActive?: boolean;
  },
): Promise<RedirectRow> {
  need(user, "seo.manage");
  const from = normalizePath(input.fromPath);
  if (PROTECTED.some((re) => re.test(from)))
    throw new ApiError(400, "protected_path", `${from} can't be redirected.`);
  const rawTo = input.toPath.trim();
  const to = rawTo.startsWith("/")
    ? normalizePath(rawTo) + (rawTo.match(/[?#].*$/)?.[0] ?? "")
    : safeUrl(rawTo);
  if (!to || !(to.startsWith("/") || /^https?:\/\//i.test(to))) {
    throw new ApiError(
      400,
      "bad_target",
      "Send visitors to a path on this site (/blog/…) or a full https:// address.",
    );
  }
  if (to.startsWith("/") && normalizePath(to) === from)
    throw new ApiError(400, "loop", "A redirect can't point to itself.");
  // Refuse a target that itself redirects back here (A → B → A).
  if (to.startsWith("/")) {
    const back = await q1<{ to_path: string }>(
      `select to_path from redirects where from_path = $1 and is_active`,
      [normalizePath(to)],
    );
    if (back && normalizePath(back.to_path) === from)
      throw new ApiError(400, "loop", `${normalizePath(to)} already redirects to ${from}.`);
  }
  const clash = await q1<{ id: string }>(
    `select id from redirects where from_path = $1 and ($2::uuid is null or id <> $2)`,
    [from, input.id ?? null],
  );
  if (clash)
    throw new ApiError(
      409,
      "duplicate",
      `There is already a redirect from ${from}. Edit that one instead.`,
    );
  const status = input.statusCode ?? 301;
  const active = input.isActive ?? true;
  let row: Row | null;
  if (input.id) {
    row = await q1(
      `update redirects set from_path = $2, to_path = $3, status_code = $4, is_active = $5 where id = $1 returning *`,
      [input.id, from, to, status, active],
    );
    if (!row) throw new ApiError(404, "not_found", "That redirect no longer exists.");
  } else {
    row = await q1(
      `insert into redirects (from_path, to_path, status_code, is_active, created_by) values ($1, $2, $3, $4, $5) returning *`,
      [from, to, status, active, user.id],
    );
  }
  invalidateRedirects();
  await audit(
    ctx,
    input.id ? "redirect.update" : "redirect.create",
    { type: "redirect", id: row!.id },
    `${from} → ${to} (${status}${active ? "" : ", off"})`,
  );
  return mapRedirect(row!);
}

export async function deleteRedirect(ctx: Ctx, user: SessionUser, id: string) {
  need(user, "seo.manage");
  const row = await q1<{ from_path: string; to_path: string }>(
    `delete from redirects where id = $1 returning from_path, to_path`,
    [id],
  );
  if (!row) throw new ApiError(404, "not_found", "That redirect no longer exists.");
  invalidateRedirects();
  await audit(
    ctx,
    "redirect.delete",
    { type: "redirect", id },
    `${row.from_path} → ${row.to_path}`,
  );
}

type RedirectMap = Map<string, { id: string; to: string; status: number }>;
type G = typeof globalThis & { __s2eRedirects?: { at: number; map: Promise<RedirectMap> } };
const REDIRECT_TTL_MS = 60_000;

export function invalidateRedirects() {
  delete (globalThis as G).__s2eRedirects;
}

async function loadRedirects(): Promise<RedirectMap> {
  const rows = await q<{ id: string; from_path: string; to_path: string; status_code: number }>(
    `select id, from_path, to_path, status_code from redirects where is_active limit 20000`,
  );
  const map: RedirectMap = new Map();
  for (const r of rows) {
    const key = normalizePath(r.from_path);
    map.set(key, { id: r.id, to: r.to_path, status: r.status_code });
    if (!map.has(key.toLowerCase()))
      map.set(key.toLowerCase(), { id: r.id, to: r.to_path, status: r.status_code });
  }
  return map;
}

/**
 * Where should a request for `pathname` go? Uses an in-memory copy of the active redirects
 * (refreshed every minute, and immediately on this instance after studio edits).
 */
export async function resolveRedirect(
  pathname: string,
): Promise<{ to: string; status: number } | null> {
  const g = globalThis as G;
  if (!g.__s2eRedirects || Date.now() - g.__s2eRedirects.at > REDIRECT_TTL_MS) {
    const map = loadRedirects();
    g.__s2eRedirects = { at: Date.now(), map };
    map.catch(() => {
      if (g.__s2eRedirects?.map === map) delete g.__s2eRedirects;
    });
  }
  const map = await g.__s2eRedirects.map;
  if (!map.size) return null;
  const p = normalizePath(pathname);
  const hit = map.get(p) ?? map.get(p.toLowerCase());
  if (!hit) return null;
  void run(`update redirects set hits = hits + 1, last_hit_at = now() where id = $1`, [
    hit.id,
  ]).catch(() => {});
  return { to: hit.to, status: hit.status };
}

// ── Settings ────────────────────────────────────────────────────────────────

/** Who may change which settings group. */
const SETTINGS_PERM: Record<SettingsKeyName, Permission> = {
  "home.hero": "academics.manage",
  "site.identity": "seo.manage",
  "seo.global": "seo.manage",
  "blog.submissions": "academics.manage",
  "exams.submissions": "academics.manage",
  "comments.policy": "settings.manage",
  features: "settings.manage",
};

export async function getSettingsForStudio(user: SessionUser) {
  const out: Partial<Record<SettingsKeyName, unknown>> = {};
  for (const key of Object.keys(SETTINGS_PERM) as SettingsKeyName[]) {
    if (roleCan(user.role, SETTINGS_PERM[key])) out[key] = await getSetting(key as SettingKey);
  }
  if (!Object.keys(out).length)
    throw new ApiError(403, "forbidden", "You don't have access to site settings.");
  return out;
}

export async function updateSettings(
  ctx: Ctx,
  user: SessionUser,
  key: SettingsKeyName,
  rawPatch: Record<string, unknown>,
) {
  const perm = SETTINGS_PERM[key];
  if (!perm) throw new ApiError(400, "bad_key", "Unknown settings group.");
  need(user, perm);
  const patch = parse(SETTINGS_PATCH_SCHEMAS[key], rawPatch) as Record<string, unknown>;
  for (const k of ["defaultOgImage", "telegramUrl"]) {
    if (typeof patch[k] === "string" && patch[k]) {
      const u = safeUrl(patch[k] as string);
      if (!u)
        throw new ApiError(
          400,
          "bad_url",
          `${k === "telegramUrl" ? "Telegram link" : "Default share image"}: enter a full https:// address or a /path.`,
        );
      patch[k] = u;
    }
  }
  if (key === "seo.global" && typeof patch.robotsExtra === "string") {
    const bad = patch.robotsExtra
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .find((l) => !/^(#.*|(user-agent|allow|disallow|crawl-delay|sitemap|host)\s*:.*)$/i.test(l));
    if (bad) throw new ApiError(400, "bad_robots", `Not a robots.txt rule: “${bad.slice(0, 60)}”.`);
  }
  if (Array.isArray(patch.blockedUserIds))
    patch.blockedUserIds = [...new Set(patch.blockedUserIds as string[])];
  const next = await setSetting(key as SettingKey, patch as never, user.id);
  invalidateCache("");
  await audit(ctx, "settings.update", { type: "setting", id: key }, Object.keys(patch).join(", "));
  return next;
}

/** What every page needs in <head> (cached briefly; public). */
export async function getPublicSiteConfig() {
  const seo = await getSetting("seo.global");
  const site = await getSetting("site.identity");
  return {
    ga4MeasurementId: seo.ga4MeasurementId || null,
    googleSiteVerification: seo.googleSiteVerification || null,
    bingSiteVerification: seo.bingSiteVerification || null,
    adsensePublisherId: seo.adsensePublisherId || null,
    siteName: site.name,
    defaultOgImage: seo.defaultOgImage || null,
    twitterHandle: site.twitterHandle || null,
  };
}

/**
 * Public: whether the site is in maintenance for this visitor. Anyone who may change site settings
 * is let through, so an admin can always switch maintenance off again.
 */
export async function getSiteAccess(user: SessionUser | null) {
  const features = await getSetting("features");
  const bypass = !!user && roleCan(user.role, "settings.manage");
  return {
    maintenance: features.maintenanceMode === true && !bypass,
    message: features.maintenanceMessage,
  };
}
