import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  MoreHorizontal,
  Pencil,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { statusStyles } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminUser } from "@/lib/admin-types";
import { cn } from "@/lib/utils";

type SortKey = "name" | "university" | "status" | "xp" | "joined";
type SortDir = "asc" | "desc";

const avatarTones = [
  "bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
  "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
];

function getInitials(name: string) {
  return (
    name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "ST"
  );
}

export function StudentsTable({
  users,
  loading = false,
  pageSize = 8,
  selectedIds = [],
  onSelectToggle,
  onSelectAll,
  onView,
  onEdit,
  onMessage,
  onSuspend,
  onApprove,
  onReactivate,
  onDelete,
  onAdjustPoints,
}: {
  users: AdminUser[];
  loading?: boolean;
  pageSize?: number;
  selectedIds?: string[];
  onSelectToggle?: (id: string) => void;
  onSelectAll?: (select: boolean) => void;
  onView: (u: AdminUser) => void;
  onEdit?: (u: AdminUser) => void;
  onMessage: (u: AdminUser) => void;
  onSuspend: (u: AdminUser) => void;
  onApprove: (id: string) => void;
  onReactivate: (id: string) => void;
  onDelete?: (id: string) => void;
  onAdjustPoints?: (u: AdminUser) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("xp");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);

  const toggleSort = (key: SortKey) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "xp" ? "desc" : "asc");
    }
  };

  const sortedUsers = useMemo(() => {
    const copy = [...users];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "xp") cmp = a.xp - b.xp;
      else if (sortKey === "name") cmp = a.name.localeCompare(b.name);
      else if (sortKey === "university") cmp = a.university.localeCompare(b.university);
      else if (sortKey === "status") cmp = a.status.localeCompare(b.status);
      else cmp = (a.joinedAt ?? 0) - (b.joinedAt ?? 0);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [users, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedUsers.slice(start, start + pageSize);
  }, [sortedUsers, safePage, pageSize]);

  if (loading) {
    return (
      <div className="space-y-2 py-2" aria-busy="true" aria-label="Loading students">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-12 w-full rounded-xl bg-muted/60" />
        ))}
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center">
        <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-muted text-slate-400">
          <Users className="size-5" />
        </div>
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          No matching students found
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Try clearing your active search filter or switching status tabs.
        </p>
      </div>
    );
  }

  const allSelected =
    paginatedUsers.length > 0 && paginatedUsers.every((u) => selectedIds.includes(u.id));
  const someSelected = paginatedUsers.some((u) => selectedIds.includes(u.id)) && !allSelected;

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="ml-1 size-3 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="ml-1 size-3 text-sky-600 dark:text-sky-400" />
    ) : (
      <ArrowDown className="ml-1 size-3 text-sky-600 dark:text-sky-400" />
    );
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-2xl border border-border/90 bg-card/60 shadow-2xs">
        <Table className="min-w-[560px]">
          <TableHeader className="bg-slate-50/90 dark:bg-slate-900/70">
            <TableRow>
              {onSelectToggle && (
                <TableHead className="w-11 text-center">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={(checked) => onSelectAll?.(checked === true)}
                    aria-label="Select all"
                  />
                </TableHead>
              )}
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("name")}
                  className="inline-flex items-center text-xs font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer focus-visible:rounded-md"
                >
                  Student
                  <SortIcon col="name" />
                </button>
              </TableHead>
              <TableHead className="hidden md:table-cell">
                <button
                  type="button"
                  onClick={() => toggleSort("university")}
                  className="inline-flex items-center text-xs font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer focus-visible:rounded-md"
                >
                  University
                  <SortIcon col="university" />
                </button>
              </TableHead>
              <TableHead className="hidden lg:table-cell">Program</TableHead>
              <TableHead className="hidden xl:table-cell">
                <button
                  type="button"
                  onClick={() => toggleSort("joined")}
                  className="inline-flex items-center text-xs font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer focus-visible:rounded-md"
                >
                  Registered
                  <SortIcon col="joined" />
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort("status")}
                  className="inline-flex items-center text-xs font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer focus-visible:rounded-md"
                >
                  Status
                  <SortIcon col="status" />
                </button>
              </TableHead>
              <TableHead className="text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("xp")}
                  className="inline-flex items-center justify-end text-xs font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer focus-visible:rounded-md"
                >
                  XP
                  <SortIcon col="xp" />
                </button>
              </TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedUsers.map((user, idx) => {
              const isSelected = selectedIds.includes(user.id);
              const tone = avatarTones[idx % avatarTones.length];
              return (
                <TableRow
                  key={user.id}
                  data-state={isSelected ? "selected" : undefined}
                  className="transition-colors hover:bg-sky-50/45 dark:hover:bg-sky-950/20 data-[state=selected]:bg-sky-500/8"
                >
                  {onSelectToggle && (
                    <TableCell className="text-center">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => onSelectToggle(user.id)}
                        aria-label={`Select ${user.name}`}
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <button
                      type="button"
                      className="flex items-center gap-2.5 text-left hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer focus-visible:rounded-lg"
                      onClick={() => onView(user)}
                    >
                      <Avatar className="size-8 shrink-0 border border-border">
                        <AvatarFallback className={cn("text-[11px] font-bold", tone)}>
                          {getInitials(user.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {user.name}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {user.email ?? user.id}
                          <span className="xl:hidden"> · {user.joined}</span>
                        </p>
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="hidden text-xs text-slate-600 dark:text-slate-300 md:table-cell">
                    {user.university}
                  </TableCell>
                  <TableCell className="hidden text-xs text-slate-600 dark:text-slate-300 lg:table-cell">
                    {user.program}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-slate-500 dark:text-slate-400 xl:table-cell">
                    {user.joined}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "inline-flex items-center gap-1.5 capitalize text-[11px] font-semibold",
                        statusStyles[user.status],
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          user.status === "active"
                            ? "bg-emerald-500"
                            : user.status === "pending"
                              ? "bg-amber-500"
                              : "bg-rose-500",
                        )}
                      />
                      {user.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {user.xp > 0 ? user.xp.toLocaleString() : "—"}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`Actions for ${user.name}`}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {onEdit && (
                          <DropdownMenuItem onClick={() => onEdit(user)}>
                            <Pencil className="mr-2 size-4" />
                            Edit student
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => onView(user)}>
                          View profile
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onMessage(user)}>
                          Send message
                        </DropdownMenuItem>
                        {onAdjustPoints && (
                          <DropdownMenuItem onClick={() => onAdjustPoints(user)}>
                            <Coins className="mr-2 size-4" />
                            Adjust points
                          </DropdownMenuItem>
                        )}
                        {user.status === "pending" && (
                          <DropdownMenuItem onClick={() => onApprove(user.id)}>
                            <UserCheck className="mr-2 size-4" />
                            Approve account
                          </DropdownMenuItem>
                        )}
                        {user.status === "suspended" && (
                          <DropdownMenuItem onClick={() => onReactivate(user.id)}>
                            <UserCheck className="mr-2 size-4" />
                            Reactivate account
                          </DropdownMenuItem>
                        )}
                        {user.status !== "suspended" && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => onSuspend(user)}
                            >
                              Suspend account
                            </DropdownMenuItem>
                          </>
                        )}
                        {onDelete && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => onDelete(user.id)}
                            >
                              <Trash2 className="mr-2 size-4" />
                              Delete student
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Showing{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedUsers.length)}
            </strong>{" "}
            of <strong className="text-slate-800 dark:text-slate-200">{sortedUsers.length}</strong>{" "}
            students
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="size-3.5" />
              Prev
            </Button>
            <span className="font-mono text-[11px] px-1.5">
              {safePage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
