/**
 * Shared (client + server) constants for the knowledge platform: roles, permissions,
 * content enums and their English / Amharic labels. Nothing in here may import server code.
 */

export type Lang = "en" | "am";
export const LANGS: readonly Lang[] = ["en", "am"] as const;

export type Bilingual = { en: string; am: string };
export const pick = (b: Bilingual, lang: Lang) => b[lang] || b.en;

// ── Roles & permissions ─────────────────────────────────────────────────────

export const ROLES = [
  "superadmin",
  "admin",
  "editor",
  "content_manager",
  "payment_manager",
  "author",
  "contributor",
  "student",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, Bilingual> = {
  superadmin: { en: "Superadmin", am: "ዋና አስተዳዳሪ" },
  admin: { en: "Administrator", am: "አስተዳዳሪ" },
  editor: { en: "Editor", am: "አርታኢ" },
  content_manager: { en: "Academics & Content Manager", am: "የትምህርት እና ይዘት አስተዳዳሪ" },
  payment_manager: { en: "Payment Manager", am: "የክፍያ አስተዳዳሪ" },
  author: { en: "Author", am: "ደራሲ" },
  contributor: { en: "Contributor", am: "አስተዋጽኦ አበርካች" },
  student: { en: "Student", am: "ተማሪ" },
};

export const ROLE_HELP: Record<Role, string> = {
  superadmin:
    "Owner-level control: manages RBAC ON/OFF switches, promotes/demotes admins, and accesses every module.",
  admin:
    "Manages users (non-admin), content, payments, settings, themes, audit log, and broadcasts.",
  editor: "Manages all articles, exams, taxonomy, comments, reports, SEO and submissions.",
  content_manager:
    "Manages library content, categories, exams, AI study, site content, articles and past papers only.",
  payment_manager:
    "Reviews, approves, pays, and rejects student withdrawals and manages payout channels & limits only.",
  author: "Writes and publishes their own articles directly.",
  contributor: "Submits articles and exams for review; cannot publish.",
  student: "Reads, comments, bookmarks and submits exams for review.",
};

export type Permission =
  | "article.manage" // create / edit / delete / publish ANY article
  | "article.write" // create + edit own + publish own
  | "article.submit" // submit for review
  | "exam.manage" // edit / verify / delete ANY exam
  | "exam.submit"
  | "taxonomy.manage"
  | "comment.moderate"
  | "report.manage"
  | "seo.manage"
  | "media.manage"
  | "promo.manage"
  | "analytics.view"
  | "submissions.review"
  | "authors.manage"
  | "users.manage"
  | "rbac.manage" // superadmin only: RBAC ON/OFF controls and admin account management
  | "payments.manage" // withdrawals, payouts, and payout channel/limit settings only
  | "settings.manage"
  | "academics.manage" // AI study, site content, submission switches, shared uploads
  | "theme.manage" // platform themes, seasonal schedules
  | "audit.view";

const EDITOR: Permission[] = [
  "article.manage",
  "article.write",
  "article.submit",
  "exam.manage",
  "exam.submit",
  "taxonomy.manage",
  "comment.moderate",
  "report.manage",
  "seo.manage",
  "media.manage",
  "promo.manage",
  "analytics.view",
  "submissions.review",
  "authors.manage",
];

const ADMIN_PERMS: Permission[] = [
  ...EDITOR,
  "payments.manage",
  "users.manage",
  "settings.manage",
  "academics.manage",
  "theme.manage",
  "audit.view",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  superadmin: [...ADMIN_PERMS, "rbac.manage"],
  admin: ADMIN_PERMS,
  editor: EDITOR,
  content_manager: [
    "academics.manage",
    "article.manage",
    "article.write",
    "article.submit",
    "exam.manage",
    "exam.submit",
    "taxonomy.manage",
    "submissions.review",
    "media.manage",
  ],
  payment_manager: ["payments.manage"],
  author: ["article.write", "article.submit", "exam.submit", "media.manage"],
  contributor: ["article.submit", "exam.submit"],
  // Students write too, but only as submissions: nothing is public until an editor approves it.
  student: ["article.submit", "exam.submit"],
};

export const STAFF_ROLES: readonly Role[] = [
  "superadmin",
  "admin",
  "editor",
  "content_manager",
  "payment_manager",
  "author",
] as const;

// ── Permissions Matrix edits ────────────────────────────────────────────────
// `ROLE_PERMISSIONS` is the default. Administrators can change single cells in Roles & Access;
// only those differences are stored, so permissions added later still get their defaults.

export type PermissionOverrides = Partial<Record<Role, Partial<Record<Permission, boolean>>>>;

let overrides: PermissionOverrides = {};
let version = 0;
const watchers = new Set<() => void>();

/** Superadmin always has everything, and `rbac.manage` can never be given to anyone else. */
export const isFixedPermissionCell = (role: Role, perm: Permission) =>
  role === "superadmin" || perm === "rbac.manage";

export function setPermissionOverrides(next: PermissionOverrides | null | undefined) {
  const value = next ?? {};
  if (JSON.stringify(value) === JSON.stringify(overrides)) return;
  overrides = value;
  version++;
  watchers.forEach((w) => w());
}

export const watchPermissions = (onChange: () => void) => {
  watchers.add(onChange);
  return () => void watchers.delete(onChange);
};
export const permissionsVersion = () => version;

/**
 * Roles whose console a Superadmin has switched off. Set on the server from "rbac.policy"; while
 * paused, a role can do no more than a student. A Superadmin can never be paused.
 */
let pausedRoles = new Set<Role>();
export function setPausedRoles(roles: Role[]) {
  pausedRoles = new Set(roles.filter((r) => r !== "superadmin"));
}
export const isRolePaused = (role: Role | undefined | null) => !!role && pausedRoles.has(role);

export function roleCan(role: Role | undefined | null, perm: Permission): boolean {
  if (!role) return false;
  if (pausedRoles.has(role)) role = "student";
  const changed = isFixedPermissionCell(role, perm) ? undefined : overrides[role]?.[perm];
  return changed ?? ROLE_PERMISSIONS[role]?.includes(perm) ?? false;
}

/**
 * May `actor` tick or untick this cell? A superadmin may change anything that isn't fixed. An
 * administrator may not touch the Administrator column, or a permission they don't hold.
 */
export function canEditPermissionCell(
  actor: Role | undefined | null,
  role: Role,
  perm: Permission,
): boolean {
  if (isFixedPermissionCell(role, perm)) return false;
  if (actor === "superadmin") return true;
  return actor === "admin" && role !== "admin" && roleCan(actor, perm);
}

/** True for full administrators and superadmins. */
export function isAdminRole(role: Role | undefined | null): boolean {
  return role === "superadmin" || role === "admin";
}

/** Roles that can open the staff console at all (each scoped to its own permissions). */
export function isStaffRole(role: Role | undefined | null): boolean {
  return (
    role === "superadmin" ||
    role === "admin" ||
    role === "editor" ||
    role === "content_manager" ||
    role === "payment_manager" ||
    role === "author"
  );
}

// ── Articles ────────────────────────────────────────────────────────────────

export const ARTICLE_STATUSES = [
  "draft",
  "pending",
  "scheduled",
  "published",
  "rejected",
  "archived",
] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const ARTICLE_STATUS_LABELS: Record<ArticleStatus, Bilingual> = {
  draft: { en: "Draft", am: "ረቂቅ" },
  pending: { en: "In review", am: "በግምገማ ላይ" },
  scheduled: { en: "Scheduled", am: "የታቀደ" },
  published: { en: "Published", am: "የታተመ" },
  rejected: { en: "Sent back", am: "ተመልሷል" },
  archived: { en: "Archived", am: "ተቀምጧል" },
};

export const ARTICLE_KINDS = ["article", "guide", "news", "scholarship", "sponsored"] as const;
export type ArticleKind = (typeof ARTICLE_KINDS)[number];

export const ARTICLE_KIND_LABELS: Record<ArticleKind, Bilingual> = {
  article: { en: "Article", am: "ጽሑፍ" },
  guide: { en: "Guide", am: "መመሪያ" },
  news: { en: "News", am: "ዜና" },
  scholarship: { en: "Scholarship", am: "ነጻ የትምህርት ዕድል" },
  sponsored: { en: "Sponsored", am: "የተደገፈ" },
};

export const REACTION_KINDS = ["like", "helpful", "insightful"] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];
export const REACTION_LABELS: Record<ReactionKind, Bilingual> = {
  like: { en: "Like", am: "ወድጄዋለሁ" },
  helpful: { en: "Helpful", am: "ጠቃሚ" },
  insightful: { en: "Insightful", am: "አስተዋይ" },
};

/** Slugs that would collide with static /blog/* routes. */
export const RESERVED_ARTICLE_SLUGS = [
  "write",
  "category",
  "tag",
  "author",
  "page",
  "search",
  "feed",
  "rss",
  "new",
  "edit",
] as const;

// ── Past exams ──────────────────────────────────────────────────────────────

/** Slugs that would collide with static /past-exams/* routes. */
export const RESERVED_EXAM_SLUGS = [
  "submit",
  "course",
  "university",
  "department",
  "faculty",
  "search",
  "browse",
  "page",
  "new",
  "edit",
  "mine",
] as const;

export const EXAM_TYPES = [
  "midterm",
  "final",
  "quiz",
  "exit",
  "model",
  "assignment",
  "answer_sheet",
  "solution",
] as const;
export type ExamType = (typeof EXAM_TYPES)[number];

export const EXAM_TYPE_LABELS: Record<ExamType, Bilingual> = {
  midterm: { en: "Midterm", am: "የመካከለኛ ፈተና" },
  final: { en: "Final exam", am: "የማጠናቀቂያ ፈተና" },
  quiz: { en: "Quiz", am: "ኩዊዝ" },
  exit: { en: "Exit exam", am: "የመውጫ ፈተና" },
  model: { en: "Model exam", am: "ሞዴል ፈተና" },
  assignment: { en: "Assignment", am: "ምደባ" },
  answer_sheet: { en: "Answer sheet", am: "የመልስ ወረቀት" },
  solution: { en: "Solution", am: "መፍትሔ" },
};

export const SEMESTERS = ["1", "2", "summer", "annual", "unspecified"] as const;
export type Semester = (typeof SEMESTERS)[number];
export const SEMESTER_LABELS: Record<Semester, Bilingual> = {
  "1": { en: "Semester I", am: "ሴሚስተር 1" },
  "2": { en: "Semester II", am: "ሴሚስተር 2" },
  summer: { en: "Summer", am: "የክረምት" },
  annual: { en: "Annual", am: "ዓመታዊ" },
  unspecified: { en: "Not specified", am: "ያልተገለጸ" },
};

export const EXAM_STATUSES = ["pending", "verified", "rejected", "archived"] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];
export const EXAM_STATUS_LABELS: Record<ExamStatus, Bilingual> = {
  pending: { en: "Awaiting review", am: "ግምገማ በመጠባበቅ ላይ" },
  verified: { en: "Verified", am: "የተረጋገጠ" },
  rejected: { en: "Rejected", am: "ውድቅ ተደርጓል" },
  archived: { en: "Archived", am: "ተቀምጧል" },
};

export const EXAM_LANGUAGES = ["en", "am", "other"] as const;
export type ExamLanguage = (typeof EXAM_LANGUAGES)[number];
export const EXAM_LANGUAGE_LABELS: Record<ExamLanguage, Bilingual> = {
  en: { en: "English", am: "እንግሊዝኛ" },
  am: { en: "Amharic", am: "አማርኛ" },
  other: { en: "Other", am: "ሌላ" },
};

export const ACCESS_TIERS = ["free", "premium"] as const;
export type AccessTier = (typeof ACCESS_TIERS)[number];

export const COURSE_LEVELS = ["freshman", "department", "exit"] as const;
export type CourseLevel = (typeof COURSE_LEVELS)[number];

// ── Moderation ──────────────────────────────────────────────────────────────

export const COMMENT_STATUSES = ["visible", "pending", "hidden", "spam"] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const REPORT_ENTITIES = ["article", "comment", "exam"] as const;
export type ReportEntity = (typeof REPORT_ENTITIES)[number];

export const REPORT_REASONS = [
  "incorrect",
  "wrong_course",
  "duplicate",
  "copyright",
  "inappropriate",
  "spam",
  "low_quality",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_REASON_LABELS: Record<ReportReason, Bilingual> = {
  incorrect: { en: "Incorrect or wrong content", am: "የተሳሳተ ይዘት" },
  wrong_course: { en: "Wrong course / university / year", am: "የተሳሳተ ኮርስ / ዩኒቨርሲቲ / ዓመት" },
  duplicate: { en: "Duplicate of another document", am: "የሌላ ሰነድ ድግግሞሽ" },
  copyright: { en: "Copyright problem", am: "የቅጂ መብት ጉዳይ" },
  inappropriate: { en: "Inappropriate content", am: "ተገቢ ያልሆነ ይዘት" },
  spam: { en: "Spam or advertising", am: "አይፈለጌ መልእክት ወይም ማስታወቂያ" },
  low_quality: { en: "Unreadable / low quality", am: "የማይነበብ / ዝቅተኛ ጥራት" },
  other: { en: "Something else", am: "ሌላ" },
};

export const REPORT_STATUSES = ["open", "reviewing", "resolved", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

// ── Monetisation ────────────────────────────────────────────────────────────

export const PROMO_PLACEMENTS = [
  "blog_home_top",
  "blog_sidebar",
  "article_inline",
  "article_footer",
  "exams_top",
  "exams_sidebar",
  "exam_detail",
] as const;
export type PromoPlacement = (typeof PROMO_PLACEMENTS)[number];
export const PROMO_PLACEMENT_LABELS: Record<PromoPlacement, string> = {
  blog_home_top: "Blog home — top banner",
  blog_sidebar: "Blog — sidebar",
  article_inline: "Article — inside the text",
  article_footer: "Article — below the text",
  exams_top: "Past exams — top banner",
  exams_sidebar: "Past exams — sidebar",
  exam_detail: "Exam page — beside the preview",
};
export const PROMO_KINDS = ["house", "sponsored", "adsense"] as const;
export type PromoKind = (typeof PROMO_KINDS)[number];

// ── Limits (also enforced on the server) ────────────────────────────────────

export const LIMITS = {
  pdfMaxBytes: 25 * 1024 * 1024,
  imageMaxBytes: 6 * 1024 * 1024,
  titleMax: 180,
  excerptMax: 400,
  commentMax: 2000,
  commentMin: 2,
  reportDetailsMax: 1000,
  tagsMax: 8,
  searchQueryMax: 120,
  passwordMin: 8,
} as const;

// ── Small shared types ──────────────────────────────────────────────────────

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  university: string | null;
  department: string | null;
  avatarUrl: string | null;
  locale: Lang;
  premium: boolean;
  /** The id this account had in the browser-only prototype (e.g. STU-8842), if any. */
  legacyId: string | null;
  emailVerified: boolean;
  /** True when the account has a password set (false for Google-only accounts). */
  hasPassword?: boolean;
  /** True when a Google identity is linked to this account. */
  hasGoogle?: boolean;
  /**
   * Set while a member of staff still owes the second sign-in step. `role` above is "student"
   * until then; this holds the real one, for the screen that asks for the code.
   */
  staffMfa?: { role: Role; enrolled: boolean };
};

/** Thrown by the server with a stable machine-readable code the UI can branch on. */
/** Flat, JSON-safe detail attached to an error (server functions can only return serializable shapes). */
export type ApiErrorData = Record<string, string | number | boolean | null>;

/**
 * The real server-side error behind a generic "internal" failure. Only the Vite dev server sends
 * it (see `toFailure`); a production build never does, so internals can't leak to visitors.
 */
export type ApiErrorDebug = { name: string; message: string; stack?: string };

export class ApiError extends Error {
  status: number;
  code: string;
  /** Optional structured detail the UI can act on (e.g. the existing paper a duplicate matched). */
  data?: ApiErrorData;
  /** Dev server only: what actually went wrong on the server. */
  debug?: ApiErrorDebug;
  constructor(
    status: number,
    code: string,
    message: string,
    data?: ApiErrorData,
    debug?: ApiErrorDebug,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    if (data) this.data = data;
    if (debug) this.debug = debug;
  }
}

/**
 * Every platform server function returns this envelope instead of throwing, so expected failures
 * (wrong password, validation, permissions) reach the UI as a readable message and never trip the
 * app-wide "500 error page" middleware.
 */
export type ApiFailure = {
  ok: false;
  error: {
    code: string;
    message: string;
    status: number;
    data?: ApiErrorData;
    debug?: ApiErrorDebug;
  };
};
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;
