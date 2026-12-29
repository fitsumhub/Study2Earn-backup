/**
 * Sub-panels for Admin Leaderboard Management:
 * - StudentInvestigationDrawer (XP breakdown, anti-cheat withheld exams, duplicate siblings, adjust XP, direct message)
 * - LeaderboardSnapshotsTab (freeze season snapshot, restore config, delete snapshot, prize fulfillment, campus broadcast)
 * - LeaderboardAuditTab (paginated audit_logs viewer for `leaderboard.*` actions)
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Eye,
  EyeOff,
  FlaskConical,
  History,
  Mail,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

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
import { Textarea } from "@/components/ui/textarea";
import { adminMessageStudentFn } from "@/lib/api/admin-stats.functions";
import { sendBroadcastFn } from "@/lib/api/broadcasts.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  adminAwardSnapshotBonusFn,
  adminCreateLeaderboardSnapshotFn,
  adminDeleteLeaderboardSnapshotFn,
  adminLeaderboardAuditFn,
  adminLeaderboardStudentDetailFn,
  adminListLeaderboardSnapshotsFn,
  adminRestoreSnapshotConfigFn,
  adminUpdatePrizeAwardFn,
} from "@/lib/api/leaderboard.functions";
import { adminAdjustXpFn } from "@/lib/api/money.functions";
import type {
  LeaderboardPrizeAward,
  LeaderboardUniversityStat,
  PrizeAwardStatus,
} from "@/lib/leaderboard-config";
import type { LeaderboardCadence } from "@/lib/leaderboard-period";
import { formatStudyTime } from "@/lib/leaderboard-store";
import { newRequestKey } from "@/lib/request-key";
import { cn } from "@/lib/utils";

export function StudentInvestigationDrawer({
  userId,
  period,
  onClose,
  onToggleUser,
  onInvalidate,
}: {
  userId: string | null;
  period: LeaderboardCadence;
  onClose: () => void;
  onToggleUser: (
    userId: string,
    userName: string,
    action: "exclude" | "include" | "mark_test" | "unmark_test",
  ) => Promise<void>;
  onInvalidate: () => Promise<void>;
}) {
  const [xpDelta, setXpDelta] = useState("");
  const [xpReason, setXpReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  const [msgText, setMsgText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["admin", "leaderboard-student", userId, period],
    queryFn: () => unwrap(adminLeaderboardStudentDetailFn({ data: { userId: userId!, period } })),
    enabled: !!userId,
  });
  const detail = detailQuery.data;

  const handleAdjustXp = async () => {
    if (!detail) return;
    const delta = Math.round(Number(xpDelta));
    if (!Number.isInteger(delta) || delta === 0) {
      toast.error("Enter a non-zero whole number of XP (e.g. 100 or -50).");
      return;
    }
    if (xpReason.trim().length < 3) {
      toast.error("Enter a short reason (at least 3 characters).");
      return;
    }
    setAdjusting(true);
    try {
      await unwrap(
        adminAdjustXpFn({
          data: {
            userId: detail.user.id,
            delta,
            reason: xpReason.trim(),
            key: newRequestKey(),
          },
        }),
      );
      setXpDelta("");
      setXpReason("");
      await Promise.all([detailQuery.refetch(), onInvalidate()]);
      toast.success(`Adjusted ${detail.user.name}'s XP by ${delta > 0 ? `+${delta}` : delta}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not adjust XP."));
    } finally {
      setAdjusting(false);
    }
  };

  const handleSendMessage = async () => {
    if (!detail) return;
    const body = msgText.trim();
    if (!body) return;
    setSendingMsg(true);
    try {
      await unwrap(adminMessageStudentFn({ data: { userId: detail.user.id, message: body } }));
      setMsgText("");
      toast.success(`Notification sent to ${detail.user.name}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not send message."));
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <Sheet open={!!userId} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto space-y-5">
        <SheetHeader>
          <SheetTitle className="font-serif">
            {detail ? detail.user.name : "Student Investigation"}
          </SheetTitle>
          <SheetDescription>
            {detail
              ? `${detail.user.email} · ${detail.user.university || "University not set"}`
              : "Loading live XP ledger and anti-cheat signals…"}
          </SheetDescription>
        </SheetHeader>

        {detailQuery.isPending && (
          <p className="py-10 text-center text-xs text-muted-foreground">Loading details…</p>
        )}
        {detailQuery.isError && (
          <p className="py-10 text-center text-xs text-rose-600">
            Could not load student investigation details.
          </p>
        )}

        {detail && (
          <div className="space-y-5 pb-6">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline" className="font-mono text-[10px]">
                {detail.rank !== null ? `Rank #${detail.rank} (${period})` : "Unranked"}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {detail.user.role}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {detail.user.status}
              </Badge>
              {detail.user.isTest && (
                <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[10px]">
                  Test Account
                </Badge>
              )}
              {detail.user.isExcluded && (
                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 text-[10px]">
                  Hidden
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl border p-2.5">
                <p className="text-[10px] text-muted-foreground">Period XP</p>
                <p className="font-mono font-bold text-sm">{detail.periodXp.toLocaleString()}</p>
              </div>
              <div className="rounded-xl border p-2.5">
                <p className="text-[10px] text-muted-foreground">Reading</p>
                <p className="font-mono font-bold text-sm">
                  {formatStudyTime(detail.periodSeconds)}
                </p>
              </div>
              <div className="rounded-xl border p-2.5">
                <p className="text-[10px] text-muted-foreground">Balance</p>
                <p className="font-mono font-bold text-sm">{detail.balance.toLocaleString()}</p>
              </div>
              <div className="rounded-xl border p-2.5">
                <p className="text-[10px] text-muted-foreground">Withdrawable</p>
                <p className="font-mono font-bold text-sm">
                  {detail.withdrawableBalance.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={async () => {
                  await onToggleUser(
                    detail.user.id,
                    detail.user.name,
                    detail.user.isExcluded ? "include" : "exclude",
                  );
                  await detailQuery.refetch();
                }}
              >
                {detail.user.isExcluded ? (
                  <>
                    <Eye className="size-3.5" />
                    Restore to Board
                  </>
                ) : (
                  <>
                    <EyeOff className="size-3.5" />
                    Hide from Board
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={async () => {
                  await onToggleUser(
                    detail.user.id,
                    detail.user.name,
                    detail.user.isTest ? "unmark_test" : "mark_test",
                  );
                  await detailQuery.refetch();
                }}
              >
                <FlaskConical className="size-3.5" />
                {detail.user.isTest ? "Unmark Test" : "Mark Test"}
              </Button>
            </div>

            {detail.duplicateAccounts.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  <Users className="size-3.5" />
                  Possible Duplicate Accounts ({detail.duplicateAccounts.length})
                </div>
                {detail.duplicateAccounts.map((d) => (
                  <div key={d.id} className="text-[11px] flex justify-between gap-2">
                    <span className="truncate">
                      {d.name} · {d.email}
                    </span>
                    <span className="text-muted-foreground shrink-0">
                      {d.university || "No uni"} ({d.status})
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-semibold flex items-center gap-1.5">
                <ShieldAlert className="size-3.5 text-rose-500" />
                Anti-Cheat Signals (Withheld Exams: {detail.withheldExams.length})
              </h4>
              {detail.withheldExams.length === 0 ? (
                <p className="text-xs text-muted-foreground rounded-lg border p-2.5">
                  No withheld exams recorded.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {detail.withheldExams.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-1.5 text-[11px]"
                    >
                      <span className="truncate">
                        {w.courseId} · {w.chapterId} ({w.score}%)
                      </span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {w.reason}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-amber-500" />
                Lifetime XP Breakdown by Source
              </h4>
              {detail.reasons.length === 0 ? (
                <p className="text-xs text-muted-foreground">No XP ledger rows yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Source</TableHead>
                      <TableHead className="text-right">Events</TableHead>
                      <TableHead className="text-right">Net XP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.reasons.map((r) => (
                      <TableRow key={r.reason}>
                        <TableCell className="text-xs py-1.5">
                          {r.label}{" "}
                          <span className="text-[10px] text-muted-foreground">
                            ({r.counted ? "counted" : "excluded"})
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs py-1.5">
                          {r.events}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-mono text-xs py-1.5 font-semibold",
                            r.netXp < 0 && "text-rose-600",
                          )}
                        >
                          {r.netXp > 0 ? "+" : ""}
                          {r.netXp.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>

            <div className="rounded-xl border p-3.5 space-y-2.5">
              <h4 className="text-xs font-semibold flex items-center gap-1.5">
                <Coins className="size-3.5 text-emerald-500" />
                Quick Adjust XP (Non-withdrawable by default)
              </h4>
              <div className="grid grid-cols-3 gap-2">
                <Input
                  type="number"
                  placeholder="+100 / -50"
                  value={xpDelta}
                  onChange={(e) => setXpDelta(e.target.value)}
                  className="text-xs h-8"
                />
                <Input
                  placeholder="Reason (required)"
                  value={xpReason}
                  onChange={(e) => setXpReason(e.target.value)}
                  className="col-span-2 text-xs h-8"
                />
              </div>
              <Button
                size="sm"
                className="h-8 text-xs"
                disabled={adjusting}
                onClick={() => void handleAdjustXp()}
              >
                {adjusting ? "Applying…" : "Apply Audited Adjustment"}
              </Button>
            </div>

            <div className="rounded-xl border p-3.5 space-y-2.5">
              <h4 className="text-xs font-semibold flex items-center gap-1.5">
                <Mail className="size-3.5 text-sky-500" />
                Send Direct In-App Notification
              </h4>
              <Textarea
                rows={2}
                placeholder="Write a message to this student's notification bell…"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                className="text-xs"
              />
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                disabled={sendingMsg || !msgText.trim()}
                onClick={() => void handleSendMessage()}
              >
                <Mail className="size-3.5" />
                {sendingMsg ? "Sending…" : "Send Notification"}
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

const AWARD_STATUS_STYLES: Record<PrizeAwardStatus, string> = {
  pending: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  contacted: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  fulfilled: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  forfeited: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
};

function AwardRow({
  award,
  onSave,
  onGrantBonus,
}: {
  award: LeaderboardPrizeAward;
  onSave: (
    awardId: string,
    status: PrizeAwardStatus,
    reference: string,
    notes: string,
  ) => Promise<void>;
  onGrantBonus: (awardId: string, amount: number) => Promise<void>;
}) {
  const [status, setStatus] = useState<PrizeAwardStatus>(award.status);
  const [reference, setReference] = useState(award.reference);
  const [notes, setNotes] = useState(award.notes);
  const [bonusInput, setBonusInput] = useState("100");
  const [saving, setSaving] = useState(false);
  const [granting, setGranting] = useState(false);

  const changed = status !== award.status || reference !== award.reference || notes !== award.notes;

  return (
    <TableRow>
      <TableCell className="font-mono text-xs font-bold">#{award.rank}</TableCell>
      <TableCell className="text-xs">
        <div className="font-semibold">{award.userName}</div>
        <div className="text-[10px] text-muted-foreground">
          {award.university || "University not set"} · {award.xp.toLocaleString()} XP
        </div>
      </TableCell>
      <TableCell className="text-xs">
        <div className="font-medium">{award.prizeTitle}</div>
        <div className="text-[10px] font-mono text-muted-foreground">{award.prizeLabel}</div>
      </TableCell>
      <TableCell>
        <Select value={status} onValueChange={(v) => setStatus(v as PrizeAwardStatus)}>
          <SelectTrigger className={cn("h-7 w-28 text-[11px]", AWARD_STATUS_STYLES[status])}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="contacted">Contacted</SelectItem>
            <SelectItem value="fulfilled">Fulfilled</SelectItem>
            <SelectItem value="forfeited">Forfeited</SelectItem>
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell>
        {award.xpBonusGrantedAt ? (
          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-mono text-[10px]">
            +{award.xpBonus} XP sent
          </Badge>
        ) : award.userId ? (
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={1}
              value={bonusInput}
              onChange={(e) => setBonusInput(e.target.value)}
              className="h-7 w-16 text-[11px] font-mono"
            />
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-[10px]"
              disabled={granting}
              onClick={async () => {
                const amount = Math.round(Number(bonusInput));
                if (!Number.isInteger(amount) || amount < 1) return;
                setGranting(true);
                try {
                  await onGrantBonus(award.id, amount);
                } finally {
                  setGranting(false);
                }
              }}
            >
              {granting ? "…" : "Grant"}
            </Button>
          </div>
        ) : (
          <span className="text-[10px] text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <Input
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="Receipt / Ref"
          className="h-7 w-24 text-[11px]"
        />
      </TableCell>
      <TableCell>
        <Input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes"
          className="h-7 min-w-[100px] text-[11px]"
        />
      </TableCell>
      <TableCell className="text-right">
        <Button
          size="sm"
          className="h-7 px-2.5 text-[11px]"
          disabled={!changed || saving}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave(award.id, status, reference, notes);
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "…" : "Save"}
        </Button>
      </TableCell>
    </TableRow>
  );
}

export function LeaderboardSnapshotsTab({
  period,
  topUniversity,
  onConfigRestored,
}: {
  period: LeaderboardCadence;
  topUniversity: LeaderboardUniversityStat | null;
  onConfigRestored: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState(
    `${period.charAt(0).toUpperCase() + period.slice(1)} · ${new Date().toISOString().slice(0, 10)}`,
  );
  const [topN, setTopN] = useState("10");
  const [creating, setCreating] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);

  const snapsQuery = useQuery({
    queryKey: ["admin", "leaderboard-snapshots"],
    queryFn: () => unwrap(adminListLeaderboardSnapshotsFn()),
  });

  const handleFreeze = async () => {
    const clean = label.trim();
    if (clean.length < 2) {
      toast.error("Enter a snapshot label (at least 2 characters).");
      return;
    }
    setCreating(true);
    try {
      const snap = await unwrap(
        adminCreateLeaderboardSnapshotFn({
          data: {
            period,
            label: clean,
            topN: Math.max(3, Math.min(50, Math.round(Number(topN) || 10))),
          },
        }),
      );
      await Promise.all([
        snapsQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["platform", "leaderboard-hall-of-fame"] }),
      ]);
      toast.success(`Frozen "${snap.label}" with ${snap.awards.length} prize award record(s).`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not freeze snapshot."));
    } finally {
      setCreating(false);
    }
  };

  const handleAwardSave = async (
    awardId: string,
    status: PrizeAwardStatus,
    reference: string,
    notes: string,
  ) => {
    try {
      await unwrap(adminUpdatePrizeAwardFn({ data: { awardId, status, reference, notes } }));
      await snapsQuery.refetch();
      toast.success("Prize award updated.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not update prize award."));
    }
  };

  const handleGrantBonus = async (awardId: string, amount: number) => {
    try {
      const res = await unwrap(adminAwardSnapshotBonusFn({ data: { awardId, amount } }));
      await snapsQuery.refetch();
      toast.success(
        res.alreadyGranted
          ? "Bonus XP was already granted for this award."
          : `Granted +${res.xpBonus} non-withdrawable bonus XP!`,
      );
    } catch (err) {
      toast.error(errorMessage(err, "Could not grant bonus XP."));
    }
  };

  const handleNotifyTopScholars = async (snap: {
    label: string;
    period: LeaderboardCadence;
    topStudents: { id: string; rank: number }[];
  }) => {
    const ids = snap.topStudents.map((s) => s.id).filter(Boolean);
    if (ids.length === 0) return;
    setBroadcasting(true);
    try {
      await unwrap(
        sendBroadcastFn({
          data: {
            title: `Congratulations — Top Scholars of ${snap.label}!`,
            body: `You placed in the official Top ${ids.length} of the Study2Earn ${snap.period} leaderboard (${snap.label}). Your achievement is now immortalized in the Hall of Fame!`,
            link: "/leaderboard",
            category: "reward",
            audience: "user_ids",
            targetUserIds: ids,
          },
        }),
      );
      toast.success(`Congratulation broadcast sent to ${ids.length} top scholar(s).`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not broadcast to top scholars."));
    } finally {
      setBroadcasting(false);
    }
  };

  const handleRestoreConfig = async (snapshotId: string, snapLabel: string) => {
    try {
      await unwrap(adminRestoreSnapshotConfigFn({ data: { snapshotId } }));
      await onConfigRestored();
      toast.success(`Restored leaderboard settings from "${snapLabel}".`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not restore config."));
    }
  };

  const handleDeleteSnapshot = async (snapshotId: string, snapLabel: string) => {
    try {
      await unwrap(adminDeleteLeaderboardSnapshotFn({ data: { snapshotId } }));
      await Promise.all([
        snapsQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["platform", "leaderboard-hall-of-fame"] }),
      ]);
      toast.success(`Deleted snapshot "${snapLabel}".`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete snapshot."));
    }
  };

  const handleNotifyTopUniversity = async () => {
    if (!topUniversity) return;
    setBroadcasting(true);
    try {
      await unwrap(
        sendBroadcastFn({
          data: {
            title: `${topUniversity.name} leads the Study2Earn ${period} leaderboard!`,
            body: `Congratulations to ${topUniversity.name} (${topUniversity.totalXp.toLocaleString()} XP across ${topUniversity.students} ranked scholars, led by ${topUniversity.topStudent}). Keep studying to defend #1!`,
            link: "/leaderboard",
            category: "announcement",
            audience: "university",
            targetValue: topUniversity.name,
          },
        }),
      );
      toast.success(`Broadcast sent to ${topUniversity.name}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not send university broadcast."));
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="admin-3d-card rounded-2xl">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="font-serif text-base flex items-center gap-2">
                <Archive className="size-4 text-amber-500" />
                Freeze Season Snapshot & Winner Archive
              </CardTitle>
              <CardDescription>
                Permanently record the current {period} standings, universities, exact scoring
                rules, and auto-matched prize award rows in Postgres.
              </CardDescription>
            </div>
            {topUniversity && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={broadcasting}
                onClick={() => void handleNotifyTopUniversity()}
              >
                <Radio className="size-3.5" />
                {broadcasting
                  ? "Sending…"
                  : `Congratulate ${topUniversity.name.replace(" University", "")}`}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5 flex-1 min-w-[220px]">
            <Label htmlFor="snap-label">Snapshot Label</Label>
            <Input
              id="snap-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Week 52 Finals Sprint"
            />
          </div>
          <div className="grid gap-1.5 w-28">
            <Label htmlFor="snap-topn">Top N Winners</Label>
            <Input
              id="snap-topn"
              type="number"
              min={3}
              max={50}
              value={topN}
              onChange={(e) => setTopN(e.target.value)}
            />
          </div>
          <Button disabled={creating} onClick={() => void handleFreeze()} className="gap-1.5">
            <Trophy className="size-4" />
            {creating ? "Freezing…" : `Freeze ${period} Snapshot`}
          </Button>
        </CardContent>
      </Card>

      {snapsQuery.isPending ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Loading archived seasons…</p>
      ) : (snapsQuery.data ?? []).length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="py-12 text-center text-xs text-muted-foreground">
            No frozen season snapshots yet. Freeze the current standings above to populate the
            public Hall of Fame and prize fulfillment tracker.
          </CardContent>
        </Card>
      ) : (
        (snapsQuery.data ?? []).map((snap) => (
          <Card key={snap.id} className="admin-3d-card rounded-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-serif text-base flex items-center gap-2">
                    <span>{snap.label}</span>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {snap.period}
                    </Badge>
                  </CardTitle>
                  <CardDescription>
                    {snap.totalRanked} ranked scholars · frozen{" "}
                    {new Date(snap.createdAt).toLocaleString()}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] gap-1"
                    disabled={broadcasting || snap.topStudents.length === 0}
                    onClick={() => void handleNotifyTopScholars(snap)}
                  >
                    <Radio className="size-3" />
                    Notify Top {snap.topStudents.length}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] gap-1"
                    onClick={() => void handleRestoreConfig(snap.id, snap.label)}
                  >
                    <RotateCcw className="size-3" />
                    Restore Rules
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-destructive hover:bg-destructive/10"
                    onClick={() => void handleDeleteSnapshot(snap.id, snap.label)}
                    title="Delete snapshot"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {snap.awards.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rank</TableHead>
                        <TableHead>Winner</TableHead>
                        <TableHead>Prize</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Bonus XP</TableHead>
                        <TableHead>Ref</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {snap.awards.map((award) => (
                        <AwardRow
                          key={award.id}
                          award={award}
                          onSave={handleAwardSave}
                          onGrantBonus={handleGrantBonus}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Top 3 saved:{" "}
                  {snap.topStudents
                    .slice(0, 3)
                    .map((s) => `#${s.rank} ${s.name} (${s.xp} XP)`)
                    .join(" · ")}
                </p>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

export function LeaderboardAuditTab() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState<
    "all" | "config" | "user" | "bulk" | "snapshot" | "prize"
  >("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const auditQuery = useQuery({
    queryKey: ["admin", "leaderboard-audit", page, actionFilter],
    queryFn: () =>
      unwrap(adminLeaderboardAuditFn({ data: { page, pageSize: 20, action: actionFilter } })),
  });
  const data = auditQuery.data;

  return (
    <Card className="admin-3d-card rounded-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-base flex items-center gap-2">
              <History className="size-4 text-sky-500" />
              Leaderboard Audit & Change History
            </CardTitle>
            <CardDescription>
              Append-only Postgres trail of every setting edit, exclusion, bulk action, snapshot,
              and prize fulfillment update.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={actionFilter}
              onValueChange={(v) => {
                setActionFilter(v as typeof actionFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                <SelectItem value="config">Config Changes</SelectItem>
                <SelectItem value="user">User Visibility</SelectItem>
                <SelectItem value="bulk">Bulk Actions</SelectItem>
                <SelectItem value="snapshot">Snapshots</SelectItem>
                <SelectItem value="prize">Prize Awards</SelectItem>
              </SelectContent>
            </Select>
            <Badge variant="outline" className="font-mono text-[11px]">
              {data?.total ?? 0} entries
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {auditQuery.isPending ? (
          <p className="py-10 text-center text-xs text-muted-foreground">Loading audit log…</p>
        ) : (data?.items.length ?? 0) === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            No leaderboard audit events recorded yet.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Summary</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((item) => {
                    const open = expandedId === item.id;
                    return (
                      <>
                        <TableRow key={item.id}>
                          <TableCell className="text-[11px] font-mono whitespace-nowrap">
                            {new Date(item.createdAt).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs max-w-[180px] truncate">
                            {item.actorLabel}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {item.action.replace("leaderboard.", "")}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">{item.summary}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setExpandedId(open ? null : item.id)}
                            >
                              {open ? (
                                <ChevronUp className="size-3.5" />
                              ) : (
                                <ChevronDown className="size-3.5" />
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                        {open && (
                          <TableRow key={`${item.id}-meta`}>
                            <TableCell colSpan={5} className="bg-muted/30">
                              <pre className="text-[10px] font-mono overflow-x-auto whitespace-pre-wrap">
                                {item.metadataJson}
                              </pre>
                            </TableCell>
                          </TableRow>
                        )}
                      </>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {data && data.pageCount > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs">
                <span className="text-muted-foreground">
                  Page {data.page} of {data.pageCount}
                </span>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft className="size-3.5" />
                    Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= data.pageCount}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function AnomalySeverityBadge({ severity }: { severity: "high" | "medium" | "low" }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[10px] uppercase",
        severity === "high" && "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
        severity === "medium" &&
          "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
        severity === "low" && "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
      )}
    >
      <AlertTriangle className="size-2.5 mr-1" />
      {severity}
    </Badge>
  );
}
