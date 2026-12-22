import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import type { ContentFormData } from "@/components/admin/forms/content-form";
import { formToContent } from "@/components/admin/forms/content-form";
import type { ExamFormData } from "@/components/admin/forms/exam-form";
import { formToExam } from "@/components/admin/forms/exam-form";
import type { RewardFormData } from "@/components/admin/forms/reward-form";
import { formToReward } from "@/components/admin/forms/reward-form";
import type { StudentFormData } from "@/components/admin/forms/student-form";
import { formToStudent } from "@/components/admin/forms/student-form";
import { useAuth } from "@/hooks/use-auth";
import { useIntegrity } from "@/hooks/use-integrity";
import { useWithdrawals } from "@/hooks/use-withdrawals";
import { buildDefaultAdminData, readAdminData, writeAdminData } from "@/lib/admin-store";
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
import { sendBrowserNotification } from "@/lib/notification-store";
import { addUserNotification } from "@/lib/user-notifications-store";
import { libraryBooks, type LibraryBook } from "@/lib/mock-data";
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

const defaultNotifications: AdminNotification[] = [
  {
    id: "n1",
    title: "Pending approval",
    body: "Hanna Demissie is awaiting account verification",
    read: false,
    section: "students",
  },
  {
    id: "n2",
    title: "Withdrawal requests",
    body: "2 pending bank withdrawal requests awaiting approval",
    read: false,
    section: "withdrawals",
  },
  {
    id: "n3",
    title: "Moderation flag",
    body: "Duplicate account report for STU-7712",
    read: false,
    section: "moderation",
  },
];

export function useAdminDashboard() {
  const { user: authUser, updateProfile } = useAuth();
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
  } = useWithdrawals();

  // Lazy: building defaults constructs every course question bank — far too
  // heavy to re-run on every render (it used to run per search keystroke).
  const [defaults] = useState(buildDefaultAdminData);

  const [section, setSection] = useState<AdminSection>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [users, setUsers] = useState<AdminUser[]>(defaults.users);
  const [activity, setActivity] = useState<AdminActivity[]>(defaults.activity);
  const [notifications, setNotifications] = useState<AdminNotification[]>(defaultNotifications);
  const [exams, setExams] = useState<AdminExam[]>(defaults.exams);
  const [rewards, setRewards] = useState<AdminReward[]>(defaults.rewards);
  const [referrals, setReferrals] = useState<AdminReferral[]>(defaults.referrals);
  const [content, setContent] = useState<AdminContent[]>(defaults.content);
  const [flags, setFlags] = useState<ModerationFlag[]>(defaults.flags);
  const [settings, setSettings] = useState<AdminSettings>(defaults.settings);
  const [storeReady, setStoreReady] = useState(false);
  // Review queues come from the server; zero until the admin's server session answers.
  const queues = useCmsBadges();
  const counts = queues.data?.access ? queues.data : null;
  const pendingPastExams = counts && "pendingExams" in counts ? Number(counts.pendingExams) : 0;
  const pendingBlogPosts =
    counts && "pendingArticles" in counts ? Number(counts.pendingArticles) : 0;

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
    setUsers(stored.users);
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

    const syncQueues = () => {};
    syncQueues();
    return () => {};
  }, []);

  useEffect(() => {
    if (!storeReady) return;
    writeAdminData({ users, exams, rewards, referrals, content, flags, settings, activity });
  }, [storeReady, users, exams, rewards, referrals, content, flags, settings, activity]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const pendingStudents = useMemo(
    () => users.filter((u) => u.status === "pending").length,
    [users],
  );
  const openIntegrityEvents = useMemo(
    () => integrityEvents.filter((e) => e.status === "auto").length,
    [integrityEvents],
  );
  const openFlags = useMemo(
    () => flags.filter((f) => f.status === "open").length + openIntegrityEvents,
    [flags, openIntegrityEvents],
  );
  const unsyncedContent = useMemo(() => content.filter((c) => !c.synced).length, [content]);
  const draftExams = useMemo(() => exams.filter((e) => !e.published).length, [exams]);
  // Referrals are credited automatically now, so there is no approval queue.
  const pendingReferrals = 0;

  const navBadges = useMemo(
    () => ({
      students: pendingStudents,
      moderation: openFlags,
      content: unsyncedContent,
      exams: draftExams,
      blog: pendingBlogPosts,
      pastExams: pendingPastExams,
      rewards: 0,
      withdrawals: pendingWithdrawals,
      referrals: pendingReferrals,
    }),
    [
      pendingStudents,
      openFlags,
      unsyncedContent,
      draftExams,
      pendingBlogPosts,
      pendingPastExams,
      pendingWithdrawals,
      pendingReferrals,
    ],
  );

  const pushActivity = useCallback((entry: Omit<AdminActivity, "id">) => {
    setActivity((prev) => [{ ...entry, id: nextId("act", prev) }, ...prev].slice(0, 20));
  }, []);

  const handleApproveWithdrawal = useCallback(
    (id: string) => {
      const req = withdrawals.find((w) => w.id === id);
      if (!req) return;
      const result = approveWithdrawal(id);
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
    (id: string, note?: string) => {
      const req = withdrawals.find((w) => w.id === id);
      if (!req) return;
      const result = rejectWithdrawal(id, note);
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
    (id: string, transactionReference?: string, note?: string) => {
      const req = withdrawals.find((w) => w.id === id);
      if (!req) return;
      const result = markPaid(id, transactionReference, note);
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
    (ids: string[]) => {
      const result = bulkApprove(ids);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      pushActivity({
        time: "Just now",
        action: "Bulk withdrawals approved",
        detail: `Approved ${ids.length} withdrawal requests`,
        type: "reward",
      });
      toast.success(`Approved ${ids.length} withdrawal requests`);
    },
    [bulkApprove, pushActivity],
  );

  const handleBulkMarkPaidWithdrawals = useCallback(
    (ids: string[], batchRef?: string) => {
      const result = bulkMarkPaid(ids, batchRef);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      pushActivity({
        time: "Just now",
        action: "Bulk withdrawals paid",
        detail: `Disbursed ${ids.length} requests${batchRef ? ` (Batch: ${batchRef})` : ""}`,
        type: "reward",
      });
      toast.success(`Disbursed ${ids.length} withdrawal requests`);
    },
    [bulkMarkPaid, pushActivity],
  );

  const handleBulkRejectWithdrawals = useCallback(
    (ids: string[], note?: string) => {
      const result = bulkReject(ids, note);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      pushActivity({
        time: "Just now",
        action: "Bulk withdrawals rejected",
        detail: `Rejected ${ids.length} withdrawal requests`,
        type: "reward",
      });
      toast.success(`Rejected ${ids.length} withdrawal requests`);
    },
    [bulkReject, pushActivity],
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        u.university.toLowerCase().includes(q) ||
        u.program.toLowerCase().includes(q),
    );
  }, [users, searchQuery]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter(
      (e) => e.title.toLowerCase().includes(q) || e.subject.toLowerCase().includes(q),
    );
  }, [exams, searchQuery]);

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
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.success("All notifications marked as read");
  }, []);

  const openNotification = useCallback(
    (notification: AdminNotification) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)),
      );
      if (notification.section) goToSection(notification.section);
      setNotificationsOpen(false);
    },
    [goToSection],
  );

  const exportReport = useCallback(
    (format: "csv" | "summary" | "withdrawals") => {
      // Quote every field so commas in names/universities can't break columns
      const csvRow = (fields: (string | number)[]) =>
        fields.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(",");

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

  const addStudent = useCallback(
    (data: StudentFormData) => {
      const user: AdminUser = {
        ...formToStudent(data),
        id: nextId("STU", users),
        status: settings.autoApprove ? "active" : "pending",
        joined: new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
      };
      setUsers((prev) => [user, ...prev]);
      setActiveDialog(null);
      pushActivity({
        time: "Just now",
        action: "Student added",
        detail: `${data.name} — ${data.university}`,
        type: "user",
      });
      toast.success(
        settings.autoApprove
          ? `${data.name} added and approved automatically`
          : `${data.name} added — pending approval`,
      );
    },
    [users, settings.autoApprove, pushActivity],
  );

  const updateStudent = useCallback(
    (id: string, data: StudentFormData) => {
      setUsers((prev) =>
        prev.map((u) => (u.id === id ? { ...u, ...formToStudent(data, id), joined: u.joined } : u)),
      );
      pushActivity({
        time: "Just now",
        action: "Student updated",
        detail: `${data.name} (${id})`,
        type: "user",
      });
      toast.success(`${data.name} updated`);
    },
    [pushActivity],
  );

  const deleteStudent = useCallback(
    (id: string) => {
      const user = users.find((u) => u.id === id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      if (user) {
        pushActivity({
          time: "Just now",
          action: "Student removed",
          detail: `${user.name} (${id})`,
          type: "user",
        });
        toast.success(`${user.name} removed`);
      }
    },
    [users, pushActivity],
  );

  const bulkDeleteStudents = useCallback(
    (ids: string[]) => {
      setUsers((prev) => prev.filter((u) => !ids.includes(u.id)));
      pushActivity({
        time: "Just now",
        action: "Bulk student removal",
        detail: `${ids.length} students removed`,
        type: "user",
      });
      toast.success(`${ids.length} students removed`);
    },
    [pushActivity],
  );

  const publishExam = useCallback(
    (data: ExamFormData) => {
      const exam: AdminExam = {
        ...(formToExam(data) as AdminExam),
        id: nextId("EX", exams),
        attempts: 0,
      };
      setExams((prev) => [exam, ...prev]);
      setActiveDialog(null);
      pushActivity({
        time: "Just now",
        action: "Exam published",
        detail: `${data.title} — ${data.questions} questions`,
        type: "exam",
      });
      toast.success(`"${data.title}" published`);
    },
    [exams, pushActivity],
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

  const saveExamManager = useCallback(
    (data: ExamFormData) => {
      if (examManagerMode === "create") {
        const exam: AdminExam = {
          ...(formToExam(data) as AdminExam),
          id: nextId("EX", exams),
          attempts: 0,
        };
        setExams((prev) => [exam, ...prev]);
        pushActivity({
          time: "Just now",
          action: "Exam created",
          detail: `${data.title} — ${data.questionBank.length} questions in bank`,
          type: "exam",
        });
        toast.success(`"${data.title}" created`);
      } else if (managingExam) {
        setExams((prev) =>
          prev.map((e) =>
            e.id === managingExam.id
              ? ({
                  ...e,
                  ...formToExam(data, e.id),
                  attempts: e.attempts,
                } as AdminExam)
              : e,
          ),
        );
        pushActivity({
          time: "Just now",
          action: "Exam updated",
          detail: `${data.title} (${managingExam.id})`,
          type: "exam",
        });
        toast.success(`"${data.title}" saved`);
      }
      closeExamManager();
    },
    [examManagerMode, managingExam, exams, pushActivity, closeExamManager],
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
        attempts: 0,
        questionBank: exam.questionBank.map((q) => ({
          ...q,
          id: `${q.id}-dup-${Date.now()}`,
        })),
      };
      setExams((prev) => [copy, ...prev]);
      toast.success("Exam duplicated as draft");
    },
    [exams],
  );

  const publishCourseExams = useCallback(
    (courseId: string) => {
      const count = exams.filter((e) => e.courseId === courseId && !e.published).length;
      if (count === 0) return;
      setExams((prev) =>
        prev.map((e) => (e.courseId === courseId && !e.published ? { ...e, published: true } : e)),
      );
      pushActivity({
        time: "Just now",
        action: "Bulk publish",
        detail: `${count} exams in ${courseId}`,
        type: "exam",
      });
      toast.success(`Published ${count} exam${count !== 1 ? "s" : ""}`);
    },
    [exams, pushActivity],
  );

  const updateExam = useCallback(
    (id: string, data: ExamFormData) => {
      setExams((prev) =>
        prev.map((e) =>
          e.id === id ? ({ ...e, ...formToExam(data, id), attempts: e.attempts } as AdminExam) : e,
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

  const deleteExam = useCallback(
    (id: string) => {
      const exam = exams.find((e) => e.id === id);
      setExams((prev) => prev.filter((e) => e.id !== id));
      if (exam) {
        pushActivity({
          time: "Just now",
          action: "Exam removed",
          detail: `${exam.title} (${id})`,
          type: "exam",
        });
        toast.success(`"${exam.title}" removed`);
      }
    },
    [exams, pushActivity],
  );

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

  const updateUserStatus = useCallback(
    (userId: string, status: AdminUser["status"]) => {
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, status } : u)));
      const user = users.find((u) => u.id === userId);
      if (!user) return;
      const label =
        status === "active" ? "approved" : status === "suspended" ? "suspended" : "updated";
      pushActivity({
        time: "Just now",
        action: `Account ${label}`,
        detail: `${user.name} (${userId})`,
        type: status === "suspended" ? "moderation" : "user",
      });
      toast.success(`${user.name} ${label}`);
    },
    [users, pushActivity],
  );

  const bulkUpdateUserStatus = useCallback(
    (userIds: string[], status: AdminUser["status"]) => {
      setUsers((prev) => prev.map((u) => (userIds.includes(u.id) ? { ...u, status } : u)));

      const label =
        status === "active" ? "approved" : status === "suspended" ? "suspended" : "updated";
      pushActivity({
        time: "Just now",
        action: `Bulk account ${label}`,
        detail: `${userIds.length} accounts ${label}`,
        type: status === "suspended" ? "moderation" : "user",
      });
      toast.success(`${userIds.length} accounts ${label}`);
    },
    [pushActivity],
  );

  const sendMessage = useCallback(
    (userId: string, message: string) => {
      const user = users.find((u) => u.id === userId);
      if (!user) return;
      setMessageUser(null);
      pushActivity({
        time: "Just now",
        action: "Message sent",
        detail: `To ${user.name}: ${message.slice(0, 40)}${message.length > 40 ? "…" : ""}`,
        type: "user",
      });
      toast.success(`Message sent to ${user.name}`);
    },
    [users, pushActivity],
  );

  const adjustUserXp = useCallback(
    (userId: string, delta: number, reason: string) => {
      const user = users.find((u) => u.id === userId);
      if (!user || delta === 0) return;

      const newXp = Math.max(0, user.xp + delta);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, xp: newXp } : u)));
      setAdjustPointsUser(null);

      const sign = delta > 0 ? "+" : "";
      const title = `${sign}${delta} XP ${delta > 0 ? "awarded" : "deducted"}`;
      const body = reason.trim() || "No reason given by admin.";

      pushActivity({
        time: "Just now",
        action: delta > 0 ? "XP awarded" : "XP deducted",
        detail: `${user.name} (${userId}) — ${sign}${delta} XP${reason.trim() ? `: ${reason.trim()}` : ""}`,
        type: "user",
      });
      addUserNotification(userId, { kind: "xp-adjustment", title, body });

      // This is a client-only demo: every account lives in this one browser's
      // localStorage, so the only way an adjustment can affect a REAL wallet
      // is when the target happens to be the current signed-in session.
      const isSelf = authUser?.id === userId;
      if (isSelf && authUser) {
        updateProfile({ xp: Math.max(0, authUser.xp + delta) });
        toast.success(title, { description: body });
        sendBrowserNotification(`Study2Earn — ${title}`, body);
      } else {
        toast.success(`${title} — ${user.name}`, { description: body });
      }
    },
    [users, authUser, updateProfile, pushActivity],
  );

  const toggleExamPublished = useCallback(
    (examId: string) => {
      const exam = exams.find((e) => e.id === examId);
      if (!exam) return;
      const published = !exam.published;
      setExams((prev) => prev.map((e) => (e.id === examId ? { ...e, published } : e)));
      toast.success(published ? `"${exam.title}" published` : `"${exam.title}" unpublished`);
    },
    [exams],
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

  const approveAllPendingStudents = useCallback(() => {
    const pending = users.filter((u) => u.status === "pending");
    if (pending.length === 0) {
      toast.info("No pending students to approve");
      return;
    }
    setUsers((prev) =>
      prev.map((u) => (u.status === "pending" ? { ...u, status: "active" as const } : u)),
    );
    pushActivity({
      time: "Just now",
      action: "Bulk account approval",
      detail: `Approved ${pending.length} pending student accounts`,
      type: "user",
    });
    toast.success(`Approved ${pending.length} student account${pending.length !== 1 ? "s" : ""}`);
  }, [users, pushActivity]);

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
        users,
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
  }, [users, exams, rewards, referrals, content, flags, settings, activity, pushActivity]);

  const importFullSystemSnapshot = useCallback(
    (jsonString: string) => {
      try {
        const parsed = JSON.parse(jsonString);
        const data = parsed.data || parsed;
        if (!data || typeof data !== "object") {
          toast.error("Invalid backup file format");
          return false;
        }
        if (Array.isArray(data.users)) setUsers(data.users);
        if (Array.isArray(data.exams)) setExams(data.exams);
        if (Array.isArray(data.rewards)) setRewards(data.rewards);
        if (Array.isArray(data.referrals)) setReferrals(data.referrals);
        if (Array.isArray(data.content)) {
          setContent(data.content);
          data.content.forEach(syncContentToLibrary);
        }
        if (Array.isArray(data.flags)) setFlags(data.flags);
        if (data.settings && typeof data.settings === "object") setSettings(data.settings);
        if (Array.isArray(data.activity)) setActivity(data.activity);

        pushActivity({
          time: "Just now",
          action: "System backup restored",
          detail: "Platform state restored from snapshot",
          type: "moderation",
        });
        toast.success("Platform state restored successfully");
        return true;
      } catch {
        toast.error("Failed to parse backup JSON file");
        return false;
      }
    },
    [pushActivity],
  );

  const saveSettings = useCallback(() => {
    toast.success("Platform settings saved");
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
      if (action === "addStudent") goToSection("students");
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
    filteredUsers,
    activity,
    notifications,
    unreadCount,
    pendingStudents,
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
    exams: filteredExams,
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
    addStudent,
    updateStudent,
    deleteStudent,
    bulkDeleteStudents,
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
    approveAllPendingStudents,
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
    approveReferral,
    markReferralSignedUp,
    rejectReferral,
    deleteReferral,
  };
}

export type AdminDashboardState = ReturnType<typeof useAdminDashboard>;
