import { useRef, type MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";

import { CertificateView } from "@/components/certificates/CertificateView";
import {
  CATEGORY_ICONS,
  certificateStatus,
  remainingLabel,
  type ModalTab,
} from "@/components/certificates/certificate-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import type { EvaluatedCertificate, EvaluatedCriterion } from "@/lib/certificate-evaluation";
import { cn } from "@/lib/utils";

interface CertificateDetailDialogProps {
  item: EvaluatedCertificate | null;
  tab: ModalTab;
  onTabChange: (tab: ModalTab) => void;
  onClose: () => void;
  onClaim: (e: MouseEvent) => void;
  studentName: string;
  university: string;
  onStudentNameChange: (value: string) => void;
  onUniversityChange: (value: string) => void;
  userId?: string;
  /** Long-form claim date; only meaningful for claimed credentials. */
  issueDate?: string;
}

function RequirementCard({
  crit,
  index,
  onNavigate,
}: {
  crit: EvaluatedCriterion;
  index: number;
  onNavigate: () => void;
}) {
  const remaining = remainingLabel(crit);
  return (
    <div
      className={cn(
        "flex flex-col gap-3.5 rounded-2xl border p-4",
        crit.met
          ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-800/70 dark:bg-emerald-950/30"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-black",
            crit.met ? "bg-emerald-600 text-white" : "bg-slate-900/[0.07] dark:bg-white/10",
          )}
        >
          {crit.met ? <Check className="size-3.5" /> : index + 1}
        </span>
        <span className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {crit.source}
        </span>
        {crit.met ? (
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Lock className="size-3.5 shrink-0 text-slate-400" />
        )}
      </div>

      <p className="text-sm font-bold leading-snug text-slate-800 dark:text-slate-100">
        {crit.label}
      </p>

      <div className="mt-auto space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "font-serif text-2xl font-black leading-none tabular-nums",
              crit.met
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-slate-900 dark:text-white",
            )}
          >
            {crit.currentDisplay}
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            of {crit.targetDisplay}
          </span>
        </div>
        <Progress
          value={crit.percent}
          className={cn(
            "h-2 bg-slate-200/80 dark:bg-slate-800",
            crit.met ? "[&>div]:bg-emerald-500" : "[&>div]:bg-sky-500",
          )}
        />
        {crit.met ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            <Check className="size-3.5" />
            Requirement satisfied
          </span>
        ) : (
          <>
            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {remaining}
            </p>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="mt-1 w-full justify-between rounded-xl text-xs font-bold"
            >
              <Link to={crit.actionTo as "/library"} onClick={onNavigate}>
                <span>{crit.actionLabel}</span>
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export function CertificateDetailDialog({
  item,
  tab,
  onTabChange,
  onClose,
  onClaim,
  studentName,
  university,
  onStudentNameChange,
  onUniversityChange,
  userId,
  issueDate,
}: CertificateDetailDialogProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  if (!item) return null;

  const { template: cert, criteria, metCount, totalCriteria, percent, nextMissingCriterion } = item;
  const status = certificateStatus(item);
  const accent = cert.themeColor.accent;
  const Emblem = CATEGORY_ICONS[cert.category] ?? Award;

  const tabClass = (active: boolean) =>
    cn(
      "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition",
      active
        ? "bg-white text-sky-700 shadow-xs dark:bg-slate-800 dark:text-white"
        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        ref={contentRef}
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          // Land on the dialog itself, not on the first tab (which would draw a focus ring on it).
          e.preventDefault();
          contentRef.current?.focus();
        }}
        className="flex max-h-[92vh] max-w-5xl flex-col gap-0 overflow-y-auto p-0 focus-visible:outline-none sm:overflow-hidden"
      >
        {/* ── Header ── */}
        <div
          className="shrink-0 border-b border-slate-200 dark:border-slate-800"
          style={{ backgroundImage: `linear-gradient(135deg, ${accent}22 0%, transparent 55%)` }}
        >
          <div className="flex items-start gap-4 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
            <div
              className="hidden size-14 shrink-0 items-center justify-center rounded-2xl border-2 bg-white shadow-sm sm:flex dark:bg-slate-900"
              style={{ borderColor: accent }}
            >
              <Emblem className="size-7" style={{ color: accent }} />
            </div>
            <div className="min-w-0 flex-1 space-y-2 pr-8">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full border px-2.5 py-0.5 text-xs font-bold text-slate-700"
                  style={{ borderColor: `${accent}66`, backgroundColor: `${accent}1a` }}
                >
                  {cert.tier}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  +{cert.rewardXp} XP Honor Bonus
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-bold",
                    status === "claimed" &&
                      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
                    status === "ready" &&
                      "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
                    status === "progress" &&
                      "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
                  )}
                >
                  {status === "claimed"
                    ? "Verified & Claimed"
                    : status === "ready"
                      ? "Unlocked — Ready to Claim"
                      : `${metCount}/${totalCriteria} Criteria Met (${percent}%)`}
                </span>
              </div>
              <DialogTitle className="font-serif text-xl font-bold leading-tight text-slate-900 sm:text-2xl dark:text-white">
                {cert.title}
              </DialogTitle>
              <DialogDescription className="sr-only text-xs leading-relaxed text-slate-500 sm:not-sr-only sm:text-sm dark:text-slate-400">
                {cert.subtitle} — Verified by the Study2Earn Higher Education Academic Alliance.
              </DialogDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3.5 sm:px-7">
            <div
              role="group"
              aria-label="Credential details"
              className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                aria-pressed={tab === "requirements"}
                onClick={() => onTabChange("requirements")}
                className={tabClass(tab === "requirements")}
              >
                <Target className="size-3.5" />
                <span>
                  <span className="sm:hidden">Requirements</span>
                  <span className="hidden sm:inline">Requirements &amp; Action Plan</span> (
                  {metCount}/{totalCriteria})
                </span>
              </button>
              <button
                type="button"
                aria-pressed={tab === "diploma"}
                onClick={() => onTabChange("diploma")}
                className={tabClass(tab === "diploma")}
              >
                <Award className="size-3.5" />
                <span>
                  <span className="sm:hidden">{item.claimed ? "Certificate" : "Diploma"}</span>
                  <span className="hidden sm:inline">
                    {item.claimed ? "Official Certificate & Print" : "Diploma Specimen"}
                  </span>
                </span>
              </button>
            </div>

            {status === "ready" && (
              <Button
                type="button"
                size="sm"
                className="rounded-xl bg-brand-gold text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400"
                onClick={onClaim}
              >
                <Sparkles className="size-3.5" />
                Claim Credential (+{cert.rewardXp} XP)
              </Button>
            )}
          </div>
        </div>

        {/* ── Body ── */}
        <div className="px-5 py-5 sm:min-h-0 sm:flex-1 sm:overflow-y-auto sm:px-7">
          {tab === "requirements" ? (
            <div className="space-y-4">
              {status === "claimed" ? (
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center dark:border-emerald-800 dark:bg-emerald-950/40">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <ShieldCheck className="size-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                        All Requirements Verified &amp; Credential Issued
                      </p>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300/80">
                        {issueDate ? `Issued ${issueDate}. ` : ""}Open the Official Certificate tab
                        to personalise your name and print or save a PDF.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="shrink-0 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                    onClick={() => onTabChange("diploma")}
                  >
                    Open Diploma
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              ) : status === "ready" ? (
                <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center dark:border-amber-700 dark:bg-amber-950/50">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
                      <Sparkles className="size-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                        All {totalCriteria} Requirements Completed!
                      </p>
                      <p className="text-xs text-amber-800 dark:text-amber-300/90">
                        Claim now to stamp your official verification seal and receive{" "}
                        <strong>+{cert.rewardXp} XP</strong>.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    className="shrink-0 rounded-xl bg-brand-gold text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400"
                    onClick={onClaim}
                  >
                    <Sparkles className="size-3.5" />
                    Claim +{cert.rewardXp} XP
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-600 dark:bg-slate-800">
                      <Lock className="size-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        {metCount} of {totalCriteria} Milestones Verified ({percent}%)
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {nextMissingCriterion
                          ? `Next best step: ${nextMissingCriterion.actionLabel}. `
                          : ""}
                        Finish the remaining criteria to unlock your official seal and{" "}
                        <strong>+{cert.rewardXp} XP</strong> bonus.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 rounded-xl text-xs font-bold"
                    onClick={() => onTabChange("diploma")}
                  >
                    Preview Specimen
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-3">
                {criteria.map((crit, index) => (
                  <RequirementCard key={crit.id} crit={crit} index={index} onNavigate={onClose} />
                ))}
              </div>

              {cert.skills && cert.skills.length > 0 && (
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Attested Competencies
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {cert.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="max-w-sm text-[11px] text-slate-500 dark:text-slate-400">
                    Verified automatically from your Reading Timer, Exam Engine, and Academic
                    Library records.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-1">
                  <Label
                    htmlFor="cert-name"
                    className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Full Printed Name on Certificate
                  </Label>
                  <Input
                    id="cert-name"
                    name="certName"
                    value={studentName}
                    onChange={(e) => onStudentNameChange(e.target.value)}
                    placeholder="e.g. Kassahun Tilahun"
                    className="h-9 bg-white text-sm font-semibold dark:bg-slate-950"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="cert-univ"
                    className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    University / College Affiliation
                  </Label>
                  <Input
                    id="cert-univ"
                    name="certUniversity"
                    value={university}
                    onChange={(e) => onUniversityChange(e.target.value)}
                    placeholder="e.g. Addis Ababa University"
                    className="h-9 bg-white text-sm dark:bg-slate-950"
                  />
                </div>
              </div>

              <CertificateView
                template={cert}
                studentName={studentName}
                university={university}
                metricValue={item.metricDisplay}
                userId={userId}
                isClaimed={item.claimed}
                issueDate={item.claimed ? issueDate : undefined}
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
