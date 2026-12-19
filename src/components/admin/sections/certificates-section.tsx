import { useMemo, useState } from "react";
import {
  Award,
  Check,
  CheckCircle2,
  Eye,
  FileCheck2,
  GraduationCap,
  Layers,
  Lock,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { CertificateDialog } from "@/components/admin/sections/certificate-dialog";
import { CertificateView } from "@/components/certificates/CertificateView";
import { useCertificatesCatalog } from "@/hooks/use-certificates-catalog";
import type { ManagedCertificate } from "@/lib/certificate-store";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "active" | "paused";

export function CertificatesAdminSection() {
  const {
    certificates,
    globalEnabled,
    toggleGlobalEnabled,
    setGlobalEnabled,
    toggleActive,
    save,
    remove,
    reset,
  } = useCertificatesCatalog();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");
  const [editingCert, setEditingCert] = useState<ManagedCertificate | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [previewCert, setPreviewCert] = useState<ManagedCertificate | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<ManagedCertificate | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const activeCount = useMemo(
    () => certificates.filter((c) => c.active !== false).length,
    [certificates],
  );
  const pausedCount = certificates.length - activeCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return certificates.filter((cert) => {
      if (filter === "active" && cert.active === false) return false;
      if (filter === "paused" && cert.active !== false) return false;
      if (!q) return true;
      return (
        cert.title.toLowerCase().includes(q) ||
        cert.subtitle.toLowerCase().includes(q) ||
        cert.categoryLabel.toLowerCase().includes(q) ||
        cert.tier.toLowerCase().includes(q)
      );
    });
  }, [certificates, filter, search]);

  const handleToggleGlobal = () => {
    const nextState = !globalEnabled;
    toggleGlobalEnabled();
    if (nextState) {
      toast.success("Certificates Feature is now LIVE for all students!");
    } else {
      toast.warning("Certificates Feature has been PAUSED. Hidden from students on /rewards.");
    }
  };

  const handleToggleSingle = (cert: ManagedCertificate) => {
    const next = toggleActive(cert.id);
    if (next) {
      toast.success(`"${cert.title}" is now ACTIVE and issuing.`);
    } else {
      toast.info(`"${cert.title}" has been PAUSED.`);
    }
  };

  const handleSaveCert = (cert: ManagedCertificate) => {
    save(cert);
    toast.success(`Certificate "${cert.title}" saved successfully!`);
  };

  const handleDeleteConfirmed = () => {
    if (!deleteCandidate) return;
    remove(deleteCandidate.id);
    toast.info(`Certificate "${deleteCandidate.title}" removed.`);
    setDeleteCandidate(null);
  };

  const handleResetConfirmed = () => {
    reset();
    toast.success("Certificates catalog reset to official defaults.");
    setResetDialogOpen(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-300">
      {/* ── Global ON / OFF Feature Controller Banner ── */}
      <AdminSectionBanner
        variant="surface"
        eyebrow="Credentials Engine"
        eyebrowIcon={Award}
        title="Global Certificates Control"
        description={
          globalEnabled
            ? "Students can view, unlock, and download academic certificates on /rewards based on their study hours, question counts, and exam completions."
            : "The Certificates tab is temporarily disabled and hidden from students across the platform."
        }
        badges={
          <Badge
            variant="outline"
            className={cn(
              "font-semibold uppercase text-[10px]",
              globalEnabled
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
            )}
          >
            <span
              className={cn(
                "mr-1.5 inline-block size-1.5 rounded-full",
                globalEnabled ? "bg-emerald-500" : "bg-amber-500",
              )}
            />
            {globalEnabled ? "Feature Online" : "Feature Paused"}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-2">
            <Label
              htmlFor="global-cert-switch"
              className="text-xs font-semibold text-slate-900 dark:text-white cursor-pointer select-none"
            >
              {globalEnabled ? "System ON" : "System OFF"}
            </Label>
            <Switch
              id="global-cert-switch"
              checked={globalEnabled}
              onCheckedChange={handleToggleGlobal}
            />
          </div>
        }
      />

      {/* ── KPI Stat Cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminKpiCard
          label="Total Credentials"
          value={certificates.length}
          sub="Across all academic tiers"
          icon={Award}
          accent="blue"
        />
        <AdminKpiCard
          label="Live & Issuing"
          value={activeCount}
          sub="Claimable by students"
          icon={CheckCircle2}
          accent="emerald"
        />
        <AdminKpiCard
          label="Paused / Inactive"
          value={pausedCount}
          sub="Hidden from student view"
          icon={Lock}
          accent="amber"
        />
        <AdminKpiCard
          label="Issuance Authority"
          value="MoE Alliance"
          sub="Official digital signatures"
          icon={GraduationCap}
          accent="slate"
        />
      </div>

      {/* ── Toolbar: Search, Filters & Actions ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm w-full">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search certificates by title, tier, or domain…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-8 text-sm bg-card border-border"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AdminSegmentedControl
            value={filter}
            onChange={setFilter}
            options={[
              { key: "all", label: "All", count: certificates.length },
              { key: "active", label: "Active", count: activeCount },
              { key: "paused", label: "Paused", count: pausedCount },
            ]}
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 rounded-xl border-border bg-card cursor-pointer"
            onClick={() => setResetDialogOpen(true)}
            title="Reset certificates to default configuration"
          >
            <RotateCcw className="size-3.5" />
            Defaults
          </Button>

          <Button
            type="button"
            size="sm"
            className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold shadow-sm cursor-pointer"
            onClick={() => {
              setEditingCert(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" />
            New Certificate
          </Button>
        </div>
      </div>

      {/* ── Certificates Grid ── */}
      {filtered.length === 0 ? (
        <AdminEmptyState
          icon={Award}
          title="No matching certificates"
          description="Adjust your search term or status filter, or issue a new certificate tier."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((cert) => {
            const isActive = cert.active !== false;
            const formattedTarget =
              cert.requirement.type === "study-seconds"
                ? Math.max(1, Math.round(cert.requirement.target / 3600))
                : cert.requirement.target;

            return (
              <Card
                key={cert.id}
                className={cn(
                  "admin-3d-card admin-3d-card-hover group relative overflow-hidden bg-card rounded-2xl",
                  !isActive && "opacity-75 border-dashed",
                )}
              >
                {/* Top accent foil bar */}
                <div
                  className="h-1.5 w-full"
                  style={{ backgroundColor: cert.themeColor.accent }}
                />

                <CardContent className="p-5 flex flex-col h-[calc(100%-6px)] justify-between space-y-4">
                  {/* Header row: Category & On/Off switch */}
                  <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="text-[10px] font-bold">
                        {cert.tier}
                      </Badge>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {cert.categoryLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "text-[10px] font-bold uppercase",
                          isActive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-400",
                        )}
                      >
                        {isActive ? "ON" : "OFF"}
                      </span>
                      <Switch
                        checked={isActive}
                        onCheckedChange={() => handleToggleSingle(cert)}
                        aria-label={`Toggle ${cert.title}`}
                      />
                    </div>
                  </div>

                  {/* Title & Requirement */}
                  <div className="space-y-1">
                    <h4 className="font-serif text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {cert.title}
                    </h4>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {cert.subtitle}
                    </p>
                  </div>

                  {/* Requirement Threshold Card */}
                  <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 text-muted-foreground font-medium text-[11px]">
                      <span>Threshold Requirement:</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {cert.requirement.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        Target: {formattedTarget.toLocaleString()} {cert.requirement.unit}
                      </span>
                      <span className="font-mono text-[10px] font-semibold">{cert.id}</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between border-t border-border pt-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 h-8 cursor-pointer"
                      onClick={() => setPreviewCert(cert)}
                    >
                      <Eye className="size-3.5" />
                      Preview
                    </Button>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 h-8 cursor-pointer"
                        onClick={() => {
                          setEditingCert(cert);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-slate-400 hover:text-destructive cursor-pointer"
                        aria-label={`Delete ${cert.title}`}
                        onClick={() => setDeleteCandidate(cert)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ── Dialogs ── */}

      {/* Edit / Create Dialog */}
      <CertificateDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        certificate={editingCert}
        onSave={handleSaveCert}
      />

      {/* Preview Dialog */}
      {previewCert && (
        <Dialog open={!!previewCert} onOpenChange={(open) => !open && setPreviewCert(null)}>
          <DialogContent className="max-w-4xl p-6 sm:p-8 max-h-[92vh] overflow-y-auto">
            <DialogHeader className="mb-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  {previewCert.tier}
                </span>
                <DialogTitle className="font-serif text-xl sm:text-2xl font-bold text-brand-navy">
                  Admin Preview: {previewCert.title}
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs sm:text-sm text-slate-500">
                This is how the verifiable certificate renders for students once unlocked.
              </DialogDescription>
            </DialogHeader>

            <CertificateView
              template={previewCert}
              studentName="Sample Student Name"
              university="Addis Ababa University"
              metricValue={previewCert.requirement.label}
              userId="sample-preview-id"
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteCandidate}
        onOpenChange={(open) => !open && setDeleteCandidate(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Certificate?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove &quot;{deleteCandidate?.title}&quot;? Students will no
              longer be able to view or claim this credential.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirmed}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Confirmation */}
      <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset Certificates to Default?</AlertDialogTitle>
            <AlertDialogDescription>
              This will restore all default certificates (Study Time, Question Solver, Freshman Core, MoE National, Iron Mind, Financial Markets) and enable the feature globally.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleResetConfirmed}>
              Reset to Defaults
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
