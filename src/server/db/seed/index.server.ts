/**
 * Idempotent first-run seeding. Receives the raw `db` (it runs while the database is still
 * initialising, so it must NOT call getDb()).
 *
 *  - taxonomy   (all environments): universities, faculties, departments, common courses
 *  - editorial  (all environments): categories, authors and the site's existing articles
 *  - dev users  (development only): the browser prototype's demo accounts, now real server accounts
 *  - admin      (any environment): ADMIN_EMAIL + ADMIN_PASSWORD create the first administrator
 */
import { countWords, htmlToText, readingMinutes, slugify } from "../../../lib/platform/text";
import { hashPassword } from "../../auth/password.server";
import { databaseUrl, env, isLocalDatabase, isProd } from "../../env.server";
import { markdownToHtml } from "../../html/sanitize.server";
import { reindexAll } from "../../services/search-index.server";
import type { Db } from "../client.server";
import { SEED_ARTICLES, SEED_AUTHORS } from "./articles";
import { seedPastExams } from "./past-exams";
import { CATEGORIES, COURSES, DEPARTMENTS, FACULTIES, UNIVERSITIES } from "./taxonomy";

const SEED_VERSIONS = { taxonomy: 1, editorial: 1, devUsers: 1, pastExams: 1 } as const;
type SeedKey = keyof typeof SEED_VERSIONS;

async function readVersions(db: Db): Promise<Partial<Record<SeedKey, number>>> {
  const r = await db.query<{ value: Record<string, number> }>(
    `select value from site_settings where key = 'seed.versions'`,
  );
  return r.rows[0]?.value ?? {};
}

async function writeVersion(db: Db, key: SeedKey) {
  const current = await readVersions(db);
  await db.query(
    `insert into site_settings (key, value) values ('seed.versions', $1::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify({ ...current, [key]: SEED_VERSIONS[key] })],
  );
}

async function seedTaxonomy(db: Db) {
  await db.tx(async (tx) => {
    let order = 0;
    for (const u of UNIVERSITIES) {
      await tx.query(
        `insert into universities (slug, name, name_am, short_name, city, sort_order)
         values ($1, $2, $3, $4, $5, $6) on conflict (slug) do nothing`,
        [u.slug, u.name, u.am ?? null, u.short ?? null, u.city ?? null, order++],
      );
    }
    order = 0;
    for (const f of FACULTIES) {
      await tx.query(
        `insert into faculties (slug, name, name_am, sort_order) values ($1, $2, $3, $4)
         on conflict (slug) do nothing`,
        [f.slug, f.name, f.am, order++],
      );
    }
    for (const d of DEPARTMENTS) {
      await tx.query(
        `insert into departments (faculty_id, slug, name, name_am)
         values ((select id from faculties where slug = $1), $2, $3, $4) on conflict (slug) do nothing`,
        [d.faculty, d.slug, d.name, d.am],
      );
    }
    for (const c of COURSES) {
      await tx.query(
        `insert into courses (slug, code, name, name_am, level) values ($1, $2, $3, $4, $5)
         on conflict (slug) do nothing`,
        [c.slug, c.code, c.name, c.am, c.level ?? "freshman"],
      );
    }
  });
}

async function ensureTag(db: Db, name: string): Promise<string> {
  const slug = slugify(name, 60);
  const r = await db.query<{ id: string }>(
    `insert into tags (slug, name) values ($1, $2)
     on conflict (slug) do update set name = tags.name returning id`,
    [slug, name],
  );
  return r.rows[0].id;
}

async function seedEditorial(db: Db) {
  await db.tx(async (tx) => {
    let order = 0;
    for (const c of CATEGORIES) {
      await tx.query(
        `insert into categories (slug, name, name_am, description, description_am, color, sort_order)
         values ($1, $2, $3, $4, $5, $6, $7) on conflict (slug) do nothing`,
        [c.slug, c.name, c.am, c.description, c.descriptionAm, c.color, order++],
      );
    }
    for (const a of SEED_AUTHORS) {
      await tx.query(
        `insert into authors (slug, name, title, bio, bio_am) values ($1, $2, $3, $4, $5)
         on conflict (slug) do nothing`,
        [a.slug, a.name, a.title, a.bio, a.bioAm],
      );
    }
    for (const a of SEED_ARTICLES) {
      const exists = await tx.query(`select 1 from articles where slug = $1`, [a.slug]);
      if (exists.rows.length) continue;
      const html = markdownToHtml(a.markdown);
      const text = htmlToText(html);
      const when = new Date(Date.now() - a.daysAgo * 86_400_000).toISOString();
      const ins = await tx.query<{ id: string }>(
        `insert into articles
           (slug, kind, title, title_am, excerpt, excerpt_am, content_html, category_id, author_id,
            status, publish_at, published_at, featured, reading_minutes, word_count, seo_title, seo_description,
            created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7,
                 (select id from categories where slug = $8), (select id from authors where slug = $9),
                 'published', $10, $10, $11, $12, $13, $14, $15, $10, $10)
         returning id`,
        [
          a.slug,
          a.kind ?? "article",
          a.title,
          a.titleAm ?? null,
          a.excerpt,
          a.excerptAm ?? null,
          html,
          a.category,
          a.author,
          when,
          !!a.featured,
          readingMinutes(text),
          countWords(text),
          a.seoTitle ?? null,
          a.seoDescription ?? null,
        ],
      );
      for (const tag of a.tags) {
        const tagId = await ensureTag(tx, tag);
        await tx.query(
          `insert into article_tags (article_id, tag_id) values ($1, $2) on conflict do nothing`,
          [ins.rows[0].id, tagId],
        );
      }
    }
  });
}

type DevUser = {
  legacyId?: string;
  email: string;
  name: string;
  password: string;
  role: "admin" | "editor" | "content_manager" | "author" | "contributor" | "student";
  university?: string;
  department?: string;
};

// Test accounts for development. Created only when VITE_ENABLE_DEMO="true" outside production;
// a production server never creates them.
const DEV_USERS: DevUser[] = [
  {
    legacyId: "STU-8842",
    email: "aplusethiopia1@gmail.com",
    name: "Abebe Balcha",
    password: "demo123",
    role: "admin",
    university: "Addis Ababa University",
    department: "Computer Science",
  },
  {
    legacyId: "ADM-001",
    email: "admin@study2earn.et",
    name: "Abebe Balcha (Admin)",
    password: "admin123",
    role: "admin",
    university: "Addis Ababa University",
    department: "Information Systems",
  },
  {
    legacyId: "DEV-007",
    email: "developer@study2earn.et",
    name: "Fitsum (Lead Developer)",
    password: "dev123",
    role: "admin",
    university: "AASTU",
    department: "Software Engineering",
  },
  {
    legacyId: "STU-8841",
    email: "selamawit@aau.edu.et",
    name: "Selamawit Tadesse",
    password: "student123",
    role: "student",
    university: "Addis Ababa University",
    department: "Civil Engineering",
  },
  {
    legacyId: "STU-8840",
    email: "yonas@ju.edu.et",
    name: "Yonas Bekele",
    password: "student123",
    role: "student",
    university: "Jimma University",
    department: "Medicine",
  },
  { email: "editor@study2earn.et", name: "Test Editor", password: "editor123", role: "editor" },
  {
    email: "content@study2earn.et",
    name: "Test Content Manager",
    password: "content123",
    role: "content_manager",
  },
  { email: "author@study2earn.et", name: "Test Author", password: "author123", role: "author" },
  {
    email: "contributor@study2earn.et",
    name: "Test Contributor",
    password: "contributor123",
    role: "contributor",
  },
];

const demoEnabled = () =>
  env("VITE_ENABLE_DEMO") === "true" || import.meta.env?.VITE_ENABLE_DEMO === "true";

async function seedDevUsers(db: Db) {
  for (const u of DEV_USERS) {
    const exists = await db.query(`select 1 from users where lower(email) = $1`, [
      u.email.toLowerCase(),
    ]);
    if (exists.rows.length) continue;
    const ins = await db.query<{ id: string }>(
      `insert into users (legacy_id, email, name, password_hash, role, university, department, email_verified)
       values ($1, $2, $3, $4, $5, $6, $7, true) returning id`,
      [
        u.legacyId ?? null,
        u.email,
        u.name,
        await hashPassword(u.password, db),
        u.role,
        u.university ?? null,
        u.department ?? null,
      ],
    );
    if (u.role === "author" || u.role === "editor" || u.role === "admin") {
      await db.query(
        `insert into authors (user_id, slug, name, title) values ($1, $2, $3, $4)
         on conflict (slug) do nothing`,
        [
          ins.rows[0].id,
          slugify(u.name) || `user-${ins.rows[0].id.slice(0, 6)}`,
          u.name,
          u.role === "author" ? "Author" : "Editor",
        ],
      );
    }
  }
}

/** ADMIN_EMAIL + ADMIN_PASSWORD: create the first administrator (never overwrites anyone). */
async function ensureBootstrapAdmin(db: Db) {
  const email = env("ADMIN_EMAIL")?.toLowerCase();
  const password = env("ADMIN_PASSWORD");
  if (!email || !password) return;
  const existing = await db.query<{ role: string }>(
    `select role from users where lower(email) = $1`,
    [email],
  );
  if (existing.rows.length) {
    if (existing.rows[0].role !== "admin") {
      console.warn(
        `[seed] ADMIN_EMAIL ${email} already exists as '${existing.rows[0].role}'. Not promoting automatically — ` +
          `run \`npm run admin:promote -- ${email}\` if that is intended.`,
      );
    }
    return;
  }
  if (password.length < 10) {
    console.warn("[seed] ADMIN_PASSWORD must be at least 10 characters; no admin created.");
    return;
  }
  await db.query(
    `insert into users (email, name, password_hash, role, email_verified) values ($1, $2, $3, 'admin', true)`,
    [email, env("ADMIN_NAME") ?? "Administrator", await hashPassword(password, db)],
  );
  console.log(`[seed] Created administrator ${email}`);
}

export async function seedIfNeeded(db: Db) {
  const done = await readVersions(db);
  let changed = false;

  if ((done.taxonomy ?? 0) < SEED_VERSIONS.taxonomy) {
    await seedTaxonomy(db);
    await writeVersion(db, "taxonomy");
    changed = true;
  }
  if ((done.editorial ?? 0) < SEED_VERSIONS.editorial) {
    await seedEditorial(db);
    await writeVersion(db, "editorial");
    changed = true;
  }
  // Demo and sample data go into the embedded database or one on this computer only, never into a
  // real one that a dev server happens to be pointed at.
  const url = databaseUrl();
  const throwaway = !isProd() && (!url || isLocalDatabase(url));
  if (throwaway && demoEnabled() && (done.devUsers ?? 0) < SEED_VERSIONS.devUsers) {
    await seedDevUsers(db);
    await writeVersion(db, "devUsers");
  }
  // The sample past papers are invented (generated images, made-up uploaders and view counts), so
  // they are for local development only and must never appear on the public site.
  if (
    throwaway &&
    env("S2E_DB") !== "memory" &&
    !env("S2E_NO_SAMPLE_EXAMS") &&
    (done.pastExams ?? 0) < SEED_VERSIONS.pastExams
  ) {
    if (await seedPastExams(db)) changed = true;
    await writeVersion(db, "pastExams");
  }
  await ensureBootstrapAdmin(db);
  if (changed) await reindexAll(db);
}
