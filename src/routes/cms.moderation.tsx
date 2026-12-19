import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, EyeOff, ExternalLink, Flag, Loader2, MessageSquare, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { listCommentsAdminFn, listReportsFn, moderateCommentFn, resolveReportFn } from "@/lib/api/engagement.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { REPORT_REASON_LABELS, roleCan, type ReportStatus } from "@/lib/platform/constants";
import type { ReportDto } from "@/lib/platform/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { BADGES_KEY, CmsPageHeader, NoAccess, useCmsBadges } from "@/components/cms/cms-shell";
import { EmptyRow, MiniPager, NativeSelect, Pill, STATUS_TONE, SearchField, TabBar, fmtDateTime, useDebounced } from "@/components/cms/cms-ui";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Tab = "comments" | "reports";
type CommentFilter = "pending" | "visible" | "hidden" | "spam" | "all";
type ReportFilter = ReportStatus | "all";
type Search = { tab?: Tab; status?: string; type?: "article" | "comment" | "exam"; q?: string; page?: number };

const COMMENT_FILTERS: CommentFilter[] = ["pending", "visible", "hidden", "spam", "all"];
const REPORT_FILTERS: ReportFilter[] = ["open", "reviewing", "resolved", "dismissed", "all"];

export const Route = createFileRoute("/cms/moderation")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    tab: s.tab === "reports" ? "reports" : s.tab === "comments" ? "comments" : undefined,
    status: typeof s.status === "string" ? s.status.slice(0, 20) : undefined,
    type: s.type === "article" || s.type === "comment" || s.type === "exam" ? s.type : undefined,
    q: typeof s.q === "string" ? s.q.slice(0, 120) : undefined,
    page: typeof s.page === "number" && s.page > 1 ? Math.floor(s.page) : undefined,
  }),
  head: () => ({ meta: [{ title: "Moderation | Study2Earn Studio" }] }),
  component: ModerationPage,
});

const MOD_KEY = ["platform", "cms", "moderation"] as const;

function ModerationPage() {
  const { user } = usePlatformSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/moderation" });
  const badges = useCmsBadges(!!user);

  if (!user) return null;
  const canComments = roleCan(user.role, "comment.moderate");
  const canReports = roleCan(user.role, "report.manage");
  if (!canComments && !canReports) return <NoAccess what="moderation" />;

  const tab: Tab = search.tab === "reports" && canReports ? "reports" : canComments ? "comments" : "reports";
  const counts = badges.data?.access ? badges.data : null;

  return (
    <div>
      <CmsPageHeader title="Moderation" description="Comments held for review and problems readers reported. Act on the oldest first — readers are waiting." />
      <TabBar<Tab>
        value={tab}
        onChange={(t) => void navigate({ search: { tab: t } })}
        tabs={[
          ...(canComments ? [{ key: "comments" as const, label: <span className="inline-flex items-center gap-1.5"><MessageSquare className="size-4" /> Comments</span>, count: counts?.pendingComments }] : []),
          ...(canReports ? [{ key: "reports" as const, label: <span className="inline-flex items-center gap-1.5"><Flag className="size-4" /> Reports</span>, count: counts?.openReports }] : []),
        ]}
      />
      {tab === "comments" ? <CommentsTab search={search} /> : <ReportsTab search={search} canComments={canComments} />}
    </div>
  );
}

// ── Comments ────────────────────────────────────────────────────────────────

const COMMENT_LABEL: Record<CommentFilter, string> = { pending: "Held for review", visible: "Visible", hidden: "Hidden", spam: "Spam", all: "All" };

function CommentsTab({ search }: { search: Search }) {
  const qc = useQueryClient();
  const navigate = useNavigate({ from: "/cms/moderation" });
  const status = (COMMENT_FILTERS as string[]).includes(search.status ?? "") ? (search.status as CommentFilter) : "pending";
  const page = search.page ?? 1;
  const [q, setQ] = useState(search.q ?? "");
  const dq = useDebounced(q.trim(), 350);
  useEffect(() => {
    if ((search.q ?? "") !== dq) void navigate({ search: (s) => ({ ...s, q: dq || undefined, page: undefined }), replace: true });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useQuery({
    queryKey: [...MOD_KEY, "comments", status, search.q ?? "", page],
    queryFn: async () => unwrap(listCommentsAdminFn({ data: { status: status === "all" ? undefined : status, q: search.q || undefined, page, pageSize: 20 } })),
    placeholderData: (prev) => prev,
  });
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: string, action: "approve" | "hide" | "spam") => {
    setBusy(`${id}:${action}`);
    try {
      await unwrap(moderateCommentFn({ data: { id, action } }));
      toast.success(action === "approve" ? "Comment approved — it's visible now." : action === "hide" ? "Comment hidden." : "Marked as spam and hidden.");
      await Promise.all([qc.invalidateQueries({ queryKey: MOD_KEY }), qc.invalidateQueries({ queryKey: BADGES_KEY }), qc.invalidateQueries({ queryKey: ["platform", "comments"] })]);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {COMMENT_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={status === f}
              onClick={() => void navigate({ search: (s) => ({ ...s, status: f === "pending" ? undefined : f, page: undefined }) })}
              className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition ${status === f ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-slate-600 ring-slate-200 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"}`}
            >
              {COMMENT_LABEL[f]}
            </button>
          ))}
        </div>
        <SearchField value={q} onChange={setQ} placeholder="Search text or name…" className="ml-auto w-full sm:w-64" />
      </div>

      {list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : list.data.items.length === 0 ? (
        <EmptyRow>
          {status === "pending" ? (
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-600" /> Nothing is waiting. New comments that need a look will appear here.
            </span>
          ) : (
            "No comments match."
          )}
        </EmptyRow>
      ) : (
        <ul className="space-y-3">
          {list.data.items.map((c) => (
            <li key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">
                    {c.author} <span className="font-normal text-slate-500">· {c.authorEmail}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {fmtDateTime(c.createdAt)} · on{" "}
                    <a href={`/blog/${c.articleSlug}#comments`} target="_blank" rel="noreferrer" className="font-medium text-sky-700 hover:underline dark:text-sky-300">
                      {c.articleTitle}
                    </a>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {c.reports > 0 && (
                    <Pill tone="red">
                      <Flag className="size-3" /> {c.reports} report{c.reports === 1 ? "" : "s"}
                    </Pill>
                  )}
                  <Pill tone={STATUS_TONE[c.status] ?? "slate"}>{c.status === "pending" ? "Held" : c.status[0].toUpperCase() + c.status.slice(1)}</Pill>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-slate-50 px-3 py-2 text-sm leading-relaxed dark:bg-slate-800/50">{c.body}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {c.status !== "visible" && (
                  <Button size="sm" disabled={!!busy} onClick={() => void act(c.id, "approve")} className="gap-1.5">
                    {busy === `${c.id}:approve` ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} Approve
                  </Button>
                )}
                {c.status !== "hidden" && (
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void act(c.id, "hide")} className="gap-1.5">
                    {busy === `${c.id}:hide` ? <Loader2 className="size-4 animate-spin" /> : <EyeOff className="size-4" />} Hide
                  </Button>
                )}
                {c.status !== "spam" && (
                  <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void act(c.id, "spam")} className="gap-1.5 text-rose-600 hover:text-rose-700">
                    {busy === `${c.id}:spam` ? <Loader2 className="size-4 animate-spin" /> : <ShieldAlert className="size-4" />} Spam
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.data && <MiniPager page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} label="comments" onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />}
    </div>
  );
}

// ── Reports ─────────────────────────────────────────────────────────────────

const REPORT_LABEL: Record<ReportFilter, string> = { open: "Open", reviewing: "Reviewing", resolved: "Resolved", dismissed: "Dismissed", all: "All" };
const TYPE_LABEL = { article: "Article", comment: "Comment", exam: "Past exam" } as const;

function ReportsTab({ search, canComments }: { search: Search; canComments: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate({ from: "/cms/moderation" });
  const status = (REPORT_FILTERS as string[]).includes(search.status ?? "") ? (search.status as ReportFilter) : "open";
  const page = search.page ?? 1;
  const list = useQuery({
    queryKey: [...MOD_KEY, "reports", status, search.type ?? "", page],
    queryFn: async () => unwrap(listReportsFn({ data: { status: status === "all" ? undefined : status, entityType: search.type, page, pageSize: 20 } })),
    placeholderData: (prev) => prev,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [closing, setClosing] = useState<{ report: ReportDto; status: "resolved" | "dismissed" } | null>(null);

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: MOD_KEY }), qc.invalidateQueries({ queryKey: BADGES_KEY })]);

  const setStatus = async (r: ReportDto, next: ReportStatus, note?: string) => {
    setBusy(`${r.id}:${next}`);
    try {
      await unwrap(resolveReportFn({ data: { id: r.id, status: next, note: note || null } }));
      toast.success(next === "reviewing" ? "Marked as being reviewed." : next === "resolved" ? "Resolved. The reader has been thanked." : next === "dismissed" ? "Dismissed. The reader has been told." : "Reopened.");
      await refresh();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const hideComment = async (r: ReportDto) => {
    setBusy(`${r.id}:hide`);
    try {
      await unwrap(moderateCommentFn({ data: { id: r.entityId, action: "hide" } }));
      toast.success("Comment hidden. Its open reports were closed.");
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const studioLink = (r: ReportDto) => (r.entityType === "exam" ? `/cms/exams/${r.entityId}` : r.entityType === "article" ? `/cms/articles/${r.entityId}` : null);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {REPORT_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={status === f}
              onClick={() => void navigate({ search: (s) => ({ ...s, status: f === "open" ? undefined : f, page: undefined }) })}
              className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition ${status === f ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-slate-600 ring-slate-200 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"}`}
            >
              {REPORT_LABEL[f]}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <span className="text-slate-500">About</span>
          <NativeSelect
            value={search.type ?? ""}
            onChange={(e) => void navigate({ search: (s) => ({ ...s, type: (e.target.value || undefined) as Search["type"], page: undefined }) })}
            className="w-40"
          >
            <option value="">Everything</option>
            <option value="exam">Past exams</option>
            <option value="article">Articles</option>
            <option value="comment">Comments</option>
          </NativeSelect>
        </label>
      </div>

      {list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : list.data.items.length === 0 ? (
        <EmptyRow>
          {status === "open" ? (
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-600" /> No open reports. Nice.
            </span>
          ) : (
            "No reports match."
          )}
        </EmptyRow>
      ) : (
        <ul className="space-y-3">
          {list.data.items.map((r) => {
            const studio = studioLink(r);
            const closed = r.status === "resolved" || r.status === "dismissed";
            return (
              <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{REPORT_REASON_LABELS[r.reason]?.en ?? r.reason}</p>
                    <p className="text-xs text-slate-500">
                      {TYPE_LABEL[r.entityType]} · reported by {r.reporter ?? "a deleted account"} · {fmtDateTime(r.createdAt)}
                    </p>
                  </div>
                  <Pill tone={STATUS_TONE[r.status] ?? "slate"}>{REPORT_LABEL[r.status]}</Pill>
                </div>
                <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/50">
                  <p className="font-medium">{r.entityTitle ?? <span className="italic text-slate-500">This item no longer exists</span>}</p>
                  {r.details && <p className="mt-1 whitespace-pre-wrap break-words text-slate-600 dark:text-slate-300">“{r.details}”</p>}
                  <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
                    {r.entityLink && (
                      <a href={r.entityLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-700 hover:underline dark:text-sky-300">
                        <ExternalLink className="size-3.5" /> Open on the site
                      </a>
                    )}
                    {studio && (
                      <AppLink href={studio} className="inline-flex items-center gap-1 text-sky-700 hover:underline dark:text-sky-300">
                        Edit in the studio →
                      </AppLink>
                    )}
                  </div>
                </div>
                {r.resolutionNote && <p className="mt-2 text-xs text-slate-500">Note: {r.resolutionNote}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {!closed && r.status !== "reviewing" && (
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void setStatus(r, "reviewing")}>
                      {busy === `${r.id}:reviewing` && <Loader2 className="mr-1 size-4 animate-spin" />} I'm on it
                    </Button>
                  )}
                  {!closed && r.entityType === "comment" && canComments && r.entityTitle && (
                    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void hideComment(r)} className="gap-1.5">
                      {busy === `${r.id}:hide` ? <Loader2 className="size-4 animate-spin" /> : <EyeOff className="size-4" />} Hide comment
                    </Button>
                  )}
                  {!closed && (
                    <>
                      <Button size="sm" disabled={!!busy} onClick={() => setClosing({ report: r, status: "resolved" })} className="gap-1.5">
                        <CheckCircle2 className="size-4" /> Resolve
                      </Button>
                      <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setClosing({ report: r, status: "dismissed" })}>
                        Dismiss
                      </Button>
                    </>
                  )}
                  {closed && (
                    <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void setStatus(r, "open")}>
                      Reopen
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list.data && <MiniPager page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} label="reports" onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />}

      <CloseReportDialog
        state={closing}
        busy={!!busy}
        onCancel={() => setClosing(null)}
        onConfirm={async (note) => {
          if (closing && (await setStatus(closing.report, closing.status, note))) setClosing(null);
        }}
      />
    </div>
  );
}

function CloseReportDialog({
  state,
  busy,
  onCancel,
  onConfirm,
}: {
  state: { report: ReportDto; status: "resolved" | "dismissed" } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  useEffect(() => setNote(""), [state]);
  const resolving = state?.status === "resolved";
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{resolving ? "Resolve this report" : "Dismiss this report"}</DialogTitle>
          <DialogDescription>
            {resolving
              ? "Use this when you fixed the problem (edited, replaced or removed the item). The reader gets a thank-you notification with your note."
              : "Use this when nothing needs to change. The reader is told it was reviewed; a short reason helps."}
          </DialogDescription>
        </DialogHeader>
        <label htmlFor="mod-note" className="text-sm font-semibold">
          Note to the reader (optional)
        </label>
        <Textarea
          id="mod-note"
          rows={3}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={resolving ? "e.g. We corrected the year to 2023/24. Thanks!" : "e.g. This is the official paper; the answers are correct."}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void onConfirm(note.trim())}>
            {busy && <Loader2 className="mr-1 size-4 animate-spin" />}
            {resolving ? "Resolve" : "Dismiss"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
