/**
 * Single source of truth for Role-Based Admin Console access. Pure shared code (browser + server).
 * Server functions still enforce exact permissions independently on every call.
 */
import type { AdminSection } from "../admin-types";
import { roleCan, type Permission, type Role } from "./constants";

export const ROLE_RANK: Record<Role, number> = {
  student: 0,
  contributor: 1,
  author: 2,
  payment_manager: 2,
  content_manager: 3,
  editor: 3,
  admin: 4,
  superadmin: 5,
};

/** Roles permitted to open the /admin console (each still limited to its allowed sections). */
export const CONSOLE_ROLES: readonly Role[] = [
  "superadmin",
  "admin",
  "editor",
  "content_manager",
  "payment_manager",
  "author",
] as const;

export function isConsoleRole(role: string | null | undefined): boolean {
  return (
    role === "superadmin" ||
    role === "admin" ||
    role === "editor" ||
    role === "content_manager" ||
    role === "payment_manager" ||
    role === "author"
  );
}

/**
 * Required permission(s) to open each /admin section. Multiple entries = ANY one grants access.
 * `payment_manager` is strictly scoped to `withdrawals` only.
 */
export const SECTION_PERMISSIONS: Record<AdminSection, readonly Permission[]> = {
  overview: ["article.manage", "article.write", "exam.manage", "analytics.view", "users.manage"],
  students: ["users.manage"],
  roles: ["users.manage"],
  broadcasts: ["users.manage"],
  analytics: ["analytics.view"],
  content: ["article.manage", "exam.manage"],
  categories: ["taxonomy.manage"],
  exams: ["exam.manage"],
  exitExams: ["exam.manage"],
  aiStudy: ["academics.manage"],
  siteContent: ["academics.manage"],
  blog: ["article.manage", "article.write"],
  pastExams: ["exam.manage", "submissions.review"],
  rewards: ["settings.manage"],
  leaderboard: ["settings.manage"],
  withdrawals: ["payments.manage"],
  referrals: ["settings.manage"],
  certificates: ["settings.manage"],
  frames: ["settings.manage"],
  ads: ["promo.manage"],
  inquiries: ["promo.manage", "users.manage"],
  appearance: ["theme.manage"],
  integrations: ["settings.manage"],
  moderation: ["comment.moderate", "report.manage"],
  settings: ["settings.manage"],
  tests: ["audit.view"],
};

/** The "Academics & Content" sidebar group: everything a `content_manager` may open. */
export const ACADEMIC_SECTIONS: readonly AdminSection[] = [
  "content",
  "categories",
  "exams",
  "exitExams",
  "aiStudy",
  "siteContent",
  "blog",
  "pastExams",
];

export function canAccessAdminSection(
  role: Role | string | null | undefined,
  section: AdminSection,
): boolean {
  if (!isConsoleRole(role)) return false;
  const r = role as Role;
  // Its article and exam permissions would also match the overview, which shows students and money.
  if (r === "content_manager" && section === "overview")
    return roleCan(r, "analytics.view") || roleCan(r, "users.manage");
  const req = SECTION_PERMISSIONS[section];
  if (!req || req.length === 0) return true;
  return req.some((perm) => roleCan(r, perm));
}

export function allowedAdminSections(role: Role | string | null | undefined): AdminSection[] {
  return (Object.keys(SECTION_PERMISSIONS) as AdminSection[]).filter((s) =>
    canAccessAdminSection(role, s),
  );
}

export function firstAllowedAdminSection(role: Role | string | null | undefined): AdminSection {
  return allowedAdminSections(role)[0] ?? "overview";
}
