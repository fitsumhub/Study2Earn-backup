/**
 * The panels of the student hub (/account). Each one reads its own data from the server, so the
 * numbers on the overview, the lists and the header bell all come from the same database.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BookmarkCheck,
  CheckCheck,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquare,
  Newspaper,
  PenLine,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { DefaultStudentAvatar } from "@/components/frames/DefaultStudentAvatar";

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
import { Button } from "@/components/ui/button";
import { changePasswordFn, updateProfileFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { getExamTaxonomyFn } from "@/lib/api/exams.functions";
import {
  clearReadingHistoryFn,
  getHubSummaryFn,
  listBookmarksFn,
  listContributionsFn,
  listDownloadsFn,
  listNotificationsFn,
  listReadingHistoryFn,
  markNotificationsReadFn,
} from "@/lib/api/hub.functions";
import { uploadFile } from "@/lib/api/upload-client";
import {
  ARTICLE_STATUS_LABELS,
  EXAM_STATUS_LABELS,
  pick as pickLabel,
  roleCan,
  type SessionUser,
} from "@/lib/platform/constants";
import type { ArticleStatus, ExamStatus } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { BookmarkButton } from "./actions";
import { ArticleCard, ExamCard } from "./cards";
import { AppLink, EmptyState, ErrorState, Skeleton, formatDate, timeAgo } from "./ui";

const hubKey = (user: SessionUser, ...rest: unknown[]) =>
  ["platform", "hub", user.id, ...rest] as const;

function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-2xl" />
      ))}
    </div>
  );
}

function PanelError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return <ErrorState message={errorMessage(error)} onRetry={onRetry} />;
}

function MiniPager({
  page,
  pageCount,
  onPage,
}: {
  page: number;
  pageCount: number;
  onPage: (p: number) => void;
}) {
  const { t } = useLang();
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 pt-2">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t("common.previous")}
      </Button>
      <span className="text-sm text-slate-500">
        {t("common.page", { n: page, total: pageCount })}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= pageCount}
        onClick={() => onPage(page + 1)}
      >
        {t("common.next")}
      </Button>
    </div>
  );
}

const STATUS_CHIP: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  verified: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  pending: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  scheduled: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  rejected: "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  archived: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};
const chip = (s: string) =>
  cn(
    "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
    STATUS_CHIP[s] ?? STATUS_CHIP.draft,
  );

// ── Overview ────────────────────────────────────────────────────────────────

export function OverviewPanel({
  user,
  canWrite,
  isStaff,
}: {
  user: SessionUser;
  canWrite: boolean;
  isStaff: boolean;
}) {
  const { t } = useLang();
  const summary = useQuery({
    queryKey: hubKey(user, "summary"),
    queryFn: () => unwrap(getHubSummaryFn()),
    staleTime: 30_000,
  });
  const history = useQuery({
    queryKey: hubKey(user, "history", 4),
    queryFn: () => unwrap(listReadingHistoryFn({ data: { limit: 4 } })),
    staleTime: 30_000,
  });
  const s = summary.data;

  const tiles: Array<{
    tab: string;
    icon: typeof Bell;
    label: string;
    value: number;
    note: string;
  }> = s
    ? [
        {
          tab: "saved",
          icon: BookmarkCheck,
          label: t("account.statSaved"),
          value: s.saved.articles + s.saved.exams,
          note: t("account.statSavedSplit", { a: s.saved.articles, e: s.saved.exams }),
        },
        {
          tab: "history",
          icon: Clock,
          label: t("account.statViewed"),
          value: s.recent,
          note: s.recent ? t("account.pickUp") : t("account.statNone"),
        },
        {
          tab: "downloads",
          icon: Download,
          label: t("account.statDownloads"),
          value: s.downloads,
          note: s.downloads ? t("account.statDownloads") : t("account.statNone"),
        },
        {
          tab: "contributions",
          icon: PenLine,
          label: t("account.statContrib"),
          value: s.contributions.articles + s.contributions.exams,
          note: s.contributions.pending
            ? t("account.statPending", { n: s.contributions.pending })
            : t("account.statNone"),
        },
        {
          tab: "notifications",
          icon: Bell,
          label: t("account.notifications"),
          value: s.unreadNotifications,
          note: s.unreadNotifications
            ? t("account.statUnread", { n: s.unreadNotifications })
            : t("account.noNotifications"),
        },
      ]
    : [];

  return (
    <div className="space-y-8">
      {summary.isError ? (
        <PanelError error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {summary.isPending
            ? Array.from({ length: 5 }, (_, i) => (
                <li key={i}>
                  <Skeleton className="h-28 w-full rounded-2xl" />
                </li>
              ))
            : tiles.map((x) => (
                <li key={x.tab}>
                  <AppLink
                    href={`/account?tab=${x.tab}`}
                    className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  >
                    <x.icon className="size-5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                    <span className="mt-3 font-serif text-3xl font-bold leading-none">
                      {x.value}
                    </span>
                    <span className="mt-1 text-sm font-semibold">{x.label}</span>
                    <span className="mt-0.5 text-xs text-slate-500">{x.note}</span>
                  </AppLink>
                </li>
              ))}
        </ul>
      )}

      <section aria-labelledby="quick-h">
        <h2 id="quick-h" className="mb-3 font-serif text-lg font-bold">
          {t("account.quickActions")}
        </h2>
        <div className="flex flex-wrap gap-3">
          <AppLink
            href="/past-exams/submit"
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
          >
            <UploadCloud className="size-4" /> {t("account.sharePaper")}
          </AppLink>
          {canWrite && (
            <AppLink
              href={
                user.role === "admin" || user.role === "superadmin"
                  ? "/admin?section=blog&item=new"
                  : "/blog/write?item=new"
              }
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
            >
              <PenLine className="size-4" /> {t("account.writeArticle")}
            </AppLink>
          )}
          {isStaff && (user.role === "admin" || user.role === "superadmin") && (
            <AppLink
              href="/admin?section=blog"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
            >
              <ShieldCheck className="size-4" /> {t("account.openStudio")}
            </AppLink>
          )}
          <AppLink
            href="/past-exams"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
          >
            <FileText className="size-4" /> {t("nav.pastExams")}
          </AppLink>
          <AppLink
            href="/blog"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
          >
            <Newspaper className="size-4" /> {t("nav.blog")}
          </AppLink>
        </div>
      </section>

      {history.data && history.data.length > 0 && (
        <section aria-labelledby="pickup-h">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="pickup-h" className="font-serif text-lg font-bold">
              {t("account.pickUp")}
            </h2>
            <AppLink
              href="/account?tab=history"
              className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300"
            >
              {t("common.viewAll")}
            </AppLink>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {history.data.map((h) =>
              h.type === "article" ? (
                <ArticleCard key={`a-${h.article.id}`} article={h.article} variant="row" />
              ) : (
                <ExamCard key={`e-${h.exam.id}`} exam={h.exam} variant="row" />
              ),
            )}
          </div>
        </section>
      )}
    </div>
  );
}

// ── Saved ───────────────────────────────────────────────────────────────────

export function SavedPanel({ user }: { user: SessionUser }) {
  const { t } = useLang();
  const [type, setType] = useState<"all" | "article" | "exam">("all");
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: hubKey(user, "saved", type, page),
    queryFn: () => unwrap(listBookmarksFn({ data: { type, page, pageSize: 12 } })),
    placeholderData: (prev) => prev,
  });
  const filters: Array<{ key: typeof type; label: string }> = [
    { key: "all", label: t("account.filterAll") },
    { key: "article", label: t("account.filterArticles") },
    { key: "exam", label: t("account.filterPapers") },
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("account.saved")}>
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={type === f.key}
            onClick={() => {
              setType(f.key);
              setPage(1);
            }}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-semibold transition",
              type === f.key
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-slate-200 bg-white hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      {q.isPending ? (
        <ListSkeleton />
      ) : q.isError ? (
        <PanelError error={q.error} onRetry={() => void q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState
          icon={BookmarkCheck}
          title={t("account.saved")}
          body={t("account.nothingSaved")}
        />
      ) : (
        <>
          <ul className="space-y-3">
            {q.data.items.map((b) => {
              const id = b.type === "article" ? b.article.id : b.exam.id;
              return (
                <li key={`${b.type}-${id}`} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    {b.type === "article" ? (
                      <ArticleCard article={b.article} variant="row" />
                    ) : (
                      <ExamCard exam={b.exam} variant="row" />
                    )}
                  </div>
                  <BookmarkButton
                    type={b.type}
                    id={id}
                    initial
                    showLabel={false}
                    variant="outline"
                    onChange={(on) => !on && void q.refetch()}
                  />
                </li>
              );
            })}
          </ul>
          <MiniPager page={q.data.page} pageCount={q.data.pageCount} onPage={setPage} />
        </>
      )}
    </div>
  );
}

// ── History ─────────────────────────────────────────────────────────────────

export function HistoryPanel({ user }: { user: SessionUser }) {
  const { t, lang } = useLang();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const q = useQuery({
    queryKey: hubKey(user, "history", 40),
    queryFn: () => unwrap(listReadingHistoryFn({ data: { limit: 40 } })),
  });
  const clear = useMutation({
    mutationFn: () => unwrap(clearReadingHistoryFn({ data: {} })),
    onSuccess: () => {
      toast.success(t("account.historyCleared"));
      void qc.invalidateQueries({ queryKey: ["platform", "hub", user.id] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="space-y-4">
      {q.data && q.data.length > 0 && (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setConfirm(true)}>
            <Trash2 className="size-3.5" /> {t("account.clearHistory")}
          </Button>
        </div>
      )}
      {q.isPending ? (
        <ListSkeleton />
      ) : q.isError ? (
        <PanelError error={q.error} onRetry={() => void q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState icon={Clock} title={t("account.history")} body={t("account.nothingViewed")} />
      ) : (
        <ul className="space-y-3">
          {q.data.map((h) => (
            <li key={`${h.type}-${h.type === "article" ? h.article.id : h.exam.id}`}>
              {h.type === "article" ? (
                <ArticleCard article={h.article} variant="row" />
              ) : (
                <ExamCard exam={h.exam} variant="row" />
              )}
              <p className="mt-1 flex items-center gap-3 px-1 text-xs text-slate-500">
                <span>{timeAgo(h.at, lang)}</span>
                {h.type === "article" && h.progress > 0 && h.progress < 1 && (
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <span
                        className="block h-full bg-sky-500"
                        style={{ width: `${Math.round(h.progress * 100)}%` }}
                      />
                    </span>
                    {t("account.progress", { n: Math.round(h.progress * 100) })}
                  </span>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("account.clearHistory")}</AlertDialogTitle>
            <AlertDialogDescription>{t("account.confirmClear")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => clear.mutate()}>{t("account.yes")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ── Downloads ───────────────────────────────────────────────────────────────

export function DownloadsPanel({ user }: { user: SessionUser }) {
  const { t, lang } = useLang();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: hubKey(user, "downloads", page),
    queryFn: () => unwrap(listDownloadsFn({ data: { page, pageSize: 12 } })),
    placeholderData: (prev) => prev,
  });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <PanelError error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.items.length === 0)
    return (
      <EmptyState
        icon={Download}
        title={t("account.downloads")}
        body={t("account.nothingDownloaded")}
      />
    );
  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {q.data.items.map((d, i) => (
          <li key={`${d.exam.id}-${d.at}-${i}`}>
            <ExamCard exam={d.exam} variant="row" />
            <p className="mt-1 px-1 text-xs text-slate-500">
              {t("account.downloadedOn", { date: formatDate(d.at, lang) })}
              {d.kind === "answer" ? ` · ${t("account.answerKey")}` : ""}
            </p>
          </li>
        ))}
      </ul>
      <MiniPager page={q.data.page} pageCount={q.data.pageCount} onPage={setPage} />
    </div>
  );
}

// ── Contributions ───────────────────────────────────────────────────────────

export function ContributionsPanel({ user }: { user: SessionUser }) {
  const { t, lang } = useLang();
  const q = useQuery({
    queryKey: hubKey(user, "contributions"),
    queryFn: () => unwrap(listContributionsFn()),
  });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <PanelError error={q.error} onRetry={() => void q.refetch()} />;
  const { articles, exams } = q.data;
  if (!articles.length && !exams.length) {
    return (
      <EmptyState
        icon={PenLine}
        title={t("account.contributions")}
        body={t("account.nothingContributed")}
        action={
          <AppLink
            href="/past-exams/submit"
            className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
          >
            {t("account.sharePaper")}
          </AppLink>
        }
      />
    );
  }
  const row =
    "flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900";
  return (
    <div className="space-y-8">
      {articles.length > 0 && (
        <section aria-labelledby="my-articles">
          <h2 id="my-articles" className="mb-3 font-serif text-lg font-bold">
            {t("account.articlesWritten")}
          </h2>
          <ul className="space-y-2">
            {articles.map((a) => (
              <li key={a.id} className={row}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{a.title || "—"}</p>
                  <p className="text-xs text-slate-500">
                    {formatDate(a.updatedAt, lang)} · {t("common.views", { n: a.viewCount })}
                  </p>
                  {a.status === "rejected" && a.rejectReason && (
                    <p className="mt-1 text-xs text-red-700 dark:text-red-300">{a.rejectReason}</p>
                  )}
                </div>
                <span className={chip(a.status)}>
                  {pickLabel(ARTICLE_STATUS_LABELS[a.status as ArticleStatus], lang)}
                </span>
                {(user.role === "admin" ||
                  user.role === "superadmin" ||
                  (roleCan(user.role, "article.submit") && a.status !== "scheduled")) && (
                  <AppLink
                    href={
                      user.role === "admin" || user.role === "superadmin"
                        ? `/admin?section=blog&item=${a.id}`
                        : `/blog/write?item=${a.id}`
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700"
                  >
                    <Edit3 className="size-3.5" /> {t("account.edit")}
                  </AppLink>
                )}
                {a.status === "published" && (
                  <AppLink
                    href={`/blog/${a.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700"
                  >
                    <ExternalLink className="size-3.5" /> {t("account.open")}
                  </AppLink>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {exams.length > 0 && (
        <section aria-labelledby="my-exams">
          <h2 id="my-exams" className="mb-3 font-serif text-lg font-bold">
            {t("account.examsShared")}
          </h2>
          <ul className="space-y-2">
            {exams.map((e) => (
              <li key={e.id} className={row}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{e.title}</p>
                  <p className="text-xs text-slate-500">
                    {formatDate(e.createdAt, lang)}
                    {e.status === "verified"
                      ? ` · ${t("common.views", { n: e.views })} · ${t("common.downloads", { n: e.downloads })}`
                      : ""}
                  </p>
                  {e.status === "rejected" && e.rejectReason && (
                    <p className="mt-1 text-xs text-red-700 dark:text-red-300">{e.rejectReason}</p>
                  )}
                </div>
                <span className={chip(e.status)}>
                  {pickLabel(EXAM_STATUS_LABELS[e.status as ExamStatus], lang)}
                </span>
                {(e.status === "pending" || e.status === "rejected") && (
                  <AppLink
                    href={`/past-exams/submit?edit=${e.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700"
                  >
                    <Edit3 className="size-3.5" /> {t("account.edit")}
                  </AppLink>
                )}
                <AppLink
                  href={`/past-exams/${e.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700"
                >
                  <ExternalLink className="size-3.5" /> {t("account.open")}
                </AppLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// ── Notifications ───────────────────────────────────────────────────────────

function notificationIcon(kind: string) {
  if (kind.startsWith("exam")) return FileText;
  if (kind.startsWith("article")) return Newspaper;
  if (kind.startsWith("comment")) return MessageSquare;
  return Bell;
}

export function NotificationsPanel({ user }: { user: SessionUser }) {
  const { t, lang } = useLang();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: hubKey(user, "notifications", page),
    queryFn: () => unwrap(listNotificationsFn({ data: { page, pageSize: 15 } })),
    placeholderData: (prev) => prev,
  });
  const refreshCounts = () => {
    void qc.invalidateQueries({ queryKey: ["platform", "unread"] });
    void qc.invalidateQueries({ queryKey: ["platform", "hub", user.id] });
  };
  const mark = useMutation({
    mutationFn: (ids: string[] | "all") => unwrap(markNotificationsReadFn({ data: { ids } })),
    onSuccess: (_r, ids) => {
      if (ids === "all") toast.success(t("account.markedRead"));
      refreshCounts();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <PanelError error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.items.length === 0)
    return (
      <EmptyState
        icon={Bell}
        title={t("account.notifications")}
        body={t("account.noNotifications")}
      />
    );
  return (
    <div className="space-y-3">
      {q.data.unread > 0 && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={mark.isPending}
            onClick={() => mark.mutate("all")}
          >
            <CheckCheck className="size-3.5" /> {t("account.markAllRead")}
          </Button>
        </div>
      )}
      <ul className="space-y-2">
        {q.data.items.map((n) => {
          const Icon = notificationIcon(n.kind);
          const body = (
            <>
              <span
                className={cn(
                  "mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl",
                  n.read
                    ? "bg-slate-100 text-slate-500 dark:bg-slate-800"
                    : "bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300",
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm", n.read ? "font-medium" : "font-bold")}>
                  {n.title}
                </span>
                {n.body && (
                  <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">
                    {n.body}
                  </span>
                )}
                <span className="mt-1 block text-xs text-slate-500">
                  {timeAgo(n.createdAt, lang)}
                </span>
              </span>
              {!n.read && (
                <span
                  className="mt-2 size-2.5 shrink-0 rounded-full bg-sky-500"
                  aria-label="unread"
                />
              )}
            </>
          );
          const cls = cn(
            "flex items-start gap-3 rounded-2xl border p-4 transition",
            n.read
              ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              : "border-sky-200 bg-sky-50/50 dark:border-sky-900/60 dark:bg-sky-950/20",
          );
          return (
            <li key={n.id}>
              {n.link ? (
                <AppLink
                  href={n.link}
                  onClick={() => !n.read && mark.mutate([n.id])}
                  className={cn(cls, "hover:border-sky-300")}
                >
                  {body}
                </AppLink>
              ) : (
                <button
                  type="button"
                  onClick={() => !n.read && mark.mutate([n.id])}
                  className={cn(cls, "w-full text-left")}
                >
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <MiniPager page={q.data.page} pageCount={q.data.pageCount} onPage={setPage} />
    </div>
  );
}

// ── Profile ─────────────────────────────────────────────────────────────────

const input =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-sky-900";

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Avatar({ user, size = 64 }: { user: SessionUser; size?: number }) {
  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return user.avatarUrl ? (
    <img
      src={user.avatarUrl}
      alt=""
      width={size}
      height={size}
      className="rounded-full object-cover ring-2 ring-white dark:ring-slate-800"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="inline-block overflow-hidden rounded-full ring-2 ring-white dark:ring-slate-800 shrink-0"
      style={{ width: size, height: size }}
    >
      <DefaultStudentAvatar initials={initials} showInitials={size >= 64} className="size-full" />
    </span>
  );
}

export function ProfilePanel({ user }: { user: SessionUser }) {
  const { t, setLang } = useLang();
  const { refresh, signOut } = usePlatformSession();
  const taxonomy = useQuery({
    queryKey: ["exam-taxonomy"],
    queryFn: () => unwrap(getExamTaxonomyFn()),
    staleTime: 10 * 60_000,
  });
  const [name, setName] = useState(user.name);
  const [university, setUniversity] = useState(user.university ?? "");
  const [department, setDepartment] = useState(user.department ?? "");
  const [locale, setLocale] = useState<"en" | "am">(user.locale);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await unwrap(
        updateProfileFn({
          data: { name, university: university || null, department: department || null, locale },
        }),
      );
      setLang(locale);
      await refresh();
      toast.success(t("account.profileSaved"));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const up = await uploadFile(file, "avatar");
      await unwrap(updateProfileFn({ data: { avatarFileId: up.id } }));
      await refresh();
      toast.success(t("account.profileSaved"));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    try {
      await unwrap(updateProfileFn({ data: { avatarFileId: null } }));
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPhotoBusy(false);
    }
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pwBusy) return;
    setPwBusy(true);
    try {
      await unwrap(changePasswordFn({ data: { current, next } }));
      setCurrent("");
      setNext("");
      toast.success(t("account.passwordChanged"));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPwBusy(false);
    }
  };

  const card =
    "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6";
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={card} aria-labelledby="profile-h">
        <h2 id="profile-h" className="mb-4 font-serif text-lg font-bold">
          {t("account.profileTitle")}
        </h2>
        <div className="mb-5 flex items-center gap-4">
          <Avatar user={user} size={72} />
          <div>
            <p className="text-sm font-semibold">{t("account.photo")}</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                id="avatar-file"
                onChange={(e) => void changePhoto(e.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={photoBusy}
                onClick={() => fileRef.current?.click()}
                className="gap-1.5"
              >
                {photoBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="size-3.5" />
                )}{" "}
                {t("account.changePhoto")}
              </Button>
              {user.avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={photoBusy}
                  onClick={() => void removePhoto()}
                >
                  {t("account.removePhoto")}
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">{t("account.photoHint")}</p>
          </div>
        </div>
        <form method="post" onSubmit={saveProfile} className="space-y-4">
          <Field label={t("account.name")} htmlFor="acc-name">
            <input
              id="acc-name"
              className={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
              minLength={2}
              autoComplete="name"
            />
          </Field>
          <Field label={t("account.email")} htmlFor="acc-email">
            <input
              id="acc-email"
              className={cn(
                input,
                "cursor-not-allowed bg-slate-50 text-slate-500 dark:bg-slate-800",
              )}
              value={user.email}
              readOnly
              disabled
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("account.university")} htmlFor="acc-uni">
              <input
                id="acc-uni"
                className={input}
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                maxLength={120}
                list="acc-uni-list"
                autoComplete="organization"
              />
              <datalist id="acc-uni-list">
                {taxonomy.data?.universities.map((u) => (
                  <option key={u.slug} value={u.name} />
                ))}
              </datalist>
            </Field>
            <Field label={t("account.department")} htmlFor="acc-dept">
              <input
                id="acc-dept"
                className={input}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                maxLength={120}
                list="acc-dept-list"
              />
              <datalist id="acc-dept-list">
                {taxonomy.data?.departments.map((d) => (
                  <option key={d.slug} value={d.name} />
                ))}
              </datalist>
            </Field>
          </div>
          <Field label={t("account.language")} htmlFor="acc-lang">
            <select
              id="acc-lang"
              className={input}
              value={locale}
              onChange={(e) => setLocale(e.target.value === "am" ? "am" : "en")}
            >
              <option value="en">English</option>
              <option value="am">አማርኛ</option>
            </select>
          </Field>
          <Button type="submit" disabled={saving} className="gap-2">
            {saving && <Loader2 className="size-4 animate-spin" />} {t("account.saveProfile")}
          </Button>
        </form>
      </section>

      <div className="space-y-6">
        <section className={card} aria-labelledby="pw-h">
          <h2 id="pw-h" className="mb-4 font-serif text-lg font-bold">
            {t("account.passwordTitle")}
          </h2>
          <form method="post" onSubmit={savePassword} className="space-y-4">
            <Field label={t("account.currentPassword")} htmlFor="acc-pw-current">
              <input
                id="acc-pw-current"
                type="password"
                className={input}
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                autoComplete="current-password"
                required
              />
            </Field>
            <Field
              label={t("account.newPassword")}
              htmlFor="acc-pw-next"
              hint={t("account.passwordHint")}
            >
              <input
                id="acc-pw-next"
                type="password"
                className={input}
                value={next}
                onChange={(e) => setNext(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </Field>
            <Button
              type="submit"
              variant="outline"
              disabled={pwBusy || !current || next.length < 8}
              className="gap-2"
            >
              {pwBusy && <Loader2 className="size-4 animate-spin" />} {t("account.updatePassword")}
            </Button>
          </form>
        </section>
        <section className={card} aria-labelledby="out-h">
          <h2 id="out-h" className="mb-1 font-serif text-lg font-bold">
            {t("account.signOutTitle")}
          </h2>
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">
            {t("account.signOutBody")}
          </p>
          <Button variant="outline" onClick={() => void signOut()}>
            {t("common.signOut")}
          </Button>
        </section>
      </div>
    </div>
  );
}
