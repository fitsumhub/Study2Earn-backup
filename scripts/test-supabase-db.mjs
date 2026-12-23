// Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-supabase-db.mjs
//
// What the app needs to run on a Supabase database set up through Vercel.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { parse } from "pg-connection-string";

for (const k of ["DATABASE_URL", "POSTGRES_URL", "APP_SECRET"]) delete process.env[k];
process.env.S2E_DB = "memory";

let failures = 0;
let passes = 0;
async function check(name, fn) {
  try {
    await fn();
    passes++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failures++;
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}

const env = await import("@/server/env.server");
const client = await import("@/server/db/client.server");
// Made-up addresses; nothing here connects to them.
const POOLER = "postgres://postgres.ref:test@aws-0-eu-central-1.pooler.supabase.com:6543/postgres";

console.log("[1] The connection string the Vercel integration provides");
await check("production reads POSTGRES_URL when DATABASE_URL is absent", () => {
  process.env.NODE_ENV = "production";
  process.env.POSTGRES_URL = POOLER;
  assert.equal(env.databaseUrl?.(), POOLER);
});
await check("a development server ignores it, so a pulled .env can't reach the live data", () => {
  process.env.NODE_ENV = "development";
  assert.equal(env.databaseUrl(), undefined);
});
await check("DATABASE_URL always wins", () => {
  process.env.NODE_ENV = "production";
  process.env.DATABASE_URL = "postgres://u:test@db.example.com/app";
  assert.equal(env.databaseUrl(), "postgres://u:test@db.example.com/app");
  delete process.env.DATABASE_URL;
});
await check("the server secret is derived from it when APP_SECRET is not set", () => {
  const expected = createHash("sha256").update(`s2e-secret:${POOLER}`).digest("hex");
  assert.equal(env.appSecret(), expected);
  delete process.env.POSTGRES_URL;
});

console.log("[2] Supabase's certificate and sslmode=require");
const fix = client.pgConnectionString;
await check("a Supabase sslmode=require connects encrypted without failing on its CA", () => {
  const ssl = parse(fix(`${POOLER}?sslmode=require&supa=base-pooler.x`)).ssl;
  assert.equal(ssl?.rejectUnauthorized, false);
});
await check("a stricter mode or another provider is left exactly as written", () => {
  for (const url of [
    `${POOLER}?sslmode=verify-full`,
    "postgres://u:test@ep-x.neon.tech/db?sslmode=require",
    "postgres://u:test@supabase.com.example.org/db?sslmode=require",
    POOLER,
    "not a url",
  ])
    assert.equal(fix(url), url);
});

console.log("[3] Supabase's public data API can read nothing");
// Back to the embedded database, whatever the checks above left behind.
for (const k of ["DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
process.env.NODE_ENV = "test";
const db = await client.getDb();
await check("every table has row-level security switched on", async () => {
  const open = await db.query(
    `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
      order by 1`,
  );
  assert.deepEqual(
    open.rows.map((r) => r.relname),
    [],
  );
});
await check("the app, which owns the tables, still reads them", async () => {
  assert.ok((await client.q1(`select count(*)::int as n from universities`)).n > 0);
});

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
