import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { listAuditFn } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { roleCan } from "@/lib/platform/constants";
import { CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import { EmptyRow, MiniPager, NativeSelect, SearchField, fmtDateTime, useDebounced } from "@/components/cms/cms-ui";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Search = { actor?: string; type?: string; action?: string; page?: number };

const ENTITY_TYPES: Array<[string, string]> = [
  ["article", "Articles"],
  ["exam", "Past exams"],
  ["comment", "Comments"],
  ["report", "Reports"],
  ["user", "Users"],
  ["file", "Media"],
  ["promotion", "Promotions"],
  ["redirect", "Redirects"],
  ["setting", "Settings"],
  ["category", "Categories"],
  ["tag", "Tags"],
  ["author", "Authors"],
  ["university", "Universities"],
  ["department", "Departments"],
  ["course", "Courses"],
];
const ACTIONS: Array<[string, string]> = [
  ["auth.", "Sign-ins & passwords"],
  ["user.", "Account changes"],
  ["article.", "Article actions"],
  ["exam.", "Exam actions"],
  ["comment.", "Comment moderation"],
  ["settings.", "Settings changes"],
  ["promotion.", "Promotions"],
  ["redirect.", "Redirects"],
  ["taxonomy.", "Taxonomy"],
  ["file.", "Media"],
];

export const Route = createFileRoute("/cms/audit")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    actor: typeof s.actor === "string" ? s.actor.slice(0, 80) : undefined,
    type: typeof s.type === "string" && ENTITY_TYPES.some(([k]) => k === s.type) ? s.type : undefined,
    action: typeof s.action === "string" && ACTIONS.some(([k]) => k === s.action) ? s.action : undefined,
    page: typeof s.page === "number" && s.page > 1 ? Math.floor(s.page) : undefined,
  }),
  head: () => ({ meta: [{ title: "Audit log | Study2Earn Studio" }] }),
  component: AuditPage,
});

/** Where an entry's subject can be opened, when it still has a page. */
function hrefFor(type: string | null, id: string | null): string | null {
  if (!type || !id) return null;
  if (type === "article") return `/cms/articles/${id}`;
  if (type === "exam") return `/cms/exams/${id}`;
  return null;
}

function AuditPage() {
  const { user } = usePlatformSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/audit" });
  const allowed = !!user && roleCan(user.role, "audit.view");
  const [actor, setActor] = useState(search.actor ?? "");
  const da = useDebounced(actor.trim(), 300);
  useEffect(() => {
    if ((search.actor ?? "") !== da) void navigate({ search: (s) => ({ ...s, actor: da || undefined, page: undefined }), replace: true });
  }, [da]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = search.page ?? 1;
  const list = useQuery({
    queryKey: ["platform", "cms", "audit", search],
    queryFn: async () => unwrap(listAuditFn({ data: { page, actor: search.actor ?? null, entityType: search.type ?? null, action: search.action ?? null } })),
    enabled: allowed,
    placeholderData: (p) => p,
  });
  if (!user) return null;
  if (!allowed) return <NoAccess what="the audit log" />;

  return (
    <div>
      <CmsPageHeader title="Audit log" description="Every sign-in, permission change, publication, moderation decision and settings change — who did it and when. Entries can't be edited or deleted from here." />
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchField value={actor} onChange={setActor} placeholder="Person…" label="Filter by person" className="min-w-0 flex-1 sm:max-w-xs" />
          <NativeSelect aria-label="What changed" className="w-auto" value={search.type ?? ""} onChange={(e) => void navigate({ search: (s) => ({ ...s, type: e.target.value || undefined, page: undefined }) })}>
            <option value="">Everything</option>
            {ENTITY_TYPES.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label="Kind of action" className="w-auto" value={search.action ?? ""} onChange={(e) => void navigate({ search: (s) => ({ ...s, action: e.target.value || undefined, page: undefined }) })}>
            <option value="">All actions</option>
            {ACTIONS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        {list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : !list.data ? (
          <Skeleton className="h-64 rounded-xl" />
        ) : list.data.items.length === 0 ? (
          <EmptyRow>No entries match.</EmptyRow>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3 font-semibold">When</th>
                  <th className="py-2 pr-3 font-semibold">Who</th>
                  <th className="py-2 pr-3 font-semibold">Action</th>
                  <th className="py-2 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((e) => {
                  const href = hrefFor(e.entityType, e.entityId);
                  return (
                    <tr key={e.id} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800">
                      <td className="whitespace-nowrap py-2 pr-3 tabular-nums text-slate-500">{fmtDateTime(e.at)}</td>
                      <td className="max-w-[12rem] truncate py-2 pr-3">{e.actor ?? "System"}</td>
                      <td className="whitespace-nowrap py-2 pr-3 font-mono text-xs">{e.action}</td>
                      <td className="py-2 text-slate-700 dark:text-slate-300">
                        {href ? (
                          <AppLink href={href} className="text-sky-700 hover:underline dark:text-sky-300">
                            {e.summary || e.entityId}
                          </AppLink>
                        ) : (
                          e.summary || "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <MiniPager page={page} pageCount={list.data.pageCount} total={list.data.total} label="entries" onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />}
      </Panel>
    </div>
  );
}
