import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bold,
  CheckCircle2,
  Circle,
  Clock,
  Code,
  Columns2,
  ExternalLink,
  Eye,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Lock,
  Pencil,
  PenLine,
  PenSquare,
  Quote,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ImageUploadField } from "@/components/admin/forms/media-upload";
import { requestAuth } from "@/components/platform/auth-dialog";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { BlogMarkdown } from "@/components/blog/blog-markdown";
import { BlogCover, CategoryChip } from "@/components/blog/blog-ui";
import { RequireAuthClient } from "@/components/require-auth-client";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useBlogControl, useMyPosts } from "@/hooks/use-blog";
import {
  autoPublishTime,
  BLOG_CATEGORIES,
  deleteOwnPost,
  formatCountdown,
  formatPostDate,
  isLive,
  readMinutes,
  submitUserPost,
  wordCount,
  type ApprovalMode,
  type BlogControl,
  type BlogPost,
} from "@/lib/blog-store";
import { buildSeoHead } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/blog/write")({
  head: () =>
    buildSeoHead({
      title: "Write for Study2Earn — Share Your Study Tips",
      description: "Submit your own article to the Study2Earn student blog.",
      path: "/blog/write",
      noindex: true,
    }),
  component: WriteGate,
});

/**
 * Writing now happens in the studio, where drafts are saved to the server, reviewed and published.
 * Writers (contributors, authors, editors) go straight to a new article there; everyone else gets
 * an explanation and the ways they can contribute today.
 */
function WriteGate() {
  const { user, loading, can } = usePlatformSession();
  const writer = !!user && (can("article.write") || can("article.submit"));
  if (writer) return <Navigate to="/cms/articles/$id" params={{ id: "new" }} replace />;
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:py-16">
        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <span className="grid size-11 place-items-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
              <PenLine className="size-5" />
            </span>
            <h1 className="mt-4 font-serif text-2xl font-bold sm:text-3xl">Write for Study2Earn</h1>
            <p className="mt-2 text-slate-600 dark:text-slate-300">
              Study guides and exam tips on the blog are written by our contributors and reviewed by an editor before they go live, so every article students rely on is checked.
            </p>
            {!user ? (
              <>
                <p className="mt-4 text-slate-600 dark:text-slate-300">Sign in first. If your account has writing access, you'll go straight to the editor.</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button onClick={() => void requestAuth("Sign in to write for the blog.")}>Sign in</Button>
                  <Button variant="outline" asChild>
                    <Link to="/blog">Back to the blog</Link>
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-4 text-slate-600 dark:text-slate-300">
                  Your account doesn't have writing access yet. To become a contributor, contact the team through the Help page and tell us what you'd like to write about. In the meantime you can help other students by sharing a past exam paper.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button asChild>
                    <Link to="/past-exams/submit">Share a past exam</Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link to="/help">Contact the team</Link>
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

/** The earlier browser-only writer (kept for reference; no longer routed). */
function WritePage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <SiteHeader />
      <RequireAuthClient redirectTo="/blog/write">
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
          <WriteContent />
        </main>
      </RequireAuthClient>
      <SiteFooter />
    </div>
  );
}

const statusUi: Record<string, { label: string; cls: string; icon: typeof Clock }> = {
  pending: { label: "In review", cls: "bg-amber-100 text-amber-800", icon: Clock },
  published: { label: "Published", cls: "bg-emerald-100 text-emerald-800", icon: CheckCircle2 },
  scheduled: { label: "Scheduled", cls: "bg-sky-100 text-sky-800", icon: Clock },
  rejected: { label: "Needs changes", cls: "bg-rose-100 text-rose-800", icon: XCircle },
  draft: { label: "Draft", cls: "bg-slate-100 text-slate-700", icon: Pencil },
};

function modeCopy(control: BlogControl): { title: string; body: string } {
  if (control.approvalMode === "auto")
    return { title: "Publishes instantly", body: "Your post goes live the moment you submit it." };
  if (control.approvalMode === "timer") {
    const when = formatCountdown(control.timerMinutes * 60_000);
    return {
      title: `Auto-publishes in ${when}`,
      body: `Our team can review it first. If nobody rejects it, it publishes by itself ${when} after you submit.`,
    };
  }
  return {
    title: "Reviewed before publishing",
    body: "A team member reads every post. You'll see the decision under My posts.",
  };
}

function WriteContent() {
  const { user } = useAuth();
  const { control, loaded } = useBlogControl();
  const mine = useMyPosts(user?.id ?? "");
  const [tab, setTab] = useState("write");
  const [editing, setEditing] = useState<BlogPost | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const blocked = !!user && control.blockedUserIds.includes(user.id);
  const closed = loaded && (!control.submissionsEnabled || blocked);
  const mode = modeCopy(control);

  return (
    <>
      <Link
        to="/blog"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-sky-700"
      >
        <ArrowLeft className="size-3.5" /> Back to the blog
      </Link>

      <div className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e1d38] via-[#13294e] to-[#173363] p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
              <PenSquare className="size-3.5" /> Student contributors
            </p>
            <h1 className="mt-2 font-serif text-3xl font-bold sm:text-4xl">Write for Study2Earn</h1>
            <p className="mt-2 text-slate-300">
              Share a study tip, a guide or your own experience. Good posts help thousands of
              students — and carry your name.
            </p>
          </div>
          {!closed && (
            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm backdrop-blur">
              <p className="flex items-center gap-1.5 font-bold">
                <Sparkles className="size-4 text-amber-300" /> {mode.title}
              </p>
              <p className="mt-0.5 max-w-xs text-xs text-slate-300">{mode.body}</p>
            </div>
          )}
        </div>
      </div>

      {closed && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <Lock className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">
              {blocked ? "You can't submit posts" : "Student posts are closed right now"}
            </p>
            <p className="text-sm text-amber-800/80">
              {blocked
                ? "An admin has turned off posting for your account. Contact support if this is a mistake."
                : "The team has paused submissions. Check back soon — your earlier posts are still listed below."}
            </p>
          </div>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="write" disabled={closed}>
            {editing ? "Edit post" : "Write"}
          </TabsTrigger>
          <TabsTrigger value="mine">My posts ({mine.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="write">
          {!closed && user && (
            <Editor
              key={editing?.id ?? "new"}
              user={{ id: user.id, name: user.name }}
              post={editing}
              control={control}
              onCancelEdit={() => {
                setEditing(null);
              }}
              onDone={() => {
                setEditing(null);
                setTab("mine");
              }}
            />
          )}
        </TabsContent>

        <TabsContent value="mine">
          {mine.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 py-14 text-center dark:border-slate-700">
              <p className="font-semibold">You haven&apos;t written anything yet</p>
              {!closed && (
                <Button className="mt-3" onClick={() => setTab("write")}>
                  Write your first post
                </Button>
              )}
            </div>
          ) : (
            <ul className="space-y-3">
              {mine.map((p) => {
                const st = isLive(p) ? statusUi.published : (statusUi[p.status] ?? statusUi.draft);
                const Icon = st.icon;
                const canEdit = ["pending", "rejected", "draft"].includes(p.status) && !closed;
                const due = autoPublishTime(p, control);
                return (
                  <li
                    key={p.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                              st.cls,
                            )}
                          >
                            <Icon className="size-3" /> {st.label}
                          </span>
                          <CategoryChip category={p.category} />
                          {p.autoApproved && (
                            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                              Auto-approved
                            </span>
                          )}
                        </div>
                        <p className="mt-2 font-serif text-lg font-bold">{p.title}</p>
                        <p className="text-xs text-slate-500">
                          {formatPostDate(new Date(p.updatedAt).toISOString())} ·{" "}
                          {readMinutes(p.content)} min read
                          {isLive(p) && ` · ${p.views.toLocaleString()} views`}
                        </p>
                        {due !== null && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-sky-700">
                            <Clock className="size-3" /> Publishes automatically in{" "}
                            {formatCountdown(due - now)} unless it&apos;s rejected
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {isLive(p) && (
                          <Button variant="ghost" size="icon" asChild title="View live">
                            <Link to="/blog/$slug" params={{ slug: p.slug }} aria-label="View live">
                              <ExternalLink className="size-4" />
                            </Link>
                          </Button>
                        )}
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit"
                            aria-label="Edit post"
                            onClick={() => {
                              setEditing(p);
                              setTab("write");
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
                        {p.status !== "published" && p.status !== "scheduled" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            title="Delete"
                            aria-label="Delete post"
                            onClick={() => {
                              if (user) deleteOwnPost(user.id, p.id);
                              toast.success("Post deleted");
                            }}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    {p.status === "rejected" && p.rejectReason && (
                      <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
                        <strong>Feedback:</strong> {p.rejectReason}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

type Draft = {
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string;
  cover: string;
};

const EMPTY_DRAFT: Draft = {
  title: "",
  excerpt: "",
  content: "",
  category: BLOG_CATEGORIES[0],
  tags: "",
  cover: "",
};

function loadDraft(userId: string): Draft | null {
  try {
    const raw = localStorage.getItem(`study2earn-blog-draft:${userId}`);
    return raw ? ({ ...EMPTY_DRAFT, ...JSON.parse(raw) } as Draft) : null;
  } catch {
    return null;
  }
}

const TOOLS = [
  { icon: Heading2, label: "Heading", before: "\n## ", after: "", placeholder: "Section heading" },
  { icon: Bold, label: "Bold", before: "**", after: "**", placeholder: "bold text" },
  { icon: Italic, label: "Italic", before: "*", after: "*", placeholder: "italic text" },
  { icon: List, label: "Bulleted list", before: "\n- ", after: "", placeholder: "List item" },
  {
    icon: ListOrdered,
    label: "Numbered list",
    before: "\n1. ",
    after: "",
    placeholder: "List item",
  },
  { icon: Quote, label: "Quote", before: "\n> ", after: "", placeholder: "Quote" },
  { icon: Code, label: "Code", before: "`", after: "`", placeholder: "code" },
  { icon: Link2, label: "Link", before: "[", after: "](https://)", placeholder: "link text" },
] as const;

function Editor({
  user,
  post,
  control,
  onCancelEdit,
  onDone,
}: {
  user: { id: string; name: string };
  post: BlogPost | null;
  control: BlogControl;
  onCancelEdit: () => void;
  onDone: () => void;
}) {
  const initial: Draft = post
    ? {
        title: post.title,
        excerpt: post.excerpt,
        content: post.content,
        category: post.category,
        tags: post.tags.join(", "),
        cover: post.coverImage ?? "",
      }
    : EMPTY_DRAFT;
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [restored, setRestored] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"write" | "split" | "preview">("split");

  // Side-by-side needs room: phones/tablets start in plain Write mode.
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
  const hydrated = useRef(false);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  // New posts: restore the autosaved draft once, then keep saving as you type.
  useEffect(() => {
    if (post) return;
    const saved = loadDraft(user.id);
    if (saved && (saved.title || saved.content)) {
      setD(saved);
      setRestored(true);
    }
    hydrated.current = true;
  }, [post, user.id]);

  useEffect(() => {
    if (post || !hydrated.current) return;
    const t = window.setTimeout(() => {
      try {
        if (d.title || d.content) {
          localStorage.setItem(`study2earn-blog-draft:${user.id}`, JSON.stringify(d));
          setSavedAt(new Date());
        }
      } catch {
        /* storage full — ignore */
      }
    }, 800);
    return () => window.clearTimeout(t);
  }, [d, post, user.id]);

  const clearDraft = () => {
    try {
      localStorage.removeItem(`study2earn-blog-draft:${user.id}`);
    } catch {
      /* ignore */
    }
  };

  const insert = (tool: (typeof TOOLS)[number]) => {
    const ta = taRef.current;
    if (!ta) return;
    const { selectionStart: a, selectionEnd: b } = ta;
    const selected = d.content.slice(a, b) || tool.placeholder;
    const next = d.content.slice(0, a) + tool.before + selected + tool.after + d.content.slice(b);
    set("content", next);
    requestAnimationFrame(() => {
      ta.focus();
      const start = a + tool.before.length;
      ta.setSelectionRange(start, start + selected.length);
    });
  };

  const words = wordCount(d.content);
  const tagList = useMemo(
    () =>
      d.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [d.tags],
  );
  const enough = words >= control.minWords;

  const checks = [
    { ok: d.title.trim().length >= 10, label: "Clear title (10+ characters)", required: true },
    { ok: enough, label: `At least ${control.minWords} words (${words} so far)`, required: true },
    { ok: d.excerpt.trim().length >= 40, label: "Short summary (40+ characters)", required: false },
    { ok: tagList.length > 0, label: "Add at least one tag", required: false },
    { ok: /^##\s/m.test(d.content), label: "Use headings to structure the post", required: false },
    { ok: !!d.cover.trim(), label: "Cover image", required: false },
  ];
  const done = checks.filter((c) => c.ok).length;
  const canSubmit = checks.filter((c) => c.required).every((c) => c.ok);

  const previewPost = {
    title: d.title || "Your headline appears here",
    category: d.category,
    coverImage: d.cover.trim() || undefined,
  };

  const submit = () => {
    const res = submitUserPost(
      user,
      {
        title: d.title,
        excerpt: d.excerpt,
        content: d.content,
        category: d.category,
        tags: tagList,
        coverImage: d.cover,
      },
      post?.id,
    );
    if (!res.ok) {
      setError(res.error);
      toast.error(res.error);
      return;
    }
    clearDraft();
    toast.success(
      res.status === "pending"
        ? control.approvalMode === "timer"
          ? `Submitted! It publishes automatically in ${formatCountdown(control.timerMinutes * 60_000)} unless rejected.`
          : "Submitted! We'll review your post soon."
        : "Your post is live!",
    );
    onDone();
  };

  const submitLabel =
    control.approvalMode === "auto"
      ? "Publish now"
      : post
        ? "Resubmit"
        : control.approvalMode === "timer"
          ? "Submit — auto-publishes"
          : "Submit for review";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-5">
        {post?.status === "rejected" && post.rejectReason && (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <strong>Reviewer feedback:</strong> {post.rejectReason}
          </p>
        )}
        {restored && !post && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-sky-50 px-4 py-2.5 text-sm text-sky-900">
            <span>We restored your unsaved draft.</span>
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => {
                clearDraft();
                setD(EMPTY_DRAFT);
                setRestored(false);
              }}
            >
              Discard draft
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <Label htmlFor="w-title" className="sr-only">
            Title
          </Label>
          <input
            id="w-title"
            value={d.title}
            maxLength={100}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Your headline"
            className="w-full border-0 bg-transparent font-serif text-3xl font-bold outline-none placeholder:text-slate-300 sm:text-4xl"
          />
          <p className="mt-1 text-right text-[11px] text-slate-400">{d.title.length}/100</p>

          <Label htmlFor="w-excerpt" className="mt-3 block text-xs font-semibold text-slate-500">
            Summary
          </Label>
          <Textarea
            id="w-excerpt"
            rows={2}
            maxLength={220}
            value={d.excerpt}
            onChange={(e) => set("excerpt", e.target.value)}
            placeholder="One or two sentences that make people want to read on"
            className="mt-1"
          />
          <p className="mt-1 text-right text-[11px] text-slate-400">{d.excerpt.length}/220</p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Editor layout"
              className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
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
                      ? "bg-white text-sky-700 shadow-sm dark:bg-slate-700 dark:text-sky-300"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                    id === "split" && "max-lg:hidden",
                  )}
                >
                  <Icon className="size-3.5" /> {label}
                </button>
              ))}
            </div>
            <span
              className={cn("text-xs font-medium", enough ? "text-emerald-600" : "text-slate-500")}
            >
              {words}/{control.minWords} words · {readMinutes(d.content)} min read
            </span>
          </div>

          <div
            className={cn("mt-3 grid gap-4", view === "split" && "lg:grid-cols-2 lg:items-start")}
          >
            {view !== "preview" && (
              <div className="min-w-0">
                <div className="flex flex-wrap gap-1 rounded-t-lg border border-b-0 bg-slate-50 p-1.5 dark:bg-slate-800/60">
                  {TOOLS.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      title={t.label}
                      aria-label={t.label}
                      onClick={() => insert(t)}
                      className="rounded-md p-1.5 text-slate-600 transition hover:bg-white hover:text-sky-700 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <t.icon className="size-4" />
                    </button>
                  ))}
                </div>
                <Textarea
                  ref={taRef}
                  rows={18}
                  value={d.content}
                  onChange={(e) => set("content", e.target.value)}
                  onScroll={syncScroll}
                  className={cn(
                    "rounded-t-none font-mono text-sm",
                    view === "split" && "lg:h-[70vh] lg:resize-none",
                  )}
                  placeholder={
                    "Start writing…\n\nUse the toolbar for headings, lists, quotes and links."
                  }
                />
                <p className="mt-1.5 text-right text-[11px] text-slate-500">
                  {savedAt && !post
                    ? `Draft saved ${savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                    : ""}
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
                    "overflow-hidden rounded-xl border bg-white dark:bg-slate-950",
                    view === "split" && "lg:h-[calc(70vh+2.5rem)] lg:overflow-y-auto",
                  )}
                >
                  <div className="aspect-[16/7] overflow-hidden">
                    <BlogCover post={previewPost} size="lg" />
                  </div>
                  <div className="p-5 sm:p-8">
                    <CategoryChip category={d.category} />
                    <h2 className="mt-3 font-serif text-3xl font-bold leading-tight">
                      {previewPost.title}
                    </h2>
                    {d.excerpt && <p className="mt-2 text-lg text-slate-600">{d.excerpt}</p>}
                    <p className="mt-3 border-b pb-4 text-xs text-slate-500">
                      <strong className="text-slate-700">{user.name}</strong> · Student contributor
                      · {formatPostDate(new Date().toISOString())} · {readMinutes(d.content)} min
                      read
                    </p>
                    {d.content.trim() ? (
                      <BlogMarkdown content={d.content} className="mt-4" />
                    ) : (
                      <p className="mt-6 text-sm text-slate-400">Your article will appear here.</p>
                    )}
                    {tagList.length > 0 && (
                      <div className="mt-6 flex flex-wrap gap-2">
                        {tagList.map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && <p className="mt-4 text-sm font-medium text-rose-600">{error}</p>}
        </div>
      </div>

      {/* Sidebar */}
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold">Publishing checklist</p>
            <span className="text-xs font-semibold text-slate-500">
              {done}/{checks.length}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${(done / checks.length) * 100}%` }}
            />
          </div>
          <ul className="mt-3 space-y-2">
            {checks.map((c) => (
              <li key={c.label} className="flex items-start gap-2 text-sm">
                {c.ok ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                ) : (
                  <Circle className="mt-0.5 size-4 shrink-0 text-slate-300" />
                )}
                <span className={c.ok ? "text-slate-500 line-through" : ""}>
                  {c.label}
                  {c.required && !c.ok && <span className="ml-1 text-rose-500">*</span>}
                </span>
              </li>
            ))}
          </ul>
          <Button onClick={submit} disabled={!canSubmit} className="mt-4 w-full gap-2">
            <Send className="size-4" />
            {submitLabel}
          </Button>
          {post && (
            <Button variant="ghost" className="mt-1 w-full" onClick={onCancelEdit}>
              Cancel editing
            </Button>
          )}
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-1.5">
            <Label>Category</Label>
            <Select value={d.category} onValueChange={(v) => set("category", v)}>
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
            <Label htmlFor="w-tags">Tags</Label>
            <Input
              id="w-tags"
              value={d.tags}
              onChange={(e) => set("tags", e.target.value)}
              placeholder="study plan, mock exams"
            />
            {tagList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tagList.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs text-sky-800"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
          <ImageUploadField
            label="Cover image"
            value={d.cover}
            onChange={(v) => set("cover", v)}
            maxDim={1400}
            previewClassName="aspect-video h-auto w-24"
            hint="Optional — a colored cover with your title is used if empty."
          />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="font-bold">Writing guidelines</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-slate-600 marker:text-sky-500 dark:text-slate-400">
            <li>Write original work — no copied text.</li>
            <li>Be specific and practical; use examples.</li>
            <li>Keep it respectful and relevant to students.</li>
            <li>No ads, spam or personal contact details.</li>
          </ul>
          <p className="mt-3 text-[11px] text-slate-500">
            By submitting you confirm this is your own work. Posts that break these rules are
            rejected.
          </p>
        </div>
      </aside>
    </div>
  );
}

export type { ApprovalMode };
