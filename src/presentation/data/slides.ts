export type SlideSection =
  | "Opening"
  | "Context"
  | "Product"
  | "Economy"
  | "Platform"
  | "Engineering"
  | "Strategy"
  | "Closing";

export type SlideTheme = "dark" | "light";

export type VerificationStatus = "LIVE" | "PARTIAL" | "MANUAL" | "PLANNED" | "CONTEXT" | "PROPOSED";

export interface SlideMeta {
  index: number; // 0-based
  number: string; // "01".."25"
  slug: string;
  title: string;
  shortTitle: string;
  section: SlideSection;
  theme: SlideTheme;
  statusTag?: VerificationStatus;
  keyMessage: string;
  speakerNotes: string;
}

export const SLIDES_META: readonly SlideMeta[] = [
  {
    index: 0,
    number: "01",
    slug: "cover",
    title: "Study2Earn",
    shortTitle: "Cover",
    section: "Opening",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "AI-Powered Learning. Gamified Progress. Real Opportunities.",
    speakerNotes:
      "Welcome the audience to Study2Earn — a Final Year Project from Debre Berhan University (College of Computing, Department of IT), revised January 2027 to reflect the live server-backed platform at study2earn.vercel.app. Emphasize that throughout this deck, implemented features are clearly separated from manual workflows, partial rollouts, and planned future capabilities.",
  },
  {
    index: 1,
    number: "02",
    slug: "vision",
    title: "The Vision",
    shortTitle: "Vision",
    section: "Context",
    theme: "light",
    statusTag: "LIVE",
    keyMessage:
      "Turn exam preparation from passive PDF reading into measurable, rewarding mastery.",
    speakerNotes:
      "Study2Earn combines four pillars for Ethiopian university students: AI-assisted document studying, structured national exit-exam preparation, evidence-backed gamification (XP, streaks, leaderboards), and transparent reward incentives. Note that the platform targets both freshman common-course students and graduating exit-exam candidates.",
  },
  {
    index: 2,
    number: "03",
    slug: "problem",
    title: "The Problem",
    shortTitle: "Problem",
    section: "Context",
    theme: "dark",
    statusTag: "CONTEXT",
    keyMessage: "High-stakes national exams meet fragmented, unrewarded preparation.",
    speakerNotes:
      "Distinguish cited context from project observations. Cited in the January 2027 report: MoE introduced the national Exit Exam in 2023 (50% pass mark, twice yearly); Addis Fortune (Jul 2023) reported over half of final-year undergraduates failed early sittings. Project observations from student/instructor interviews highlight fragmented Telegram PDFs, no timed MCQ simulation, limited progress tracking, low sustained motivation, and zero administrative visibility.",
  },
  {
    index: 3,
    number: "04",
    slug: "solution",
    title: "The Solution",
    shortTitle: "Solution",
    section: "Context",
    theme: "light",
    statusTag: "LIVE",
    keyMessage: "One server-backed workspace replacing ad-hoc study tools.",
    speakerNotes:
      "Walk through the Before vs After shift. Unlike the June 2026 browser-only localStorage prototype, the January 2027 system runs on React 19 + TanStack Start + Supabase PostgreSQL + Cloudflare R2. Scores, reading time, XP ledger balances, and staff approvals are enforced on the server.",
  },
  {
    index: 4,
    number: "05",
    slug: "platform-overview",
    title: "Platform Overview",
    shortTitle: "Overview",
    section: "Product",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "Seven integrated modules unified around one student identity and XP ledger.",
    speakerNotes:
      "Point out each module's live status badge. Library (19 of 43 books bundled online), AI Study (live preview & server-backed sets when AI keys are configured), Mock & Exit Exams (22 courses / 142 chapters authored; 23 open in the Jan 2027 report snapshot), XP & Achievements (live), Rewards & Withdrawals (manual staff transfer), Student Dashboard (live, auth-gated), and Admin Console (26 RBAC sections, auth-gated).",
  },
  {
    index: 5,
    number: "06",
    slug: "student-experience",
    title: "Student Experience",
    shortTitle: "Journey",
    section: "Product",
    theme: "light",
    statusTag: "LIVE",
    keyMessage: "Eight clear steps from discovery to verified rewards.",
    speakerNotes:
      "Walk through the student flow end to end: open the web app or installable PWA (English & Amharic), register with email or Google OAuth to earn the 50 XP welcome bonus, enter the dashboard, choose Library / AI Study / Exams, study & practice, earn server-verified XP, track mistakes & rank, and redeem eligible rewards or submit a withdrawal request (ETB 50 minimum).",
  },
  {
    index: 6,
    number: "07",
    slug: "ai-study",
    title: "AI Study Workspace",
    shortTitle: "AI Study",
    section: "Product",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage:
      "Upload any lecture deck or PDF. Study with structured notes, cards, quizzes, and a tutor.",
    speakerNotes:
      "This is a flagship product slide using genuine Study2Earn screenshots. Switch between the Digital Textbook reader (docs/images/ai-study-textbook.png) and the live upload workspace (study2earn.vercel.app/ai-study). Highlight client-side PDF/PPTX/DOCX/EPUB extraction, Tesseract OCR for scanned pages, KaTeX math, Reading modes (Auto/Paper/Sepia/Night), SRS flashcards, cloze tests, written rubrics, podcast audio briefings, and explicit 'Needs review / 0 XP' marking for offline fallbacks.",
  },
  {
    index: 7,
    number: "08",
    slug: "learning-materials",
    title: "Smart Learning Materials",
    shortTitle: "Library",
    section: "Product",
    theme: "light",
    statusTag: "PARTIAL",
    keyMessage: "43 cataloged course modules across 9 tracks — 19 readable online out of the box.",
    speakerNotes:
      "Be transparent about library coverage: 43 textbooks/modules are cataloged across 9 tracks in mock-data.ts, while 19 have bundled PDFs available directly in the public build (commercial volumes are excluded via .vercelignore). Server-counted reading time awards 50 XP per 30-minute block within daily limits. Legal note from the report: written permission from MoE should be secured before commercial rollout.",
  },
  {
    index: 8,
    number: "09",
    slug: "examination-preparation",
    title: "Examination Preparation",
    shortTitle: "Mock Exams",
    section: "Product",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "Timed, deterministic, server-graded assessments built to simulate real exams.",
    speakerNotes:
      "Highlight the real screenshot from the Mock Exam Arena. Walk through the 6-stage exam lifecycle: server draws a seeded paper without answer keys, records the deadline, autosaves answers continuously, grades server-side (60% pass mark, 60s minimum duration, +20s grace window), awards first-pass XP once per chapter, and feeds missed questions into the Mistake Notebook. Browser tab-switch deterrence supplements server timing checks.",
  },
  {
    index: 9,
    number: "10",
    slug: "question-bank",
    title: "Academic Content & Question Bank",
    shortTitle: "Question Bank",
    section: "Product",
    theme: "light",
    statusTag: "PARTIAL",
    keyMessage:
      "7,100 curated MCQs validated across 22 courses and 142 chapters — 0 structural errors.",
    speakerNotes:
      "Ran scripts/validate-exam-banks.mjs live in this repository: 7,100 MCQs (5,100 across 16 Freshman courses + 2,000 across 6 Exit Exam programs), exactly 50 questions per chapter, balanced A/B/C/D answers, and 0 failures. Honest caveat from the Jan 2027 report: only 23 of 142 chapter exams were published live at that snapshot pending subject-expert review, there is no IT exit exam bank yet, and the Past Exam Center currently shows 0 published papers (toggle screenshot to verify).",
  },
  {
    index: 10,
    number: "11",
    slug: "gamification",
    title: "Gamification & XP System",
    shortTitle: "Gamification",
    section: "Economy",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage:
      "Consistent academic effort translates directly into visible XP, milestones, and rank.",
    speakerNotes:
      "Every rule quoted here comes directly from src/lib/business-rules.ts and src/lib/referral-data.ts. Welcome: 50 XP. Reading: 50 XP / 30-min block. Exam first pass (≥60%): round(score/10)×5 + 25 XP (55–75 XP range). Referrals: +50 XP friend bonus, +50 XP on signup, +100 XP on completion, plus milestones at 3 (+150), 5 (+300), and 10 (+750). Spending XP never lowers leaderboard rank. Includes 6 certificate templates and 10 profile frames.",
  },
  {
    index: 11,
    number: "12",
    slug: "rewards-earning",
    title: "Rewards & Earning Opportunities",
    shortTitle: "Rewards",
    section: "Economy",
    theme: "light",
    statusTag: "PARTIAL",
    keyMessage:
      "Transparent XP-to-Birr conversion with strict server caps and honest sustainability limits.",
    speakerNotes:
      "Use the interactive calculator to demonstrate the exact default conversion rules from business-rules.ts: 10 XP = 1 ETB, 135 ETB = 1 USDT reference, ETB 50–5,000 (or 3–40 USDT) withdrawal window, ETB 10,000 default monthly payout budget cap. Emphasize that reward sustainability has NOT yet been commercially proven — the project currently relies on free hosting tiers and a funded budget cap.",
  },
  {
    index: 12,
    number: "13",
    slug: "payments",
    title: "Withdrawals & Payment Ecosystem",
    shortTitle: "Payments",
    section: "Economy",
    theme: "dark",
    statusTag: "MANUAL",
    keyMessage:
      "15 Ethiopian banks, Telebirr, and Binance USDT — reviewed and paid manually today.",
    speakerNotes:
      "CRITICAL accuracy distinction: src/lib/ethiopian-banks.ts defines 16 payout institutions (15 licensed Ethiopian banks + Ethio Telecom Telebirr) plus Binance USDT. However, there is NO automated payment gateway integration yet. Withdrawals follow a server-guarded 4-stage workflow (Pending → Approved → Paid with reference, or Rejected with atomic single XP refund). Staff transfer the actual money externally and mark Paid in /admin.",
  },
  {
    index: 13,
    number: "14",
    slug: "admin-dashboard",
    title: "Administration Dashboard",
    shortTitle: "Admin Console",
    section: "Platform",
    theme: "light",
    statusTag: "LIVE",
    keyMessage:
      "26 RBAC-protected sections governing academics, payouts, AI controls, and security.",
    speakerNotes:
      "Interactive role explorer reads directly from ROLE_PERMISSIONS and SECTION_PERMISSIONS in src/lib/platform/. Six of eight roles access /admin (student and contributor cannot). payment_manager is strictly isolated to Withdrawals only; content_manager accesses Academics & Content only; only superadmin can toggle RBAC switches or promote admins. Transparent note: /admin requires staff authentication, so this slide uses a live permission blueprint rather than fabricating a private screenshot.",
  },
  {
    index: 14,
    number: "15",
    slug: "technology-stack",
    title: "Technology Stack",
    shortTitle: "Tech Stack",
    section: "Engineering",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage:
      "Modern, type-safe full-stack TypeScript chosen for reliability and zero-license-cost velocity.",
    speakerNotes:
      "Every library and version shown here is confirmed in package.json: React 19.2, TanStack Start ~1.168 / Router 1.170 / Query 5.83, TypeScript 5.8, Tailwind CSS 4.2, Vite 7.3, Nitro 3 beta, Radix UI + shadcn/ui, Zod 4.6, Supabase PostgreSQL 17 + PGlite 0.6, Cloudflare R2 (aws4fetch), Recharts 2.15, KaTeX 0.19, Tiptap 3.35, react-pdf 10.4, Tesseract.js 7.0.",
  },
  {
    index: 15,
    number: "16",
    slug: "system-architecture",
    title: "System Architecture",
    shortTitle: "Architecture",
    section: "Engineering",
    theme: "light",
    statusTag: "LIVE",
    keyMessage: "Four decoupled layers keeping secrets, grading, and money strictly server-side.",
    speakerNotes:
      "Layer 1: Browser/PWA (React 19, client extractors + OCR, service worker). Layer 2: Vercel fra1 Frankfurt SSR & RPC functions (vite.config.ts configures maxDuration: 300s — note README still cites an older 60s figure). Layer 3: Supabase PostgreSQL 17 (eu-central-1) + Supabase Auth + Cloudflare R2 private S3 bucket. Layer 4: External services (Gemini/Groq/OpenRouter, Google OAuth, Resend). Cloudflare Workers exists for staging only.",
  },
  {
    index: 16,
    number: "17",
    slug: "ai-architecture",
    title: "AI Architecture & Workflow",
    shortTitle: "AI Pipeline",
    section: "Engineering",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage:
      "Free-first multi-provider failover with quality validation and background job retries.",
    speakerNotes:
      "Follow a document from upload to study set: browser extraction + OCR → cleanExtractedText → semantic chunking → AI router (default free-only chain: Google Gemini → Groq → OpenRouter; OpenAI/Anthropic/DeepSeek/Custom supported when AI_FREE_ONLY=false) → validateBatch catches circular definitions, leaked answers, or cut-offs and retries only rejected items (max 2) → exhausted jobs queue in ai_study_jobs using FOR UPDATE SKIP LOCKED with 2/5/15/30/60 min backoff. Note vercel.json runs a daily safety cron (0 3 * * *); 5-minute retries need an external cron caller.",
  },
  {
    index: 17,
    number: "18",
    slug: "database-infrastructure",
    title: "Database & Infrastructure",
    shortTitle: "Database",
    section: "Engineering",
    theme: "light",
    statusTag: "LIVE",
    keyMessage:
      "70 PostgreSQL tables across 33 append-only migrations with RLS and ledger immutability.",
    speakerNotes:
      "Transparent discrepancy callout: inspecting src/server/db/migrations/ directly shows 70 distinct CREATE TABLE statements across 33 migration files (001–035, with 011–012 omitted). The Jan 2027 report cites 77 tables and README cites 66 tables / 26 migrations from an earlier snapshot. Highlight that XP balances are never overwritten integers — they are computed as SUM(amount) from immutable xp_ledger rows, and local dev/tests run the exact same SQL schema in embedded PGlite.",
  },
  {
    index: 18,
    number: "19",
    slug: "security-reliability",
    title: "Security & Reliability",
    shortTitle: "Security",
    section: "Engineering",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "Defense in depth: zero trust in browser state for auth, exams, AI keys, or money.",
    speakerNotes:
      "Cover verified controls: server-checked RBAC on every mutation, HttpOnly HMAC session cookies + Google PKCE + brute-force throttling, AES-256-GCM encryption for admin-saved AI keys, UNIQUE ledger constraints + idempotency keys + no self-approval for payouts/roles, cloze answer redaction + magic-byte file inspection, constant-time CRON_SECRET auth. Honestly separate server-enforced rules from browser-side anti-cheat deterrents (tab-switch/clipboard warnings can be bypassed client-side), and note the unmerged security hardening branch cited in the report.",
  },
  {
    index: 19,
    number: "20",
    slug: "business-model",
    title: "Business Model",
    shortTitle: "Business Model",
    section: "Strategy",
    theme: "light",
    statusTag: "PROPOSED",
    keyMessage:
      "Free for students today — monetization pathways are architected, not yet revenue-generating.",
    speakerNotes:
      "Zero fabricated revenue or financial projections. Today Study2Earn is free to use and runs on free-tier infrastructure (note: Vercel Hobby limits commercial use; Supabase free lacks automated backups). Sponsor ad & Google AdSense management exists in /admin, but no ad seller is authorized yet. Proposed future models include institutional/university licensing, co-sponsored XP reward pools, and optional premium features — all pending commercial validation.",
  },
  {
    index: 20,
    number: "21",
    slug: "market-audience",
    title: "Target Audience & Market Opportunity",
    shortTitle: "Audience",
    section: "Strategy",
    theme: "dark",
    statusTag: "CONTEXT",
    keyMessage:
      "Built for Ethiopian higher education — starting with freshmen and exit-exam candidates.",
    speakerNotes:
      "Qualitative segmentation across 4 groups: Freshman students (16 common/stream courses), Final-year Exit Exam candidates (6 programs live in banks, expanding), Universities & academic advisors (cohort monitoring & orientation), and EdTech/institutional sponsors. Cited Ethiopian higher-ed context from the Jan 2027 report: 40+ public universities by 2024 (up from 2 in 1991), >800,000 annual enrollment, and >60% estimated urban university smartphone adoption. No Study2Earn user adoption numbers are claimed.",
  },
  {
    index: 21,
    number: "22",
    slug: "roadmap",
    title: "Development Roadmap",
    shortTitle: "Roadmap",
    section: "Strategy",
    theme: "light",
    statusTag: "PLANNED",
    keyMessage:
      "Clear progression from June 2026 prototype to production platform and future expansion.",
    speakerNotes:
      "Split into four honest lanes: Completed (June 2026 prototype → Jan 2027 server-backed release with Postgres, R2, AI Study, 7,100 MCQs, 26-section admin), In Progress (resolving 3 test failures, security hardening branch review, publishing remaining 119 chapter exams), Planned (automated payment provider integration, IT Exit Exam bank, paid commercial hosting with backups, 5-min AI cron, formal legal/MoE review), Long-Term Vision (Afan Oromo & native-reviewed Amharic, native mobile apps, university LMS integration).",
  },
  {
    index: 22,
    number: "23",
    slug: "challenges-lessons",
    title: "Challenges & Engineering Lessons",
    shortTitle: "Lessons",
    section: "Strategy",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "Real engineering lessons learned moving an academic prototype to the live web.",
    speakerNotes:
      "Six documented lessons: (1) Replacing localStorage with Postgres changed what incentives can be trusted. (2) Free-tier AI quotas fail frequently, forcing multi-provider failover and Postgres job queues. (3) Honest testing caught 3 failing suites (outdated frame name, 12→22 shield expansion, comment link policy) rather than hiding them. (4) Manual payouts keep launch safe, though sustainable funding remains unproven. (5) Free hosting tiers block backups and commercial use. (6) Client-side anti-cheat is only a deterrent; server timing/grading does the real enforcement.",
  },
  {
    index: 23,
    number: "24",
    slug: "future-vision",
    title: "Future Vision",
    shortTitle: "Future",
    section: "Closing",
    theme: "light",
    statusTag: "PLANNED",
    keyMessage:
      "Six long-term opportunities — clearly marked as future possibilities, not live features.",
    speakerNotes:
      "Frame every item explicitly as a future possibility: personalized AI weak-area study plans, full national exit-exam coverage (starting with Information Technology), automated Telebirr/bank payout rails, Afan Oromo localization + native iOS/Android apps, Ministry of Education & university co-sponsorship agreements, and real-time streaming leaderboards with comprehension-verified reading checks.",
  },
  {
    index: 24,
    number: "25",
    slug: "closing",
    title: "Thank You — Study2Earn",
    shortTitle: "Closing",
    section: "Closing",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "Learn Smarter. Progress Further. Unlock Opportunities.",
    speakerNotes:
      "Close strong and invite questions, live demo walkthroughs, or academic/investor feedback. Share the verified links: https://study2earn.vercel.app/ and https://github.com/fitsumhub/Study2Earn-backup. Credit the Debre Berhan University project team: Fitsum Enunu (Lead & Frontend), Zinabu Tafese (UI/UX & QA), Eshetu Abebaw (Backend & Database), supervised by Mr. Temesgen W.",
  },
] as const;

export const TOTAL_SLIDES = SLIDES_META.length;
