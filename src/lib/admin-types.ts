export type AdminSection =
  | "overview"
  | "students"
  | "content"
  | "categories"
  | "siteContent"
  | "blog"
  | "pastExams"
  | "exams"
  | "exitExams"
  | "aiStudy"
  | "rewards"
  | "leaderboard"
  | "frames"
  | "certificates"
  | "ads"
  | "inquiries"
  | "roles"
  | "broadcasts"
  | "integrations"
  | "withdrawals"
  | "referrals"
  | "analytics"
  | "moderation"
  | "settings"
  | "appearance"
  | "tests";

export type UserStatus = "active" | "pending" | "suspended";

export type AdminUser = {
  id: string;
  name: string;
  university: string;
  program: string;
  status: UserStatus;
  joined: string;
  /** For sorting; `joined` is the text shown. */
  joinedAt?: number;
  email?: string;
  xp: number;
};

export type AdminActivity = {
  id: string;
  time: string;
  /** When it happened (ISO). Missing on entries saved before this was recorded. */
  at?: string;
  action: string;
  detail: string;
  type: "user" | "reward" | "exam" | "content" | "moderation" | "referral";
};

export type AdminNotification = {
  id: string;
  title: string;
  body: string;
  read: boolean;
  section?: AdminSection;
};

export type AdminExamQuestion = {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type CustomCourseMeta = {
  name: string;
  code?: string;
  category: "Natural Science" | "Social Science" | "Common";
};

export type AdminExam = {
  id: string;
  title: string;
  subject: string;
  difficulty: string;
  duration: number;
  questions: number;
  published: boolean;
  courseId: string;
  chapterId: string;
  chapterTitle: string;
  description: string;
  passScore: number;
  xpReward: number;
  etbReward?: number;
  badge?: string;
  /** Metadata for admin-created courses stored inline on each exam (no DB migration). */
  customCourse?: CustomCourseMeta;
  questionBank: AdminExamQuestion[];
  attempts: number;
  /** Optional ISO timestamp stamped when edited in the CMS (no DB migration required). */
  updatedAt?: string;
  /** Optional archive flag stored inside the published JSON slice (never deletes data). */
  archived?: boolean;
  /** Optional ISO timestamp stamped when archived in the CMS. */
  archivedAt?: string;
};

export type AdminReward = {
  id: string;
  title: string;
  xp: number;
  tag: string;
  active: boolean;
  /** Optional photo shown on the reward card — a `local:<id>` pointer into the media store, or a direct URL. */
  imageUrl?: string;
  description?: string;
};

export type AdminContent = {
  id: string;
  name: string;
  short: string;
  students: string;
  synced: boolean;
  published: boolean;
  category: string;
  description: string;
  pdfUrl: string;
  pages: number;
  /** Optional cover image (URL or local: pointer). */
  coverUrl?: string;
};

export type ModerationFlag = {
  id: string;
  report: string;
  user: string;
  status: "open" | "resolved";
};

export type QuickAction = "publishExam" | "uploadContent" | "createReward";

export type AdminSettings = {
  emailAlerts: boolean;
  autoApprove: boolean;
  maxDailyExams: string;
  defaultXpReward: string;
  referralFriendBonus: string;
  referralSignupXp: string;
  referralCompleteXp: string;
  autoApproveReferrals: boolean;
  withdrawalsEnabled: boolean;
  enabledBanks: string[];
  usdtWithdrawalsEnabled: boolean;
  referralsEnabled: boolean;
};

export type AdminReferral = {
  id: string;
  referrerId: string;
  referrerName: string;
  referrerCode: string;
  referredName: string;
  referredUniversity: string;
  status: "pending" | "signed_up" | "completed";
  xpAwarded: number;
  date: string;
  notes?: string;
};

export type EditEntity =
  | { type: "exam"; item: AdminExam }
  | { type: "content"; item: AdminContent }
  | { type: "reward"; item: AdminReward };

export const sectionMeta: Record<AdminSection, { title: string; description: string }> = {
  overview: {
    title: "Platform Overview",
    description: "Real-time telemetry across Ethiopian partner universities",
  },
  students: {
    title: "Student Management",
    description: "Search, message and suspend registered students",
  },
  content: {
    title: "Content Library",
    description: "Course study materials, textbooks, slides, and chapter notes",
  },
  categories: {
    title: "Book Categories",
    description: "Manage the tracks and genres students filter the library by",
  },
  siteContent: {
    title: "Site Content",
    description: "Edit the public homepage — hero, trust strip, announcement, and FAQ",
  },
  exams: {
    title: "Mock Exams",
    description: "Manage freshman chapter exams & question banks",
  },
  exitExams: {
    title: "Exit Exams",
    description: "Manage MoE degree programs, year papers & question banks",
  },
  aiStudy: {
    title: "AI Study & AI API Engine",
    description:
      "Configure AI providers, API keys, models, system prompts, test live generation, and manage study packs",
  },
  rewards: {
    title: "Rewards Hub & Economy Control",
    description:
      "Full control over /rewards visibility, XP conversion rates, catalog items, badges, student claims, payouts, and grand prizes",
  },
  leaderboard: {
    title: "Leaderboard Management",
    description:
      "Control rankings, visibility, XP scoring rules, excluded accounts, grand prizes, and real-time analytics & trends",
  },
  frames: {
    title: "3D Profile Frames & Price Controller",
    description:
      "Manage collectible frames, adjust XP prices with ETB conversion, toggle active tiers, and mint new frames",
  },
  blog: {
    title: "Blog & Articles",
    description: "Write, schedule, and moderate articles featured alongside Past Papers in /blog",
  },
  pastExams: {
    title: "Past Papers (Blog Archive)",
    description:
      "Review student-uploaded past exam papers published directly into /blog?tab=papers",
  },
  certificates: {
    title: "Certificates Controller",
    description:
      "Control global certificate issuance, toggle specific credentials ON/OFF, and edit milestone requirements",
  },
  ads: {
    title: "Sponsor Ads",
    description: "Create and manage sponsor banner ads shown across the platform",
  },
  inquiries: {
    title: "Contact & Promotion Inquiries",
    description: "Sponsor requests, partnerships, support messages, and feedback from /contact",
  },
  roles: {
    title: "Roles & Access Requests",
    description: "Approve user role requests and manage role-based admin & staff permissions",
  },
  broadcasts: {
    title: "Broadcast Notifications",
    description: "Send targeted in-app announcements to student, staff, or university bells",
  },
  integrations: {
    title: "API & Integrations",
    description: "Google AdSense publisher ID and other third-party API keys",
  },
  withdrawals: {
    title: "Withdrawal Management",
    description: "Review, approve, and process student bank cash-out requests",
  },
  referrals: {
    title: "Referral Management",
    description: "Track invites, approve bonuses, and manage ambassador codes",
  },
  analytics: {
    title: "Analytics",
    description: "Engagement trends and subject performance",
  },
  moderation: {
    title: "Anti-Cheating & Exam Proctoring Control Center",
    description:
      "Live exam surveillance, automated violation traps, clipboard protection, and syndicate fraud defense",
  },
  settings: {
    title: "Platform Settings",
    description: "Configure notifications, limits, and defaults",
  },
  appearance: {
    title: "Theme Management",
    description: "Appearance for the whole platform: themes, seasonal schedules and history",
  },
  tests: {
    title: "System Tests",
    description: "Run end-to-end test suites and inspect platform health in real-time",
  },
};
