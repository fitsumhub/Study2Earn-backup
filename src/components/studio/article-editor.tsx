import { setLeaveGuard, studioHref, useStudioGo } from "@/components/studio/studio-nav";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  History,
  ImagePlus,
  Loader2,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";

import {
  deleteArticleFn,
  getArticleForEditFn,
  getBlogTaxonomyFn,
  listRevisionsFn,
  restoreRevisionFn,
  reviewArticleFn,
  reviewArticleEditFn,
  saveArticleFn,
} from "@/lib/api/blog.functions";
import { listTaxonomyFn } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { BlockWriter } from "@/components/studio/writer-controls";
import { ArticlePictures } from "@/components/studio/article-pictures";
import { DropZone } from "@/components/studio/drop-zone";
import { imageProblem } from "@/lib/platform/image-files";
import { ArticleEditReview } from "@/components/studio/article-edit-review";
import { uploadFile } from "@/lib/api/upload-client";
import {
  ARTICLE_KINDS,
  ARTICLE_KIND_LABELS,
  ARTICLE_STATUS_LABELS,
  LIMITS,
  roleCan,
  type ArticleKind,
  type ArticleStatus,
  type SessionUser,
} from "@/lib/platform/constants";
import type {
  ArticleAction,
  ArticleEditDto,
  ArticleEditorDto,
  ArticleInputDto,
} from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BADGES_KEY, CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import {
  BodyPortal,
  ConfirmAction,
  Field,
  NativeSelect,
  Pill,
  STATUS_TONE,
  TabBar,
  Toggle,
  fmtDateTime,
  fromLocalInput,
  toLocalInput,
} from "@/components/cms/cms-ui";
import { RichTextEditor, countWordsInHtml } from "@/components/cms/rich-text-editor";
import { ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

const ARTICLE_KEY = (id: string) => ["platform", "cms", "article", id] as const;

// ── Form model ──────────────────────────────────────────────────────────────

type Form = {
  title: string;
  titleAm: string;
  slug: string;
  excerpt: string;
  excerptAm: string;
  contentHtml: string;
  contentHtmlAm: string;
  coverFileId: string | null;
  coverUrl: string | null;
  coverAlt: string;
  /** The writer removed the cover (sent as an explicit null). */
  coverRemoved: boolean;
  categoryId: string;
  tags: string[];
  authorId: string;
  kind: ArticleKind;
  sponsorName: string;
  sponsorUrl: string;
  sponsorDisclosure: string;
  scholarshipDeadline: string;
  scholarshipUrl: string;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  noindex: boolean;
  /** datetime-local value */
  publishAt: string;
};

const toForm = (x: ArticleEditorDto | null): Form => ({
  title: x?.title ?? "",
  titleAm: x?.titleAm ?? "",
  slug: x?.slug ?? "",
  excerpt: x?.excerpt ?? "",
  excerptAm: x?.excerptAm ?? "",
  contentHtml: x?.contentHtml ?? "",
  contentHtmlAm: x?.contentHtmlAm ?? "",
  coverFileId: x?.coverFileId ?? null,
  coverUrl: x?.coverUrl ?? null,
  coverAlt: x?.coverAlt ?? "",
  coverRemoved: false,
  categoryId: x?.categoryId ?? "",
  tags: x?.tags ?? [],
  authorId: x?.authorId ?? "",
  kind: x?.kind ?? "article",
  sponsorName: x?.sponsorName ?? "",
  sponsorUrl: x?.sponsorUrl ?? "",
  sponsorDisclosure: x?.sponsorDisclosure ?? "",
  scholarshipDeadline: x?.scholarshipDeadline ?? "",
  scholarshipUrl: x?.scholarshipUrl ?? "",
  featured: x?.featured ?? false,
  seoTitle: x?.seoTitle ?? "",
  seoDescription: x?.seoDescription ?? "",
  canonicalUrl: x?.canonicalUrl ?? "",
  noindex: x?.noindex ?? false,
  publishAt: toLocalInput(x?.publishAt),
});

type Meta = {
  id: string | null;
  slug: string;
  status: ArticleStatus;
  revision: number;
  createdBy: string | null;
  publishedAt: string | null;
  rejectReason: string | null;
  updatedAt: string | null;
};

const toMeta = (x: ArticleEditorDto | null): Meta => ({
  id: x?.id ?? null,
  slug: x?.slug ?? "",
  status: x?.status ?? "draft",
  revision: x?.revision ?? 0,
  createdBy: x?.createdBy ?? null,
  publishedAt: x?.publishedAt ?? null,
  rejectReason: x?.rejectReason ?? null,
  updatedAt: x?.updatedAt ?? null,
});

const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);

/** A writer carries on from the change they already proposed, not from the live text. */
const withOwnEdit = (x: ArticleEditorDto | null, userId: string): ArticleEditorDto | null =>
  x?.edit && x.createdBy === userId ? { ...x, ...x.edit, status: x.status } : x;

// ── Page ────────────────────────────────────────────────────────────────────

export function ArticleEditorScreen({ id, backHref }: { id: string; backHref?: string }) {
  const { user } = usePlatformSession();
  // An article created on this page keeps the same editor (no remount, no lost cursor).
  const [createdId, setCreatedId] = useState<string | null>(null);
  const isNew = id === "new";
  const fresh = isNew || id === createdId;
  const validId = isNew || /^[0-9a-f-]{36}$/i.test(id);

  const article = useQuery({
    queryKey: ARTICLE_KEY(id),
    queryFn: async () => unwrap(getArticleForEditFn({ data: { id } })),
    enabled: !!user && !isNew && validId,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (!user) return null;
  const mayWrite =
    roleCan(user.role, "article.manage") ||
    roleCan(user.role, "article.write") ||
    roleCan(user.role, "article.submit");
  if (!mayWrite) return <NoAccess what="the article editor" />;
  if (!validId) return <ErrorState message="That article address isn't valid." />;
  if (!fresh) {
    if (article.isError)
      return (
        <ErrorState message={errorMessage(article.error)} onRetry={() => void article.refetch()} />
      );
    if (!article.data) return <Skeleton className="h-[75vh] rounded-2xl" />;
  }

  return (
    <ArticleEditor
      key={fresh ? "new-article" : id}
      user={user}
      dto={fresh && isNew ? null : withOwnEdit(article.data ?? null, user.id)}
      pendingEdit={fresh && isNew ? null : (article.data?.edit ?? null)}
      onCreated={setCreatedId}
      backHref={backHref ?? studioHref("blog")}
    />
  );
}

// ── Editor ──────────────────────────────────────────────────────────────────

type Lang = "en" | "am" | "preview";

function ArticleEditor({
  user,
  dto,
  onCreated,
  backHref,
  pendingEdit,
}: {
  pendingEdit: ArticleEditDto | null;
  user: SessionUser;
  dto: ArticleEditorDto | null;
  onCreated: (id: string) => void;
  backHref: string;
}) {
  const qc = useQueryClient();
  const go = useStudioGo("blog");

  const manage = roleCan(user.role, "article.manage");
  const write = roleCan(user.role, "article.write");
  const reviewer = manage || roleCan(user.role, "submissions.review");
  const submitOnly = !manage && !write;

  const [meta, setMeta] = useState<Meta>(() => toMeta(dto));
  const [form, setForm] = useState<Form>(() => toForm(dto));
  const [baseline, setBaseline] = useState<Form>(() => toForm(dto));
  const [tab, setTab] = useState<Lang>("en");
  const [busy, setBusy] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);

  // Background refreshes (after saves) update the status panel, never the text being edited.
  useEffect(() => {
    if (dto) setMeta(toMeta(dto));
  }, [dto]);

  const dirty = !same(form, baseline);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const own = !meta.id || meta.createdBy === user.id;
  const mayPublish = manage || (write && own);
  const live =
    meta.status === "published" || meta.status === "scheduled" || meta.status === "archived";
  // Writers who need approval can't change what readers see; on a published article they can
  // propose a change instead.
  const proposing = submitOnly && own && meta.status === "published";
  const locked = !manage && live && !write && !proposing;
  const canSlug = manage || (write && own);
  const scheduleIso = fromLocalInput(form.publishAt);
  const scheduleFuture = !!scheduleIso && Date.parse(scheduleIso) > Date.now() + 60_000;

  // ── taxonomy
  const taxonomy = useQuery({
    queryKey: ["platform", "blog", "taxonomy"],
    queryFn: async () => unwrap(getBlogTaxonomyFn()),
    staleTime: 60_000,
  });
  const authors = useQuery({
    queryKey: ["platform", "cms", "taxonomy", "author", "all"],
    queryFn: async () => unwrap(listTaxonomyFn({ data: { kind: "author", pageSize: 200 } })),
    enabled: manage,
    staleTime: 60_000,
  });

  // ── local backup (survives a crash or closed tab until the next successful save)
  const backupKey = `s2e:article-backup:${user.id}:${meta.id ?? "new"}`;
  const [backup, setBackup] = useState<{ at: number; form: Form } | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(backupKey);
      if (!raw) return;
      const b = JSON.parse(raw) as { at: number; form: Form };
      const newer = !dto || b.at > Date.parse(dto.updatedAt);
      if (b?.form && newer && !same({ ...toForm(dto), ...b.form }, toForm(dto))) setBackup(b);
      else localStorage.removeItem(backupKey);
    } catch {
      /* storage unavailable or corrupt: nothing to offer */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!dirty || backup) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(backupKey, JSON.stringify({ at: Date.now(), form }));
      } catch {
        /* quota / private mode */
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [form, dirty, backupKey, backup]);
  const clearBackup = (key = backupKey) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  };

  // ── leave guard
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const skipGuard = useRef(false);
  const mayLeave = () =>
    !dirtyRef.current ||
    skipGuard.current ||
    window.confirm("You have unsaved changes. Leave this page and lose them?");
  useEffect(() => {
    setLeaveGuard(mayLeave);
    return () => setLeaveGuard(null);
  });
  useBlocker({
    // Saving a new article only changes its address; that is not leaving the editor.
    shouldBlockFn: ({ current, next }) => {
      const was = (current.search as { item?: string }).item;
      const to = (next.search as { item?: string }).item;
      return was !== to && !mayLeave();
    },
    enableBeforeUnload: () => dirtyRef.current && !skipGuard.current,
  });

  // ── saving
  const buildInput = (action: ArticleAction, publishAt?: string | null): ArticleInputDto => ({
    id: meta.id,
    action,
    title: form.title,
    titleAm: form.titleAm || null,
    slug: canSlug ? form.slug || null : undefined,
    excerpt: form.excerpt,
    excerptAm: form.excerptAm || null,
    contentHtml: form.contentHtml,
    contentHtmlAm: form.contentHtmlAm || null,
    coverFileId: form.coverRemoved
      ? null
      : form.coverFileId !== baseline.coverFileId
        ? form.coverFileId
        : undefined,
    coverAlt: form.coverAlt || null,
    categoryId: form.categoryId || null,
    tags: form.tags,
    authorId: manage && form.authorId ? form.authorId : undefined,
    kind: form.kind,
    sponsorName: manage ? form.sponsorName || null : undefined,
    sponsorUrl: manage ? form.sponsorUrl || null : undefined,
    sponsorDisclosure: manage ? form.sponsorDisclosure || null : undefined,
    scholarshipDeadline: form.kind === "scholarship" ? form.scholarshipDeadline || null : null,
    scholarshipUrl: form.kind === "scholarship" ? form.scholarshipUrl || null : null,
    featured: manage ? form.featured : undefined,
    seoTitle: manage ? form.seoTitle : undefined,
    seoDescription: manage ? form.seoDescription : undefined,
    canonicalUrl: manage ? form.canonicalUrl || null : undefined,
    noindex: manage ? form.noindex : undefined,
    publishAt: publishAt === undefined ? scheduleIso : publishAt,
  });

  const refreshLists = async (id: string) => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["platform", "cms", "articles"] }),
      qc.invalidateQueries({ queryKey: BADGES_KEY }),
      qc.invalidateQueries({ queryKey: ["platform", "cms", "dashboard"] }),
      qc.invalidateQueries({ queryKey: ["platform", "blog"] }),
      qc.invalidateQueries({ queryKey: ["platform", "cms", "revisions", id] }),
      qc.invalidateQueries({ queryKey: ARTICLE_KEY(id) }),
    ]);
  };

  /** Returns the article id on success. */
  const save = async (
    action: ArticleAction,
    opts: { publishAt?: string | null; quiet?: boolean } = {},
  ) => {
    if (busy) return null;
    setBusy(action);
    try {
      const sent = form;
      const res = await unwrap(saveArticleFn({ data: buildInput(action, opts.publishAt) }));
      const next: Form = {
        ...sent,
        slug: res.slug,
        coverRemoved: false,
        coverUrl: sent.coverRemoved ? null : sent.coverUrl,
        publishAt: res.status === "published" ? "" : sent.publishAt,
      };
      setForm((cur) => (same(cur, sent) ? next : { ...cur, slug: res.slug, coverRemoved: false }));
      setBaseline(next);
      setMeta((m) => ({
        ...m,
        id: res.id,
        slug: res.slug,
        status: res.status,
        revision: res.revision,
        createdBy: m.createdBy ?? user.id,
        rejectReason: res.status === "rejected" ? m.rejectReason : null,
        updatedAt: new Date().toISOString(),
      }));
      clearBackup();
      if (!opts.quiet) toast.success(res.message);
      if (!meta.id) {
        clearBackup(`s2e:article-backup:${user.id}:new`);
        onCreated(res.id);
        skipGuard.current = true;
        await go({ item: res.id }, true);
        skipGuard.current = false;
      }
      await refreshLists(res.id);
      return res.id;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const reviewEdit = async (decision: "approve" | "reject", note?: string) => {
    if (!meta.id || busy) return;
    setBusy(decision);
    try {
      await unwrap(reviewArticleEditFn({ data: { id: meta.id, decision, note: note ?? null } }));
      toast.success(
        decision === "approve"
          ? "Changes approved and live. The writer has been notified."
          : "Changes rejected. The article stays as it was.",
      );
      // The editor still holds the old text; reload the list rather than risk saving it back.
      await refreshLists(meta.id);
      skipGuard.current = true;
      await go({});
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const review = async (decision: "approve" | "reject", note?: string) => {
    if (!meta.id || busy) return false;
    if (dirty && !(await save("save", { quiet: true }))) return false;
    setBusy(decision);
    try {
      const r = await unwrap(
        reviewArticleFn({ data: { id: meta.id, decision, note: note ?? null } }),
      );
      setMeta((m) => ({
        ...m,
        status: r.status,
        rejectReason: decision === "reject" ? (note ?? null) : null,
        publishedAt:
          decision === "approve" ? (m.publishedAt ?? new Date().toISOString()) : m.publishedAt,
      }));
      toast.success(
        decision === "approve"
          ? "Approved and published. The writer has been notified."
          : "Sent back to the writer with your note.",
      );
      await refreshLists(meta.id);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!meta.id) return;
    setBusy("delete");
    try {
      await unwrap(deleteArticleFn({ data: { id: meta.id } }));
      clearBackup();
      toast.success(
        manage ? "Moved to the trash. You can restore it from the Trash tab." : "Draft deleted.",
      );
      await refreshLists(meta.id);
      skipGuard.current = true;
      await go({});
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  // Ctrl/⌘+S saves work in progress (never silently changes a live article).
  const saveRef = useRef<() => void>(() => {});
  saveRef.current = () => {
    if (locked) return;
    if (live) {
      toast.info("This article is live — use “Update” to publish your changes.");
      return;
    }
    void save("save");
  };
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const words = useMemo(() => countWordsInHtml(form.contentHtml), [form.contentHtml]);
  const categories = taxonomy.data?.categories ?? [];
  const kinds = ARTICLE_KINDS.filter(
    (k) => manage || k !== "sponsored" || form.kind === "sponsored",
  );

  // ── actions for the current state
  const primary: ReactNode[] = [];
  const secondary: ReactNode[] = [];
  const btn = (
    key: string,
    label: string,
    onClick: () => void,
    opts: {
      icon?: ReactNode;
      variant?: "default" | "outline" | "secondary" | "destructive" | "ghost";
      disabled?: boolean;
    } = {},
  ) => (
    <Button
      key={key}
      type="button"
      variant={opts.variant ?? "default"}
      onClick={onClick}
      disabled={!!busy || opts.disabled}
      className="gap-1.5"
    >
      {busy === key ? <Loader2 className="size-4 animate-spin" /> : opts.icon}
      {label}
    </Button>
  );

  if (proposing) {
    primary.push(
      btn("submit", "Send changes for approval", () => void save("submit"), {
        icon: <Send className="size-4" />,
        disabled: !dirty && pendingEdit?.status !== "rejected",
      }),
    );
  } else if (!locked) {
    if (meta.status === "published") {
      if (mayPublish)
        primary.push(
          btn("save", "Update", () => void save("save"), {
            icon: <CheckCircle2 className="size-4" />,
            disabled: !dirty,
          }),
        );
    } else if (meta.status === "scheduled") {
      secondary.push(
        btn("save", "Save", () => void save("save"), {
          icon: <Save className="size-4" />,
          variant: "outline",
          disabled: !dirty,
        }),
      );
      if (mayPublish)
        primary.push(
          btn("publish", "Publish now", () => void save("publish", { publishAt: null }), {
            icon: <Send className="size-4" />,
          }),
        );
    } else {
      secondary.push(
        btn(
          "save",
          meta.status === "pending" ? "Save changes" : "Save draft",
          () => void save("save"),
          {
            icon: <Save className="size-4" />,
            variant: "outline",
            disabled: !dirty && !!meta.id,
          },
        ),
      );
      if (meta.status === "pending" && reviewer && !own) {
        primary.push(
          btn("approve", "Approve & publish", () => void review("approve"), {
            icon: <CheckCircle2 className="size-4" />,
          }),
        );
        secondary.push(
          btn("reject", "Send back", () => setRejectOpen(true), {
            icon: <Undo2 className="size-4" />,
            variant: "outline",
          }),
        );
      } else if (mayPublish) {
        primary.push(
          scheduleFuture
            ? btn("schedule", "Schedule", () => void save("schedule"), {
                icon: <CalendarClock className="size-4" />,
              })
            : btn(
                "publish",
                meta.status === "archived" ? "Publish again" : "Publish",
                () => void save("publish", { publishAt: null }),
                { icon: <Send className="size-4" /> },
              ),
        );
      } else if (meta.status !== "pending") {
        primary.push(
          btn("submit", "Submit for review", () => void save("submit"), {
            icon: <Send className="size-4" />,
          }),
        );
      }
    }
  }

  const statusLabel = ARTICLE_STATUS_LABELS[meta.status].en;

  return (
    <div className="pb-28">
      <CmsPageHeader
        back={{ href: backHref, label: "Articles" }}
        title={meta.id ? form.title || "Untitled article" : "New article"}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Pill tone={STATUS_TONE[meta.status] ?? "slate"}>{statusLabel}</Pill>
            {meta.id && <span>Revision {meta.revision}</span>}
            {meta.updatedAt && <span>· Last saved {fmtDateTime(meta.updatedAt)}</span>}
          </span>
        }
        actions={
          meta.status === "published" && meta.slug ? (
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <a href={`/blog/${meta.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" /> View live
              </a>
            </Button>
          ) : null
        }
      />

      {backup && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-100"
        >
          <span>
            <strong>Unsaved work found.</strong> This browser kept changes from{" "}
            {fmtDateTime(new Date(backup.at).toISOString())} that were never saved.
          </span>
          <span className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                setForm({
                  ...toForm(dto),
                  ...backup.form,
                  coverRemoved: backup.form.coverRemoved ?? false,
                });
                setBackup(null);
                toast.success("Restored. Save to keep these changes.");
              }}
            >
              Restore them
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                clearBackup();
                setBackup(null);
              }}
            >
              Discard
            </Button>
          </span>
        </div>
      )}

      {meta.status === "rejected" && meta.rejectReason && (
        <Notice tone="red" title="Sent back by an editor">
          {meta.rejectReason}
          <span className="mt-1 block text-xs opacity-80">
            Make the changes, then submit it again.
          </span>
        </Notice>
      )}
      {meta.status === "pending" && (
        <Notice
          tone="amber"
          title={own ? "Waiting for an editor" : "This article is waiting for your review"}
        >
          {own
            ? "You can keep improving it while it waits. We'll notify you when it has been reviewed."
            : "Read it through, fix small things directly, then approve it — or send it back with a note for the writer."}
        </Notice>
      )}
      {proposing && (
        <Notice
          tone={pendingEdit?.status === "rejected" ? "red" : "amber"}
          title={
            pendingEdit?.status === "rejected"
              ? "Your changes weren't approved"
              : pendingEdit
                ? "Your changes are waiting for approval"
                : "This article is live"
          }
        >
          {pendingEdit?.status === "rejected" && (
            <span className="block">{pendingEdit.reason}</span>
          )}
          Readers keep seeing the published version until an admin approves your changes.
        </Notice>
      )}
      {reviewer && !own && pendingEdit?.status === "pending" && meta.id && (
        <ArticleEditReview
          edit={pendingEdit}
          categoryName={
            taxonomy.data?.categories.find((c) => c.id === pendingEdit.categoryId)?.name ?? null
          }
          busy={!!busy}
          onDecide={(decision, note) => void reviewEdit(decision, note)}
        />
      )}
      {locked && (
        <Notice tone="slate" title="This article is live">
          Published articles can only be changed by an editor. Message the editorial team if
          something needs fixing.
        </Notice>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* ── Main column */}
        <div className="min-w-0 space-y-4">
          <TabBar<Lang>
            value={tab}
            onChange={setTab}
            tabs={[
              { key: "en", label: "English" },
              { key: "am", label: <span lang="am">አማርኛ (Amharic)</span> },
              { key: "preview", label: "Preview" },
            ]}
          />

          {tab === "en" && (
            <fieldset disabled={locked} className="min-w-0 space-y-4">
              <Field
                label="Title"
                htmlFor="ar-title"
                hint={`${form.title.length}/${LIMITS.titleMax}`}
              >
                <Input
                  id="ar-title"
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  maxLength={LIMITS.titleMax}
                  placeholder="A clear, specific title — e.g. “How to revise Calculus I in two weeks”"
                  className="h-12 font-serif text-lg font-semibold"
                />
              </Field>
              <Field
                label="Summary"
                htmlFor="ar-excerpt"
                hint={`${form.excerpt.length}/${LIMITS.excerptMax} · shown on cards and in search results; leave empty to use the opening lines`}
              >
                <Textarea
                  id="ar-excerpt"
                  rows={2}
                  value={form.excerpt}
                  onChange={(e) => set("excerpt", e.target.value)}
                  maxLength={LIMITS.excerptMax}
                />
              </Field>
              <ArticlePictures
                top={
                  <CoverField
                    form={form}
                    disabled={locked}
                    onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
                  />
                }
                html={form.contentHtml}
                htmlAm={form.contentHtmlAm}
                title={form.title}
                disabled={locked}
                onChange={(patch) => {
                  set("contentHtml", patch.contentHtml);
                  set("contentHtmlAm", patch.contentHtmlAm);
                }}
              />
              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Article
                </p>
                <RichTextEditor
                  label="Article text"
                  readOnly={locked}
                  value={form.contentHtml}
                  onChange={(html) => set("contentHtml", html)}
                  placeholder="Write your article… Use headings to break it into sections."
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  {words.toLocaleString()} words · about {Math.max(1, Math.round(words / 200))} min
                  read
                  {submitOnly && " · submissions need a category and a few paragraphs"}
                </p>
              </div>
            </fieldset>
          )}

          {tab === "am" && (
            <fieldset disabled={locked} className="min-w-0 space-y-4" lang="am">
              <p
                className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"
                lang="en"
              >
                Optional. Readers who switch the site to Amharic see this version; anything left
                empty falls back to English.
              </p>
              <Field label="ርዕስ (Title)" htmlFor="ar-title-am">
                <Input
                  id="ar-title-am"
                  value={form.titleAm}
                  onChange={(e) => set("titleAm", e.target.value)}
                  maxLength={LIMITS.titleMax}
                  className="h-12 text-lg font-semibold"
                />
              </Field>
              <Field label="ማጠቃለያ (Summary)" htmlFor="ar-excerpt-am">
                <Textarea
                  id="ar-excerpt-am"
                  rows={2}
                  value={form.excerptAm}
                  onChange={(e) => set("excerptAm", e.target.value)}
                  maxLength={LIMITS.excerptMax}
                />
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  ጽሑፍ (Article)
                </p>
                <RichTextEditor
                  label="Amharic article text"
                  lang="am"
                  readOnly={locked}
                  value={form.contentHtmlAm}
                  onChange={(html) => set("contentHtmlAm", html)}
                  placeholder="ጽሑፉን እዚህ ይጻፉ…"
                />
              </div>
            </fieldset>
          )}

          {tab === "preview" && (
            <Preview
              form={form}
              categoryName={categories.find((c) => c.id === form.categoryId)?.name ?? null}
            />
          )}
        </div>

        {/* ── Side column */}
        <div className="space-y-4">
          <Panel title="Publishing">
            <dl className="space-y-2 text-sm">
              <Row label="Status">
                <Pill tone={STATUS_TONE[meta.status] ?? "slate"}>{statusLabel}</Pill>
              </Row>
              {meta.publishedAt && <Row label="Published">{fmtDateTime(meta.publishedAt)}</Row>}
              {meta.status === "scheduled" && scheduleIso && (
                <Row label="Goes live">{fmtDateTime(scheduleIso)}</Row>
              )}
            </dl>
            {mayPublish && !locked && meta.status !== "published" && (
              <Field
                className="mt-4"
                label="Publish later (optional)"
                htmlFor="ar-when"
                hint={
                  form.publishAt && !scheduleFuture
                    ? "Pick a time at least a minute from now."
                    : "Leave empty to publish immediately. Times are in your timezone."
                }
              >
                <div className="flex gap-2">
                  <Input
                    id="ar-when"
                    type="datetime-local"
                    value={form.publishAt}
                    onChange={(e) => set("publishAt", e.target.value)}
                    min={toLocalInput(new Date().toISOString())}
                  />
                  {form.publishAt && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Clear the publish time"
                      onClick={() => set("publishAt", "")}
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              </Field>
            )}
            {meta.id && !locked && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                {mayPublish && (meta.status === "published" || meta.status === "scheduled") && (
                  <ConfirmAction
                    trigger={
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!!busy}
                        className="gap-1.5"
                      >
                        <Undo2 className="size-4" /> Unpublish
                      </Button>
                    }
                    title="Take this article offline?"
                    description="It moves back to drafts and disappears from the blog, search and the sitemap until you publish it again."
                    confirmLabel="Unpublish"
                    onConfirm={() => void save("unpublish")}
                  />
                )}
                {manage && meta.status !== "archived" && meta.status !== "pending" && (
                  <ConfirmAction
                    trigger={
                      <Button type="button" size="sm" variant="outline" disabled={!!busy}>
                        Archive
                      </Button>
                    }
                    title="Archive this article?"
                    description="Archived articles are hidden from readers but kept, with their comments and history, so you can publish them again later."
                    confirmLabel="Archive"
                    onConfirm={() => void save("archive")}
                  />
                )}
                {(manage || (own && (meta.status === "draft" || meta.status === "rejected"))) && (
                  <ConfirmAction
                    trigger={
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        className="gap-1.5 text-rose-600 hover:text-rose-700"
                      >
                        <Trash2 className="size-4" /> {manage ? "Move to trash" : "Delete draft"}
                      </Button>
                    }
                    title={manage ? "Move this article to the trash?" : "Delete this draft?"}
                    description={
                      manage
                        ? "It disappears from the site straight away. Editors can restore it from the Trash tab."
                        : "You won't be able to get it back."
                    }
                    confirmLabel={manage ? "Move to trash" : "Delete"}
                    destructive
                    onConfirm={() => void remove()}
                  />
                )}
              </div>
            )}
            {roleCan(user.role, "academics.manage") &&
              meta.createdBy &&
              meta.createdBy !== user.id && <BlockWriter writerId={meta.createdBy} />}
          </Panel>

          <Panel title="Organise">
            <fieldset disabled={locked} className="min-w-0 space-y-4">
              <Field
                label="Category"
                htmlFor="ar-cat"
                hint={!form.categoryId ? "Required before publishing or submitting." : undefined}
              >
                <NativeSelect
                  id="ar-cat"
                  value={form.categoryId}
                  onChange={(e) => set("categoryId", e.target.value)}
                >
                  <option value="">Choose a category…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field
                label="Tags"
                hint={`Up to ${LIMITS.tagsMax}. Press Enter or comma after each.`}
              >
                <TagInput
                  value={form.tags}
                  onChange={(v) => set("tags", v)}
                  suggestions={(taxonomy.data?.tags ?? []).map((t) => t.name)}
                />
              </Field>
              <Field label="Type" htmlFor="ar-kind">
                <NativeSelect
                  id="ar-kind"
                  value={form.kind}
                  onChange={(e) => set("kind", e.target.value as ArticleKind)}
                >
                  {kinds.map((k) => (
                    <option key={k} value={k}>
                      {ARTICLE_KIND_LABELS[k].en}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {form.kind === "scholarship" && (
                <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
                  <Field label="Application deadline" htmlFor="ar-deadline">
                    <Input
                      id="ar-deadline"
                      type="date"
                      value={form.scholarshipDeadline}
                      onChange={(e) => set("scholarshipDeadline", e.target.value)}
                    />
                  </Field>
                  <Field
                    label="Official application link"
                    htmlFor="ar-apply"
                    hint="Link to the provider's own page, never a copy."
                  >
                    <Input
                      id="ar-apply"
                      type="url"
                      value={form.scholarshipUrl}
                      onChange={(e) => set("scholarshipUrl", e.target.value)}
                      placeholder="https://…"
                    />
                  </Field>
                </div>
              )}
              {form.kind === "sponsored" && (
                <div className="space-y-3 rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
                  <Field label="Sponsor (required)" htmlFor="ar-sponsor">
                    <Input
                      id="ar-sponsor"
                      value={form.sponsorName}
                      onChange={(e) => set("sponsorName", e.target.value)}
                      maxLength={120}
                      disabled={!manage}
                    />
                  </Field>
                  <Field label="Sponsor link" htmlFor="ar-sponsor-url">
                    <Input
                      id="ar-sponsor-url"
                      type="url"
                      value={form.sponsorUrl}
                      onChange={(e) => set("sponsorUrl", e.target.value)}
                      disabled={!manage}
                      placeholder="https://…"
                    />
                  </Field>
                  <Field
                    label="Disclosure shown to readers"
                    htmlFor="ar-disclosure"
                    hint="Readers always see that this is paid content."
                  >
                    <Textarea
                      id="ar-disclosure"
                      rows={2}
                      value={form.sponsorDisclosure}
                      onChange={(e) => set("sponsorDisclosure", e.target.value)}
                      maxLength={300}
                      disabled={!manage}
                    />
                  </Field>
                </div>
              )}
              {manage && (
                <Field
                  label="Author shown"
                  htmlFor="ar-author"
                  hint="Defaults to the person who created it."
                >
                  <NativeSelect
                    id="ar-author"
                    value={form.authorId}
                    onChange={(e) => set("authorId", e.target.value)}
                  >
                    <option value="">{dto?.authorId ? "Keep current author" : "Me"}</option>
                    {(authors.data?.items ?? [])
                      .filter((a) => a.isActive)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                          {a.title ? ` — ${a.title}` : ""}
                        </option>
                      ))}
                  </NativeSelect>
                </Field>
              )}
              {manage && (
                <Toggle
                  checked={form.featured}
                  onChange={(v) => set("featured", v)}
                  label="Feature on the blog home"
                  description="Featured articles fill the hero and the “Editor's picks” row."
                />
              )}
            </fieldset>
          </Panel>

          {(manage || canSlug) && (
            <Panel title="Web address">
              <fieldset disabled={locked} className="min-w-0 space-y-4">
                {canSlug && (
                  <Field
                    label="Address"
                    htmlFor="ar-slug"
                    hint={
                      meta.status === "published"
                        ? "Changing it keeps the old link working (301 redirect)."
                        : "Leave empty to build it from the title."
                    }
                  >
                    <div className="flex items-center rounded-md border border-input focus-within:ring-[3px] focus-within:ring-ring/50">
                      <span className="pl-3 text-xs text-slate-500">/blog/</span>
                      <input
                        id="ar-slug"
                        value={form.slug}
                        onChange={(e) =>
                          set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))
                        }
                        className="h-9 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none"
                      />
                    </div>
                  </Field>
                )}
              </fieldset>
            </Panel>
          )}

          {meta.id && (
            <RevisionsPanel
              articleId={meta.id}
              currentRevision={meta.revision}
              disabled={locked || !!busy}
              dirty={dirty}
              onRestored={(x) => {
                const next = toForm(x);
                setForm(next);
                setBaseline(next);
                setMeta(toMeta(x));
              }}
            />
          )}
        </div>
      </div>

      {/* ── Save bar (outside <main>: see BodyPortal) */}
      {!locked && (primary.length > 0 || secondary.length > 0) && (
        <BodyPortal>
          <div
            className={cn(
              "fixed inset-x-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/95",
              // In the admin the bar clears the sidebar; on the site it clears the phone menu.
              backHref === "/blog/write"
                ? "bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0"
                : "bottom-0 lg:left-64",
            )}
          >
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
                {dirty ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="size-4" /> Unsaved changes
                  </span>
                ) : meta.id ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="size-4 text-emerald-600" /> All changes saved
                  </span>
                ) : (
                  "Not saved yet"
                )}
                {!live && <span className="hidden sm:inline"> · Ctrl+S saves a draft</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                {secondary}
                {primary}
              </div>
            </div>
          </div>
        </BodyPortal>
      )}

      <RejectDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        busy={busy === "reject"}
        onSubmit={async (note) => (await review("reject", note)) && setRejectOpen(false)}
      />
    </div>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────────

function Notice({
  tone,
  title,
  children,
}: {
  tone: "red" | "amber" | "slate";
  title: string;
  children: ReactNode;
}) {
  const tones = {
    red: "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100",
    amber:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100",
    slate:
      "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
  };
  return (
    <div role="status" className={cn("mb-4 rounded-xl border px-4 py-3 text-sm", tones[tone])}>
      <p className="font-semibold">{title}</p>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function TagInput({
  value,
  onChange,
  suggestions,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions: string[];
}) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const name = raw.trim().replace(/^#/, "").replace(/\s+/g, " ").slice(0, 40);
    setDraft("");
    if (name.length < 2) return;
    if (value.some((v) => v.toLowerCase() === name.toLowerCase())) return;
    if (value.length >= LIMITS.tagsMax) {
      toast.error(`Up to ${LIMITS.tagsMax} tags.`);
      return;
    }
    onChange([...value, name]);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  const lower = draft.trim().toLowerCase();
  const offer = suggestions
    .filter(
      (s) =>
        !value.some((v) => v.toLowerCase() === s.toLowerCase()) &&
        (!lower || s.toLowerCase().includes(lower)),
    )
    .slice(0, 8);
  return (
    <div>
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input px-2 py-1.5 focus-within:ring-[3px] focus-within:ring-ring/50">
        {value.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2.5 pr-1 text-xs font-medium dark:bg-slate-800"
          >
            {t}
            <button
              type="button"
              aria-label={`Remove tag ${t}`}
              onClick={() => onChange(value.filter((v) => v !== t))}
              className="grid size-4 place-items-center rounded-full hover:bg-slate-300 dark:hover:bg-slate-600"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          aria-label="Add a tag"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => draft.trim() && add(draft)}
          placeholder={value.length ? "" : "e.g. exit exam, study tips"}
          className="min-w-[8rem] flex-1 bg-transparent text-sm outline-none"
        />
      </div>
      {offer.length > 0 && value.length < LIMITS.tagsMax && (
        <div className="mt-2 flex flex-wrap gap-1">
          {offer.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-xs text-slate-600 hover:border-sky-400 hover:text-sky-700 dark:border-slate-600 dark:text-slate-300"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CoverField({
  form,
  disabled,
  onChange,
}: {
  form: Form;
  disabled?: boolean;
  onChange: (patch: Partial<Form>) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const url = form.coverRemoved ? null : form.coverUrl;

  const pick = async (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return void toast.error(problem);
    setProgress(0);
    try {
      const up = await uploadFile(file, "article-image", {
        alt: form.coverAlt || form.title || undefined,
        onProgress: setProgress,
      });
      onChange({
        coverFileId: up.id,
        coverUrl: up.url,
        coverRemoved: false,
        coverAlt: form.coverAlt || up.alt || "",
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="space-y-3">
      <DropZone onFile={(file) => void pick(file)} disabled={disabled || progress !== null}>
        {url ? (
          <img
            src={url}
            alt={form.coverAlt || ""}
            className="aspect-[16/9] w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
          />
        ) : (
          <div className="grid aspect-[16/9] place-items-center rounded-xl border-2 border-dashed border-slate-300 text-center text-xs text-slate-500 dark:border-slate-700">
            <span>
              <ImagePlus className="mx-auto mb-1 size-6 text-slate-400" />
              Drop a picture here · 1200×675 or larger works best
            </span>
          </div>
        )}
      </DropZone>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || progress !== null}
          onClick={() => inputRef.current?.click()}
          className="gap-1.5"
        >
          {progress !== null ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ImagePlus className="size-4" />
          )}
          {progress !== null ? `Uploading ${progress}%` : url ? "Replace" : "Upload cover"}
        </Button>
        {url && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange({ coverRemoved: true, coverFileId: null, coverUrl: null })}
            className="text-rose-600"
          >
            Remove
          </Button>
        )}
      </div>
      {url && (
        <Field
          label="Describe the cover (alt text)"
          htmlFor="ar-cover-alt"
          hint="Read aloud to blind readers; also used by search engines."
        >
          <Input
            id="ar-cover-alt"
            value={form.coverAlt}
            onChange={(e) => onChange({ coverAlt: e.target.value })}
            maxLength={200}
            disabled={disabled}
          />
        </Field>
      )}
    </div>
  );
}

function Preview({ form, categoryName }: { form: Form; categoryName: string | null }) {
  const [lang, setLang] = useState<"en" | "am">("en");
  const hasAm = !!(form.titleAm || form.contentHtmlAm);
  const title = lang === "am" ? form.titleAm || form.title : form.title;
  const excerpt = lang === "am" ? form.excerptAm || form.excerpt : form.excerpt;
  const html = lang === "am" ? form.contentHtmlAm || form.contentHtml : form.contentHtml;
  const cover = form.coverRemoved ? null : form.coverUrl;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Preview — how readers will see it
        </p>
        {hasAm && (
          <div className="flex gap-1 text-xs">
            {(["en", "am"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={cn(
                  "rounded-full px-2.5 py-1 font-semibold",
                  lang === l
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "bg-slate-100 dark:bg-slate-800",
                )}
              >
                {l === "en" ? "English" : "አማርኛ"}
              </button>
            ))}
          </div>
        )}
      </div>
      <article lang={lang} className="mx-auto max-w-[46rem]">
        {categoryName && (
          <p className="text-xs font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            {categoryName}
          </p>
        )}
        <h1 className="mt-2 font-serif text-3xl font-bold leading-tight sm:text-4xl">
          {title || "Untitled article"}
        </h1>
        {excerpt && <p className="mt-3 text-lg text-slate-600 dark:text-slate-400">{excerpt}</p>}
        {cover && (
          <img
            src={cover}
            alt={form.coverAlt || ""}
            className="mt-6 aspect-[16/9] w-full rounded-2xl object-cover"
          />
        )}
        {html ? (
          <div className="article-body mt-8" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <p className="mt-8 text-sm text-slate-500">Nothing written yet.</p>
        )}
      </article>
    </div>
  );
}

function RevisionsPanel({
  articleId,
  currentRevision,
  disabled,
  dirty,
  onRestored,
}: {
  articleId: string;
  currentRevision: number;
  disabled?: boolean;
  dirty: boolean;
  onRestored: (x: ArticleEditorDto) => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const revs = useQuery({
    queryKey: ["platform", "cms", "revisions", articleId],
    queryFn: async () => unwrap(listRevisionsFn({ data: { id: articleId } })),
    enabled: open,
  });

  const restore = async (revisionId: string) => {
    setBusy(revisionId);
    try {
      const r = await unwrap(restoreRevisionFn({ data: { articleId, revisionId } }));
      const x = await unwrap(getArticleForEditFn({ data: { id: articleId } }));
      onRestored(x);
      qc.setQueryData(ARTICLE_KEY(articleId), x);
      await qc.invalidateQueries({ queryKey: ["platform", "cms", "revisions", articleId] });
      await qc.invalidateQueries({ queryKey: ["platform", "cms", "articles"] });
      toast.success(r.message);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel
      title="Revisions"
      actions={
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setOpen((o) => !o)}
          className="gap-1.5"
          aria-expanded={open}
        >
          <History className="size-4" /> {open ? "Hide" : "Show"}
        </Button>
      }
    >
      {!open ? (
        <p className="text-sm text-slate-500">
          Every save that changes the text keeps a copy (the last 40). You can bring any of them
          back.
        </p>
      ) : revs.isPending ? (
        <Skeleton className="h-24" />
      ) : revs.isError ? (
        <p className="text-sm text-rose-600">{errorMessage(revs.error)}</p>
      ) : (
        <ol className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {revs.data.map((r) => (
            <li
              key={r.id}
              className="rounded-lg border border-slate-200 p-2.5 text-sm dark:border-slate-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">
                    Revision {r.revision}
                    {r.revision === currentRevision && (
                      <span className="ml-1.5 text-xs font-medium text-emerald-600">current</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {fmtDateTime(r.createdAt)}
                    {r.savedBy ? ` · ${r.savedBy}` : ""}
                  </p>
                  {r.note && <p className="mt-0.5 text-xs italic text-slate-500">{r.note}</p>}
                </div>
                {r.revision !== currentRevision && (
                  <ConfirmAction
                    trigger={
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={disabled || busy !== null}
                        className="h-7 shrink-0 gap-1 px-2 text-xs"
                      >
                        {busy === r.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="size-3.5" />
                        )}{" "}
                        Restore
                      </Button>
                    }
                    title={`Restore revision ${r.revision}?`}
                    description={
                      dirty
                        ? "Your unsaved changes will be lost. The current text stays in the history, so you can switch back."
                        : "The current text stays in the history, so you can switch back. If the article is live, readers see the restored text straight away."
                    }
                    confirmLabel="Restore"
                    onConfirm={() => void restore(r.id)}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

const QUICK_REASONS = [
  "Please add sources for the facts and figures.",
  "It's too short to be useful yet — expand the main sections.",
  "This doesn't fit our audience of Ethiopian university students.",
  "Formatting needs work: add headings and break up long paragraphs.",
  "Parts of this appear to be copied from elsewhere.",
];

function RejectDialog({
  open,
  onOpenChange,
  busy,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  busy: boolean;
  onSubmit: (note: string) => Promise<unknown>;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send back to the writer</DialogTitle>
          <DialogDescription>
            They'll see your note and can resubmit after making changes. Be specific and kind.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setNote((n) => (n ? `${n} ${r}` : r))}
              className="rounded-full border border-slate-200 px-2.5 py-1 text-left text-xs hover:border-sky-400 dark:border-slate-700"
            >
              {r}
            </button>
          ))}
        </div>
        <label htmlFor="ar-reject" className="sr-only">
          Note for the writer
        </label>
        <Textarea
          id="ar-reject"
          rows={4}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          placeholder="What should they improve?"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={busy || note.trim().length < 5}
            onClick={() => void onSubmit(note.trim())}
            className="gap-1.5"
          >
            {busy && <Loader2 className="size-4 animate-spin" />} Send back
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
