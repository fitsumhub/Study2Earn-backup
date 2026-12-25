/**
 * Make an existing account an administrator. The app refuses to do this by itself: when ADMIN_EMAIL
 * already belongs to a student, no administrator is made and the seed says to run this.
 *
 *   DATABASE_URL="postgresql://…" npm run admin:promote -- someone@example.com
 */
const email = process.argv
  .slice(2)
  .find((arg) => !arg.startsWith("-"))
  ?.trim()
  .toLowerCase();
if (!email?.includes("@")) {
  console.error("Usage: npm run admin:promote -- someone@example.com");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL to the database to change.");
  process.exit(1);
}
const { isLocalDatabase, requireTls } = await import("@/server/env.server");
if (!isLocalDatabase(process.env.DATABASE_URL)) process.env.NODE_ENV = "production";
process.env.DATABASE_URL = requireTls(process.env.DATABASE_URL);
// An administrator tool never adds demo accounts or sample data.
process.env.VITE_ENABLE_DEMO = "false";
process.env.S2E_NO_SAMPLE_EXAMS = "1";

const { getDb, q1 } = await import("@/server/db/client.server");
const { audit } = await import("@/server/services/audit.server");
const db = await getDb();
const user = await q1("select id, role, status from users where lower(email) = $1", [email]);
let code = 0;
if (!user) {
  console.error(`No account uses ${email}. Register it on the site first, then run this again.`);
  code = 1;
} else if (user.role === "admin") {
  console.log(`${email} is already an administrator.`);
} else {
  await db.query("update users set role = 'admin', updated_at = now() where id = $1", [user.id]);
  await audit(
    { user: null },
    "user.role_changed",
    { type: "user", id: user.id },
    `${email}: ${user.role} → admin (admin:promote)`,
  );
  console.log(`${email} is now an administrator.`);
}
if (user && user.status !== "active")
  console.log(`Note: this account is ${user.status}, so it cannot sign in yet.`);
await db.close();
process.exit(code);
