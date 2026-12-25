import { useState, useEffect } from "react";
import { Ban, CheckCircle2, Users, X } from "lucide-react";

import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { StudentsTable } from "@/components/admin/students-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import type { UserStatus } from "@/lib/admin-types";
import { errorMessage } from "@/lib/api/client";

export function StudentsSection({ admin, full }: { admin: AdminDashboardState; full?: boolean }) {
  const {
    filteredUsers,
    users,
    searchQuery,
    setSearchQuery,
    setProfileUser,
    setMessageUser,
    setSuspendUser,
    setAdjustPointsUser,
    updateUserStatus,
    bulkUpdateUserStatus,
    usersLoading,
    usersError,
  } = admin;
  const [statusFilter, setStatusFilter] = useState<UserStatus | "all">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const statusCounts = {
    all: users.length,
    active: users.filter((u) => u.status === "active").length,
    suspended: users.filter((u) => u.status === "suspended").length,
  };

  const displayed =
    statusFilter === "all" ? filteredUsers : filteredUsers.filter((u) => u.status === statusFilter);

  useEffect(() => {
    setSelectedIds([]);
  }, [statusFilter, searchQuery]);

  const handleSelectToggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handleSelectAll = (select: boolean) => {
    setSelectedIds(select ? displayed.map((u) => u.id) : []);
  };

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Scholar Directory"
        eyebrowIcon={Users}
        title="Students"
        description="Student accounts on the server: see XP balances, send a notice, or suspend and reactivate access."
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {statusCounts.active} Active Scholars
            </span>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <AdminKpiCard
          label="All Students"
          value={statusCounts.all}
          sub="Registered scholars"
          icon={Users}
          accent="blue"
          active={statusFilter === "all"}
          onClick={() => setStatusFilter("all")}
        />
        <AdminKpiCard
          label="Active"
          value={statusCounts.active}
          sub="Can sign in"
          icon={CheckCircle2}
          accent="emerald"
          active={statusFilter === "active"}
          onClick={() => setStatusFilter("active")}
        />
        <AdminKpiCard
          label="Suspended"
          value={statusCounts.suspended}
          sub="Restricted access"
          icon={Ban}
          accent="rose"
          active={statusFilter === "suspended"}
          onClick={() => setStatusFilter("suspended")}
        />
      </div>

      <div className="md:hidden w-full max-w-sm">
        <Input
          placeholder="Search students…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="border-border bg-card rounded-xl"
        />
      </div>

      {selectedIds.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-sky-500/40 bg-card/95 backdrop-blur-md p-3.5 shadow-2xl flex flex-wrap items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <p className="text-sm font-semibold text-slate-900 dark:text-white ml-2 tabular-nums">
            {selectedIds.length} selected
          </p>
          <div className="flex-1" />
          <Button
            size="sm"
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
            onClick={() => {
              bulkUpdateUserStatus(selectedIds, "active");
              setSelectedIds([]);
            }}
          >
            <CheckCircle2 className="mr-2 size-4" />
            Reactivate
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
            onClick={() => {
              bulkUpdateUserStatus(selectedIds, "suspended");
              setSelectedIds([]);
            }}
          >
            <Ban className="mr-2 size-4" />
            Suspend
          </Button>
          <div className="h-4 w-px bg-border mx-1" />
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setSelectedIds([])}
            className="size-8 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            aria-label="Clear selection"
          >
            <X className="size-4" />
          </Button>
        </div>
      )}

      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardHeader>
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            {full ? "All students" : "Students"}
          </CardTitle>
          <CardDescription>
            {displayed.length} student{displayed.length !== 1 ? "s" : ""}
            {searchQuery ? ` matching "${searchQuery}"` : ""}
            {statusFilter !== "all" ? ` · ${statusFilter}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {usersError ? (
            <p role="alert" className="mb-3 text-sm text-destructive">
              Couldn&apos;t load the accounts. {errorMessage(usersError)}
            </p>
          ) : null}
          <StudentsTable
            users={displayed}
            loading={usersLoading}
            selectedIds={selectedIds}
            onSelectToggle={handleSelectToggle}
            onSelectAll={handleSelectAll}
            onView={setProfileUser}
            onMessage={setMessageUser}
            onSuspend={setSuspendUser}
            onApprove={(id) => updateUserStatus(id, "active")}
            onReactivate={(id) => updateUserStatus(id, "active")}
            onAdjustPoints={setAdjustPointsUser}
          />
        </CardContent>
      </Card>
    </div>
  );
}
