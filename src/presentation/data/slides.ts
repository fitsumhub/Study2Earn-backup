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
  number: string; // "01".."30"
  slug: string;
  title: string;
  shortTitle: string;
  section: SlideSection;
  theme: SlideTheme;
  statusTag?: VerificationStatus;
  keyMessage: string;
  speakerNotes: string;
}

// 30 structured defense & product slides synthesizing the complete BSc Thesis Report
// (Debre Berhan University, Dept. of IT) with the verified January 2027 live codebase.
export const SLIDES_META: readonly SlideMeta[] = [
  {
    index: 0,
    number: "01",
    slug: "cover",
    title: "Study2Earn",
    shortTitle: "Cover",
    section: "Opening",
    theme: "dark",
    keyMessage:
      "A Gamified Exit Exam Preparation Platform for Ethiopian Freshman University Students.",
    speakerNotes:
      "Good morning. We are presenting our final year project from the Department of Information Technology, College of Computing, Debre Berhan University, supervised by Mr. Temesgen W.: 'Study2Earn: A Gamified Exit Exam Preparation Platform for Ethiopian Freshman University Students.' Study2Earn unites structured MoE learning materials, AI study assistance, server-graded timed practice exams, and verified rewards — live at study2earn.vercel.app.",
  },
  {
    index: 1,
    number: "02",
    slug: "vision",
    title: "Background & Research Foundation",
    shortTitle: "Vision",
    section: "Context",
    theme: "light",
    statusTag: "CONTEXT",
    keyMessage:
      "Grounded in Ethiopian ICT4E & ESDP VI priorities and empirical gamification literature.",
    speakerNotes:
      "Ethiopia expanded from 2 public universities in 1991 to over 40 by 2024 (>800,000 students annually), alongside the Ministry of Education's National Exit Exam mandate. To transform fragmented PDF study into sustained engagement, Study2Earn applies empirical findings from Deterding et al. (2011), Hamari et al. (2014 — positive effects across 24 studies), and Deci & Ryan's (2008) Self-Determination Theory.",
  },
  {
    index: 2,
    number: "03",
    slug: "problem",
    title: "Statement of the Problem & Business Rules",
    shortTitle: "Problem",
    section: "Context",
    theme: "dark",
    statusTag: "CONTEXT",
    keyMessage:
      "Seven systemic preparation gaps (§1.2) validated through 22 interviews under MoE rules BR-01–BR-06.",
    speakerNotes:
      "Section 1.2 documents seven interconnected deficiencies (D1–D7): lack of structured resources, no timed practice, steep motivation drop, zero progress analytics, absent tangible incentives, no peer referral growth, and no institutional oversight. These were verified across semi-structured interviews with 15 freshman students (AAU, BDU, DBU), 5 instructors, and 2 registrars under formal policy rules BR-01 through BR-06.",
  },
  {
    index: 3,
    number: "04",
    slug: "objectives",
    title: "General & SMART Specific Objectives",
    shortTitle: "Objectives",
    section: "Context",
    theme: "light",
    keyMessage:
      "Seven measurable engineering deliverables (§1.3) linking study effort, AI tutoring, and oversight.",
    speakerNotes:
      "Our General Objective (§1.3.1) is to build and operate an accessible platform linking structured preparation, automated timed testing, AI-assisted document study, and transparent XP rewards with staff governance. Seven SMART Specific Objectives (§1.3.2) translate that mandate into quantifiable targets across curriculum tracking, exam scoring formulas, withdrawal thresholds, referral ladders, rankings, and RBAC.",
  },
  {
    index: 4,
    number: "05",
    slug: "feasibility",
    title: "Feasibility, Legal Compliance & Academic Budget",
    shortTitle: "Feasibility",
    section: "Context",
    theme: "dark",
    keyMessage:
      "Viable across technical, operational (>60% urban mobile), economic (ETB 35,000 budget), and legal checks (§1.5).",
    speakerNotes:
      "Section 1.5 and Appendix A.3 establish four-pillar feasibility: technically open-source (React 19, TypeScript, Postgres — 0 ETB license cost); operationally browser/PWA-first (>60% estimated urban university smartphone access); economically budgeted at ETB 35,000 for 12-month hosting, domain, data, and binding (though commercial funding for payouts remains unproven); and legally aligned with NBE Directive No. FIS/01/2012, Computer Crime Proclamation No. 958/2016, and academic fair-use principles.",
  },
  {
    index: 5,
    number: "06",
    slug: "scope",
    title: "Scope, Deliverables & Boundaries",
    shortTitle: "Scope",
    section: "Context",
    theme: "light",
    keyMessage:
      "13 implemented system areas balanced honestly against current operational limits (§1.6).",
    speakerNotes:
      "Section 1.6 defines 13 delivered module areas while disclosing current limits honestly: manual bank/Telebirr/USDT transfers without payment API automation yet, 23 of 142 chapter exams live while 119 await expert review, an unauthored IT exit-exam bank planned next, Needs-review AI guardrails, and daily background cron scheduling unless polled externally.",
  },
  {
    index: 6,
    number: "07",
    slug: "related-systems",
    title: "Related Systems & The Curriculum Gap",
    shortTitle: "Related",
    section: "Context",
    theme: "dark",
    keyMessage:
      "Bridging global EdTech interactivity with Ethiopian MoE curriculum and verified rewards.",
    speakerNotes:
      "Chapter 1 benchmarked five systems — Khan Academy, Duolingo, Coursera, Telegram PDF channels, and informal MCQ sheets. Global MOOCs lack MoE syllabus alignment and local rewards; local groups lack timed automated grading, tracking, and audit trails. Study2Earn unifies all four pillars.",
  },
  {
    index: 7,
    number: "08",
    slug: "methodology",
    title: "Methodology, Sprints & Work Plan",
    shortTitle: "Method",
    section: "Context",
    theme: "light",
    keyMessage:
      "OOAD with UML artifacts and an Agile 5-sprint core expanded cleanly into the Jan 2027 rebuild.",
    speakerNotes:
      "Our methodology (§1.4 & Appendix A) paired systematic data collection (syllabus/policy analysis, 22 interviews, competitor benchmarking) with Object-Oriented Analysis and Design (OOAD) and a 5-sprint Agile prototype cycle (Weeks 1–10), followed by June 2026–January 2027 server, Postgres, AI Study, and RBAC iterations.",
  },
  {
    index: 8,
    number: "09",
    slug: "requirements",
    title: "Functional & Non-Functional Requirements",
    shortTitle: "Requirements",
    section: "Context",
    theme: "dark",
    keyMessage: "24 Functional Specifications (FR-01–FR-24) governed by 14 measurable NFR targets.",
    speakerNotes:
      "Chapter 2 defines FR-01 through FR-24 across account auth, track-indexed reading XP, server-graded exams, AI generation, atomic withdrawals, referrals, and 26-section RBAC administration — paired with Table 2.3 performance (<3s load, <1s grading), accessibility, security, and browser compatibility criteria.",
  },
  {
    index: 9,
    number: "10",
    slug: "ooad-domain",
    title: "OOAD Domain Model, CRC & Change Cases",
    shortTitle: "OOAD & CRC",
    section: "Context",
    theme: "light",
    keyMessage:
      "Ten CRC domain abstractions and Change Cases CC-01–CC-10 validated during our Postgres & AI migration.",
    speakerNotes:
      "Sections 2.3–2.5 modeled core domain objects through CRC cards and Change Cases (CC-01 to CC-10). Notably, the highest-likelihood change cases from June 2026 — CC-01 Supabase backend (95%), CC-03 full chapter banks (95%), CC-06 PWA support (30%), and CC-07 Google OAuth (65%) — have already been delivered in January 2027 without rewriting UI components.",
  },
  {
    index: 10,
    number: "11",
    slug: "use-case",
    title: "UML Use Case Diagram",
    shortTitle: "Use Cases",
    section: "Context",
    theme: "dark",
    keyMessage:
      "Figure 2.1 system boundary separating Guest, Student, external services, and RBAC staff.",
    speakerNotes:
      "Following Figure 2.1 of the report, guests browse public content; students inherit guest access and unlock timed exams, reading XP, AI Study with external providers, referrals, and payout requests; Staff Roles and Superadmin govern academics, moderation, payouts, and role assignments.",
  },
  {
    index: 11,
    number: "12",
    slug: "solution",
    title: "Transformation: Informal Habits vs Study2Earn",
    shortTitle: "Before/After",
    section: "Context",
    theme: "light",
    keyMessage:
      "Migrated from decentralized PDFs and localStorage prototyping to PostgreSQL server trust.",
    speakerNotes:
      "Table 2.1 summarizes the architectural transformation across six dimensions: centralized library modules, AI study workspaces, server-graded exams, transparent 10 XP = 1 ETB incentives, RBAC oversight, and free cross-device access.",
  },
  {
    index: 12,
    number: "13",
    slug: "platform-overview",
    title: "Seven Integrated Modules Around One Core",
    shortTitle: "Platform",
    section: "Product",
    theme: "dark",
    keyMessage: "Unified authentication, server RBAC, Postgres RLS, and an append-only XP ledger.",
    speakerNotes:
      "Seven modules share a single authenticated identity and server-verified ledger. Each displays transparent status across live, partial, and manual components.",
  },
  {
    index: 13,
    number: "14",
    slug: "student-experience",
    title: "Student Journey in Five Steps",
    shortTitle: "Journey",
    section: "Product",
    theme: "light",
    statusTag: "PARTIAL",
    keyMessage:
      "Low-friction bilingual onboarding from Google sign-in (+50 XP) to verified payouts.",
    speakerNotes:
      "Students sign in with Email or Google OAuth PKCE (+50 XP welcome credit), study across the library/AI/exams, accumulate server-verified XP, track weak topics, and redeem frames, certificates, or payout requests.",
  },
  {
    index: 14,
    number: "15",
    slug: "ai-study",
    title: "Flagship Feature: AI Study Workspace",
    shortTitle: "AI Study",
    section: "Product",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage:
      "OCR + structured digital textbooks, SRS flashcards, quizzes, and source-checked tutoring.",
    speakerNotes:
      "Supports PDF, PPTX, DOCX, EPUB, TXT, and scanned images via Tesseract.js OCR. Features Paper/Sepia/Night reading modes, KaTeX math rendering, SRS flashcards, server-redacted cloze drills, and streamed tutoring — tagging fallback outputs as 'Needs review' (0 XP).",
  },
  {
    index: 15,
    number: "16",
    slug: "learning-materials",
    title: "Digital Curriculum Library",
    shortTitle: "Library",
    section: "Product",
    theme: "light",
    statusTag: "PARTIAL",
    keyMessage: "43 cataloged titles across 9 categories (32 with bundled PDFs · 19 shown live).",
    speakerNotes:
      "Indexes 43 modules across 9 categories with search, reading tracker, and server-counted +50 XP per 30-minute block. Formal MoE copyright clearance is recommended prior to commercial operation.",
  },
  {
    index: 16,
    number: "17",
    slug: "examination-preparation",
    title: "Server-Graded Mock Examination Engine",
    shortTitle: "Mock Exams",
    section: "Product",
    theme: "dark",
    statusTag: "PARTIAL",
    keyMessage:
      "Six-stage deterministic grading pipeline with answer redaction and mistake notebooks.",
    speakerNotes:
      "The server draws seeded papers without exposing answer keys, stores exam deadlines (+20s grace), autosaves answers on disconnect, enforces ≥60s duration & ≥60% passing score, awards one-time chapter XP, and logs missed questions for review.",
  },
  {
    index: 17,
    number: "18",
    slug: "question-bank",
    title: "7,100-MCQ Curriculum Bank & Past Papers",
    shortTitle: "Question Bank",
    section: "Product",
    theme: "light",
    statusTag: "PARTIAL",
    keyMessage:
      "16 freshman & 6 exit-exam programs verified by script; 23 chapters live, 119 pending review.",
    speakerNotes:
      "Includes 5,100 freshman MCQs across 102 chapters and 2,000 exit-exam MCQs across 40 chapters (50 MCQs/chapter, 0 validation failures). Toggle shows the live Past Exam Center awaiting verified papers, with an IT exit-exam bank queued next.",
  },
  {
    index: 18,
    number: "19",
    slug: "gamification",
    title: "XP Economy & Gamification Mechanics",
    shortTitle: "Gamification",
    section: "Economy",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "Daily reading, first-pass scores (55–75 XP), referral tiers, and immutable ranks.",
    speakerNotes:
      "Balances are computed dynamically as SUM(amount) over xp_ledger. Welcome (+50 XP), reading (+50 XP/30m), first-pass exams (round(score/10)*5 + 25), and 3/5/10 referral tiers incentivize mastery without penalizing redemptions on the leaderboard.",
  },
  {
    index: 19,
    number: "20",
    slug: "rewards-calculator",
    title: "Live Rewards Calculator & Economic Honesty",
    shortTitle: "Economics",
    section: "Economy",
    theme: "light",
    statusTag: "MANUAL",
    keyMessage:
      "Interactive 10 XP = 1 ETB simulator distinguishing live mechanics from future revenue.",
    speakerNotes:
      "Adjusting XP demonstrates live conversion rules (10 XP = 1 ETB, ETB 50–5,000 range, 135 ETB/USDT reference, ETB 10,000 default monthly cap) while transparently noting that automated bank APIs and long-term funding revenue remain pre-commercial.",
  },
  {
    index: 20,
    number: "21",
    slug: "rewards-payouts",
    title: "Manual Payout Ecosystem & Workflow",
    shortTitle: "Payouts",
    section: "Economy",
    theme: "dark",
    statusTag: "MANUAL",
    keyMessage:
      "15 Ethiopian banks, Telebirr, and Binance USDT governed by Pending → Approved → Paid.",
    speakerNotes:
      "Follows Figure 3.7 state rules: atomic XP deduction with idempotency keys creates Pending requests; another staff member verifies budget cap to Approve; manual transfer records an external TX reference for Paid (or Reject triggers a single audited refund).",
  },
  {
    index: 21,
    number: "22",
    slug: "admin-dashboard",
    title: "26-Section RBAC Administration Console",
    shortTitle: "Admin RBAC",
    section: "Platform",
    theme: "light",
    statusTag: "LIVE",
    keyMessage:
      "8 roles and 21 permissions enforced server-side across 5 console groups & 34 themes.",
    speakerNotes:
      "Interactive role selector shows real section permissions across Core, Academics, Economy, Theme Studio (34 themes), and System Integrity. Contributors and Students are blocked server-side.",
  },
  {
    index: 22,
    number: "23",
    slug: "system-architecture",
    title: "4-Layer Architecture & Deployment Topology",
    shortTitle: "Architecture",
    section: "Engineering",
    theme: "dark",
    keyMessage:
      "Browser PWA → Vercel edge (fra1) → Supabase Postgres 17 / Cloudflare R2 → External APIs.",
    speakerNotes:
      "Clean layer boundaries keep SQL credentials, Cloudflare R2 secrets, and encrypted AI keys completely off client browsers while executing TanStack Start SSR functions on Vercel fra1.",
  },
  {
    index: 23,
    number: "24",
    slug: "technology-stack",
    title: "Full-Stack TypeScript & Coding Standards",
    shortTitle: "Tech Stack",
    section: "Engineering",
    theme: "light",
    statusTag: "LIVE",
    keyMessage:
      "Zero paid license dependencies, strict TypeScript 5.8, and 97 automated repo checks.",
    speakerNotes:
      "Summarizes Section 4.1 & 4.2 engineering stack and maintainability rules: strict TypeScript mode, kebab/Pascal conventions, Zod 4 boundary validation, PGlite SQL test parity, and zero license fee burden.",
  },
  {
    index: 24,
    number: "25",
    slug: "ai-architecture",
    title: "Free-First AI Failover & Job Queue",
    shortTitle: "AI Pipeline",
    section: "Engineering",
    theme: "dark",
    statusTag: "LIVE",
    keyMessage: "7 ordered providers, batch quality validation, and SKIP LOCKED backoff retries.",
    speakerNotes:
      "Ingests documents, filters OCR noise, routes chunks across free providers first, validates output quality per item, and retries failed jobs at 2m–60m backoff via atomic Postgres locks (daily built-in cron caveats noted).",
  },
  {
    index: 25,
    number: "26",
    slug: "database-infrastructure",
    title: "Relational Database Schema & Foreign Keys",
    shortTitle: "Database",
    section: "Engineering",
    theme: "light",
    statusTag: "LIVE",
    keyMessage:
      "70 PostgreSQL tables across 33 migrations with Migration 010 RLS and immutable ledgers.",
    speakerNotes:
      "Every domain entity uses typed UUIDs, foreign-key integrity (e.g., courses → departments, exams → courses, withdrawals → users), RLS isolation, and ledger-derived balances.",
  },
  {
    index: 26,
    number: "27",
    slug: "security-reliability",
    title: "Defense-in-Depth Security & Access Matrix",
    shortTitle: "Security",
    section: "Engineering",
    theme: "dark",
    statusTag: "PARTIAL",
    keyMessage: "Server RBAC across 302 functions, AES-256-GCM vault & route matrix (§3.7).",
    speakerNotes:
      "Combines HttpOnly cookies, Google PKCE, AES-256-GCM encrypted AI vault, atomic withdrawal locks, and honest separation between real server enforcement and browser anti-cheat deterrents. Unmerged hardening branch queued for review.",
  },
  {
    index: 27,
    number: "28",
    slug: "testing-evaluation",
    title: "Verification Baselines & Evaluation Plan",
    shortTitle: "Testing",
    section: "Engineering",
    theme: "light",
    keyMessage:
      "39/42 report suites (20/21 CI) pass; historical 66/66 prototype baseline noted transparently.",
    speakerNotes:
      "Reports exact current test metrics without conflating June 2026 manual prototype cases (66/66) with the rewritten PostgreSQL build (39/42 report / 20/21 CI), alongside our 3-step live validation roadmap.",
  },
  {
    index: 28,
    number: "29",
    slug: "challenges-future",
    title: "Lessons, Significance & Recommendations",
    shortTitle: "Strategy",
    section: "Strategy",
    theme: "dark",
    keyMessage:
      "Three architectural lessons (§6.1) and actionable roadmap for MoE, Universities, & Devs (§1.7, §6.2).",
    speakerNotes:
      "Synthesizes technical lessons from rebuilding trust on Postgres with stakeholder significance (§1.7) and formal thesis recommendations (§6.2) for the Ministry of Education, university leadership, and future engineers.",
  },
  {
    index: 29,
    number: "30",
    slug: "closing",
    title: "Conclusion, Contributions & Thank You",
    shortTitle: "Closing",
    section: "Closing",
    theme: "dark",
    keyMessage: "Learn Smarter. Progress Further. Unlock Opportunities.",
    speakerNotes:
      "Concludes with verified project deliverables, individual team contributions (Fitsum Enunu, Zinabu Tafese, Eshetu Abebaw under Mr. Temesgen W. at Debre Berhan University), live links, and Q&A readiness.",
  },
] as const;

export const TOTAL_SLIDES = SLIDES_META.length;
