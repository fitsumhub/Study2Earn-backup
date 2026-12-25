<div align="center">

# Study2Earn

**Study, practise, compete and earn: an exam preparation platform for Ethiopian university students**

[Live site](https://study2earn.vercel.app) · [Deployment guide](docs/DEPLOY.md) · [Platform notes](docs/PLATFORM.md)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TanStack Start](https://img.shields.io/badge/TanStack-Start-FF4154)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Node](https://img.shields.io/badge/Node-22-5FA04E?logo=nodedotjs&logoColor=white)

</div>

---

## Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Roles and permissions](#roles-and-permissions)
- [Deployment](#deployment)
- [Security](#security)
- [Contributing](#contributing)
- [License](#license)

## Overview

Study2Earn helps Ethiopian freshman students prepare for their courses and the national Exit Exam.
Students read course material, take timed chapter exams, build study sets with AI, earn XP, climb
leaderboards and redeem rewards, including withdrawals to Ethiopian banks. Staff run the whole site
from a role-based admin console.

## Features

### For students

| Area | What it does |
| --- | --- |
| **Library** | Course modules and uploaded books, read in the browser |
| **Mock exams** | Timed chapter exams for freshman courses, question flags, review and a mistakes list |
| **Exit Exam practice** | Department-level practice papers |
| **AI Study** | Notes, flashcards with spaced repetition, quizzes, written answers with feedback and a streaming tutor chat |
| **Past exams** | A searchable archive by university, department and course, with student submissions |
| **Rewards** | XP wallet, redemption catalogue, bank withdrawals and printable certificates |
| **Leaderboard** | Ranking across students |
| **Blog** | Study guides and articles with categories, tags and RSS |

### For staff

- Student management, role requests and broadcasts
- Content, categories, exams, past papers and articles with a rich text editor
- Withdrawal review and payout channel settings
- Homepage, themes and sponsor advertising, with scheduling
- AI provider order, fallback, usage and errors
- An Integrations page showing whether each outside service is connected

### Across the site

- English and Amharic interface text on key pages
- Light and dark modes, with Ethiopian-inspired themes
- Installable web app (manifest and service worker)
- Server-rendered pages with sitemaps, `robots.txt` and RSS

## Architecture

```mermaid
flowchart LR
    B[Browser<br/>React 19 + TanStack Router] -->|SSR and server functions| A[TanStack Start app<br/>Vercel or Cloudflare Workers]
    A --> DB[(PostgreSQL)]
    A --> S[(S3-compatible storage<br/>Cloudflare R2)]
    A --> AI[AI providers<br/>Gemini and optional fallbacks]
    A --> M[Resend email]
    A --> AU[Google sign-in<br/>direct or Supabase Auth]
```

| Layer | Technology |
| --- | --- |
| UI | React 19, Tailwind CSS 4, Radix UI, Lucide, Recharts |
| Routing and server | TanStack Start and TanStack Router (file-based), Vite, Nitro |
| Data | PostgreSQL in production, embedded [PGlite](https://pglite.dev) for local development |
| Files | S3-compatible storage in production, local disk in development |
| Validation | Zod |
| AI | Google Gemini by default; Groq, OpenRouter, OpenAI, Anthropic, DeepSeek or a custom endpoint as fallbacks |

**How requests flow**

- Server code lives in `src/server/`. The browser reaches it through server functions in
  `src/lib/api/` and a few HTTP routes (files, uploads, sign-in, feeds).
- Permissions are checked on the server, never only in the interface.
- Database migrations live in `src/server/db/migrations/`.
- Secrets stay on the server. The admin console shows only whether a service is configured.

## Quick start

**Requirements:** Node.js 22 and npm.

```bash
git clone https://github.com/fitsumhub/Study2Earn-backup.git
cd Study2Earn-backup
npm install
cp .env.example .env     # every value is optional for a first local run
npm run dev
```

Open <http://localhost:3002>.

No database setup is needed: without `DATABASE_URL`, an embedded Postgres database is created in
`.data/`. Run **only one** dev server per folder, because the embedded database allows one process.

To create test accounts with one-click sign-in buttons during development, set
`VITE_ENABLE_DEMO=true` in `.env`. Production builds ignore it.

AI features need at least one provider key, such as a free `GEMINI_API_KEY` from
[Google AI Studio](https://aistudio.google.com/).

## Configuration

[`.env.example`](.env.example) documents the settings. The main ones:

| Variable | Needed for | Purpose |
| --- | --- | --- |
| `DATABASE_URL` / `POSTGRES_URL` | Production | PostgreSQL connection |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First deploy | Creates the first administrator. Remove afterwards |
| `APP_SECRET`, `SITE_URL` | Production | Signing and hashing secret, and the public address |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Uploads | File storage |
| `GEMINI_API_KEY` | AI features | Primary AI provider |
| `RESEND_API_KEY`, `MAIL_FROM` | Email | Password reset and notification emails |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Direct Google sign-in |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Optional | Supabase Auth |

> Never commit `.env` or paste real keys into issues or pull requests.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npm run format` | Format with Prettier |
| `npm run db:migrate` | Create or update tables in the database named by `DATABASE_URL` |

## Testing

```bash
npm test                      # business rules
npm run test:platform-core    # text helpers, roles and permissions
npm run test:platform-cms     # site content and publishing
npm run test:money            # withdrawals and sessions
npm run test:guards           # access control
npx tsc --noEmit              # type check
```

More suites are listed under `test:*` in [`package.json`](package.json). Some AI suites need a real
`GEMINI_API_KEY`.

GitHub Actions runs the tests and a production build on pushes and pull requests to `main`.

## Project structure

```text
src/
├── routes/         File-based pages and HTTP routes
├── components/     UI, grouped by feature (admin, ai-study, auth, ui, ...)
├── hooks/          React hooks
├── lib/
│   ├── api/        Server functions called by the browser
│   ├── aplus/      Document-to-study-material engine
│   ├── exam-banks/ Question banks per course
│   └── platform/   Shared schemas, roles, translations and SEO helpers
└── server/
    ├── auth/       Sessions, passwords and Google sign-in
    ├── db/         Database client, migrations and seed data
    ├── services/   Business logic with permission checks
    └── storage/    Local and S3 file adapters
public/             Static assets
scripts/            Tests and maintenance scripts
docs/               Deployment and platform notes
```

## Roles and permissions

| Role | Can do |
| --- | --- |
| **Superadmin** | Everything, including role switches and managing administrators |
| **Administrator** | Users, content, payments, settings, themes, audit log and broadcasts |
| **Editor** | All articles, exams, taxonomy, comments, reports and submissions |
| **Academics & Content Manager** | Library, categories, exams, AI Study, site content, articles and past papers |
| **Payment Manager** | Withdrawals, payout channels and limits only |
| **Author** | Writes and publishes their own articles |
| **Contributor** | Submits articles and exams for review |
| **Student** | Studies, comments, bookmarks and submits exams |

## Deployment

The live site runs on **Vercel**, with **PostgreSQL** on Supabase and files in **Cloudflare R2**.
Follow [docs/DEPLOY.md](docs/DEPLOY.md) for the full walkthrough.

```bash
vercel deploy --prod
```

- Keep `.vercelignore` in place: the Vercel CLI does not read `.gitignore`.
- On the live site, AI keys are set as environment variables, not typed into the admin page.
- Redeploy after changing environment variables.

## Security

- Sessions and permissions are enforced on the server.
- Sign-in attempts are rate limited.
- Responses carry security headers.
- Uploaded files stay private until published.

Please report a vulnerability privately to the repository owner rather than opening a public issue.

## Contributing

1. Create a branch from `main`.
2. Make your change and add or update tests.
3. Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`.
4. Open a pull request that explains what changed and why.

## License

No license file is included yet, so no permission to reuse the code or content is granted. Course
materials belong to their respective owners.
