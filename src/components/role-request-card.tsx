import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Banknote,
  BookOpen,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Loader2,
  Lock,
  PenLine,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCog,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  cancelRoleRequestFn,
  getMyRoleRequestsFn,
  getRbacPolicyFn,
  submitRoleRequestFn,
} from "@/lib/api/roles.functions";
import { findUniversity } from "@/lib/ethiopian-universities";
import { ROLE_RANK, isConsoleRole } from "@/lib/platform/admin-access";
import { ROLE_LABELS, type Role } from "@/lib/platform/constants";
import {
  DEFAULT_RBAC_POLICY,
  REQUESTABLE_ROLES,
  ROLE_BADGE_STYLES,
  ROLE_CAPABILITIES,
  ROLE_REQUEST_STATUS_META,
  type RbacPolicyDto,
  type RequestableRole,
  type RoleRequestDto,
} from "@/lib/platform/role-requests-schemas";
import { cn } from "@/lib/utils";

const ROLE_META: Record<
  RequestableRole,
  {
    icon: typeof Shield;
    tierTag: string;
    tagline: string;
    iconClass: string;
    activeClass: string;
  }
> = {
  contributor: {
    icon: BookOpenCheck,
    tierTag: "Community",
    tagline: "Submit articles & past papers",
    iconClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    activeClass:
      "border-emerald-500/70 bg-emerald-50/70 ring-1 ring-emerald-500/25 dark:bg-emerald-950/35",
  },
  author: {
    icon: PenLine,
    tierTag: "Publishing",
    tagline: "Write & publish own articles",
    iconClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    activeClass: "border-sky-500/70 bg-sky-50/70 ring-1 ring-sky-500/25 dark:bg-sky-950/35",
  },
  content_manager: {
    icon: BookOpen,
    tierTag: "Academics",
    tagline: "Content, exams & AI study",
    iconClass: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
    activeClass:
      "border-violet-500/70 bg-violet-50/70 ring-1 ring-violet-500/25 dark:bg-violet-950/35",
  },
  payment_manager: {
    icon: Banknote,
    tierTag: "Finance Only",
    tagline: "Withdrawals & payout settings",
    iconClass: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
    activeClass: "border-amber-500/75 bg-amber-50/70 ring-1 ring-amber-500/25 dark:bg-amber-950/35",
  },
  editor: {
    icon: UserCog,
    tierTag: "Content & Ops",
    tagline: "Moderate papers, ads & inbox",
    iconClass: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    activeClass:
      "border-indigo-500/70 bg-indigo-50/70 ring-1 ring-indigo-500/25 dark:bg-indigo-950/35",
  },
  admin: {
    icon: ShieldAlert,
    tierTag: "Superadmin Review",
    tagline: "Full platform operations",
    iconClass: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
    activeClass: "border-rose-500/70 bg-rose-50/70 ring-1 ring-rose-500/25 dark:bg-rose-950/35",
  },
};

function relativeAge(iso: string) {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/** Enterprise-grade Role & Access Request Card mounted on `/profile`. */
export function RoleRequestCard() {
  const { user, loading: sessionLoading } = usePlatformSession();
  const [requests, setRequests] = useState<RoleRequestDto[]>([]);
  const [policy, setPolicy] = useState<RbacPolicyDto>(DEFAULT_RBAC_POLICY);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showStatement, setShowStatement] = useState(false);

  const currentRole: Role = user?.role ?? "student";
  const eligibleRoles = REQUESTABLE_ROLES.filter(
    (r) => ROLE_RANK[r] > ROLE_RANK[currentRole] && policy.requestableRoles[r] !== false,
  );

  const [requestedRole, setRequestedRole] = useState<RequestableRole>("contributor");
  const [organization, setOrganization] = useState("");
  const [experience, setExperience] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [list, pol] = await Promise.all([
        unwrap(getMyRoleRequestsFn()),
        unwrap(getRbacPolicyFn()).catch(() => DEFAULT_RBAC_POLICY),
      ]);
      setRequests(list);
      setPolicy(pol);
    } catch {
      /* fail quietly in secondary profile card */
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (sessionLoading || !user) return;
    void load();
  }, [sessionLoading, user, load]);

  useEffect(() => {
    if (eligibleRoles.length > 0 && !eligibleRoles.includes(requestedRole)) {
      setRequestedRole(eligibleRoles[0]);
    }
  }, [eligibleRoles, requestedRole]);

  useEffect(() => {
    if (user?.university) setOrganization((prev) => prev || user.university || "");
  }, [user?.university]);

  if (sessionLoading || !user) return null;

  const pending = requests.find((r) => r.status === "pending") ?? null;
  const past = requests.filter((r) => r.status !== "pending").slice(0, 4);
  const orgUni = findUniversity(organization || user.university);
  const reasonLen = reason.trim().length;
  const reasonPct = Math.min(100, Math.round((reasonLen / 20) * 100));
  const reasonReady = reasonLen >= 20;

  const copyRef = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Copied ${code}`);
    } catch {
      toast.info(code);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reasonReady) {
      toast.error("Please write at least 20 characters explaining your request.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await unwrap(
        submitRoleRequestFn({
          data: {
            requestedRole,
            organization: organization.trim() || null,
            experience: experience.trim() || null,
            reason: reason.trim(),
          },
        }),
      );
      toast.success("Access request submitted", {
        description: `Reference ${created.refCode} — tracked in your profile.`,
      });
      setReason("");
      setExperience("");
      setOpenForm(false);
      await load();
    } catch (err) {
      toast.error("Could not submit request", { description: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    setCancelling(true);
    try {
      await unwrap(cancelRoleRequestFn({ data: { id } }));
      toast.success("Access request cancelled");
      setConfirmCancel(false);
      await load();
    } catch (err) {
      toast.error("Could not cancel request", { description: errorMessage(err) });
    } finally {
      setCancelling(false);
    }
  };

  const promptTemplates =
    requestedRole === "payment_manager"
      ? "I help reconcile student Telebirr and CBE payouts and need scoped Withdrawal & Payment Settings access."
      : requestedRole === "content_manager"
        ? "I coordinate course material and exams and need to manage the Academics & Content section."
        : requestedRole === "editor"
        ? "I lead tutoring / academic review at my university and can verify past exam papers and guides."
        : requestedRole === "author"
          ? "I write concise Ethiopian freshman study notes and exit-exam guides and would like to publish directly."
          : "I would like to contribute verified past exam papers and course notes for my university.";

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-sky-500 via-blue-600 to-amber-400"
      />

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-sky-500/15 to-blue-600/10 text-brand-navy ring-1 ring-sky-500/20 dark:text-sky-300">
            {currentRole === "superadmin" ? (
              <Crown className="size-4 text-amber-500" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
          </div>
          <div>
            <h2 className="font-serif text-lg sm:text-xl font-bold leading-tight text-brand-navy dark:text-white">
              Role &amp; Access
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Server-verified IAM permissions
            </p>
          </div>
        </div>
        <Badge variant="outline" className={cn("shrink-0", ROLE_BADGE_STYLES[currentRole])}>
          {ROLE_LABELS[currentRole].en}
        </Badge>
      </div>

      {/* Console shortcut for active console roles */}
      {isConsoleRole(currentRole) && (
        <Link
          to="/admin"
          className="group flex items-center justify-between gap-2 rounded-xl border border-sky-200/90 bg-gradient-to-r from-sky-50/90 to-blue-50/70 px-3.5 py-2.5 text-xs font-bold text-sky-900 transition hover:border-sky-400 dark:border-sky-500/35 dark:from-sky-950/50 dark:to-blue-950/35 dark:text-sky-200"
        >
          <span className="inline-flex items-center gap-2">
            <Shield className="size-3.5 text-sky-600 dark:text-sky-400" />
            Open{" "}
            {currentRole === "superadmin"
              ? "Superadmin Console"
              : currentRole === "admin"
                ? "Admin Console"
                : currentRole === "payment_manager"
                  ? "Payment Console"
                  : currentRole === "content_manager"
                    ? "Content Console"
                  : "Staff Studio"}
          </span>
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-slate-400">
          <Loader2 className="size-3.5 animate-spin" /> Loading access status…
        </div>
      ) : pending ? (
        /* Active Pending Request Tracker */
        <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-b from-amber-50/75 to-white p-4 space-y-3.5 dark:border-amber-500/30 dark:from-amber-950/30 dark:to-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-100/80 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-75" />
                <span className="relative inline-flex size-1.5 rounded-full bg-amber-600" />
              </span>
              In review · {relativeAge(pending.createdAt)}
            </span>

            <button
              type="button"
              onClick={() => void copyRef(pending.refCode)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 transition hover:border-sky-400 hover:text-sky-700 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              title="Copy reference code"
            >
              {pending.refCode}
              <Copy className="size-3" />
            </button>
          </div>

          {/* 3-Step Visual Tracker */}
          <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-[10px] font-bold">
            {[
              { label: "Submitted", done: true, active: false },
              { label: "Under Review", done: false, active: true },
              { label: "Decision", done: false, active: false },
            ].map((step) => (
              <div key={step.label} className="space-y-1">
                <div
                  className={cn(
                    "h-1.5 rounded-full",
                    step.done
                      ? "bg-emerald-500"
                      : step.active
                        ? "bg-gradient-to-r from-amber-400 to-amber-500 animate-pulse"
                        : "bg-slate-200 dark:bg-slate-700",
                  )}
                />
                <p
                  className={cn(
                    "truncate",
                    step.done
                      ? "text-emerald-700 dark:text-emerald-400"
                      : step.active
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-slate-400",
                  )}
                >
                  {step.label}
                </p>
              </div>
            ))}
          </div>

          {/* Role Transition Summary */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge variant="outline" className={ROLE_BADGE_STYLES[pending.currentRole]}>
              {ROLE_LABELS[pending.currentRole].en}
            </Badge>
            <ArrowRight className="size-3 text-slate-400" />
            <Badge variant="outline" className={ROLE_BADGE_STYLES[pending.requestedRole]}>
              {ROLE_LABELS[pending.requestedRole].en}
            </Badge>
            {pending.requestedRole === "admin" && (
              <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                (Requires Superadmin)
              </span>
            )}
          </div>

          {/* Collapsible submitted statement */}
          <div className="rounded-xl border border-slate-200/80 bg-white/80 dark:border-white/10 dark:bg-slate-900/60">
            <button
              type="button"
              onClick={() => setShowStatement((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <span>Submitted justification</span>
              {showStatement ? (
                <ChevronUp className="size-3.5" />
              ) : (
                <ChevronDown className="size-3.5" />
              )}
            </button>
            {showStatement && (
              <p className="border-t border-slate-100 px-3 py-2.5 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap dark:border-white/10 dark:text-slate-300">
                {pending.reason}
              </p>
            )}
          </div>

          {/* Safe two-click cancel */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {confirmCancel ? (
              <div className="flex w-full items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={cancelling}
                  onClick={() => void handleCancel(pending.id)}
                  className="h-8 flex-1 gap-1 text-xs"
                >
                  {cancelling ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <X className="size-3" />
                  )}
                  Confirm cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={cancelling}
                  onClick={() => setConfirmCancel(false)}
                  className="h-8 text-xs"
                >
                  Keep
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmCancel(true)}
                className="h-8 text-xs gap-1 text-slate-600 hover:border-rose-300 hover:text-rose-700 dark:text-slate-300"
              >
                <X className="size-3" />
                Withdraw request
              </Button>
            )}
          </div>
        </div>
      ) : currentRole === "superadmin" || currentRole === "admin" ? (
        <div className="rounded-xl border border-slate-100 bg-slate-50/75 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
          You hold{" "}
          <strong className="text-slate-900 dark:text-white">
            {currentRole === "superadmin" ? "owner-level Superadmin" : "Administrator"}
          </strong>{" "}
          access. Review incoming requests and{" "}
          {currentRole === "superadmin" ? "control RBAC ON/OFF switches" : "manage team roles"} in{" "}
          <Link to="/admin" className="font-bold text-sky-600 hover:underline dark:text-sky-400">
            Admin → Roles &amp; Access
          </Link>
          .
        </div>
      ) : !policy.roleRequestsEnabled ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-4 text-xs space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
            <Lock className="size-3.5 text-amber-600 dark:text-amber-400" />
            Role requests are currently paused
          </div>
          <p className="leading-relaxed text-slate-600 dark:text-slate-300">
            {policy.roleRequestsClosedMessage}
          </p>
          <Link
            to="/contact"
            className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-sky-400"
          >
            Contact Support <ArrowRight className="size-3" />
          </Link>
        </div>
      ) : eligibleRoles.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No role upgrades are currently open for requests. Please check back later.
        </p>
      ) : !openForm ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 space-y-3 dark:border-slate-700 dark:bg-slate-800/30">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Apply for elevated access to contribute verified exams, publish articles, handle student
            payouts, or assist with platform operations.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {eligibleRoles.slice(0, 4).map((r) => (
              <Badge key={r} variant="outline" className={cn("text-[10px]", ROLE_BADGE_STYLES[r])}>
                {ROLE_LABELS[r].en}
              </Badge>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setOpenForm(true)}
            className="w-full gap-1.5 bg-gradient-to-r from-sky-600 to-blue-700 text-white hover:brightness-110"
          >
            <Sparkles className="size-3.5" />
            Request Role Upgrade
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Role Picker Cards */}
          <div className="space-y-2">
            <Label className="text-xs font-bold">1. Select requested role</Label>
            <div className="grid gap-2">
              {eligibleRoles.map((r) => {
                const meta = ROLE_META[r];
                const Icon = meta.icon;
                const active = requestedRole === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRequestedRole(r)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3 text-left transition cursor-pointer",
                      active
                        ? meta.activeClass
                        : "border-slate-200 hover:border-sky-300 dark:border-slate-700 dark:hover:border-slate-500",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-8.5 shrink-0 place-items-center rounded-lg",
                        meta.iconClass,
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {ROLE_LABELS[r].en}
                        </span>
                        <span className="rounded-full bg-white/80 px-1.5 py-px text-[9px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-white/10">
                          {meta.tierTag}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {meta.tagline}
                      </p>
                    </div>
                    {active && (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scope Preview */}
          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Permissions included
            </p>
            {ROLE_CAPABILITIES[requestedRole].map((cap) => (
              <p
                key={cap}
                className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-slate-300"
              >
                {requestedRole === "admin" && cap.startsWith("Strictly") ? (
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-rose-500" />
                ) : (
                  <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                )}
                <span>{cap}</span>
              </p>
            ))}
          </div>

          {/* Org + Experience */}
          <div className="space-y-1">
            <Label htmlFor="rr-org" className="text-xs font-bold">
              2. University / Organization
            </Label>
            <div className="relative">
              {orgUni?.logo && (
                <img
                  src={orgUni.logo}
                  alt=""
                  width={18}
                  height={18}
                  className="pointer-events-none absolute left-2.5 top-1/2 size-4.5 -translate-y-1/2 rounded object-contain"
                />
              )}
              <Input
                id="rr-org"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g., Debre Berhan University"
                className={cn("h-9 text-xs", orgUni?.logo && "pl-9")}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="rr-exp" className="text-xs font-bold">
              Verification link / Telegram (optional)
            </Label>
            <Input
              id="rr-exp"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder="https://... or @telegram_handle"
              className="h-9 text-xs"
            />
          </div>

          {/* Justification with live strength meter */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="rr-reason" className="text-xs font-bold">
                3. Why should we approve this? *
              </Label>
              <span
                className={cn(
                  "font-mono text-[10px] font-semibold tabular-nums",
                  reasonReady ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400",
                )}
              >
                {reasonLen}/2,000
              </span>
            </div>
            <Textarea
              id="rr-reason"
              rows={3}
              maxLength={2000}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe your campus role, relevant experience, and how you plan to contribute…"
              className="text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  style={{ width: `${reasonPct}%` }}
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    reasonReady ? "bg-emerald-500" : "bg-amber-400",
                  )}
                />
              </div>
              <button
                type="button"
                onClick={() => setReason(promptTemplates)}
                className="text-[10.5px] font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer shrink-0"
              >
                Use template
              </button>
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              type="submit"
              size="sm"
              disabled={submitting || !reasonReady}
              className="flex-1 gap-1.5 bg-gradient-to-r from-sky-600 to-blue-700 text-xs font-bold text-white hover:brightness-110"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              Submit Access Request
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpenForm(false)}
              className="text-xs"
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {/* Request History Timeline */}
      {past.length > 0 && (
        <div className="border-t border-slate-100 pt-4 space-y-2.5 dark:border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Request history
          </p>
          <ol className="space-y-2 border-l-2 border-slate-100 pl-3.5 dark:border-slate-800">
            {past.map((r) => {
              const Icon =
                r.status === "approved" ? CheckCircle2 : r.status === "rejected" ? XCircle : Clock;
              return (
                <li key={r.id} className="relative space-y-1 text-xs">
                  <span
                    className={cn(
                      "absolute -left-[21px] top-1 grid size-3.5 place-items-center rounded-full bg-white ring-2 ring-white dark:bg-slate-900 dark:ring-slate-900",
                      r.status === "approved"
                        ? "text-emerald-600"
                        : r.status === "rejected"
                          ? "text-rose-500"
                          : "text-slate-400",
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {ROLE_LABELS[r.requestedRole].en}{" "}
                      <span className="font-mono text-[10px] text-slate-400">{r.refCode}</span>
                    </span>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px]", ROLE_REQUEST_STATUS_META[r.status].badgeClass)}
                    >
                      {ROLE_REQUEST_STATUS_META[r.status].label}
                    </Badge>
                  </div>
                  {r.reviewNote && (
                    <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                      {r.reviewNote}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
