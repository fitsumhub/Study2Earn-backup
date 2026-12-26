/**
 * Create or update the tables, and seed the first data, in the database named by DATABASE_URL.
 * Cloudflare Workers never do this during a request, so run it before the first deploy and after
 * every schema change:
 *
 *   DATABASE_URL="postgresql://…" npm run db:migrate
 */
if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL to the database to migrate.");
  process.exit(1);
}
// Only a database on this computer may be treated as development, whatever NODE_ENV the shell has:
// development seeds demo accounts, and the script loader turns those on for tests.
const { isLocalDatabase, requireTls } = await import("@/server/env.server");
process.env.DATABASE_URL = requireTls(process.env.DATABASE_URL);
process.env.NODE_ENV = isLocalDatabase(process.env.DATABASE_URL)
  ? process.env.NODE_ENV || "production"
  : "production";
// (The made-up sample past papers are never added in production either.)
if (process.env.NODE_ENV === "production") process.env.VITE_ENABLE_DEMO = "false";

const { getDb, q1 } = await import("@/server/db/client.server");
const db = await getDb();
const row = await q1("select max(version)::int as version from schema_migrations");
console.log(`Database ready at schema version ${row.version}.`);
const { storeQuestionPools } = await import("@/server/services/question-pool.server");
console.log("Building the exam question pools (about 40 MB the first time)...");
const { written } = await storeQuestionPools(db);
console.log(`Question pools stored or updated for ${written} chapter(s).`);
await db.close();
process.exit(0);
