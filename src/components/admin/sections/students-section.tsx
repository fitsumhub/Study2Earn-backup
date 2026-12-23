import { useState, useEffect } from "react";
import { Ban, CheckCircle2, Clock, Trash2, UserPlus, Users, X } from "lucide-react";

import { AccountXpCard } from "@/components/admin/account-xp-card";
import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { StudentsTable } from "@/components/admin/students-table";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import type { UserStatus } from "@/lib/admin-types";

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
    openQuickAction,
    openEdit,
    deleteStudent,
    bulkUpdateUserStatus,
    bulkDeleteStudents,
  } = admin;
  const [statusFilter, setStatusFilter] = useState<UserStatus | "all">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const statusCounts = {
    all: users.length,
    active: users.filter((u) => u.status === "active").length,
    pending: users.filter((u) => u.status === "pending").length,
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
        title="Students & Onboarding Queue"
        description="Approve campus accounts, audit XP balances, send notices, or manage scholar privileges in real time."
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {statusCounts.active} Active Scholars
            </span>
            {statusCounts.pending > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                <span className="size-1.5 rounded-full bg-amber-400 animate-pulse" />
                {statusCounts.pending} Pending Review
              </span>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {statusCounts.pending > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="h-9 gap-1.5 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white text-xs font-semibold cursor-pointer"
                onClick={admin.approveAllPendingStudents}
              >
                <CheckCircle2 className="size-3.5 text-emerald-300" />
                Approve Pending ({statusCounts.pending})
              </Button>
            )}
            <Button
              size="sm"
              className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
              onClick={() => openQuickAction("addStudent")}
            >
              <UserPlus className="size-4" />
              Add student
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
          sub="Verified accounts"
          icon={CheckCircle2}
          accent="emerald"
          active={statusFilter === "active"}
          onClick={() => setStatusFilter("active")}
        />
        <AdminKpiCard
          label="Pending"
          value={statusCounts.pending}
          sub={statusCounts.pending > 0 ? "Awaiting approval" : "Verification queue clear"}
          icon={Clock}
          accent="amber"
          pulseDot={statusCounts.pending > 0}
          active={statusFilter === "pending"}
          onClick={() => setStatusFilter("pending")}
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
            Approve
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
          <Button
            size="sm"
            variant="outline"
            className="border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            onClick={() => setConfirmBulkDelete(true)}
          >
            <Trash2 className="mr-2 size-4" />
            Delete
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

      <AccountXpCard onAdjust={setAdjustPointsUser} />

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
          <StudentsTable
            users={displayed}
            selectedIds={selectedIds}
            onSelectToggle={handleSelectToggle}
            onSelectAll={handleSelectAll}
            onView={setProfileUser}
            onEdit={(user) => openEdit({ type: "student", item: user })}
            onMessage={setMessageUser}
            onSuspend={setSuspendUser}
            onApprove={(id) => updateUserStatus(id, "active")}
            onReactivate={(id) => updateUserStatus(id, "active")}
            onDelete={deleteStudent}
            onAdjustPoints={setAdjustPointsUser}
          />
        </CardContent>
      </Card>

      <AlertDialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedIds.length} student account{selectedIds.length === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the selected scholar profile
              {selectedIds.length === 1 ? "" : "s"} from the directory and cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                bulkDeleteStudents(selectedIds);
                setSelectedIds([]);
                setConfirmBulkDelete(false);
              }}
            >
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
