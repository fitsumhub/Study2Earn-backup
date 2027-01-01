import { AI_PROVIDERS_META, FREE_AI_PROVIDER_IDS } from "@/lib/ai-providers";
import { RULES, examPassXp } from "@/lib/business-rules";
import { ethiopianBanks } from "@/lib/ethiopian-banks";
import { CONSOLE_ROLES, SECTION_PERMISSIONS } from "@/lib/platform/admin-access";
import { ROLE_LABELS, ROLE_PERMISSIONS } from "@/lib/platform/constants";
import {
  REFERRAL_COMPLETE_XP,
  REFERRAL_FRIEND_BONUS,
  referralTiers,
} from "@/lib/referral-data";

export { SECTION_PERMISSIONS };

export const PROJECT_LINKS = {
  live: "https://study2earn.vercel.app/",
  github: "https://github.com/fitsumhub/Study2Earn-backup"
};

export const PROJECT_TEAM = [
  { name: "Fitsum Enunu", role: "Project Lead & Frontend Architecture" },
  { name: "Zinabu Tafese", role: "UI/UX Design & Testing" },
  { name: "Eshetu Abebaw", role: "Backend Architecture & Database Design" }
];

export const PROJECT_META = {
  university: "Debre Berhan University",
  college: "College of Computing · Department of Information Technology",
  advisor: "Mr. Temesgen W.",
  edition: "Revised Edition · January 2027",
  originalYear: "Academic Year 2025/2026"
};

export const QUESTION_BANK_COURSES = [
  { name: "Gen. Physics", group: "Freshman", sub: "Natural Sci", chapters: 10, questions: 500 },
  { name: "Gen. Biology", group: "Freshman", sub: "Natural Sci", chapters: 10, questions: 500 },
  { name: "Math (Natural)", group: "Freshman", sub: "Natural Sci", chapters: 8, questions: 400 },
  { name: "Psychology", group: "Freshman", sub: "Social Sci", chapters: 8, questions: 400 },
  { name: "Emerging Tech", group: "Freshman", sub: "Common", chapters: 6, questions: 300 },
  { name: "Math (Social)", group: "Freshman", sub: "Social Sci", chapters: 6, questions: 300 },
  { name: "Moral & Civics", group: "Freshman", sub: "Social Sci", chapters: 6, questions: 300 },
  { name: "Economics", group: "Freshman", sub: "Social Sci", chapters: 6, questions: 300 },
  { name: "Geography", group: "Freshman", sub: "Social Sci", chapters: 6, questions: 300 },
  { name: "Entrepreneurship", group: "Freshman", sub: "Common", chapters: 6, questions: 300 },
  { name: "Anthropology", group: "Freshman", sub: "Social Sci", chapters: 6, questions: 300 },
  { name: "English I", group: "Freshman", sub: "Common", chapters: 5, questions: 250 },
  { name: "English II", group: "Freshman", sub: "Common", chapters: 5, questions: 250 },
  { name: "Physical Fitness", group: "Freshman", sub: "Common", chapters: 5, questions: 250 },
  { name: "Global Affairs", group: "Freshman", sub: "Social Sci", chapters: 5, questions: 250 },
  { name: "Inclusiveness", group: "Freshman", sub: "Common", chapters: 4, questions: 200 },
  { name: "Computer Sci.", group: "Exit Exam", sub: "Computing", chapters: 8, questions: 400 },
  { name: "Software Eng.", group: "Exit Exam", sub: "Computing", chapters: 7, questions: 350 },
  { name: "Law", group: "Exit Exam", sub: "Law", chapters: 7, questions: 350 },
  { name: "Accounting", group: "Exit Exam", sub: "Business", chapters: 6, questions: 300 },
  { name: "Management", group: "Exit Exam", sub: "Business", chapters: 6, questions: 300 },
  { name: "Nursing", group: "Exit Exam", sub: "Health", chapters: 6, questions: 300 }
];

export const QUESTION_BANK_SUMMARY = {
  freshmanCourses: 16,
  freshmanChapters: 102,
  exitCourses: 6,
  exitChapters: 40,
  totalChapters: 142,
  totalQuestions: 7100,
  openInJan2027Snapshot: 23
};

export const LIBRARY_TRACKS = [
  { track: "Common", total: 13 },
  { track: "Business", total: 8 },
  { track: "Natural Sci", total: 6 },
  { track: "Social Sci", total: 6 },
  { track: "Fiction", total: 4 },
  { track: "Engineering", total: 2 },
  { track: "Poetry", total: 2 },
  { track: "Medicine", total: 1 },
  { track: "Technology", total: 1 }
];

export const LIBRARY_SUMMARY = {
  cataloged: 43,
  bundledOnline: 19
};

export const ECONOMY_RULES = {
  xpPerEtb: RULES.xpPerEtb,
  etbPerUsdt: RULES.etbPerUsdt,
  minEtb: RULES.minWithdrawalEtb,
  maxEtb: RULES.maxWithdrawalEtb,
  minUsdt: RULES.minWithdrawalUsdt,
  maxUsdt: RULES.maxWithdrawalUsdt,
  monthlyCapEtb: RULES.monthlyPayoutBudgetEtb,
  welcomeXp: RULES.welcomeXp,
  readingXp: RULES.readingXpPerBlock,
  readingMinutes: RULES.readingBlockMinutes,
  payoutSla: RULES.payoutTime,
  referralCompleteXp: REFERRAL_COMPLETE_XP,
  referralFriendBonus: REFERRAL_FRIEND_BONUS,
  referralTiers,
  certificateCount: 6,
  frameCount: 10,
  seededUniversities: 45
};

export const EXAM_XP_CURVE = [60, 70, 80, 90, 100].map((score) => ({
  score: `${score}%`,
  xp: examPassXp(score),
  etb: Number((examPassXp(score) / RULES.xpPerEtb).toFixed(1))
}));

export const SUPPORTED_PAYOUT_CHANNELS = ethiopianBanks;

export const AI_PROVIDER_LIST = Object.values(AI_PROVIDERS_META).map((p) => ({
  id: p.id,
  label: p.label,
  defaultModel: p.defaultModel || "OpenAI-compatible endpoint",
  freeByDefault: (FREE_AI_PROVIDER_IDS as readonly string[]).includes(p.id),
  rpm: p.rpm
}));

export const ADMIN_SECTION_GROUPS = [
  {
    group: "Core",
    sections: [
      { id: "overview", label: "Overview" },
      { id: "students", label: "Students" },
      { id: "broadcasts", label: "Broadcasts" },
      { id: "analytics", label: "Analytics" }
    ]
  },
  {
    group: "Academics & Content",
    sections: [
      { id: "content", label: "Content Library" },
      { id: "categories", label: "Categories" },
      { id: "exams", label: "Mock Exams" },
      { id: "exitExams", label: "Exit Exams" },
      { id: "aiStudy", label: "AI Study Engine" },
      { id: "siteContent", label: "Site Content" },
      { id: "blog", label: "Blog & Articles" },
      { id: "pastExams", label: "Past Papers" }
    ]
  },
  {
    group: "Economy & Growth",
    sections: [
      { id: "rewards", label: "Rewards" },
      { id: "leaderboard", label: "Leaderboard" },
      { id: "withdrawals", label: "Withdrawals" },
      { id: "referrals", label: "Referrals" },
      { id: "certificates", label: "Certificates" },
      { id: "frames", label: "Profile Frames" },
      { id: "ads", label: "Sponsors & Ads" },
      { id: "inquiries", label: "Inquiries" }
    ]
  },
  {
    group: "Appearance",
    sections: [{ id: "appearance", label: "Theme Studio (34)" }]
  },
  {
    group: "System & Integrity",
    sections: [
      { id: "integrations", label: "Integrations" },
      { id: "roles", label: "Roles & Access" },
      { id: "moderation", label: "Anti-Cheat (22)" },
      { id: "settings", label: "Platform Settings" },
      { id: "tests", label: "System Tests" }
    ]
  }
];

export const RBAC_ROLES_INFO = CONSOLE_ROLES.map((role) => ({
  role,
  label: ROLE_LABELS[role].en,
  permCount: ROLE_PERMISSIONS[role].length
}));

export const TECH_STACK_LAYERS = [
  {
    title: "Frontend & UI",
    accent: "#155EEF",
    items: [
      { name: "React", version: "19.2", note: "UI & lazy study modules" },
      { name: "TypeScript", version: "5.8", note: "Strict end-to-end types" },
      { name: "Tailwind CSS", version: "4.2", note: "Design system & 34 themes" },
      { name: "Radix / shadcn/ui", version: "Current", note: "Accessible primitives" },
      { name: "Recharts + KaTeX", version: "2.15 / 0.19", note: "Charts & math formulas" },
      { name: "Tiptap + react-pdf", version: "3.35 / 10.4", note: "Editor & inline PDF reader" }
    ]
  },
  {
    title: "Runtime & API",
    accent: "#3B82F6",
    items: [
      { name: "TanStack Start", version: "1.168", note: "SSR & typed server fns" },
      { name: "TanStack Router", version: "1.170", note: "File-based type-safe routes" },
      { name: "TanStack Query", version: "5.83", note: "Client caching & sync" },
      { name: "Vite + Nitro", version: "7.3 / 3 beta", note: "Build & Vercel fra1 runtime" },
      { name: "Zod", version: "4.6", note: "Server input validation" },
      { name: "Node.js", version: "22+", note: "Runtime & test scripts" }
    ]
  },
  {
    title: "Data & Storage",
    accent: "#FF8A00",
    items: [
      { name: "Supabase Postgres", version: "17", note: "70 tables · RLS enabled" },
      { name: "PGlite", version: "0.6", note: "Local & in-memory test DB" },
      { name: "Cloudflare R2", version: "S3 API", note: "Private uploads (aws4fetch)" },
      { name: "Supabase Auth", version: "2.121", note: "Accounts & OAuth bridge" },
      { name: "Google OAuth 2.0", version: "PKCE", note: "One-click student sign-in" },
      { name: "Resend", version: "API", note: "Reset & notice emails" }
    ]
  },
  {
    title: "AI & Tooling",
    accent: "#F59E0B",
    items: [
      { name: "Google Gemini", version: "Free-first", note: "Primary AI provider" },
      { name: "Groq", version: "Free-first", note: "Fast secondary failover" },
      { name: "OpenRouter", version: "Free-first", note: "Tertiary :free fallback" },
      { name: "Tesseract.js", version: "7.0", note: "Client OCR for scans" },
      { name: "Vercel", version: "fra1 · 300s", note: "Production hosting" },
      { name: "CF Workers", version: "Staging", note: "Staging build target only" }
    ]
  }
];

export const DATABASE_ENTITIES = [
  {
    group: "Accounts & Security",
    color: "#155EEF",
    tables: ["users", "sessions", "login_attempts", "rate_limits", "role_requests", "audit_logs"]
  },
  {
    group: "Academics & Exams",
    color: "#0EA5E9",
    tables: [
      "courses",
      "exams",
      "mock_exam_attempts",
      "exit_exam_programs",
      "exam_submissions",
      "reading_days"
    ]
  },
  {
    group: "AI Study Engine",
    color: "#10B981",
    tables: [
      "ai_study_sets",
      "ai_study_documents",
      "ai_study_jobs",
      "ai_study_chunk_cache",
      "ai_prompts",
      "ai_provider_settings"
    ]
  },
  {
    group: "Economy & Growth",
    color: "#FF8A00",
    tables: [
      "xp_ledger",
      "withdrawals",
      "referrals",
      "promotions",
      "sponsor_ad_daily_stats",
      "broadcast_notifications"
    ]
  }
];

export const PARTNER_UNI_LOGOS = [
  { name: "AAU", src: "/universities/aau.png" },
  { name: "DBU", src: "/universities/dbu.png" },
  { name: "BDU", src: "/universities/bdu.png" },
  { name: "JU", src: "/universities/ju.png" },
  { name: "ASTU", src: "/universities/astu.png" },
  { name: "AASTU", src: "/universities/aastu.png" },
  { name: "HU", src: "/universities/hu.png" },
  { name: "MU", src: "/universities/mu.png" },
  { name: "UoG", src: "/universities/uog.png" },
  { name: "AMU", src: "/universities/amu.png" },
  { name: "HRU", src: "/universities/hru.png" },
  { name: "WCU", src: "/universities/wcu.png" }
];

export const ROADMAP_PHASES = [
  {
    phase: "Completed",
    period: "Jun 2026 – Jan 2027",
    color: "#10B981",
    bg: "bg-emerald-50 border-emerald-200 text-emerald-900",
    badge: "bg-emerald-600 text-white",
    items: [
      "Migrated prototype off localStorage to Supabase Postgres + RLS",
      "Built 7,100 curated MCQs across 22 courses / 142 chapters",
      "Launched AI Study workspace, OCR & 3-provider failover queue",
      "Shipped 26-section RBAC admin console & 34 themes",
      "Deployed publicly on Vercel (fra1) + Cloudflare R2"
    ]
  },
  {
    phase: "In Progress",
    period: "Jan 2027 Audit",
    color: "#155EEF",
    bg: "bg-blue-50 border-blue-200 text-blue-950",
    badge: "bg-[#155EEF] text-white",
    items: [
      "Fixing 3 failing automated suites (frame name, shields count, comment rule)",
      "Reviewing unmerged security hardening branch before deploy",
      "Subject-expert review & rollout of 119 remaining chapter banks",
      "Collecting first verified university past-exam papers"
    ]
  },
  {
    phase: "Planned",
    period: "Next Milestones",
    color: "#FF8A00",
    bg: "bg-orange-50 border-orange-200 text-orange-950",
    badge: "bg-[#FF8A00] text-white",
    items: [
      "Automated Telebirr / bank payment gateway integration",
      "Information Technology (IT) Exit Exam question bank",
      "Commercial hosting tiers with automated DB backups",
      "External 5-min cron caller for rapid AI Study retries",
      "Legal / MoE copyright & NBE compliance review"
    ]
  },
  {
    phase: "Long-Term Vision",
    period: "Future Horizon",
    color: "#64748B",
    bg: "bg-slate-50 border-slate-200 text-slate-900",
    badge: "bg-slate-700 text-white",
    items: [
      "Native-reviewed Amharic & Afan Oromo localization",
      "Native iOS & Android mobile applications",
      "University LMS integration & advisor cohorts",
      "Comprehension-verified reading & real-time leaderboards"
    ]
  }
];

export const CHALLENGES_LESSONS = [
  {
    tag: "Architecture",
    title: "Prototype → Server-Backed Trust",
    lesson: "June 2026 localStorage data could be altered in DevTools. Moving grading, reading timers, and XP to Postgres made incentives verifiable."
  },
  {
    tag: "AI Reliability",
    title: "Free-Tier Quota & Latency Spikes",
    lesson: "Single-provider AI failed on 429s and timeouts. A 3-provider router (Gemini → Groq → OpenRouter) plus Postgres retry queue solved silent loss."
  },
  {
    tag: "Testing Honesty",
    title: "Tracking 3 Failing Suites Openly",
    lesson: "Report logged 39/42 passing (93%): features expanded faster than assertions (frame name, 12→22 shields) plus one link-spam policy decision."
  },
  {
    tag: "Payments",
    title: "Manual Payouts & Sustainability",
    lesson: "Staff transfers protect funds today, but automated rails and verified revenue sources are mandatory before scaling cash incentives."
  },
  {
    tag: "Infrastructure",
    title: "Free-Tier Hosting Boundaries",
    lesson: "Vercel Hobby restricts commercial use and Supabase Free lacks automated backups — paid tiers are required prior to commercial launch."
  },
  {
    tag: "Anti-Cheat",
    title: "Browser Deterrents ≠ Security",
    lesson: "Tab-switch alerts and clipboard traps can be bypassed in a browser. Server timers, hidden answer keys, and rate limits provide real control."
  }
];
