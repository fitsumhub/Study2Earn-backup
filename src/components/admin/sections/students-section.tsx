/**
 * Students Directory & Category Management Hub (`/admin?section=students`).
 * 100% Postgres-backed via `adminStudentsDirectoryFn` (zero localStorage).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  Ban,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Crown,
  Download,
  EyeOff,
  FlaskConical,
  GraduationCap,
  Lock,
  Mail,
  Megaphone,
  Minus,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserMinus,
  Users,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import {
  ModerationActionDialog,
  type PendingModAction,
} from "@/components/admin/sections/moderation-panels";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { adminMessageStudentFn } from "@/lib/api/admin-stats.functions";
import { adminUpdateUserFn } from "@/lib/api/auth.functions";
import { sendBroadcastFn } from "@/lib/api/broadcasts.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { adminBulkLeaderboardUsersFn } from "@/lib/api/leaderboard.functions";
import {
  adminStudentsDirectoryFn,
  exportStudentsDirectoryCsvFn,
} from "@/lib/api/students-admin.functions";
import { ROLE_LABELS, ROLES } from "@/lib/platform/constants";
import type {
  StudentCategory,
  StudentDirectoryRow,
  StudentSortKey,
  StudentXpTier,
} from "@/lib/students-directory-types";
import { cn } from "@/lib/utils";

type CategoryGroup = {
  label: string;
  items: { key: StudentCategory; label: string; tone?: "emerald" | "amber" | "rose" | "sky" }[];
};

const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    label: "Lifecycle",
    items: [
      { key: "all", label: "All" },
      { key: "active", label: "Active", tone: "emerald" },
      { key: "new_7d", label: "New (7d)", tone: "sky" },
      { key: "suspended", label: "Suspended", tone: "rose" },
    ],
  },
  {
    label: "Learning & Rewards",
    items: [
      { key: "top_earners", label: "Top Earners (500+)" },
      { key: "cashout_ready", label: "Cash-Out Ready", tone: "emerald" },
      { key: "exam_takers", label: "Exam Takers" },
      { key: "readers", label: "Active Readers" },
      { key: "zero_xp", label: "Zero XP" },
    ],
  },
  {
    label: "Trust & Roles",
    items: [
      { key: "verified", label: "Verified" },
      { key: "unverified", label: "Unverified" },
      { key: "premium", label: "Premium", tone: "amber" },
      { key: "staff", label: "Staff" },
      { key: "missing_profile", label: "Missing Profile" },
      { key: "test_accounts", label: "Test Accounts" },
    ],
  },
  {
    label: "Moderation",
    items: [
      { key: "restricted", label: "Restricted", tone: "amber" },
      { key: "flagged", label: "Flagged / Strikes", tone: "rose" },
      { key: "leaderboard_hidden", label: "LB Hidden" },
    ],
  },
];

const avatarTones = [
  "bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
  "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
];

function initials(name: string) {
  return (
    name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "ST"
  );
}

function fmtReading(seconds: number) {
  if (seconds <= 0) return "0m";
  if (seconds < 60) return "<1m";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function isActiveFuture(iso: string | null) {
  return Boolean(iso && new Date(iso).getTime() > Date.now());
}

export function StudentsSection({ admin: _admin }: { admin: AdminDashboardState; full?: boolean }) {
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<StudentCategory>("all");
  const [search, setSearch] = useState("");
  const [university, setUniversity] = useState("all");
  const [program, setProgram] = useState("all");
  const [role, setRole] = useState("all");
  const [xpTier, setXpTier] = useState<StudentXpTier>("all");
  const [sort, setSort] = useState<StudentSortKey>("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [showUniversities, setShowUniversities] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pendingAction, setPendingAction] = useState<PendingModAction | null>(null);
  const [detailStudent, setDetailStudent] = useState<StudentDirectoryRow | null>(null);
  const [msgTarget, setMsgTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const [msgTitle, setMsgTitle] = useState("Notice from Study2Earn");
  const [msgBody, setMsgBody] = useState("");
  const [busy, setBusy] = useState(false);

  const queryParams = useMemo(
    () => ({
      category,
      search: search.trim() || undefined,
      university: university !== "all" ? university : undefined,
      program: program !== "all" ? program : undefined,
      role: role !== "all" ? role : undefined,
      xpTier: xpTier !== "all" ? xpTier : undefined,
      sort,
      page,
      pageSize,
    }),
    [category, search, university, program, role, xpTier, sort, page, pageSize],
  );

  const dirQuery = useQuery({
    queryKey: ["admin", "students-directory", queryParams],
    queryFn: () => unwrap(adminStudentsDirectoryFn({ data: queryParams })),
    staleTime: 20_000,
  });

  const data = dirQuery.data;
  const rows = data?.items ?? [];
  const counts = data?.counts;
  const allPageSelected = rows.length > 0 && rows.every((r) => selectedIds.has(r.id));

  const hasFilters =
    category !== "all" ||
    search.trim() !== "" ||
    university !== "all" ||
    program !== "all" ||
    role !== "all" ||
    xpTier !== "all" ||
    sort !== "newest";

  const clearFilters = () => {
    setCategory("all");
    setSearch("");
    setUniversity("all");
    setProgram("all");
    setRole("all");
    setXpTier("all");
    setSort("newest");
    setPage(1);
    setSelectedIds(new Set());
  };

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "students-directory"] });
  };

  const handleExportCsv = async (onlySelected = false) => {
    setBusy(true);
    try {
      const res = await unwrap(
        exportStudentsDirectoryCsvFn({
          data: {
            ...queryParams,
            selectedIds: onlySelected ? [...selectedIds] : undefined,
          },
        }),
      );
      const url = URL.createObjectURL(new Blob([res.csv], { type: "text/csv;charset=utf-8;" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${res.rowCount} student record(s) to CSV.`);
    } catch (err) {
      toast.error(errorMessage(err, "Export failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkFlag = async (action: "exclude" | "include" | "mark_test" | "unmark_test") => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBusy(true);
    try {
      await unwrap(adminBulkLeaderboardUsersFn({ data: { userIds: ids, action } }));
      setSelectedIds(new Set());
      await refresh();
      toast.success(`Updated ${ids.length} account(s) (${action.replace("_", " ")}).`);
    } catch (err) {
      toast.error(errorMessage(err, "Bulk update failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleGrantPremium = async (userId: string, days: number | null) => {
    setBusy(true);
    try {
      await unwrap(adminUpdateUserFn({ data: { userId, premiumDays: days } }));
      await refresh();
      toast.success(days ? `Granted ${days} days of Premium.` : "Premium removed.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not update Premium status."));
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async () => {
    if (!msgTarget || !msgBody.trim()) return;
    setBusy(true);
    try {
      if (msgTarget.ids.length === 1) {
        await unwrap(
          adminMessageStudentFn({
            data: { userId: msgTarget.ids[0], message: msgBody.trim() },
          }),
        );
      } else {
        await unwrap(
          sendBroadcastFn({
            data: {
              title: msgTitle.trim() || "Notice from Study2Earn",
              body: msgBody.trim(),
              category: "announcement",
              audience: "user_ids",
              targetUserIds: msgTarget.ids,
            },
          }),
        );
      }
      toast.success(`Message sent to ${msgTarget.label}.`);
      setMsgTarget(null);
      setMsgBody("");
      setSelectedIds(new Set());
    } catch (err) {
      toast.error(errorMessage(err, "Could not send message."));
    } finally {
      setBusy(false);
    }
  };

  const triggerBulk = (kind: PendingModAction["kind"]) => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setPendingAction({
      userId: ids[0],
      userIds: ids,
      userName: `${ids.length} student(s)`,
      kind,
    });
  };

  return (
    <div className="space-y-5">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Scholar Directory & Segments"
        eyebrowIcon={Users}
        title="Students"
        description="Browse, filter, and manage real Postgres student accounts across 18 categories — XP adjustments, restrictions, targeted messages, university cohorts, and CSV exports."
        badges={
          <>
            <Badge className="bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 gap-1.5 font-semibold text-xs">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {counts?.active ?? 0} Active
            </Badge>
            {(counts?.cashout_ready ?? 0) > 0 && (
              <Badge className="bg-sky-500/15 text-sky-200 border border-sky-400/30 text-xs">
                {counts?.cashout_ready} Cash-Out Ready
              </Badge>
            )}
            {(counts?.flagged ?? 0) > 0 && (
              <Badge className="bg-rose-500/20 text-rose-200 border border-rose-400/40 text-xs">
                {counts?.flagged} Flagged
              </Badge>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5 text-xs"
              onClick={() => setShowUniversities((v) => !v)}
            >
              <Building2 className="size-3.5" />
              {showUniversities ? "Hide Universities" : "Universities"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5 text-xs"
              disabled={busy}
              onClick={() => void handleExportCsv(false)}
            >
              <Download className="size-3.5" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1.5 text-xs"
              disabled={dirQuery.isFetching}
              onClick={() => void refresh()}
            >
              <RefreshCw className={cn("size-3.5", dirQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* ── Quick Headline KPIs ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="All Accounts"
          value={(counts?.all ?? 0).toLocaleString()}
          sub={`${counts?.new_7d ?? 0} joined last 7 days`}
          icon={Users}
          accent="blue"
          active={category === "all"}
          onClick={() => {
            setCategory("all");
            setPage(1);
          }}
        />
        <AdminKpiCard
          label="Active & Verified"
          value={`${counts?.active ?? 0} / ${counts?.verified ?? 0}`}
          sub={`${counts?.premium ?? 0} premium accounts`}
          icon={CheckCircle2}
          accent="emerald"
          active={category === "active"}
          onClick={() => {
            setCategory("active");
            setPage(1);
          }}
        />
        <AdminKpiCard
          label="Cash-Out Ready"
          value={(counts?.cashout_ready ?? 0).toLocaleString()}
          sub="Withdrawable XP ≥ 500 (50 ETB)"
          icon={Wallet}
          accent="violet"
          active={category === "cashout_ready"}
          onClick={() => {
            setCategory("cashout_ready");
            setPage(1);
          }}
        />
        <AdminKpiCard
          label="Flagged / Restricted"
          value={`${counts?.flagged ?? 0} / ${counts?.restricted ?? 0}`}
          sub={`${counts?.suspended ?? 0} suspended`}
          icon={ShieldAlert}
          accent="rose"
          pulseDot={(counts?.flagged ?? 0) > 0}
          active={category === "flagged"}
          onClick={() => {
            setCategory("flagged");
            setPage(1);
          }}
        />
      </div>

      {/* ── Collapsible University Cohort Breakdown ── */}
      {showUniversities && data && (
        <Card className="admin-3d-card rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <GraduationCap className="size-4 text-sky-500" />
              University Cohorts (Click to Filter)
            </CardTitle>
            <CardDescription>
              Top universities by account count and average XP balance
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {data.topUniversities.map((u) => {
              const target = u.name === "University not set" ? "__missing__" : u.name;
              const isActive = university === target;
              return (
                <button
                  key={u.name}
                  type="button"
                  onClick={() => {
                    setUniversity(isActive ? "all" : target);
                    setPage(1);
                  }}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition cursor-pointer",
                    isActive
                      ? "border-sky-500 bg-sky-500/10"
                      : "border-border bg-muted/30 hover:border-sky-500/40",
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{u.name}</p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {u.students} student{u.students === 1 ? "" : "s"} · Avg {u.avgXp} XP
                    </p>
                  </div>
                  <Badge variant="secondary" className="font-mono text-[10px] shrink-0">
                    {u.totalXp.toLocaleString()}
                  </Badge>
                </button>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* ── 18 Categories Grouped Clearly ── */}
      <Card className="admin-3d-card rounded-2xl">
        <CardContent className="p-4 space-y-3">
          {CATEGORY_GROUPS.map((group) => (
            <div
              key={group.label}
              className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:w-28 shrink-0">
                {group.label}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {group.items.map((item) => {
                  const count = counts?.[item.key] ?? 0;
                  const active = category === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setCategory(item.key);
                        setPage(1);
                        setSelectedIds(new Set());
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap",
                        active
                          ? "border-sky-600 bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:border-sky-500 dark:text-slate-950"
                          : "border-border bg-background hover:border-sky-500/40 text-foreground/85",
                      )}
                    >
                      <span>{item.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums",
                          active
                            ? "bg-white/20 text-white dark:bg-slate-950/20 dark:text-slate-950"
                            : item.tone === "rose" && count > 0
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : item.tone === "emerald" && count > 0
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : item.tone === "amber" && count > 0
                                  ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                  : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* ── Main Directory Card ── */}
      <Card className="admin-3d-card rounded-2xl">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-base">
                Student Directory ({data?.total ?? 0})
              </CardTitle>
              <CardDescription>
                Server-filtered &amp; paginated across live Postgres records. Click any row name to
                open full details &amp; controls.
              </CardDescription>
            </div>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={clearFilters}
              >
                <X className="size-3.5" />
                Clear Filters
              </Button>
            )}
          </div>

          {/* Search + Multi-Facet Dropdown Toolbar */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <div className="relative col-span-2 sm:col-span-1 w-full sm:flex-1 sm:min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                placeholder="Search name, email, university, department…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>

            <Select
              value={university}
              onValueChange={(v) => {
                setUniversity(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-44 text-xs">
                <SelectValue placeholder="University" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Universities</SelectItem>
                <SelectItem value="__missing__">University not set</SelectItem>
                {(data?.universities ?? []).map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={program}
              onValueChange={(v) => {
                setProgram(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-40 text-xs">
                <SelectValue placeholder="Program" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Programs</SelectItem>
                <SelectItem value="__missing__">Program not set</SelectItem>
                {(data?.programs ?? []).map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={role}
              onValueChange={(v) => {
                setRole(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-32 text-xs">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r].en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={xpTier}
              onValueChange={(v) => {
                setXpTier(v as StudentXpTier);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-32 text-xs">
                <SelectValue placeholder="XP Tier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All XP</SelectItem>
                <SelectItem value="zero">0 XP</SelectItem>
                <SelectItem value="low">1–499 XP</SelectItem>
                <SelectItem value="mid">500–1,999 XP</SelectItem>
                <SelectItem value="high">2,000+ XP</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={sort}
              onValueChange={(v) => {
                setSort(v as StudentSortKey);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 col-span-2 sm:col-span-1 w-full sm:w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest Joined</SelectItem>
                <SelectItem value="oldest">Oldest Joined</SelectItem>
                <SelectItem value="xp_desc">Highest XP</SelectItem>
                <SelectItem value="xp_asc">Lowest XP</SelectItem>
                <SelectItem value="reading_desc">Most Reading</SelectItem>
                <SelectItem value="exams_desc">Most Exams</SelectItem>
                <SelectItem value="last_login_desc">Recently Active</SelectItem>
                <SelectItem value="name_asc">Name A–Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-border">
            <Table className="min-w-[820px]">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-10 text-center">
                    <Checkbox
                      checked={allPageSelected}
                      onCheckedChange={(checked) => {
                        const next = new Set(selectedIds);
                        for (const r of rows) {
                          if (checked) next.add(r.id);
                          else next.delete(r.id);
                        }
                        setSelectedIds(next);
                      }}
                      aria-label="Select page"
                    />
                  </TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>University / Dept</TableHead>
                  <TableHead className="text-right">Learning</TableHead>
                  <TableHead className="text-right">XP / Withdrawable</TableHead>
                  <TableHead>Flags &amp; Status</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {dirQuery.isPending ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      Loading student directory from Postgres…
                    </TableCell>
                  </TableRow>
                ) : dirQuery.isError ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-12 text-center text-xs text-rose-600">
                      {errorMessage(dirQuery.error, "Could not load student directory.")}
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-12 text-center text-xs text-muted-foreground"
                    >
                      No students match this category and filter combination.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((st, idx) => {
                    const checked = selectedIds.has(st.id);
                    const frozen = isActiveFuture(st.withdrawalFrozenUntil);
                    const muted = isActiveFuture(st.commentMutedUntil);
                    const examBanned = isActiveFuture(st.examBannedUntil);
                    const premium = isActiveFuture(st.premiumUntil);
                    return (
                      <TableRow
                        key={st.id}
                        data-state={checked ? "selected" : undefined}
                        className="hover:bg-sky-50/40 dark:hover:bg-sky-950/20"
                      >
                        <TableCell className="text-center">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) => {
                              const next = new Set(selectedIds);
                              if (v) next.add(st.id);
                              else next.delete(st.id);
                              setSelectedIds(next);
                            }}
                            aria-label={`Select ${st.name}`}
                          />
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => setDetailStudent(st)}
                            className="flex items-center gap-2.5 text-left hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                          >
                            <Avatar className="size-8 shrink-0 border border-border">
                              <AvatarFallback
                                className={cn(
                                  "text-[11px] font-bold",
                                  avatarTones[idx % avatarTones.length],
                                )}
                              >
                                {initials(st.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold truncate">{st.name}</span>
                                {st.emailVerified && (
                                  <span
                                    title="Email verified"
                                    className="text-emerald-600 text-[10px]"
                                  >
                                    ✓
                                  </span>
                                )}
                                {premium && <Crown className="size-3 text-amber-500 shrink-0" />}
                              </div>
                              <p className="text-[10px] font-mono text-muted-foreground truncate">
                                {st.email}
                              </p>
                            </div>
                          </button>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium truncate max-w-[190px]">
                            {st.university || (
                              <span className="text-muted-foreground italic">
                                University not set
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate max-w-[190px]">
                            {st.program || "Department not set"} ·{" "}
                            {ROLE_LABELS[st.role as keyof typeof ROLE_LABELS]?.en ?? st.role}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          <div>
                            {st.passedExamCount}/{st.examCount} exams
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {fmtReading(st.readingSeconds)} · {st.referralCount} ref
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          <div className="font-bold">{st.xpBalance.toLocaleString()} XP</div>
                          <div className="text-[10px] text-muted-foreground">
                            {st.withdrawableXp.toLocaleString()} cash-out
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            <Badge
                              variant={st.status === "suspended" ? "destructive" : "secondary"}
                              className={cn(
                                "text-[9px] uppercase",
                                st.status === "active" &&
                                  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                              )}
                            >
                              {st.status}
                            </Badge>
                            {st.isTest && (
                              <Badge variant="outline" className="text-[9px]">
                                Test
                              </Badge>
                            )}
                            {st.leaderboardExcluded && (
                              <Badge variant="outline" className="text-[9px]">
                                LB Hidden
                              </Badge>
                            )}
                            {frozen && (
                              <Badge
                                variant="outline"
                                className="text-[9px] border-amber-500/40 text-amber-700"
                              >
                                Frozen $
                              </Badge>
                            )}
                            {muted && (
                              <Badge
                                variant="outline"
                                className="text-[9px] border-sky-500/40 text-sky-700"
                              >
                                Muted
                              </Badge>
                            )}
                            {examBanned && (
                              <Badge
                                variant="outline"
                                className="text-[9px] border-rose-500/40 text-rose-700"
                              >
                                Exam Ban
                              </Badge>
                            )}
                            {(st.activeStrikes > 0 || st.withheldExamCount > 0) && (
                              <Badge
                                variant="outline"
                                className="text-[9px] border-rose-500/40 text-rose-700"
                              >
                                {st.activeStrikes}S/{st.withheldExamCount}W
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-8">
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => setDetailStudent(st)}>
                                <Users className="mr-2 size-3.5" />
                                Open full details
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setMsgTarget({ ids: [st.id], label: st.name })}
                              >
                                <Mail className="mr-2 size-3.5" />
                                Send message
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: "grant_xp",
                                  })
                                }
                              >
                                <Plus className="mr-2 size-3.5 text-emerald-600" />
                                Grant +XP
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: "deduct_xp",
                                  })
                                }
                              >
                                <Minus className="mr-2 size-3.5 text-rose-600" />
                                Minus -XP
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: frozen ? "unfreeze_withdrawals" : "freeze_withdrawals",
                                  })
                                }
                              >
                                <Lock className="mr-2 size-3.5" />
                                {frozen ? "Unfreeze payouts" : "Freeze payouts"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: muted ? "unmute_comments" : "mute_comments",
                                  })
                                }
                              >
                                <VolumeX className="mr-2 size-3.5" />
                                {muted ? "Unmute comments" : "Mute comments"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: examBanned ? "unban_exams" : "ban_exams",
                                  })
                                }
                              >
                                <AlertTriangle className="mr-2 size-3.5" />
                                {examBanned ? "Allow paid exams" : "Ban paid exams"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: st.leaderboardExcluded
                                      ? "show_leaderboard"
                                      : "hide_leaderboard",
                                  })
                                }
                              >
                                <EyeOff className="mr-2 size-3.5" />
                                {st.leaderboardExcluded ? "Show on leaderboard" : "Hide from LB"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: "strike",
                                  })
                                }
                              >
                                <Shield className="mr-2 size-3.5" />
                                Issue strike
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => void handleGrantPremium(st.id, premium ? null : 30)}
                              >
                                <Crown className="mr-2 size-3.5 text-amber-500" />
                                {premium ? "Remove Premium" : "Grant 30d Premium"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className={
                                  st.status === "suspended"
                                    ? "text-emerald-700"
                                    : "text-destructive"
                                }
                                onClick={() =>
                                  setPendingAction({
                                    userId: st.id,
                                    userName: st.name,
                                    kind: st.status === "suspended" ? "unsuspend" : "suspend",
                                  })
                                }
                              >
                                {st.status === "suspended" ? (
                                  <>
                                    <UserCheck className="mr-2 size-3.5" />
                                    Reactivate account
                                  </>
                                ) : (
                                  <>
                                    <Ban className="mr-2 size-3.5" />
                                    Suspend account
                                  </>
                                )}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination + Page Size */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>
                Page <strong className="text-foreground">{data?.page ?? 1}</strong> of{" "}
                <strong className="text-foreground">{data?.pageCount ?? 1}</strong> (
                {data?.total ?? 0} accounts)
              </span>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-7 w-24 text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 / page</SelectItem>
                  <SelectItem value="25">25 / page</SelectItem>
                  <SelectItem value="50">50 / page</SelectItem>
                  <SelectItem value="100">100 / page</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={!data || page >= data.pageCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Floating Bulk Actions Bar ── */}
      {selectedIds.size > 0 && (
        <div className="sticky bottom-20 md:bottom-4 z-40 mx-auto flex max-w-5xl flex-wrap items-center gap-1.5 rounded-2xl border border-sky-500/40 bg-slate-950/95 p-3 text-white shadow-2xl backdrop-blur">
          <span className="px-2 text-xs font-bold tabular-nums">{selectedIds.size} selected</span>
          <Button
            size="sm"
            className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
            onClick={() => triggerBulk("grant_xp")}
          >
            +XP
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="h-7 text-[11px]"
            onClick={() => triggerBulk("deduct_xp")}
          >
            -XP
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1"
            onClick={() =>
              setMsgTarget({ ids: [...selectedIds], label: `${selectedIds.size} student(s)` })
            }
          >
            <Megaphone className="size-3" />
            Message
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20"
            onClick={() => triggerBulk("freeze_withdrawals")}
          >
            Freeze $
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20"
            onClick={() => triggerBulk("mute_comments")}
          >
            Mute
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20"
            onClick={() => triggerBulk("warning")}
          >
            Warn
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1"
            disabled={busy}
            onClick={() => void handleBulkFlag("mark_test")}
          >
            <FlaskConical className="size-3" />
            Mark Test
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1"
            disabled={busy}
            onClick={() => void handleBulkFlag("exclude")}
          >
            <UserMinus className="size-3" />
            Hide LB
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20"
            onClick={() => triggerBulk("unsuspend")}
          >
            Restore
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] border-rose-400/50 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30"
            onClick={() => triggerBulk("suspend")}
          >
            Suspend
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white/10 border-white/20 text-white hover:bg-white/20 gap-1"
            disabled={busy}
            onClick={() => void handleExportCsv(true)}
          >
            <Download className="size-3" />
            CSV
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="ml-auto h-7 w-7 text-slate-300 hover:text-white"
            onClick={() => setSelectedIds(new Set())}
            aria-label="Clear selection"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {/* ── Student Profile & Actions Drawer ── */}
      <Sheet open={!!detailStudent} onOpenChange={(open) => !open && setDetailStudent(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          {detailStudent && (
            <div className="space-y-5">
              <SheetHeader>
                <SheetTitle className="font-serif flex items-center gap-2">
                  {detailStudent.name}
                  {isActiveFuture(detailStudent.premiumUntil) && (
                    <Crown className="size-4 text-amber-500" />
                  )}
                </SheetTitle>
                <SheetDescription className="font-mono text-xs">
                  {detailStudent.email}
                </SheetDescription>
              </SheetHeader>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
                    <Coins className="size-3" /> XP Balance
                  </div>
                  <div className="text-lg font-bold font-mono mt-0.5">
                    {detailStudent.xpBalance.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {detailStudent.withdrawableXp.toLocaleString()} withdrawable
                  </div>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
                    <Award className="size-3" /> Exams
                  </div>
                  <div className="text-lg font-bold font-mono mt-0.5">
                    {detailStudent.passedExamCount}/{detailStudent.examCount}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {detailStudent.withheldExamCount} withheld
                  </div>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
                    <Clock className="size-3" /> Reading
                  </div>
                  <div className="text-lg font-bold font-mono mt-0.5">
                    {fmtReading(detailStudent.readingSeconds)}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {detailStudent.referralCount} referral(s)
                  </div>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
                    <Wallet className="size-3" /> Payouts
                  </div>
                  <div className="text-lg font-bold font-mono mt-0.5">
                    {detailStudent.payoutTotalEtb.toLocaleString()} ETB
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {detailStudent.activeStrikes}S / {detailStudent.warningCount}W
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs border-t pt-4">
                <p>
                  <strong className="text-muted-foreground">University:</strong>{" "}
                  {detailStudent.university || "Not set"}
                </p>
                <p>
                  <strong className="text-muted-foreground">Department:</strong>{" "}
                  {detailStudent.program || "Not set"}
                </p>
                <p>
                  <strong className="text-muted-foreground">Joined:</strong>{" "}
                  {new Date(detailStudent.createdAt).toLocaleString()}
                </p>
                <p>
                  <strong className="text-muted-foreground">Last login:</strong>{" "}
                  {detailStudent.lastLoginAt
                    ? new Date(detailStudent.lastLoginAt).toLocaleString()
                    : "Never"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t pt-4">
                <Button
                  size="sm"
                  variant="outline"
                  className="text-emerald-700 gap-1"
                  onClick={() =>
                    setPendingAction({
                      userId: detailStudent.id,
                      userName: detailStudent.name,
                      kind: "grant_xp",
                    })
                  }
                >
                  <Plus className="size-3.5" /> Grant +XP
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-rose-700 gap-1"
                  onClick={() =>
                    setPendingAction({
                      userId: detailStudent.id,
                      userName: detailStudent.name,
                      kind: "deduct_xp",
                    })
                  }
                >
                  <Minus className="size-3.5" /> Minus -XP
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  onClick={() =>
                    setMsgTarget({ ids: [detailStudent.id], label: detailStudent.name })
                  }
                >
                  <Mail className="size-3.5" /> Message
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPendingAction({
                      userId: detailStudent.id,
                      userName: detailStudent.name,
                      kind: isActiveFuture(detailStudent.withdrawalFrozenUntil)
                        ? "unfreeze_withdrawals"
                        : "freeze_withdrawals",
                    })
                  }
                >
                  {isActiveFuture(detailStudent.withdrawalFrozenUntil) ? "Unfreeze $" : "Freeze $"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPendingAction({
                      userId: detailStudent.id,
                      userName: detailStudent.name,
                      kind: isActiveFuture(detailStudent.commentMutedUntil)
                        ? "unmute_comments"
                        : "mute_comments",
                    })
                  }
                >
                  {isActiveFuture(detailStudent.commentMutedUntil) ? "Unmute" : "Mute"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPendingAction({
                      userId: detailStudent.id,
                      userName: detailStudent.name,
                      kind: isActiveFuture(detailStudent.examBannedUntil)
                        ? "unban_exams"
                        : "ban_exams",
                    })
                  }
                >
                  {isActiveFuture(detailStudent.examBannedUntil) ? "Allow Exams" : "Ban Exams"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPendingAction({
                      userId: detailStudent.id,
                      userName: detailStudent.name,
                      kind: detailStudent.leaderboardExcluded
                        ? "show_leaderboard"
                        : "hide_leaderboard",
                    })
                  }
                >
                  {detailStudent.leaderboardExcluded ? "Show LB" : "Hide LB"}
                </Button>
                <Button
                  size="sm"
                  variant={detailStudent.status === "suspended" ? "outline" : "destructive"}
                  onClick={() =>
                    setPendingAction({
                      userId: detailStudent.id,
                      userName: detailStudent.name,
                      kind: detailStudent.status === "suspended" ? "unsuspend" : "suspend",
                    })
                  }
                >
                  {detailStudent.status === "suspended" ? "Reactivate" : "Suspend"}
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* ── Reusable 15-Action Moderation Modal (Single + Bulk) ── */}
      <ModerationActionDialog
        action={pendingAction}
        onClose={() => setPendingAction(null)}
        onDone={async () => {
          setSelectedIds(new Set());
          await refresh();
        }}
      />

      {/* ── Message / Bulk Broadcast Modal ── */}
      <Dialog open={!!msgTarget} onOpenChange={(open) => !open && setMsgTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Message {msgTarget?.label}</DialogTitle>
            <DialogDescription>
              {msgTarget && msgTarget.ids.length > 1
                ? "Sends a targeted in-app broadcast notification to every selected student."
                : "Sent directly to their in-app notification bell."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            {msgTarget && msgTarget.ids.length > 1 && (
              <div className="grid gap-1.5">
                <Label htmlFor="stu-msg-title">Notification Title</Label>
                <Input
                  id="stu-msg-title"
                  value={msgTitle}
                  onChange={(e) => setMsgTitle(e.target.value)}
                />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="stu-msg-body">Message</Label>
              <Textarea
                id="stu-msg-body"
                rows={4}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write a clear notice…"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMsgTarget(null)}>
              Cancel
            </Button>
            <Button disabled={busy || !msgBody.trim()} onClick={() => void handleSendMessage()}>
              {busy ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
