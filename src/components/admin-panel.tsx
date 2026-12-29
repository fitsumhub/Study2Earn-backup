import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  GraduationCap,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Upload,
  UserPlus,
  Wallet,
} from "lucide-react";
import { useLiveRates } from "@/hooks/use-live-rates";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";

import { useAuth } from "@/hooks/use-auth";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useBankQuestionTotal } from "@/hooks/use-admin-exam-banks";
import { csvRow } from "@/lib/csv";
import { sectionMeta } from "@/lib/admin-types";
import { firstAllowedAdminSection } from "@/lib/platform/admin-access";
import { ROLE_LABELS } from "@/lib/platform/constants";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AdminStatCard } from "@/components/admin-shell";
import { AdminActionQueue } from "@/components/admin/admin-action-queue";
import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageLoader } from "@/components/page-loader";

const ThemeStudio = lazy(() =>
  import("@/components/theme/studio/ThemeStudio").then((m) => ({ default: m.ThemeStudio })),
);
const AdsSection = lazy(() =>
  import("@/components/admin/sections/ads-section").then((m) => ({ default: m.AdsSection })),
);
const InquiriesSection = lazy(() =>
  import("@/components/admin/sections/inquiries-section").then((m) => ({
    default: m.InquiriesSection,
  })),
);
const RolesSection = lazy(() =>
  import("@/components/admin/sections/roles-section").then((m) => ({
    default: m.RolesSection,
  })),
);
const BroadcastsSection = lazy(() =>
  import("@/components/admin/sections/broadcasts-section").then((m) => ({
    default: m.BroadcastsSection,
  })),
);
const CategoriesSection = lazy(() =>
  import("@/components/admin/sections/categories-section").then((m) => ({
    default: m.CategoriesSection,
  })),
);
const IntegritySection = lazy(() =>
  import("@/components/admin/sections/integrity-section").then((m) => ({
    default: m.IntegritySection,
  })),
);
const ContentSection = lazy(() =>
  import("@/components/admin/sections/content-section").then((m) => ({
    default: m.ContentSection,
  })),
);
const IntegrationsSection = lazy(() =>
  import("@/components/admin/sections/integrations-section").then((m) => ({
    default: m.IntegrationsSection,
  })),
);
const SiteContentSection = lazy(() =>
  import("@/components/admin/sections/site-content-section").then((m) => ({
    default: m.SiteContentSection,
  })),
);
const ExamsSection = lazy(() =>
  import("@/components/admin/sections/exams-section").then((m) => ({ default: m.ExamsSection })),
);
const ExitExamsSection = lazy(() =>
  import("@/components/admin/sections/exit-exams-section").then((m) => ({
    default: m.ExitExamsSection,
  })),
);
const AiStudySection = lazy(() =>
  import("@/components/admin/sections/ai-study-section").then((m) => ({
    default: m.AiStudySection,
  })),
);
const ReferralsSection = lazy(() =>
  import("@/components/admin/sections/referrals-section").then((m) => ({
    default: m.ReferralsSection,
  })),
);
const RewardsSection = lazy(() =>
  import("@/components/admin/sections/rewards-section").then((m) => ({
    default: m.RewardsSection,
  })),
);
const LeaderboardSection = lazy(() =>
  import("@/components/admin/sections/leaderboard-section").then((m) => ({
    default: m.LeaderboardSection,
  })),
);
const FramesSection = lazy(() =>
  import("@/components/admin/sections/frames-section").then((m) => ({ default: m.FramesSection })),
);
const PastExamsAdminSection = lazy(() =>
  import("@/components/studio/studio-sections").then((m) => ({ default: m.PastExamsAdminSection })),
);
const BlogAdminSection = lazy(() =>
  import("@/components/studio/studio-sections").then((m) => ({ default: m.BlogAdminSection })),
);
const CertificatesAdminSection = lazy(() =>
  import("@/components/admin/sections/certificates-section").then((m) => ({
    default: m.CertificatesAdminSection,
  })),
);
const StudentsSection = lazy(() =>
  import("@/components/admin/sections/students-section").then((m) => ({
    default: m.StudentsSection,
  })),
);
const TestsSection = lazy(() =>
  import("@/components/admin/sections/tests-section").then((m) => ({ default: m.TestsSection })),
);
const WithdrawalsSection = lazy(() =>
  import("@/components/admin/sections/withdrawals-section").then((m) => ({
    default: m.WithdrawalsSection,
  })),
);
import {
  activityIcons,
  engagementChartConfig,
  readingChartConfig,
  subjectChartConfig,
  xpChartConfig,
} from "@/components/admin/shared";
import { ethiopianBanks } from "@/lib/ethiopian-banks";
import { StudentsTable } from "@/components/admin/students-table";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useComingSoon } from "@/hooks/use-coming-soon";
import { COMING_SOON_PAGES } from "@/lib/coming-soon-store";
import { useAdminRecords } from "@/hooks/use-admin-records";
import { useAdminRedemptions } from "@/hooks/use-redemptions";
import { useAdminReferrals } from "@/hooks/use-referral";
import { useReferralControl } from "@/hooks/use-referral-control";
import { computeAnalytics, deltaLabel } from "@/lib/admin-analytics";
import { cn } from "@/lib/utils";

export function AdminPanel({ admin }: { admin: AdminDashboardState }) {
  const { section, setSection } = admin;
  const { role, canAccess } = useAdminAccess();

  const renderSection = () => {
    if (!canAccess(section)) {
      return (
        <Card className="rounded-2xl max-w-xl">
          <CardHeader>
            <CardTitle className="font-serif flex items-center gap-2">
              <ShieldAlert className="size-5 text-amber-500" />
              Access Restricted
            </CardTitle>
            <CardDescription>
              Your current role (<strong>{role ? ROLE_LABELS[role].en : "Guest"}</strong>) does not
              have permission to open this section. Ask an administrator if you need elevated
              access.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button size="sm" onClick={() => setSection(firstAllowedAdminSection(role))}>
              Back to {sectionMeta[firstAllowedAdminSection(role)].title}
            </Button>
          </CardContent>
        </Card>
      );
    }

    switch (section) {
      case "students":
        return <StudentsSection admin={admin} full />;
      case "content":
        return <ContentSection admin={admin} />;
      case "categories":
        return <CategoriesSection admin={admin} />;
      case "siteContent":
        return <SiteContentSection />;
      case "exams":
        return <ExamsSection admin={admin} mode="mock" />;
      case "exitExams":
        return <ExitExamsSection admin={admin} />;
      case "aiStudy":
        return <AiStudySection admin={admin} />;
      case "rewards":
        return <RewardsSection admin={admin} />;
      case "leaderboard":
        return <LeaderboardSection />;
      case "frames":
        return <FramesSection />;
      case "pastExams":
        return <PastExamsAdminSection />;
      case "blog":
        return <BlogAdminSection />;
      case "certificates":
        return <CertificatesAdminSection />;
      case "ads":
        return <AdsSection />;
      case "inquiries":
        return <InquiriesSection />;
      case "roles":
        return <RolesSection />;
      case "broadcasts":
        return <BroadcastsSection />;
      case "integrations":
        return <IntegrationsSection admin={admin} />;
      case "withdrawals":
        return <WithdrawalsSection admin={admin} />;
      case "referrals":
        return <ReferralsSection admin={admin} />;
      case "analytics":
        return <AnalyticsSection admin={admin} />;
      case "moderation":
        return <ModerationSection admin={admin} />;
      case "settings":
        return <SettingsSection admin={admin} />;
      case "appearance":
        return <ThemeStudio />;
      case "tests":
        return <TestsSection />;
      default:
        return <OverviewSection admin={admin} />;
    }
  };

  return (
    <div key={section} className="animate-admin-page">
      <Suspense fallback={<PageLoader label="Loading admin module…" />}>{renderSection()}</Suspense>
    </div>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseAdminTs(raw: string | undefined): number {
  if (!raw) return NaN;
  return Date.parse(raw.replace("·", " ").replace(/\s+/g, " ").trim());
}

/** Count events per day for the last `days` days (oldest → newest). */
function dailyBuckets(items: Array<{ ts: number; weight?: number }>, days = 7): number[] {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const buckets = Array.from({ length: days }, () => 0);
  for (const { ts, weight = 1 } of items) {
    if (!Number.isFinite(ts)) continue;
    const idx = days - 1 - Math.floor((startOfToday.getTime() + DAY_MS - 1 - ts) / DAY_MS);
    if (idx >= 0 && idx < days) buckets[idx] += weight;
  }
  return buckets;
}

type FeedType = keyof typeof activityIcons;

/** Audit actions are stored as "thing.verb". */
function feedType(action: string): FeedType {
  if (action === "user.suspended") return "moderation";
  if (action.startsWith("user.") || action.startsWith("auth.")) return "user";
  if (action.startsWith("withdrawal.")) return "withdrawal";
  if (action.startsWith("xp.") || action.startsWith("redemption.")) return "reward";
  if (action.startsWith("exam.")) return "exam";
  return "content";
}

function feedLabel(action: string) {
  const words = action.replace(/[._]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function timeAgo(ms: number) {
  const minutes = Math.floor((Date.now() - ms) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} hr ago`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function OverviewSection({ admin }: { admin: AdminDashboardState }) {
  const {
    users,
    filteredUsers,
    activity,
    withdrawals,
    exams,
    rewards,
    referrals,
    content,
    openFlags,
    unsyncedContent,
    draftExams,
    pendingWithdrawals,
    pendingReferrals,
    searchQuery,
    setSection,
    setSearchQuery,
    setProfileUser,
    setMessageUser,
    setSuspendUser,
    setAdjustPointsUser,
    updateUserStatus,
    bulkUpdateUserStatus,
    openQuickAction,
    approveAllPendingReferrals,
    syncAllContent,
    resolveAllFlags,
    bulkApproveWithdrawals,
  } = admin;

  const { ledger: referralLedger } = useAdminReferrals();
  const referralControl = useReferralControl();
  const [timeRange, setTimeRange] = useState<"today" | "7d" | "30d" | "all">("7d");
  const [activityFilter, setActivityFilter] = useState<
    "all" | "user" | "exam" | "reward" | "withdrawal" | "moderation"
  >("all");
  const [studentStatusTab, setStudentStatusTab] = useState<"all" | "active" | "suspended">("all");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [telemetryNonce, setTelemetryNonce] = useState(0);

  const redemptions = useAdminRedemptions();
  const { records, refresh: refreshRecords, updatedAt } = useAdminRecords();
  const lastUpdated = new Date(updatedAt || Date.now());

  const refreshTelemetry = () => {
    setIsRefreshing(true);
    setTelemetryNonce((n) => n + 1);
    void refreshRecords().then((result) => {
      setIsRefreshing(false);
      if (result.error) toast.error("Couldn't refresh the figures");
      else toast.success("Figures refreshed");
    });
  };

  const pendingWithdrawalIds = useMemo(
    () => withdrawals.filter((w) => w.status === "pending").map((w) => w.id),
    [withdrawals],
  );
  const pendingEtb = useMemo(
    () =>
      withdrawals.filter((w) => w.status === "pending").reduce((sum, w) => sum + w.amountEtb, 0),
    [withdrawals],
  );
  const disbursedEtb = useMemo(
    () =>
      withdrawals
        .filter((w) => w.status === "paid" || w.status === "approved")
        .reduce((sum, w) => sum + w.amountEtb, 0),
    [withdrawals],
  );

  // Exam attempts, sign-ups and redemptions inside the selected time range
  const horizonMetrics = useMemo(() => {
    const now = Date.now();
    const horizonMs =
      timeRange === "today"
        ? 24 * 60 * 60 * 1000
        : timeRange === "7d"
          ? 7 * 24 * 60 * 60 * 1000
          : timeRange === "30d"
            ? 30 * 24 * 60 * 60 * 1000
            : Infinity;

    const attemptsInWindow = records.attempts.filter((a) => {
      if (horizonMs === Infinity) return true;
      const ts = new Date(a.date).getTime();
      return Number.isFinite(ts) && now - ts <= horizonMs;
    });

    const redemptionsInWindow = redemptions.filter((r) => {
      if (horizonMs === Infinity) return true;
      const ts = new Date(r.redeemedAt).getTime();
      return Number.isFinite(ts) && now - ts <= horizonMs;
    });

    const newStudents = users.filter(
      (u) => horizonMs === Infinity || now - (u.joinedAt ?? 0) <= horizonMs,
    ).length;
    const activeUsersCount = users.filter((u) => u.status === "active").length;
    const activeRatio = users.length > 0 ? Math.round((activeUsersCount / users.length) * 100) : 0;
    const avgPassRate =
      attemptsInWindow.length > 0
        ? Math.round(
            attemptsInWindow.reduce((sum, a) => sum + a.score, 0) / attemptsInWindow.length,
          )
        : null;

    let readingSecondsInWindow = 0;
    let totalReadingSeconds = 0;
    let activeReadersInWindow = 0;
    for (const entry of Object.values(records.reading)) {
      totalReadingSeconds += entry.totalSeconds;
      let userHasWindowReading = false;
      for (const [day, secs] of Object.entries(entry.dailySeconds)) {
        if (secs <= 0) continue;
        const ts = Date.parse(`${day}T12:00:00+03:00`);
        if (horizonMs === Infinity || (Number.isFinite(ts) && now - ts <= horizonMs)) {
          readingSecondsInWindow += secs;
          userHasWindowReading = true;
        }
      }
      if (userHasWindowReading) activeReadersInWindow += 1;
    }

    const referralsInWindow = referralLedger.filter(
      (r) => horizonMs === Infinity || now - r.ts <= horizonMs,
    );
    const countedReferralsInWindow = referralsInWindow.filter((r) => r.counted).length;
    const referralXpInWindow = referralsInWindow.reduce((sum, r) => sum + r.xp, 0);

    const disbursedInWindow = withdrawals.filter((w) => {
      if (w.status !== "paid" && w.status !== "approved") return false;
      if (horizonMs === Infinity) return true;
      const ts = parseAdminTs(w.requestedAt);
      return Number.isFinite(ts) && now - ts <= horizonMs;
    });
    const disbursedEtbInWindow = disbursedInWindow.reduce((sum, w) => sum + w.amountEtb, 0);

    return {
      totalAttempts: attemptsInWindow.length,
      passedCount: attemptsInWindow.filter((a) => a.passed).length,
      newStudents,
      totalRedemptions: redemptionsInWindow.length,
      activeUsersCount,
      activeRatio,
      avgPassRate,
      readingHoursInWindow: Math.round((readingSecondsInWindow / 3600) * 10) / 10,
      readingMinutesInWindow: Math.round(readingSecondsInWindow / 60),
      totalReadingHours: Math.round((totalReadingSeconds / 3600) * 10) / 10,
      activeReadersInWindow,
      referralsInWindow: referralsInWindow.length,
      countedReferralsInWindow,
      referralXpInWindow,
      disbursedCountInWindow: disbursedInWindow.length,
      disbursedEtbInWindow,
    };
  }, [records, redemptions, users, referralLedger, withdrawals, timeRange]);

  // Real 7-day trend series (oldest → newest) for the KPI sparklines.
  const trends = useMemo(() => {
    const joined = users.map((u) => ({ ts: u.joinedAt ?? 0 }));
    const attempts = records.attempts.map((a) => ({ ts: parseAdminTs(a.date) }));
    const claims = redemptions.map((r) => ({ ts: parseAdminTs(r.redeemedAt) }));
    const payouts = withdrawals
      .filter((w) => w.status === "pending")
      .map((w) => ({ ts: parseAdminTs(w.requestedAt), weight: w.amountEtb }));
    const disbursed = withdrawals
      .filter((w) => w.status === "paid" || w.status === "approved")
      .map((w) => ({ ts: parseAdminTs(w.requestedAt), weight: w.amountEtb }));
    const readingItems: Array<{ ts: number; weight: number }> = [];
    for (const entry of Object.values(records.reading)) {
      for (const [day, secs] of Object.entries(entry.dailySeconds)) {
        if (secs > 0)
          readingItems.push({ ts: Date.parse(`${day}T12:00:00+03:00`), weight: secs / 60 });
      }
    }
    const referralItems = referralLedger.map((r) => ({ ts: r.ts }));
    const securityItems = records.events
      .filter((e) =>
        /moderation|flag|shield|strike|suspend|ban|freeze|mute|withheld/i.test(e.action),
      )
      .map((e) => ({ ts: parseAdminTs(e.at) }));
    const pad = (arr: number[]) => (arr.some((v) => v > 0) ? arr : arr.map(() => 0));
    return {
      students: pad(dailyBuckets(joined)),
      attempts: pad(dailyBuckets(attempts)),
      claims: pad(dailyBuckets(claims)),
      payouts: pad(dailyBuckets(payouts)),
      disbursed: pad(dailyBuckets(disbursed)),
      reading: pad(dailyBuckets(readingItems)),
      referrals: pad(dailyBuckets(referralItems)),
      security: pad(dailyBuckets(securityItems)),
    };
  }, [users, records, redemptions, withdrawals, referralLedger]);

  const horizonLabel =
    timeRange === "today"
      ? "24h window"
      : timeRange === "7d"
        ? "7d window"
        : timeRange === "30d"
          ? "30d window"
          : "All-time";

  const suspendedCount = useMemo(
    () => users.filter((u) => u.status === "suspended").length,
    [users],
  );
  const { canAccess } = useAdminAccess();
  const bankQuestions = useBankQuestionTotal(exams, canAccess("exams"));

  const liveStats = [
    {
      label: "Total Students",
      value: users.length.toLocaleString(),
      change: `${horizonMetrics.newStudents} joined (${horizonLabel})`,
      trend: "up" as const,
      sub: `${horizonMetrics.activeUsersCount} active · ${suspendedCount} suspended`,
      accent: "blue" as const,
      sparkline: trends.students,
      progress: horizonMetrics.activeRatio,
      target: "students" as const,
    },
    {
      label: "Exams Completed",
      value: horizonMetrics.totalAttempts.toLocaleString(),
      change:
        horizonMetrics.avgPassRate === null
          ? `No scored attempts (${horizonLabel})`
          : `${horizonMetrics.avgPassRate}% avg score (${horizonLabel})`,
      trend: "up" as const,
      sub: `${horizonMetrics.passedCount} passed · ${exams.filter((e) => e.published).length}/${exams.length} banks live`,
      accent: "violet" as const,
      sparkline: trends.attempts,
      progress: horizonMetrics.avgPassRate ?? 0,
      target: "exams" as const,
    },
    {
      label: "Rewards Redeemed",
      value: horizonMetrics.totalRedemptions.toLocaleString(),
      change: `${rewards.filter((r) => r.active).length} active perks`,
      trend: "up" as const,
      sub: `${redemptions.length} total claims · ${horizonLabel}`,
      accent: "amber" as const,
      sparkline: trends.claims,
      progress: Math.min(
        100,
        rewards.length > 0
          ? Math.round((rewards.filter((r) => r.active).length / rewards.length) * 100)
          : 0,
      ),
      target: "rewards" as const,
    },
    {
      label: "Pending Payouts",
      value: `${pendingEtb.toLocaleString()} ETB`,
      change: `${pendingWithdrawals} queued`,
      trend: pendingWithdrawals > 0 ? ("down" as const) : ("up" as const),
      sub: `${disbursedEtb.toLocaleString()} ETB disbursed / approved`,
      accent: "emerald" as const,
      sparkline: trends.payouts,
      progress:
        pendingEtb + disbursedEtb > 0
          ? Math.round((disbursedEtb / (pendingEtb + disbursedEtb)) * 100)
          : 100,
      target: "withdrawals" as const,
    },
    {
      label: "Total Reading Time",
      value:
        horizonMetrics.readingHoursInWindow >= 1
          ? `${horizonMetrics.readingHoursInWindow.toLocaleString()} hrs`
          : `${horizonMetrics.readingMinutesInWindow} min`,
      change: `${horizonMetrics.activeReadersInWindow} readers (${horizonLabel})`,
      trend: "up" as const,
      sub: `${horizonMetrics.totalReadingHours.toLocaleString()} hrs all-time logged`,
      accent: "blue" as const,
      sparkline: trends.reading,
      progress:
        users.length > 0
          ? Math.min(100, Math.round((horizonMetrics.activeReadersInWindow / users.length) * 100))
          : 0,
      target: "analytics" as const,
    },
    {
      label: "ETB Disbursed",
      value: `${horizonMetrics.disbursedEtbInWindow.toLocaleString()} ETB`,
      change: `${horizonMetrics.disbursedCountInWindow} paid / approved (${horizonLabel})`,
      trend: "up" as const,
      sub: `${disbursedEtb.toLocaleString()} ETB all-time settled`,
      accent: "emerald" as const,
      sparkline: trends.disbursed,
      progress:
        pendingEtb + disbursedEtb > 0
          ? Math.round((disbursedEtb / (pendingEtb + disbursedEtb)) * 100)
          : 0,
      target: "withdrawals" as const,
    },
    {
      label: "Campus Referrals",
      value: horizonMetrics.referralsInWindow.toLocaleString(),
      change: `${horizonMetrics.countedReferralsInWindow} counted (${horizonLabel})`,
      trend: referralControl.enabled ? ("up" as const) : ("down" as const),
      sub: `${horizonMetrics.referralXpInWindow.toLocaleString()} XP · ${referralControl.enabled ? "program online" : "paused"}`,
      accent: "amber" as const,
      sparkline: trends.referrals,
      progress:
        horizonMetrics.referralsInWindow > 0
          ? Math.round(
              (horizonMetrics.countedReferralsInWindow / horizonMetrics.referralsInWindow) * 100,
            )
          : 100,
      target: "referrals" as const,
    },
    {
      label: "Moderation & Flags",
      value: openFlags.toLocaleString(),
      change: openFlags === 0 ? "All shields clear" : `${openFlags} open incidents`,
      trend: openFlags > 0 ? ("down" as const) : ("up" as const),
      sub: `${suspendedCount} suspended · ${openFlags === 0 ? "zero backlog" : "review queue"}`,
      accent: openFlags > 0 ? ("rose" as const) : ("slate" as const),
      sparkline: trends.security,
      progress: openFlags === 0 ? 100 : Math.max(8, 100 - openFlags * 12),
      target: "moderation" as const,
    },
  ];

  const publishedContentCount = content.filter((c) => c.published).length;
  const overviewSnapshots = [
    {
      label: "Curriculum Books",
      value: `${publishedContentCount}/${content.length}`,
      sub: unsyncedContent > 0 ? `${unsyncedContent} awaiting sync` : "All synced to /library",
      icon: BookOpen,
      color: "text-[#0b1f3f] dark:text-slate-200 bg-[#0b1f3f]/6 dark:bg-slate-800",
      target: "content" as const,
    },
    {
      label: "Mock Exam Banks",
      value: `${exams.length} Modules`,
      sub: bankQuestions,
      icon: ClipboardList,
      color: "text-[#0b1f3f] dark:text-slate-200 bg-[#0b1f3f]/6 dark:bg-slate-800",
      target: "exams" as const,
    },
    {
      label: "Campus Referrals",
      value: `${referralLedger.length} Invites`,
      sub: referralControl.enabled
        ? `Auto-credited · ${referralControl.referrerXp} XP each`
        : "Program is switched off",
      icon: GraduationCap,
      color: "text-[#c2410c] dark:text-orange-300 bg-orange-500/10",
      target: "referrals" as const,
    },
    {
      label: "Integrity Queue",
      value: `${openFlags} Open`,
      sub: openFlags === 0 ? "All anti-cheat checks clear" : "Needs moderator review",
      icon: ShieldAlert,
      color:
        openFlags > 0
          ? "text-rose-600 dark:text-rose-400 bg-rose-500/10"
          : "text-[#0b1f3f] dark:text-slate-200 bg-[#0b1f3f]/6 dark:bg-slate-800",
      target: "moderation" as const,
    },
  ];

  const displayedStudents = useMemo(() => {
    const base =
      studentStatusTab === "all"
        ? filteredUsers
        : filteredUsers.filter((u) => u.status === studentStatusTab);
    return base.slice(0, 6);
  }, [filteredUsers, studentStatusTab]);

  const toggleStudentSelection = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAllStudentsSelection = (selectAll: boolean) => {
    setSelectedStudentIds(selectAll ? displayedStudents.map((u) => u.id) : []);
  };

  const handleBulkRosterStatus = (status: "active" | "suspended") => {
    if (selectedStudentIds.length === 0) return;
    bulkUpdateUserStatus(selectedStudentIds, status);
    setSelectedStudentIds([]);
  };

  const combinedActivity = useMemo(() => {
    const parseWithdrawalTs = (raw: string) => {
      const ms = Date.parse(raw.replace("·", ""));
      return Number.isFinite(ms) ? ms : 0;
    };

    const payoutEvents = withdrawals.map((w) => {
      const channel = w.method === "usdt" ? "Binance USDT" : w.bankName || "Ethiopian Bank";
      return {
        id: `wd-${w.id}`,
        type: "withdrawal" as FeedType,
        action:
          w.status === "pending"
            ? "Withdrawal requested"
            : w.status === "paid"
              ? "Cash payout completed"
              : w.status === "approved"
                ? "Payout approved"
                : "Withdrawal rejected",
        detail: `${w.userName} · ${w.amountEtb.toLocaleString()} ETB via ${channel}`,
        at: parseWithdrawalTs(w.requestedAt),
        time: w.requestedAt,
      };
    });
    // A new account is listed once, from the sign-up list below.
    const serverEvents = records.events
      .filter((e) => e.action !== "auth.register")
      .map((e) => ({
        id: `log-${e.id}`,
        type: feedType(e.action),
        action: feedLabel(e.action),
        // The actor is stored as "Name <email>".
        detail: [e.actor?.split(" <")[0], e.summary].filter(Boolean).join(" — "),
        at: Date.parse(e.at),
        time: timeAgo(Date.parse(e.at)),
      }));
    const signUps = records.joined.map((j) => ({
      id: `new-${j.id}`,
      type: "user" as FeedType,
      action: "New registration",
      detail: j.university ? `${j.name} — ${j.university}` : j.name,
      at: Date.parse(j.at),
      time: timeAgo(Date.parse(j.at)),
    }));
    // Changes made in this console. Older entries were saved without a time: they go last, undated.
    const local = activity.map((a) => {
      const at = Date.parse(a.at ?? "") || 0;
      return { ...a, type: a.type as FeedType, at, time: at ? timeAgo(at) : "Earlier" };
    });

    return [...local, ...serverEvents, ...signUps, ...payoutEvents]
      .sort((a, b) => b.at - a.at)
      .slice(0, 40);
  }, [activity, withdrawals, records]);

  const filteredActivity = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedActivity.filter((a) => {
      if (activityFilter !== "all" && a.type !== activityFilter) return false;
      if (!q) return true;
      return (
        a.action.toLowerCase().includes(q) ||
        a.detail.toLowerCase().includes(q) ||
        a.type.toLowerCase().includes(q)
      );
    });
  }, [combinedActivity, activityFilter, searchQuery]);

  const { user: authUser } = useAuth();
  const firstName = authUser?.name.split(" ")[0] ?? "Admin";
  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    return hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
  }, []);
  const formattedToday = useMemo(
    () =>
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    [],
  );

  const totalPendingOps = unsyncedContent + openFlags + pendingWithdrawals + pendingReferrals;

  const exportOverviewReport = () => {
    const rows: Array<Array<string | number>> = [
      ["Metric", "Value", "Window"],
      ...liveStats.map((st) => [st.label, st.value, horizonLabel]),
      ...overviewSnapshots.map((t) => [t.label, t.value, "current"]),
      ["Pending operations", totalPendingOps, "current"],
      ["Pending payout (ETB)", pendingEtb, "current"],
      ["Disbursed / approved (ETB)", disbursedEtb, "all-time"],
      ["Suspended students", suspendedCount, "current"],
    ];
    const csv = rows.map(csvRow).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `study2earn-overview-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Overview report exported (CSV)");
  };

  const [refreshing, setRefreshing] = useState(false);
  const [liveMode, setLiveMode] = useState(true);
  const [liveCycle, setLiveCycle] = useState(0);
  const refreshTelemetryRef = useRef(refreshTelemetry);
  refreshTelemetryRef.current = refreshTelemetry;

  const handleRefresh = () => {
    setRefreshing(true);
    refreshTelemetry();
    setLiveCycle((c) => c + 1);
    window.setTimeout(() => setRefreshing(false), 650);
  };

  useEffect(() => {
    if (!liveMode) return;
    const id = window.setInterval(() => {
      refreshTelemetryRef.current();
      setLiveCycle((c) => c + 1);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [liveMode]);

  const sparkSeries = useMemo(() => {
    const merged = trends.attempts.map((val, i) => val + (trends.students[i] ?? 0));
    return merged.some((v) => v > 0) ? merged : [1, 2, 1.5, 3, 2.4, 3.8, 3.2];
  }, [trends]);
  const sparkPath = useMemo(() => {
    const w = 68;
    const h = 20;
    const max = Math.max(...sparkSeries, 1);
    const pts = sparkSeries.map((v, i) => {
      const x = sparkSeries.length > 1 ? (i / (sparkSeries.length - 1)) * w : w;
      const y = h - 2 - (v / max) * (h - 5);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return {
      line: `M ${pts.join(" L ")}`,
      area: `M 0,${h} L ${pts.join(" L ")} L ${w},${h} Z`,
      last: pts[pts.length - 1].split(",").map(Number),
    };
  }, [sparkSeries]);

  const pendingTarget =
    pendingWithdrawals > 0
      ? ("withdrawals" as const)
      : openFlags > 0
        ? ("moderation" as const)
        : pendingReferrals > 0
          ? ("referrals" as const)
          : ("content" as const);

  return (
    <div className="space-y-5">
      {/* 60-30-10 Executive Overview Header */}
      <div className="admin-motion-header animate-admin-enter rounded-2xl px-5 py-4 sm:px-6 sm:py-5">
        {/* Top animated shimmer hairline (30% navy + 10% orange accent) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden">
          <div className="admin-shimmer-line h-full w-1/2 bg-gradient-to-r from-transparent via-[#ea580c]/65 to-transparent" />
        </div>

        {/* Subtle neutral-navy ambient wash */}
        <div className="pointer-events-none absolute -top-20 -right-12 size-64 rounded-full bg-[#0b1f3f]/6 dark:bg-slate-400/8 blur-3xl admin-aurora-a" />
        <div className="pointer-events-none absolute -bottom-24 left-12 size-60 rounded-full bg-orange-500/5 dark:bg-orange-400/6 blur-3xl admin-aurora-b" />

        <div className="relative z-10 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          {/* Left: Orbital Motion Emblem + Greeting + Interactive Metric Chips */}
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            {/* Animated Orbital Telemetry Emblem (30% navy ring + 10% orange beacon) */}
            <div className="hidden sm:flex relative size-12 shrink-0 items-center justify-center rounded-2xl border border-[#0b1f3f]/15 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm">
              <svg viewBox="0 0 48 48" className="size-10" aria-hidden="true">
                <g className="admin-orbit-spin">
                  <circle
                    cx="24"
                    cy="24"
                    r="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                    className="text-[#0b1f3f]/35 dark:text-slate-400/40"
                  />
                  <circle cx="42" cy="24" r="2.6" className="fill-[#0b1f3f] dark:fill-slate-200" />
                </g>
                <g className="admin-orbit-spin-rev">
                  <circle
                    cx="24"
                    cy="24"
                    r="11.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeDasharray="16 24"
                    className="text-[#ea580c]/60"
                  />
                  <circle cx="24" cy="12.5" r="2" className="fill-[#ea580c]" />
                </g>
                <circle cx="24" cy="24" r="4.2" className="fill-[#0b1f3f] dark:fill-slate-100" />
                <circle cx="24" cy="24" r="7" className="fill-orange-500/20 animate-ping" />
              </svg>
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                  {greeting}, {firstName}
                </h2>

                {/* Interactive Live Pulse Auto-Refresh Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setLiveMode((prev) => !prev);
                    setLiveCycle((c) => c + 1);
                  }}
                  title={liveMode ? "Pause 30s live auto-refresh" : "Resume 30s live auto-refresh"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap",
                    liveMode
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15"
                      : "border-border bg-muted/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="relative flex size-2">
                    {liveMode && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    )}
                    <span
                      className={cn(
                        "relative inline-flex size-2 rounded-full",
                        liveMode ? "bg-emerald-500" : "bg-slate-400",
                      )}
                    />
                  </span>
                  <span>{liveMode ? "Live 30s" : "Paused"}</span>
                  {liveMode ? <Pause className="size-2.5" /> : <Play className="size-2.5" />}
                </button>

                {/* Real 7d Activity Sparkline (re-draws on refresh/range switch) */}
                <div
                  className="hidden md:inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/70 px-2.5 py-0.5 backdrop-blur-xs"
                  title="7-day combined student & exam activity pulse"
                >
                  <svg
                    key={`${telemetryNonce}-${timeRange}`}
                    viewBox="0 0 68 20"
                    className="h-4 w-16 overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="ov-spark-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0b1f3f" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#0b1f3f" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d={sparkPath.area} fill="url(#ov-spark-fill)" />
                    <path
                      d={sparkPath.line}
                      fill="none"
                      stroke="#0b1f3f"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-admin-spark dark:stroke-slate-300"
                    />
                    <circle
                      cx={sparkPath.last[0]}
                      cy={sparkPath.last[1]}
                      r="2.4"
                      className="fill-[#ea580c]"
                    />
                  </svg>
                  <span className="text-[10px] font-mono text-muted-foreground whitespace-nowrap">
                    {horizonLabel}
                  </span>
                </div>

                {searchQuery.trim() && (
                  <Badge
                    variant="secondary"
                    className="gap-1.5 text-xs font-medium whitespace-nowrap"
                  >
                    Filter: &ldquo;{searchQuery}&rdquo;
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="ml-0.5 text-foreground/80 hover:text-foreground font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  </Badge>
                )}
              </div>

              {/* Zero-Wrap Clickable Metric Pills */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                <span className="text-muted-foreground mr-1 whitespace-nowrap">
                  {formattedToday}
                </span>
                <button
                  type="button"
                  onClick={() => setSection("students")}
                  className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition hover:-translate-y-px hover:border-sky-500/40 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer whitespace-nowrap"
                >
                  <strong className="font-semibold">{users.length}</strong> scholars
                </button>
                <button
                  type="button"
                  onClick={() => setSection("exams")}
                  className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition hover:-translate-y-px hover:border-sky-500/40 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer whitespace-nowrap"
                >
                  <strong className="font-semibold">{exams.length}</strong> exam banks
                </button>
                <button
                  type="button"
                  onClick={() => setSection("content")}
                  className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition hover:-translate-y-px hover:border-sky-500/40 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer whitespace-nowrap"
                >
                  <strong className="font-semibold">{admin.totalContentCount}</strong> books
                </button>
                <button
                  type="button"
                  onClick={() => setSection(pendingTarget)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition hover:-translate-y-px cursor-pointer whitespace-nowrap",
                    totalPendingOps > 0
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      totalPendingOps > 0 ? "bg-amber-500 animate-pulse" : "bg-emerald-500",
                    )}
                  />
                  {totalPendingOps} pending
                </button>
                <span className="hidden lg:inline text-[11px] text-muted-foreground ml-1 whitespace-nowrap">
                  Updated{" "}
                  {lastUpdated.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Sleek Animated Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <AdminSegmentedControl
              value={timeRange}
              onChange={setTimeRange}
              options={[
                { key: "today", label: "Today" },
                { key: "7d", label: "7D" },
                { key: "30d", label: "30D" },
                { key: "all", label: "All" },
              ]}
            />
            <div className="hidden sm:block h-6 w-px bg-border mx-0.5" />
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                onClick={handleRefresh}
                aria-label="Refresh telemetry"
                title="Refresh telemetry"
                className="h-9 w-9 rounded-lg bg-background/80 hover:-translate-y-px transition cursor-pointer"
              >
                <RefreshCw
                  className={cn(
                    "size-3.5 transition-transform duration-500",
                    refreshing && "rotate-180",
                  )}
                />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSection("broadcasts")}
                title="Send announcement broadcast"
                className="h-9 gap-1.5 rounded-lg bg-background/80 hover:-translate-y-px transition text-xs font-medium cursor-pointer"
              >
                <Megaphone className="size-3.5" />
                <span className="hidden sm:inline">Broadcast</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={exportOverviewReport}
                title="Export overview CSV report"
                className="h-9 gap-1.5 rounded-lg bg-background/80 hover:-translate-y-px transition text-xs font-medium cursor-pointer"
              >
                <Download className="size-3.5" />
                <span>Report</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={admin.exportFullSystemSnapshot}
                title="Download full JSON backup"
                className="h-9 gap-1.5 rounded-lg bg-background/80 hover:-translate-y-px transition text-xs font-medium cursor-pointer"
              >
                <Database className="size-3.5" />
                <span>Backup</span>
              </Button>
              <Button
                size="sm"
                onClick={() => admin.openExamManager()}
                className="admin-sheen-btn h-9 gap-1.5 rounded-lg bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-semibold shadow-sm shadow-orange-600/20 hover:-translate-y-px transition cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>New Exam</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Bottom 30s Auto-Refresh Countdown Progress Hairline */}
        {liveMode && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[#0b1f3f]/10 dark:bg-slate-700/40">
            <div
              key={liveCycle}
              className="admin-live-countdown h-full w-full bg-gradient-to-r from-[#0b1f3f]/65 via-[#1e3a5f]/75 to-[#ea580c]/85"
            />
          </div>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {liveStats.map(({ target, ...stat }, idx) => (
          <AdminStatCard
            key={stat.label}
            {...stat}
            delayMs={idx * 55}
            animateKey={telemetryNonce}
            onClick={() => setSection(target)}
          />
        ))}
      </div>

      {/* Unified Action Queue & Quick Ops Launchpad */}
      <AdminActionQueue admin={admin} />

      {/* Operations Queue / Action Center */}
      {totalPendingOps > 0 ? (
        <div className="admin-3d-card rounded-2xl bg-card p-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-amber-500" />
              <p className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Pending Operations · {totalPendingOps} Item{totalPendingOps !== 1 ? "s" : ""}{" "}
                Requiring Review
              </p>
            </div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              What is waiting for you
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {unsyncedContent > 0 && (
              <div className="flex flex-col justify-between rounded-xl border border-sky-500/25 bg-sky-500/5 p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-2xl font-bold font-sans tabular-nums text-slate-900 dark:text-white">
                      {unsyncedContent}
                    </p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Unsynced Textbooks
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-2 text-sky-700 dark:text-sky-400">
                    <BookOpen className="size-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setSection("content")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                  >
                    Manage library <ArrowRight className="size-3" />
                  </button>
                  <Button
                    size="sm"
                    className="h-7 text-[11px] bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold rounded-lg cursor-pointer"
                    onClick={syncAllContent}
                  >
                    Sync All
                  </Button>
                </div>
              </div>
            )}

            {openFlags > 0 && (
              <div className="flex flex-col justify-between rounded-xl border border-rose-500/25 bg-rose-500/5 p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-2xl font-bold font-sans tabular-nums text-slate-900 dark:text-white">
                      {openFlags}
                    </p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Integrity &amp; Moderation Flags
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-2 text-rose-700 dark:text-rose-400">
                    <ShieldAlert className="size-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setSection("moderation")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                  >
                    Review reports <ArrowRight className="size-3" />
                  </button>
                  <Button
                    size="sm"
                    className="h-7 text-[11px] bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold rounded-lg cursor-pointer"
                    onClick={resolveAllFlags}
                  >
                    Resolve All
                  </Button>
                </div>
              </div>
            )}

            {pendingWithdrawals > 0 && (
              <div className="flex flex-col justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-2xl font-bold font-sans tabular-nums text-slate-900 dark:text-white">
                      {pendingWithdrawals}
                    </p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Pending Payouts ({pendingEtb.toLocaleString()} ETB)
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2 text-emerald-700 dark:text-emerald-400">
                    <Wallet className="size-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setSection("withdrawals")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                  >
                    Open queue <ArrowRight className="size-3" />
                  </button>
                  <Button
                    size="sm"
                    className="h-7 text-[11px] bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold rounded-lg cursor-pointer"
                    onClick={() => bulkApproveWithdrawals(pendingWithdrawalIds)}
                  >
                    Approve All
                  </Button>
                </div>
              </div>
            )}

            {pendingReferrals > 0 && (
              <div className="flex flex-col justify-between rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-2xl font-bold font-sans tabular-nums text-slate-900 dark:text-white">
                      {pendingReferrals}
                    </p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Pending Referrals
                    </p>
                  </div>
                  <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/25 p-2 text-indigo-700 dark:text-indigo-400">
                    <Share2 className="size-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setSection("referrals")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                  >
                    Review invites <ArrowRight className="size-3" />
                  </button>
                  <Button
                    size="sm"
                    className="h-7 text-[11px] bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold rounded-lg cursor-pointer"
                    onClick={approveAllPendingReferrals}
                  >
                    Approve All
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="admin-3d-card flex flex-wrap items-center justify-between gap-2 rounded-xl border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>Nothing is waiting: no unsynced books, open flags or pending payouts.</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSection("withdrawals")}
            className="h-7 gap-1 text-xs text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 cursor-pointer"
          >
            Cashout Ledger <ArrowRight className="size-3.5" />
          </Button>
        </div>
      )}

      {/* Compact Quick Triage & Store Inventory Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {overviewSnapshots.map((tile, idx) => {
          const TileIcon = tile.icon;
          return (
            <button
              key={`${tile.label}-${telemetryNonce}`}
              type="button"
              onClick={() => setSection(tile.target)}
              style={{ animationDelay: `${idx * 55}ms` }}
              className="admin-3d-card admin-3d-card-hover admin-card-sheen admin-press animate-admin-slide-x group flex items-center gap-3 rounded-xl bg-card px-3.5 py-3 text-left cursor-pointer focus-visible:rounded-xl"
            >
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg transition-transform group-hover:scale-105",
                  tile.color,
                )}
              >
                <TileIcon className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {tile.label}
                  </p>
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-white shrink-0 tabular-nums">
                    {tile.value}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {tile.sub}
                </p>
              </div>
              <ArrowUpRight className="size-3.5 text-slate-400 group-hover:text-[#ea580c] dark:group-hover:text-orange-400 transition-colors shrink-0" />
            </button>
          );
        })}
      </div>

      <AnalyticsCharts
        timeRange={timeRange}
        onInspectSubject={(subject) => setSection("exams", subject)}
        onInspectAnalytics={() => setSection("analytics")}
      />

      {/* Recent Students & Filterable Activity Feed */}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="admin-3d-card min-w-0 overflow-hidden xl:col-span-2 bg-card rounded-2xl">
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 pb-3">
            <div>
              <CardTitle className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                Student Roster Snapshot
              </CardTitle>
              <CardDescription>Student accounts on the server</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <AdminSegmentedControl
                value={studentStatusTab}
                onChange={setStudentStatusTab}
                size="xs"
                options={[
                  { key: "all", label: "All" },
                  { key: "active", label: "Active" },
                  { key: "suspended", label: "Suspended" },
                ]}
              />
              <Button
                variant="ghost"
                size="sm"
                className="gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/10 cursor-pointer"
                onClick={() => setSection("students")}
              >
                View all ({filteredUsers.length})
                <ArrowUpRight className="size-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {selectedStudentIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs">
                <span className="font-semibold text-sky-900 dark:text-sky-200">
                  {selectedStudentIds.length} scholar{selectedStudentIds.length !== 1 ? "s" : ""}{" "}
                  selected
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    onClick={() => handleBulkRosterStatus("active")}
                    className="h-7 rounded-lg bg-gradient-to-r from-sky-600 to-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Reactivate Selected
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkRosterStatus("suspended")}
                    className="h-7 rounded-lg border-rose-500/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-300 text-[11px] font-semibold cursor-pointer"
                  >
                    Suspend Selected
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedStudentIds([])}
                    className="h-7 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Clear
                  </Button>
                </div>
              </div>
            )}
            <div className="min-w-0 overflow-x-auto">
              <StudentsTable
                users={displayedStudents}
                loading={isRefreshing || admin.usersLoading}
                selectedIds={selectedStudentIds}
                onSelectToggle={toggleStudentSelection}
                onSelectAll={toggleAllStudentsSelection}
                onView={setProfileUser}
                onMessage={setMessageUser}
                onSuspend={setSuspendUser}
                onApprove={(id) => updateUserStatus(id, "active")}
                onReactivate={(id) => updateUserStatus(id, "active")}
                onAdjustPoints={setAdjustPointsUser}
              />
            </div>
          </CardContent>
        </Card>

        {/* Filterable Activity Feed */}
        <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                  Activity Feed
                </CardTitle>
                <CardDescription>Audit log, new accounts and payout requests</CardDescription>
              </div>
              <Badge variant="outline" className="font-mono text-[11px] tabular-nums">
                {filteredActivity.length}
              </Badge>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1 pb-0.5 text-[11px]">
              {(
                [
                  { key: "all", label: "All" },
                  { key: "user", label: "Users" },
                  { key: "exam", label: "Exams" },
                  { key: "reward", label: "Rewards" },
                  { key: "withdrawal", label: "Payouts" },
                  { key: "moderation", label: "Security" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActivityFilter(tab.key)}
                  className={cn(
                    "shrink-0 rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer",
                    activityFilter === tab.key
                      ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs"
                      : "bg-muted/70 text-slate-600 dark:text-slate-300 hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="space-y-1 p-4 pt-0 flex-1 overflow-y-auto max-h-[420px]">
            {isRefreshing ? (
              <div
                className="space-y-2 py-2"
                aria-busy="true"
                aria-label="Refreshing activity feed"
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-12 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70"
                  />
                ))}
              </div>
            ) : filteredActivity.length === 0 ? (
              <AdminEmptyState
                icon={Activity}
                title="No matching activity events"
                description="Events appear here as people sign up and use the platform."
              />
            ) : (
              filteredActivity.map((item) => {
                const Icon = activityIcons[item.type] ?? Activity;
                const typeStyle =
                  {
                    user: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
                    exam: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
                    reward: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                    content: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400",
                    moderation: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
                    referral: "bg-teal-500/10 text-teal-700 dark:text-teal-400",
                    withdrawal: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
                  }[item.type] ?? "bg-muted text-slate-700 dark:text-slate-200";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.type === "user") setSection("students");
                      else if (item.type === "exam") setSection("exams");
                      else if (item.type === "reward") setSection("rewards");
                      else if (item.type === "withdrawal") setSection("withdrawals");
                      else if (item.type === "content") setSection("content");
                      else setSection("moderation");
                    }}
                    className="group flex w-full gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-muted/60 cursor-pointer"
                  >
                    <div
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg",
                        typeStyle,
                      )}
                    >
                      <Icon className="size-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors truncate">
                          {item.action}
                        </p>
                        <span className="shrink-0 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.detail}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <TopPerformersCard admin={admin} />
        <StudentStatusDonutCard admin={admin} />
        <PlatformHealthCard
          admin={admin}
          telemetryNonce={telemetryNonce}
          onRefresh={refreshTelemetry}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <TrackEngagementCard admin={admin} animateKey={telemetryNonce} />
        <UniversityCard admin={admin} animateKey={telemetryNonce} />
      </div>
    </div>
  );
}

function AnalyticsSection({ admin }: { admin: AdminDashboardState }) {
  const [timeRange, setTimeRange] = useState<"7d" | "30d" | "90d">("7d");
  const { users, withdrawals, exams } = admin;
  const redemptions = useAdminRedemptions();
  const { records, refresh: refreshRecords } = useAdminRecords();
  const range = timeRange === "90d" ? "all" : timeRange;

  const computed = useMemo(() => {
    const a = computeAnalytics(range, records.attempts, redemptions, records.reading);
    const paidEtb = withdrawals
      .filter((w) => w.status === "paid" || w.status === "approved")
      .reduce((sum, w) => sum + w.amountEtb, 0);
    return {
      ...a,
      paidEtb,
      readingSeries: a.rows.map((r) => ({ day: r.label, hours: r.hours })),
      xpSeries: a.rows.map((r) => ({ week: r.label, issued: r.issued, redeemed: r.redeemed })),
    };
  }, [range, withdrawals, redemptions, records]);

  const exportAnalyticsCsv = () => {
    const lines = [
      ["Metric", "Horizon", "Value"],
      ["Total Reading Hours", timeRange, computed.totalHours],
      ["Exam Pass Rate", timeRange, computed.passRate === null ? "n/a" : `${computed.passRate}%`],
      ["Exam Attempts", timeRange, computed.attemptCount],
      ["Avg Study Streak (days)", timeRange, computed.avgStreak],
      ["ETB Disbursed (all-time)", timeRange, computed.paidEtb],
      ["Registered Scholars", timeRange, users.length],
      ["Published Exams", timeRange, exams.filter((e) => e.published).length],
      [],
      [
        "Period",
        "Active readers",
        "Exam attempts",
        "Reading hours",
        "Exam XP awarded",
        "XP redeemed",
      ],
      ...computed.rows.map((r) => [r.label, r.active, r.exams, r.hours, r.issued, r.redeemed]),
    ];
    const csv = lines.map((l) => l.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = `study2earn-analytics-${timeRange}.csv`;
    el.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${timeRange} analytics report (CSV)`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Horizon Switcher + Export */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="Platform Intelligence"
        eyebrowIcon={TrendingUp}
        title="Performance Analytics & Engagement"
        description="Interactive telemetry across verified reading hours, exam pass benchmarks, streaks, and XP disbursements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminSegmentedControl
              value={timeRange}
              onChange={setTimeRange}
              tone="navy"
              options={[
                { key: "7d", label: "7 Days" },
                { key: "30d", label: "30 Days" },
                { key: "90d", label: "90 Days" },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void refreshRecords().then((result) => {
                  if (result.error) toast.error("Couldn't refresh the figures");
                  else toast.success("Figures refreshed");
                });
              }}
              className="h-9 gap-1.5 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="size-3.5 text-sky-300" />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={exportAnalyticsCsv}
              className="h-9 gap-1.5 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="size-3.5 text-sky-300" />
              Export CSV
            </Button>
          </div>
        }
      />

      {/* KPI Tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard
          label="Total Reading Time"
          value={`${computed.totalHours.toLocaleString()} hrs`}
          change={`${computed.rows.filter((r) => r.active > 0).length}/${computed.rows.length} periods active`}
          trend="up"
          sub={`Verified library hours (${timeRange})`}
          accent="blue"
          sparkline={computed.rows.map((r) => r.hours)}
          progress={Math.min(
            100,
            Math.round((computed.totalHours / Math.max(1, users.length * 10)) * 100),
          )}
          delayMs={0}
          animateKey={timeRange}
        />
        <AdminStatCard
          label="Exam Pass Rate"
          value={computed.passRate === null ? "—" : `${computed.passRate}%`}
          change={deltaLabel(computed.passRate, computed.prevPassRate, " pts")}
          trend={(computed.passRate ?? 0) >= (computed.prevPassRate ?? 0) ? "up" : "down"}
          sub={`${computed.attemptCount} attempts${computed.avgScore !== null ? ` · ${computed.avgScore}% avg score` : ""}`}
          accent="violet"
          sparkline={computed.rows.map((r) =>
            r.exams ? Math.round((r.passed / r.exams) * 100) : 0,
          )}
          progress={computed.passRate ?? 0}
          delayMs={65}
          animateKey={timeRange}
        />
        <AdminStatCard
          label="Avg Study Streak"
          value={`${computed.avgStreak} days`}
          change={`${computed.rows[computed.rows.length - 1]?.active ?? 0} readers latest period`}
          trend="up"
          sub="Consecutive reading days per student"
          accent="amber"
          sparkline={computed.rows.map((r) => r.active)}
          progress={Math.min(100, Math.round((computed.avgStreak / 14) * 100))}
          delayMs={130}
          animateKey={timeRange}
        />
        <AdminStatCard
          label="ETB Disbursed"
          value={`${computed.paidEtb.toLocaleString()} ETB`}
          change={`${withdrawals.filter((w) => w.status === "paid" || w.status === "approved").length} settled`}
          trend="up"
          sub={`${withdrawals.filter((w) => w.status === "pending").length} still pending · sparkline = XP redeemed`}
          accent="emerald"
          sparkline={computed.rows.map((r) => r.redeemed)}
          progress={100}
          delayMs={195}
          animateKey={timeRange}
        />
      </div>

      <AnalyticsCharts
        timeRange={timeRange === "90d" ? "all" : timeRange}
        onInspectSubject={(subject) => admin.setSection("exams", subject)}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Reading hours ({timeRange})
            </CardTitle>
            <CardDescription>Verified PDF reading hours across student sessions</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={readingChartConfig} className="h-[280px] w-full min-w-0">
              <LineChart
                data={computed.readingSeries}
                margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
              >
                <defs>
                  <filter id="readingLineShadow" x="-10%" y="-20%" width="120%" height="150%">
                    <feDropShadow
                      dx="0"
                      dy="6"
                      stdDeviation="4"
                      floodColor="#0284c7"
                      floodOpacity="0.28"
                    />
                  </filter>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  className="stroke-border/50"
                />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={6}
                  width={52}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : String(v)
                  }
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line
                  type="monotone"
                  dataKey="hours"
                  stroke="var(--color-hours)"
                  strokeWidth={3}
                  dot={{ r: 4, strokeWidth: 2, fill: "var(--card)" }}
                  filter="url(#readingLineShadow)"
                  isAnimationActive={false}
                />
              </LineChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              XP economy · 4-week cadence ({timeRange})
            </CardTitle>
            <CardDescription>
              Exam XP awarded vs XP redeemed for cash &amp; perks ({timeRange} scale)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={xpChartConfig} className="h-[280px] w-full min-w-0">
              <BarChart
                data={computed.xpSeries}
                margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="xpIssued3d" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#60a5fa" />
                    <stop offset="55%" stopColor="#2563eb" />
                    <stop offset="100%" stopColor="#1e3a8a" />
                  </linearGradient>
                  <linearGradient id="xpRedeemed3d" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="55%" stopColor="#059669" />
                    <stop offset="100%" stopColor="#065f46" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  className="stroke-border/50"
                />
                <XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={6}
                  width={52}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : String(v)
                  }
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar
                  dataKey="issued"
                  fill="url(#xpIssued3d)"
                  radius={[7, 7, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="redeemed"
                  fill="url(#xpRedeemed3d)"
                  radius={[7, 7, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <StudentStatusDonutCard admin={admin} />
        <TrackEngagementCard admin={admin} />
        <UniversityCard admin={admin} />
      </div>
    </div>
  );
}

function AnalyticsCharts({
  timeRange = "7d",
  onInspectSubject,
  onInspectAnalytics,
}: {
  timeRange?: "today" | "7d" | "30d" | "all";
  onInspectSubject?: (subject: string) => void;
  onInspectAnalytics?: () => void;
}) {
  const redemptions = useAdminRedemptions();
  const { records } = useAdminRecords();
  const horizon = useMemo(() => {
    const a = computeAnalytics(timeRange, records.attempts, redemptions, records.reading);
    const meta = {
      today: [
        "Daily Engagement",
        "Active readers and completed mock exams, last 7 days",
        "Mock exam attempts in the last 7 days",
      ],
      "7d": [
        "Weekly Engagement",
        "Active readers and exam completions over the past 7 days",
        "Mock exam attempts this week",
      ],
      "30d": [
        "30-Day Trajectory",
        "Weekly active readers and exam completions",
        "Mock exam attempts this month",
      ],
      all: [
        "Six-Month Growth",
        "Monthly active readers and exam volumes",
        "Mock exam attempts over six months",
      ],
    }[timeRange];
    return {
      title: meta[0],
      desc: meta[1],
      subjectDesc: meta[2],
      data: a.rows.map((r) => ({ day: r.label, active: r.active, exams: r.exams })),
      subjects: a.subjects,
    };
  }, [timeRange, redemptions, records]);
  const dynamicSubjectData = horizon.subjects;

  const engagementStats = useMemo(() => {
    const peakPoint = horizon.data.reduce(
      (best, pt) => (pt.active > best.active ? pt : best),
      horizon.data[0] ?? { day: "-", active: 0, exams: 0 },
    );
    const totalActive = horizon.data.reduce((s, p) => s + p.active, 0);
    const totalExams = horizon.data.reduce((s, p) => s + p.exams, 0);
    // Exams per reader ratio (can exceed 1.0 when active readers take multiple chapters).
    const convRate = totalActive > 0 ? `${(totalExams / totalActive).toFixed(1)} / reader` : "—";
    return { peakPoint, totalExams, convRate };
  }, [horizon.data]);

  const subjectStats = useMemo(() => {
    const top = dynamicSubjectData.reduce(
      (best, item) => (item.count > best.count ? item : best),
      dynamicSubjectData[0] ?? { subject: "No attempts yet", count: 0 },
    );
    const total = dynamicSubjectData.reduce((s, item) => s + item.count, 0);
    return { top, total };
  }, [dynamicSubjectData]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-slate-900 dark:text-white">
                {horizon.title}
              </CardTitle>
              <CardDescription>{horizon.desc}</CardDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge
                variant="outline"
                className="text-[10px] font-mono text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30 uppercase"
              >
                {timeRange}
              </Badge>
              {onInspectAnalytics && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onInspectAnalytics}
                  className="h-7 gap-1 px-2 text-[11px] font-semibold text-sky-700 dark:text-sky-400 cursor-pointer"
                >
                  Deep Dive
                  <ArrowRight className="size-3" />
                </Button>
              )}
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-slate-700 dark:text-slate-300">
              Peak{" "}
              <strong className="text-slate-900 dark:text-white">
                {engagementStats.peakPoint.day}
              </strong>{" "}
              ({engagementStats.peakPoint.active.toLocaleString()})
            </span>
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-slate-700 dark:text-slate-300">
              Exams{" "}
              <strong className="text-slate-900 dark:text-white">
                {engagementStats.totalExams.toLocaleString()}
              </strong>
            </span>
            <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-emerald-700 dark:text-emerald-300">
              Avg <strong>{engagementStats.convRate}</strong>
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <ChartContainer config={engagementChartConfig} className="h-[260px] w-full min-w-0">
            <LineChart data={horizon.data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/50" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                width={52}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : String(v)
                }
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Line
                type="monotone"
                dataKey="active"
                stroke="var(--color-active)"
                strokeWidth={2.5}
                dot={{ r: 3.5, strokeWidth: 2, fill: "var(--card)" }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="exams"
                stroke="var(--color-exams)"
                strokeWidth={2.5}
                dot={{ r: 3.5, strokeWidth: 2, fill: "var(--card)" }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-slate-900 dark:text-white">
                Exams by subject
              </CardTitle>
              <CardDescription>{horizon.subjectDesc}</CardDescription>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] font-mono text-slate-600 dark:text-slate-300 border-border uppercase"
            >
              {onInspectSubject ? "Click bar to filter" : "Curriculum Tracks"}
            </Badge>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onInspectSubject?.(subjectStats.top.subject)}
              className="inline-flex items-center gap-1 rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 font-mono text-sky-700 dark:text-sky-300 hover:brightness-95 transition cursor-pointer focus-visible:rounded-md"
            >
              Top: <strong>{subjectStats.top.subject}</strong> (
              {subjectStats.top.count.toLocaleString()})
              <ArrowRight className="size-3" />
            </button>
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-slate-700 dark:text-slate-300">
              Total{" "}
              <strong className="text-slate-900 dark:text-white">
                {subjectStats.total.toLocaleString()}
              </strong>
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <ChartContainer config={subjectChartConfig} className="h-[260px] w-full min-w-0">
            <BarChart data={dynamicSubjectData} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="subjectBar3d" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" />
                  <stop offset="50%" stopColor="#2563eb" />
                  <stop offset="100%" stopColor="#1e3a8a" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/50" />
              <XAxis dataKey="subject" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                width={52}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : String(v)
                }
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar
                dataKey="count"
                fill="url(#subjectBar3d)"
                radius={[7, 7, 0, 0]}
                className={onInspectSubject ? "cursor-pointer" : undefined}
                onClick={(entry) => {
                  const payload = entry as unknown as {
                    subject?: string;
                    payload?: { subject?: string };
                  };
                  const subject = payload?.subject ?? payload?.payload?.subject;
                  if (subject && onInspectSubject) {
                    onInspectSubject(subject);
                  }
                }}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}

function StudentStatusDonutCard({ admin }: { admin: AdminDashboardState }) {
  const { users, setSection } = admin;
  const distribution = useMemo(() => {
    const active = users.filter((u) => u.status === "active").length;
    const suspended = users.filter((u) => u.status === "suspended").length;
    const total = Math.max(1, users.length);
    return [
      {
        key: "active",
        name: "Active Scholars",
        value: active,
        pct: Math.round((active / total) * 100),
        color: "#10b981",
      },
      {
        key: "suspended",
        name: "Suspended",
        value: suspended,
        pct: Math.round((suspended / total) * 100),
        color: "#f43f5e",
      },
    ];
  }, [users]);

  const chartConfig = {
    active: { label: "Active", color: "#10b981" },
    suspended: { label: "Suspended", color: "#f43f5e" },
  };

  return (
    <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
      <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            Scholar Distribution
          </CardTitle>
          <CardDescription>Live verification status breakdown</CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSection("students")}
          className="gap-1 text-xs text-sky-600 dark:text-sky-400 cursor-pointer"
        >
          Manage
          <ArrowRight className="size-3" />
        </Button>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="relative h-[188px] w-full flex items-center justify-center">
          <ChartContainer config={chartConfig} className="h-[188px] w-full min-w-0">
            <PieChart>
              <defs>
                <filter id="admin-donut-depth" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow
                    dx="0"
                    dy="5"
                    stdDeviation="4"
                    floodColor="#0f172a"
                    floodOpacity="0.22"
                  />
                </filter>
              </defs>
              <ChartTooltip content={<ChartTooltipContent hideLabel />} />
              <Pie
                data={distribution.filter((d) => d.value > 0)}
                dataKey="value"
                nameKey="name"
                innerRadius={54}
                outerRadius={78}
                paddingAngle={4}
                cornerRadius={4}
                strokeWidth={0}
                filter="url(#admin-donut-depth)"
                isAnimationActive={false}
              >
                {distribution
                  .filter((d) => d.value > 0)
                  .map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
              </Pie>
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex size-[90px] flex-col items-center justify-center rounded-full border border-border bg-card shadow-xs">
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white leading-none">
                {users.length}
              </span>
              <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Scholars
              </span>
            </div>
          </div>
        </div>

        <div className="mt-2 space-y-1.5">
          {distribution.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection("students")}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-xs hover:bg-muted/60 transition-colors cursor-pointer focus-visible:rounded-lg"
            >
              <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span
                  className="size-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.name}</span>
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {item.value} ({item.pct}%)
              </span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function TopPerformersCard({ admin }: { admin: AdminDashboardState }) {
  const { users, setProfileUser, setAdjustPointsUser, setSection } = admin;
  const rankedUsers = useMemo(() => {
    return [...users].sort((a, b) => b.xp - a.xp).slice(0, 5);
  }, [users]);

  const medalColors = [
    "bg-gradient-to-b from-slate-700 to-slate-950 text-white dark:from-sky-500 dark:to-blue-700",
    "bg-gradient-to-b from-slate-200 to-slate-300 text-slate-800 dark:from-slate-600 dark:to-slate-800 dark:text-slate-100",
    "bg-gradient-to-b from-slate-100 to-slate-200 text-slate-700 dark:from-slate-700 dark:to-slate-900 dark:text-slate-200",
  ];

  return (
    <Card className="admin-3d-card overflow-hidden bg-card rounded-2xl">
      <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="size-4 text-sky-600 dark:text-sky-400" />
            Top Scholars by Live XP
          </CardTitle>
          <CardDescription>Click a scholar to inspect profile or adjust XP</CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSection("students")}
          className="gap-1 text-xs text-sky-600 dark:text-sky-400 cursor-pointer"
        >
          All
          <ArrowRight className="size-3" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        {rankedUsers.map((student, index) => {
          const initials =
            student.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase() || "ST";
          return (
            <div
              key={student.id}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border border-transparent p-2.5 transition-all hover:border-border hover:bg-muted/50",
                index === 0 && "bg-muted/50 border-border",
              )}
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold shadow-xs",
                  medalColors[index] ?? "bg-muted text-slate-700 dark:text-slate-300",
                )}
              >
                #{index + 1}
              </span>
              <Avatar className="size-8 shrink-0 border border-border">
                <AvatarFallback className="bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <button
                type="button"
                onClick={() => setProfileUser(student)}
                className="min-w-0 flex-1 text-left cursor-pointer focus-visible:rounded-lg"
              >
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400">
                  {student.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {student.university} · {student.program}
                </p>
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <p className="font-mono text-xs sm:text-sm font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                    {student.xp.toLocaleString()} XP
                  </p>
                  <p className="inline-flex items-center justify-end gap-1 text-[10px] capitalize text-slate-500 dark:text-slate-400">
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        student.status === "active"
                          ? "bg-emerald-500"
                          : student.status === "pending"
                            ? "bg-amber-500"
                            : "bg-rose-500",
                      )}
                    />
                    {student.status}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[10px] font-bold border-border bg-card rounded-lg cursor-pointer"
                  onClick={() => setAdjustPointsUser(student)}
                >
                  ±XP
                </Button>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function PlatformHealthCard({
  admin,
  telemetryNonce,
  onRefresh,
}: {
  admin: AdminDashboardState;
  telemetryNonce: number;
  onRefresh: () => void;
}) {
  const { totalContentCount, unsyncedContent, openFlags, pendingWithdrawals, exams } = admin;
  const syncedCount = Math.max(0, totalContentCount - unsyncedContent);
  const syncPct = totalContentCount > 0 ? Math.round((syncedCount / totalContentCount) * 100) : 100;

  const storageKb = useMemo(() => {
    void telemetryNonce;
    try {
      let bytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          bytes += (localStorage.getItem(key)?.length ?? 0) * 2;
        }
      }
      return Math.round(bytes / 1024);
    } catch {
      return 0;
    }
  }, [telemetryNonce]);

  const { canAccess } = useAdminAccess();
  const bankQuestions = useBankQuestionTotal(exams, canAccess("exams"));

  const checks = [
    {
      label: "Catalog Sync",
      value: `${syncPct}% (${syncedCount}/${totalContentCount})`,
      status: unsyncedContent === 0 ? ("healthy" as const) : ("warning" as const),
    },
    {
      label: "Question Bank",
      value: bankQuestions,
      status: exams.length > 0 ? ("healthy" as const) : ("warning" as const),
    },
    {
      label: "Anti-Cheat Queue",
      value: `${openFlags} open flag${openFlags !== 1 ? "s" : ""}`,
      status:
        openFlags === 0
          ? ("healthy" as const)
          : openFlags > 3
            ? ("critical" as const)
            : ("warning" as const),
    },
    {
      label: "Payout Queue",
      value: `${pendingWithdrawals} pending`,
      status: pendingWithdrawals > 5 ? ("warning" as const) : ("healthy" as const),
    },
    {
      label: "Local Storage",
      value: `${storageKb} KB used`,
      status: storageKb < 4096 ? ("healthy" as const) : ("warning" as const),
    },
  ];

  const healthDot = {
    healthy: "bg-emerald-500",
    warning: "bg-amber-400",
    critical: "bg-rose-500 motion-safe:animate-pulse",
    inactive: "bg-slate-400",
  };
  const healthBadge = {
    healthy:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30",
    warning:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30",
    critical:
      "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30",
    inactive:
      "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700",
  };

  const allHealthy = checks.every((m) => m.status === "healthy");

  const overallStatus = checks.some((m) => m.status === "critical")
    ? ("critical" as const)
    : allHealthy
      ? ("healthy" as const)
      : ("warning" as const);

  return (
    <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck
                className={cn(
                  "size-4",
                  allHealthy
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400",
                )}
              />
              Platform Health &amp; Telemetry
            </CardTitle>
            <CardDescription>Live client store, sync &amp; queue diagnostics</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              className={cn("text-[10px] font-semibold px-2 py-0.5", healthBadge[overallStatus])}
            >
              {allHealthy ? "All Healthy" : "Needs Review"}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="h-7 text-[11px] gap-1 rounded-lg border-border bg-card cursor-pointer"
            >
              <RefreshCw className="size-3" />
              Re-check
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-2.5 sm:grid-cols-2 pt-0">
        {checks.map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-border bg-muted/40 p-3 space-y-1.5"
          >
            <div className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full shrink-0", healthDot[metric.status])} />
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-tight">
                {metric.label}
              </span>
            </div>
            <p className="font-mono text-xs font-bold text-slate-900 dark:text-white leading-tight tabular-nums">
              {metric.value}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function TrackEngagementCard({
  admin,
  animateKey = 0,
}: {
  admin: AdminDashboardState;
  animateKey?: number;
}) {
  const { exams, setSection } = admin;
  const { records } = useAdminRecords();
  const subjectsSummary = useMemo(() => {
    const map = new Map<
      string,
      { subject: string; modules: number; attempts: number; published: number }
    >();
    for (const exam of exams) {
      const key = exam.subject || "General";
      const prev = map.get(key) ?? { subject: key, modules: 0, attempts: 0, published: 0 };
      prev.modules += 1;
      if (exam.published) prev.published += 1;
      map.set(key, prev);
    }
    const subjectOf = new Map(exams.map((e) => [e.courseId, e.subject || "General"]));
    for (const attempt of records.attempts) {
      const row = map.get(subjectOf.get(attempt.courseId) ?? "General");
      if (row) row.attempts += 1;
    }
    return [...map.values()].sort((a, b) => b.attempts - a.attempts).slice(0, 5);
  }, [exams, records]);

  const totalAttemptsAllTracks = Math.max(
    1,
    subjectsSummary.reduce((sum, s) => sum + s.attempts, 0),
  );

  return (
    <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            Subject Exam Engagement
          </CardTitle>
          <CardDescription>Attempt share &amp; published module coverage by track</CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSection("exams")}
          className="gap-1 text-xs text-sky-600 dark:text-sky-400 cursor-pointer"
        >
          Exams
          <ArrowRight className="size-3" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {subjectsSummary.map((row) => {
          const sharePct = Math.max(4, Math.round((row.attempts / totalAttemptsAllTracks) * 100));
          return (
            <button
              key={row.subject}
              type="button"
              onClick={() => setSection("exams", row.subject)}
              className="w-full space-y-1.5 text-left group cursor-pointer focus-visible:rounded-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs sm:text-sm">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                    {row.subject}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "px-1.5 py-0 text-[10px] font-mono shrink-0",
                      row.published > 0
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {row.published}/{row.modules} live
                  </Badge>
                </div>
                <span className="shrink-0 font-mono text-slate-500 dark:text-slate-400 text-[11px] tabular-nums">
                  <span className="text-sky-600 dark:text-sky-400 font-bold">
                    {row.attempts.toLocaleString()}
                  </span>{" "}
                  ({sharePct}%)
                </span>
              </div>
              <Progress
                key={`${row.subject}-${animateKey}`}
                value={sharePct}
                className="h-2 bg-muted [&>div]:bg-gradient-to-r [&>div]:from-sky-500 [&>div]:to-blue-600 [&>div]:animate-admin-progress"
              />
            </button>
          );
        })}
      </CardContent>
    </Card>
  );
}

function UniversityCard({
  admin,
  animateKey = 0,
}: {
  admin: AdminDashboardState;
  animateKey?: number;
}) {
  const { users, setSection } = admin;
  const uniRows = useMemo(() => {
    const counts = new Map<string, { name: string; count: number; totalXp: number }>();
    for (const u of users) {
      const uni = u.university || "Other Institution";
      const prev = counts.get(uni) ?? { name: uni, count: 0, totalXp: 0 };
      prev.count += 1;
      prev.totalXp += u.xp || 0;
      counts.set(uni, prev);
    }
    const total = Math.max(1, users.length);
    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((row) => ({
        ...row,
        share: Math.round((row.count / total) * 100),
      }));
  }, [users]);

  return (
    <Card className="admin-3d-card min-w-0 overflow-hidden bg-card rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            University Distribution
          </CardTitle>
          <CardDescription>Click a campus to filter matching students</CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSection("students")}
          className="gap-1 text-xs text-sky-600 dark:text-sky-400 cursor-pointer"
        >
          Directory
          <ArrowRight className="size-3" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {uniRows.map((uni) => (
          <button
            key={uni.name}
            type="button"
            onClick={() => setSection("students", uni.name)}
            className="w-full space-y-1.5 text-left group cursor-pointer focus-visible:rounded-lg"
          >
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="truncate pr-2 font-semibold text-slate-800 dark:text-slate-200 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                {uni.name}
              </span>
              <span className="shrink-0 font-mono text-slate-500 dark:text-slate-400 text-xs tabular-nums">
                {uni.count} scholar{uni.count !== 1 ? "s" : ""} ·{" "}
                <span className="text-sky-600 dark:text-sky-400 font-bold">({uni.share}%)</span>
              </span>
            </div>
            <Progress
              key={`${uni.name}-${animateKey}`}
              value={Math.max(6, uni.share)}
              className="h-2 bg-muted [&>div]:bg-gradient-to-r [&>div]:from-sky-500 [&>div]:to-blue-600 [&>div]:animate-admin-progress"
            />
          </button>
        ))}
      </CardContent>
    </Card>
  );
}

function ModerationSection({ admin }: { admin: AdminDashboardState }) {
  return <IntegritySection admin={admin} />;
}

function SettingsSection({ admin }: { admin: AdminDashboardState }) {
  const rates = useLiveRates();
  const {
    settings,
    setSettings,
    saveSettings,
    exportFullSystemSnapshot,
    importFullSystemSnapshot,
  } = admin;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === "string") {
        importFullSystemSnapshot(content);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const toggleBank = (bankId: string) => {
    const current = settings.enabledBanks || [];
    const enabling = !current.includes(bankId);
    const next = enabling ? [...current, bankId] : current.filter((id) => id !== bankId);
    setSettings((s) => ({ ...s, enabledBanks: next }));
    const bank = ethiopianBanks.find((b) => b.id === bankId);
    if (bank) {
      toast.info(`${bank.short} payouts ${enabling ? "enabled" : "paused"}`, {
        description: "Press Save All Settings to make it live.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Platform Control"
        eyebrowIcon={Sliders}
        title="Platform Configuration & Control"
        description="Payout network limits, full JSON system snapshots, and public Coming Soon gates."
        actions={
          <Button
            size="sm"
            onClick={() => void saveSettings()}
            className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
          >
            <Check className="size-4" /> Save All Settings
          </Button>
        }
      />

      <Tabs defaultValue="financial" className="space-y-6">
        <TabsList className="h-auto flex-wrap justify-start gap-1 rounded-xl border border-border bg-muted/60 p-1">
          <TabsTrigger value="financial" className="text-xs font-semibold gap-1.5 rounded-lg">
            <Wallet className="size-3.5" /> Payout &amp; Banking
          </TabsTrigger>
          <TabsTrigger value="backup" className="text-xs font-semibold gap-1.5 rounded-lg">
            <Database className="size-3.5" /> Backup &amp; Recovery
          </TabsTrigger>
          <TabsTrigger value="posters" className="text-xs font-semibold gap-1.5 rounded-lg">
            <Sliders className="size-3.5" /> Public Posters
          </TabsTrigger>
        </TabsList>

        {/* Payout and banking */}
        <TabsContent value="financial" className="grid gap-6 lg:grid-cols-2">
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <CardTitle className="font-serif text-slate-900 dark:text-white">
                Master Payout Switches
              </CardTitle>
              <CardDescription>
                Control live settlement channels across ETB rails and USDT
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
                <div>
                  <Label
                    htmlFor="withdrawals-enabled"
                    className="font-semibold text-slate-900 dark:text-white"
                  >
                    Bank Cash-out Processing (Master Switch)
                  </Label>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enable or temporarily pause student ETB bank withdrawal requests
                  </p>
                </div>
                <Switch
                  id="withdrawals-enabled"
                  checked={settings.withdrawalsEnabled}
                  onCheckedChange={(v) => setSettings((s) => ({ ...s, withdrawalsEnabled: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
                <div>
                  <Label
                    htmlFor="usdt-enabled"
                    className="font-semibold text-slate-900 dark:text-white"
                  >
                    USDT (Binance UID) Withdrawals
                  </Label>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Allow international or crypto-native students to redeem XP for USDT via Binance
                    Pay
                  </p>
                </div>
                <Switch
                  id="usdt-enabled"
                  checked={settings.usdtWithdrawalsEnabled}
                  onCheckedChange={(v) => setSettings((s) => ({ ...s, usdtWithdrawalsEnabled: v }))}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-serif text-slate-900 dark:text-white">
                    Supported Ethiopian Banks
                  </CardTitle>
                  <CardDescription>
                    Changes auto-sync live to /rewards withdrawal channels
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px] text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                    onClick={() => admin.setSection("withdrawals")}
                  >
                    Open Payouts <ArrowRight className="ml-1 size-3" />
                  </Button>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {settings.enabledBanks?.length || 0} active
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ethiopianBanks.map((bank) => {
                  const isEnabled = settings.enabledBanks?.includes(bank.id) ?? true;
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => toggleBank(bank.id)}
                      className={cn(
                        "flex items-center justify-between rounded-lg border p-2.5 text-xs transition-colors text-left cursor-pointer focus-visible:rounded-lg",
                        isEnabled
                          ? "border-emerald-500/35 bg-emerald-500/10 font-semibold text-emerald-800 dark:text-emerald-200"
                          : "border-border bg-muted/30 text-slate-500 dark:text-slate-400",
                      )}
                    >
                      <span className="truncate pr-1">{bank.short}</span>
                      <span
                        className={cn(
                          "size-2 rounded-full shrink-0",
                          isEnabled ? "bg-emerald-500" : "bg-slate-400 dark:bg-slate-600",
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Disaster Recovery & Snapshots */}
        <TabsContent value="backup" className="grid gap-6 md:grid-cols-2">
          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <CardTitle className="font-serif text-slate-900 dark:text-white">
                Export System Snapshot
              </CardTitle>
              <CardDescription>
                Download complete students, mock exams, library textbooks, settings, and audit logs
                as JSON
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                className="w-full justify-center gap-2 border-border bg-card hover:bg-muted cursor-pointer"
                onClick={exportFullSystemSnapshot}
              >
                <Download className="size-4 text-sky-600 dark:text-sky-400" />
                Export Snapshot (.json)
              </Button>
            </CardContent>
          </Card>

          <Card className="admin-3d-card bg-card rounded-2xl">
            <CardHeader>
              <CardTitle className="font-serif text-slate-900 dark:text-white">
                Restore from Backup
              </CardTitle>
              <CardDescription>
                Restore platform store state from a previously exported Study2Earn JSON backup file
              </CardDescription>
            </CardHeader>
            <CardContent>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleFileUpload}
              />
              <Button
                variant="outline"
                className="w-full justify-center gap-2 border-border bg-card hover:bg-muted cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-4 text-sky-600 dark:text-sky-400" />
                Restore JSON Backup
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Public Posters */}
        <TabsContent value="posters" className="space-y-4">
          <ComingSoonSettingsCard />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ComingSoonSettingsCard() {
  const { config, updatePage } = useComingSoon();

  return (
    <Card className="admin-3d-card bg-card rounded-2xl">
      <CardHeader>
        <CardTitle className="font-serif text-slate-900 dark:text-white">
          Coming Soon pages
        </CardTitle>
        <CardDescription>
          Replace an entire public page with a placeholder poster instead of its real content
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        {COMING_SOON_PAGES.map(({ key, label }) => {
          const page = config[key];
          return (
            <div key={key} className="rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor={`coming-soon-${key}`}
                  className="font-semibold text-slate-800 dark:text-slate-200"
                >
                  {label}
                </Label>
                <Switch
                  id={`coming-soon-${key}`}
                  checked={page.enabled}
                  onCheckedChange={(v) => updatePage(key, { enabled: v })}
                />
              </div>
              {page.enabled && (
                <div className="mt-3 space-y-2">
                  <Input
                    value={page.title}
                    onChange={(e) => updatePage(key, { title: e.target.value })}
                    placeholder="Poster title"
                    className="border-border bg-background"
                  />
                  <Textarea
                    value={page.message}
                    onChange={(e) => updatePage(key, { message: e.target.value })}
                    placeholder="Poster message"
                    rows={2}
                    className="border-border bg-background"
                  />
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
