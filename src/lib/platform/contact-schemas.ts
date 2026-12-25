/**
 * Shared (browser + server) types, labels, and Zod schemas for the /contact & promotion inquiry
 * form and the admin Inquiries inbox. Nothing here imports server code.
 */
import { z } from "zod";

import { PROMO_PLACEMENTS, PROMO_PLACEMENT_LABELS } from "./constants";

export const INQUIRY_TOPICS = [
  "promotion",
  "partnership",
  "support",
  "content",
  "feedback",
  "other",
] as const;
export type InquiryTopic = (typeof INQUIRY_TOPICS)[number];

export const INQUIRY_STATUSES = ["new", "reviewing", "replied", "archived"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const INQUIRY_PLACEMENTS = [...PROMO_PLACEMENTS, "bundle", "custom"] as const;
export type InquiryPlacement = (typeof INQUIRY_PLACEMENTS)[number];

export const INQUIRY_TOPIC_META: Record<
  InquiryTopic,
  {
    label: string;
    short: string;
    am: string;
    description: string;
    badgeClass: string;
    subjectHint: string;
    messageHint: string;
  }
> = {
  promotion: {
    label: "Promotion & Ads",
    short: "Promote",
    am: "ማስታወቂያ እና ስፖንሰርሺፕ",
    description: "Sponsor banners, campus campaigns, or feature your course, brand, or channel.",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    subjectHint: "e.g., Sponsor banner for freshman physics students",
    messageHint:
      "Tell us about your product/service, target universities or audience, preferred launch dates, and any goals…",
  },
  partnership: {
    label: "University & Partnership",
    short: "Partner",
    am: "አጋርነት እና ዩኒቨርሲቲ",
    description: "Student unions, tutors, NGOs, educational publishers, or campus collaborations.",
    badgeClass:
      "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
    subjectHint: "e.g., Collaboration with DBU Student Union",
    messageHint:
      "Share details about your organization, campus, or proposed collaboration and how we can work together…",
  },
  support: {
    label: "Account & Support",
    short: "Support",
    am: "መለያ እና ድጋፍ",
    description: "Login issues, XP balance, withdrawals, badges, or bug reports.",
    badgeClass:
      "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
    subjectHint: "e.g., Question about my withdrawal request or login",
    messageHint:
      "Describe the issue, any error message you saw, and your Student ID if applicable…",
  },
  content: {
    label: "Content & Copyright",
    short: "Content",
    am: "ይዘት እና ቅጂ መብት",
    description: "Report exam errors, suggest textbooks/past papers, or request content removal.",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    subjectHint: "e.g., Correction in General Physics Ch. 3 question",
    messageHint:
      "Include the course name, book/article/exam link, and what needs updating or removal…",
  },
  feedback: {
    label: "Feedback & Ideas",
    short: "Feedback",
    am: "አስተያየት እና ሀሳብ",
    description: "Suggest new courses, features, university logos, or improvements.",
    badgeClass:
      "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
    subjectHint: "e.g., Add more Exit Exam practice sets for Engineering",
    messageHint: "Tell us what you love and what we should build or improve next…",
  },
  other: {
    label: "Other Inquiry",
    short: "Other",
    am: "ሌላ ጥያቄ",
    description: "Press, general questions, or anything that does not fit above.",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    subjectHint: "Short summary of your message",
    messageHint: "Write your message here…",
  },
};

export const INQUIRY_STATUS_LABELS: Record<
  InquiryStatus,
  { label: string; badgeClass: string }
> = {
  new: {
    label: "New",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  },
  reviewing: {
    label: "Reviewing",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  replied: {
    label: "Replied",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  archived: {
    label: "Archived",
    badgeClass:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
};

export const INQUIRY_PLACEMENT_LABELS: Record<InquiryPlacement, string> = {
  ...PROMO_PLACEMENT_LABELS,
  bundle: "Multi-placement bundle (blog + past exams)",
  custom: "Custom / Telegram / Campaign idea",
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .nullable()
    .transform((v) => (v && v.trim() ? v.trim() : null));

export const submitInquirySchema = z.object({
  topic: z.enum(INQUIRY_TOPICS),
  name: z
    .string()
    .trim()
    .min(2, "Enter your name.")
    .max(100, "Name is too long."),
  email: z
    .string()
    .trim()
    .min(3, "Enter your email address.")
    .max(254)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Enter a valid email address."),
  phone: optionalText(80),
  organization: optionalText(120),
  subject: z
    .string()
    .trim()
    .min(3, "Add a short subject line (at least 3 characters).")
    .max(140, "Subject line is too long."),
  message: z
    .string()
    .trim()
    .min(15, "Please write at least 15 characters so we can help you properly.")
    .max(3000, "Please keep your message under 3,000 characters."),
  budgetEtb: z
    .number()
    .int("Enter a whole ETB amount.")
    .min(0, "Budget cannot be negative.")
    .max(10_000_000, "Budget is too large.")
    .optional()
    .nullable(),
  placement: z.enum(INQUIRY_PLACEMENTS).optional().nullable(),
  durationDays: z
    .number()
    .int("Enter a whole number of days.")
    .min(1, "Minimum duration is 1 day.")
    .max(365, "Maximum duration is 365 days.")
    .optional()
    .nullable(),
  websiteUrl: optionalText(300),
  /** Honeypot field — real users leave it empty. */
  companyTrap: z.string().max(200).optional().nullable(),
});

export type SubmitInquiryInput = z.input<typeof submitInquirySchema>;

export const listInquiriesSchema = z.object({
  status: z.enum(INQUIRY_STATUSES).optional().nullable(),
  topic: z.enum(INQUIRY_TOPICS).optional().nullable(),
  q: z.string().trim().max(120).optional().nullable(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
});

export const updateInquirySchema = z.object({
  id: z.string().uuid(),
  status: z.enum(INQUIRY_STATUSES),
  adminNotes: optionalText(2000),
});

export type InquiryAdminDto = {
  id: string;
  refCode: string;
  topic: InquiryTopic;
  name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  subject: string;
  message: string;
  budgetEtb: number | null;
  placement: InquiryPlacement | null;
  durationDays: number | null;
  websiteUrl: string | null;
  userId: string | null;
  status: InquiryStatus;
  adminNotes: string | null;
  handledBy: string | null;
  handledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InquiryCountsDto = {
  total: number;
  newCount: number;
  reviewingCount: number;
  repliedCount: number;
  promotionCount: number;
};

export type InquiryListResponse = {
  items: InquiryAdminDto[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  counts: InquiryCountsDto;
};
