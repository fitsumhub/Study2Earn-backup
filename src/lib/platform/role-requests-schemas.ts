/**
 * Shared schemas and metadata for the user role-request workflow and Admin RBAC management.
 * Pure browser+server code — no server imports.
 */
import { z } from "zod";

import type { Role } from "./constants";

export const REQUESTABLE_ROLES = [
  "contributor",
  "author",
  "payment_manager",
  "content_manager",
  "editor",
  "admin",
] as const;
export type RequestableRole = (typeof REQUESTABLE_ROLES)[number];

export const ROLE_REQUEST_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type RoleRequestStatus = (typeof ROLE_REQUEST_STATUSES)[number];

export const ROLE_BADGE_STYLES: Record<Role, string> = {
  superadmin:
    "bg-gradient-to-r from-amber-500/20 to-rose-500/15 text-amber-900 border-amber-400/70 font-bold dark:text-amber-200 dark:border-amber-400/50",
  admin:
    "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  editor:
    "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  content_manager:
    "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  payment_manager:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  author:
    "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  contributor:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  student:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

export const ROLE_CAPABILITIES: Record<RequestableRole, string[]> = {
  contributor: [
    "Submit articles and past exam papers for editor review",
    "Track submission status on your profile",
  ],
  author: [
    "Write and publish your own articles directly",
    "Access Blog & Articles workspace in the staff console",
    "Upload images and media for your posts",
  ],
  payment_manager: [
    "Review, approve, mark paid, and reject student withdrawals (bank & USDT)",
    "Manage payout channels, bank availability, and withdrawal limits/rates",
    "Scoped strictly to finance — no access to users, roles, content, or broadcasts",
  ],
  content_manager: [
    "Manage library content, categories, mock exams and exit exams",
    "Run AI Study, site content, blog articles and past papers",
    "No access to users, money, integrations, roles or platform settings",
  ],
  editor: [
    "Review and publish articles & student past exam submissions",
    "Manage categories, tags, ads/sponsors, and contact inquiries",
    "Moderate comments, reports, and view content analytics",
  ],
  admin: [
    "Full platform administration, users & role approvals",
    "Manage settings, rewards, withdrawals, themes, and system tests",
    "Strictly reviewed — requires approval by an existing administrator",
  ],
};

export const ROLE_REQUEST_STATUS_META: Record<
  RoleRequestStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Pending review",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  approved: {
    label: "Approved",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  rejected: {
    label: "Declined",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
  cancelled: {
    label: "Cancelled",
    badgeClass:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .nullable()
    .transform((v) => (v && v.trim() ? v.trim() : null));

export const submitRoleRequestSchema = z.object({
  requestedRole: z.enum(REQUESTABLE_ROLES),
  organization: optionalText(140),
  experience: optionalText(300),
  reason: z
    .string()
    .trim()
    .min(20, "Please explain why you need this role (at least 20 characters).")
    .max(2000, "Keep your explanation under 2,000 characters."),
});

export type SubmitRoleRequestInput = z.input<typeof submitRoleRequestSchema>;

export const listRoleRequestsSchema = z.object({
  status: z.enum(ROLE_REQUEST_STATUSES).optional().nullable(),
  role: z.enum(REQUESTABLE_ROLES).optional().nullable(),
  q: z.string().trim().max(120).optional().nullable(),
});

export const reviewRoleRequestSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reviewNote: optionalText(1000),
});

export type RoleRequestDto = {
  id: string;
  refCode: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  userUniversity?: string | null;
  requestedRole: RequestableRole;
  currentRole: Role;
  organization: string | null;
  experience: string | null;
  reason: string;
  status: RoleRequestStatus;
  reviewerId: string | null;
  reviewerName?: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RoleCountsDto = {
  pendingRequests: number;
  superadmins: number;
  admins: number;
  editors: number;
  paymentManagers: number;
  contentManagers: number;
  authors: number;
  contributors: number;
  students: number;
};

export type RoleRequestsListResponse = {
  items: RoleRequestDto[];
  counts: RoleCountsDto;
};

// ── Superadmin-managed RBAC ON/OFF policy ───────────────────────────────────

export const TOGGLEABLE_CONSOLE_ROLES = [
  "admin",
  "editor",
  "content_manager",
  "payment_manager",
  "author",
] as const;
export type ToggleableConsoleRole = (typeof TOGGLEABLE_CONSOLE_ROLES)[number];

export type RbacPolicyDto = {
  roleRequestsEnabled: boolean;
  roleRequestsClosedMessage: string;
  requestableRoles: Record<RequestableRole, boolean>;
  consoleAccess: Record<ToggleableConsoleRole, boolean>;
};

export const DEFAULT_RBAC_POLICY: RbacPolicyDto = {
  roleRequestsEnabled: true,
  roleRequestsClosedMessage:
    "Role upgrade requests are currently paused. Please check back later or contact support.",
  requestableRoles: {
    contributor: true,
    author: true,
    payment_manager: true,
    content_manager: true,
    editor: true,
    admin: true,
  },
  consoleAccess: {
    admin: true,
    editor: true,
    payment_manager: true,
    content_manager: true,
    author: true,
  },
};

export const saveRbacPolicySchema = z.object({
  roleRequestsEnabled: z.boolean(),
  roleRequestsClosedMessage: z
    .string()
    .trim()
    .min(5, "Enter a brief message for users when requests are paused.")
    .max(300, "Keep the message under 300 characters."),
  requestableRoles: z.object({
    contributor: z.boolean(),
    author: z.boolean(),
    payment_manager: z.boolean(),
    content_manager: z.boolean(),
    editor: z.boolean(),
    admin: z.boolean(),
  }),
  consoleAccess: z.object({
    admin: z.boolean(),
    editor: z.boolean(),
    payment_manager: z.boolean(),
    content_manager: z.boolean(),
    author: z.boolean(),
  }),
});
