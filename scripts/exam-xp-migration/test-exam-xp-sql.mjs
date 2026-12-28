// Tests migration files 01-04 in this folder on an in-memory PGlite, using simplified copies of
// the tables they touch (column names from migrations 008, 009, 030 and 032). It is not a copy of
// production DDL. Run from anywhere: node scripts/exam-xp-migration/test-exam-xp-sql.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { PGlite } = await import(
  new URL("../../node_modules/@electric-sql/pglite/dist/index.js", import.meta.url).href
);
const R = fileURLToPath(new URL("./", import.meta.url));
const sql = (f) => readFileSync(R + f, "utf8");
const db = new PGlite();
await db.exec(`
create table published_state (key text primary key, value jsonb not null, revision int not null default 1,
  updated_by uuid, updated_at timestamptz not null default now());
create table mock_exam_attempts (id uuid primary key default gen_random_uuid(), user_id uuid not null,
  course_id text not null, chapter_id text not null, xp_eligible boolean, xp_reason text);
create table xp_ledger (id uuid primary key default gen_random_uuid(), user_id uuid not null, amount int not null,
  reason text not null, reference_id text not null, unique (user_id, reason, reference_id));`);
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const list = [
  { id: "EX-1", courseId: "emerging-tech", chapterId: "ch-7", published: true, xpReward: 100 },
  { id: "EX-2", courseId: "emerging-tech", chapterId: "ch-8", published: false, xpReward: 100 },
  {
    id: "EX-3",
    courseId: "general-physics",
    chapterId: "ch-1",
    published: true,
    archived: true,
    xpReward: 75,
  },
  { id: "EX-4", courseId: "emerging-tech", chapterId: "ch-1", published: true, xpReward: 100 },
];
await db.query("insert into published_state (key, value) values ('admin.exams', $1)", [
  JSON.stringify({ json: JSON.stringify(list) }),
]);
await db.exec(`insert into mock_exam_attempts (user_id, course_id, chapter_id, xp_eligible, xp_reason) values
  ('${U(1)}','emerging-tech','ch-8', false, 'draft'), ('${U(2)}','emerging-tech','ch-7', true, 'exam_pass'),
  ('${U(3)}','emerging-tech','ch-8', false, 'draft'), ('${U(4)}','model','paper-1', null, 'practice'),
  ('${U(6)}','general-physics','ch-1', true, 'exam_pass');
  insert into xp_ledger (user_id, amount, reason, reference_id) values
  ('${U(2)}', 75, 'exam_pass', 'emerging-tech:ch-7'), ('${U(5)}', 75, 'exam_pass', 'emerging-tech:ch-8'),
  ('${U(6)}', 75, 'exam_pass', 'general-physics:ch-1');`);
let fails = 0;
const expect = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(
    ok ? "ok  " : "FAIL",
    label,
    ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`,
  );
};
const num = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v)]));

const audit = num((await db.query(sql("01-audit-draft-attempts.sql"))).rows[0]);
console.log("audit:", JSON.stringify(audit));
expect("audit live chapters", audit.live_chapters, 2);
expect("audit draft attempts", audit.draft_attempts, 2);
expect("audit students with draft attempts", audit.students_with_draft_attempts, 2);
expect("audit attempts on non-live chapters", audit.attempts_on_non_live_chapters, 3);
expect("audit exam_pass rows on non-live chapters", audit.exam_pass_rows_on_non_live_chapters, 2);
expect("audit XP paid on non-live chapters", audit.xp_paid_on_non_live_chapters, 150);
expect(
  "audit exam_pass rows without an eligible attempt",
  audit.exam_pass_rows_without_eligible_attempt,
  1,
);
expect("audit XP without an eligible attempt", audit.xp_without_eligible_attempt, 75);
expect("audit students without an eligible attempt", audit.students_without_eligible_attempt, 1);

const dry = num((await db.query(sql("02-dry-run-stored-xp.sql"))).rows[0]);
expect("dry run entries", dry.entries, 4);
expect("dry run would change", dry.would_change, 3);
expect("dry run unreadable", dry.unreadable_xp_left_alone, 0);

const before = (
  await db.query("select value, revision from published_state where key='admin.exams'")
).rows[0];
await db.exec(sql("03-migrate-stored-xp.sql"));
const after = (
  await db.query("select value, revision from published_state where key='admin.exams'")
).rows[0];
const afterList = JSON.parse(after.value.json);
expect("migrate: no stored XP above 75", afterList.filter((e) => e.xpReward > 75).length, 0);
expect(
  "migrate: entries 1,2,4 set to 75",
  afterList.map((e) => e.xpReward),
  [75, 75, 75, 75],
);
expect(
  "migrate: ids and flags unchanged",
  afterList.map((e) => [e.id, e.published, e.archived ?? false]),
  [
    ["EX-1", true, false],
    ["EX-2", false, false],
    ["EX-3", true, true],
    ["EX-4", true, false],
  ],
);
expect("migrate: revision moved forward", Number(after.revision), Number(before.revision) + 1);
const backup = (
  await db.query("select value, revision from published_state_backup_exam_xp_20261228")
).rows[0];
expect("backup keeps the original row", backup.value, before.value);

await db.exec(sql("04-rollback-stored-xp.sql"));
const rolled = (
  await db.query("select value, revision from published_state where key='admin.exams'")
).rows[0];
expect("rollback restores the original value", rolled.value, before.value);
expect("rollback moves the revision forward", Number(rolled.revision), Number(after.revision) + 1);
console.log(fails === 0 ? "ALL PASSED" : `${fails} FAILED`);
process.exit(fails ? 1 : 0);
