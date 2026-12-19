import { BookOpen, ClipboardList, Gift, Share2, TrendingUp, UserPlus, Wallet } from "lucide-react";

import type { UserStatus } from "@/lib/admin-types";
import type { WithdrawalRequest } from "@/lib/withdrawal-data";

export const engagementChartConfig = {
  active: { label: "Active users", color: "#2563EB" },
  exams: { label: "Exams taken", color: "#10B981" },
};

export const subjectChartConfig = {
  count: { label: "Completions", color: "#2563EB" },
};

export const readingChartConfig = {
  hours: { label: "Reading hours", color: "oklch(0.60 0.20 285)" },
};

export const xpChartConfig = {
  issued: { label: "XP issued", color: "oklch(0.60 0.19 245)" },
  redeemed: { label: "XP redeemed", color: "oklch(0.64 0.18 160)" },
};

export const statusStyles: Record<UserStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  pending: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  suspended: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

export const activityIcons = {
  user: UserPlus,
  reward: Gift,
  exam: ClipboardList,
  content: BookOpen,
  moderation: TrendingUp,
  referral: Share2,
  withdrawal: Wallet,
};

export const quickActions = [
  { key: "addStudent" as const, label: "Add student", icon: UserPlus },
  { key: "publishExam" as const, label: "Publish exam", icon: ClipboardList },
  { key: "uploadContent" as const, label: "Upload content", icon: BookOpen },
  { key: "createReward" as const, label: "Create reward", icon: Gift },
];

export const withdrawalStatusStyles: Record<WithdrawalRequest["status"], string> = {
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25",
  approved: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25",
  paid: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
};
