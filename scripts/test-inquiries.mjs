/**
 * Contact & promotion inquiries service tests: validation, honeypot silence, safe URL handling,
 * staff authorization, CMS badge count, status/notes updates, audit logging, and deletion.
 */
process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { q, q1, getDb } = await import("@/server/db/client.server");
const { MIGRATIONS } = await import("@/server/db/migrations");
const users = await import("@/server/services/users.server");
const I = await import("@/server/services/inquiries.server");
const D = await import("@/server/services/dashboard.server");
const S = await import("@/lib/platform/contact-schemas");

const mkCtx = (user = null) => ({
  user,
  ipHash: "test-ip",
  userAgent: "node-test",
  secure: false,
  origin: "http://localhost:3002",
});

const adminRow = await q1(`select id, email, name, role, university, department, avatar_url, locale, email_verified, legacy_id from users where role = 'admin' limit 1`);
const adminUser = adminRow
  ? {
      id: adminRow.id,
      email: adminRow.email,
      name: adminRow.name,
      role: adminRow.role,
      university: adminRow.university,
      department: adminRow.department,
      avatarUrl: adminRow.avatar_url,
      locale: adminRow.locale,
      premium: false,
      legacyId: adminRow.legacy_id,
      emailVerified: Boolean(adminRow.email_verified),
    }
  : null;

const studentReg = await users.register(mkCtx(), {
  name: "Student Tester",
  email: "inq-student@example.com",
  password: "password123!",
  university: "Debre Berhan University",
});
const editorReg = await users.register(mkCtx(), {
  name: "Editor Tester",
  email: "inq-editor@example.com",
  password: "password123!",
});
await q(`update users set role = 'editor' where id = $1`, [editorReg.user.id]);
const editorUser = { ...editorReg.user, role: "editor" };

let promoRef = "";
let promoId = "";

await check("submitInquiry stores promotion request with normalized URL & campaign fields", async () => {
  const res = await I.submitInquiry(mkCtx(studentReg.user), {
    topic: "promotion",
    name: "Abyssinia Tutoring",
    email: "Ads@Abyssinia.et",
    phone: "@abyssinia_tutor",
    organization: "Abyssinia EdTech",
    subject: "Homepage & Blog sponsor banner",
    message: "We would like to sponsor a banner for Ethiopian freshman students for 30 days.",
    budgetEtb: 12000,
    placement: "blog_home_top",
    durationDays: 30,
    websiteUrl: "abyssinia.et/freshman",
  });
  assert(res.refCode.startsWith("S2E-") && res.refCode.length === 10, `bad refCode ${res.refCode}`);
  promoRef = res.refCode;
  const row = await q1(`select * from contact_inquiries where ref_code = $1`, [promoRef]);
  assert(Boolean(row), "row saved");
  eq(row.email, "ads@abyssinia.et");
  eq(row.website_url, "https://abyssinia.et/freshman");
  eq(row.budget_etb, 12000);
  eq(row.placement, "blog_home_top");
  eq(row.duration_days, 30);
  eq(row.user_id, studentReg.user.id);
  promoId = row.id;
});

await check("submitInquiry rejects javascript: website URLs", async () => {
  await rejects(
    () =>
      I.submitInquiry(mkCtx(), {
        topic: "promotion",
        name: "Bad Link",
        email: "bad@example.com",
        subject: "Bad promo URL",
        message: "Trying a javascript URI that must be rejected cleanly.",
        websiteUrl: "javascript:alert(1)",
      }),
    "bad_url",
  );
});

await check("honeypot silently skips DB insert", async () => {
  const before = (await q1(`select count(*)::int as n from contact_inquiries`)).n;
  const res = await I.submitInquiry(mkCtx(), {
    topic: "other",
    name: "Bot Name",
    email: "bot@spam.invalid",
    subject: "Buy cheap links",
    message: "This message should never be saved in the database.",
    companyTrap: "SpamCorp LLC",
  });
  assert(res.refCode.startsWith("S2E-"), "returns plausible refCode");
  const after = (await q1(`select count(*)::int as n from contact_inquiries`)).n;
  eq(after, before);
});

await check("non-promotion inquiry drops promo-only columns", async () => {
  const res = await I.submitInquiry(mkCtx(), {
    topic: "support",
    name: "Help Seeker",
    email: "help@example.com",
    subject: "Need help with account",
    message: "I forgot how to reset my password on my freshman account.",
    budgetEtb: 9999,
    placement: "blog_sidebar",
    durationDays: 14,
  });
  const row = await q1(`select * from contact_inquiries where ref_code = $1`, [res.refCode]);
  eq(row.budget_etb, null);
  eq(row.placement, null);
  eq(row.duration_days, null);
});

await check("Zod schema enforces required lengths & valid email", () => {
  const bad = S.submitInquirySchema.safeParse({
    topic: "promotion",
    name: "A",
    email: "not-an-email",
    subject: "Hi",
    message: "Short",
  });
  assert(!bad.success, "invalid payload rejected");
});

await check("student is forbidden from listing/updating/deleting inquiries", async () => {
  await rejects(() => I.listInquiries(studentReg.user), "forbidden");
  await rejects(() => I.getInquiryCounts(studentReg.user), "forbidden");
  await rejects(
    () =>
      I.updateInquiry(mkCtx(studentReg.user), studentReg.user, {
        id: promoId,
        status: "replied",
      }),
    "forbidden",
  );
  await rejects(() => I.deleteInquiry(mkCtx(studentReg.user), studentReg.user, promoId), "forbidden");
});

await check("editor can list, filter, see CMS badge, update status & notes", async () => {
  const badges = await D.getCmsBadges(editorUser);
  assert((badges.newInquiries ?? 0) >= 2, `expected >=2 newInquiries, got ${badges.newInquiries}`);

  const list = await I.listInquiries(editorUser, { topic: "promotion", q: "abyssinia" });
  eq(list.items.length, 1);
  eq(list.items[0].refCode, promoRef);
  assert(list.counts.promotionCount >= 1, "promotionCount >= 1");

  const updated = await I.updateInquiry(mkCtx(editorUser), editorUser, {
    id: promoId,
    status: "replied",
    adminNotes: "Sent rate card on Telegram.",
  });
  eq(updated.status, "replied");
  eq(updated.adminNotes, "Sent rate card on Telegram.");
  assert(Boolean(updated.handledAt), "handledAt populated on replied");

  const auditRow = await q1(
    `select * from audit_logs where action = 'inquiry.update' and entity_id = $1 limit 1`,
    [promoId],
  );
  assert(Boolean(auditRow), "audit recorded for update");
});

await check("admin/editor can delete inquiry and RLS is enabled on table", async () => {
  const rls = await q1(
    `select relrowsecurity from pg_class where relname = 'contact_inquiries'`,
  );
  assert(Boolean(rls?.relrowsecurity), "RLS must be enabled on contact_inquiries");

  const actor = adminUser ?? editorUser;
  await I.deleteInquiry(mkCtx(actor), actor, promoId);
  const gone = await q1(`select id from contact_inquiries where id = $1`, [promoId]);
  eq(gone, null);
});

await check("migration versions are unique (a reused number silently skips a migration)", async () => {
  const versions = MIGRATIONS.map((m) => m.version);
  eq(new Set(versions).size, versions.length);
});

await check("repair migration 036 recreates a missing contact_inquiries table and can run again", async () => {
  const { default: repairSql } = await import("@/server/db/migrations/036_contact_inquiries_repair");
  const db = await getDb();
  // The broken state: the table is gone and the real 015 never ran.
  await db.exec("drop table if exists contact_inquiries");
  eq((await q1(`select to_regclass('public.contact_inquiries') as t`)).t, null);

  await db.exec(repairSql);
  assert((await q1(`select to_regclass('public.contact_inquiries') as t`)).t !== null, "table restored");
  // Running it again on a database that already has the table must be harmless.
  await db.exec(repairSql);
  const rls = await q1(`select relrowsecurity from pg_class where relname = 'contact_inquiries'`);
  assert(Boolean(rls?.relrowsecurity), "RLS still enabled after repair");
  const n = (await q1(`select count(*)::int as n from contact_inquiries`)).n;
  eq(typeof n, "number");
});

finish();
