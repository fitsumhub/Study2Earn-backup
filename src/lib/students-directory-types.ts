export type StudentCategory =
  | "all"
  | "active"
  | "suspended"
  | "new_7d"
  | "top_earners"
  | "cashout_ready"
  | "exam_takers"
  | "readers"
  | "zero_xp"
  | "verified"
  | "unverified"
  | "premium"
  | "staff"
  | "restricted"
  | "flagged"
  | "leaderboard_hidden"
  | "test_accounts"
  | "missing_profile";

export type StudentXpTier = "all" | "zero" | "low" | "mid" | "high";

export type StudentSortKey =
  | "newest"
  | "oldest"
  | "xp_desc"
  | "xp_asc"
  | "reading_desc"
  | "exams_desc"
  | "name_asc"
  | "last_login_desc";

export type StudentDirectoryRow = {
  id: string;
  name: string;
  email: string;
  university: string;
  program: string;
  role: string;
  status: "active" | "suspended";
  isTest: boolean;
  emailVerified: boolean;
  premiumUntil: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  xpBalance: number;
  withdrawableXp: number;
  readingSeconds: number;
  examCount: number;
  passedExamCount: number;
  withheldExamCount: number;
  activeStrikes: number;
  warningCount: number;
  withdrawalFrozenUntil: string | null;
  examBannedUntil: string | null;
  commentMutedUntil: string | null;
  suspendedUntil: string | null;
  leaderboardExcluded: boolean;
  payoutTotalEtb: number;
  referralCount: number;
};

export type StudentCategoryCounts = Record<StudentCategory, number>;

export type StudentUniversityStat = {
  name: string;
  students: number;
  totalXp: number;
  avgXp: number;
};

export type StudentsDirectoryPage = {
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  items: StudentDirectoryRow[];
  counts: StudentCategoryCounts;
  universities: string[];
  programs: string[];
  topUniversities: StudentUniversityStat[];
};

export type StudentsDirectoryQuery = {
  category?: StudentCategory;
  search?: string;
  university?: string;
  program?: string;
  role?: string;
  xpTier?: StudentXpTier;
  sort?: StudentSortKey;
  page?: number;
  pageSize?: number;
};
