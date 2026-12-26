/**
 * The admin console's view of real people and activity, read from the server. These replace the
 * sample students and events the console used to keep in the browser.
 */
import { useQuery } from "@tanstack/react-query";

import { useServerUser } from "@/hooks/use-server-account";
import type { AdminUser } from "@/lib/admin-types";
import { adminRecordsFn } from "@/lib/api/admin-stats.functions";
import { adminListUsersFn } from "@/lib/api/auth.functions";
import { unwrap } from "@/lib/api/client";
import { adminListBalancesFn } from "@/lib/api/money.functions";
import { roleCan } from "@/lib/platform/constants";

/** Under ["platform"], so anything that already refreshes platform data refreshes these too. */
export const ADMIN_KEY = ["platform", "admin"] as const;

const PAGE_SIZE = 100;
/** Up to 2,000 students; the screens search and sort them in the browser. */
const MAX_PAGES = 20;

const shortDate = (at: string | Date) =>
  new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function loadStudents(): Promise<AdminUser[]> {
  const balances = await unwrap(adminListBalancesFn());
  const xp = new Map(balances.map((b) => [b.id, b.balance]));
  const students: AdminUser[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const data = { role: "student" as const, page, pageSize: PAGE_SIZE };
    const res = await unwrap(adminListUsersFn({ data }));
    for (const u of res.items) {
      students.push({
        id: u.id,
        name: u.name,
        email: u.email,
        university: u.university || "Not set",
        program: u.department || "—",
        status: u.status === "suspended" ? "suspended" : "active",
        joined: shortDate(u.created_at),
        joinedAt: new Date(u.created_at).getTime(),
        xp: xp.get(u.id) ?? 0,
      });
    }
    if (page >= res.pageCount) break;
  }
  return students;
}

const NO_STUDENTS: AdminUser[] = [];

export function useAdminStudents() {
  const { user } = useServerUser();
  const query = useQuery({
    queryKey: [...ADMIN_KEY, "students"],
    queryFn: loadStudents,
    enabled: roleCan(user?.role, "users.manage"),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  return {
    students: query.data ?? NO_STUDENTS,
    loading: query.isPending,
    error: query.error,
  };
}

const NO_RECORDS = { attempts: [], reading: {}, events: [], joined: [] };

export function useAdminRecords() {
  const { user } = useServerUser();
  const query = useQuery({
    queryKey: [...ADMIN_KEY, "records"],
    queryFn: () => unwrap(adminRecordsFn()),
    enabled: roleCan(user?.role, "users.manage"),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  return {
    records: query.data ?? (NO_RECORDS as NonNullable<typeof query.data>),
    refresh: query.refetch,
    updatedAt: query.dataUpdatedAt,
  };
}
