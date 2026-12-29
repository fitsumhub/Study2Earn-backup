/**
 * Shared schemas & labels for the Admin Broadcast Notification System.
 * Pure browser + server code — no server imports.
 */
import { z } from "zod";

export const BROADCAST_CATEGORIES = [
  "announcement",
  "update",
  "exam",
  "reward",
  "maintenance",
] as const;
export type BroadcastCategory = (typeof BROADCAST_CATEGORIES)[number];

export const BROADCAST_AUDIENCES = [
  "all",
  "students",
  "staff",
  "role",
  "university",
  "user_ids",
] as const;
export type BroadcastAudience = (typeof BROADCAST_AUDIENCES)[number];

export const BROADCAST_CATEGORY_META: Record<
  BroadcastCategory,
  { label: string; badgeClass: string }
> = {
  announcement: {
    label: "Announcement",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  update: {
    label: "Platform Update",
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  exam: {
    label: "Exam Alert",
    badgeClass:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  },
  reward: {
    label: "Rewards & XP",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  maintenance: {
    label: "Maintenance",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
};

export const BROADCAST_AUDIENCE_META: Record<BroadcastAudience, { label: string; desc: string }> = {
  all: { label: "All active users", desc: "Every active student, contributor, and staff account" },
  students: { label: "Students only", desc: "Active student accounts only" },
  staff: { label: "Staff & Admins", desc: "Active administrators, editors, and authors" },
  role: { label: "Specific role", desc: "Target one exact platform role" },
  university: { label: "Specific university", desc: "Target students registered at one campus" },
  user_ids: { label: "Selected accounts", desc: "Target specific user IDs (e.g. Top Scholars)" },
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .nullable()
    .transform((v) => (v && v.trim() ? v.trim() : null));

export const previewBroadcastSchema = z.object({
  audience: z.enum(BROADCAST_AUDIENCES),
  targetValue: optionalText(140),
});

export const sendBroadcastSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Add a headline (at least 3 characters).")
    .max(120, "Keep the headline under 120 characters."),
  body: z
    .string()
    .trim()
    .min(10, "Write a short message (at least 10 characters).")
    .max(600, "Keep the message under 600 characters."),
  link: optionalText(300),
  category: z.enum(BROADCAST_CATEGORIES).default("announcement"),
  audience: z.enum(BROADCAST_AUDIENCES),
  targetValue: optionalText(140),
  targetUserIds: z.array(z.string().trim().min(1).max(120)).max(200).optional(),
});

export type SendBroadcastInput = z.input<typeof sendBroadcastSchema>;

export type BroadcastDto = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  category: BroadcastCategory;
  audience: BroadcastAudience;
  targetValue: string | null;
  recipientCount: number;
  readCount: number;
  sentBy: string | null;
  sentByName: string | null;
  createdAt: string;
};

export type BroadcastUniversityOption = {
  university: string;
  count: number;
};

export type BroadcastListResponse = {
  items: BroadcastDto[];
  universities: BroadcastUniversityOption[];
};
