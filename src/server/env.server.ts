/**
 * Server-only environment access. Always read inside functions (never at module scope) so the
 * values are resolved per request on every runtime.
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

export function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export const isProd = () => process.env.NODE_ENV === "production";

export function isLocalDatabase(url: string): boolean {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function requireTls(url: string): string {
  if (isLocalDatabase(url) || env("DATABASE_SSL") === "disable" || /[?&]sslmode=/.test(url))
    return url;
  return `${url}${url.includes("?") ? "&" : "?"}sslmode=require`;
}

/** Where the embedded dev database, uploads and caches live. Override with S2E_DATA_DIR. */
export function dataDir(): string {
  const dir = env("S2E_DATA_DIR") ?? join(process.cwd(), ".data");
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** True on a Vercel deployment that is not the live site. */
export const isPreviewDeployment = () =>
  Boolean(env("VERCEL") || env("VERCEL_ENV")) && env("VERCEL_ENV") !== "production";

/** What tells two databases apart: Supabase's project ref when there is one, else host and name. */
export function databaseIdentity(url: string): string | null {
  try {
    const u = new URL(url);
    const direct = /^db\.([a-z0-9]+)\.supabase\.(?:co|com)$/i.exec(u.hostname);
    if (direct) return `supabase:${direct[1].toLowerCase()}`;
    // The shared pooler has one host for every project: the project is in the user name.
    const pooled = /^[^.]+\.([a-z0-9]+)$/i.exec(decodeURIComponent(u.username));
    if (/\.pooler\.supabase\.(?:co|com)$/i.test(u.hostname))
      return pooled ? `supabase:${pooled[1].toLowerCase()}` : null;
    return `${u.hostname.toLowerCase()}:${u.port || "5432"}${u.pathname}`;
  } catch {
    return null;
  }
}

/** Every variable that can hold the live site's connection string. */
const LIVE_DATABASE_VARS = [
  "DATABASE_URL",
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "POSTGRES_URL_NON_POOLING",
] as const;

export class PreviewDatabaseError extends Error {
  code = "preview_db_not_isolated";
  constructor(reason: string) {
    super(
      `This preview deployment has no database of its own (${reason}). Set PREVIEW_DATABASE_URL, ` +
        "for the Preview environment only, to a separate test database. The live database is never used here.",
    );
    this.name = "PreviewDatabaseError";
  }
}

/**
 * A preview runs unreviewed code, and opening the database runs its migrations. So it may only use
 * PREVIEW_DATABASE_URL, and only when that is provably not the database the live variables name.
 */
export function previewDatabaseUrl(): string {
  const url = env("PREVIEW_DATABASE_URL");
  if (!url) throw new PreviewDatabaseError("PREVIEW_DATABASE_URL is missing");
  const own = databaseIdentity(url);
  if (!own) throw new PreviewDatabaseError("PREVIEW_DATABASE_URL cannot be read");
  const live = new Set<string>();
  for (const name of LIVE_DATABASE_VARS) {
    const value = env(name);
    if (!value) continue;
    const identity = databaseIdentity(value);
    if (!identity) throw new PreviewDatabaseError(`${name} cannot be compared with it`);
    live.add(identity);
  }
  const ref = env("SUPABASE_PROJECT_REF");
  if (ref) live.add(`supabase:${ref.toLowerCase()}`);
  if (live.has(own)) throw new PreviewDatabaseError("PREVIEW_DATABASE_URL is the live database");
  return url;
}

/**
 * The Vercel–Supabase integration names the connection string POSTGRES_URL. Only the deployed
 * site takes that name: pulled into a local .env, it must not point a development server at the
 * live database.
 */
export function databaseUrl(): string | undefined {
  if (isPreviewDeployment()) return previewDatabaseUrl();
  return env("DATABASE_URL") ?? (isProd() ? env("POSTGRES_URL") : undefined);
}

/**
 * Supabase Auth configuration.
 * - SUPABASE_URL & SUPABASE_ANON_KEY enable Supabase Auth for registration, login, OAuth, and JWT verification.
 * - SUPABASE_SERVICE_ROLE_KEY is strictly server-only (used for lazy legacy-user migration and admin operations).
 * - SUPABASE_JWT_SECRET is an optional HS256 fallback; JWKS at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` is preferred.
 */
export function supabaseConfig(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string | undefined;
  jwtSecret: string | undefined;
} | null {
  // The Supabase variables name the live project: a preview must not sign people in to it.
  if (isPreviewDeployment() && env("PREVIEW_SUPABASE_AUTH") !== "separate-project") return null;
  const url = env("SUPABASE_URL") ?? env("NEXT_PUBLIC_SUPABASE_URL");
  const anonKey =
    env("SUPABASE_ANON_KEY") ??
    env("NEXT_PUBLIC_SUPABASE_ANON_KEY") ??
    env("SUPABASE_PUBLISHABLE_KEY") ??
    env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !anonKey) return null;
  return {
    url: url.replace(/\/+$/, ""),
    anonKey,
    serviceRoleKey: env("SUPABASE_SERVICE_ROLE_KEY"),
    jwtSecret: env("SUPABASE_JWT_SECRET"),
  };
}

export const supabaseAuthEnabled = () => supabaseConfig() !== null && env("S2E_DB") !== "memory";

/**
 * Secret used to hash IPs for privacy-preserving rate limiting/analytics. Production should set
 * APP_SECRET; otherwise it is derived from the database URL, and in development a random value is
 * kept in .data/ so hashes stay stable across restarts.
 */
export function appSecret(): string {
  const explicit = env("APP_SECRET");
  if (explicit) return explicit;
  const dbUrl = (() => {
    try {
      return databaseUrl();
    } catch {
      return undefined; // a preview without its own database still renders its public pages
    }
  })();
  if (dbUrl) return createHash("sha256").update(`s2e-secret:${dbUrl}`).digest("hex");
  try {
    // Inside the try: creating .data is what fails first on a read-only disk.
    const file = join(dataDir(), "app-secret");
    if (existsSync(file)) return readFileSync(file, "utf8").trim();
    const secret = randomBytes(32).toString("hex");
    writeFileSync(file, secret, { mode: 0o600 });
    return secret;
  } catch {
    // Read-only filesystem (serverless without DATABASE_URL): process-lifetime secret.
    const g = globalThis as { __s2eSecret?: string };
    return (g.__s2eSecret ??= randomBytes(32).toString("hex"));
  }
}

export function hashValue(value: string, len = 24): string {
  return createHash("sha256").update(`${appSecret()}:${value}`).digest("hex").slice(0, len);
}

/** Canonical public origin used in sitemaps, feeds and absolute links. */
export function siteUrl(request?: Request): string {
  const configured = env("SITE_URL") ?? env("VITE_SITE_URL");
  if (configured) return configured.replace(/\/+$/, "");
  // Set by Vercel itself, without a scheme.
  const vercel = env("VERCEL_PROJECT_PRODUCTION_URL");
  if (vercel) return `https://${vercel}`;
  if (request) {
    const u = new URL(request.url);
    const proto = request.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? u.host;
    return `${proto}://${host}`;
  }
  return "https://study2earn.vercel.app";
}
