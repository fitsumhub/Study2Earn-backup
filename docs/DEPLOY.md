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
| `GEMINI_API_KEY` | your key. The live admin panel can't save AI keys |
| `RESEND_API_KEY`, `MAIL_FROM` | for password-reset emails (needs a verified domain). Without them no email is sent |

Not needed: `DATABASE_URL` (the app uses `POSTGRES_URL`), `APP_SECRET` (derived from it) and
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

The help, privacy and terms pages show `support@study2earn.et`. `study2earn.et` has no DNS records
today, so mail to it goes nowhere: change those to a mailbox you read before you share the site.
