import {
  Check,
  Clock,
  ExternalLink,
  Eye,
  FileImage,
  Images,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { ExamViewer } from "@/components/past-exams/exam-viewer";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { usePastExamControl, usePastExams } from "@/hooks/use-past-exams";
import { resolveMediaUrl } from "@/lib/media-store";
import {
  patchPastExamControl,
  removePastExam,
  setPastExamStatus,
  type PastExam,
  type PastExamStatus,
} from "@/lib/past-exam-store";
import { cn } from "@/lib/utils";

const STATUS_CLS: Record<PastExamStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  published: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejected: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
};

type SortKey = "newest" | "views" | "course";

export function PastExamsSection() {
  const { exams } = usePastExams();
  const { control } = usePastExamControl();
  const [filter, setFilter] = useState<"all" | PastExamStatus>("pending");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [viewing, setViewing] = useState<PastExam | null>(null);
  const [rejecting, setRejecting] = useState<PastExam | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PastExam | null>(null);
  const [reason, setReason] = useState("");

  const counts = useMemo(
    () => ({
      pending: exams.filter((e) => e.status === "pending").length,
      published: exams.filter((e) => e.status === "published").length,
      rejected: exams.filter((e) => e.status === "rejected").length,
      all: exams.length,
    }),
    [exams],
  );

  const pending = counts.pending;
  const totalPages = exams.reduce((n, e) => n + e.pages.length, 0);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = exams.filter((e) => {
      if (filter !== "all" && e.status !== filter) return false;
      if (!q) return true;
      return (
        e.course.toLowerCase().includes(q) ||
        e.university.toLowerCase().includes(q) ||
        (e.department ?? "").toLowerCase().includes(q) ||
        e.authorName.toLowerCase().includes(q) ||
        String(e.year).includes(q) ||
        e.examType.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "views") return b.views - a.views;
      if (sortBy === "course") return a.course.localeCompare(b.course);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [exams, filter, search, sortBy]);

  const blockedAuthors = useMemo(
    () =>
      control.blockedUserIds.map((id) => {
        const match = exams.find((e) => e.authorId === id);
        return { id, name: match?.authorName ?? id };
      }),
    [control.blockedUserIds, exams],
  );

  const approveAll = () => {
    exams
      .filter((e) => e.status === "pending")
      .forEach((e) => setPastExamStatus(e.id, "published"));
    toast.success(`${pending} paper${pending === 1 ? "" : "s"} approved`);
  };

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Blog Past Papers Vault"
        eyebrowIcon={FileImage}
        title="Past Papers Moderation & Policy"
        description="Configure student upload limits, auto-approval mode, and verify past papers before they publish into /blog?tab=papers."
        badges={
          <>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                control.submissionsEnabled
                  ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-200"
                  : "border-rose-400/30 bg-rose-400/15 text-rose-200",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  control.submissionsEnabled ? "bg-emerald-400" : "bg-rose-400",
                )}
              />
              {control.submissionsEnabled ? "Uploads Enabled" : "Uploads Paused"}
            </span>
            {pending > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                <span className="size-1.5 rounded-full bg-amber-400 animate-pulse" />
                {pending} Awaiting Review
              </span>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              asChild
            >
              <a href="/past-exams/submit" target="_blank" rel="noopener noreferrer">
                <Images className="size-3.5" />
                Upload PDF / Photos
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              asChild
            >
              <a href="/blog?tab=papers" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" />
                View in Blog
              </a>
            </Button>
            {pending > 0 && (
              <Button
                size="sm"
                className="admin-3d-btn h-9 gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white font-semibold cursor-pointer"
                onClick={approveAll}
              >
                <Check className="size-4" />
                Approve All ({pending})
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="Awaiting review"
          value={pending}
          sub="Student uploads"
          icon={Clock}
          accent="amber"
          pulseDot={pending > 0}
        />
        <AdminKpiCard
          label="Published"
          value={counts.published}
          sub="Live on /blog?tab=papers"
          icon={FileImage}
          accent="emerald"
        />
        <AdminKpiCard
          label="Rejected"
          value={counts.rejected}
          sub="Sent back with feedback"
          icon={X}
          accent="rose"
        />
        <AdminKpiCard
          label="Page photos"
          value={totalPages}
          sub="Across all uploads"
          icon={Images}
          accent="blue"
        />
      </div>

      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardContent className="grid gap-5 p-5 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between gap-3 md:col-span-2 lg:col-span-1">
            <div>
              <Label>Student uploads</Label>
              <p className="text-xs text-muted-foreground">Turn the feature on or off</p>
            </div>
            <Switch
              checked={control.submissionsEnabled}
              onCheckedChange={(v) => patchPastExamControl({ submissionsEnabled: v })}
              aria-label="Allow student past exam uploads"
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Approval</Label>
            <Select
              value={control.approvalMode}
              onValueChange={(v) => patchPastExamControl({ approvalMode: v as "manual" | "auto" })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Manual — admin approves</SelectItem>
                <SelectItem value="auto">Automatic — publish instantly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pe-max">Max pages per exam</Label>
            <Input
              id="pe-max"
              type="number"
              min={1}
              max={40}
              value={control.maxPages}
              onChange={(e) =>
                patchPastExamControl({
                  maxPages: Math.min(40, Math.max(1, Number(e.target.value) || 1)),
                })
              }
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pe-pend">Max pending per student</Label>
            <Input
              id="pe-pend"
              type="number"
              min={1}
              max={50}
              value={control.maxPendingPerUser}
              onChange={(e) =>
                patchPastExamControl({
                  maxPendingPerUser: Math.min(50, Math.max(1, Number(e.target.value) || 1)),
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      {blockedAuthors.length > 0 && (
        <Card className="admin-3d-card rounded-2xl border-rose-500/25 bg-rose-500/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2.5 text-sm">
              <ShieldAlert className="size-4 shrink-0 text-rose-500" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Blocked uploaders ({blockedAuthors.length})
                </p>
                <p className="text-xs text-muted-foreground">
                  These students cannot upload new papers until unblocked.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {blockedAuthors.map((u) => (
                <div
                  key={u.id}
                  className="inline-flex items-center gap-2 rounded-full border border-rose-300/60 bg-white px-3 py-1 text-xs font-medium dark:border-rose-900/60 dark:bg-slate-900"
                >
                  <span>{u.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      patchPastExamControl({
                        blockedUserIds: control.blockedUserIds.filter((id) => id !== u.id),
                      });
                      toast.success(`${u.name} unblocked`);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
                  >
                    <UserCheck className="size-3" /> Unblock
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <AdminSegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { key: "pending", label: "Pending", count: counts.pending },
            { key: "published", label: "Published", count: counts.published },
            { key: "rejected", label: "Rejected", count: counts.rejected },
            { key: "all", label: "All", count: counts.all },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search course, uni, author…"
              className="h-9 bg-card pl-8 text-xs"
            />
          </div>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
            <SelectTrigger className="h-9 w-36 bg-card text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="views">Most viewed</SelectItem>
              <SelectItem value="course">Course A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {shown.length === 0 ? (
        <AdminEmptyState
          icon={FileImage}
          title={search ? "No matching submissions" : "Nothing in this queue"}
          description={
            search
              ? "No uploaded papers match your search query in this tab."
              : "Student-uploaded past exams will appear here for review."
          }
          action={
            search ? (
              <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-3">
          {shown.map((e) => {
            const isBlocked = control.blockedUserIds.includes(e.authorId);
            return (
              <li key={e.id}>
                <Card className="admin-3d-card admin-3d-card-hover bg-card rounded-2xl">
                  <CardContent className="flex flex-wrap items-center gap-4 p-4">
                    <button
                      type="button"
                      onClick={() => setViewing(e)}
                      className="group relative shrink-0 cursor-pointer"
                      aria-label={`Preview ${e.course}`}
                    >
                      <img
                        src={resolveMediaUrl(e.pages[0])}
                        alt=""
                        className="h-20 w-16 rounded-xl border border-border object-cover transition group-hover:brightness-90"
                      />
                      <span className="absolute -bottom-1 -right-1 rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        {e.pages.length}p
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className={cn("border-0 capitalize", STATUS_CLS[e.status])}>
                          {e.status}
                        </Badge>
                        <Badge variant="outline">{e.examType}</Badge>
                        <span className="text-xs font-medium text-muted-foreground">{e.year}</span>
                      </div>
                      <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                        {e.course}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {e.university}
                        {e.department && ` · ${e.department}`} · by {e.authorName} ·{" "}
                        {new Date(e.createdAt).toLocaleDateString()}
                        {e.status === "published" && ` · ${e.views} views`}
                      </p>
                      {e.notes && (
                        <p className="mt-1 text-xs italic text-muted-foreground">“{e.notes}”</p>
                      )}
                      {e.rejectReason && (
                        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                          Reason: {e.rejectReason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 cursor-pointer"
                        onClick={() => setViewing(e)}
                      >
                        <Eye className="size-4" /> Review
                      </Button>
                      {e.status !== "published" && (
                        <Button
                          size="sm"
                          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          onClick={() => {
                            setPastExamStatus(e.id, "published");
                            toast.success("Published to /blog?tab=papers");
                          }}
                        >
                          <Check className="size-4" /> Approve
                        </Button>
                      )}
                      {e.status !== "rejected" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5 cursor-pointer"
                          onClick={() => {
                            setRejecting(e);
                            setReason("");
                          }}
                        >
                          <X className="size-4" />{" "}
                          {e.status === "published" ? "Unpublish" : "Reject"}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="cursor-pointer"
                        title={
                          isBlocked ? "Student is blocked" : "Block this student from uploading"
                        }
                        aria-label="Block author"
                        disabled={isBlocked}
                        onClick={() => {
                          patchPastExamControl({
                            blockedUserIds: [...control.blockedUserIds, e.authorId],
                          });
                          toast.success(`${e.authorName} can no longer upload`);
                        }}
                      >
                        <UserX className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:bg-destructive/10 cursor-pointer"
                        aria-label="Delete"
                        onClick={() => setPendingDelete(e)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ExamViewer exam={viewing} open={!!viewing} onOpenChange={(o) => !o && setViewing(null)} />

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send back to student</DialogTitle>
            <DialogDescription>
              Tell {rejecting?.authorName} what to fix (blurry photos, missing pages…).
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason shown to the student"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              disabled={!reason.trim()}
              onClick={() => {
                if (rejecting) setPastExamStatus(rejecting.id, "rejected", reason.trim());
                setRejecting(null);
                toast.success("Sent back with feedback");
              }}
            >
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this past paper submission?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{pendingDelete?.course}&rdquo; uploaded by {pendingDelete?.authorName} will be
              permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  removePastExam(pendingDelete.id);
                  toast.success("Submission deleted");
                }
                setPendingDelete(null);
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
