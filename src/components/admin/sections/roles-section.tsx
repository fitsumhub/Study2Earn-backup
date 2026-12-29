import { PermissionsMatrix } from "@/components/admin/sections/permissions-matrix";
import {
  Banknote,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Inbox,
  Loader2,
  Lock,
  Power,
  RefreshCw,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { csvCell } from "@/lib/csv";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { adminListUsersFn, adminUpdateUserFn, resetStaffMfaFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  getRbacPolicyFn,
  listRoleRequestsFn,
  reviewRoleRequestFn,
  saveRbacPolicyFn,
} from "@/lib/api/roles.functions";
import { findUniversity } from "@/lib/ethiopian-universities";
import {
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  ROLES,
  roleCan,
  type Permission,
  type Role,
} from "@/lib/platform/constants";
import {
  DEFAULT_RBAC_POLICY,
  REQUESTABLE_ROLES,
  ROLE_BADGE_STYLES,
  ROLE_CAPABILITIES,
  ROLE_REQUEST_STATUSES,
  ROLE_REQUEST_STATUS_META,
  TOGGLEABLE_CONSOLE_ROLES,
  type RbacPolicyDto,
  type RequestableRole,
  type RoleCountsDto,
  type RoleRequestDto,
  type RoleRequestStatus,
} from "@/lib/platform/role-requests-schemas";
import { cn } from "@/lib/utils";

const EMPTY_COUNTS: RoleCountsDto = {
  pendingRequests: 0,
  superadmins: 0,
  admins: 0,
  editors: 0,
  paymentManagers: 0,
  contentManagers: 0,
  authors: 0,
  contributors: 0,
  students: 0,
};

type DirectoryUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: string;
  university: string | null;
  articles: number;
  exams: number;
  created_at: string;
};

const PERMISSION_LABELS: Record<Permission, string> = {
  "article.manage": "Manage all articles",
  "article.write": "Write & publish own articles",
  "article.submit": "Submit articles for review",
  "exam.manage": "Manage all exams",
  "exam.submit": "Submit past exams",
  "taxonomy.manage": "Manage categories & tags",
  "comment.moderate": "Moderate comments",
  "report.manage": "Resolve reports",
  "seo.manage": "SEO & redirects",
  "media.manage": "Manage media library",
  "promo.manage": "Sponsors, ads & inquiries",
  "analytics.view": "View analytics",
  "submissions.review": "Review submissions",
  "authors.manage": "Manage authors",
  "users.manage": "Manage non-admin users & requests",
  "rbac.manage": "RBAC ON/OFF switches & admin management",
  "payments.manage": "Withdrawals, payouts & payment settings",
  "settings.manage": "Platform settings & economy",
  "academics.manage": "AI study, site content & submission switches",
  "theme.manage": "Theme studio & schedules",
  "audit.view": "Audit logs & system tests",
};

function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function relativeTime(iso: string) {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function isSlaOverdue(r: RoleRequestDto) {
  return r.status === "pending" && Date.now() - new Date(r.createdAt).getTime() > 24 * 3_600_000;
}

function initialsOf(name?: string | null) {
  const parts = (name || "U").trim().split(/\s+/).filter(Boolean);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : (parts[0]?.slice(0, 2) ?? "US").toUpperCase();
}

const AVATAR_TINT: Record<RequestableRole, string> = {
  admin: "from-rose-500 to-orange-500",
  editor: "from-indigo-500 to-blue-600",
  payment_manager: "from-amber-400 to-amber-600",
  content_manager: "from-violet-500 to-purple-600",
  author: "from-sky-500 to-cyan-600",
  contributor: "from-emerald-500 to-teal-600",
};

const QUICK_NOTES = [
  { label: "Welcome", text: "Verified — welcome to the Study2Earn team!" },
  { label: "Finance Approved", text: "Approved for Withdrawal & Payout management only." },
  { label: "Needs Details", text: "Please share your campus role or reference link and reapply." },
  {
    label: "Start as Contributor",
    text: "Start by submitting verified content as a Contributor first.",
  },
] as const;

const TWO_STEP_ROLES: Role[] = ["superadmin", "admin", "payment_manager", "content_manager"];

export function RolesSection() {
  const { user: currentUser, refresh: refreshSession } = usePlatformSession();
  const qc = useQueryClient();
  const isSuperadmin = currentUser?.role === "superadmin";
  const [tab, setTab] = useState("requests");

  // RBAC ON/OFF policy state (editable only by superadmin)
  const [policy, setPolicy] = useState<RbacPolicyDto>(DEFAULT_RBAC_POLICY);
  const [policyLoading, setPolicyLoading] = useState(true);
  const [policySaving, setPolicySaving] = useState(false);

  // Requests state
  const [requests, setRequests] = useState<RoleRequestDto[]>([]);
  const [counts, setCounts] = useState<RoleCountsDto>(EMPTY_COUNTS);
  const [reqLoading, setReqLoading] = useState(true);
  const [reqError, setReqError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<RoleRequestStatus | "all">("pending");
  const [roleFilter, setRoleFilter] = useState<RequestableRole | "all">("all");
  const [reqSearch, setReqSearch] = useState("");

  // Review drawer state
  const [selected, setSelected] = useState<RoleRequestDto | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);

  // User role directory state
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirSearch, setDirSearch] = useState("");
  const [dirRole, setDirRole] = useState<Role | "all">("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setReqLoading(true);
    setReqError(null);
    try {
      const res = await unwrap(
        listRoleRequestsFn({
          data: {
            status: statusFilter === "all" ? null : statusFilter,
            role: roleFilter === "all" ? null : roleFilter,
            q: reqSearch.trim() || null,
          },
        }),
      );
      setRequests(res.items);
      setCounts(res.counts);
    } catch (e) {
      setReqError(errorMessage(e));
    } finally {
      setReqLoading(false);
    }
  }, [statusFilter, roleFilter, reqSearch]);

  const loadDirectory = useCallback(async () => {
    setDirLoading(true);
    try {
      const res = await unwrap(
        adminListUsersFn({
          data: {
            query: dirSearch.trim() || undefined,
            role: dirRole === "all" ? undefined : dirRole,
            page: 1,
            pageSize: 50,
          },
        }),
      );
      setUsers(res.items as DirectoryUser[]);
    } catch (e) {
      toast.error("Could not load users", { description: errorMessage(e) });
    } finally {
      setDirLoading(false);
    }
  }, [dirSearch, dirRole]);

  const loadPolicy = useCallback(async () => {
    setPolicyLoading(true);
    try {
      const p = await unwrap(getRbacPolicyFn());
      setPolicy(p);
    } catch {
      /* keep defaults on read error */
    } finally {
      setPolicyLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  const handleSavePolicy = async () => {
    if (!isSuperadmin) return;
    setPolicySaving(true);
    try {
      const saved = await unwrap(saveRbacPolicyFn({ data: policy }));
      setPolicy(saved);
      await qc.invalidateQueries({ queryKey: ["rbac-policy"] });
      toast.success("RBAC access controls saved", {
        description: saved.roleRequestsEnabled
          ? "Live switches updated across Study2Earn."
          : "Role requests paused and disabled console sessions revoked.",
      });
    } catch (e) {
      toast.error("Could not save access controls", { description: errorMessage(e) });
    } finally {
      setPolicySaving(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => void loadRequests(), 200);
    return () => window.clearTimeout(t);
  }, [loadRequests]);

  useEffect(() => {
    if (tab !== "directory") return;
    const t = window.setTimeout(() => void loadDirectory(), 200);
    return () => window.clearTimeout(t);
  }, [tab, loadDirectory]);

  const openRequest = (r: RoleRequestDto) => {
    setSelected(r);
    setReviewNote(r.reviewNote ?? "");
  };

  const handleDecision = async (decision: "approved" | "rejected") => {
    if (!selected) return;
    setReviewing(true);
    try {
      await unwrap(
        reviewRoleRequestFn({
          data: {
            id: selected.id,
            decision,
            reviewNote: reviewNote.trim() || null,
          },
        }),
      );
      toast.success(
        decision === "approved"
          ? `Approved ${selected.refCode} — granted ${ROLE_LABELS[selected.requestedRole].en}`
          : `Declined ${selected.refCode}`,
      );
      setSelected(null);
      await loadRequests();
      if (tab === "directory") await loadDirectory();
      void refreshSession();
    } catch (e) {
      toast.error("Could not review request", { description: errorMessage(e) });
    } finally {
      setReviewing(false);
    }
  };

  const [resetFor, setResetFor] = useState<{ id: string; name: string } | null>(null);
  const resetTwoStep = async () => {
    if (!resetFor) return;
    setUpdatingId(resetFor.id);
    try {
      await unwrap(resetStaffMfaFn({ data: { userId: resetFor.id } }));
      toast.success(`${resetFor.name} must set up two-step sign-in again`);
    } catch (e) {
      toast.error("Could not reset two-step sign-in", { description: errorMessage(e) });
    } finally {
      setUpdatingId(null);
      setResetFor(null);
    }
  };

  const handleDirectRoleChange = async (userId: string, newRole: Role) => {
    setUpdatingId(userId);
    try {
      await unwrap(adminUpdateUserFn({ data: { userId, role: newRole } }));
      toast.success(`Role updated to ${ROLE_LABELS[newRole].en}`);
      await loadDirectory();
      await loadRequests();
    } catch (e) {
      toast.error("Could not change role", { description: errorMessage(e) });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AlertDialog open={!!resetFor} onOpenChange={(open) => !open && setResetFor(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset two-step sign-in for {resetFor?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Do this only after you have checked it is really them. Their old codes stop working
              and the next person to sign in with their password sets up a new phone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void resetTwoStep()}>Reset</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AdminSectionBanner
        variant="navy"
        eyebrow="Access Control (RBAC)"
        eyebrowIcon={ShieldCheck}
        title="Roles & Access Requests"
        description="Review user requests for contributor, author, editor, or administrator access, and manage role assignments across Study2Earn."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void loadRequests();
              if (tab === "directory") void loadDirectory();
            }}
            className="gap-1.5"
          >
            <RefreshCw className={cn("size-3.5", (reqLoading || dirLoading) && "animate-spin")} />
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard
          label="Pending Requests"
          value={counts.pendingRequests}
          sub="Awaiting admin decision"
          icon={Clock}
          accent="amber"
          pulseDot={counts.pendingRequests > 0}
          onClick={() => {
            setTab("requests");
            setStatusFilter("pending");
          }}
        />
        <AdminKpiCard
          label="Super & Admins"
          value={counts.superadmins + counts.admins}
          sub={`${counts.superadmins} superadmin · ${counts.admins} admin`}
          icon={Crown}
          accent="rose"
        />
        <AdminKpiCard
          label="Staff & Payment Mgrs"
          value={counts.editors + counts.authors + counts.paymentManagers + counts.contentManagers}
          sub={`${counts.editors} ed · ${counts.contentManagers} acad · ${counts.paymentManagers} pay · ${counts.authors} auth`}
          icon={UserCog}
          accent="violet"
        />
        <AdminKpiCard
          label="Contributors & Students"
          value={counts.contributors + counts.students}
          sub={`${counts.contributors} contributors`}
          icon={Users}
          accent="blue"
        />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="requests" className="gap-1.5">
            <Inbox className="size-3.5" />
            Access Requests
            {counts.pendingRequests > 0 && (
              <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-px text-[10px] font-bold text-white">
                {counts.pendingRequests}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="directory" className="gap-1.5">
            <Users className="size-3.5" />
            Users &amp; Roles
          </TabsTrigger>
          <TabsTrigger value="matrix" className="gap-1.5">
            <Shield className="size-3.5" />
            Permissions Matrix
          </TabsTrigger>
          <TabsTrigger value="controls" className="gap-1.5">
            <Power className="size-3.5" />
            Access Controls (ON/OFF)
            {!policy.roleRequestsEnabled && (
              <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-px text-[9px] font-bold uppercase text-white">
                OFF
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Role Requests Queue */}
        <TabsContent value="requests" className="space-y-4">
          <Card>
            <CardContent className="p-4 space-y-3">
              {/* Status filter pills */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["pending", "approved", "rejected", "cancelled", "all"] as const).map((s) => {
                    const active = statusFilter === s;
                    const label = s === "all" ? "All" : ROLE_REQUEST_STATUS_META[s].label;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStatusFilter(s)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer",
                          active
                            ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                            : "border-border bg-card text-muted-foreground hover:border-sky-400/50 hover:text-foreground",
                        )}
                      >
                        {label}
                        {s === "pending" && counts.pendingRequests > 0 && (
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums",
                              active
                                ? "bg-white/25 text-white"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                            )}
                          >
                            {counts.pendingRequests}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={requests.length === 0}
                  onClick={() => {
                    const esc = csvCell;
                    const header = [
                      "Ref",
                      "Applicant",
                      "Email",
                      "University",
                      "From",
                      "Requested",
                      "Status",
                      "Submitted",
                    ]
                      .map(esc)
                      .join(",");
                    const body = requests.map((r) =>
                      [
                        r.refCode,
                        r.userName ?? "",
                        r.userEmail ?? "",
                        r.organization ?? r.userUniversity ?? "",
                        r.currentRole,
                        r.requestedRole,
                        r.status,
                        r.createdAt,
                      ]
                        .map(esc)
                        .join(","),
                    );
                    const blob = new Blob([[header, ...body].join("\n")], { type: "text/csv" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `study2earn-access-requests-${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success(`Exported ${requests.length} access requests`);
                  }}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Download className="size-3.5" />
                  Export CSV
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search applicant, email, university, ref…"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    className="h-9 pl-9 text-xs"
                  />
                </div>
                <Select
                  value={roleFilter}
                  onValueChange={(v) => setRoleFilter(v as RequestableRole | "all")}
                >
                  <SelectTrigger className="h-9 w-full sm:w-[175px] text-xs">
                    <SelectValue placeholder="Requested role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All roles</SelectItem>
                    {REQUESTABLE_ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r].en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              {reqError ? (
                <div className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">
                  {reqError}
                </div>
              ) : reqLoading && requests.length === 0 ? (
                <div className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Loading access requests…
                </div>
              ) : requests.length === 0 ? (
                <div className="p-6">
                  <AdminEmptyState
                    icon={Inbox}
                    title="No matching access requests"
                    description="When users apply for contributor, author, payment manager, editor, or admin access from /profile, they appear here for review."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Applicant</TableHead>
                        <TableHead>Role Transition</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Reference</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {requests.map((r) => {
                        const uni = findUniversity(r.organization || r.userUniversity);
                        const overdue = isSlaOverdue(r);
                        return (
                          <TableRow
                            key={r.id}
                            onClick={() => openRequest(r)}
                            className="group cursor-pointer hover:bg-muted/50"
                          >
                            <TableCell>
                              <div className="flex items-center gap-3 min-w-[210px]">
                                <span
                                  className={cn(
                                    "grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xs font-bold text-white shadow-xs",
                                    AVATAR_TINT[r.requestedRole],
                                  )}
                                >
                                  {initialsOf(r.userName)}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm leading-tight truncate">
                                    {r.userName || "User"}
                                  </p>
                                  <p className="text-xs text-muted-foreground truncate max-w-[210px]">
                                    {r.userEmail}
                                  </p>
                                  {(r.organization || r.userUniversity) && (
                                    <span className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground">
                                      {uni?.logo && (
                                        <img
                                          src={uni.logo}
                                          alt=""
                                          width={13}
                                          height={13}
                                          className="size-3.5 rounded-sm object-contain"
                                        />
                                      )}
                                      <span className="truncate max-w-[180px]">
                                        {uni?.short ?? r.organization ?? r.userUniversity}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className={ROLE_BADGE_STYLES[r.currentRole]}
                                  >
                                    {ROLE_LABELS[r.currentRole].en}
                                  </Badge>
                                  <span className="text-xs text-muted-foreground">→</span>
                                  <Badge
                                    variant="outline"
                                    className={ROLE_BADGE_STYLES[r.requestedRole]}
                                  >
                                    {ROLE_LABELS[r.requestedRole].en}
                                  </Badge>
                                </div>
                                {r.requestedRole === "admin" && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                    <ShieldAlert className="size-3" /> High Privilege · Superadmin
                                  </span>
                                )}
                                {r.requestedRole === "payment_manager" && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    <Banknote className="size-3" /> Financial Scope Only
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <Badge
                                  variant="outline"
                                  className={ROLE_REQUEST_STATUS_META[r.status].badgeClass}
                                >
                                  {ROLE_REQUEST_STATUS_META[r.status].label}
                                </Badge>
                                <span
                                  className={cn(
                                    "text-[10.5px]",
                                    overdue
                                      ? "font-bold text-rose-600 dark:text-rose-400"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {relativeTime(r.createdAt)}
                                  {overdue ? " · >24h" : ""}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void navigator.clipboard
                                    .writeText(r.refCode)
                                    .then(() => toast.success(`Copied ${r.refCode}`));
                                }}
                                className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-[11px] font-semibold transition hover:border-sky-400 cursor-pointer"
                              >
                                {r.refCode}
                                <Copy className="size-2.5 text-muted-foreground" />
                              </button>
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300"
                              >
                                Review
                                <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Server User Role Directory */}
        <TabsContent value="directory" className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name or email…"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={dirRole} onValueChange={(v) => setDirRole(v as Role | "all")}>
                <SelectTrigger className="w-[165px]">
                  <SelectValue placeholder="Filter by role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r].en}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              {dirLoading && users.length === 0 ? (
                <div className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Loading accounts…
                </div>
              ) : users.length === 0 ? (
                <div className="p-6">
                  <AdminEmptyState
                    icon={Users}
                    title="No accounts found"
                    description="Try clearing the search query or role filter."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Account</TableHead>
                        <TableHead>University</TableHead>
                        <TableHead>Activity</TableHead>
                        <TableHead>Role</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {users.map((u) => {
                        const isSelf = currentUser?.id === u.id;
                        return (
                          <TableRow key={u.id}>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div>
                                  <p className="font-semibold text-sm leading-tight">
                                    {u.name}{" "}
                                    {isSelf && (
                                      <span className="text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">
                                        (You)
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-xs text-muted-foreground">{u.email}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {u.university || "—"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {u.articles} articles · {u.exams} exams
                            </TableCell>
                            <TableCell className="w-[190px]">
                              <Select
                                value={u.role}
                                disabled={
                                  isSelf ||
                                  updatingId === u.id ||
                                  (!isSuperadmin && (u.role === "superadmin" || u.role === "admin"))
                                }
                                onValueChange={(v) => void handleDirectRoleChange(u.id, v as Role)}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {ROLES.filter(
                                    (r) =>
                                      isSuperadmin ||
                                      r === u.role ||
                                      (r !== "superadmin" && r !== "admin"),
                                  ).map((r) => (
                                    <SelectItem key={r} value={r}>
                                      {ROLE_LABELS[r].en}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              {isSuperadmin && !isSelf && TWO_STEP_ROLES.includes(u.role) && (
                                <Button
                                  variant="link"
                                  size="sm"
                                  className="h-7 px-0 text-xs"
                                  disabled={updatingId === u.id}
                                  onClick={() => setResetFor({ id: u.id, name: u.name })}
                                >
                                  Reset two-step sign-in
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Permissions Matrix */}
        <TabsContent value="matrix">
          <PermissionsMatrix labels={PERMISSION_LABELS} />
        </TabsContent>

        {/* Tab 4: Superadmin RBAC ON/OFF Controls */}
        <TabsContent value="controls" className="space-y-4">
          {!isSuperadmin && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/80 bg-amber-50/80 p-4 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
              <Lock className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong>Superadmin only (read-only view):</strong> only a{" "}
                <strong>Superadmin</strong> can switch role requests ON/OFF, pause staff console
                roles, or manage Administrator accounts.
              </p>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Master Role Requests Switch */}
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                  <CardTitle className="font-serif text-lg flex items-center gap-2">
                    <Power className="size-4 text-sky-600 dark:text-sky-400" />
                    Role Upgrade Requests (Master Switch)
                  </CardTitle>
                  <CardDescription>
                    Turn OFF to pause all new role upgrade submissions on <code>/profile</code>.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <Badge
                    variant="outline"
                    className={
                      policy.roleRequestsEnabled
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300"
                    }
                  >
                    {policy.roleRequestsEnabled ? "ON" : "OFF"}
                  </Badge>
                  <Switch
                    aria-label="Toggle role upgrade requests"
                    disabled={!isSuperadmin || policyLoading}
                    checked={policy.roleRequestsEnabled}
                    onCheckedChange={(checked) =>
                      setPolicy((p) => ({ ...p, roleRequestsEnabled: checked }))
                    }
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <Label htmlFor="rbac-closed-msg" className="text-xs">
                  Message shown to users when requests are OFF
                </Label>
                <Textarea
                  id="rbac-closed-msg"
                  rows={2}
                  disabled={!isSuperadmin || policyLoading}
                  value={policy.roleRequestsClosedMessage}
                  onChange={(e) =>
                    setPolicy((p) => ({ ...p, roleRequestsClosedMessage: e.target.value }))
                  }
                  className="text-xs"
                />
              </CardContent>
            </Card>

            {/* Per-Role Requestable Switches */}
            <Card>
              <CardHeader>
                <CardTitle className="font-serif text-base">Requestable Roles (ON/OFF)</CardTitle>
                <CardDescription>
                  Choose which roles students and contributors may apply for on{" "}
                  <code>/profile</code>.<code>Superadmin</code> is never requestable.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {REQUESTABLE_ROLES.map((r) => {
                  const enabled = policy.requestableRoles[r];
                  return (
                    <div
                      key={r}
                      className="flex items-center justify-between gap-3 rounded-xl border p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={ROLE_BADGE_STYLES[r]}>
                            {ROLE_LABELS[r].en}
                          </Badge>
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            {enabled ? "Open" : "Paused"}
                          </span>
                        </div>
                      </div>
                      <Switch
                        aria-label={`Allow requesting ${ROLE_LABELS[r].en}`}
                        disabled={!isSuperadmin || policyLoading || !policy.roleRequestsEnabled}
                        checked={enabled}
                        onCheckedChange={(checked) =>
                          setPolicy((p) => ({
                            ...p,
                            requestableRoles: { ...p.requestableRoles, [r]: checked },
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Per-Role Console Access Switches */}
            <Card>
              <CardHeader>
                <CardTitle className="font-serif text-base">
                  Staff Console Access (ON/OFF)
                </CardTitle>
                <CardDescription>
                  Switching a role OFF blocks <code>/admin/login</code> and immediately revokes its
                  active sessions.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Superadmin is permanently locked ON */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/60 bg-amber-50/40 p-3 dark:border-amber-500/30 dark:bg-amber-950/20">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={ROLE_BADGE_STYLES.superadmin}>
                      <Crown className="mr-1 size-3" />
                      Superadmin
                    </Badge>
                    <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      Always ON · Protected
                    </span>
                  </div>
                  <Switch checked disabled aria-label="Superadmin console permanently enabled" />
                </div>

                {TOGGLEABLE_CONSOLE_ROLES.map((r) => {
                  const enabled = policy.consoleAccess[r];
                  return (
                    <div
                      key={r}
                      className="flex items-center justify-between gap-3 rounded-xl border p-3"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={ROLE_BADGE_STYLES[r]}>
                          {ROLE_LABELS[r].en}
                        </Badge>
                        <span
                          className={cn(
                            "text-[11px] font-semibold",
                            enabled
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-700 dark:text-rose-400",
                          )}
                        >
                          {enabled ? "Active" : "Paused"}
                        </span>
                      </div>
                      <Switch
                        aria-label={`Toggle ${ROLE_LABELS[r].en} console access`}
                        disabled={!isSuperadmin || policyLoading}
                        checked={enabled}
                        onCheckedChange={(checked) =>
                          setPolicy((p) => ({
                            ...p,
                            consoleAccess: { ...p.consoleAccess, [r]: checked },
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {isSuperadmin && (
            <div className="flex justify-end">
              <Button
                disabled={policySaving || policyLoading}
                onClick={() => void handleSavePolicy()}
                className="gap-1.5"
              >
                {policySaving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save Access Controls
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Review Drawer */}
      <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {selected &&
            (() => {
              const idx = requests.findIndex((r) => r.id === selected.id);
              const prevReq = idx > 0 ? requests[idx - 1] : null;
              const nextReq = idx >= 0 && idx < requests.length - 1 ? requests[idx + 1] : null;
              const uni = findUniversity(selected.organization || selected.userUniversity);
              return (
                <div className="space-y-5">
                  {/* Drawer Navigation & Header */}
                  <div className="flex items-center justify-between gap-2 border-b pb-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void navigator.clipboard
                            .writeText(selected.refCode)
                            .then(() => toast.success(`Copied ${selected.refCode}`))
                        }
                        className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2 py-0.5 font-mono text-xs font-bold transition hover:border-sky-400 cursor-pointer"
                      >
                        {selected.refCode}
                        <Copy className="size-3 text-muted-foreground" />
                      </button>
                      <Badge
                        variant="outline"
                        className={ROLE_REQUEST_STATUS_META[selected.status].badgeClass}
                      >
                        {ROLE_REQUEST_STATUS_META[selected.status].label}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-7"
                        disabled={!prevReq}
                        aria-label="Previous request"
                        onClick={() => prevReq && openRequest(prevReq)}
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-7"
                        disabled={!nextReq}
                        aria-label="Next request"
                        onClick={() => nextReq && openRequest(nextReq)}
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  <SheetHeader className="text-left">
                    <div className="flex items-center gap-3.5">
                      <span
                        className={cn(
                          "grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-sm font-bold text-white shadow-sm",
                          AVATAR_TINT[selected.requestedRole],
                        )}
                      >
                        {initialsOf(selected.userName)}
                      </span>
                      <div className="min-w-0">
                        <SheetTitle className="font-serif text-xl truncate">
                          {selected.userName || "Applicant"}
                        </SheetTitle>
                        <SheetDescription className="truncate">
                          {selected.userEmail} · {relativeTime(selected.createdAt)}
                        </SheetDescription>
                      </div>
                    </div>
                  </SheetHeader>

                  {/* Audit Timeline Strip */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border bg-muted/25 p-3 text-[10px] font-bold">
                    <div className="space-y-1">
                      <div className="h-1.5 rounded-full bg-emerald-500" />
                      <p className="text-emerald-700 dark:text-emerald-400">Submitted</p>
                      <p className="font-normal text-muted-foreground truncate">
                        {fmtDate(selected.createdAt)}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div
                        className={cn(
                          "h-1.5 rounded-full",
                          selected.status === "pending"
                            ? "bg-amber-400 animate-pulse"
                            : "bg-emerald-500",
                        )}
                      />
                      <p>Under Review</p>
                      <p className="font-normal text-muted-foreground truncate">
                        {selected.status === "pending" ? "Waiting" : "Completed"}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div
                        className={cn(
                          "h-1.5 rounded-full",
                          selected.status === "approved"
                            ? "bg-emerald-500"
                            : selected.status === "rejected"
                              ? "bg-rose-500"
                              : "bg-slate-200 dark:bg-slate-700",
                        )}
                      />
                      <p>Decision</p>
                      <p className="font-normal text-muted-foreground truncate">
                        {selected.reviewedAt ? fmtDate(selected.reviewedAt) : "Pending"}
                      </p>
                    </div>
                  </div>

                  {/* Applicant Metadata Grid */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="col-span-2 rounded-xl border bg-muted/20 p-3 flex items-center justify-between gap-2">
                      <span className="text-muted-foreground font-medium">Role Upgrade</span>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={ROLE_BADGE_STYLES[selected.currentRole]}
                        >
                          {ROLE_LABELS[selected.currentRole].en}
                        </Badge>
                        <span>→</span>
                        <Badge
                          variant="outline"
                          className={ROLE_BADGE_STYLES[selected.requestedRole]}
                        >
                          {ROLE_LABELS[selected.requestedRole].en}
                        </Badge>
                      </div>
                    </div>
                    {(selected.organization || selected.userUniversity) && (
                      <div className="col-span-2 rounded-xl border bg-muted/20 p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground font-medium">University / Org</span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-right">
                          {uni?.logo && (
                            <img
                              src={uni.logo}
                              alt=""
                              width={16}
                              height={16}
                              className="size-4 rounded-sm object-contain"
                            />
                          )}
                          {selected.organization || selected.userUniversity}
                        </span>
                      </div>
                    )}
                    {selected.experience && (
                      <div className="col-span-2 rounded-xl border bg-muted/20 p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground font-medium">Verification Link</span>
                        {/^https?:\/\//i.test(selected.experience) ? (
                          <a
                            href={selected.experience}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline truncate max-w-[230px] dark:text-sky-400"
                          >
                            {selected.experience}
                            <ExternalLink className="size-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="font-semibold text-right truncate max-w-[230px]">
                            {selected.experience}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {selected.requestedRole === "admin" && selected.status === "pending" && (
                    <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/75 dark:bg-rose-950/35 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                      <ShieldAlert className="size-4 shrink-0 mt-0.5" />
                      <p>
                        <strong>High-privilege request:</strong> granting Administrator requires a{" "}
                        <strong>Superadmin</strong> and gives broad platform control. Existing
                        sessions are revoked upon approval.
                      </p>
                    </div>
                  )}

                  {selected.requestedRole === "payment_manager" &&
                    selected.status === "pending" && (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                        <Banknote className="size-4 shrink-0 mt-0.5" />
                        <p>
                          <strong>Financial scope only:</strong> unlocks Withdrawals, Payouts, and
                          payment channel/limit settings. Cannot access users, roles, content, or
                          broadcasts.
                        </p>
                      </div>
                    )}

                  <div className="rounded-xl border bg-background p-4 space-y-1.5">
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                      Capabilities unlocked ({ROLE_LABELS[selected.requestedRole].en})
                    </p>
                    <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {ROLE_CAPABILITIES[selected.requestedRole].map((cap) => (
                        <li key={cap} className="flex items-start gap-1.5">
                          <Check className="size-3.5 shrink-0 text-emerald-600 mt-0.5" />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">Applicant&apos;s statement</Label>
                    <div className="rounded-xl border bg-background p-4 text-sm whitespace-pre-wrap leading-relaxed">
                      {selected.reason}
                    </div>
                  </div>

                  {selected.status === "pending" ? (
                    <div className="space-y-3 border-t pt-4">
                      <div className="space-y-2">
                        <Label htmlFor="role-review-note" className="text-xs font-bold">
                          Review note (visible to applicant &amp; sent by email)
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_NOTES.map((n) => (
                            <button
                              key={n.label}
                              type="button"
                              onClick={() => setReviewNote(n.text)}
                              className="rounded-full border bg-muted/40 px-2.5 py-0.5 text-[10.5px] font-semibold text-muted-foreground transition hover:border-sky-400 hover:text-foreground cursor-pointer"
                            >
                              + {n.label}
                            </button>
                          ))}
                        </div>
                        <Textarea
                          id="role-review-note"
                          rows={3}
                          placeholder="Optional welcome message or reason if declining…"
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                        />
                      </div>
                      {selected.userId === currentUser?.id ? (
                        <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                          <Lock className="size-3.5" /> You cannot review your own role request.
                        </p>
                      ) : selected.requestedRole === "admin" && !isSuperadmin ? (
                        <p className="flex items-center gap-1.5 text-xs text-rose-700 dark:text-rose-300">
                          <Lock className="size-3.5" /> Only a Superadmin can approve or decline
                          Administrator requests.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            disabled={reviewing}
                            onClick={() => void handleDecision("approved")}
                            className="flex-1 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            {reviewing ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="size-4" />
                            )}
                            Approve &amp; Grant Role
                          </Button>
                          <Button
                            variant="outline"
                            disabled={reviewing}
                            onClick={() => void handleDecision("rejected")}
                            className="flex-1 gap-1.5 border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                          >
                            <XCircle className="size-4" />
                            Decline
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    selected.reviewNote && (
                      <div className="space-y-1.5 border-t pt-4">
                        <Label className="text-xs font-bold">Review note</Label>
                        <div className="rounded-xl border bg-muted/40 p-3 text-sm">
                          {selected.reviewNote}
                        </div>
                        {selected.reviewerName && (
                          <p className="text-xs text-muted-foreground">
                            Reviewed by {selected.reviewerName}
                            {selected.reviewedAt ? ` · ${fmtDate(selected.reviewedAt)}` : ""}
                          </p>
                        )}
                      </div>
                    )
                  )}
                </div>
              );
            })()}
        </SheetContent>
      </Sheet>
    </div>
  );
}
