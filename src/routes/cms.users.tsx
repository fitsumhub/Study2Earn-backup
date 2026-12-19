import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { adminListUsersFn, adminUpdateUserFn } from "@/lib/api/auth.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { ROLES, ROLE_HELP, ROLE_LABELS, roleCan, type Role } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import { ConfirmAction, EmptyRow, MiniPager, NativeSelect, Pill, SearchField, fmtDateTime, useDebounced } from "@/components/cms/cms-ui";
import { ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Search = { q?: string; role?: Role; page?: number };
type Row = Awaited<ReturnType<typeof load>>["items"][number];
const load = async (data: { query?: string; role?: Role; page?: number }) => unwrap(adminListUsersFn({ data: { ...data, pageSize: 25 } }));
const USERS_KEY = ["platform", "cms", "users"] as const;

export const Route = createFileRoute("/cms/users")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    q: typeof s.q === "string" ? s.q.slice(0, 100) : undefined,
    role: (ROLES as readonly string[]).includes(String(s.role)) ? (s.role as Role) : undefined,
    page: typeof s.page === "number" && s.page > 1 ? Math.floor(s.page) : undefined,
  }),
  head: () => ({ meta: [{ title: "Users | Study2Earn Studio" }] }),
  component: UsersPage,
});

function UsersPage() {
  const { user } = usePlatformSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/users" });
  const qc = useQueryClient();
  const allowed = !!user && roleCan(user.role, "users.manage");
  const [q, setQ] = useState(search.q ?? "");
  const dq = useDebounced(q.trim(), 300);
  useEffect(() => {
    if ((search.q ?? "") !== dq) void navigate({ search: (s) => ({ ...s, q: dq || undefined, page: undefined }), replace: true });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = search.page ?? 1;
  const list = useQuery({
    queryKey: [...USERS_KEY, search.q ?? "", search.role ?? "", page],
    queryFn: () => load({ query: search.q, role: search.role, page }),
    enabled: allowed,
    placeholderData: (p) => p,
  });
  const [busy, setBusy] = useState<string | null>(null);
  if (!user) return null;
  if (!allowed) return <NoAccess what="user management" />;

  const update = async (r: Row, patch: { role?: Role; status?: "active" | "suspended" }, done: string) => {
    setBusy(r.id);
    try {
      await unwrap(adminUpdateUserFn({ data: { userId: r.id, ...patch } }));
      toast.success(done);
      await qc.invalidateQueries({ queryKey: USERS_KEY });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <CmsPageHeader title="Users" description="Everyone with an account. Roles decide what people can do in the studio; suspending someone signs them out everywhere." />
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchField value={q} onChange={setQ} placeholder="Name or email…" label="Search users" className="min-w-0 flex-1 sm:max-w-sm" />
          <NativeSelect aria-label="Role" className="w-auto" value={search.role ?? ""} onChange={(e) => void navigate({ search: (s) => ({ ...s, role: (e.target.value || undefined) as Role | undefined, page: undefined }) })}>
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r].en}
              </option>
            ))}
          </NativeSelect>
        </div>
        <details className="mb-4 rounded-xl bg-slate-50 px-4 py-2 text-sm dark:bg-slate-800/50">
          <summary className="cursor-pointer font-semibold">What each role can do</summary>
          <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
            {ROLES.map((r) => (
              <li key={r}>
                <strong>{ROLE_LABELS[r].en}:</strong> {ROLE_HELP[r]}
              </li>
            ))}
          </ul>
        </details>
        {list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : !list.data ? (
          <Skeleton className="h-64 rounded-xl" />
        ) : list.data.items.length === 0 ? (
          <EmptyRow>No accounts match.</EmptyRow>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.data.items.map((r) => {
              const self = r.id === user.id;
              const suspended = r.status === "suspended";
              return (
                <li key={r.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 py-3", suspended && "opacity-70")}>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      <span className="truncate">{r.name}</span>
                      {self && <Pill tone="sky">You</Pill>}
                      {suspended && <Pill tone="red">Suspended</Pill>}
                    </p>
                    <p className="truncate text-sm text-slate-600 dark:text-slate-400">{r.email}</p>
                    <p className="text-xs text-slate-500">
                      Joined {fmtDateTime(r.created_at)}
                      {r.last_login_at ? ` · last signed in ${fmtDateTime(r.last_login_at)}` : " · never signed in"}
                      {r.university ? ` · ${r.university}` : ""}
                      {r.articles ? ` · ${r.articles} ${r.articles === 1 ? "article" : "articles"}` : ""}
                      {r.exams ? ` · ${r.exams} ${r.exams === 1 ? "paper" : "papers"}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {busy === r.id && <Loader2 className="size-4 animate-spin text-slate-400" aria-label="Saving" />}
                    <NativeSelect
                      aria-label={`Role for ${r.name}`}
                      className="w-40"
                      value={r.role}
                      disabled={self || busy === r.id}
                      title={self ? "You can't change your own role." : undefined}
                      onChange={(e) => {
                        const next = e.target.value as Role;
                        if (next !== r.role && window.confirm(`Make ${r.name} ${/^[aeiou]/i.test(ROLE_LABELS[next].en) ? "an" : "a"} ${ROLE_LABELS[next].en.toLowerCase()}?\n\n${ROLE_HELP[next]}`)) {
                          void update(r, { role: next }, `${r.name} is now ${ROLE_LABELS[next].en.toLowerCase()}.`);
                        }
                      }}
                    >
                      {ROLES.map((x) => (
                        <option key={x} value={x}>
                          {ROLE_LABELS[x].en}
                        </option>
                      ))}
                    </NativeSelect>
                    {!self &&
                      (suspended ? (
                        <Button size="sm" variant="outline" className="h-9" disabled={busy === r.id} onClick={() => void update(r, { status: "active" }, `${r.name} can sign in again.`)}>
                          Reactivate
                        </Button>
                      ) : (
                        <ConfirmAction
                          trigger={
                            <Button size="sm" variant="ghost" className="h-9 text-rose-600 hover:text-rose-700" disabled={busy === r.id}>
                              Suspend
                            </Button>
                          }
                          title={`Suspend ${r.name}?`}
                          description="They are signed out everywhere and can't sign in until you reactivate the account. Their content stays."
                          confirmLabel="Suspend"
                          destructive
                          onConfirm={() => update(r, { status: "suspended" }, `${r.name} is suspended.`)}
                        />
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {list.data && <MiniPager page={page} pageCount={list.data.pageCount} total={list.data.total} label="accounts" onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />}
      </Panel>
    </div>
  );
}
