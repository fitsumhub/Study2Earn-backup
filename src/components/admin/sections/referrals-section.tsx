import {
  Crown,
  Download,
  Eye,
  Gift,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useAdminReferrals } from "@/hooks/use-referral";
import { useReferralControl } from "@/hooks/use-referral-control";
import { useReferralTiers } from "@/hooks/use-referral-tiers";
import {
  canUserRefer,
  computeReferralLeaderboard,
  patchReferralControl,
  setUserCountingStopped,
  setUserReferralAccess,
  type ReferralLedgerEntry,
  type ReferralPeriod,
  type ReferralRankReward,
} from "@/lib/referral-control-store";
import type { ReferralTierConfig } from "@/lib/referral-tiers-store";
import { cn } from "@/lib/utils";

/** Private notes the admin writes about a referral. Kept in the admin's own browser. */
const NOTES_KEY = "study2earn-referral-notes";
function readNotes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(NOTES_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

const fmtDate = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function NumberField({
  label,
  value,
  onCommit,
  hint,
}: {
  label: string;
  value: number;
  onCommit: (n: number) => void;
  hint?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Math.max(0, Math.round(Number(draft)));
    if (Number.isFinite(n) && n !== value) onCommit(n);
    else setDraft(String(value));
  };
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      <Input
        type="number"
        min={0}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e: KeyboardEvent) => e.key === "Enter" && commit()}
      />
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

export function ReferralsSection({ admin }: { admin: AdminDashboardState }) {
  const { searchQuery } = admin;
  const control = useReferralControl();
  const { ledger, awards, students, error, grant, setCounted } = useAdminReferrals();
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => setNotes(readNotes()), []);

  const [period, setPeriod] = useState<ReferralPeriod>("all");
  const [userFilter, setUserFilter] = useState("");
  const [grantTarget, setGrantTarget] = useState<{ id: string; name: string } | null>(null);
  const [grantXp, setGrantXp] = useState("100");
  const [grantReason, setGrantReason] = useState("Admin bonus");
  const [confirmAward, setConfirmAward] = useState(false);
  const [activityFilter, setActivityFilter] = useState<"all" | "counted" | "uncounted">("all");
  const [activitySearch, setActivitySearch] = useState("");
  const [detail, setDetail] = useState<ReferralLedgerEntry | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const liveDetail = detail ? (ledger.find((e) => e.id === detail.id) ?? null) : null;

  const board = useMemo(() => computeReferralLeaderboard(ledger, period), [ledger, period]);
  const totalXpPaid = ledger.reduce((s, e) => s + e.xp, 0) + awards.reduce((s, a) => s + a.xp, 0);
  const allowedCount = students.filter((u) => canUserRefer(u.id, control)).length;

  const q = (userFilter || searchQuery).trim().toLowerCase();
  const filteredStudents = students.filter(
    (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
  );

  const uncountedCount = ledger.filter((e) => !e.counted).length;
  const filteredLedger = ledger.filter((e) => {
    if (activityFilter === "counted" && !e.counted) return false;
    if (activityFilter === "uncounted" && e.counted) return false;
    const t = activitySearch.trim().toLowerCase();
    if (!t) return true;
    return (
      e.referrerName.toLowerCase().includes(t) ||
      e.referredName.toLowerCase().includes(t) ||
      (e.referredEmail ?? "").toLowerCase().includes(t) ||
      e.university.toLowerCase().includes(t)
    );
  });

  const exportLedgerCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      [
        "Date",
        "Referrer",
        "Code",
        "Referred",
        "Email",
        "University",
        "Counted",
        "XP",
        "Reason",
        "Note",
      ],
      ...ledger.map((e) => [
        new Date(e.ts).toISOString(),
        e.referrerName,
        e.referrerCode ?? "",
        e.referredName,
        e.referredEmail ?? "",
        e.university,
        e.counted ? "yes" : "no",
        e.xp,
        e.reason ?? "",
        notes[e.id] ?? "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "referral-activity.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const sortedRewards = [...control.rankRewards].sort((a, b) => a.rank - b.rank);
  const updateReward = (id: string, patch: Partial<ReferralRankReward>) =>
    patchReferralControl({
      rankRewards: control.rankRewards.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });

  const periodLabel =
    period === "all" ? "all time" : period === "month" ? "last 30 days" : "last 7 days";

  const awardRankRewards = async () => {
    setConfirmAward(false);
    let given = 0;
    const failed: string[] = [];
    for (const reward of sortedRewards) {
      const winner = board.find((r) => r.rank === reward.rank);
      if (!winner || reward.xp <= 0) continue;
      const result = await grant(
        winner.userId,
        reward.xp,
        `${reward.label} — #${reward.rank} referrer (${periodLabel})`,
      );
      if (result.ok) given += 1;
      else failed.push(`${winner.name}: ${result.error}`);
    }
    if (failed.length) toast.error("Some rewards were not paid", { description: failed.join(" ") });
    if (given > 0) toast.success(`Rank rewards paid to ${given} student${given !== 1 ? "s" : ""}`);
    else if (!failed.length) toast.info("No ranked referrers to reward yet");
  };

  const submitGrant = async () => {
    const xp = Math.round(Number(grantXp));
    if (!grantTarget || !Number.isFinite(xp) || xp === 0) {
      toast.error("Enter a non-zero XP amount");
      return;
    }
    const target = grantTarget;
    setGrantTarget(null);
    const result = await grant(target.id, xp, grantReason.trim() || "Admin bonus");
    if (result.ok) toast.success(`${xp > 0 ? "+" : ""}${xp} XP applied to ${target.name}`);
    else toast.error(result.error);
  };

  const toggleCounted = async (entry: ReferralLedgerEntry) => {
    const result = await setCounted(entry.id, !entry.counted);
    if (!result.ok) toast.error(result.error);
    else
      toast.success(entry.counted ? "Stopped counting — XP removed" : "Now counted — XP credited");
  };

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      ["Rank", "Referrer", "Referrals", "XP earned"],
      ...board.map((r) => [r.rank, r.name, r.count, r.xp]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `referral-leaderboard-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="surface"
        eyebrow="Growth & Campus Invites"
        eyebrowIcon={Share2}
        title="Referral Program & Ambassador Controls"
        description={
          control.enabled
            ? "Referrals are credited instantly — no approval needed. You control who can refer, the rewards, and the leaderboard."
            : "Referral program is OFF — codes stop working and no new XP is paid."
        }
        badges={
          <Badge
            variant="outline"
            className={cn(
              "text-[10px] font-semibold uppercase",
              control.enabled
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
            )}
          >
            {control.enabled ? "Program Online" : "Program Off"}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5">
            <span className="text-xs font-semibold">{control.enabled ? "ON" : "OFF"}</span>
            <Switch
              checked={control.enabled}
              onCheckedChange={(v) => patchReferralControl({ enabled: v })}
              aria-label="Toggle referral program"
            />
          </div>
        }
      />

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm">
          Couldn&apos;t load referrals: {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Referrals credited"
          value={String(ledger.length)}
          icon={UserCheck}
          accent="blue"
          sub={uncountedCount > 0 ? `${uncountedCount} not counted` : "All counted"}
        />
        <AdminKpiCard
          label="Active referrers"
          value={String(new Set(ledger.map((e) => e.referrerId)).size)}
          icon={Users}
          accent="violet"
          sub={`${allowedCount}/${students.length} allowed to refer`}
        />
        <AdminKpiCard
          label="XP paid out"
          value={totalXpPaid.toLocaleString()}
          icon={Gift}
          accent="amber"
          sub="Referrals + bonuses"
        />
        <AdminKpiCard
          label="Top referrer"
          value={board[0]?.name ?? "—"}
          icon={Crown}
          accent="emerald"
          sub={board[0] ? `${board[0].count} referrals` : "No data yet"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Program rules
            </CardTitle>
            <CardDescription>Changes apply instantly.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <NumberField
              label="XP to referrer (per friend)"
              value={control.referrerXp}
              onCommit={(n) => patchReferralControl({ referrerXp: n })}
              hint="Paid instantly when a friend signs up with their code."
            />
            <NumberField
              label="Bonus XP to new friend"
              value={control.friendBonusXp}
              onCommit={(n) => patchReferralControl({ friendBonusXp: n })}
            />
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-semibold">Show leaderboard to students</p>
                <p className="text-[11px] text-slate-500">
                  Visible in the student Rewards → Referrals tab.
                </p>
              </div>
              <Switch
                checked={control.leaderboardVisible}
                onCheckedChange={(v) => patchReferralControl({ leaderboardVisible: v })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Who can refer</Label>
              <AdminSegmentedControl
                value={control.mode}
                onChange={(m) => patchReferralControl({ mode: m })}
                options={[
                  { key: "everyone", label: "Everyone" },
                  { key: "selected", label: "Selected only" },
                ]}
              />
              <p className="text-[11px] text-slate-500">
                {control.mode === "everyone"
                  ? "All students can refer, except those you switch off below."
                  : "Only students you switch on below can refer."}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="admin-3d-card bg-card rounded-2xl lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-serif text-slate-900 dark:text-white">
                Referral leaderboard
              </CardTitle>
              <CardDescription>
                Who refers the most. Reward winners or any student directly.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <AdminSegmentedControl
                value={period}
                onChange={setPeriod}
                size="xs"
                options={[
                  { key: "week", label: "7D" },
                  { key: "month", label: "30D" },
                  { key: "all", label: "All" },
                ]}
              />
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={exportCsv}
                disabled={board.length === 0}
              >
                <Download className="size-3.5" /> CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {board.length === 0 ? (
              <AdminEmptyState
                icon={Trophy}
                title="No referrals in this period"
                description="Rankings appear as students invite friends."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Referrals</TableHead>
                    <TableHead>XP</TableHead>
                    <TableHead className="text-right">Reward</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {board.slice(0, 15).map((row) => (
                    <TableRow key={row.userId}>
                      <TableCell className="font-bold">{row.rank}</TableCell>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell>{row.count}</TableCell>
                      <TableCell className="font-mono">{row.xp.toLocaleString()}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 text-xs"
                          onClick={() => setGrantTarget({ id: row.userId, name: row.name })}
                        >
                          <Gift className="size-3" /> Reward
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardHeader>
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            Counting rules
          </CardTitle>
          <CardDescription>
            Stop counting without switching referrals off — referrals are still logged, but earn no
            XP and don&apos;t rank.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                {control.countingPaused ? (
                  <PauseCircle className="size-4 text-amber-500" />
                ) : (
                  <PlayCircle className="size-4 text-emerald-500" />
                )}
                {control.countingPaused ? "Counting stopped" : "Counting active"}
              </p>
              <p className="text-[11px] text-slate-500">Stop counting for everyone.</p>
            </div>
            <Switch
              checked={!control.countingPaused}
              onCheckedChange={(v) => patchReferralControl({ countingPaused: !v })}
              aria-label="Toggle referral counting"
            />
          </div>
          <NumberField
            label="Max counted referrals per student"
            value={control.maxPerUser}
            onCommit={(n) => patchReferralControl({ maxPerUser: n })}
            hint="0 = unlimited. Extra referrals are logged but not counted."
          />
          <div className="grid gap-1.5">
            <Label>Campaign start</Label>
            <Input
              type="date"
              value={control.campaignStart}
              onChange={(e) => patchReferralControl({ campaignStart: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Campaign end</Label>
            <Input
              type="date"
              value={control.campaignEnd}
              onChange={(e) => patchReferralControl({ campaignEnd: e.target.value })}
            />
          </div>
          <p className="text-[11px] text-slate-500 md:col-span-2 lg:col-span-4">
            Outside the campaign dates referrals aren&apos;t counted (leave blank for none).
            Duplicate people (same email) are never counted twice.
          </p>
        </CardContent>
      </Card>

      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Rank rewards
            </CardTitle>
            <CardDescription>
              Bonus XP for the top referrers. Shown to students; paid when you press &ldquo;Pay
              rewards&rdquo; for the leaderboard period selected above ({periodLabel}).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                patchReferralControl({
                  rankRewards: [
                    ...control.rankRewards,
                    {
                      id: `rr-${Date.now()}`,
                      rank: Math.max(0, ...control.rankRewards.map((r) => r.rank)) + 1,
                      label: "Reward",
                      xp: 100,
                    },
                  ],
                })
              }
            >
              <Plus className="size-3.5" /> Add rank
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => setConfirmAward(true)}
              disabled={board.length === 0}
            >
              <Trophy className="size-3.5" /> Pay rewards
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3">
          {sortedRewards.length === 0 && (
            <p className="text-sm text-slate-500">No rank rewards configured.</p>
          )}
          {sortedRewards.map((r) => (
            <div key={r.id} className="grid items-end gap-3 sm:grid-cols-[90px_1fr_140px_auto]">
              <NumberField
                label="Rank"
                value={r.rank}
                onCommit={(n) => updateReward(r.id, { rank: Math.max(1, n) })}
              />
              <div className="grid gap-1.5">
                <Label>Label</Label>
                <Input
                  defaultValue={r.label}
                  onBlur={(e) =>
                    e.target.value !== r.label && updateReward(r.id, { label: e.target.value })
                  }
                />
              </div>
              <NumberField
                label="XP"
                value={r.xp}
                onCommit={(n) => updateReward(r.id, { xp: n })}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove rank reward"
                onClick={() =>
                  patchReferralControl({
                    rankRewards: control.rankRewards.filter((x) => x.id !== r.id),
                  })
                }
              >
                <Trash2 className="size-4 text-rose-500" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Choose who can refer
            </CardTitle>
            <CardDescription>
              Switch referrals on or off per student (
              {control.mode === "selected" ? "selected-only mode" : "everyone mode — off = blocked"}
              ).
            </CardDescription>
          </div>
          <Input
            placeholder="Search students…"
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="h-9 w-56"
          />
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="min-w-[560px]">
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>University</TableHead>
                <TableHead>Counted / total</TableHead>
                <TableHead>Counting</TableHead>
                <TableHead className="text-right">Can refer</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStudents.slice(0, 50).map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium">{u.name}</p>
                    <p className="text-[11px] text-slate-500">{u.email}</p>
                  </TableCell>
                  <TableCell className="text-sm">{u.university}</TableCell>
                  <TableCell>
                    {ledger.filter((e) => e.referrerId === u.id && e.counted).length}
                    <span className="text-slate-400">
                      /{ledger.filter((e) => e.referrerId === u.id).length}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={!control.stoppedCountUserIds.includes(u.id)}
                      onCheckedChange={(v) => setUserCountingStopped(u.id, !v)}
                      aria-label={`Count referrals for ${u.name}`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={canUserRefer(u.id, control)}
                      disabled={!control.enabled}
                      onCheckedChange={(v) => setUserReferralAccess(u.id, v)}
                      aria-label={`Allow ${u.name} to refer`}
                    />
                  </TableCell>
                </TableRow>
              ))}
              {filteredStudents.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-sm text-slate-500">
                    No students match.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white">
                  Referral activity
                </CardTitle>
                <CardDescription>
                  Every referral, counted or not. Stop counting one or open its details.
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={exportLedgerCsv}
                disabled={ledger.length === 0}
              >
                <Download className="size-3.5" /> CSV
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <AdminSegmentedControl
                value={activityFilter}
                onChange={setActivityFilter}
                size="xs"
                options={[
                  { key: "all", label: `All ${ledger.length}` },
                  { key: "counted", label: "Counted" },
                  { key: "uncounted", label: `Not counted ${uncountedCount}` },
                ]}
              />
              <Input
                placeholder="Search name, email, university…"
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
                className="h-8 w-56 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="max-h-[420px] space-y-2 overflow-y-auto">
            {filteredLedger.length === 0 ? (
              <AdminEmptyState
                icon={Share2}
                title={ledger.length === 0 ? "No referrals yet" : "Nothing matches"}
                description="They appear here the moment a friend signs up with a code."
              />
            ) : (
              filteredLedger.slice(0, 100).map((e) => (
                <div
                  key={e.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border p-3",
                    e.counted ? "border-border" : "border-amber-500/30 bg-amber-500/5",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {e.referrerName} <span className="font-normal text-slate-500">invited</span>{" "}
                      {e.referredName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {e.university} · {fmtDate(e.ts)} ·{" "}
                      {e.counted ? `+${e.xp} XP` : (e.reason ?? "Not counted")}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="View details"
                    onClick={() => {
                      setDetail(e);
                      setNoteDraft(notes[e.id] ?? "");
                    }}
                  >
                    <Eye className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={e.counted ? "Stop counting" : "Resume counting"}
                    title={e.counted ? "Stop counting this referral" : "Count this referral"}
                    onClick={() => void toggleCounted(e)}
                  >
                    {e.counted ? (
                      <PauseCircle className="size-4 text-amber-500" />
                    ) : (
                      <PlayCircle className="size-4 text-emerald-500" />
                    )}
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Bonus history
            </CardTitle>
            <CardDescription>Rank rewards and manual bonuses you have granted.</CardDescription>
          </CardHeader>
          <CardContent className="max-h-[360px] space-y-2 overflow-y-auto">
            {awards.length === 0 ? (
              <AdminEmptyState
                icon={Gift}
                title="No bonuses granted"
                description="Use Reward on the leaderboard or Pay rewards."
              />
            ) : (
              awards.slice(0, 100).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{a.userName}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {a.reason} · {fmtDate(a.ts)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "font-mono text-sm font-bold",
                      a.xp >= 0 ? "text-emerald-600" : "text-rose-600",
                    )}
                  >
                    {a.xp >= 0 ? "+" : ""}
                    {a.xp} XP
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <MilestoneTiersCard />

      <Dialog open={!!liveDetail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Referral details</DialogTitle>
            <DialogDescription>
              {liveDetail?.counted ? "Counted" : "Not counted"} ·{" "}
              {liveDetail && fmtDate(liveDetail.ts)}
            </DialogDescription>
          </DialogHeader>
          {liveDetail && (
            <div className="grid gap-2 text-sm">
              {(
                [
                  ["Referrer", liveDetail.referrerName],
                  ["New student", liveDetail.referredName],
                  ["Email", liveDetail.referredEmail ?? "—"],
                  ["University", liveDetail.university],
                  ["Signed up", new Date(liveDetail.ts).toLocaleString()],
                  ["XP credited", `${liveDetail.xp} XP`],
                  ["Status", liveDetail.counted ? "Counted" : (liveDetail.reason ?? "Not counted")],
                ] as const
              ).map(([k, v]) => (
                <div
                  key={k}
                  className="flex justify-between gap-4 border-b border-border/60 pb-1.5"
                >
                  <span className="text-slate-500">{k}</span>
                  <span className="text-right font-medium">{v}</span>
                </div>
              ))}
              <div className="grid gap-1.5 pt-1">
                <Label>Admin note (private)</Label>
                <Input
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="e.g. verified by phone"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetail(null)}>
              Close
            </Button>
            <Button
              onClick={() => {
                if (liveDetail) {
                  const next = { ...notes, [liveDetail.id]: noteDraft.trim() };
                  localStorage.setItem(NOTES_KEY, JSON.stringify(next));
                  setNotes(next);
                }
                toast.success("Note saved");
                setDetail(null);
              }}
            >
              Save note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!grantTarget} onOpenChange={(o) => !o && setGrantTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reward {grantTarget?.name}</DialogTitle>
            <DialogDescription>
              Adds bonus XP to their referral earnings. Use a negative number to deduct.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label>XP amount</Label>
              <Input type="number" value={grantXp} onChange={(e) => setGrantXp(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label>Reason</Label>
              <Input value={grantReason} onChange={(e) => setGrantReason(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrantTarget(null)}>
              Cancel
            </Button>
            <Button onClick={() => void submitGrant()}>Apply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmAward} onOpenChange={setConfirmAward}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay rank rewards?</DialogTitle>
            <DialogDescription>
              Pays the configured XP to the current top referrers for the selected period. Each
              payout appears in Bonus history, where you can deduct it with a negative Reward.
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 text-sm">
            {sortedRewards.map((r) => {
              const w = board.find((b) => b.rank === r.rank);
              return (
                <li key={r.id} className="flex justify-between">
                  <span>
                    #{r.rank} {w?.name ?? "— nobody yet"}
                  </span>
                  <span className="font-mono">{w ? `+${r.xp} XP` : "—"}</span>
                </li>
              );
            })}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmAward(false)}>
              Cancel
            </Button>
            <Button onClick={() => void awardRankRewards()}>Pay rewards</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MilestoneTiersCard() {
  const { tiers, addTier, updateTier, removeTier, resetToDefaults } = useReferralTiers();

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle className="font-serif text-brand-navy flex items-center gap-2">
              <Trophy className="size-5 text-brand-gold" />
              Milestone tiers
            </CardTitle>
            <CardDescription>
              Bonus XP unlocked when referrers hit invite targets — shown on the student referral
              panel
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={resetToDefaults}>
            <RotateCcw className="size-3.5" />
            Reset to defaults
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {tiers.map((tier) => (
          <TierRow
            key={tier.id}
            tier={tier}
            onUpdate={(patch) => updateTier(tier.id, patch)}
            onRemove={() => removeTier(tier.id)}
          />
        ))}
        <Button variant="outline" className="gap-2" onClick={addTier}>
          <Plus className="size-4" />
          Add milestone
        </Button>
      </CardContent>
    </Card>
  );
}

function TierRow({
  tier,
  onUpdate,
  onRemove,
}: {
  tier: ReferralTierConfig;
  onUpdate: (patch: Partial<Omit<ReferralTierConfig, "id">>) => void;
  onRemove: () => void;
}) {
  // Numeric fields are edited as local drafts and only committed (and thus
  // only re-sorted by count) on blur/Enter — committing on every keystroke
  // made the field snap back to 1/0 whenever it was cleared mid-edit, and
  // reordering the list while the admin was still typing was disorienting.
  const [countDraft, setCountDraft] = useState(String(tier.count));
  const [xpDraft, setXpDraft] = useState(String(tier.xpBonus));

  useEffect(() => setCountDraft(String(tier.count)), [tier.count]);
  useEffect(() => setXpDraft(String(tier.xpBonus)), [tier.xpBonus]);

  const commitCount = () => {
    const n = parseInt(countDraft, 10);
    if (Number.isFinite(n) && n >= 1) onUpdate({ count: n });
    else setCountDraft(String(tier.count));
  };

  const commitXp = () => {
    const n = parseInt(xpDraft, 10);
    if (Number.isFinite(n) && n >= 0) onUpdate({ xpBonus: n });
    else setXpDraft(String(tier.xpBonus));
  };

  const blurOnEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 p-3">
      <div className="grid gap-1.5">
        <Label htmlFor={`tier-count-${tier.id}`} className="text-[11px] text-muted-foreground">
          Referrals needed
        </Label>
        <Input
          id={`tier-count-${tier.id}`}
          type="number"
          min={1}
          value={countDraft}
          onChange={(e) => setCountDraft(e.target.value)}
          onBlur={commitCount}
          onKeyDown={blurOnEnter}
          className="w-28"
        />
      </div>
      <div className="grid min-w-[10rem] flex-1 gap-1.5">
        <Label htmlFor={`tier-reward-${tier.id}`} className="text-[11px] text-muted-foreground">
          Reward label
        </Label>
        <Input
          id={`tier-reward-${tier.id}`}
          value={tier.reward}
          onChange={(e) => onUpdate({ reward: e.target.value })}
          placeholder="e.g. Campus champion bonus"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`tier-xp-${tier.id}`} className="text-[11px] text-muted-foreground">
          XP bonus
        </Label>
        <Input
          id={`tier-xp-${tier.id}`}
          type="number"
          min={0}
          value={xpDraft}
          onChange={(e) => setXpDraft(e.target.value)}
          onBlur={commitXp}
          onKeyDown={blurOnEnter}
          className="w-28"
        />
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="mt-5 shrink-0 text-destructive hover:bg-destructive/10"
        onClick={onRemove}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
