<div align="center">

# Study2Earn

**AI-powered university study workspace, timed Exit Exam arena, and verified study-to-earn platform built for Ethiopian university students.**

[![Live App](https://img.shields.io/badge/Live-study2earn.vercel.app-0ea5e9?style=for-the-badge)](https://study2earn.vercel.app)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TanStack Start](https://img.shields.io/badge/TanStack_Start-SSR-FF4154?style=for-the-badge)](https://tanstack.com/start)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase_+_PGlite-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Node 22](https://img.shields.io/badge/Node-22-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)

[Live Site](https://study2earn.vercel.app) · [Deployment Guide](docs/DEPLOY.md) · [Platform Architecture](docs/PLATFORM.md) · [AI Study Showcase](#visual-tour) · [API & Security](#security--integrity)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Visual Tour](#visual-tour)
- [Curriculum & Exam Bank Coverage](#curriculum--exam-bank-coverage)
- [System Architecture](#system-architecture)
- [AI Study Engine & Multi-Provider Failover Pipeline](#ai-study-engine--multi-provider-failover-pipeline)
- [XP Economy, Anti-Cheat & Payout Flow](#xp-economy-anti-cheat--payout-flow)
- [Database Schema Overview](#database-schema-overview)
- [Feature Matrix](#feature-matrix)
- [Quick Start (Local Development)](#quick-start-local-development)
- [Configuration & Environment Variables](#configuration--environment-variables)
- [Scripts & Test Matrix](#scripts--test-matrix)
- [Project Structure](#project-structure)
- [Roles & Permissions (RBAC)](#roles--permissions-rbac)
- [Deployment (Vercel + Supabase + Cloudflare R2)](#deployment-vercel--supabase--cloudflare-r2)
- [Security & Integrity](#security--integrity)
- [Contributing & License](#contributing--license)

---

## Overview

**Study2Earn** combines three pillars tailored specifically to Ethiopian higher education:

1. **Digital Textbook & AI Study Workspace (`/ai-study`)** — Converts uploaded university PDFs, PowerPoint decks (`.pptx`), Word files (`.docx`), or pasted notes into structured multi-chapter textbooks featuring collapsible chapters, sticky outline navigation, custom reading themes (`Auto`, `Paper`, `Sepia`, `Night`), KaTeX scientific notation, block highlighting/bookmarks, spaced-repetition flashcards, MCQs, written rubrics, server-graded cloze tests, and a streaming contextual AI Tutor.
2. **Timed Mock & National Exit Exam Arena (`/exams`)** — **7,100 curated questions** across **22 courses** (**16 Freshman** courses + **6 Department Exit Exam** tracks) and **142 chapters**, with anti-cheat minimum duration verification, deterministic paper seeds, mistake notebooks, and first-pass XP rewards.
3. **MoE Library, Leaderboard & Real ETB/USDT Payouts (`/library`, `/rewards`)** — Verified reading-time XP (`50 XP` per `30 min`), mock exam pass bonuses, and cash withdrawals supporting **16 Ethiopian banks & mobile wallets** (CBE, Telebirr, Awash, Dashen, Abyssinia, Hibret, Cooperative Bank of Oromia, Nib, and more) plus Binance USDT.

---

## Visual Tour

### 1. Landing Hero & Ethiopian Curriculum Entry (Dark Mode)

High-contrast 3-tier dark surfaces (`#0B1120` page, `#111A2E` section, `#18233B` card), bilingual Amharic/English accents, interactive 3D study card preview, and direct entry to Freshman & Exit Exam tracks.

![Study2Earn Dark Mode Hero](docs/images/hero-dark.png)

### 2. AI Study — Digital Textbook Reading Experience (`/ai-study`)

Rebuilt textbook reader featuring a collapsible **Table of Contents sidebar** with subsection active tracking, chapter pills, `CH 01` hero cards, reading time estimation (`~X min read`), inline page citation chips (`p.2`, `p.3`), semantic callout boxes (`Key Note`, `Exam Tip`, formulas), KaTeX equations, `Paper`/`Sepia`/`Night` reading modes, block bookmarks/highlights, Markdown/HTML/PDF export, and progressive chunked rendering for large syllabi.

![Study2Earn AI Study Digital Textbook Reader](docs/images/ai-study-textbook.png)

### 3. Mock & National Exit Exam Arena (`/exams`)

Searchable 22-course, 142-chapter exam catalog split cleanly across Freshman Natural Science, Freshman Social Science, Common courses, and 6 Department Exit Exam tracks with Daily Speed Sprints and National Exam Readiness tracking.

![Study2Earn Mock Exam Arena](docs/images/exams-hub.png)

### 4. XP-to-ETB/USDT Payout Simulator & Supported Financial Institutions

Interactive Study XP conversion simulator (`10 XP = 1.00 ETB`, `135 ETB/USDT` reference rate) paired with dark-mode-safe partner tiles for Ethiopian financial institutions (`0%` platform fee).

![Study2Earn Payout Simulator Dark Mode](docs/images/payout-simulator-dark.png)

---

## Curriculum & Exam Bank Coverage

Verified automatically by [`scripts/validate-exam-banks.mjs`](scripts/validate-exam-banks.mjs) — **7,100 questions across 142 chapters (0 failures)** with balanced `A / B / C / D` option distributions and full answer rationales:

```mermaid
pie showData
    title Curated Question Bank Distribution (7,100 Total MCQs across 22 Courses / 142 Chapters)
    "Freshman Courses (16 courses · 102 ch)" : 5100
    "Exit Exam: CS & Software Eng (15 ch)" : 750
    "Exit Exam: Law & Nursing (13 ch)" : 650
    "Exit Exam: Accounting & Management (12 ch)" : 600
```

<details>
<summary><strong>Full 22-Course Breakdown (16 Freshman Courses + 6 Exit Exam Tracks)</strong></summary>

| Track                   | Course Slug                      | Chapters | Questions | Questions / Chapter |
| :---------------------- | :------------------------------- | :------: | :-------: | :-----------------: |
| Freshman                | `general-physics`                |    10    |    500    |         50          |
| Freshman                | `general-biology`                |    10    |    500    |         50          |
| Freshman                | `math-natural`                   |    8     |    400    |         50          |
| Freshman                | `general-psychology`             |    8     |    400    |         50          |
| Freshman                | `emerging-tech`                  |    6     |    300    |         50          |
| Freshman                | `math-social`                    |    6     |    300    |         50          |
| Freshman                | `moral-citizenship`              |    6     |    300    |         50          |
| Freshman                | `economics`                      |    6     |    300    |         50          |
| Freshman                | `geography-ethiopia`             |    6     |    300    |         50          |
| Freshman                | `entrepreneurship`               |    6     |    300    |         50          |
| Freshman                | `anthropology`                   |    6     |    300    |         50          |
| Freshman                | `english-i`                      |    5     |    250    |         50          |
| Freshman                | `english-ii`                     |    5     |    250    |         50          |
| Freshman                | `physical-fitness`               |    5     |    250    |         50          |
| Freshman                | `global-affairs`                 |    5     |    250    |         50          |
| Freshman                | `inclusiveness`                  |    4     |    200    |         50          |
| **Freshman Subtotal**   | **16 courses**                   | **102**  | **5,100** |       **50**        |
| Exit Exam               | `exit-cs` (Computer Science)     |    8     |    400    |         50          |
| Exit Exam               | `exit-se` (Software Engineering) |    7     |    350    |         50          |
| Exit Exam               | `exit-law` (Law)                 |    7     |    350    |         50          |
| Exit Exam               | `exit-accounting` (Accounting)   |    6     |    300    |         50          |
| Exit Exam               | `exit-management` (Management)   |    6     |    300    |         50          |
| Exit Exam               | `exit-nursing` (Nursing)         |    6     |    300    |         50          |
| **Exit Exam Subtotal**  | **6 tracks**                     |  **40**  | **2,000** |       **50**        |
| **Total Platform Bank** | **22 courses**                   | **142**  | **7,100** |       **50**        |

In addition, **MoE Library** catalogs **43 textbooks/modules** (**19 bundled/available** out of the box, with commercial volumes excluded from public builds via `.vercelignore`).

</details>

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Browser / PWA (React 19 + TanStack Router)"]
        UI["Pages & Lazy Study Tabs"]
        PDF["Client Extractors<br/>pdf.js · PPTX/DOCX · Tesseract OCR"]
    end

    subgraph Runtime["Serverless SSR & RPC (TanStack Start + Nitro · fra1 · 60s)"]
        SF["Typed Server Functions<br/>src/lib/api/ · Zod Validated"]
        AUTH["Auth, Sessions & RBAC<br/>HMAC Cookies · Google PKCE · Supabase Sync"]
        SVC["Domain Services<br/>src/server/services/"]
        CRON["Cron Queue Worker<br/>/api/cron/ai-study-jobs"]
    end

    subgraph Data["Managed Infrastructure"]
        PG[("PostgreSQL<br/>Supabase Prod w/ RLS · PGlite Dev")]
        R2[("Object Storage<br/>Cloudflare R2 S3 API")]
        AI["Free-First AI Router<br/>Gemini to Groq to OpenRouter"]
        EXT["Email & OAuth<br/>Resend · Google OAuth"]
    end

    UI <-->|"SSR + RPC"| SF
    PDF --> SF
    SF --> AUTH --> SVC
    CRON --> SVC
    SVC --> PG
    SVC <-->|"Presigned Uploads & Range Reads"| R2
    SVC <-->|"50s Budgeted Failover"| AI
    SVC --> EXT
```

### Key Engineering Design Choices

| Layer                     | Choice                                   | Details                                                                                                                                                                                                                             |
| :------------------------ | :--------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Framework & Routing**   | TanStack Start + File-based Router       | Type-safe RPC server functions (`src/lib/api/*.functions.ts`), SSR metadata/JSON-LD, automatic `routeTree.gen.ts`.                                                                                                                  |
| **Code Splitting**        | `React.lazy` + Custom Skeletons          | Heavy `/ai-study` modes & modals (`APlusNotesViewer`, `SmartNotes`, `FlashcardDeck`, `ExamQuiz`, `MarkdownRenderer`, etc.) split into dedicated chunks (`StudySkeletons.tsx`), trimming the initial `/ai-study` SSR bundle by ~62%. |
| **Dual Postgres Driver**  | `pg` (Production) / `PGlite` (Dev/Tests) | Single SQL dialect across embedded `.data/pglite` local DB, in-memory test DB (`S2E_DB=memory`), and Supabase Postgres with Row-Level Security (`010_rls`, `027`).                                                                  |
| **Encrypted Key Vault**   | AES-256-GCM (`ai-key-crypto.server.ts`)  | Admin-configured provider keys are encrypted with `AI_KEYS_SECRET` inside `ai_provider_settings` and masked (`••••last4`) on read; write operations lock safely when the secret is absent.                                          |
| **Server-Side Redaction** | Cloze & Policy Hardening                 | Student payloads strip `blankAnswer`, `acceptedAlternatives`, `explanation`, and `[answer]` tokens (`redactStudentFillBlank`); `getAiStudyPolicyFn` strips internal `systemPrompt` and operational quotas.                          |

---

## AI Study Engine & Multi-Provider Failover Pipeline

The A+ engine (`src/lib/aplus/`) enforces a **100% free-first default (`AI_FREE_ONLY !== "false"`)**, cleans noisy document extractions, validates every generated card/question before saving, and persists interrupted/large-document work to Postgres for server-side background completion:

```mermaid
flowchart TD
    IN["Upload PDF / PPTX / DOCX / TXT"] --> EXT["cleanExtractedText<br/>Join broken lines · Strip page numbers & headers<br/>Preserve headings, tables, formulas, code & Amharic"]
    EXT --> SPLIT["Semantic Chapter & Chunk Splitter"]
    SPLIT --> ROUTER{"Budgeted AI Router<br/>50s total · 14s per model · 10s reserve"}

    ROUTER -->|"Priority 1"| GEM["Google Gemini<br/>gemini-3.8-flash for Notes and MCQs<br/>gemini-3.5-flash-lite for others"]
    GEM -->|"Quota / 429 / Timeout"| GROQ["Groq<br/>openai/gpt-oss-120b then 20b"]
    GROQ -->|"Quota / Error"| OR["OpenRouter<br/>openrouter/free"]

    GEM --> LOG["Await safeRecordMetric<br/>Log provider, model, latency & fallbackReason"]
    GROQ --> LOG
    OR --> LOG
    LOG --> VAL{"validateBatch"}

    VAL -->|"Pass"| SAVE["Save Verified Items + Source Citations<br/>Preserve unchanged item IDs on rebuild"]
    VAL -->|"Reject pronouns, cut-offs,<br/>circular defs, leaked cloze"| RETRY["Regenerate ONLY rejected items<br/>max 2 retries"]
    RETRY --> VAL

    OR -->|"All providers exhausted"| QUEUE["Save extracted text in ai_study_jobs<br/>status = queued"]
    QUEUE -->|"External 5-min cron + daily fallback<br/>2m / 5m / 15m / 30m / 60m backoff"| CRONWORKER["drainQueuedJobs<br/>FOR UPDATE SKIP LOCKED<br/>Incremental chunks: Partial X of Y"]
    CRONWORKER --> ROUTER
```

### AI Resilience & Admin Quality Safeguards

- **14 Versioned Prompt Templates** (`src/lib/ai-prompt-registry.ts`): `doc_understanding`, `pdf_ocr`, `chapter_detection`, `academic_analysis`, `smart_notes`, `flashcards`, `exam_mcq`, `short_answer`, `true_false`, `fill_blank`, `answer_verification`, `quality_evaluation`, `ai_tutor`, `content_improvement`.
- **Admin Test Studio (`/admin?section=aiStudy&tab=test`)**:
  - `ManagedPromptTester` executes draft/active prompt versions against Ethiopian university scenarios (Normal PDF, Scanned OCR, Math/Formulas, Tables, English + Amharic) and renders outputs via the student `MarkdownRenderer` (`Student View` | `Raw`).
  - `PromptSandboxPanel` previews notes with KaTeX fidelity (`Student View` | `Cards` | `JSON`), provides inline editing, duplication, deletion, reordering, live `validateBatch` quality badges, answer masking toggles, and **Save as Draft** persistence into `ai_study_sets`.
- **Safe Rebuild & Snapshot Restore**: Admins can preview AI-rebuilt study sets side-by-side against offline-built sets, apply updates while preserving unchanged item signatures (`stableItemSignature`) and student progress tables, or restore the prior snapshot (`previous_snapshot_json`).
- **Offline Integrity Guard**: Offline-assembled fallback chapters/items carry an explicit **Needs review** notice and award **`0 XP`** until upgraded with AI.

---

## XP Economy, Anti-Cheat & Payout Flow

Defined centrally in [`src/lib/business-rules.ts`](src/lib/business-rules.ts) and enforced strictly on the server:

| Rule / Parameter             | Value                                                | Enforcement                                                                                                                                   |
| :--------------------------- | :--------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| **Welcome Bonus**            | `50 XP`                                              | Credited once on registration                                                                                                                 |
| **Verified Reading**         | `50 XP` per `30 min` block                           | Tracked per day in `reading_state` / `reading_days` with anti-abuse limits                                                                    |
| **Mock Exam Pass Bonus**     | `round(score% / 10) * 5 + 25 XP` (min `60%` to pass) | Pays **only on first pass** of a chapter (`mock_exam_attempts`); requires `>= 60s` elapsed (`+20s` grace); retakes & offline cloze pay `0 XP` |
| **XP → ETB Exchange Rate**   | `10 XP = 1.00 ETB`                                   | Configurable in Admin → Rewards; checked server-side on claim                                                                                 |
| **ETB Withdrawal Limits**    | `50 ETB` min · `5,000 ETB` max                       | Supported across **16 Ethiopian banks & mobile money** (`3–5 business days` SLA)                                                              |
| **USDT (Binance) Reference** | `135 ETB = 1 USDT` (`3–40 USDT`)                     | Verified Binance UID redemption ledger                                                                                                        |

```mermaid
sequenceDiagram
    actor Student
    participant UI as Browser Client
    participant API as TanStack ServerFn
    participant DB as PostgreSQL RLS
    participant Admin as Payment Manager

    Student->>UI: Complete Exam, Reading, or Cloze
    UI->>API: Submit answers or reading heartbeat
    API->>DB: Verify timer at least 60s & rate limits
    alt First Valid Pass or Verified Block
        API->>DB: Insert xp_ledger credit and attempt
        API-->>UI: Return score and xpAwarded
    else Retake, Under 60s, or Cloze Server Check
        API-->>UI: Return server grading with 0 XP
    end
    Student->>UI: Request Bank, Telebirr, or USDT Payout
    UI->>API: requestWithdrawalFn
    API->>DB: Atomic XP deduction and pending withdrawal
    Admin->>API: Approve payout or Reject to refund XP
    API->>DB: Update withdrawal status and audit_logs
```

---

## Database Schema Overview

Study2Earn maintains **66 PostgreSQL tables** across **26 sequential, idempotent migrations** (`001`–`028`, versions `11`–`12` omitted historically) with Row-Level Security enabled across Supabase tables (`010_rls`, `022`, `024`, `027`).

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ AI_STUDY_SETS : owns
    USERS ||--o{ AI_STUDY_JOBS : triggers
    USERS ||--o{ MOCK_EXAM_ATTEMPTS : takes
    USERS ||--o{ XP_LEDGER : earns
    USERS ||--o{ WITHDRAWALS : requests
    USERS ||--o{ ROLE_REQUESTS : submits
    AI_STUDY_SETS ||--o{ AI_STUDY_FLASHCARD_PROGRESS : tracks
    AI_STUDY_SETS ||--o{ AI_STUDY_QUIZ_ATTEMPTS : records
    AI_STUDY_SETS ||--o{ AI_STUDY_MISTAKES : logs
    AI_STUDY_SETS ||--o{ AI_STUDY_CHAT_SESSIONS : stores
    AI_PROMPTS ||--o{ AI_PROMPT_VERSIONS : versions
    AI_PROMPTS ||--o{ AI_PROMPT_TEST_RUNS : tests
    AI_STUDY_JOBS ||--o{ AI_GENERATION_METRICS : logs

    AI_STUDY_JOBS {
        text id PK
        text status "running|queued|done|partial|failed"
        text fallback_reason
        int retry_count
        timestamptz next_retry_at
        timestamptz locked_at
    }
    AI_STUDY_SETS {
        text id PK
        jsonb data_json
        jsonb aplus_notes_json
        jsonb previous_snapshot_json
    }
    AI_PROVIDER_SETTINGS {
        text provider PK
        text key_cipher "AES-256-GCM"
        text model
        boolean enabled
    }
```

<details>
<summary><strong>Recent Migrations (020–028) Highlights</strong></summary>

| Migration | Name                          | Purpose                                                                                                                                           |
| :-------- | :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| `020`     | `supabase_auth`               | Links Supabase Auth UIDs alongside local credentials                                                                                              |
| `021`     | `ad_analytics`                | Daily sponsor ad impression/click aggregation (`sponsor_ad_daily_stats`)                                                                          |
| `022`     | `ai_prompt_management`        | Creates 5 prompt/config/test-run/metrics tables with RLS                                                                                          |
| `023`     | `content_manager_role`        | Adds `content_manager` role constraints                                                                                                           |
| `024`     | `ai_usage_events`             | Persistent per-request provider token & outcome telemetry                                                                                         |
| `025`     | `ai_job_generation`           | Per-chapter generation source attribution on jobs (`ai` / `mixed` / `offline`)                                                                    |
| `026`     | `content_manager_role_repair` | Idempotent check-constraint repair when v23 was occupied on older DBs                                                                             |
| `027`     | `ai_provider_settings`        | Creates RLS-locked encrypted key table `ai_provider_settings`                                                                                     |
| `028`     | `ai_job_fallback_retry`       | Additive queue columns (`fallback_reason`, `retry_count`, `next_retry_at`, `locked_at`, `locked_by`), partial index, and `previous_snapshot_json` |

</details>

---

## Feature Matrix

### For Students

- **MoE Library (`/library`)**: Browse 43 cataloged modules (19 bundled/readable immediately), filter by availability & track, read via PDF/document viewer with reading-time tracking (`30 min = 50 XP`).
- **AI Study Workspace (`/ai-study`)**: Upload PDF/PPTX/DOCX/TXT, paste lecture notes, generate Digital Textbooks (`APlusNotesViewer`), practice 3D SRS flashcards (`FlashcardDeck`), take diagnostic & chapter MCQs, write AI-evaluated rubric essays (`StudySetWrittenTab`), complete server-graded cloze sentences (`StudySetFillBlanksTab`), listen to dialogue audio briefings (`AiPodcastPlayer`), and review misses in the Mistake Notebook.
- **Exams & Past Papers (`/exams`, `/past-exams`)**: Timed Freshman & Exit Exam mock simulations, deterministic paper replay, downloadable papers, and searchable university past-exam archive with moderation submissions.
- **Rewards, Profile & Bilingual UI (`/rewards`, `/profile`, `/leaderboard`)**: Wallet ledger, ETH bank/Telebirr/USDT payout requests, printable achievement certificates (`/certificates`), referral tracking, profile frames/cosmetics, custom themes (Light/Dark + Ethiopian-inspired presets), and Amharic/English toggles.

### For Staff & Administrators (`/admin`)

- **AI Study & Engine Control Center**: Live failover order & latency benchmarks, encrypted API key management, 14-prompt versioning + rollback, prompt test sandbox (`Student View` + inline item CRUD + validator), generation quality dashboard, `Rebuild with AI` preview + `Restore`, and manual queued-job drain trigger.
- **Academic & Content Ops**: Manage courses, books, exam banks, past-exam approvals, CMS blog articles (Tiptap rich editor), categories, tags, and contact inquiries.
- **Economy, Payouts & Security**: Review/approve/reject withdrawal requests, configure XP rates and payout banks, customize homepage hero/promotions/sponsor ads, schedule global themes, inspect RBAC role requests, and review immutable `audit_logs`.

---

## Quick Start (Local Development)

**Requirements:** Node.js `22+` and `npm`.

```bash
git clone https://github.com/fitsumhub/Study2Earn-backup.git
cd Study2Earn-backup
npm install
cp .env.example .env     # optional: runs cleanly out of the box with PGlite
npm run dev
```

Open **http://localhost:3002**.

- **Zero-config local database:** When `DATABASE_URL` / `POSTGRES_URL` is unset, `client.server.ts` boots an embedded Postgres instance (**PGlite**) inside `.data/` automatically. Run **only one** dev server per workspace directory because PGlite acquires a single-process file lock (`.data/pglite.lock`).
- **Development demo accounts:** Set `VITE_ENABLE_DEMO=true` in `.env` during local development to enable seeded dev login helpers (`admin@study2earn.et` and student accounts). Production builds ignore this flag.
- **Enable AI generation:** Set at least one free API key such as `GEMINI_API_KEY` ([Google AI Studio](https://aistudio.google.com/)) in `.env`.

---

## Configuration & Environment Variables

Full reference in [`.env.example`](.env.example) and [`docs/DEPLOY.md`](docs/DEPLOY.md):

| Variable                                                                            | Required In        | Purpose                                                                       |
| :---------------------------------------------------------------------------------- | :----------------- | :---------------------------------------------------------------------------- |
| `POSTGRES_URL` / `DATABASE_URL`                                                     | Production         | PostgreSQL connection string (Supabase / Neon / RDS)                          |
| `APP_SECRET`                                                                        | Production         | Signing/hashing secret (defaults derived from DB URL if omitted on Vercel)    |
| `SITE_URL` / `VITE_SITE_URL`                                                        | Production         | Canonical site URL for SEO metadata & OAuth callbacks                         |
| `CRON_SECRET`                                                                       | Production         | ≥ 16 chars; protects `/api/cron/ai-study-jobs` (fails closed `401` if unset)  |
| `AI_KEYS_SECRET`                                                                    | Production         | ≥ 32 chars AES-256-GCM key encrypting admin-saved keys in Postgres            |
| `GEMINI_API_KEY`                                                                    | AI Features        | Primary free-tier provider (`gemini-3.8-flash` / `gemini-3.5-flash-lite`)     |
| `GROQ_API_KEY`                                                                      | Optional AI        | Secondary failover provider (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`)    |
| `OPENROUTER_API_KEY`                                                                | Optional AI        | Third fallback provider (`openrouter/free`)                                   |
| `AI_PROVIDER_ORDER`                                                                 | Optional           | Priority CSV (default: `gemini,groq,openrouter`)                              |
| `AI_FREE_ONLY`                                                                      | Optional           | Default `true` (free-only enforcement); set `false` only to allow paid tiers  |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Production Uploads | Cloudflare R2 / S3 storage credentials                                        |
| `RESEND_API_KEY`, `MAIL_FROM`                                                       | Email              | Password reset and transactional mail                                         |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                          | Optional Auth      | Direct Google OAuth 2.0 + PKCE login                                          |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`                    | Optional Auth      | Supabase Auth integration & callback verification                             |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`                                       | Bootstrap Only     | Seeds initial administrator (`10+` char password); remove after first sign-in |

> **Security notice:** Never commit `.env`, `.env.local`, or `.admin-api-config.json`. Keep `.vercelignore` intact when deploying with Vercel CLI.

---

## Scripts & Test Matrix

| Category                     | Command                                                                                                            | What It Verifies                                                                        |
| :--------------------------- | :----------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| **Build & Dev**              | `npm run dev` / `npm run build` / `npm run preview`                                                                | Vite + Nitro dev server and production SSR/client bundle                                |
| **Quality**                  | `npx tsc --noEmit` / `npm run lint` / `npm run format`                                                             | TypeScript strict check, ESLint rules, Prettier style                                   |
| **Core Business Rules**      | `npm test`                                                                                                         | Wallet math, XP payouts, exam scoring, streaks, PDF bundling (74 tests)                 |
| **Security & Guards**        | `npm run test:guards` / `npm run test:ai-keys`                                                                     | Server RPC auth/RBAC matrix (198 endpoints) & AES key encryption                        |
| **Auth & OAuth**             | `npm run test:platform-auth` / `npm run test:google-login` / `npm run test:password-change`                        | Sessions, brute-force locks, PKCE OAuth, staff login, migration `026` repair            |
| **AI Study Pipeline**        | `node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-ai-pipeline-quality.mjs`      | 3-provider failover, 50s budget, validator, cloze redaction, PGlite lock & chunk resume |
| **AI Router & Prompts**      | `npm run test:router` / `scripts/test-ai-prompt-management.mjs` / `npm run test:aplus`                             | Free-only routing, 14-prompt lifecycle, 71 A+ extraction & resilience checks            |
| **AI Study UI & Functional** | `scripts/test-math-render.mjs` / `npm run test:ai-study` / `npm run test:ai-full` / `npm run test:offline-quality` | KaTeX/citation formatting, flashcards/SRS, quizzes, offline degradation                 |
| **Exam Banks & Library**     | `scripts/validate-exam-banks.mjs` / `scripts/test-exam-paper.mjs` / `npm run test:library`                         | All 7,100 questions across 142 chapters, deterministic papers, file sniffers            |
| **Platform CMS & Files**     | `npm run test:platform-core` / `test:platform-files` / `test:platform-cms` / `test:money` / `test:themes`          | Migrations, S3/local file serving, CMS publishing, withdrawals, theme contrast          |
| **HTTP E2E Smoke**           | `npm run test:e2e`                                                                                                 | All 20 primary routes return HTTP `200`, valid `sitemap.xml`, `404` handling            |

---

## Project Structure

```text
Study2Earn-backup/
├── src/
│   ├── routes/                 # File-based TanStack pages & HTTP endpoints (/api/cron/ai-study-jobs, S3/upload, OAuth)
│   ├── components/
│   │   ├── admin/              # Admin console, AI Studio (Engine/Prompts/Quality/Sandbox), Integrations, Ads, Withdrawals
│   │   ├── ai-study/           # Digital Textbook Viewer (APlusNotesViewer), MarkdownRenderer, FlashcardDeck, ExamQuiz, StudySkeletons
│   │   ├── home/               # Landing hero, payout simulator card, university trust stats
│   │   ├── theme/              # Theme & appearance preference engine
│   │   └── ui/                 # Radix-based design system primitives
│   ├── lib/
│   │   ├── api/                # Zod-validated TanStack createServerFn RPC endpoints
│   │   ├── aplus/              # Text cleaning (extract.ts), heading analyzer, validator (validate.ts), 3-provider router (aplus.server.ts)
│   │   ├── exam-banks/         # 22 structured course banks (142 chapters / 7,100 MCQs)
│   │   ├── platform/           # Shared RBAC matrix, schemas, i18n translations, SEO metadata
│   │   ├── ai-router.server.ts # Quota blocks, free-only enforcement, Groq/Gemini/OpenRouter routing
│   │   └── business-rules.ts   # Canonical XP, ETB/USDT rates, timing & first-pass rules
│   ├── hooks/                  # Auth, exam progress, mistakes, theme & UI hooks
│   └── server/
│       ├── auth/               # Session cookies, scrypt/bcrypt verification, Google & Supabase auth
│       ├── db/migrations/      # Append-only SQL migrations (001 through 028) + PGlite/pg adapter
│       ├── security/           # Rate limiting, CSRF same-origin enforcement, sanitization
│       ├── services/           # Business logic, queue worker (ai-study-queue.server.ts), usage metrics
│       └── storage/            # Cloudflare R2 S3-compatible & local storage adapters
├── docs/                       # Operational guides (DEPLOY.md, PLATFORM.md) & README screenshots (docs/images/)
├── scripts/                    # Automated unit, DB, AI pipeline, security guard & Chrome E2E verification suites
├── public/                     # Static assets, bundled non-commercial PDFs, bank logos & PWA manifest
├── vercel.json                 # Install/build commands & daily cron safety net
├── vite.config.ts              # Nitro (Vercel fra1, maxDuration 60) + Vite manual chunks
└── .vercelignore               # Excludes secrets, .data, and excluded large/commercial PDFs (< 100 MB Hobby limit)
```

---

## Roles & Permissions (RBAC)

Enforced on every `createServerFn` handler via `requireUser(ctx)` and `requirePerm(ctx, permission)`:

| Role                  | Scope & Capabilities                                                                         |
| :-------------------- | :------------------------------------------------------------------------------------------- |
| **`superadmin`**      | Full platform control, admin creation, role promotions/demotions, audit log review           |
| **`admin`**           | User management, site content, payouts, settings, themes, broadcasts, AI Studio              |
| **`editor`**          | All blog articles, mock exams, taxonomy, comments, reports, and past-paper moderation        |
| **`content_manager`** | Library books, categories, exams, AI Study sets/prompts, site content, articles, past papers |
| **`payment_manager`** | Scoped strictly to withdrawal approvals/rejections, payout bank channels & conversion limits |
| **`author`**          | Creates, edits, and publishes their own blog articles                                        |
| **`contributor`**     | Submits draft articles and past exam papers for editorial moderation                         |
| **`student`**         | Studies library/AI Study materials, submits timed mocks, earns XP, requests withdrawals      |

---

## Deployment (Vercel + Supabase + Cloudflare R2)

The production application runs on **Vercel** (Frankfurt `fra1`, Node `24.x`, `maxDuration: 60`), **Supabase PostgreSQL**, and **Cloudflare R2** (`study2earn-files`).

```bash
# Always let Vercel build in the cloud (avoid --prebuilt from Windows due to native sharp binaries)
vercel deploy          # preview check (isolate Preview POSTGRES_URL from Prod before write testing!)
vercel deploy --prod   # production release
```

1. **Ensure required Vercel Production env vars exist:** `POSTGRES_URL`, `S3_*`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `AI_PROVIDER_ORDER`, `CRON_SECRET` (≥ 16 chars), and `AI_KEYS_SECRET` (≥ 32 chars).
2. **Keep Preview DB isolated:** Ensure `POSTGRES_URL` on `Preview` does not point at the `Production` database before testing writes on preview URLs (first request automatically runs pending migrations).
3. **Configure 5-minute retry cron:** Alongside `vercel.json`'s daily safety net (`0 3 * * *`), set an external cron service to `POST https://study2earn.vercel.app/api/cron/ai-study-jobs` every 5 minutes with header `Authorization: Bearer <CRON_SECRET>` so queued AI Study retries follow the `2m / 5m / 15m / 30m / 60m` backoff schedule.
4. See [docs/DEPLOY.md](docs/DEPLOY.md) for bucket CORS rules, backup workflow, and custom domain configuration.

---

## Security & Integrity

- **Server-First Authorization**: Zero trust in client state — every mutation enforces server session cookies, RBAC permission checks, and strict per-user `user_id` scoping (`test:guards` validates 198 endpoints).
- **HTTP Hardening**: Strict CSP, HSTS, same-origin write checks, and IP/account sign-in rate limiting (`login_attempts`, `rate_limits`).
- **Private-by-Default Uploads & Magic-Byte Validation**: Uploaded documents stay private until approved and validate real file headers/signatures (rejecting renamed executables, SVG scripts, or oversized payloads).
- **Leakage Prevention**: Pre-submission cloze answers are stripped server-side; internal AI tutor prompts and server keys are never sent to student browsers; cron routes fail closed on missing or short `CRON_SECRET`.

> Please report any security vulnerability privately to the repository owner rather than opening a public issue.

---

## Contributing & License

1. Branch from `main` (e.g. `feat/...` or `fix/...`).
2. Add or update unit/integration tests under `scripts/` for any schema, permission, or AI pipeline changes.
3. Verify `npx tsc --noEmit`, `npm test`, relevant `test:*` suites, and `npm run build` before opening a pull request.

**License:** No open-source license file is currently included; all source code and platform rights are reserved unless explicitly granted. Included educational texts remain property of their respective authors and publishers.
