import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { ContentFormData } from "@/components/admin/forms/content-form";
import { formToContent } from "@/components/admin/forms/content-form";
import type { ExamFormData } from "@/components/admin/forms/exam-form";
import { formToExam } from "@/components/admin/forms/exam-form";
import type { RewardFormData } from "@/components/admin/forms/reward-form";
import { formToReward } from "@/components/admin/forms/reward-form";
import { ADMIN_KEY, useAdminStudents } from "@/hooks/use-admin-records";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIntegrity } from "@/hooks/use-integrity";
import { useAdminWithdrawals } from "@/hooks/use-withdrawals";
import { firstAllowedAdminSection } from "@/lib/platform/admin-access";
import { errorMessage, unwrap } from "@/lib/api/client";
import { adminMessageStudentFn } from "@/lib/api/admin-stats.functions";
import { adminUpdateUserFn } from "@/lib/api/auth.functions";
import { adminAdjustXpFn } from "@/lib/api/money.functions";
import { newRequestKey } from "@/lib/request-key";
import { csvRow } from "@/lib/csv";
import {
  adminDataFromBackup,
  buildDefaultAdminData,
  readAdminData,
  writeAdminData,
} from "@/lib/admin-store";
import { useCmsBadges } from "@/components/cms/cms-shell";
import { mayLeaveStudio } from "@/components/studio/studio-nav";
import {
  markBooksDeleted,
  readDeletedBookIds,
  readLibraryCatalog,
  unmarkBooksDeleted,
  writeLibraryCatalog,
} from "@/lib/library-store";
import { cloneLocalFile, deleteLocalFile, isLocalFileUrl } from "@/lib/media-store";
import { libraryBooks, type LibraryBook } from "@/lib/mock-data";
import { getCourseById } from "@/lib/exam-data";
import { buildCustomCourses, registerCustomCourses } from "@/lib/custom-courses";
import { isBuiltInExam } from "@/lib/admin-exam-data";
import { ADMIN_DATA_REPLACED_EVENT, hasUnsavedChanges, saveChanges } from "@/lib/publish-client";
import {
  getExamPlacementError,
  getMaxChapterXp,
  summarizeBlockingReasons,
} from "@/lib/exam-quality";
import {
  resolveEffectiveExamQuality,
  type ServerBankReportsMap,
} from "@/hooks/use-admin-exam-banks";
import {
  sectionMeta,
  type AdminActivity,
  type AdminContent,
  type AdminExam,
  type AdminNotification,
  type AdminReferral,
  type AdminReward,
  type AdminSection,
  type AdminSettings,
  type AdminUser,
  type EditEntity,
  type ModerationFlag,
  type QuickAction,
} from "@/lib/admin-types";

const BUILT_IN_BOOK_IDS = new Set(libraryBooks.map((b) => b.id));
/** What the Settings page edits. Its Save button publishes these and nothing else. */
const SETTINGS_SLICES = ["admin.settings", "coming-soon"] as const;

function nextId(prefix: string, items: { id: string }[], extraIds: Iterable<string> = []) {
  const all = [...items.map((i) => String(i?.id ?? "")), ...extraIds];
  const nums = all.map((id) => parseInt(id.replace(/\D/g, ""), 10)).filter((n) => !Number.isNaN(n));
  const next = (nums.length ? Math.max(...nums) : 8800) + 1;
  return `${prefix}-${next}`;
}

function nextBookId(items: { id: string }[]) {
  const deletedBkIds = [...readDeletedBookIds()].filter((id) => id.startsWith("BK-"));
  return nextId("BK", items, deletedBkIds);
}

function isMediaPointerInUse(
  pointer: string | undefined,
  items: Pick<AdminContent, "pdfUrl" | "coverUrl">[],
) {
  if (!isLocalFileUrl(pointer)) return true;
  return items.some((c) => c.pdfUrl === pointer || c.coverUrl === pointer);
}

/**
 * Mirror an admin content item into the shared library catalog so uploads,
 * edits, covers, and publish toggles show up for students immediately.
 * Catalog fields only — each student's own progress/XP lives in a separate
 * per-user store and is untouched by catalog edits.
 */
function syncContentToLibrary(item: AdminContent) {
  const books = readLibraryCatalog();
  const idx = books.findIndex((b) => b.id === item.id);
  const shared = {
    name: item.name,
    short: item.short,
    students: item.students,
    category: item.category,
    description: item.description,
    pages: item.pages,
    pdfUrl: item.pdfUrl,
    coverUrl: item.coverUrl,
    published: item.published,
  };
  if (idx >= 0) {
    const prev = books[idx];
    books[idx] = { ...prev, ...shared };
  } else {
    const book: LibraryBook = {
      id: item.id,
      ...shared,
      tint: "from-slate-100 to-slate-50",
      progress: 0,
      xpEarned: 0,
      rating: 4.5,
    };
    books.unshift(book);
  }
  writeLibraryCatalog(books);
}

function removeContentFromLibrary(item: AdminContent, remainingItems: AdminContent[]) {
  // Only built-in books are merged back from defaults on read; tombstoning custom BK-* IDs
  // would collide if the same ID is ever created again.
  if (BUILT_IN_BOOK_IDS.has(item.id)) {
    markBooksDeleted([item.id]);
  }
  writeLibraryCatalog(readLibraryCatalog().filter((b) => b.id !== item.id));
  // Clean up any browser-stored uploads that no remaining book still references.
  if (isLocalFileUrl(item.pdfUrl) && !isMediaPointerInUse(item.pdfUrl, remainingItems)) {
    deleteLocalFile(item.pdfUrl);
  }
  if (isLocalFileUrl(item.coverUrl) && !isMediaPointerInUse(item.coverUrl, remainingItems)) {
    deleteLocalFile(item.coverUrl);
  }
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function useAdminDashboard() {
  const queryClient = useQueryClient();
  const { ready: accessReady, role, canAccess } = useAdminAccess();
  const { events: integrityEvents, resolveAll: resolveAllIntegrityEvents } = useIntegrity();
  const {
    all: withdrawals,
    pendingCount: pendingWithdrawals,
    approveWithdrawal,
    rejectWithdrawal,
    markPaid,
    bulkApprove,
    bulkMarkPaid,
    bulkReject,
  } = useAdminWithdrawals();

  // Lazy: building defaults constructs every course question bank — far too
  // heavy to re-run on every render (it used to run per search keystroke).
  const [defaults] = useState(buildDefaultAdminData);

  const [section, setSection] = useState<AdminSection>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const { students: users, loading: usersLoading, error: usersError } = useAdminStudents();
  const [activity, setActivity] = useState<AdminActivity[]>(defaults.activity);
  const [readNotices, setReadNotices] = useState<ReadonlySet<string>>(() => new Set());
  const [exams, setExams] = useState<AdminExam[]>(defaults.exams);
  const [rewards, setRewards] = useState<AdminReward[]>(defaults.rewards);
  const [referrals, setReferrals] = useState<AdminReferral[]>(defaults.referrals);
  const [content, setContent] = useState<AdminContent[]>(defaults.content);
  const [flags, setFlags] = useState<ModerationFlag[]>(defaults.flags);
  const [settings, setSettings] = useState<AdminSettings>(defaults.settings);
  const [storeReady, setStoreReady] = useState(false);
  // Review queues come from the server; skip polling when the role has no CMS/admin queues.
  const hasCmsQueues =
    canAccess("blog") || canAccess("pastExams") || canAccess("inquiries") || canAccess("roles");
  const queues = useCmsBadges(accessReady && hasCmsQueues);
  const counts = queues.data?.access ? queues.data : null;
  const pendingPastExams = counts && "pendingExams" in counts ? Number(counts.pendingExams) : 0;
  const pendingBlogPosts =
    counts && "pendingArticles" in counts ? Number(counts.pendingArticles) : 0;
  const newInquiries = counts && "newInquiries" in counts ? Number(counts.newInquiries ?? 0) : 0;
  const pendingRoleRequests =
    counts && "pendingRoleRequests" in counts ? Number(counts.pendingRoleRequests ?? 0) : 0;

  const [activeDialog, setActiveDialog] = useState<QuickAction | null>(null);
  const [editEntity, setEditEntity] = useState<EditEntity | null>(null);
  const [profileUser, setProfileUser] = useState<AdminUser | null>(null);
  const [messageUser, setMessageUser] = useState<AdminUser | null>(null);
  const [suspendUser, setSuspendUser] = useState<AdminUser | null>(null);
  const [adjustPointsUser, setAdjustPointsUser] = useState<AdminUser | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [examManagerMode, setExamManagerMode] = useState<"create" | "edit" | null>(null);
  const [managingExam, setManagingExam] = useState<AdminExam | null>(null);
  const [examManagerPreset, setExamManagerPreset] = useState<Partial<ExamFormData> | null>(null);
  const [examManagerInitialTab, setExamManagerInitialTab] = useState<
    "details" | "questions" | "preview"
  >("details");

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  useEffect(() => {
    const stored = readAdminData();
    setActivity(stored.activity);
    setExams(stored.exams);
    setRewards(stored.rewards);
    setReferrals(stored.referrals);
    setContent(stored.content);
    setFlags(stored.flags);
    setSettings(stored.settings);
    setStoreReady(true);

    try {
      const url = new URL(window.location.href);
      const rawParam = url.searchParams.get("section") ?? url.searchParams.get("sectin");
      const param = rawParam === "site" ? "siteContent" : rawParam;
      if (param && param in sectionMeta) {
        setSection(param as AdminSection);
        if (url.searchParams.get("section") !== param) {
          url.searchParams.delete("sectin");
          url.searchParams.set("section", param);
          window.history.replaceState({}, "", url);
        }
      }
    } catch {
      // Ignore URL read issues
    }
  }, []);

  useEffect(() => {
    // storeReady: on the first render `section` has not been read from the address yet.
    if (!storeReady || !accessReady || !role) return;
    if (!canAccess(section)) {
      const next = firstAllowedAdminSection(role);
      setSection(next);
      try {
        const url = new URL(window.location.href);
        url.search = next === "overview" ? "" : `?section=${next}`;
        window.history.replaceState({}, "", url.toString());
      } catch {
        // Ignore URL update errors
      }
    }
  }, [storeReady, accessReady, role, section, canAccess]);

  const skipNextPersistRef = useRef(false);

  useEffect(() => {
    if (!storeReady) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    writeAdminData({ exams, rewards, referrals, content, flags, settings, activity });
  }, [storeReady, exams, rewards, referrals, content, flags, settings, activity]);

  // Reload in-memory dashboard state when discard()/pull()/server-revert replaces localStorage.
  useEffect(() => {
    const reloadFromStorage = () => {
      const stored = readAdminData();
      skipNextPersistRef.current = true;
      setActivity(stored.activity);
      setExams(stored.exams);
      setRewards(stored.rewards);
      setReferrals(stored.referrals);
      setContent(stored.content);
      setFlags(stored.flags);
      setSettings(stored.settings);
    };
    window.addEventListener(ADMIN_DATA_REPLACED_EVENT, reloadFromStorage);
    return () => window.removeEventListener(ADMIN_DATA_REPLACED_EVENT, reloadFromStorage);
  }, []);

  const openIntegrityEvents = useMemo(
    () => integrityEvents.filter((e) => e.status === "auto").length,
    [integrityEvents],
  );
  const openFlags = useMemo(
    () => flags.filter((f) => f.status === "open").length + openIntegrityEvents,
    [flags, openIntegrityEvents],
  );
  const unsyncedContent = useMemo(() => content.filter((c) => !c.synced).length, [content]);
  const draftExams = useMemo(
    () =>
      exams.filter(
        (e) => !e.published && !e.archived && getCourseById(e.courseId)?.level !== "exit",
      ).length,
    [exams],
  );
  const draftExitExams = useMemo(
    () =>
      exams.filter(
        (e) => !e.published && !e.archived && getCourseById(e.courseId)?.level === "exit",
      ).length,
    [exams],
  );
  // Referrals are credited automatically now, so there is no approval queue.
  const pendingReferrals = 0;

  const navBadges = useMemo(
    () => ({
      students: 0,
      moderation: openFlags,
      content: unsyncedContent,
      exams: draftExams,
      exitExams: draftExitExams,
      blog: pendingBlogPosts,
      pastExams: pendingPastExams,
      rewards: 0,
      withdrawals: pendingWithdrawals,
      referrals: pendingReferrals,
      inquiries: newInquiries,
      roleRequests: pendingRoleRequests,
    }),
    [
      openFlags,
      unsyncedContent,
      draftExams,
      draftExitExams,
      pendingBlogPosts,
      pendingPastExams,
      pendingWithdrawals,
      pendingReferrals,
      newInquiries,
      pendingRoleRequests,
    ],
  );

  const notifications = useMemo(() => {
    const waiting: Array<[AdminNotification["section"], number, string, string]> = [
      ["withdrawals", pendingWithdrawals, "Withdrawal requests", "awaiting approval"],
      ["roles", pendingRoleRequests, "Role access requests", "pending admin review"],
      ["inquiries", newInquiries, "Contact & promo inquiries", "unread"],
      ["pastExams", pendingPastExams, "Past papers", "awaiting review"],
      ["blog", pendingBlogPosts, "Articles", "awaiting review"],
      ["moderation", openFlags, "Integrity flags", "open"],
    ];
    return waiting
      .filter(([sec, count]) => count > 0 && Boolean(sec && canAccess(sec)))
      .map(([section, count, title, state]): AdminNotification => {
        // The count is part of the id, so a queue that grows is unread again.
        const id = `${section}-${count}`;
        return { id, title, body: `${count} ${state}`, read: readNotices.has(id), section };
      });
  }, [
    pendingWithdrawals,
    pendingRoleRequests,
    newInquiries,
    pendingPastExams,
    pendingBlogPosts,
    openFlags,
    readNotices,
    canAccess,
  ]);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const pushActivity = useCallback((entry: Omit<AdminActivity, "id">) => {
    const at = new Date().toISOString();
    setActivity((prev) => [{ ...entry, at, id: nextId("act", prev) }, ...prev].slice(0, 20));
  }, []);

  const handleApproveWithdrawal = useCallback(
    async (id: string) => {
      const req = withdrawals.find((w) => w.id === id);
      if (!req) return;
      const result = await approveWithdrawal(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const target =
        req.method === "usdt" ? `Binance UID ${req.binanceUid ?? "—"}` : req.bankName || "Bank";
      pushActivity({
        time: "Just now",
        action: "Withdrawal approved",
        detail: `${req.userName} — ${req.amountEtb.toLocaleString()} ETB to ${target}`,
        type: "reward",
      });
      toast.success(`Withdrawal approved for ${req.userName}`, {
        description: `${req.amountEtb.toLocaleString()} ETB → ${target}`,
      });
    },
    [withdrawals, approveWithdrawal, pushActivity],
  );

  const handleRejectWithdrawal = useCallback(
    async (id: string, note?: string) => {
      const req = withdrawals.find((w) => w.id === id);
      if (!req) return;
      const result = await rejectWithdrawal(id, note);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      pushActivity({
        time: "Just now",
        action: "Withdrawal rejected",
        detail: `${req.userName} — ${req.amountEtb} ETB`,
        type: "reward",
      });
      toast.success(`Withdrawal rejected for ${req.userName}`);
    },
    [withdrawals, rejectWithdrawal, pushActivity],
  );

  const handleMarkPaid = useCallback(
    async (id: string, transactionReference?: string, note?: string) => {
      const req = withdrawals.find((w) => w.id === id);
      if (!req) return;
      const result = await markPaid(id, transactionReference, note);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const target =
        req.method === "usdt" ? `Binance UID ${req.binanceUid}` : req.bankName || "Bank";
      pushActivity({
        time: "Just now",
        action: "Withdrawal paid",
        detail: `${req.amountEtb} ETB sent to ${target}${transactionReference ? ` (Ref: ${transactionReference})` : ""}`,
        type: "reward",
      });
      toast.success(`Marked as paid — ${req.amountEtb} ETB to ${target}`);
    },
    [withdrawals, markPaid, pushActivity],
  );

  const handleBulkApproveWithdrawals = useCallback(
    async (ids: string[]) => {
      const result = await bulkApprove(ids);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      pushActivity({
        time: "Just now",
        action: "Bulk withdrawals approved",
        detail: `Approved ${result.count} withdrawal requests`,
        type: "reward",
      });
      toast.success(`Approved ${result.count} withdrawal requests`);
    },
    [bulkApprove, pushActivity],
  );

  const handleBulkMarkPaidWithdrawals = useCallback(
    async (ids: string[], batchRef?: string) => {
      const result = await bulkMarkPaid(ids, batchRef);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      pushActivity({
        time: "Just now",
        action: "Bulk withdrawals paid",
        detail: `Disbursed ${result.count} requests${batchRef ? ` (Batch: ${batchRef})` : ""}`,
        type: "reward",
      });
      toast.success(`Disbursed ${result.count} withdrawal requests`);
    },
    [bulkMarkPaid, pushActivity],
  );

  const handleBulkRejectWithdrawals = useCallback(
    async (ids: string[], note?: string) => {
      const result = await bulkReject(ids, note);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      pushActivity({
        time: "Just now",
        action: "Bulk withdrawals rejected",
        detail: `Rejected ${result.count} withdrawal requests`,
        type: "reward",
      });
      toast.success(`Rejected ${result.count} withdrawal requests`);
    },
    [bulkReject, pushActivity],
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        u.university.toLowerCase().includes(q) ||
        u.program.toLowerCase().includes(q),
    );
  }, [users, searchQuery]);

  const filteredContent = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return content;
    return content.filter((c) => c.name.toLowerCase().includes(q));
  }, [content, searchQuery]);

  const getReferralXp = useCallback(
    (kind: "signup" | "complete") => {
      const raw = kind === "signup" ? settings.referralSignupXp : settings.referralCompleteXp;
      const parsed = parseInt(raw, 10);
      return Number.isNaN(parsed) ? (kind === "signup" ? 50 : 100) : parsed;
    },
    [settings.referralSignupXp, settings.referralCompleteXp],
  );

  const markReferralSignedUp = useCallback(
    (id: string) => {
      const xp = getReferralXp("signup");
      const target = referrals.find((r) => r.id === id && r.status === "pending");
      if (!target) return;
      setReferrals((prev) =>
        prev.map((r) =>
          r.id === id && r.status === "pending"
            ? { ...r, status: "signed_up" as const, xpAwarded: xp }
            : r,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Referral signup confirmed",
        detail: `${target.referredName} via ${target.referrerName}`,
        type: "referral",
      });
      toast.success(`Signup confirmed for ${target.referredName}`, {
        description: `${xp} XP queued for ${target.referrerName}`,
      });
    },
    [referrals, getReferralXp, pushActivity],
  );

  const approveReferral = useCallback(
    (id: string) => {
      const xp = getReferralXp("complete");
      const target = referrals.find((r) => r.id === id && r.status !== "completed");
      if (!target) return;
      setReferrals((prev) =>
        prev.map((r) =>
          r.id === id && r.status !== "completed"
            ? { ...r, status: "completed" as const, xpAwarded: xp }
            : r,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Referral bonus approved",
        detail: `${target.referrerName} — ${xp} XP for ${target.referredName}`,
        type: "referral",
      });
      toast.success(`Referral approved for ${target.referrerName}`, {
        description: `${xp} XP awarded`,
      });
    },
    [referrals, getReferralXp, pushActivity],
  );

  const rejectReferral = useCallback(
    (id: string) => {
      const ref = referrals.find((r) => r.id === id);
      if (!ref) return;
      setReferrals((prev) => prev.filter((r) => r.id !== id));
      pushActivity({
        time: "Just now",
        action: "Referral rejected",
        detail: `${ref.referredName} — ${ref.referrerName}`,
        type: "referral",
      });
      toast.success("Referral removed");
    },
    [referrals, pushActivity],
  );

  const deleteReferral = useCallback(
    (id: string) => {
      const ref = referrals.find((r) => r.id === id);
      if (!ref) return;
      setReferrals((prev) => prev.filter((r) => r.id !== id));
      pushActivity({
        time: "Just now",
        action: "Referral record deleted",
        detail: `${ref.referredName}`,
        type: "referral",
      });
      toast.success("Referral record deleted");
    },
    [referrals, pushActivity],
  );

  const goToSection = useCallback((next: AdminSection, initialQuery?: string) => {
    if (!mayLeaveStudio()) return;
    setSection(next);
    setSearchQuery(initialQuery ?? "");
    try {
      const url = new URL(window.location.href);
      // Open the section at its top level: drop any open item or list filter.
      url.search = next === "overview" ? "" : `?section=${next}`;
      window.history.replaceState({}, "", url.toString());
    } catch {
      // Ignore URL update errors
    }
  }, []);

  const openEdit = useCallback((entity: EditEntity) => {
    setEditEntity(entity);
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setReadNotices(new Set(notifications.map((n) => n.id)));
    toast.success("All notifications marked as read");
  }, [notifications]);

  const openNotification = useCallback(
    (notification: AdminNotification) => {
      setReadNotices((prev) => new Set(prev).add(notification.id));
      if (notification.section) goToSection(notification.section);
      setNotificationsOpen(false);
    },
    [goToSection],
  );

  const exportReport = useCallback(
    (format: "csv" | "summary" | "withdrawals") => {
      if (format === "csv") {
        const header = csvRow(["ID", "Name", "University", "Program", "Status", "Joined", "XP"]);
        const rows = users.map((u) =>
          csvRow([u.id, u.name, u.university, u.program, u.status, u.joined, u.xp]),
        );
        downloadFile("study2earn-students.csv", [header, ...rows].join("\n"), "text/csv");
        toast.success("Student report exported as CSV");
      } else if (format === "withdrawals") {
        const header = csvRow([
          "ID",
          "Student",
          "University",
          "Method",
          "Destination",
          "Account / UID",
          "Amount ETB",
          "XP deducted",
          "Status",
          "Requested",
          "Processed",
        ]);
        const rows = withdrawals.map((w) => {
          const isUsdt = w.method === "usdt";
          return csvRow([
            w.id,
            w.userName,
            w.university,
            isUsdt ? "USDT (Binance)" : "Bank transfer",
            isUsdt ? "Binance" : (w.bankName ?? ""),
            isUsdt ? (w.binanceUid ?? "") : (w.accountNumber ?? ""),
            w.amountEtb,
            w.xpDeducted,
            w.status,
            w.requestedAt,
            w.processedAt ?? "",
          ]);
        });
        downloadFile("study2earn-withdrawals.csv", [header, ...rows].join("\n"), "text/csv");
        toast.success("Withdrawal report exported as CSV");
      } else {
        const summary = [
          "Study2Earn Platform Report",
          `Generated: ${new Date().toLocaleString()}`,
          "",
          `Total students: ${users.length}`,
          `Active: ${users.filter((u) => u.status === "active").length}`,
          `Pending: ${users.filter((u) => u.status === "pending").length}`,
          `Suspended: ${users.filter((u) => u.status === "suspended").length}`,
          `Published exams: ${exams.filter((e) => e.published).length}`,
          `Active rewards: ${rewards.filter((r) => r.active).length}`,
        ].join("\n");
        downloadFile("study2earn-summary.txt", summary, "text/plain");
        toast.success("Summary report downloaded");
      }
      pushActivity({
        time: "Just now",
        action: "Report exported",
        detail:
          format === "csv"
            ? "Student CSV download"
            : format === "withdrawals"
              ? "Withdrawal CSV download"
              : "Platform summary download",
        type: "content",
      });
    },
    [users, exams, rewards, withdrawals, pushActivity],
  );

  const publishExam = useCallback(
    (data: ExamFormData) => {
      const placementError = getExamPlacementError(data.courseId, data.chapterId);
      if (placementError) {
        toast.error(placementError);
        return;
      }
      const candidate: AdminExam = {
        ...(formToExam(data) as AdminExam),
        id: nextId("EX", exams),
        attempts: 0,
        updatedAt: new Date().toISOString(),
      };
      const serverReports = queryClient.getQueryData<ServerBankReportsMap>([
        "admin",
        "exam-bank-reports",
      ]);
      if (candidate.published) {
        const { report } = resolveEffectiveExamQuality(candidate, serverReports);
        if (!report.canPublish) {
          const reasons = summarizeBlockingReasons(report);
          toast.error(`Saved "${data.title}" as Draft — publish blocked`, {
            description: reasons.join(" · "),
          });
          candidate.published = false;
        }
      }
      setExams((prev) => [candidate, ...prev]);
      setActiveDialog(null);
      pushActivity({
        time: "Just now",
        action: candidate.published ? "Exam published" : "Exam saved as draft",
        detail: `${data.title} — ${data.questions} questions`,
        type: "exam",
      });
      if (candidate.published) toast.success(`"${data.title}" published`);
    },
    [exams, pushActivity, queryClient],
  );

  const openExamManager = useCallback(
    (
      exam?: AdminExam,
      preset?: Partial<ExamFormData>,
      initialTab?: "details" | "questions" | "preview",
    ) => {
      if (exam) {
        setManagingExam(exam);
        setExamManagerMode("edit");
        setExamManagerPreset(null);
      } else {
        setManagingExam(null);
        setExamManagerMode("create");
        setExamManagerPreset(preset ?? null);
      }
      setExamManagerInitialTab(initialTab ?? "details");
      setActiveDialog(null);
    },
    [],
  );

  const closeExamManager = useCallback(() => {
    setExamManagerMode(null);
    setManagingExam(null);
    setExamManagerPreset(null);
  }, []);

  // Keep custom courses derived from `exams` registered so getCourseById/getChapter find them.
  useEffect(() => {
    registerCustomCourses(buildCustomCourses(exams, { includeArchived: true }));
  }, [exams]);

  const saveExamManager = useCallback(
    (data: ExamFormData) => {
      const normalized = formToExam(data);
      const placementError = getExamPlacementError(normalized.courseId, normalized.chapterId);
      if (placementError) {
        toast.error(placementError);
        return;
      }
      const nowIso = new Date().toISOString();
      const serverReports = queryClient.getQueryData<ServerBankReportsMap>([
        "admin",
        "exam-bank-reports",
      ]);
      if (examManagerMode === "create") {
        const exam: AdminExam = {
          ...(normalized as AdminExam),
          id: nextId("EX", exams),
          attempts: 0,
          updatedAt: nowIso,
        };
        if (exam.published) {
          const { report } = resolveEffectiveExamQuality(exam, serverReports);
          if (!report.canPublish) {
            toast.error(`Saved "${data.title}" as Draft — cannot publish yet`, {
              description: summarizeBlockingReasons(report).join(" · "),
            });
            exam.published = false;
          }
        }
        setExams((prev) => [exam, ...prev]);
        pushActivity({
          time: "Just now",
          action: "Exam created",
          detail: `${data.title} — ${data.questionBank.length} questions in bank`,
          type: "exam",
        });
        if (exam.published || !data.published) toast.success(`"${data.title}" created`);
      } else if (managingExam) {
        const nextExam = {
          ...managingExam,
          ...formToExam(data, managingExam.id),
          attempts: managingExam.attempts,
          updatedAt: nowIso,
        } as AdminExam;
        const { report } = resolveEffectiveExamQuality(nextExam, serverReports);
        if (!managingExam.published && nextExam.published && !report.canPublish) {
          nextExam.published = false;
          toast.error(`Kept "${data.title}" as Draft — fix issues before publishing`, {
            description: summarizeBlockingReasons(report).join(" · "),
          });
        } else if (managingExam.published && nextExam.published && !report.canPublish) {
          toast.warning(`Saved live exam "${data.title}" with blocking issues`, {
            description: summarizeBlockingReasons(report).join(" · "),
          });
        } else if (!managingExam.published && nextExam.published) {
          toast.success(`"${data.title}" published`);
        } else {
          toast.success(`"${data.title}" saved`);
        }
        setExams((prev) => prev.map((e) => (e.id === managingExam.id ? nextExam : e)));
        pushActivity({
          time: "Just now",
          action: "Exam updated",
          detail: `${data.title} (${managingExam.id})`,
          type: "exam",
        });
      }
      closeExamManager();
    },
    [examManagerMode, managingExam, exams, pushActivity, closeExamManager, queryClient],
  );

  const duplicateExam = useCallback(
    (id: string) => {
      const exam = exams.find((e) => e.id === id);
      if (!exam) return;
      const copy: AdminExam = {
        ...exam,
        id: nextId("EX", exams),
        title: `${exam.title} (copy)`,
        published: false,
        archived: false,
        archivedAt: undefined,
        attempts: 0,
        updatedAt: new Date().toISOString(),
        questionBank: exam.questionBank.map((q) => ({
          ...q,
          id: `${q.id}-dup-${Date.now()}`,
        })),
      };
      setExams((prev) => [copy, ...prev]);
      toast.success("Exam duplicated as Draft");
    },
    [exams],
  );

  const bulkPublishExams = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = exams.filter((e) => idSet.has(e.id) && !e.published && !e.archived);
      if (targets.length === 0) {
        const hasArchived = exams.some((e) => idSet.has(e.id) && e.archived);
        toast.info(
          hasArchived
            ? "Restore archived exams to Draft before publishing"
            : "No draft exams in your selection",
        );
        return { published: 0, skipped: [] as { id: string; title: string; reasons: string[] }[] };
      }
      const serverReports = queryClient.getQueryData<ServerBankReportsMap>([
        "admin",
        "exam-bank-reports",
      ]);
      const publishable: AdminExam[] = [];
      const skipped: { id: string; title: string; reasons: string[] }[] = [];
      for (const exam of targets) {
        const { report } = resolveEffectiveExamQuality(exam, serverReports);
        if (report.canPublish) {
          publishable.push(exam);
        } else {
          skipped.push({
            id: exam.id,
            title: (exam.chapterTitle || exam.title || exam.id).trim(),
            reasons: summarizeBlockingReasons(report),
          });
        }
      }
      if (publishable.length > 0) {
        const okIds = new Set(publishable.map((e) => e.id));
        const nowIso = new Date().toISOString();
        setExams((prev) =>
          prev.map((e) => (okIds.has(e.id) ? { ...e, published: true, updatedAt: nowIso } : e)),
        );
        pushActivity({
          time: "Just now",
          action: "Bulk publish",
          detail: `${publishable.length} published, ${skipped.length} skipped`,
          type: "exam",
        });
        toast.success(
          `Published ${publishable.length} exam${publishable.length !== 1 ? "s" : ""}`,
          skipped.length > 0
            ? {
                description: `Skipped ${skipped.length}: ${skipped
                  .map((s) => `${s.id} (${s.reasons[0] ?? "issues"})`)
                  .join(" · ")}`,
              }
            : undefined,
        );
      } else {
        toast.error(
          `Cannot publish — all ${skipped.length} selected draft(s) have blocking issues`,
          {
            description: skipped
              .slice(0, 3)
              .map((s) => `${s.id} ${s.title}: ${s.reasons[0] ?? "issues"}`)
              .join(" · "),
          },
        );
      }
      return { published: publishable.length, skipped };
    },
    [exams, pushActivity, queryClient],
  );

  const bulkUnpublishExams = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const count = exams.filter((e) => idSet.has(e.id) && e.published).length;
      if (count === 0) return;
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) =>
          idSet.has(e.id) && e.published ? { ...e, published: false, updatedAt: nowIso } : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Bulk unpublish",
        detail: `${count} exam(s) moved to draft`,
        type: "exam",
      });
      toast.success(`Moved ${count} exam${count !== 1 ? "s" : ""} to Draft`);
    },
    [exams, pushActivity],
  );

  const bulkDeleteExams = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = exams.filter((e) => idSet.has(e.id));
      if (targets.length === 0) return;
      // Built-in chapters always come back from the catalog, so they are archived, not deleted.
      const kept = exams.filter((e) => !idSet.has(e.id));
      const archiveIds = new Set<string>();
      for (const e of targets) {
        const slotTaken = [...kept, ...targets.filter((t) => archiveIds.has(t.id))];
        if (isBuiltInExam(e, slotTaken)) archiveIds.add(e.id);
      }
      const removed = targets.length - archiveIds.size;
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev
          .filter((e) => !idSet.has(e.id) || archiveIds.has(e.id))
          .map((e) =>
            archiveIds.has(e.id) && !e.archived
              ? { ...e, published: false, archived: true, archivedAt: nowIso, updatedAt: nowIso }
              : e,
          ),
      );
      const detail = [
        removed > 0 ? `${removed} exam(s) removed` : "",
        archiveIds.size > 0 ? `${archiveIds.size} built-in exam(s) archived` : "",
      ]
        .filter(Boolean)
        .join(", ");
      pushActivity({ time: "Just now", action: "Bulk delete", detail, type: "exam" });
      if (removed > 0) toast.success(`Deleted ${removed} exam${removed !== 1 ? "s" : ""}`);
      if (archiveIds.size > 0)
        toast.info(
          `${archiveIds.size} built-in exam${archiveIds.size !== 1 ? "s were" : " was"} archived instead`,
          { description: "Built-in chapters can't be deleted. Students no longer see them." },
        );
    },
    [exams, pushActivity],
  );

  const normalizeExamsXp = useCallback(
    (ids: string[]) => {
      const maxXp = getMaxChapterXp();
      const idSet = new Set(ids);
      const count = exams.filter((e) => idSet.has(e.id) && e.xpReward > maxXp).length;
      if (count === 0) {
        toast.info(`All selected exams are already at or below ${maxXp} XP`);
        return 0;
      }
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) =>
          idSet.has(e.id) && e.xpReward > maxXp ? { ...e, xpReward: maxXp, updatedAt: nowIso } : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Exam XP normalized",
        detail: `${count} exam(s) capped to ${maxXp} XP`,
        type: "exam",
      });
      toast.success(`Set ${count} exam${count !== 1 ? "s" : ""} to ${maxXp} XP (server maximum)`);
      return count;
    },
    [exams, pushActivity],
  );

  /** Sets the XP reward on the given exams, clamped to the per-chapter maximum. */
  const addExamsBatch = useCallback(
    (items: Omit<AdminExam, "id">[], label?: string) => {
      if (items.length === 0) return [];
      const nowIso = new Date().toISOString();
      const created: AdminExam[] = [];
      let cursor = [
        ...exams
          .map((e) => parseInt(String(e.id).replace(/\D/g, ""), 10))
          .filter((n) => !Number.isNaN(n)),
      ].reduce((m, n) => Math.max(m, n), 8800);
      for (const item of items) {
        cursor += 1;
        created.push({
          ...item,
          id: `EX-${cursor}`,
          attempts: 0,
          updatedAt: nowIso,
        });
      }
      setExams((prev) => [...created, ...prev]);
      pushActivity({
        time: "Just now",
        action: label ?? "Exams created",
        detail: `${created.length} draft exam(s) added`,
        type: "exam",
      });
      return created;
    },
    [exams, pushActivity],
  );

  const bulkPatchExams = useCallback(
    (
      ids: string[],
      patch: Partial<
        Pick<
          AdminExam,
          | "courseId"
          | "subject"
          | "duration"
          | "questions"
          | "difficulty"
          | "badge"
          | "published"
          | "archived"
          | "archivedAt"
        >
      >,
      label?: string,
    ) => {
      const idSet = new Set(ids);
      const count = exams.filter((e) => idSet.has(e.id)).length;
      if (count === 0) return 0;
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) => (idSet.has(e.id) ? { ...e, ...patch, updatedAt: nowIso } : e)),
      );
      pushActivity({
        time: "Just now",
        action: label ?? "Bulk exam update",
        detail: `${count} exam(s) updated`,
        type: "exam",
      });
      return count;
    },
    [exams, pushActivity],
  );

  const setExamsXp = useCallback(
    (ids: string[], xp: number) => {
      const maxXp = getMaxChapterXp();
      const value = Math.min(maxXp, Math.max(0, Math.round(Number.isFinite(xp) ? xp : 0)));
      const idSet = new Set(ids);
      const targets = exams.filter((e) => idSet.has(e.id) && e.xpReward !== value);
      if (targets.length === 0) {
        toast.info(`Nothing to change: the selected exams already give ${value} XP`);
        return 0;
      }
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) =>
          idSet.has(e.id) && e.xpReward !== value
            ? { ...e, xpReward: value, updatedAt: nowIso }
            : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Exam XP set",
        detail: `${targets.length} exam(s) set to ${value} XP`,
        type: "exam",
      });
      toast.success(`Set ${targets.length} exam${targets.length !== 1 ? "s" : ""} to ${value} XP`);
      return targets.length;
    },
    [exams, pushActivity],
  );

  const bulkArchiveExams = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const count = exams.filter((e) => idSet.has(e.id) && !e.archived).length;
      if (count === 0) return;
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) =>
          idSet.has(e.id) && !e.archived
            ? { ...e, published: false, archived: true, archivedAt: nowIso, updatedAt: nowIso }
            : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Bulk archive",
        detail: `${count} exam(s) archived`,
        type: "exam",
      });
      toast.success(`Archived ${count} exam${count !== 1 ? "s" : ""}`);
    },
    [exams, pushActivity],
  );

  const bulkRestoreExams = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const count = exams.filter((e) => idSet.has(e.id) && e.archived).length;
      if (count === 0) return;
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) =>
          idSet.has(e.id) && e.archived
            ? { ...e, archived: false, archivedAt: undefined, published: false, updatedAt: nowIso }
            : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Bulk restore",
        detail: `${count} exam(s) restored to Draft`,
        type: "exam",
      });
      toast.success(`Restored ${count} exam${count !== 1 ? "s" : ""} to Draft`);
    },
    [exams, pushActivity],
  );

  const archiveExam = useCallback(
    (examId: string) => {
      const exam = exams.find((e) => e.id === examId);
      if (!exam || exam.archived) return;
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) =>
          e.id === examId
            ? { ...e, published: false, archived: true, archivedAt: nowIso, updatedAt: nowIso }
            : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Exam archived",
        detail: `${exam.chapterTitle || exam.title} (${exam.id})`,
        type: "exam",
      });
      toast.success(`"${exam.chapterTitle || exam.title}" archived`);
    },
    [exams, pushActivity],
  );

  const restoreExam = useCallback(
    (examId: string) => {
      const exam = exams.find((e) => e.id === examId);
      if (!exam || !exam.archived) return;
      const nowIso = new Date().toISOString();
      setExams((prev) =>
        prev.map((e) =>
          e.id === examId
            ? { ...e, archived: false, archivedAt: undefined, published: false, updatedAt: nowIso }
            : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Exam restored",
        detail: `${exam.chapterTitle || exam.title} (${exam.id})`,
        type: "exam",
      });
      toast.success(`"${exam.chapterTitle || exam.title}" restored as Draft`);
    },
    [exams, pushActivity],
  );

  const publishCourseExams = useCallback(
    (courseId: string) => {
      const draftIds = exams
        .filter((e) => e.courseId === courseId && !e.published && !e.archived)
        .map((e) => e.id);
      if (draftIds.length > 0) bulkPublishExams(draftIds);
    },
    [exams, bulkPublishExams],
  );

  const updateExam = useCallback(
    (id: string, data: ExamFormData) => {
      setExams((prev) =>
        prev.map((e) =>
          e.id === id
            ? ({
                ...e,
                ...formToExam(data, id),
                attempts: e.attempts,
                updatedAt: new Date().toISOString(),
              } as AdminExam)
            : e,
        ),
      );
      pushActivity({
        time: "Just now",
        action: "Exam updated",
        detail: `${data.title} (${id})`,
        type: "exam",
      });
      toast.success(`"${data.title}" updated`);
    },
    [pushActivity],
  );

  const deleteExam = useCallback((id: string) => bulkDeleteExams([id]), [bulkDeleteExams]);

  const uploadContent = useCallback(
    (data: ContentFormData) => {
      const id = nextBookId(content);
      const item: AdminContent = {
        ...formToContent(data),
        id,
      } as AdminContent;
      unmarkBooksDeleted([id]);
      setContent((prev) => [item, ...prev]);
      syncContentToLibrary(item);
      setActiveDialog(null);
      pushActivity({
        time: "Just now",
        action: "Content uploaded",
        detail: `${item.name} — ${item.pages} pages`,
        type: "content",
      });
      toast.success(`"${item.name}" added to library`);
    },
    [content, pushActivity],
  );

  const updateContent = useCallback(
    (id: string, data: ContentFormData) => {
      const prevItem = content.find((c) => c.id === id);
      const nextFields = formToContent(data, id);
      const nextItem = { ...(prevItem ?? {}), ...nextFields, id } as AdminContent;
      const nextAll = content.map((c) => (c.id === id ? nextItem : c));
      setContent(nextAll);
      syncContentToLibrary(nextItem);
      // Clean up replaced/removed local files only after Save, and only if no other book uses them.
      if (prevItem) {
        if (
          prevItem.pdfUrl !== nextItem.pdfUrl &&
          isLocalFileUrl(prevItem.pdfUrl) &&
          !isMediaPointerInUse(prevItem.pdfUrl, nextAll)
        ) {
          deleteLocalFile(prevItem.pdfUrl);
        }
        if (
          prevItem.coverUrl !== nextItem.coverUrl &&
          isLocalFileUrl(prevItem.coverUrl) &&
          !isMediaPointerInUse(prevItem.coverUrl, nextAll)
        ) {
          deleteLocalFile(prevItem.coverUrl);
        }
      }
      pushActivity({
        time: "Just now",
        action: "Content updated",
        detail: `${nextItem.name} (${id})`,
        type: "content",
      });
      toast.success(`"${nextItem.name}" updated`);
    },
    [content, pushActivity],
  );

  const deleteContent = useCallback(
    (id: string) => {
      const item = content.find((c) => c.id === id);
      const remaining = content.filter((c) => c.id !== id);
      setContent(remaining);
      if (item) removeContentFromLibrary(item, remaining);
      if (item) {
        pushActivity({
          time: "Just now",
          action: "Content removed",
          detail: `${item.name} (${id})`,
          type: "content",
        });
        toast.success(`"${item.name}" removed`);
      }
    },
    [content, pushActivity],
  );

  const duplicateContent = useCallback(
    (id: string) => {
      const original = content.find((c) => c.id === id);
      if (!original) return;
      const newId = nextBookId(content);
      const clonedPdf = cloneLocalFile(original.pdfUrl);
      const clonedCover = cloneLocalFile(original.coverUrl);
      const duplicated: AdminContent = {
        ...original,
        id: newId,
        name: `${original.name} (Copy)`,
        short: original.short ? `${original.short}-copy` : "Copy",
        pdfUrl: clonedPdf?.ok ? clonedPdf.pointer : original.pdfUrl,
        coverUrl: clonedCover?.ok ? clonedCover.pointer : original.coverUrl,
        students: "0",
        published: false,
        synced: false,
      };
      unmarkBooksDeleted([newId]);
      setContent((prev) => [duplicated, ...prev]);
      syncContentToLibrary(duplicated);
      pushActivity({
        time: "Just now",
        action: "Content duplicated",
        detail: `${duplicated.name} (${newId})`,
        type: "content",
      });
      toast.success(`Duplicated as "${duplicated.name}"`);
    },
    [content, pushActivity],
  );

  const exportContentJson = useCallback(() => {
    downloadFile(
      `study2earn-library-catalog-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(content, null, 2),
      "application/json",
    );
    toast.success("Library catalog exported as JSON");
  }, [content]);

  const importContentJson = useCallback(
    (imported: AdminContent[]) => {
      if (!Array.isArray(imported) || imported.length === 0) {
        toast.error("Invalid JSON format. Expected an array of books.");
        return;
      }
      const existingIds = new Set(content.map((c) => c.id));
      const seen = new Set<string>();
      const valid = imported
        .filter((item) => item?.id && item?.name && typeof item.id === "string")
        .filter((item) => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        })
        .map((item) => ({
          ...item,
          name: String(item.name).trim(),
          short: item.short ? String(item.short).trim() : String(item.name).split(" ")[0],
          students: String(item.students ?? "0"),
          pages: Math.max(1, parseInt(String(item.pages ?? 180), 10) || 180),
          category: item.category ? String(item.category).trim() : "Common",
          description: item.description ? String(item.description) : "",
          pdfUrl: item.pdfUrl ? String(item.pdfUrl) : "/pdfs/sample-textbook.pdf",
          synced: item.synced ?? true,
          published: item.published ?? true,
        }));
      if (valid.length === 0) {
        toast.error("No valid book items found in JSON.");
        return;
      }
      const toAdd = valid.filter((i) => !existingIds.has(i.id));
      const skipped = valid.length - toAdd.length;
      if (toAdd.length === 0) {
        toast.info(`All ${skipped} book(s) already exist in the catalog`);
        return;
      }
      unmarkBooksDeleted(toAdd.map((i) => i.id));
      setContent((prev) => [...toAdd, ...prev]);
      toAdd.forEach(syncContentToLibrary);
      pushActivity({
        time: "Just now",
        action: "Content imported",
        detail: `${toAdd.length} book(s) imported from JSON${skipped > 0 ? ` (${skipped} existing skipped)` : ""}`,
        type: "content",
      });
      toast.success(
        `Imported ${toAdd.length} new book(s)${skipped > 0 ? `; skipped ${skipped} existing` : ""}`,
      );
    },
    [content, pushActivity],
  );

  const createReward = useCallback(
    (data: RewardFormData) => {
      const reward: AdminReward = {
        ...formToReward(data),
        id: nextId("RW", rewards),
      } as AdminReward;
      setRewards((prev) => [reward, ...prev]);
      setActiveDialog(null);
      pushActivity({
        time: "Just now",
        action: "Reward created",
        detail: `${data.title} — ${data.xp} XP`,
        type: "reward",
      });
      toast.success(`Reward "${data.title}" created`);
    },
    [rewards, pushActivity],
  );

  const updateReward = useCallback(
    (id: string, data: RewardFormData) => {
      setRewards((prev) =>
        prev.map((r) => (r.id === id ? ({ ...r, ...formToReward(data, id) } as AdminReward) : r)),
      );
      pushActivity({
        time: "Just now",
        action: "Reward updated",
        detail: `${data.title} (${id})`,
        type: "reward",
      });
      toast.success(`"${data.title}" updated`);
    },
    [pushActivity],
  );

  const duplicateReward = useCallback(
    (id: string) => {
      const source = rewards.find((r) => r.id === id);
      if (!source) return;
      const copy: AdminReward = {
        ...source,
        id: nextId("RW", rewards),
        title: `${source.title} (Copy)`,
        active: false,
      };
      setRewards((prev) => [copy, ...prev]);
      pushActivity({
        time: "Just now",
        action: "Reward duplicated",
        detail: `${source.title} -> ${copy.id}`,
        type: "reward",
      });
      toast.success(`Duplicated "${source.title}"`);
    },
    [rewards, pushActivity],
  );

  const bulkSetRewardsActive = useCallback(
    (active: boolean) => {
      setRewards((prev) => prev.map((r) => ({ ...r, active })));
      pushActivity({
        time: "Just now",
        action: active ? "All rewards activated" : "All rewards paused",
        detail: `${rewards.length} catalog items updated`,
        type: "reward",
      });
      toast.success(
        active ? `Activated all ${rewards.length} rewards` : `Paused all ${rewards.length} rewards`,
      );
    },
    [rewards.length, pushActivity],
  );

  const resetRewardsToDefaults = useCallback(() => {
    const defaults = buildDefaultAdminData().rewards;
    setRewards(defaults);
    pushActivity({
      time: "Just now",
      action: "Rewards catalog reset",
      detail: `Restored ${defaults.length} default reward items`,
      type: "reward",
    });
    toast.success("Rewards catalog reset to defaults");
  }, [pushActivity]);

  const deleteReward = useCallback(
    (id: string) => {
      const reward = rewards.find((r) => r.id === id);
      setRewards((prev) => prev.filter((r) => r.id !== id));
      if (reward) {
        if (isLocalFileUrl(reward.imageUrl)) deleteLocalFile(reward.imageUrl);
        pushActivity({
          time: "Just now",
          action: "Reward removed",
          detail: `${reward.title} (${id})`,
          type: "reward",
        });
        toast.success(`"${reward.title}" removed`);
      }
    },
    [rewards, pushActivity],
  );

  const changeStatus = useCallback(
    async (userIds: string[], status: "active" | "suspended") => {
      const results = await Promise.allSettled(
        userIds.map((userId) => unwrap(adminUpdateUserFn({ data: { userId, status } }))),
      );
      await queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
      const failed = results.filter((r) => r.status === "rejected");
      const done = userIds.length - failed.length;
      const label = status === "suspended" ? "suspended" : "reactivated";
      if (done > 0) toast.success(`${done} account${done === 1 ? "" : "s"} ${label}`);
      if (failed.length > 0) {
        toast.error(`${failed.length} account${failed.length === 1 ? "" : "s"} not ${label}`, {
          description: errorMessage((failed[0] as PromiseRejectedResult).reason),
        });
      }
    },
    [queryClient],
  );

  const updateUserStatus = useCallback(
    (userId: string, status: AdminUser["status"]) => {
      if (status !== "pending") void changeStatus([userId], status);
    },
    [changeStatus],
  );

  const bulkUpdateUserStatus = useCallback(
    (userIds: string[], status: AdminUser["status"]) => {
      if (status === "pending") return;
      // Leave out accounts already in that state, so the count reported is the count changed.
      const ids = userIds.filter((id) => users.find((u) => u.id === id)?.status !== status);
      if (ids.length > 0) void changeStatus(ids, status);
    },
    [users, changeStatus],
  );

  const sendMessage = useCallback(
    async (userId: string, message: string) => {
      const name = users.find((u) => u.id === userId)?.name ?? "the student";
      setMessageUser(null);
      try {
        await unwrap(adminMessageStudentFn({ data: { userId, message } }));
      } catch (e) {
        toast.error(`Message not sent to ${name}`, { description: errorMessage(e) });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
      toast.success(`Message sent to ${name}`);
    },
    [users, queryClient],
  );

  // XP is the server's ledger: the change is made there, or not at all.
  const adjustUserXp = useCallback(
    async (userId: string, delta: number, reason: string) => {
      const name = adjustPointsUser?.name ?? "the student";
      setAdjustPointsUser(null);
      if (delta === 0) return;
      const cleanReason = reason.trim();
      if (cleanReason.length < 3) {
        toast.error(`XP not changed for ${name}`, {
          description: "A reason (at least 3 characters) is required.",
        });
        return;
      }
      const sign = delta > 0 ? "+" : "";
      let balance: number;
      try {
        const data = {
          userId,
          delta,
          reason: cleanReason,
          key: newRequestKey(),
        };
        balance = (await unwrap(adminAdjustXpFn({ data }))).balance;
      } catch (e) {
        // Includes sample records, which have no account behind them.
        toast.error(`XP not changed for ${name}`, { description: errorMessage(e) });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["platform"] });
      pushActivity({
        time: "Just now",
        action: delta > 0 ? "XP awarded" : "XP deducted",
        detail: `${name} — ${sign}${delta} XP: ${cleanReason}`,
        type: "user",
      });
      toast.success(`${sign}${delta} XP — ${name}`, {
        description: `New balance: ${balance.toLocaleString()} XP`,
      });
    },
    [adjustPointsUser, queryClient, pushActivity],
  );

  const toggleExamPublished = useCallback(
    (examId: string) => {
      const exam = exams.find((e) => e.id === examId);
      if (!exam) return;
      if (exam.archived) {
        toast.error("Restore this exam from archive before publishing.");
        return;
      }
      const published = !exam.published;
      if (published) {
        const serverReports = queryClient.getQueryData<ServerBankReportsMap>([
          "admin",
          "exam-bank-reports",
        ]);
        const { report } = resolveEffectiveExamQuality(exam, serverReports);
        if (!report.canPublish) {
          toast.error(`Cannot publish "${exam.chapterTitle || exam.title}"`, {
            description: summarizeBlockingReasons(report).join(" · "),
          });
          return;
        }
      }
      setExams((prev) =>
        prev.map((e) =>
          e.id === examId ? { ...e, published, updatedAt: new Date().toISOString() } : e,
        ),
      );
      toast.success(
        published
          ? `"${exam.chapterTitle || exam.title}" published`
          : `"${exam.chapterTitle || exam.title}" moved to Draft`,
      );
    },
    [exams, queryClient],
  );

  const toggleRewardActive = useCallback(
    (rewardId: string) => {
      const reward = rewards.find((r) => r.id === rewardId);
      if (!reward) return;
      const active = !reward.active;
      setRewards((prev) => prev.map((r) => (r.id === rewardId ? { ...r, active } : r)));
      toast.success(active ? `"${reward.title}" activated` : `"${reward.title}" deactivated`);
    },
    [rewards],
  );

  const toggleContentPublished = useCallback(
    (contentId: string) => {
      const item = content.find((c) => c.id === contentId);
      if (!item) return;
      const published = !item.published;
      const updated = { ...item, published };
      setContent((prev) => prev.map((c) => (c.id === contentId ? updated : c)));
      syncContentToLibrary(updated);
      toast.success(published ? `"${item.name}" published` : `"${item.name}" unpublished`);
    },
    [content],
  );

  const bulkDeleteContent = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = content.filter((c) => idSet.has(c.id));
      if (targets.length === 0) return;
      const remaining = content.filter((c) => !idSet.has(c.id));
      setContent(remaining);
      targets.forEach((item) => removeContentFromLibrary(item, remaining));
      pushActivity({
        time: "Just now",
        action: "Bulk content removed",
        detail: `${targets.length} book${targets.length !== 1 ? "s" : ""} deleted`,
        type: "content",
      });
      toast.success(`${targets.length} book${targets.length !== 1 ? "s" : ""} deleted`);
    },
    [content, pushActivity],
  );

  const bulkSetContentPublished = useCallback(
    (ids: string[], published: boolean) => {
      const targets = content.filter((c) => ids.includes(c.id));
      if (targets.length === 0) return;
      setContent((prev) => prev.map((c) => (ids.includes(c.id) ? { ...c, published } : c)));
      targets.forEach((item) => syncContentToLibrary({ ...item, published }));
      toast.success(
        `${targets.length} book${targets.length !== 1 ? "s" : ""} ${published ? "published" : "unpublished"}`,
      );
    },
    [content],
  );

  const bulkSetContentCategory = useCallback(
    (ids: string[], category: string) => {
      const targets = content.filter((c) => ids.includes(c.id));
      if (targets.length === 0) return;
      setContent((prev) => prev.map((c) => (ids.includes(c.id) ? { ...c, category } : c)));
      targets.forEach((item) => syncContentToLibrary({ ...item, category }));
      pushActivity({
        time: "Just now",
        action: "Bulk category change",
        detail: `${targets.length} book${targets.length !== 1 ? "s" : ""} moved to "${category}"`,
        type: "content",
      });
      toast.success(
        `${targets.length} book${targets.length !== 1 ? "s" : ""} moved to "${category}"`,
      );
    },
    [content, pushActivity],
  );

  const renameContentCategory = useCallback(
    (oldName: string, newName: string) => {
      const from = oldName.trim();
      const to = newName.trim();
      if (!from || !to || from === to) return 0;
      const targets = content.filter((c) => c.category === from);
      if (targets.length === 0) return 0;
      setContent((prev) => prev.map((c) => (c.category === from ? { ...c, category: to } : c)));
      targets.forEach((item) => syncContentToLibrary({ ...item, category: to }));
      pushActivity({
        time: "Just now",
        action: "Category renamed",
        detail: `"${from}" → "${to}" (${targets.length} book${targets.length !== 1 ? "s" : ""} updated)`,
        type: "content",
      });
      return targets.length;
    },
    [content, pushActivity],
  );

  const bulkSyncContent = useCallback(
    (ids: string[]) => {
      const targets = content.filter((c) => ids.includes(c.id) && !c.synced);
      if (targets.length === 0) return;
      const idSet = new Set(targets.map((c) => c.id));
      setContent((prev) => prev.map((c) => (idSet.has(c.id) ? { ...c, synced: true } : c)));
      pushActivity({
        time: "Just now",
        action: "Bulk content synced",
        detail: `${targets.length} book${targets.length !== 1 ? "s" : ""} — MoE curriculum`,
        type: "content",
      });
      toast.success(`${targets.length} book${targets.length !== 1 ? "s" : ""} synced`);
    },
    [content, pushActivity],
  );

  const syncContent = useCallback(
    (contentId: string) => {
      const item = content.find((c) => c.id === contentId);
      if (!item || item.synced) return;
      setContent((prev) => prev.map((c) => (c.id === contentId ? { ...c, synced: true } : c)));
      pushActivity({
        time: "Just now",
        action: "Content synced",
        detail: `${item.name} — MoE curriculum`,
        type: "content",
      });
      toast.success(`"${item.name}" synced with MoE curriculum`);
    },
    [content, pushActivity],
  );

  const resolveFlag = useCallback(
    (flagId: string) => {
      const flag = flags.find((f) => f.id === flagId);
      if (!flag || flag.status === "resolved") return;
      setFlags((prev) => prev.map((f) => (f.id === flagId ? { ...f, status: "resolved" } : f)));
      pushActivity({
        time: "Just now",
        action: "Flag resolved",
        detail: `${flag.report} — ${flag.user}`,
        type: "moderation",
      });
      toast.success(`Flag ${flagId} resolved`);
    },
    [flags, pushActivity],
  );

  const resolveAllFlags = useCallback(() => {
    const open = flags.filter((f) => f.status === "open");
    if (open.length === 0 && openIntegrityEvents === 0) {
      toast.info("No open moderation flags or integrity incidents to resolve");
      return;
    }
    if (open.length > 0) {
      setFlags((prev) => prev.map((f) => ({ ...f, status: "resolved" as const })));
    }
    if (openIntegrityEvents > 0) {
      resolveAllIntegrityEvents();
    }
    const resolvedTotal = open.length + openIntegrityEvents;
    pushActivity({
      time: "Just now",
      action: "Bulk flag resolution",
      detail: `Resolved ${resolvedTotal} moderation & anti-cheat item${resolvedTotal !== 1 ? "s" : ""}`,
      type: "moderation",
    });
    toast.success(
      `Resolved ${resolvedTotal} security & moderation item${resolvedTotal !== 1 ? "s" : ""}`,
    );
  }, [flags, openIntegrityEvents, resolveAllIntegrityEvents, pushActivity]);

  const approveAllPendingReferrals = useCallback(() => {
    const pending = referrals.filter((r) => r.status === "pending" || r.status === "signed_up");
    if (pending.length === 0) {
      toast.info("No pending referrals to approve");
      return;
    }
    const xp = getReferralXp("complete");
    setReferrals((prev) =>
      prev.map((r) =>
        r.status === "pending" || r.status === "signed_up"
          ? { ...r, status: "completed" as const, xpAwarded: xp }
          : r,
      ),
    );
    pushActivity({
      time: "Just now",
      action: "Bulk referrals approved",
      detail: `Approved ${pending.length} referral bonus${pending.length !== 1 ? "es" : ""} (${xp} XP each)`,
      type: "referral",
    });
    toast.success(`Approved ${pending.length} referral bonus${pending.length !== 1 ? "es" : ""}`);
  }, [referrals, getReferralXp, pushActivity]);

  const syncAllContent = useCallback(() => {
    const unsynced = content.filter((c) => !c.synced);
    if (unsynced.length === 0) {
      toast.info("All textbooks are already synced with the library");
      return;
    }
    setContent((prev) => prev.map((c) => ({ ...c, synced: true })));
    unsynced.forEach(syncContentToLibrary);
    pushActivity({
      time: "Just now",
      action: "Bulk content synced",
      detail: `Synced ${unsynced.length} textbooks to student catalog`,
      type: "content",
    });
    toast.success(
      `Synced ${unsynced.length} textbook${unsynced.length !== 1 ? "s" : ""} to library`,
    );
  }, [content, pushActivity]);

  const exportFullSystemSnapshot = useCallback(() => {
    const snapshot = {
      version: "2.0",
      exportedAt: new Date().toISOString(),
      platform: "Study2Earn Admin Suite",
      data: {
        exams,
        rewards,
        referrals,
        content,
        flags,
        settings,
        activity,
      },
    };
    downloadFile(
      `study2earn-system-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(snapshot, null, 2),
      "application/json",
    );
    pushActivity({
      time: "Just now",
      action: "System backup exported",
      detail: "Full platform state snapshot downloaded",
      type: "content",
    });
    toast.success("Full system backup exported as JSON");
  }, [exams, rewards, referrals, content, flags, settings, activity, pushActivity]);

  const importFullSystemSnapshot = useCallback(
    (jsonString: string) => {
      try {
        const parsed = JSON.parse(jsonString);
        const data = adminDataFromBackup(parsed?.data ?? parsed);
        if (!data) {
          toast.error("That file is not a Study2Earn backup");
          return false;
        }
        setExams(data.exams);
        setRewards(data.rewards);
        setReferrals(data.referrals);
        setContent(data.content);
        data.content.forEach(syncContentToLibrary);
        setFlags(data.flags);
        setSettings(data.settings);
        setActivity(data.activity);

        pushActivity({
          time: "Just now",
          action: "System backup restored",
          detail: "Platform state restored from snapshot",
          type: "moderation",
        });
        toast.success("Backup loaded into this browser", {
          description: "Check it, then press Save changes to make it live. Discard undoes it.",
        });
        return true;
      } catch {
        toast.error("Failed to parse backup JSON file");
        return false;
      }
    },
    [pushActivity],
  );

  const saveSettings = useCallback(async () => {
    if (!hasUnsavedChanges(SETTINGS_SLICES)) {
      toast.info("Nothing to save: these settings are already live");
      return;
    }
    try {
      await saveChanges(SETTINGS_SLICES);
    } catch (e) {
      toast.error("Settings not saved", { description: errorMessage(e) });
      return;
    }
    toast.success("Platform settings saved. They are live now.");
    pushActivity({
      time: "Just now",
      action: "Settings updated",
      detail: "Platform configuration saved",
      type: "moderation",
    });
  }, [pushActivity]);

  const openQuickAction = useCallback(
    (action: QuickAction) => {
      if (action === "publishExam") {
        goToSection("exams");
        openExamManager();
        return;
      }
      setActiveDialog(action);
      if (action === "uploadContent") goToSection("content");
      if (action === "createReward") goToSection("rewards");
    },
    [goToSection, openExamManager],
  );

  return {
    section,
    setSection: goToSection,
    searchQuery,
    setSearchQuery,
    users,
    usersLoading,
    usersError,
    filteredUsers,
    activity,
    notifications,
    unreadCount,
    openFlags,
    unsyncedContent,
    draftExams,
    pendingReferrals,
    navBadges,
    withdrawals,
    pendingWithdrawals,
    approveWithdrawal: handleApproveWithdrawal,
    rejectWithdrawal: handleRejectWithdrawal,
    markPaid: handleMarkPaid,
    bulkApproveWithdrawals: handleBulkApproveWithdrawals,
    bulkMarkPaidWithdrawals: handleBulkMarkPaidWithdrawals,
    bulkRejectWithdrawals: handleBulkRejectWithdrawals,
    notificationsOpen,
    setNotificationsOpen,
    storeReady,
    exams,
    totalExamsCount: exams.length,
    rewards,
    referrals,
    content: filteredContent,
    totalContentCount: content.length,
    flags,
    settings,
    setSettings,
    activeDialog,
    setActiveDialog,
    editEntity,
    setEditEntity,
    openEdit,
    profileUser,
    setProfileUser,
    messageUser,
    setMessageUser,
    suspendUser,
    setSuspendUser,
    adjustPointsUser,
    setAdjustPointsUser,
    adjustUserXp,
    markAllNotificationsRead,
    openNotification,
    exportReport,
    publishExam,
    updateExam,
    deleteExam,
    uploadContent,
    updateContent,
    deleteContent,
    duplicateContent,
    exportContentJson,
    importContentJson,
    toggleContentPublished,
    bulkDeleteContent,
    bulkSetContentPublished,
    bulkSetContentCategory,
    renameContentCategory,
    bulkSyncContent,
    createReward,
    updateReward,
    deleteReward,
    duplicateReward,
    bulkSetRewardsActive,
    resetRewardsToDefaults,
    updateUserStatus,
    bulkUpdateUserStatus,
    sendMessage,
    toggleExamPublished,
    toggleRewardActive,
    syncContent,
    resolveFlag,
    saveSettings,
    commandPaletteOpen,
    setCommandPaletteOpen,
    approveAllPendingReferrals,
    resolveAllFlags,
    syncAllContent,
    exportFullSystemSnapshot,
    importFullSystemSnapshot,
    openQuickAction,
    examManagerMode,
    managingExam,
    examManagerPreset,
    examManagerInitialTab,
    openExamManager,
    closeExamManager,
    saveExamManager,
    duplicateExam,
    publishCourseExams,
    bulkPublishExams,
    bulkUnpublishExams,
    bulkArchiveExams,
    bulkRestoreExams,
    archiveExam,
    restoreExam,
    normalizeExamsXp,
    setExamsXp,
    addExamsBatch,
    bulkPatchExams,
    bulkDeleteExams,
    approveReferral,
    markReferralSignedUp,
    rejectReferral,
    deleteReferral,
  };
}

export type AdminDashboardState = ReturnType<typeof useAdminDashboard>;
