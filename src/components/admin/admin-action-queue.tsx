import {
  ArrowRight,
  Banknote,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileCode2,
  FileImage,
  Mail,
  Newspaper,
  Radio,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useAdminAccess } from "@/hooks/use-admin-access";
import type { AdminSection } from "@/lib/admin-types";
import { cn } from "@/lib/utils";

function jumpToAiTab(setSection: (s: AdminSection) => void, tab: string) {
  setSection("aiStudy");
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.set("section", "aiStudy");
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
}

export function AdminActionQueue({ admin }: { admin: AdminDashboardState }) {
  const { canAccess } = useAdminAccess();
  const { setSection, pendingWithdrawals, openFlags, unsyncedContent, draftExams, navBadges } =
    admin;

  const queues = [
    {
      id: "withdrawals",
      label: "Withdrawals",
      count: pendingWithdrawals,
      icon: Banknote,
      section: "withdrawals" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
    {
      id: "roleRequests",
      label: "Role Requests",
      count: navBadges.roleRequests ?? 0,
      icon: UserCheck,
      section: "roles" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
    {
      id: "inquiries",
      label: "Inquiries",
      count: navBadges.inquiries ?? 0,
      icon: Mail,
      section: "inquiries" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
    {
      id: "moderation",
      label: "Anti-Cheat",
      count: openFlags,
      icon: Shield,
      section: "moderation" as AdminSection,
      tone: "text-rose-700 bg-rose-500/8 border-rose-500/25 dark:text-rose-300",
    },
    {
      id: "content",
      label: "Unsynced Books",
      count: unsyncedContent,
      icon: BookOpen,
      section: "content" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
    {
      id: "exams",
      label: "Mock Exams",
      count: draftExams,
      icon: ClipboardList,
      section: "exams" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
    {
      id: "exitExams",
      label: "Exit Exams",
      count: navBadges.exitExams ?? 0,
      icon: ClipboardList,
      section: "exitExams" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
    {
      id: "blog",
      label: "Blog Reviews",
      count: navBadges.blog ?? 0,
      icon: Newspaper,
      section: "blog" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
    {
      id: "pastExams",
      label: "Past Papers",
      count: navBadges.pastExams ?? 0,
      icon: FileImage,
      section: "pastExams" as AdminSection,
      tone: "text-[#0b1f3f] bg-slate-50 border-slate-200 dark:text-slate-200 dark:bg-slate-800/80 dark:border-slate-700",
    },
  ].filter((q) => canAccess(q.section));

  const actionable = queues.filter((q) => q.count > 0);
  const totalQueued = actionable.reduce((acc, q) => acc + q.count, 0);

  const quickOps = [
    canAccess("aiStudy") && {
      label: "AI Prompt Management",
      sub: "14 prompts & versions",
      icon: FileCode2,
      onClick: () => jumpToAiTab(setSection, "prompts"),
      accent: "text-[#0b1f3f] bg-[#0b1f3f]/6 dark:text-slate-200 dark:bg-slate-800",
    },
    canAccess("aiStudy") && {
      label: "Generation Configs",
      sub: "Notes, cards & exam mixes",
      icon: SlidersHorizontal,
      onClick: () => jumpToAiTab(setSection, "configs"),
      accent: "text-[#0b1f3f] bg-[#0b1f3f]/6 dark:text-slate-200 dark:bg-slate-800",
    },
    canAccess("aiStudy") && {
      label: "AI Quality Control",
      sub: "Real SQL telemetry",
      icon: ShieldCheck,
      onClick: () => jumpToAiTab(setSection, "quality"),
      accent: "text-[#0b1f3f] bg-[#0b1f3f]/6 dark:text-slate-200 dark:bg-slate-800",
    },
    canAccess("broadcasts") && {
      label: "Broadcast Center",
      sub: "12 templates & popups",
      icon: Radio,
      onClick: () => setSection("broadcasts"),
      accent: "text-[#0b1f3f] bg-[#0b1f3f]/6 dark:text-slate-200 dark:bg-slate-800",
    },
    canAccess("integrations") && {
      label: "Cloudflare & DB Health",
      sub: "Live status & keys",
      icon: Sparkles,
      onClick: () => setSection("integrations"),
      accent: "text-[#0b1f3f] bg-[#0b1f3f]/6 dark:text-slate-200 dark:bg-slate-800",
    },
  ].filter(Boolean) as Array<{
    label: string;
    sub: string;
    icon: typeof FileCode2;
    onClick: () => void;
    accent: string;
  }>;

  if (queues.length === 0 && quickOps.length === 0) return null;

  return (
    <Card className="admin-3d-card animate-admin-enter rounded-2xl border-slate-200/80 dark:border-slate-800/80 bg-card overflow-hidden">
      <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Pending Queue Strip */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            {totalQueued > 0 ? (
              <span className="admin-queue-beacon admin-badge-pulse flex size-8 items-center justify-center rounded-xl bg-orange-500/12 text-[#c2410c] dark:text-orange-400 font-mono text-xs font-bold border border-orange-500/25">
                {totalQueued}
              </span>
            ) : (
              <span className="flex size-8 items-center justify-center rounded-xl bg-[#0b1f3f]/6 text-[#0b1f3f] dark:bg-slate-800 dark:text-slate-200 border border-[#0b1f3f]/12 dark:border-slate-700">
                <CheckCircle2 className="size-4" />
              </span>
            )}
            <div>
              <h3 className="text-sm font-bold text-foreground leading-tight">
                {totalQueued > 0
                  ? "Action Queue — Needs Your Review"
                  : "All Clear — Zero Pending Queues"}
              </h3>
              <p className="text-[11.5px] text-muted-foreground">
                {totalQueued > 0
                  ? `${actionable.length} active queue${actionable.length !== 1 ? "s" : ""} across your permitted modules.`
                  : "Every withdrawal, inquiry, role request, and moderation check is caught up."}
              </p>
            </div>
          </div>

          {actionable.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {actionable.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSection(q.section)}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className={cn(
                    "animate-admin-chip admin-press inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:brightness-95 dark:hover:brightness-110 cursor-pointer",
                    q.tone,
                  )}
                >
                  <q.icon className="size-3.5" />
                  <span>{q.label}</span>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "h-4 min-w-4 justify-center px-1 text-[10px] font-mono font-bold",
                      q.id === "moderation" ? "bg-rose-600 text-white" : "bg-[#ea580c] text-white",
                    )}
                  >
                    {q.count}
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Ops Launchpad */}
        {quickOps.length > 0 && (
          <div className="grid gap-2 border-t border-border/60 pt-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {quickOps.map((op, idx) => (
              <button
                key={op.label}
                type="button"
                onClick={op.onClick}
                style={{ animationDelay: `${120 + idx * 50}ms` }}
                className="animate-admin-chip admin-card-sheen admin-press group flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/25 p-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-500/35 hover:bg-card hover:shadow-sm cursor-pointer"
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3",
                    op.accent,
                  )}
                >
                  <op.icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-foreground">
                    {op.label}
                  </span>
                  <span className="block truncate text-[10.5px] text-muted-foreground">
                    {op.sub}
                  </span>
                </span>
                <ArrowRight className="size-3.5 shrink-0 text-[#ea580c] dark:text-orange-400 opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0" />
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
