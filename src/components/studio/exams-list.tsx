import { studioHref, useStudioGo, useStudioSearch } from "@/components/studio/studio-nav";
import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck, Building2, Clock, Download, Eye, Flag, Upload } from "lucide-react";
import { useEffect, useState } from "react";

import { ExamControlsPanel } from "@/components/studio/exam-controls";
import { ExamQuickReview } from "@/components/studio/exam-quick-review";
import { getUniversityLogo } from "@/lib/platform/university-logo";
import { getExamTaxonomyFn, listAdminExamsFn } from "@/lib/api/exams.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  EXAM_STATUS_LABELS,
  EXAM_TYPES,
  EXAM_TYPE_LABELS,
  roleCan,
  type ExamStatus,
  type ExamType,
} from "@/lib/platform/constants";
import { formatAcademicYear } from "@/lib/platform/text";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import {
  EmptyRow,
  MiniPager,
  NativeSelect,
  Pill,
  STATUS_TONE,
  SearchField,
  TabBar,
  fmtDateTime,
  useDebounced,
} from "@/components/cms/cms-ui";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Tab = ExamStatus | "trashed" | "all";
const TABS: Tab[] = ["pending", "verified", "rejected", "archived", "trashed", "all"];
const SORTS = ["newest", "oldest", "downloads", "views", "reports"] as const;
type Sort = (typeof SORTS)[number];

type Search = {
  status?: Tab;
  q?: string;
  page?: number;
  university?: string;
  type?: ExamType;
  reported?: boolean;
  sort?: Sort;
};

const parseSearch = (s: Record<string, unknown>): Search => ({
  status: TABS.includes(s.status as Tab) ? (s.status as Tab) : undefined,
  q: typeof s.q === "string" && s.q.trim() ? s.q.slice(0, 120) : undefined,
  page: Number(s.page) > 1 ? Math.floor(Number(s.page)) : undefined,
  university: typeof s.university === "string" && s.university ? s.university : undefined,
  type: (EXAM_TYPES as readonly string[]).includes(String(s.type))
    ? (s.type as ExamType)
    : undefined,
  reported:
    s.reported === true || s.reported === "true" || s.reported === 1 || s.reported === "1"
      ? true
      : undefined,
  sort: SORTS.includes(s.sort as Sort) ? (s.sort as Sort) : undefined,
});

const DAY = 86_400_000;

function waited(since: string): string {
  const days = Math.floor((Date.now() - Date.parse(since)) / DAY);
  return days < 1 ? "Submitted today" : `Waiting ${days} day${days === 1 ? "" : "s"}`;
}

function UniMark({ name }: { name: string | null }) {
  const src = getUniversityLogo({ name });
  return (
    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700">
      {src ? (
        <img src={src} alt="" className="size-full object-contain" />
      ) : (
        <Building2 className="size-5 text-slate-400" aria-hidden="true" />
      )}
    </span>
  );
}

const TAB_LABEL: Record<Tab, string> = {
  pending: "Waiting review",
  verified: "Published",
  rejected: "Sent back",
  archived: "Archived",
  trashed: "Trash",
  all: "All",
};

export function ExamsScreen() {
  const search = parseSearch(useStudioSearch());
  const go = useStudioGo("pastExams");
  const { user } = usePlatformSession();
  const [text, setText] = useState(search.q ?? "");
  const [reviewing, setReviewing] = useState<string | null>(null);
  const q = useDebounced(text, 350);
  const status: Tab = search.status ?? "pending";
  const set = (patch: Partial<Search>) => void go({ ...search, page: undefined, ...patch }, true);

  // Keep the URL in step with the debounced search box.
  useEffect(() => {
    if ((q || undefined) !== search.q) set({ q: q || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const allowed =
    !!user && (roleCan(user.role, "exam.manage") || roleCan(user.role, "submissions.review"));
  const list = useQuery({
    queryKey: [
      "platform",
      "cms",
      "exams",
      status,
      search.q ?? "",
      search.page ?? 1,
      search.university ?? "",
      search.type ?? "",
      !!search.reported,
      search.sort ?? "",
    ],
    queryFn: async () =>
      unwrap(
        listAdminExamsFn({
          data: {
            status,
            q: search.q,
            page: search.page ?? 1,
            pageSize: 20,
            university: search.university,
            type: search.type,
            reported: search.reported,
            sort: search.sort,
          },
        }),
      ),
    enabled: allowed,
    placeholderData: (p) => p,
  });
  const tax = useQuery({
    queryKey: ["platform", "exam-taxonomy"],
    queryFn: async () => unwrap(getExamTaxonomyFn()),
    enabled: allowed,
    staleTime: 300_000,
  });

  if (!user) return null;
  if (!allowed) return <NoAccess what="the past-exam queue" />;
  const data = list.data;

  return (
    <div>
      <CmsPageHeader
        title="Past exams"
        description="Check every submitted paper before it goes public: the right course, year and university, a readable PDF, and no duplicates."
        actions={
          <Button asChild variant="outline">
            <AppLink href="/past-exams/submit">
              <Upload className="size-4" /> Add a paper
            </AppLink>
          </Button>
        }
      />

      {!!user && roleCan(user.role, "academics.manage") && <ExamControlsPanel />}

      <TabBar
        value={status}
        onChange={(k) => set({ status: k === "pending" ? undefined : k })}
        tabs={TABS.map((k) => ({
          key: k,
          label: TAB_LABEL[k],
          count: !data
            ? undefined
            : k === "all"
              ? data.counts.pending +
                data.counts.verified +
                data.counts.rejected +
                data.counts.archived
              : data.counts[k as keyof typeof data.counts],
        }))}
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]">
        <SearchField
          value={text}
          onChange={setText}
          placeholder="Search title, course, code, submitter…"
        />
        <NativeSelect
          aria-label="University"
          value={search.university ?? ""}
          onChange={(e) => set({ university: e.target.value || undefined })}
          className="lg:w-48"
        >
          <option value="">All universities</option>
          {tax.data?.universities.map((u) => (
            <option key={u.id} value={u.slug}>
              {u.shortName ? `${u.shortName} — ${u.name}` : u.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Paper type"
          value={search.type ?? ""}
          onChange={(e) => set({ type: (e.target.value || undefined) as ExamType | undefined })}
          className="lg:w-40"
        >
          <option value="">All types</option>
          {EXAM_TYPES.map((t) => (
            <option key={t} value={t}>
              {EXAM_TYPE_LABELS[t].en}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Sort"
          value={search.sort ?? ""}
          onChange={(e) => set({ sort: (e.target.value || undefined) as Sort | undefined })}
          className="lg:w-40"
        >
          <option value="">{status === "pending" ? "Oldest first" : "Newest first"}</option>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="downloads">Most downloaded</option>
          <option value="views">Most viewed</option>
          <option value="reports">Most reported</option>
        </NativeSelect>
        <label className="flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm">
          <input
            type="checkbox"
            checked={!!search.reported}
            onChange={(e) => set({ reported: e.target.checked || undefined })}
            className="size-4 accent-sky-600"
          />
          Reported
        </label>
      </div>

      {list.isError && (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      )}
      {list.isPending && <Skeleton className="h-96 rounded-2xl" />}
      {data && (
        <Panel
          bodyClassName="p-0"
          className={cn(list.isFetching && list.isPlaceholderData && "opacity-60")}
        >
          {data.items.length === 0 ? (
            <div className="p-4">
              <EmptyRow>
                {status === "pending" && !search.q
                  ? "Nothing is waiting for review. Nice work! 🎉"
                  : "No papers match."}
              </EmptyRow>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((e) => (
                <li key={e.id} className="flex items-center gap-2 pr-3">
                  <AppLink
                    href={studioHref("pastExams", e.id)}
                    className="flex min-w-0 flex-1 flex-col gap-2 py-3 pl-4 transition hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center sm:gap-3"
                  >
                    <UniMark name={e.university} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Pill tone={STATUS_TONE[e.deleted ? "trashed" : e.status]}>
                          {e.deleted ? "In trash" : EXAM_STATUS_LABELS[e.status].en}
                        </Pill>
                        {e.access === "premium" && <Pill tone="violet">Premium</Pill>}
                        {e.hasAnswerFile && <Pill tone="green">Answer key</Pill>}
                        {e.status === "pending" && !e.deleted && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Clock className="size-3" aria-hidden="true" /> {waited(e.createdAt)}
                          </span>
                        )}
                        {e.reports > 0 && (
                          <Pill tone="red">
                            <Flag className="size-3" aria-hidden="true" /> {e.reports}
                          </Pill>
                        )}
                      </div>
                      <p className="mt-1 truncate font-semibold">{e.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {[
                          e.university,
                          e.department,
                          EXAM_TYPE_LABELS[e.examType].en,
                          formatAcademicYear(e.yearStart),
                          e.pageCount ? `${e.pageCount} pages` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {e.status === "rejected" && e.rejectReason && (
                        <p className="mt-1 line-clamp-1 text-xs text-rose-700 dark:text-rose-300">
                          Sent back: {e.rejectReason}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-4 text-xs text-slate-500 sm:w-64 sm:justify-end">
                      <span className="inline-flex items-center gap-1" title="Views">
                        <Eye className="size-3.5" aria-hidden="true" /> {e.views}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Downloads">
                        <Download className="size-3.5" aria-hidden="true" /> {e.downloads}
                      </span>
                      <span className="text-right">
                        {e.submitter
                          ? `by ${e.submitter.name}`
                          : e.uploaderName
                            ? `by ${e.uploaderName}`
                            : "staff"}
                        <br />
                        {fmtDateTime(e.createdAt)}
                      </span>
                    </div>
                  </AppLink>
                  {!e.deleted && (
                    <Button
                      size="sm"
                      variant={e.status === "pending" ? "default" : "outline"}
                      className="shrink-0 gap-1.5"
                      onClick={() => setReviewing(e.id)}
                    >
                      <BookOpenCheck className="size-4" />
                      {e.status === "pending" ? "Review" : "Preview"}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="px-4 pb-4">
            <MiniPager
              page={data.page}
              pageCount={data.pageCount}
              total={data.total}
              label="papers"
              onPage={(p) => void go({ ...search, page: p > 1 ? p : undefined })}
            />
          </div>
        </Panel>
      )}

      {reviewing && (
        <ExamQuickReview
          key={reviewing}
          id={reviewing}
          onClose={() => setReviewing(null)}
          // No jump to the next paper: its Approve button would appear right under
          // the pointer, and a second click would publish a paper nobody has read.
          onDecided={() => setReviewing(null)}
        />
      )}
    </div>
  );
}
