/**
 * Database access for the knowledge platform.
 *
 *  - Production / any real deployment: set DATABASE_URL to a Postgres connection string
 *    (Neon, Supabase, RDS, self-hosted…). Uses node-postgres.
 *  - Local development (no DATABASE_URL): an embedded Postgres (PGlite) persisted in
 *    `.data/pglite`, so `npm run dev` gives a REAL, durable database with zero setup.
 *  - S2E_DB=memory gives a throw-away in-memory database (used by the automated tests).
 *
 * Both drivers speak the same SQL dialect (Postgres), so there is exactly one set of
 * migrations and queries. Production without DATABASE_URL fails loudly rather than silently
 * losing data on an ephemeral filesystem.
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import { dataDir, databaseUrl, env, isProd } from "../env.server";
import { MIGRATIONS } from "./migrations";

/**
 * One SQL result row. Queries are plain SQL strings, so the columns are only known at run time;
 * services read the few columns they selected and map them into typed DTOs. This is the single
 * deliberate `any` of the data layer: import `Row` rather than writing `Record<string, any>`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export type QueryResult<T = Row> = { rows: T[]; rowCount: number };

export interface Db {
  readonly dialect: "pglite" | "postgres";
  query<T = Row>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  /** Run one or more statements without parameters. */
  exec(sql: string): Promise<void>;
  /** Run `fn` atomically. Calling tx() on a transaction handle just joins it. */
  tx<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export class DbNotConfiguredError extends Error {
  code = "db_not_configured";
  constructor() {
    super(
      "The database is not configured. Set DATABASE_URL to a Postgres connection string " +
        "(see docs/PLATFORM.md).",
    );
    this.name = "DbNotConfiguredError";
  }
}

/**
 * The embedded dev database is already open in another live process, almost always a second
 * `npm run dev`. PGlite allows one process per data folder, so every query here fails until that
 * process stops (the next request then opens the database by itself).
 */
export class DbLockedError extends Error {
  code = "db_locked";
  constructor(pid: number, lockFile: string) {
    super(
      `The local development database is already open in another process (pid ${pid}), ` +
        `usually a second dev server. Stop that process, or point this one at a different folder ` +
        `with S2E_DATA_DIR. (If no such process exists, delete ${lockFile}.)`,
    );
    this.name = "DbLockedError";
  }
}

type G = typeof globalThis & {
  __s2eDb?: Promise<Db>;
  __s2eDbStamp?: string;
  __s2eDbSync?: Promise<void>;
  __s2eDbInfo?: { driver: string; location: string; hasTrgm: boolean };
};
const g = globalThis as G;
const DB_SCHEMA_STAMP = `${MIGRATIONS.length}:pastExams1`;

// ── PGlite (embedded) ───────────────────────────────────────────────────────

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

function acquireDevLock(dir: string) {
  const lock = join(dir, "pglite.lock");
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, "utf8").trim());
    if (pid && pid !== process.pid && isAlive(pid)) throw new DbLockedError(pid, lock);
  }
  writeFileSync(lock, String(process.pid));
  const release = () => {
    try {
      if (readFileSync(lock, "utf8").trim() === String(process.pid)) unlinkSync(lock);
    } catch {
      /* already gone */
    }
  };
  process.once("exit", release);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function wrapPglite(pg: any, inTx = false): Db {
  const self: Db = {
    dialect: "pglite",
    async query(sql, params) {
      const r = await pg.query(sql, params ?? []);
      const rows = r.rows ?? [];
      return { rows, rowCount: rows.length > 0 ? rows.length : (r.affectedRows ?? 0) };
    },
    async exec(sql) {
      await pg.exec(sql);
    },
    async tx(fn) {
      if (inTx) return fn(self);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return pg.transaction(async (t: any) => fn(wrapPglite(t, true)));
    },
    async close() {
      if (!inTx) await pg.close();
    },
  };
  return self;
}

// Calendar dates (scholarship deadlines…) stay plain "YYYY-MM-DD" strings so no driver can shift the day.
const DATE_AS_TEXT = { 1082: (v: string) => v };

async function openPglite(): Promise<{ db: Db; location: string }> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const memory = env("S2E_DB") === "memory";
  let location = "memory";
  let pg;
  if (memory) {
    pg = new PGlite("memory://", { extensions: { pg_trgm }, parsers: DATE_AS_TEXT });
  } else {
    const root = dataDir();
    const dir = join(root, "pglite");
    mkdirSync(dir, { recursive: true });
    acquireDevLock(root);
    location = dir;
    pg = new PGlite(dir, { extensions: { pg_trgm }, parsers: DATE_AS_TEXT });
  }
  await pg.waitReady;
  return { db: wrapPglite(pg), location };
}

// ── node-postgres (production) ──────────────────────────────────────────────

/**
 * Supabase's pooler presents a certificate signed by Supabase's own authority, and node-postgres
 * reads `sslmode=require` as "verify it". libpq (and Supabase's instructions) mean "encrypt" by it,
 * so ask for that meaning, on Supabase hosts only.
 */
export function pgConnectionString(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!/\.supabase\.(co|com)$/.test(parsed.hostname)) return url;
  if (parsed.searchParams.get("sslmode") !== "require") return url;
  if (parsed.searchParams.has("uselibpqcompat")) return url;
  // Appended before any fragment rather than re-serialised, so the password is passed on byte for byte.
  const hashIdx = url.indexOf("#");
  if (hashIdx >= 0) {
    return `${url.slice(0, hashIdx)}&uselibpqcompat=true${url.slice(hashIdx)}`;
  }
  return `${url}&uselibpqcompat=true`;
}

async function openPostgres(url: string): Promise<{ db: Db; location: string }> {
  const mod = await import("pg");
  const pgm = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const { Pool, types } = pgm;
  // PGlite returns int8 as a JS number; make node-postgres agree so both drivers behave alike.
  types.setTypeParser(20, (v: string) => Number(v));
  types.setTypeParser(1082, (v: string) => v); // date → "YYYY-MM-DD" (no timezone shifting)
  // Keep per-instance pools tiny for serverless fan-out against Supabase transaction pooling (EMAXCONN).
  const rawMax = Number(env("DATABASE_POOL_MAX"));
  const max = Number.isInteger(rawMax) && rawMax >= 1 ? Math.min(rawMax, 10) : 2;
  const pool = new Pool({
    connectionString: pgConnectionString(url),
    max,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
    ...(env("DATABASE_SSL") === "disable" ? { ssl: false } : {}),
  });
  pool.on("error", (err: Error) => console.error("[db] idle client error:", err.message));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wrap = (q: any, inTx: boolean): Db => {
    const self: Db = {
      dialect: "postgres",
      async query(sql, params) {
        const r = await q.query(sql, params ?? []);
        return { rows: r.rows, rowCount: r.rowCount ?? r.rows.length };
      },
      async exec(sql) {
        await q.query(sql);
      },
      async tx(fn) {
        if (inTx) return fn(self);
        const client = await pool.connect();
        let discard = false;
        try {
          await client.query("BEGIN");
          const out = await fn(wrap(client, true));
          await client.query("COMMIT");
          return out;
        } catch (e) {
          try {
            await client.query("ROLLBACK");
          } catch {
            discard = true; // connection is broken/dead — destroy instead of reusing
          }
          throw e;
        } finally {
          client.release(discard);
        }
      },
      async close() {
        if (!inTx) await pool.end();
      },
    };
    return self;
  };

  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return "postgres";
    }
  })();
  return { db: wrap(pool, false), location: host };
}

// ── Migrations ──────────────────────────────────────────────────────────────

async function migrate(db: Db) {
  await db.exec(
    "create table if not exists schema_migrations (version int primary key, name text not null, applied_at timestamptz not null default now())",
  );
  await db.tx(async (tx) => {
    // Two cold-starting serverless instances must not run the same migration twice.
    if (tx.dialect === "postgres") await tx.query("select pg_advisory_xact_lock(727274)");
    const done = new Set(
      (await tx.query<{ version: number }>("select version from schema_migrations")).rows.map((r) =>
        Number(r.version),
      ),
    );
    for (const m of MIGRATIONS) {
      if (done.has(m.version)) continue;
      await tx.exec(m.sql);
      await tx.query("insert into schema_migrations (version, name) values ($1, $2)", [
        m.version,
        m.name,
      ]);
    }
  });
}

async function init(): Promise<Db> {
  const url = databaseUrl();
  if (!url && isProd() && env("S2E_DB") !== "memory") throw new DbNotConfiguredError();

  const { db, location } = url ? await openPostgres(url) : await openPglite();
  await migrate(db);

  let hasTrgm = false;
  try {
    hasTrgm =
      (await db.query("select 1 from pg_extension where extname = 'pg_trgm'")).rows.length > 0;
  } catch {
    /* ignore */
  }
  g.__s2eDbInfo = { driver: db.dialect, location, hasTrgm };

  const { seedIfNeeded } = await import("./seed/index.server");
  await seedIfNeeded(db);
  return db;
}

/**
 * The shared database handle. Memoised on globalThis so Vite HMR (which re-evaluates this
 * module) never opens a second embedded instance on the same data directory.
 */
export async function getDb(): Promise<Db> {
  if (!g.__s2eDb) {
    g.__s2eDbStamp = DB_SCHEMA_STAMP;
    g.__s2eDb = init().catch((e) => {
      g.__s2eDb = undefined; // allow a retry on the next request
      g.__s2eDbStamp = undefined;
      throw e;
    });
  }
  const db = await g.__s2eDb;
  if (g.__s2eDbStamp !== DB_SCHEMA_STAMP) {
    if (!g.__s2eDbSync) {
      g.__s2eDbSync = (async () => {
        await migrate(db);
        const { seedIfNeeded } = await import("./seed/index.server");
        await seedIfNeeded(db);
        const { invalidateCache } = await import("../services/cache.server");
        invalidateCache("exams:");
        g.__s2eDbStamp = DB_SCHEMA_STAMP;
      })()
        .catch((e) => {
          g.__s2eDbSync = undefined;
          throw e;
        })
        .finally(() => {
          g.__s2eDbSync = undefined;
        });
    }
    await g.__s2eDbSync;
  }
  return db;
}

/** True once this process has a database, so optional bookkeeping never opens one by itself. */
export const isDbOpen = () => Boolean(g.__s2eDb);

export function dbInfo() {
  return g.__s2eDbInfo ?? null;
}

/** Convenience wrappers so services read like `await q("select …", [a, b])`. */
export async function q<T = Row>(sql: string, params?: unknown[]): Promise<T[]> {
  return (await (await getDb()).query<T>(sql, params)).rows;
}
export async function q1<T = Row>(sql: string, params?: unknown[]): Promise<T | null> {
  return (await q<T>(sql, params))[0] ?? null;
}
export async function run(sql: string, params?: unknown[]): Promise<number> {
  return (await (await getDb()).query(sql, params)).rowCount;
}
export async function tx<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
  return (await getDb()).tx(fn);
}

/** Tests only: drop the memoised handle so the next getDb() starts clean. */
export async function resetDbForTests() {
  if (g.__s2eDb) {
    try {
      await (await g.__s2eDb).close();
    } catch {
      /* ignore */
    }
  }
  g.__s2eDb = undefined;
}
