# Study2Earn platform: blog, past exams and studio

How the server-backed parts of Study2Earn work, how to deploy them, and what is still missing.
Covers the blog (`/blog`), the past-exam archive (`/past-exams`, also shown as the "Past papers" tab
of `/blog`), unified search (`/search`), the studio (`/cms`) and the SEO files.

The older browser-only parts of the site (mock exams, library, rewards, the `/admin` panel and
its sign-in) still keep their data in the browser's localStorage; they are not covered here.

## 1. Architecture in one page

- **App:** TanStack Start (React 19, file routes in `src/routes`) on Vite + Nitro.
- **Server code:** `src/server/**` (`*.server.ts`), reached only through server functions in
  `src/lib/api/*.functions.ts` and a few HTTP routes (`/api/files/:id`, `/api/upload/:token`,
  `/api/exams/:slug/download`, the sitemaps, RSS, robots.txt, ads.txt). Every call returns a
  typed `ApiResult`; permissions are checked in the services, never only in the UI.
- **Database:** PostgreSQL. Production uses `DATABASE_URL` (any Postgres: Neon, Supabase, RDS…).
  Development without `DATABASE_URL` uses an embedded PGlite database in `.data/pglite`.
  Migrations (`src/server/db/migrations`) run automatically on first connection.
- **Files:** `S2E_STORAGE=s3` with an S3-compatible bucket in production; local disk
  (`.data/uploads`) in development. Exam PDFs and article images stay private until published.
- **Server entry (`src/server.ts`):** applies studio redirects before the app, and adds security
  headers to every response (nosniff, SAMEORIGIN framing, referrer policy, permissions policy,
  `frame-ancestors`/`base-uri`/`object-src` CSP, and HSTS on https).

## 2. Environment variables

| Variable | Needed | What it does |
|---|---|---|
| `DATABASE_URL` | **production** | Postgres connection string. Without it, production refuses to start the database. |
| `DATABASE_SSL` | optional | `disable` to turn TLS off (local Postgres only). |
| `DATABASE_POOL_MAX` | optional | Connection pool size per instance. |
| `APP_SECRET` | **production** | Long random string used to hash visitor addresses for rate limits and analytics. |
| `SITE_URL` | recommended | Public origin, e.g. `https://study2earn.et`, used in sitemaps, RSS and email links. Falls back to the request's host. |
| `S2E_STORAGE` | **production** | `s3` (or `local` only on a server with a persistent disk). |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PATH_STYLE` | with `s3` | Bucket credentials. Works with AWS S3, Cloudflare R2, Backblaze B2 and other S3-compatible stores. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | first deploy | Creates the first administrator if that email has no account (never overwrites anyone). Remove afterwards. |
| `RESEND_API_KEY`, `MAIL_FROM` | recommended | Sends password-reset emails through Resend. Without it, resets cannot be emailed in production. |
| `S2E_DATA_DIR` | dev | Where the embedded database and local uploads live (default `.data`). |
| `S2E_DB` | tests | `memory` runs everything on a throwaway in-memory database. |
| `S2E_NO_SAMPLE_EXAMS` | optional | Skip the sample past exams seeded in development. |

## 3. First deployment checklist

1. Create a Postgres database and set `DATABASE_URL`, `APP_SECRET`, `SITE_URL`.
2. Create a bucket, set `S2E_STORAGE=s3` and the `S3_*` variables. Allow `PUT` from the site's
   origin in the bucket's CORS settings (large uploads go straight from the browser to the bucket).
3. Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` for the first deploy, sign in, then remove them.
4. Set `RESEND_API_KEY` and `MAIL_FROM` (a sender on a domain verified in Resend).
5. `npm run build`, deploy. On Vercel the Nitro `vercel` preset is used automatically; for your
   own server build with `NITRO_PRESET=node-server`. The Cloudflare preset (the build's default
   target) is **not** supported (database and image processing need Node).
   A production build always needs `DATABASE_URL`: the embedded PGlite database is for
   development only and its data files are not bundled into the build.
6. In the studio, under **SEO & analytics**: add the GA4 measurement ID, the Search Console and
   Bing verification values, and (if used) the AdSense publisher ID.
7. In Google Search Console, verify the site and submit `https://<your domain>/sitemap.xml`.

## 4. Roles

| Role | Can do |
|---|---|
| Administrator | Everything, including users and roles, site settings and the audit log. |
| Editor | All articles and past exams, review queues, taxonomy, comments and reports, media, promotions, SEO. |
| Author | Writes and publishes their own articles; uploads images. |
| Contributor | Submits articles and past exams for review; cannot publish. |
| Student | Reads, comments, reacts, bookmarks, reports, submits past exams for review. |

Roles are changed under **Studio → Users**. The last active administrator can't be demoted, and
nobody can change their own role or suspend themselves.

## 5. The studio (`/cms`)

| Page | For | What it does |
|---|---|---|
| Dashboard | everyone with studio access | Review queues, own writing, traffic (views, readers, sources, devices), top content. |
| Past exams | exam managers, reviewers | Review queue (verify / reject with reason), edit, archive, restore. |
| Articles | writers | List, rich-text editor (English + Amharic), drafts, scheduling, revisions, review, SEO fields, cover image. |
| Moderation | editors | Comments (approve / hide / spam) and reports (resolve / dismiss with a note). |
| Taxonomy | editors | Universities, faculties, departments, courses, categories, tags, authors: edit, merge, hide, delete. Renames leave redirects. |
| Media | writers with uploads | All uploaded files, where each is used, alt text, delete unused. |
| Promotions | editors | House, sponsored and AdSense placements on the blog, articles and exam pages, with schedules and view/click counts. |
| SEO & analytics | editors | GA4, Search Console / Bing verification, AdSense publisher ID, default share image, robots.txt rules, redirects, searches that found nothing. |
| Users | administrators | Search accounts, change roles, suspend / reactivate. |
| Settings | administrators | Article and past-exam submission rules, comment moderation, open/closed sign-up. |
| Audit log | administrators | Every sign-in, permission change, publication and settings change. |

`/blog/write` sends writers to the studio editor; other visitors get an explanation.

## 6. SEO

- **Per page:** title, description, canonical, Open Graph / Twitter tags and JSON-LD (Article,
  Person, CollectionPage, BreadcrumbList, and past-exam metadata). Thin pages (tags with fewer than
  2 articles, landing pages with fewer than 2 papers, filtered lists) are `noindex`.
- **`/sitemap.xml`** is a sitemap index pointing to `/sitemaps/pages.xml`, `articles.xml`,
  `exams.xml` and `topics.xml`, built from the database (cached 5 minutes) and following the same
  noindex rules. Sign-in-only pages (rewards, leaderboard, certificates) are left out.
- **`/rss.xml`:** the 30 newest articles.
- **`/robots.txt`:** built-in rules plus the extra rules saved in the studio.
- **`/ads.txt`:** generated from the AdSense publisher ID (404 when none is set).
- **Redirects:** managed in the studio; applied by the server entry with 301/302/307/308, case and
  trailing-slash tolerant, query string kept. Paths under `/api`, `/cms`, `/admin` and the SEO
  files can't be redirected.

The previous static `public/sitemap.xml` and `public/robots.txt` were moved to `docs/seo-legacy/`,
because static files in `public/` would be served instead of the generated ones.

## 7. Analytics and ads

- **GA4** loads only when a measurement ID is set; page views are sent on every client-side
  navigation; `/cms` and `/admin` are never tracked; IP anonymisation is on.
- **First-party analytics:** article and past-exam page views, unique readers, referrers, devices
  and languages are stored in `page_views` (bots filtered) and shown on the studio dashboard.
- **AdSense:** after the publisher ID is set, create AdSense promotions (ad slot IDs) for the
  placements you want. Sponsored placements are always labelled "Sponsored · <sponsor>" and use
  `rel="sponsored"`.

## 8. Tests

```
npm run test:platform-core     # database, auth, sessions, rate limits
npm run test:platform-files    # uploads, storage, private/public files
npm run test:platform-blog     # articles, review, scheduling, comments, reactions
npm run test:platform-exams    # submissions, verification, downloads, landing pages
npm run test:platform-search   # unified search, typo tolerance, zero-result logging
npm run test:platform-auth     # accounts, roles, password reset
npm run test:platform-cms      # studio services, redirects, settings, promotions, feeds, server entry
npm test                        # older website logic suite
```

All run on an in-memory database and leave your development data alone.

## 9. Operations

- **Backups:** use your Postgres provider's point-in-time recovery (Neon, Supabase and RDS all
  offer it) and enable versioning on the bucket. The app has no backup job of its own.
- **Scheduled articles** are published by the first request after their time (checked at most
  every 30 seconds per instance); no cron job is needed.
- **Caches** (settings, promotions, redirects, sitemaps) are per instance and short-lived
  (15 seconds to 5 minutes); a change made in the studio is visible everywhere within that time.

## 10. Known limits

- No production database or bucket has been connected yet: the Postgres (`pg`) driver path and
  the S3 adapter were only exercised against PGlite and a mock S3 server.
- Rate limits and caches live in each server instance's memory, not in a shared store.
- Premium access and payments are not implemented (the setting exists but stays off).
- The studio interface is in English only; Amharic article content is supported, and the Amharic
  interface text on public pages needs review by a native speaker.
- Per-path SEO overrides (`seo_pages` table) are not wired into the pages yet.
- The older `/admin` panel and the browser-only features keep their own localStorage data and
  their own sign-in; they are separate from the server accounts used here.
