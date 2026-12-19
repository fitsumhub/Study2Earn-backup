import {
  CalendarClock,
  Check,
  Columns2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Newspaper,
  Pencil,
  PenLine,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  UserX,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { ImageUploadField } from "@/components/admin/forms/media-upload";
import { BlogMarkdown } from "@/components/blog/blog-markdown";
import { BlogCover, CategoryChip } from "@/components/blog/blog-ui";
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
import { useBlogAdmin, useBlogControl, type BlogInput } from "@/hooks/use-blog";
import {
  BLOG_CATEGORIES,
  autoPublishTime,
  formatCountdown,
  formatPostDate,
  isLive,
  patchBlogControl,
  readMinutes,
  slugifyTitle,
  type BlogPost,
  type BlogStatus,
} from "@/lib/blog-store";
import { cn } from "@/lib/utils";

type EditState = { mode: "create" } | { mode: "edit"; post: BlogPost } | null;
type TimerUnit = "minutes" | "hours" | "days";
type StatusFilter = "all" | "published" | "scheduled" | "draft" | "pending" | "rejected";

/** <input type="datetime-local"> wants local "YYYY-MM-DDTHH:mm". */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

const emptyForm = (): BlogInput => ({
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  coverImage: "",
  category: BLOG_CATEGORIES[0],
  tags: [],
  author: "Study2Earn Team",
  authorRole: "Editorial",
  status: "draft",
  featured: false,
  publishedAt: new Date().toISOString(),
  seoTitle: "",
  seoDescription: "",
});

function displayStatus(p: BlogPost): { label: string; cls: string } {
  if (p.status === "pending")
    return {
      label: "Pending",
      cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25",
    };
  if (p.status === "rejected")
    return {
      label: "Rejected",
      cls: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25",
    };
  if (p.status === "draft")
    return { label: "Draft", cls: "bg-muted text-slate-600 dark:text-slate-300" };
  if (isLive(p))
    return {
      label: "Published",
      cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
    };
  return {
    label: "Scheduled",
    cls: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25",
  };
}

export function BlogSection() {
  const {
    posts,
    addPost,
    updatePost,
    deletePost,
    duplicatePost,
    setStatus,
    approvePost,
    rejectPost,
    approveAllPending,
    toggleFeatured,
    resetToDefaults,
  } = useBlogAdmin();
  const [editState, setEditState] = useState<EditState>(null);
  const [pendingDelete, setPendingDelete] = useState<BlogPost | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const isPublicStatus = (p: BlogPost) => p.status === "published" || p.status === "scheduled";
  const published = posts.filter((p) => isPublicStatus(p) && isLive(p)).length;
  const scheduled = posts.filter((p) => isPublicStatus(p) && !isLive(p)).length;
  const drafts = posts.filter((p) => p.status === "draft").length;
  const pendingPosts = posts.filter((p) => p.status === "pending");
  const { control } = useBlogControl();
  const [rejecting, setRejecting] = useState<BlogPost | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewing, setPreviewing] = useState<BlogPost | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const timerUnit: TimerUnit =
    control.timerMinutes % 1440 === 0
      ? "days"
      : control.timerMinutes % 60 === 0
        ? "hours"
        : "minutes";
  const timerValue =
    timerUnit === "days"
      ? control.timerMinutes / 1440
      : timerUnit === "hours"
        ? control.timerMinutes / 60
        : control.timerMinutes;
  const setTimer = (value: number, unit: TimerUnit) => {
    const v = Math.max(1, Math.round(value) || 1);
    patchBlogControl({ timerMinutes: v * (unit === "days" ? 1440 : unit === "hours" ? 60 : 1) });
  };
  const totalViews = posts.reduce((s, p) => s + p.views, 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...posts]
      .filter((p) => {
        const st = displayStatus(p).label.toLowerCase();
        if (statusFilter !== "all" && st !== statusFilter) return false;
        if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.author.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  }, [posts, search, statusFilter, categoryFilter]);

  const hasFilters = search.trim() !== "" || statusFilter !== "all" || categoryFilter !== "all";

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Editorial Studio"
        eyebrowIcon={Newspaper}
        title="Blog Articles & Student Submissions"
        description="Write in Markdown, schedule drops with countdown timers, feature top guides, and moderate student submissions."
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              {published} Published
            </span>
            {pendingPosts.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                <span className="size-1.5 rounded-full bg-amber-400 animate-pulse" />
                {pendingPosts.length} Awaiting Review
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
              <a href="/blog" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" />
                View blog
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
                Past Papers tab
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={() => {
                resetToDefaults();
                toast.success("Blog reset to the sample articles");
              }}
            >
              <RotateCcw className="size-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 font-semibold text-white cursor-pointer"
              onClick={() => setEditState({ mode: "create" })}
            >
              <Plus className="size-4" />
              New article
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <AdminKpiCard
          label="Published"
          value={published}
          sub="Live on /blog"
          icon={Newspaper}
          accent="emerald"
        />
        <AdminKpiCard
          label="Scheduled"
          value={scheduled}
          sub="Go live automatically"
          icon={CalendarClock}
          accent="blue"
        />
        <AdminKpiCard
          label="Awaiting review"
          value={pendingPosts.length}
          sub="Student submissions"
          icon={Clock}
          accent="amber"
        />
        <AdminKpiCard
          label="Drafts"
          value={drafts}
          sub="Not visible to students"
          icon={FileText}
          accent="amber"
        />
        <AdminKpiCard
          label="Total views"
          value={totalViews.toLocaleString()}
          sub="Across all articles"
          icon={Eye}
          accent="violet"
        />
      </div>

      {/* Student submissions control */}
      <Card className="admin-3d-card rounded-2xl bg-card">
        <CardContent className="grid gap-5 p-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900 dark:text-white">
                  Student posts
                  <Badge
                    className={cn(
                      "text-[10px]",
                      control.submissionsEnabled
                        ? "border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                    )}
                  >
                    {control.submissionsEnabled ? "ON" : "OFF"}
                  </Badge>
                </p>
                <p className="text-sm text-muted-foreground">
                  {control.submissionsEnabled
                    ? "Students can write posts from /blog/write."
                    : "Students can't submit new posts. Existing posts stay visible."}
                </p>
              </div>
              <Switch
                checked={control.submissionsEnabled}
                onCheckedChange={(v) => patchBlogControl({ submissionsEnabled: v })}
                aria-label="Allow student posts"
              />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-semibold">Approval mode</p>
              <div
                className="grid gap-2 sm:grid-cols-3"
                role="radiogroup"
                aria-label="Approval mode"
              >
                {(
                  [
                    ["manual", "Manual", "You approve every post"],
                    ["timer", "Timer", "Auto-publishes after a delay unless you reject it"],
                    ["auto", "Automatic", "Publishes instantly"],
                  ] as const
                ).map(([value, label, hint]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={control.approvalMode === value}
                    onClick={() => patchBlogControl({ approvalMode: value })}
                    className={cn(
                      "rounded-xl border p-3 text-left transition",
                      control.approvalMode === value
                        ? "border-sky-500 bg-sky-500/10 ring-1 ring-sky-500"
                        : "hover:border-sky-300",
                    )}
                  >
                    <p className="text-sm font-bold">{label}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>
                  </button>
                ))}
              </div>
              {control.approvalMode === "timer" && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 px-3 py-2.5 text-sm">
                  <span>Publish automatically after</span>
                  <Input
                    type="number"
                    min={1}
                    className="h-8 w-20"
                    value={timerValue}
                    onChange={(e) => setTimer(Number(e.target.value), timerUnit)}
                    aria-label="Timer length"
                  />
                  <Select
                    value={timerUnit}
                    onValueChange={(u) => setTimer(timerValue, u as TimerUnit)}
                  >
                    <SelectTrigger className="h-8 w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="minutes">minutes</SelectItem>
                      <SelectItem value="hours">hours</SelectItem>
                      <SelectItem value="days">days</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-xs text-muted-foreground">
                    unless rejected first. Applies to posts submitted from now on.
                  </span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="bc-min" className="text-xs">
                  Minimum words
                </Label>
                <Input
                  id="bc-min"
                  type="number"
                  min={0}
                  value={control.minWords}
                  onChange={(e) =>
                    patchBlogControl({ minWords: Math.max(0, Math.round(Number(e.target.value))) })
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="bc-max" className="text-xs">
                  Max pending per student
                </Label>
                <Input
                  id="bc-max"
                  type="number"
                  min={1}
                  value={control.maxPendingPerUser}
                  onChange={(e) =>
                    patchBlogControl({
                      maxPendingPerUser: Math.max(1, Math.round(Number(e.target.value))),
                    })
                  }
                />
              </div>
            </div>
            {control.blockedUserIds.length > 0 && (
              <div className="rounded-xl border px-3 py-2.5">
                <p className="mb-1.5 text-xs font-semibold">
                  Blocked from posting ({control.blockedUserIds.length}) — click to allow again
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {control.blockedUserIds.map((id) => {
                    const name = posts.find((p) => p.authorId === id)?.author ?? id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          patchBlogControl({
                            blockedUserIds: control.blockedUserIds.filter((x) => x !== id),
                          })
                        }
                        className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-700 hover:line-through dark:text-rose-300"
                      >
                        {name} ✕
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
              Review queue
              <Badge variant="secondary" className="text-[10px]">
                {pendingPosts.length}
              </Badge>
              {pendingPosts.length > 1 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-auto h-7 text-xs"
                  onClick={() => {
                    const n = approveAllPending();
                    toast.success(`${n} posts approved`);
                  }}
                >
                  Approve all
                </Button>
              )}
            </p>
            {pendingPosts.length === 0 ? (
              <p className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
                Nothing waiting for review.
              </p>
            ) : (
              <ul className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                {pendingPosts.map((p) => (
                  <li key={p.id} className="rounded-xl border p-3">
                    <p className="line-clamp-1 text-sm font-bold">{p.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {p.author} · {readMinutes(p.content)} min · {p.category}
                    </p>
                    {(() => {
                      const due = autoPublishTime(p, control);
                      return due === null ? null : (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                          <Clock className="size-3" />
                          Auto-publishes in {formatCountdown(due - now)}
                        </p>
                      );
                    })()}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        className="h-7 gap-1 text-xs"
                        onClick={() => {
                          approvePost(p.id);
                          toast.success("Approved and published");
                        }}
                      >
                        <Check className="size-3" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() => {
                          setRejecting(p);
                          setRejectReason("");
                        }}
                      >
                        <X className="size-3" /> Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 text-xs"
                        onClick={() => setPreviewing(p)}
                      >
                        <Eye className="size-3" /> Read
                      </Button>
                      {p.authorId && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 gap-1 text-xs text-destructive"
                          title="Block this student from posting"
                          onClick={() => {
                            patchBlogControl({
                              blockedUserIds: [...control.blockedUserIds, p.authorId as string],
                            });
                            toast.success(`${p.author} can no longer submit posts`);
                          }}
                        >
                          <UserX className="size-3" /> Block
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            Articles
            {hasFilters && (
              <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">
                {filtered.length} of {posts.length}
              </span>
            )}
          </h2>
          <p className="text-sm text-muted-foreground">
            Write in Markdown, preview, schedule, and feature one article on the blog homepage.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9 gap-2 rounded-xl" asChild>
            <a href="/blog" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5" />
              View blog
            </a>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 rounded-xl"
            onClick={() => {
              resetToDefaults();
              toast.success("Blog reset to the sample articles");
            }}
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
          <Button
            className="h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 font-semibold text-white"
            onClick={() => setEditState({ mode: "create" })}
          >
            <Plus className="size-4" />
            New article
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative max-w-xs flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search title, author or tag…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border-border bg-card pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger className="w-full border-border bg-card sm:w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
            <SelectItem value="draft">Drafts</SelectItem>
            <SelectItem value="pending">Pending review</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-full border-border bg-card sm:w-52">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {BLOG_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setCategoryFilter("all");
            }}
          >
            Clear
          </Button>
        )}
      </div>

      {posts.length === 0 ? (
        <AdminEmptyState
          icon={Newspaper}
          title="No articles yet"
          description="Write your first article to start the blog."
          action={
            <Button onClick={() => setEditState({ mode: "create" })} className="gap-2">
              <Plus className="size-4" /> New article
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={Search}
          title="No articles match"
          description="Try different filters."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((p) => {
            const st = displayStatus(p);
            return (
              <Card
                key={p.id}
                className="admin-3d-card admin-3d-card-hover group rounded-2xl bg-card"
              >
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    <div className="size-20 shrink-0 overflow-hidden rounded-xl">
                      <BlogCover post={{ ...p, title: "" }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge className={cn("text-[10px]", st.cls)}>{st.label}</Badge>
                        <CategoryChip category={p.category} />
                        {p.autoApproved && (
                          <Badge className="border border-sky-500/25 bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300">
                            Auto-approved
                          </Badge>
                        )}
                        {p.featured && (
                          <Badge className="gap-1 border border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300">
                            <Star className="size-3 fill-current" /> Featured
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 font-bold text-slate-900 dark:text-white">
                        {p.title}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {p.author} · {formatPostDate(p.publishedAt)} · {readMinutes(p.content)} min
                        ·{" "}
                        <span className="inline-flex items-center gap-0.5">
                          <Eye className="size-3" /> {p.views.toLocaleString()}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex items-center gap-2">
                      {p.status === "pending" || p.status === "rejected" ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-slate-500">
                            {p.userSubmitted ? "Student post" : "Post"}
                          </span>
                          {p.status === "pending" && (
                            <Button
                              size="sm"
                              className="h-7 gap-1 text-xs"
                              onClick={() => {
                                approvePost(p.id);
                                toast.success("Approved and published");
                              }}
                            >
                              <Check className="size-3" /> Approve
                            </Button>
                          )}
                          {p.status === "pending" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => {
                                setRejecting(p);
                                setRejectReason("");
                              }}
                            >
                              Reject
                            </Button>
                          )}
                        </div>
                      ) : (
                        <>
                          <Switch
                            checked={p.status !== "draft"}
                            onCheckedChange={(v) => {
                              setStatus(p.id, v ? "published" : "draft");
                              toast.success(v ? "Article published" : "Moved to drafts");
                            }}
                            aria-label={
                              p.status === "draft" ? "Publish article" : "Unpublish article"
                            }
                          />
                          <span className="text-xs text-slate-500">
                            {p.status === "draft" ? "Draft" : "Published"}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        title={p.featured ? "Remove featured" : "Feature on blog homepage"}
                        aria-label="Toggle featured"
                        onClick={() => toggleFeatured(p.id)}
                      >
                        <Star
                          className={cn("size-3.5", p.featured && "fill-amber-400 text-amber-500")}
                        />
                      </Button>
                      {isLive(p) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          title="View live"
                          asChild
                        >
                          <a
                            href={`/blog/${p.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="View live"
                          >
                            <ExternalLink className="size-3.5" />
                          </a>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        title="Edit"
                        aria-label="Edit article"
                        onClick={() => setEditState({ mode: "edit", post: p })}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        title="Duplicate"
                        aria-label="Duplicate article"
                        onClick={() => {
                          const copy = duplicatePost(p.id);
                          if (copy) {
                            toast.success("Duplicated as a draft");
                            setEditState({ mode: "edit", post: copy });
                          }
                        }}
                      >
                        <Copy className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        title="Delete"
                        aria-label="Delete article"
                        onClick={() => setPendingDelete(p)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject &ldquo;{rejecting?.title}&rdquo;?</DialogTitle>
            <DialogDescription>
              The author sees your feedback and can edit and resubmit the post.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Please add more detail to the second section and cite your sources."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim()}
              onClick={() => {
                if (rejecting) rejectPost(rejecting.id, rejectReason);
                toast.success("Post rejected with feedback");
                setRejecting(null);
              }}
            >
              Reject post
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!previewing} onOpenChange={(o) => !o && setPreviewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewing?.title}</DialogTitle>
            <DialogDescription>
              By {previewing?.author} · {previewing?.category}
            </DialogDescription>
          </DialogHeader>
          {previewing && <BlogMarkdown content={previewing.content} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewing(null)}>
              Close
            </Button>
            <Button
              onClick={() => {
                if (previewing) approvePost(previewing.id);
                toast.success("Approved and published");
                setPreviewing(null);
              }}
            >
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PostDialog
        state={editState}
        onClose={() => setEditState(null)}
        onSave={(id, data) => {
          const res = id ? updatePost(id, data) : addPost(data);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(id ? "Article updated" : "Article created");
          return true;
        }}
      />

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this article?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{pendingDelete?.title}&rdquo; will be removed from the blog. This can&apos;t be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) deletePost(pendingDelete.id);
                toast.success("Article deleted");
                setPendingDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PostDialog({
  state,
  onClose,
  onSave,
}: {
  state: EditState;
  onClose: () => void;
  onSave: (id: string | null, data: BlogInput) => boolean;
}) {
  const editing = state?.mode === "edit" ? state.post : null;
  const [form, setForm] = useState<BlogInput>(emptyForm);
  const [tagsText, setTagsText] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [view, setView] = useState<"write" | "split" | "preview">("split");
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(min-width: 1024px)").matches) setView("write");
  }, []);

  const syncScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const pv = previewRef.current;
    if (view !== "split" || !pv) return;
    const ratio = ta.scrollTop / Math.max(1, ta.scrollHeight - ta.clientHeight);
    pv.scrollTop = ratio * (pv.scrollHeight - pv.clientHeight);
  };

  const key = state?.mode === "edit" ? state.post.id : (state?.mode ?? "closed");
  useEffect(() => {
    if (editing) {
      setForm({ ...editing });
      setTagsText(editing.tags.join(", "));
      setSlugTouched(true);
    } else {
      setForm(emptyForm());
      setTagsText("");
      setSlugTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function set<K extends keyof BlogInput>(field: K, value: BlogInput[K]) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  const words = form.content.trim().split(/\s+/).filter(Boolean).length;
  const slugPreview = slugifyTitle(form.slug?.trim() || form.title || "untitled");
  const canSave = form.title.trim() !== "" && form.content.trim() !== "";
  const willSchedule =
    (form.status === "published" || form.status === "scheduled") &&
    new Date(form.publishedAt).getTime() > Date.now();

  function submit() {
    if (!canSave) return;
    const data: BlogInput = {
      ...form,
      title: form.title.trim(),
      excerpt:
        form.excerpt.trim() ||
        form.content
          .replace(/[#>*`[\]()!-]/g, "")
          .slice(0, 160)
          .trim(),
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    };
    if (onSave(editing?.id ?? null, data)) onClose();
  }

  return (
    <Dialog open={state !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94vh] w-[96vw] overflow-y-auto sm:max-w-[1400px]">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit article" : "New article"}</DialogTitle>
          <DialogDescription>
            Write in Markdown. Live preview shows exactly what students will read.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
          <div className="grid min-w-0 gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="bp-title">Title</Label>
              <Input
                id="bp-title"
                value={form.title}
                onChange={(e) => {
                  set("title", e.target.value);
                  if (!slugTouched) set("slug", slugifyTitle(e.target.value));
                }}
                placeholder="A clear, specific headline"
              />
              <p className="text-[11px] text-muted-foreground">/blog/{slugPreview}</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bp-excerpt">Excerpt</Label>
              <Textarea
                id="bp-excerpt"
                rows={2}
                value={form.excerpt}
                onChange={(e) => set("excerpt", e.target.value)}
                placeholder="One or two sentences shown on cards and in search results"
              />
              <p className="text-[11px] text-muted-foreground">
                {form.excerpt.length}/200 recommended
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Editor layout"
                className="inline-flex rounded-lg bg-muted p-1"
              >
                {(
                  [
                    ["write", "Write", PenLine],
                    ["split", "Live preview", Columns2],
                    ["preview", "Preview", Eye],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={view === id}
                    onClick={() => setView(id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition",
                      view === id
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                      id === "split" && "max-lg:hidden",
                    )}
                  >
                    <Icon className="size-3.5" /> {label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-muted-foreground">
                {words} words · {readMinutes(form.content)} min read
              </span>
            </div>
            <div className={cn("grid gap-4", view === "split" && "lg:grid-cols-2 lg:items-start")}>
              {view !== "preview" && (
                <div className="min-w-0">
                  <Textarea
                    rows={16}
                    value={form.content}
                    onChange={(e) => set("content", e.target.value)}
                    onScroll={syncScroll}
                    className={cn(
                      "font-mono text-sm",
                      view === "split" && "lg:h-[60vh] lg:resize-none",
                    )}
                    placeholder={
                      "## Heading\n\nParagraph with **bold**, *italic* and a [link](https://…).\n\n- List item\n\n> A quote"
                    }
                  />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Supports ## headings, - lists, 1. numbered lists, &gt; quotes, **bold**,
                    *italic*, `code`, [links](url) and ![images](url).
                  </p>
                </div>
              )}
              {view !== "write" && (
                <div className="min-w-0">
                  {view === "split" && (
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-600">
                      <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" /> Live
                      preview
                    </p>
                  )}
                  <div
                    ref={previewRef}
                    className={cn(
                      "overflow-hidden rounded-lg border bg-white dark:bg-slate-950",
                      view === "split"
                        ? "lg:h-[60vh] lg:overflow-y-auto"
                        : "max-h-[560px] overflow-y-auto",
                    )}
                  >
                    <div className="aspect-[16/7] overflow-hidden">
                      <BlogCover
                        post={{
                          title: form.title || "Untitled article",
                          category: form.category,
                          coverImage: form.coverImage || undefined,
                        }}
                        size="lg"
                      />
                    </div>
                    <div className="p-5">
                      <CategoryChip category={form.category} />
                      <h2 className="mt-2 font-serif text-2xl font-bold leading-tight">
                        {form.title || "Untitled article"}
                      </h2>
                      {form.excerpt && (
                        <p className="mt-1.5 text-slate-600 dark:text-slate-300">{form.excerpt}</p>
                      )}
                      <p className="mt-2 border-b pb-3 text-xs text-slate-500">
                        {form.author || "Author"} · {readMinutes(form.content)} min read
                      </p>
                      {form.content.trim() ? (
                        <BlogMarkdown content={form.content} className="mt-4" />
                      ) : (
                        <p className="mt-4 text-sm text-muted-foreground">
                          Nothing to preview yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid content-start gap-4">
            <div className="grid gap-1.5">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as BlogStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft (hidden)</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="pending">Pending review</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bp-date">Publish date &amp; time</Label>
              <Input
                id="bp-date"
                type="datetime-local"
                value={toLocalInput(form.publishedAt)}
                onChange={(e) =>
                  e.target.value && set("publishedAt", new Date(e.target.value).toISOString())
                }
              />
              {willSchedule && (
                <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                  Scheduled — goes live automatically at this time.
                </p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BLOG_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bp-tags">Tags</Label>
              <Input
                id="bp-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="mock exams, study plan"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bp-author">Author</Label>
              <Input
                id="bp-author"
                value={form.author}
                onChange={(e) => set("author", e.target.value)}
              />
              <Input
                aria-label="Author role"
                value={form.authorRole}
                onChange={(e) => set("authorRole", e.target.value)}
                placeholder="Role, e.g. Editorial"
              />
            </div>
            <ImageUploadField
              label="Cover image"
              value={form.coverImage ?? ""}
              onChange={(v) => set("coverImage", v)}
              maxDim={1400}
              previewClassName="aspect-video h-auto w-24"
              hint="Optional — a colored cover with the title is used if empty."
            />
            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <Label htmlFor="bp-featured" className="text-sm">
                  Featured
                </Label>
                <p className="text-xs text-muted-foreground">Hero spot on /blog</p>
              </div>
              <Switch
                id="bp-featured"
                checked={form.featured}
                onCheckedChange={(v) => set("featured", v)}
              />
            </div>
            <details className="rounded-lg border px-3 py-2.5">
              <summary className="cursor-pointer text-sm font-semibold">SEO (optional)</summary>
              <div className="mt-3 grid gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="bp-seo-title" className="text-xs">
                    SEO title
                  </Label>
                  <Input
                    id="bp-seo-title"
                    value={form.seoTitle ?? ""}
                    onChange={(e) => set("seoTitle", e.target.value)}
                    placeholder={form.title || "Defaults to the title"}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {(form.seoTitle || form.title).length}/60
                  </p>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="bp-seo-desc" className="text-xs">
                    Meta description
                  </Label>
                  <Textarea
                    id="bp-seo-desc"
                    rows={3}
                    value={form.seoDescription ?? ""}
                    onChange={(e) => set("seoDescription", e.target.value)}
                    placeholder="Defaults to the excerpt"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {(form.seoDescription || form.excerpt).length}/160
                  </p>
                </div>
              </div>
            </details>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!canSave}>
            {editing ? "Save changes" : "Create article"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
