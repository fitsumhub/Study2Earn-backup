/**
 * Platform access controls: the maintenance switch (who gets through), the sign-up gate, the
 * permission and validation rules on the settings patch, and the audit record of each change.
 * Runs on the in-memory database with the seeded test accounts.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-access-"));

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();
const t0 = Date.now();

const { q1 } = await import("@/server/db/client.server");
const users = await import("@/server/services/users.server");
const SEO = await import("@/server/services/seo-admin.server");
const { getSetting, setSetting } = await import("@/server/services/settings.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

let n = 0;
const ctx = (who = null) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "10.7.0.1",
    ipHash: `access-${++n}`,
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
    token: who?.token ?? null,
    secure: false,
    origin: "http://localhost:3002",
  };
};

const admin = await users.login(ctx(), { email: "admin@study2earn.et", password: "admin123" });
const student = await users.register(ctx(), {
  name: "Access Student",
  email: "access-student@example.com",
  password: "AccessTest123!x",
});

const setFeatures = (patch) => setSetting("features", patch, null);

console.log("Platform access controls");

await check("maintenance is off by default and has a message ready", async () => {
  const f = await getSetting("features");
  eq(f.maintenanceMode, false, "maintenance should be off");
  assert(f.maintenanceMessage.length > 0, "default message should not be empty");
});

await check("when maintenance is on, a visitor is held back", async () => {
  await setFeatures({ maintenanceMode: true, maintenanceMessage: "Back at 6pm" });
  const a = await SEO.getSiteAccess(null);
  eq(a.maintenance, true, "visitor should be held back");
  eq(a.message, "Back at 6pm", "visitor should see the saved message");
});

await check("a signed-in student is held back too", async () => {
  const a = await SEO.getSiteAccess(student.user);
  eq(a.maintenance, true, "student should be held back");
});

await check("an administrator who can change settings gets through", async () => {
  const a = await SEO.getSiteAccess(admin.user);
  eq(a.maintenance, false, "admin should bypass maintenance");
});

await check("a student cannot switch maintenance on or off", async () => {
  await rejects(() =>
    SEO.updateSettings(ctx(student), student.user, "features", { maintenanceMode: false }),
  );
  eq((await getSetting("features")).maintenanceMode, true, "switch should be unchanged");
});

await check("an empty or over-long maintenance message is refused", async () => {
  await rejects(
    () => SEO.updateSettings(ctx(admin), admin.user, "features", { maintenanceMessage: "   " }),
    "invalid_input",
    400,
  );
  await rejects(
    () =>
      SEO.updateSettings(ctx(admin), admin.user, "features", {
        maintenanceMessage: "x".repeat(281),
      }),
    "invalid_input",
    400,
  );
});

await check("an administrator's change is saved and written to the audit log", async () => {
  const next = await SEO.updateSettings(ctx(admin), admin.user, "features", {
    maintenanceMode: false,
  });
  eq(next.maintenanceMode, false, "admin change should be saved");
  const row = await q1(
    `select count(*)::int as n from audit_logs where action = 'settings.update' and entity_id = 'features'`,
  );
  assert(row.n >= 1, "the settings change should be audited");
});

await check("when registration is closed, new sign-ups are refused", async () => {
  await setFeatures({ registrationOpen: false });
  await rejects(
    () =>
      users.register(ctx(), {
        name: "Late Joiner",
        email: "late-joiner@example.com",
        password: "LateJoiner123!x",
      }),
    "registration_closed",
    403,
  );
  await setFeatures({ registrationOpen: true });
});

await check("reopening the site lets everyone back in", async () => {
  await setFeatures({ maintenanceMode: false });
  eq((await SEO.getSiteAccess(null)).maintenance, false, "visitor should get in again");
});

finish(t0);
