/**
 * Live backend & Cloudflare connectivity diagnostics for the Admin Console.
 * Strictly returns booleans, counts, and latency — NEVER secret values, tokens, keys, or URLs.
 */
import { isWorkers } from "../../lib/platform/runtime";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { googleEnabled } from "../auth/google.server";
import { q1 } from "../db/client.server";
import { env, supabaseAuthEnabled } from "../env.server";
import { s3ConfigFromEnv, storageInfo } from "../storage/adapter.server";
import { getSetting } from "./settings.server";

export type AdminSystemHealth = {
  runtime: "cloudflare-workers" | "node";
  checkedAt: string;
  database: {
    ok: boolean;
    latencyMs: number;
    schemaVersion: number | null;
    error?: string;
    counts: {
      users: number;
      publishedSlices: number;
      siteSettings: number;
      sharedFiles: number;
      pendingRoleRequests: number;
      openInquiries: number;
      pendingWithdrawals: number;
      broadcasts: number;
    };
  };
  storage: {
    configured: boolean;
    driver: "s3" | "local" | "none";
  };
  services: {
    googleOAuth: boolean;
    googleViaSupabase: boolean;
    geminiAi: boolean;
    emailResend: boolean;
    appSecret: boolean;
    siteUrl: boolean;
    adsensePublisherId: string | null;
    publishedReady: boolean;
  };
};

export async function getAdminSystemHealth(ctx: Ctx): Promise<AdminSystemHealth> {
  requirePerm(ctx, "settings.manage");
  const start = Date.now();
  const s3 = s3ConfigFromEnv();
  const sInfo = storageInfo();

  const emptyCounts = {
    users: 0,
    publishedSlices: 0,
    siteSettings: 0,
    sharedFiles: 0,
    pendingRoleRequests: 0,
    openInquiries: 0,
    pendingWithdrawals: 0,
    broadcasts: 0,
  };

  let db: AdminSystemHealth["database"];
  let adsensePublisherId: string | null = null;

  try {
    const row = await q1<{
      schema_version: number | null;
      users_count: number;
      published_count: number;
      settings_count: number;
      shared_files_count: number;
      pending_roles: number;
      open_inquiries: number;
      pending_withdrawals: number;
      broadcasts_count: number;
    }>(`
      select
        (select max(version)::int from schema_migrations) as schema_version,
        (select count(*)::int from users) as users_count,
        (select count(*)::int from published_state) as published_count,
        (select count(*)::int from site_settings) as settings_count,
        (select count(*)::int from shared_files) as shared_files_count,
        (select count(*)::int from role_requests where status = 'pending') as pending_roles,
        (select count(*)::int from contact_inquiries where status in ('new', 'reviewing')) as open_inquiries,
        (select count(*)::int from withdrawals where status = 'pending') as pending_withdrawals,
        (select count(*)::int from broadcast_notifications) as broadcasts_count
    `);
    const seo = await getSetting("seo.global");
    adsensePublisherId = seo.adsensePublisherId?.trim() || null;

    db = {
      ok: true,
      latencyMs: Date.now() - start,
      schemaVersion: row?.schema_version ?? null,
      counts: {
        users: row?.users_count ?? 0,
        publishedSlices: row?.published_count ?? 0,
        siteSettings: row?.settings_count ?? 0,
        sharedFiles: row?.shared_files_count ?? 0,
        pendingRoleRequests: row?.pending_roles ?? 0,
        openInquiries: row?.open_inquiries ?? 0,
        pendingWithdrawals: row?.pending_withdrawals ?? 0,
        broadcasts: row?.broadcasts_count ?? 0,
      },
    };
  } catch (err) {
    db = {
      ok: false,
      latencyMs: Date.now() - start,
      schemaVersion: null,
      error: err instanceof Error ? err.message.slice(0, 160) : "Database check failed",
      counts: emptyCounts,
    };
  }

  return {
    runtime: isWorkers() ? "cloudflare-workers" : "node",
    checkedAt: new Date().toISOString(),
    database: db,
    storage: {
      configured: Boolean(s3) || sInfo.driver === "local",
      driver: sInfo.driver,
    },
    services: {
      googleOAuth: googleEnabled(),
      googleViaSupabase: supabaseAuthEnabled(),
      geminiAi: Boolean(env("GEMINI_API_KEY")),
      emailResend: Boolean(env("RESEND_API_KEY")),
      appSecret: Boolean(env("APP_SECRET")),
      siteUrl: Boolean(env("SITE_URL")),
      adsensePublisherId,
      publishedReady: db.ok,
    },
  };
}
