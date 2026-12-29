// Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-production-safety.mjs
//
// Behaviour that only matters on the public site: what gets seeded, where emailed links point and
// which client address the rate limits trust.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dataDir = mkdtempSync(path.join(tmpdir(), "s2e-prod-"));
for (const k of ["DATABASE_URL", "POSTGRES_URL", "SITE_URL", "VITE_SITE_URL", "VERCEL"])
  delete process.env[k];
Object.assign(process.env, {
  NODE_ENV: "production",
  S2E_DB: "memory",
  S2E_STORAGE: "local",
  S2E_DATA_DIR: dataDir,
  APP_SECRET: "test-only-secret-for-the-production-safety-suite",
});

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

const { getDb, q1 } = await import("@/server/db/client.server");
const { seedIfNeeded } = await import("@/server/db/seed/index.server");
const db = await getDb();
const examCount = async () => (await q1(`select count(*)::int as n from exams`)).n;

console.log("[1] The made-up sample past papers stay off the public site");
// The embedded database skips the samples by itself; a real server database does not.
delete process.env.S2E_DB;
await check("a production start seeds no sample exams", async () => {
  await seedIfNeeded(db);
  assert.equal(await examCount(), 0);
});
await check("real reference data is still seeded", async () => {
  assert.ok((await q1(`select count(*)::int as n from universities`)).n > 0);
});

await check("only a database on this computer may get the demo accounts", async () => {
  const { isLocalDatabase } = await import("@/server/env.server");
  for (const url of [
    "postgresql://postgres:x@db.abc.supabase.co:5432/postgres",
    "postgresql://u:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require",
    "postgresql://u:x@127.0.0.1.example.test/db",
    "postgresql://localhost:x@db.example.test/db",
    "postgresql:///db?host=/var/run/postgresql",
    "not a url",
  ])
    assert.equal(isLocalDatabase(url), false, url);
  for (const url of [
    "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable",
    "postgres://u:p@localhost/db",
    "postgresql://u@[::1]:5432/db",
  ])
    assert.equal(isLocalDatabase(url), true, url);
});

await check("a dev server pointed at a real database adds no demo data to it", async () => {
  const count = async (table) => (await q1(`select count(*)::int as n from ${table}`)).n;
  const users = await count("users");
  process.env.NODE_ENV = "development";
  // Only its host matters here: seeding goes to the database passed in.
  process.env.DATABASE_URL = "postgresql://postgres:x@db.example.test:5432/postgres";
  try {
    await seedIfNeeded(db);
    assert.equal(await count("users"), users, "demo accounts were added");
    assert.equal(await examCount(), 0, "sample past papers were added");
  } finally {
    process.env.NODE_ENV = "production";
    delete process.env.DATABASE_URL;
  }
});

await check("dev/test defaults to local storage when remote S3 vars exist", async () => {
  const adapter = await import("@/server/storage/adapter.server");
  const prev = {
    NODE_ENV: process.env.NODE_ENV,
    S2E_STORAGE: process.env.S2E_STORAGE,
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_BUCKET: process.env.S3_BUCKET,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
  };
  try {
    process.env.NODE_ENV = "development";
    delete process.env.S2E_STORAGE;
    process.env.S3_ENDPOINT = "https://example-account.r2.cloudflarestorage.com";
    process.env.S3_BUCKET = "real-bucket-should-not-be-used";
    process.env.S3_ACCESS_KEY_ID = "test-access-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-secret-key";
    adapter.resetStorageForTests();
    assert.equal(adapter.storageInfo().driver, "local");
    assert.equal(adapter.getStorage().kind, "local");

    process.env.S2E_STORAGE = "s3";
    adapter.resetStorageForTests();
    assert.equal(adapter.storageInfo().driver, "s3");
    assert.equal(adapter.getStorage().kind, "s3");
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    adapter.resetStorageForTests();
  }
});

await check("seedPastExams refuses to run with a local DB and S3 storage", async () => {
  const { startFakeS3 } = await import("./lib/fake-s3.mjs");
  const adapter = await import("@/server/storage/adapter.server");
  const { seedPastExams } = await import("@/server/db/seed/past-exams");
  const fakeS3 = await startFakeS3({ bucket: "test-bucket" });
  const prev = {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    S2E_DB: process.env.S2E_DB,
    S2E_STORAGE: process.env.S2E_STORAGE,
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_BUCKET: process.env.S3_BUCKET,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    S3_PATH_STYLE: process.env.S3_PATH_STYLE,
  };
  try {
    process.env.NODE_ENV = "development";
    delete process.env.DATABASE_URL;
    delete process.env.S2E_DB;
    delete process.env.S2E_STORAGE;
    process.env.S3_ENDPOINT = fakeS3.url;
    process.env.S3_BUCKET = "test-bucket";
    process.env.S3_ACCESS_KEY_ID = "test-access-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-secret-key";
    process.env.S3_PATH_STYLE = "true";
    adapter.resetStorageForTests();
    assert.equal(adapter.getStorage().kind, "s3", "loopback fake S3 should be allowed in tests");

    const filesBefore = (await q1(`select count(*)::int as n from files`)).n;
    const examsBefore = await examCount();
    await assert.rejects(() => seedPastExams(db), /non-local storage/i);
    await assert.rejects(() => seedIfNeeded(db), /non-local storage/i);
    assert.equal(fakeS3.store.size, 0, "fake S3 bucket must stay empty");
    assert.equal((await q1(`select count(*)::int as n from files`)).n, filesBefore);
    assert.equal(await examCount(), examsBefore);
  } finally {
    await fakeS3.close();
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    adapter.resetStorageForTests();
  }
});

console.log("[2] Emailed links never come from request headers");
const { requestPasswordReset } = await import("@/server/services/users.server");
await db.query(
  `insert into users (email, name, password_hash, role) values ($1, 'Reset Test', 'x', 'student')`,
  ["reset.test@example.test"],
);
process.env.RESEND_API_KEY = "test-only-key";
const realFetch = globalThis.fetch;
let mail = null;
globalThis.fetch = async (_url, init) => {
  mail = JSON.parse(init.body);
  return new Response("{}", { status: 200 });
};
const forged = (n) => ({
  user: null,
  ip: "203.0.113.9",
  ipHash: `ip-${n}`,
  userAgent: "test",
  token: null,
  secure: true,
  origin: "https://attacker.example",
});
const resetLink = async (n) => {
  mail = null;
  await requestPasswordReset(forged(n), "reset.test@example.test");
  assert.ok(mail, "no reset email was sent");
  return /https?:\/\/\S+\/reset-password\?token=\S+/.exec(mail.text)?.[0] ?? "";
};
await check("the link uses SITE_URL, not the request's host", async () => {
  process.env.SITE_URL = "https://study2earn.example/";
  const link = await resetLink(1);
  assert.ok(link.startsWith("https://study2earn.example/reset-password?token="), link);
});
await check("without SITE_URL it uses the Vercel production domain", async () => {
  delete process.env.SITE_URL;
  process.env.VERCEL_PROJECT_PRODUCTION_URL = "study2earn.vercel.app";
  const link = await resetLink(2);
  assert.ok(link.startsWith("https://study2earn.vercel.app/reset-password?token="), link);
});
globalThis.fetch = realFetch;
delete process.env.RESEND_API_KEY;
await check("with no mail provider a reset says so, alike for every address", async () => {
  const known = await requestPasswordReset(forged(3), "reset.test@example.test");
  assert.deepEqual(known, { unavailable: true });
  assert.deepEqual(await requestPasswordReset(forged(4), "nobody@example.test"), known);
});

console.log("[3] Rate limits use an address the visitor cannot forge");
const { clientIp } = await import("@/server/auth/ctx.server");
const headers = new Headers({
  "cf-connecting-ip": "198.51.100.1",
  "x-real-ip": "203.0.113.7",
  "x-forwarded-for": "203.0.113.7",
});
await check("on Vercel a client-sent cf-connecting-ip is ignored", () => {
  process.env.VERCEL = "1";
  assert.equal(clientIp(headers), "203.0.113.7");
});
await check("elsewhere (Cloudflare Workers) cf-connecting-ip is still used", () => {
  delete process.env.VERCEL;
  assert.equal(clientIp(headers), "198.51.100.1");
});

console.log("[4] A development start still gets the samples");
await check("outside production the sample papers are seeded", async () => {
  process.env.NODE_ENV = "development";
  await seedIfNeeded(db);
  assert.ok((await examCount()) > 0, "no sample exams were seeded");
});

console.log("[5] A read-only disk, as on Vercel");
const { appSecret } = await import("@/server/env.server");
await check("the server secret still works when .data can't be created", () => {
  const notAFolder = path.join(dataDir, "a-file");
  writeFileSync(notAFolder, "x");
  Object.assign(process.env, {
    NODE_ENV: "production",
    S2E_DATA_DIR: path.join(notAFolder, "data"),
  });
  delete process.env.APP_SECRET;
  const first = appSecret();
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(appSecret(), first);
});

console.log("[6] Search engines are pointed at the live address");
await check("pages name a real address as canonical, not study2earn.et", async () => {
  const { SITE_URL } = await import("@/lib/seo-metadata");
  assert.equal(SITE_URL, "https://study2earn.vercel.app");
});

console.log("[7] The database commands");
await check(
  "admin:promote makes an existing account an administrator, and records it",
  async () => {
    const { startPgliteServer } = await import("./lib/pglite-server.mjs");
    const { execFile } = await import("node:child_process");
    const pg = (await import("pg")).default;
    const server = await startPgliteServer(); // on this computer, thrown away afterwards
    const env = { ...process.env, DATABASE_URL: server.url };
    delete env.S2E_DB;
    const script = [
      "--experimental-strip-types",
      "--import",
      "./scripts/register-loader.mjs",
      "scripts/admin.mjs",
    ];
    const promote = (email) =>
      new Promise((resolve) =>
        execFile(process.execPath, [...script, email], { env }, (error, stdout, stderr) =>
          resolve({ code: error?.code ?? 0, stdout, stderr }),
        ),
      );
    const query = async (sql) => {
      const client = new pg.Client({ connectionString: server.url });
      await client.connect();
      try {
        return (await client.query(sql)).rows;
      } finally {
        await client.end();
      }
    };
    try {
      const nobody = await promote("nobody@example.test"); // also creates the tables
      assert.equal(nobody.code, 1, nobody.stderr);
      await query(
        "insert into users (email, name, password_hash, role) values ('boss@example.test', 'Boss', 'x', 'student')",
      );
      const done = await promote("Boss@Example.test");
      assert.equal(done.code, 0, done.stderr);
      const [boss] = await query("select role from users where email = 'boss@example.test'");
      assert.equal(boss.role, "admin");
      const [log] = await query(
        "select count(*)::int as n from audit_logs where action = 'user.role_changed'",
      );
      assert.equal(log.n, 1);
    } finally {
      await server.close();
    }
  },
);

await check("the database commands encrypt the connection to a database elsewhere", async () => {
  const net = await import("node:net");
  const { execFile } = await import("node:child_process");
  // 127.0.0.2 is this computer, but not one of the names that count as local. The listener keeps the
  // first four bytes after the length, which say whether an encrypted connection was asked for.
  const seen = [];
  const listener = net.createServer((socket) => {
    socket.once("data", (data) => {
      seen.push(data.readInt32BE(4));
      socket.destroy();
    });
    socket.on("error", () => {});
  });
  await new Promise((resolve) => listener.listen(0, "127.0.0.2", resolve));
  const env = {
    ...process.env,
    DATABASE_URL: `postgresql://u:p@127.0.0.2:${listener.address().port}/postgres`,
  };
  delete env.S2E_DB;
  delete env.DATABASE_SSL;
  const run = (args) =>
    new Promise((resolve) =>
      execFile(
        process.execPath,
        ["--experimental-strip-types", "--import", "./scripts/register-loader.mjs", ...args],
        { env, timeout: 60_000 },
        resolve,
      ),
    );
  try {
    await run(["scripts/db-migrate.mjs"]);
    await run(["scripts/admin.mjs", "someone@example.test"]);
  } finally {
    listener.close();
  }
  const sslRequest = 80877103;
  assert.deepEqual(seen, [sslRequest, sslRequest]);
});

console.log(`\n${passes} passed, ${failures} failed`);
rmSync(dataDir, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
