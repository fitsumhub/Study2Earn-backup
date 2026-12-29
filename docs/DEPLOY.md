# Deploy: Vercel (app) + Supabase (database) + Cloudflare R2 (files)

Enter every password and key yourself, in the dashboards or your own terminal. Don't paste them into
chat or commit them.

## Already set up

**Live since 2026-12-23** at https://study2earn.vercel.app.

- Vercel project `study2earn` (team `aplus1222s-projects`), address `study2earn.vercel.app`, not
  connected to Git.
- Supabase database `study2earn-db` (free plan, Frankfurt), connected to the project; its tables
  were created on the first visit (step 1 is done).
- Cloudflare R2 bucket `study2earn-files`: private, location Western Europe, uploads allowed only
  from `https://study2earn.vercel.app`, abandoned uploads (`incoming/`) deleted after a day.
- Vercel Production variables `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`.

## Plans

- **Vercel Hobby** is for "personal or non-commercial use" only (Vercel Terms §4). This app pays
  users and shows ads, so move to Pro before real use.
- **Supabase Free** has no automatic backups and pauses after a week without traffic. Move to Pro
  before real users depend on it.

## 1. Supabase database

From this folder:

```sh
vercel install supabase --billing-plan free --meta region=fra1 --no-env-pull
```

It creates the project in Frankfurt and adds `POSTGRES_URL` (and other `SUPABASE_*` values) to the
Vercel project. The app reads `POSTGRES_URL` by itself and creates its tables on first use, with
row-level security on every table, so Supabase's public data API can't read them. Keep
`--no-env-pull`: the live connection string does not belong in a local `.env`.

## 2. R2 key

Cloudflare dashboard → **R2 → Manage API tokens** → create a token with *Object Read & Write* for
the `study2earn-files` bucket only. It shows an Access Key ID and a Secret Access Key once.

## 3. Variables you add yourself (Vercel → study2earn → Settings → Environment Variables, Production)

| Name | Value |
| --- | --- |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | from step 2 |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | creates the first admin; password 10+ characters. Delete all three after you've signed in |
| `GEMINI_API_KEY` | primary free-tier AI key (used when no key is saved in Admin, or the DB is unreachable) |
| `GROQ_API_KEY` | secondary free-tier AI key (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`) |
| `OPENROUTER_API_KEY` | fallback free-tier AI key (`openrouter/free`) |
| `AI_PROVIDER_ORDER` | optional override, default `gemini,groq,openrouter` |
| `AI_FREE_ONLY` | defaults to free-only (`true`); set `false` only if paid fallback is intentionally allowed |
| `AI_KEYS_SECRET` | 32+ random characters (`openssl rand -base64 48`). Encrypts AI keys saved in Admin → AI Study → Engines & Keys; without it that tab is read-only. Changing it means typing the saved keys in again |
| `CRON_SECRET` | 16+ random characters (`openssl rand -base64 32`). Protects `/api/cron/ai-study-jobs`; route fails closed (`401`) if missing or shorter than 16 chars |
| `RESEND_API_KEY`, `MAIL_FROM` | for password-reset emails (needs a verified domain). Without them no email is sent |

### Queued AI job retry scheduler

`vercel.json` keeps a daily safety-net cron (`0 3 * * *`) for `/api/cron/ai-study-jobs`. Because
the retry backoff is `2m / 5m / 15m / 30m / 60m`, add an external scheduler (e.g. cron-job.org or
Upstash QStash) that sends `POST https://study2earn.vercel.app/api/cron/ai-study-jobs` every
5 minutes with header `Authorization: Bearer <CRON_SECRET>`. Each run processes up to 1 job / 2
chunks inside the 60s function limit (`vite.config.ts`).

Admin → AI Study → Quality Control shows a notice while `CRON_SECRET` is missing or retries are
overdue.

### Preview deployments (required before any branch is previewed)

A preview runs its branch's migrations as soon as it opens the database, so it never uses the live
one. Until these are set, previews answer with a "database not isolated" error and touch nothing.

| Name (Vercel, **Preview** environment only) | Value |
| --- | --- |
| `PREVIEW_DATABASE_URL` | connection string of a **separate** test Supabase project. A URL that points to the live project is refused, whatever host, port or user it names |
| `PREVIEW_SUPABASE_AUTH` | `separate-project`, only if the preview's `SUPABASE_*` values also belong to that test project |

### Two-step sign-in for staff

Superadmins, admins, payment managers and content managers set up an authenticator app at their
first sign-in after this release. Until the code is entered the server treats them as a student.

- Lost phone: use a recovery code, or ask a Superadmin (Admin → Roles & Access → *Reset two-step
  sign-in*).
- The only Superadmin is locked out: in the Supabase SQL editor run
  `delete from user_mfa where user_id = (select id from users where email = '…');`
  and sign in again.
- The codes are encrypted with the server key, which comes from `APP_SECRET` or, when that is not
  set, from the database URL. Changing either (such as the database password) means resetting
  everyone's two-step sign-in. Set `APP_SECRET` (32+ random characters) **before** staff enrol.

### Exams that pay XP

A chapter pays XP only while its published question bank, edited in Admin → Mock Exams, holds at
least 20 questions (and twice the paper length) that are not in this repository. Everything else is
practice. Never commit those questions.

### Database migration 035

`035_trust_and_ledger` runs by itself on the first request after a deploy. It adds
`xp_ledger.withdrawable_amount`, referral states and `user_mfa`. No amount or balance is changed and
nothing is deleted, and the previous release still runs on the changed tables.

### Database migrations (026–028)

New migrations run automatically on first request after deploy, or can be verified read-only first:
- `026_content_manager_role_repair` — repairs `content_manager` check constraints if v23 was recorded under another name.
- `027_ai_provider_settings` — encrypted server-side provider settings table.
- `028_ai_job_fallback_retry` — additive retry/lock/fallback columns on `ai_study_jobs` and `previous_snapshot_json` on `ai_study_sets` (safe to run before deploying new code).

Not needed: `DATABASE_URL` (the app uses `POSTGRES_URL`) and
`SITE_URL` (Vercel's own production address is used). Do not add `VITE_ENABLE_DEMO`.

## 4. Deploy

```sh
vercel deploy --prod
```

- Let Vercel build it. A `--prebuilt` deploy from Windows would ship Windows-only image libraries.
- `.vercelignore` keeps `.env`, the local database and loose downloads out of the upload (about
  83 MB; Hobby allows 100). It also leaves out four commercial textbooks, so those four library
  entries won't open on the live site.
- Server functions run in Frankfurt (`vite.config.ts`).

## 5. Check the live site before sharing it

Sign up as a student, sign in as admin, upload a file and press **Save changes**, take a chapter
exam, request a withdrawal and reject it (the XP must return once).

The live database starts with the default content. What you changed locally (theme, homepage,
ads, blog posts, published library files) is in your local database and is **not** copied over.

## 6. Your own domain (optional)

1. Vercel → study2earn → Settings → Domains → add it.
2. Cloudflare → DNS: add the record Vercel shows, proxy status **DNS only**. Behind the orange
   cloud every visitor would share Cloudflare's address for the sign-in and sign-up limits.
3. Add the new address to the bucket's CORS rule (R2 → study2earn-files → Settings).
4. Redeploy. The address search engines are told to index is written into pages at build time.

The help, privacy, terms, and contact pages read `VITE_SUPPORT_EMAIL` at build time (unset by
default, which displays `"our support address (not published yet)"`). Set `VITE_SUPPORT_EMAIL` to
a monitored mailbox in Vercel Environment Variables and redeploy when ready.

## 7. Protected `main` Release Workflow

Never run `vercel deploy --prod` directly from a dirty working tree or feature branch.

1. In GitHub → Settings → Branches → Add branch protection rule for `main`:
   - Require a pull request before merging (no direct pushes).
   - Require status checks to pass before merging: `typecheck`, `tests`, `build`.
   - Disable force pushes and branch deletion.
2. In GitHub → Settings → Environments → create `production` with required reviewers.
3. Add repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` (or connect
   Vercel directly to the GitHub `main` branch and disable manual CLI prod deploys).
4. Every production release attaches `githubCommitSha` and `githubCommitRef=main`.
5. Keep migrations `029_ai_chunk_cache`, `030_payout_safety`, and `031_revoke_client_grants`
   reviewed and backed up before promoting schema changes.
