/**
 * Zod schemas shared by the browser (instant feedback) and the server (the real gate).
 * The server always re-validates; these are never trusted on their own.
 */
import { z } from "zod";

import { RULES } from "../business-rules";
import {
  ACCESS_TIERS,
  ARTICLE_KINDS,
  EXAM_LANGUAGES,
  EXAM_STATUSES,
  EXAM_TYPES,
  LIMITS,
  REACTION_KINDS,
  REPORT_REASONS,
  REPORT_STATUSES,
  ROLES,
  SEMESTERS,
} from "./constants";

export const emailField = z
  .string()
  .trim()
  .min(3, "Enter your email address.")
  .max(254)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Enter a valid email address.");

export const passwordField = z
  .string()
  .min(LIMITS.passwordMin, `Use at least ${LIMITS.passwordMin} characters.`)
  .max(200, "That password is too long.");

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter your email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80),
  email: emailField,
  password: passwordField,
  university: z.string().trim().max(120).nullish(),
  department: z.string().trim().max(120).nullish(),
  locale: z.enum(["en", "am"]).optional(),
  legacyId: z.string().trim().max(40).nullish(),
  referralCode: z.string().trim().max(40).nullish(),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80).optional(),
  university: z.string().trim().max(120).nullish(),
  department: z.string().trim().max(120).nullish(),
  bio: z.string().trim().max(500).nullish(),
  locale: z.enum(["en", "am"]).optional(),
  /** A file from the "avatar" upload purpose; null removes the photo. */
  avatarFileId: z.string().uuid().nullish(),
});

export const changePasswordSchema = z.object({
  current: z.string().max(200).optional(),
  next: passwordField,
});

export const forgotPasswordSchema = z.object({ email: emailField });
export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  password: passwordField,
});

export const adminUserListSchema = z.object({
  query: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
});

export const adminUserUpdateSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(ROLES).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  premiumDays: z.number().int().min(0).max(3650).nullable().optional(),
});

export const UPLOAD_PURPOSES = [
  "exam-pdf",
  "exam-photo",
  "article-image",
  "avatar",
  "media-image",
  "media-pdf",
] as const;
export type UploadPurposeName = (typeof UPLOAD_PURPOSES)[number];

export const startUploadSchema = z.object({
  purpose: z.enum(UPLOAD_PURPOSES),
  filename: z.string().trim().min(1, "Choose a file.").max(200),
  size: z.number().int().positive("That file is empty."),
});

export const finalizeUploadSchema = z.object({
  token: z.string().min(20).max(2000),
  alt: z.string().trim().max(200).nullish(),
  /** A PDF's page count, read by the browser (used where the server can't open PDFs). */
  pages: z.number().int().min(1).max(10_000).nullish(),
});

// ── shared field kinds ──────────────────────────────────────────────────────

const uuid = z.string().uuid("That reference isn't valid.");
const slug = z.string().trim().min(1).max(160);
const page = z.number().int().min(1).max(10_000).optional();
const pageSize = z.number().int().min(1).max(100).optional();
const text = (max: number) => z.string().max(max);
const optText = (max: number) => z.string().max(max).nullish();

export const idSchema = z.object({ id: uuid });
export const slugSchema = z.object({ slug });

// ── blog ────────────────────────────────────────────────────────────────────

export const articleListSchema = z.object({
  category: slug.optional(),
  tag: slug.optional(),
  author: slug.optional(),
  kind: z.enum(ARTICLE_KINDS).optional(),
  q: text(LIMITS.searchQueryMax).optional(),
  sort: z.enum(["latest", "oldest", "popular"]).optional(),
  page,
  pageSize,
});

export const articleViewSchema = z.object({
  articleId: uuid,
  visitor: optText(80),
  referrer: optText(300),
  lang: optText(8),
});

export const articleInputSchema = z.object({
  id: uuid.nullish(),
  action: z.enum(["save", "submit", "publish", "schedule", "unpublish", "archive"]),
  title: text(400),
  titleAm: optText(400),
  slug: optText(160),
  excerpt: optText(1500),
  excerptAm: optText(1500),
  contentHtml: text(600_000),
  contentHtmlAm: z.string().max(600_000).nullish(),
  coverFileId: uuid.nullish(),
  coverAlt: optText(300),
  categoryId: uuid.nullish(),
  tags: z.array(text(80)).max(20).optional(),
  authorId: uuid.nullish(),
  kind: z.enum(ARTICLE_KINDS).optional(),
  sponsorName: optText(120),
  sponsorUrl: optText(500),
  sponsorDisclosure: optText(500),
  scholarshipDeadline: optText(40),
  scholarshipUrl: optText(500),
  featured: z.boolean().optional(),
  seoTitle: optText(200),
  seoDescription: optText(400),
  canonicalUrl: optText(500),
  noindex: z.boolean().optional(),
  publishAt: optText(40),
  note: optText(300),
});

export const adminArticleListSchema = z.object({
  status: text(20).optional(),
  kind: z.enum(ARTICLE_KINDS).optional(),
  q: text(120).optional(),
  categoryId: uuid.optional(),
  trash: z.boolean().optional(),
  /** Editors: only their own articles. */
  mine: z.boolean().optional(),
  page,
  pageSize,
});

export const reviewDecisionSchema = z.object({
  id: uuid,
  decision: z.enum(["approve", "reject"]),
  note: optText(500),
});

export const featuredSchema = z.object({ id: uuid, featured: z.boolean() });
export const revisionRestoreSchema = z.object({ articleId: uuid, revisionId: uuid });

// ── engagement ──────────────────────────────────────────────────────────────

export const commentAddSchema = z.object({
  articleId: uuid,
  body: text(LIMITS.commentMax * 2),
  parentId: uuid.nullish(),
});
export const commentEditSchema = z.object({ id: uuid, body: text(LIMITS.commentMax * 2) });
export const reactionSchema = z.object({
  articleId: uuid,
  kind: z.enum(REACTION_KINDS).nullable(),
});
export const bookmarkSchema = z.object({
  type: z.enum(["article", "exam"]),
  id: uuid,
  on: z.boolean(),
});
export const progressSchema = z.object({ articleId: uuid, progress: z.number().min(0).max(1) });
export const reportSchema = z.object({
  entityType: z.enum(["article", "comment", "exam"]),
  entityId: uuid,
  reason: z.enum(REPORT_REASONS),
  details: optText(LIMITS.reportDetailsMax * 2),
});
export const adminCommentListSchema = z.object({
  status: text(20).optional(),
  q: text(120).optional(),
  page,
  pageSize,
});
export const commentModerateSchema = z.object({
  id: uuid,
  action: z.enum(["approve", "hide", "spam"]),
});
export const reportListSchema = z.object({
  status: z.enum(REPORT_STATUSES).optional(),
  entityType: z.enum(["article", "comment", "exam"]).optional(),
  page,
  pageSize,
});
export const reportResolveSchema = z.object({
  id: uuid,
  status: z.enum(REPORT_STATUSES),
  note: optText(500),
});

// ── past exams ──────────────────────────────────────────────────────────────

const examSort = z.enum(["newest", "oldest", "popular", "title"]);

export const examQuerySchema = z.object({
  q: text(LIMITS.searchQueryMax).optional(),
  university: slug.optional(),
  faculty: slug.optional(),
  department: slug.optional(),
  course: slug.optional(),
  year: z.number().int().min(1900).max(2200).optional(),
  semester: z.enum(SEMESTERS).optional(),
  type: z.enum(EXAM_TYPES).optional(),
  language: z.enum(EXAM_LANGUAGES).optional(),
  access: z.enum(ACCESS_TIERS).optional(),
  answers: z.boolean().optional(),
  format: z.enum(["pdf", "photos", "text"]).optional(),
  sort: examSort.optional(),
  page,
  pageSize,
});

export const examLandingSchema = z.object({
  kind: z.enum(["university", "department", "course"]),
  slug,
  page,
  sort: examSort.optional(),
  year: z.number().int().min(1900).max(2200).optional(),
  type: z.enum(EXAM_TYPES).optional(),
});

export const examViewSchema = z.object({
  examId: uuid,
  visitor: optText(80),
  referrer: optText(300),
  lang: optText(8),
});

const examFields = {
  fileId: uuid.nullish(),
  extraFileIds: z.array(uuid).max(29).optional(),
  answerFileId: uuid.nullish(),
  answerExtraFileIds: z.array(uuid).max(29).optional(),
  paperText: optText(120_000),
  answerText: optText(60_000),
  universityId: uuid.nullish(),
  facultyId: uuid.nullish(),
  departmentId: uuid.nullish(),
  courseId: uuid.nullish(),
  courseName: optText(200),
  courseCode: optText(60),
  proposedUniversity: optText(200),
  proposedDepartment: optText(200),
  yearStart: z.number().int().min(1900).max(2200),
  semester: z.enum(SEMESTERS),
  examType: z.enum(EXAM_TYPES),
  language: z.enum(EXAM_LANGUAGES),
  description: optText(2000),
  note: optText(1200),
  uploaderName: optText(120),
  title: optText(400),
  slug: optText(160),
  access: z.enum(ACCESS_TIERS).optional(),
  relatedExamId: uuid.nullish(),
  seoTitle: optText(200),
  seoDescription: optText(400),
  publish: z.boolean().optional(),
};
export const examInputSchema = z.object(examFields);
/** An update may send only what changed: omitted fields are kept, an explicit null clears. */
export const examUpdateSchema = z.object({ id: uuid, patch: z.object(examFields).partial() });

export const examReviewSchema = z.object({
  id: uuid,
  decision: z.enum(["verify", "reject", "archive", "unarchive"]),
  reason: optText(500),
});

export const adminExamListSchema = z.object({
  status: z.enum([...EXAM_STATUSES, "trashed", "all"]).optional(),
  q: text(120).optional(),
  university: slug.optional(),
  type: z.enum(EXAM_TYPES).optional(),
  year: z.number().int().min(1900).max(2200).optional(),
  access: z.enum(ACCESS_TIERS).optional(),
  reported: z.boolean().optional(),
  sort: z.enum(["newest", "oldest", "downloads", "views", "reports"]).optional(),
  page,
  pageSize,
});

// ── search & hub ────────────────────────────────────────────────────────────

export const searchSchema = z.object({
  q: text(LIMITS.searchQueryMax * 2),
  type: z
    .enum([
      "all",
      "article",
      "exam",
      "course",
      "book",
      "mock_exam",
      "university",
      "department",
      "category",
      "tag",
      "topic",
    ])
    .optional(),
  sort: z.enum(["relevance", "newest"]).optional(),
  page,
  pageSize,
  university: slug.optional(),
  department: slug.optional(),
  course: slug.optional(),
  year: z.number().int().min(1900).max(2200).optional(),
  examType: z.enum(EXAM_TYPES).optional(),
  answers: z.boolean().optional(),
  category: slug.optional(),
  kind: z.enum(ARTICLE_KINDS).optional(),
  tag: slug.optional(),
  author: slug.optional(),
});
export const suggestSchema = z.object({ q: text(LIMITS.searchQueryMax * 2) });
export const searchHistoryClearSchema = z.object({ query: optText(LIMITS.searchQueryMax) });

export const notificationListSchema = z.object({
  page,
  pageSize,
  unreadOnly: z.boolean().optional(),
});
export const notificationReadSchema = z.object({
  ids: z.union([z.literal("all"), z.array(uuid).max(100)]),
});
export const bookmarkListSchema = z.object({
  type: z.enum(["article", "exam", "all"]).optional(),
  page,
  pageSize,
});
export const historyClearSchema = z.object({ type: z.enum(["article", "exam"]).nullish() });
export const pagedSchema = z.object({ page, pageSize });

// ── Money: exams, reading, withdrawals, redemptions, certificates, referrals ─────────────────
const idText = z.string().trim().min(1).max(120);
const requestKey = z.string().trim().min(8).max(80);
const answerMap = z.record(z.string().max(160), z.number().int().min(0).max(9));

export const examRefSchema = z.object({ courseId: idText, chapterId: idText });
export const startExamSchema = examRefSchema.extend({
  questionCount: z.number().int().min(1).max(500).optional(),
  restart: z.boolean().optional(),
  practice: z.boolean().optional(),
});
export const discardExamSchema = z.object({ attemptId: z.string().max(60) });
export const openExamSchema = examRefSchema.extend({ attemptId: z.string().max(60).nullish() });
export const saveExamSchema = z.object({ attemptId: z.string().max(60), answers: answerMap });
export const submitExamSchema = z.object({
  attemptId: z.string().max(60),
  answers: answerMap.optional(),
  tabSwitches: z.number().int().min(0).max(10_000).optional(),
});
export const readingBeatSchema = z.object({ start: z.boolean().optional() });
export const withdrawalSchema = z.object({
  method: z.enum(["bank", "usdt"]),
  bankId: z.string().max(40).optional(),
  accountNumber: z.string().max(40).optional(),
  accountName: z.string().max(120).optional(),
  amountEtb: z.number().finite().optional(),
  binanceUid: z.string().max(40).optional(),
  amountUsdt: z.number().finite().optional(),
  idempotencyKey: requestKey,
});
export const withdrawalStatusSchema = z.object({
  ids: z.array(z.string().max(60)).min(1).max(200),
  status: z.enum(["approved", "paid", "rejected"]),
  note: z.string().max(500).nullish(),
  transactionReference: z.string().max(120).nullish(),
});
export const redeemSchema = z.object({
  kind: z.enum(["reward", "frame"]),
  itemId: idText,
  label: z.string().max(80).optional(),
  key: requestKey,
});
export const certificateSchema = z.object({ certificateId: idText });
export const adjustXpSchema = z.object({
  userId: idText,
  delta: z
    .number()
    .int()
    .refine(
      (n) => n !== 0 && Math.abs(n) <= RULES.maxAdminAdjustXp,
      `Enter a whole XP amount between -${RULES.maxAdminAdjustXp} and ${RULES.maxAdminAdjustXp}.`,
    ),
  reason: z.string().trim().min(3, "A reason (at least 3 characters) is required.").max(200),
  key: requestKey,
});
export const referralCountSchema = z.object({ id: z.string().uuid(), counted: z.boolean() });
export const referralNoteSchema = z.object({
  id: z.string().uuid(),
  note: z.string().trim().max(500).nullish(),
});
export const referralBoardSchema = z.object({ period: z.enum(["week", "month", "all"]) });
export const leaderboardSchema = z.object({ period: z.enum(["weekly", "monthly", "yearly"]) });
export const universityBoardSchema = leaderboardSchema.extend({
  university: z.string().trim().min(1).max(200),
});
export const leaderboardPrizeSchema = z.object({
  id: z.string().trim().min(1).max(80),
  rankLabel: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(120),
  icon: z.enum([
    "smartphone",
    "tablet",
    "headphones",
    "laptop",
    "watch",
    "banknote",
    "coins",
    "backpack",
    "gift",
    "trophy",
    "award",
    "star",
    "graduationCap",
  ]),
  tint: z.enum(["blue", "slate", "amber", "emerald", "violet", "rose", "gold"]),
  image: z
    .string()
    .trim()
    .max(500)
    .optional()
    .refine(
      (v) =>
        !v ||
        v.startsWith("/") ||
        v.startsWith("https://") ||
        v.startsWith("http://") ||
        v.startsWith("data:image/"),
      "Image URL must be relative (/prizes/...) or http(s).",
    ),
});
export const leaderboardConfigPatchSchema = z.object({
  enabled: z.boolean().optional(),
  maintenanceMessage: z.string().trim().min(1).max(400).optional(),
  seasonTitle: z.string().trim().min(1).max(120).optional(),
  seasonSubtitle: z.string().trim().min(1).max(260).optional(),
  announcementBanner: z.string().trim().max(280).optional(),
  announcementSeverity: z.enum(["info", "promo", "warning"]).optional(),
  announcementLinkUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .refine(
      (v) => !v || v.startsWith("/") || v.startsWith("https://") || v.startsWith("http://"),
      "Banner link must start with /, https://, or http://.",
    ),
  announcementStartsAt: z.string().trim().max(64).optional(),
  announcementEndsAt: z.string().trim().max(64).optional(),
  hallOfFameEnabled: z.boolean().optional(),
  visiblePeriods: z
    .object({
      weekly: z.boolean(),
      monthly: z.boolean(),
      yearly: z.boolean(),
      university: z.boolean(),
    })
    .optional(),
  showPrizes: z.boolean().optional(),
  showReadingTime: z.boolean().optional(),
  showEtbEstimate: z.boolean().optional(),
  showUniversityFilter: z.boolean().optional(),
  showTrackFilter: z.boolean().optional(),
  maxRows: z.number().int().min(10).max(500).optional(),
  minXpToRank: z.number().int().min(0).max(1_000_000).optional(),
  minReadingSecondsToRank: z.number().int().min(0).max(3_600_000).optional(),
  minUniversityStudents: z.number().int().min(1).max(100).optional(),
  excludeStaff: z.boolean().optional(),
  excludeTestAccounts: z.boolean().optional(),
  countedReasons: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(60)
        .regex(/^[a-z0-9_]+$/),
    )
    .max(50)
    .optional(),
  excludedUserIds: z.array(z.string().trim().min(1).max(120)).max(1000).optional(),
  tracks: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        label: z.string().trim().min(1).max(60),
        keywords: z.array(z.string().trim().min(1).max(40)).max(20),
      }),
    )
    .max(12)
    .optional(),
  prizes: z
    .object({
      tagline: z.string().trim().min(1).max(140),
      description: z.string().trim().min(1).max(320),
      prizes: z.array(leaderboardPrizeSchema).min(1).max(20),
    })
    .optional(),
});
export const adminLeaderboardOverviewSchema = z.object({
  period: z.enum(["weekly", "monthly", "yearly"]).optional(),
  rangeDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
});
export const adminToggleLeaderboardUserSchema = z.object({
  userId: z.string().trim().min(1).max(120),
  action: z.enum(["exclude", "include", "mark_test", "unmark_test"]),
});
export const adminLeaderboardStandingsSchema = z.object({
  period: z.enum(["weekly", "monthly", "yearly"]).optional(),
  search: z.string().trim().max(120).optional(),
  status: z
    .enum(["all", "eligible", "excluded", "test", "ineligible", "missing_uni", "missing_dept"])
    .optional(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
  sortBy: z.enum(["rank", "xp", "seconds", "name"]).optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
});
export const adminBulkLeaderboardUsersSchema = z.object({
  userIds: z.array(z.string().trim().min(1).max(120)).min(1).max(200),
  action: z.enum(["exclude", "include", "mark_test", "unmark_test"]),
});
export const adminExportLeaderboardCsvSchema = z.object({
  period: z.enum(["weekly", "monthly", "yearly"]).optional(),
  search: z.string().trim().max(120).optional(),
  status: z
    .enum(["all", "eligible", "excluded", "test", "ineligible", "missing_uni", "missing_dept"])
    .optional(),
});
export const adminLeaderboardStudentDetailSchema = z.object({
  userId: z.string().trim().min(1).max(120),
  period: z.enum(["weekly", "monthly", "yearly"]).optional(),
});
export const adminPreviewLeaderboardRulesSchema = z.object({
  period: z.enum(["weekly", "monthly", "yearly"]).optional(),
  patch: leaderboardConfigPatchSchema,
});
export const adminLeaderboardAuditSchema = z.object({
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
  action: z.enum(["all", "config", "user", "bulk", "snapshot", "prize"]).optional(),
});
export const adminCreateLeaderboardSnapshotSchema = z.object({
  period: z.enum(["weekly", "monthly", "yearly"]),
  label: z.string().trim().min(2).max(120),
  topN: z.number().int().min(3).max(50).optional(),
});
export const adminUpdatePrizeAwardSchema = z.object({
  awardId: z.string().uuid(),
  status: z.enum(["pending", "contacted", "fulfilled", "forfeited"]),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});
export const adminSnapshotIdSchema = z.object({
  snapshotId: z.string().uuid(),
});
export const adminAwardSnapshotBonusSchema = z.object({
  awardId: z.string().uuid(),
  amount: z.number().int().min(1).max(RULES.maxAdminAdjustXp),
});

// ── Profile Frames Catalog ──────────────────────────────────────────────────

export const FRAME_RARITIES = ["COMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC", "SSR"] as const;
export const FRAME_THEMES = [
  "seedling",
  "compass",
  "lightning",
  "mortarboard",
  "diploma",
  "tome",
  "crown",
  "platinum-cap",
  "phoenix-sun",
  "shield",
  "sword-quill",
  "diamond-star",
  "quantum-brain",
  "eternal-torch",
  "trophy-cup",
  "laurel-crown",
] as const;
export const FRAME_COLLECTIONS_ENUM = [
  "foundations",
  "honors",
  "ethiopian-royal",
  "celestial",
  "achievement-exclusives",
  "apex",
] as const;

export const frameHexColorSchema = z
  .string()
  .trim()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Use a valid hex color like #f59e0b.");

export const profileFrameSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(2, "Frame ID must be at least 2 characters.")
      .max(64, "Frame ID must be 64 characters or fewer.")
      .regex(
        /^[a-z0-9][a-z0-9-]*$/,
        "Frame ID may only contain lowercase letters, numbers, and hyphens.",
      ),
    name: z.string().trim().min(2, "Enter a frame name.").max(80),
    rarity: z.enum(FRAME_RARITIES),
    description: z.string().trim().max(400),
    type: z.enum(["xp", "achievement"]),
    theme: z.enum(FRAME_THEMES),
    themeLabel: z.string().trim().min(2, "Enter an insignia subtitle.").max(100),
    price: z.number().int().min(100).max(5_000_000).optional(),
    requirement: z
      .object({
        label: z.string().trim().min(2, "Enter a requirement label.").max(120),
        description: z.string().trim().min(2, "Enter requirement details.").max(300),
      })
      .optional(),
    active: z.boolean().optional(),
    collection: z.enum(FRAME_COLLECTIONS_ENUM).optional(),
    tagline: z.string().trim().max(120).optional(),
    editionLabel: z.string().trim().max(40).optional(),
    accentHex: frameHexColorSchema.optional(),
    featured: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .superRefine((frame, ctx) => {
    if (frame.type === "xp") {
      if (typeof frame.price !== "number" || !Number.isFinite(frame.price) || frame.price < 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["price"],
          message: "XP frames require a price of at least 100 XP.",
        });
      }
    } else if (!frame.requirement) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requirement"],
        message: "Achievement frames require a milestone label and description.",
      });
    }
  });

export const framesCatalogSchema = z
  .array(profileFrameSchema)
  .min(1, "Keep at least one profile frame in the catalog.")
  .max(200, "Maximum of 200 profile frames allowed.")
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach((item, idx) => {
      if (seen.has(item.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [idx, "id"],
          message: `Duplicate frame ID "${item.id}".`,
        });
      }
      seen.add(item.id);
    });
  });
