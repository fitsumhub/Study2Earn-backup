import type {
  AdminActivity,
  AdminContent,
  AdminExam,
  AdminReferral,
  AdminReward,
  AdminSettings,
  ModerationFlag,
} from "@/lib/admin-types";
import { buildDefaultAdminExams, mergeExamWithCourseDefaults } from "@/lib/admin-exam-data";
import { DEFAULT_BOOK_PDF } from "@/lib/book-pdfs";
import { readDeletedBookIds } from "@/lib/library-store";
import { rewards as mockRewards, libraryBooks } from "@/lib/mock-data";

const STORAGE_KEY = "study2earn-admin-data";

export type AdminStoreData = {
  exams: AdminExam[];
  rewards: AdminReward[];
  referrals: AdminReferral[];
  content: AdminContent[];
  flags: ModerationFlag[];
  settings: AdminSettings;
  activity: AdminActivity[];
};

// Earlier builds seeded invented records, and browsers that opened the console still hold them.
// Students now come from the server; these lists let the other sample entries be dropped.
const SAMPLE_FLAG_IDS = new Set(["FL-101", "FL-102", "FL-103"]);
const SAMPLE_ACTIVITY = new Set([
  "Hanna Demissie — Bahir Dar University",
  "100 ETB Airtime — Abebe Balcha",
  "Structural Analysis II — 60 questions",
  "General Physics Ch. 8 — Lecture slides attached",
  "Duplicate account report — STU-7712",
]);
const SAMPLE_REFERRAL_CODES = new Set(["ABEBE-DEMO", "DAWIT-9P4X", "HANNA-7K2M", "MERON-3F8Q"]);

const defaultSettings: AdminSettings = {
  emailAlerts: true,
  autoApprove: false,
  maxDailyExams: "5",
  defaultXpReward: "100",
  referralFriendBonus: "50",
  referralSignupXp: "50",
  referralCompleteXp: "100",
  autoApproveReferrals: false,
  withdrawalsEnabled: true,
  enabledBanks: [
    "cbe",
    "telebirr",
    "awash",
    "dashen",
    "abyssinia",
    "united",
    "nib",
    "cbo",
    "oromia",
    "lion",
    "wegagen",
    "zemen",
    "bunna",
    "berhan",
    "abay",
    "addis",
  ],
  usdtWithdrawalsEnabled: true,
  referralsEnabled: true,
};

export function buildDefaultAdminData(): AdminStoreData {
  return {
    exams: buildDefaultAdminExams(),
    rewards: mockRewards.map((r, i) => ({ ...r, id: `RW-${100 + i}`, active: true })),
    referrals: [],
    // Built-in books an admin deleted must not be re-seeded.
    content: libraryBooks
      .filter((b) => !readDeletedBookIds().has(b.id))
      .map((b) => ({
        id: b.id,
        name: b.name,
        short: b.short,
        students: "0",
        synced: true,
        published: true,
        category: b.category,
        description: b.description,
        pdfUrl: b.pdfUrl ?? "/pdfs/sample-textbook.pdf",
        pages: b.pages,
        coverUrl: b.coverUrl,
      })),
    flags: [],
    settings: defaultSettings,
    activity: [],
  };
}

function isArray<T>(value: unknown): value is T[] {
  return Array.isArray(value);
}

function mergeById<T extends { id: string }>(stored: T[], defaults: T[]): T[] {
  const storedIds = new Set(stored.map((item) => item.id));
  return [...stored, ...defaults.filter((item) => !storedIds.has(item.id))];
}

function mergeExamsByChapter(stored: AdminExam[], defaults: AdminExam[]): AdminExam[] {
  const storedKeys = new Set(
    stored.map((e) => (e.courseId && e.chapterId ? `${e.courseId}:${e.chapterId}` : e.id)),
  );
  return [
    ...stored,
    ...defaults.filter((d) => {
      const k = d.courseId && d.chapterId ? `${d.courseId}:${d.chapterId}` : d.id;
      return !storedKeys.has(k);
    }),
  ];
}

function sanitizeAdminData(partial: unknown): AdminStoreData {
  const defaults = buildDefaultAdminData();
  if (!partial || typeof partial !== "object") return defaults;

  const data = partial as Partial<AdminStoreData>;

  return {
    exams: isArray<AdminExam>(data.exams)
      ? mergeExamsByChapter(
          data.exams
            .filter((e) => e?.id && e?.title)
            // Attempt counts are counted by the server; nothing stored here is one.
            .map((e) => ({ ...mergeExamWithCourseDefaults(e as AdminExam), attempts: 0 })),
          defaults.exams,
        )
      : defaults.exams,
    rewards: isArray<AdminReward>(data.rewards)
      ? data.rewards.filter((r) => r?.id && r?.title)
      : defaults.rewards,
    referrals: isArray<AdminReferral>(data.referrals)
      ? data.referrals.filter(
          (r) => r?.id && r?.referrerName && !SAMPLE_REFERRAL_CODES.has(r.referrerCode),
        )
      : defaults.referrals,
    content: isArray<AdminContent>(data.content)
      ? mergeById(data.content, defaults.content)
          .filter((c) => c?.id && c?.name)
          .map((c) => {
            const def = defaults.content.find((d) => d.id === c.id);
            const hasLegacyPdf = !c.pdfUrl || c.pdfUrl === DEFAULT_BOOK_PDF;
            const useDefaultRealPdf =
              hasLegacyPdf && def?.pdfUrl && def.pdfUrl !== DEFAULT_BOOK_PDF;
            return {
              ...c,
              short: c.short ?? c.name.split(" ")[0],
              pages: useDefaultRealPdf ? def.pages : (c.pages ?? 180),
              category: c.category ?? "Common",
              description: c.description ?? "",
              pdfUrl: useDefaultRealPdf ? def.pdfUrl : (c.pdfUrl ?? DEFAULT_BOOK_PDF),
              published: c.published ?? true,
              // A built-in book's reader count and "not synced" mark were sample values.
              ...(def ? { students: "0", synced: true } : null),
            };
          })
      : defaults.content,
    flags: isArray<ModerationFlag>(data.flags)
      ? data.flags.filter((f) => f?.id && !SAMPLE_FLAG_IDS.has(f.id))
      : defaults.flags,
    settings:
      data.settings && typeof data.settings === "object"
        ? { ...defaults.settings, ...data.settings }
        : defaults.settings,
    activity: isArray<AdminActivity>(data.activity)
      ? data.activity.filter((a) => a?.id && a?.action && !SAMPLE_ACTIVITY.has(a.detail))
      : defaults.activity,
  };
}

/**
 * A backup file's data, checked the same way as stored data, or null when it holds none of the
 * lists a backup has. Broken entries are dropped, so a damaged file can never break the console.
 */
export function adminDataFromBackup(raw: unknown): AdminStoreData | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const lists = ["exams", "rewards", "referrals", "content", "flags", "activity"] as const;
  const data: Record<string, unknown> = {};
  for (const key of lists) {
    if (Array.isArray(source[key]))
      data[key] = source[key].filter((item) => item && typeof item === "object");
  }
  const settings = source.settings;
  if (settings && typeof settings === "object" && !Array.isArray(settings))
    data.settings = settings;
  if (Object.keys(data).length === 0) return null;
  return sanitizeAdminData({ ...readAdminData(), ...data });
}

/** What a browser nobody has edited holds. */
export const untouchedAdminData = () => sanitizeAdminData(buildDefaultAdminData());

export function readAdminData(): AdminStoreData {
  if (typeof window === "undefined") return buildDefaultAdminData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildDefaultAdminData();
    return sanitizeAdminData({ ...buildDefaultAdminData(), ...JSON.parse(raw) });
  } catch {
    return buildDefaultAdminData();
  }
}

export function writeAdminData(data: Partial<AdminStoreData>) {
  if (typeof window === "undefined") return;
  const current = readAdminData();
  const next = sanitizeAdminData({ ...current, ...data });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("admin-data-change"));
}

export function subscribeAdminData(cb: () => void) {
  window.addEventListener("admin-data-change", cb);
  return () => window.removeEventListener("admin-data-change", cb);
}

export function clearAdminData() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event("admin-data-change"));
}
