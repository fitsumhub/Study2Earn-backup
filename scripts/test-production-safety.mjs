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

console.log(`\n${passes} passed, ${failures} failed`);
rmSync(dataDir, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
