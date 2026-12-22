import {
  AlignLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  FileText,
  Maximize2,
  Sparkles,
} from "lucide-react";

import { useLang } from "@/hooks/use-lang";
import {
  EXAM_LANGUAGE_LABELS,
  EXAM_TYPE_LABELS,
  SEMESTER_LABELS,
  pick as pickLabel,
  type ExamLanguage,
  type ExamType,
  type Semester,
} from "@/lib/platform/constants";
import { formatAcademicYear } from "@/lib/platform/text";
import { cn } from "@/lib/utils";
import { ExamTypeBadge, yearLabel } from "./cards";
import { ExamPdfCover } from "./exam-pdf-cover";
import type { ExamSlotFile } from "./exam-file-slot";

export type StepStatus = {
  id: string;
  n: 1 | 2 | 3;
  label: string;
  done: boolean;
  optional?: boolean;
};

/** Interactive 3-step progress rail at the top of the submission form. */
export function SubmitProgressRail({
  steps,
  onJump,
}: {
  steps: StepStatus[];
  onJump: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Submission steps"
      className="rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-xs backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/90 sm:p-4"
    >
      <ol className="grid grid-cols-3 gap-2 sm:gap-3">
        {steps.map((step, i) => (
          <li key={step.id} className="relative">
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute left-[calc(50%+1.5rem)] right-[calc(-50%+1.5rem)] top-4 hidden h-0.5 rounded-full transition-colors sm:block",
                  step.done ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-700",
                )}
              />
            )}
            <button
              type="button"
              onClick={() => onJump(step.id)}
              className="group relative flex w-full flex-col items-center gap-1.5 rounded-xl px-2 py-1 text-center transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:hover:bg-slate-800/70"
            >
              <span
                className={cn(
                  "grid size-8 place-items-center rounded-full text-xs font-bold transition",
                  step.done
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-sky-50 text-sky-700 ring-1 ring-sky-200 group-hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800",
                )}
              >
                {step.done ? <Check className="size-4" strokeWidth={2.5} /> : step.n}
              </span>
              <span
                className={cn(
                  "text-[11px] font-semibold leading-tight sm:text-xs",
                  step.done
                    ? "text-emerald-800 dark:text-emerald-300"
                    : "text-slate-700 dark:text-slate-200",
                )}
              >
                {step.label}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export type ChecklistItem = {
  key: string;
  label: string;
  done: boolean;
  targetId: string;
};

/** Sticky readiness checklist showing completion percentage and quick-jump buttons. */
export function SubmitChecklistCard({ items }: { items: ChecklistItem[] }) {
  const { t } = useLang();
  const completed = items.filter((x) => x.done).length;
  const pct = Math.round((completed / Math.max(1, items.length)) * 100);
  const allReady = completed === items.length;

  return (
    <section
      aria-label={t("submit.checklistTitle")}
      className={cn(
        "rounded-2xl border p-4 shadow-sm transition-colors sm:p-5",
        allReady
          ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/20"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-base font-bold text-slate-900 dark:text-white">
          {t("submit.checklistTitle")}
        </h2>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
            allReady
              ? "bg-emerald-600 text-white"
              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
          )}
        >
          {t("submit.checklistReady", { done: completed, total: items.length })}
        </span>
      </div>

      <div
        className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        aria-hidden="true"
      >
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            allReady ? "bg-emerald-600" : "bg-sky-600",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      <ul className="mt-3 space-y-1.5">
        {items.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById(item.targetId);
                if (el) {
                  el.scrollIntoView({ behavior: "smooth", block: "center" });
                  if ("focus" in el && typeof el.focus === "function") {
                    window.setTimeout(() => el.focus({ preventScroll: true }), 220);
                  }
                }
              }}
              className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
            >
              {item.done ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Circle className="size-4 shrink-0 text-slate-300 dark:text-slate-600" />
              )}
              <span
                className={cn(
                  "flex-1 font-medium",
                  item.done
                    ? "text-slate-600 line-through decoration-emerald-500/40 dark:text-slate-400"
                    : "text-slate-800 dark:text-slate-200",
                )}
              >
                {item.label}
              </span>
              {!item.done && (
                <ArrowRight className="size-3 shrink-0 text-slate-400" aria-hidden="true" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The title a submission will be listed under. */
export function examPreviewTitle(p: {
  courseName: string;
  courseCode: string;
  universityLabel: string;
  year: number | null;
  semester: Semester;
  examType: ExamType;
  lang: "en" | "am";
}): string | null {
  const course = p.courseName.trim();
  if (!course || !p.year) return null;
  const code = p.courseCode.trim().toUpperCase();
  const sem = p.semester !== "unspecified" ? `, ${SEMESTER_LABELS[p.semester].en}` : "";
  const uni = p.universityLabel.trim();
  return `${course}${code ? ` (${code})` : ""} — ${EXAM_TYPE_LABELS[p.examType].en}${sem} ${formatAcademicYear(p.year, p.lang)}${uni ? ` · ${uni}` : ""}`;
}

/** Live visual card preview matching how the paper appears in `/blog?tab=papers`. */
export function ExamLivePreviewCard({
  inputMode,
  paper,
  answer,
  paperText,
  answerText,
  universityLabel,
  departmentLabel,
  courseName,
  courseCode,
  year,
  semester,
  examType,
  language,
  uploaderName,
  onOpen,
}: {
  /** Opens the full preview; leave out where the card is already inside it. */
  onOpen?: () => void;
  inputMode: "files" | "text";
  paper: ExamSlotFile | null;
  answer: ExamSlotFile | null;
  paperText: string;
  answerText: string;
  universityLabel: string;
  departmentLabel: string;
  courseName: string;
  courseCode: string;
  year: number | null;
  semester: Semester;
  examType: ExamType;
  language: ExamLanguage;
  uploaderName: string;
}) {
  const { t, lang } = useLang();
  const isPhotos =
    inputMode === "files" &&
    paper !== null &&
    (paper.kind === "image" || (paper.extraFiles?.length ?? 0) > 0);
  const isText = inputMode === "text";
  const hasAnswers = Boolean(answer || answerText.trim());
  const previewPhotoUrl = isPhotos && paper?.url ? `${paper.url}?w=420` : null;
  const displayCourse = courseName.trim() || "General Physics";
  const displayCode = courseCode.trim().toUpperCase();
  const displayUni = universityLabel.trim() || "Ethiopian University";
  const semLabel = pickLabel(SEMESTER_LABELS[semester], lang);
  const langLabel = pickLabel(EXAM_LANGUAGE_LABELS[language], lang);

  const generatedTitle = examPreviewTitle({
    courseName,
    courseCode,
    universityLabel,
    year,
    semester,
    examType,
    lang,
  });
  const pdfUrl =
    inputMode === "files" && paper && !isPhotos ? (paper.url ?? `/api/files/${paper.id}`) : null;

  const sizeChip = isText
    ? t("exams.formatText")
    : isPhotos
      ? paper?.pageCount && paper.pageCount > 1
        ? t("exams.photoPages", { n: paper.pageCount })
        : t("exams.photoSingle")
      : paper?.pageCount
        ? `PDF · ${t("common.pages", { n: paper.pageCount })}`
        : "PDF";

  const trimmedSnippet = paperText.trim().slice(0, 600);

  return (
    <section
      aria-label={t("submit.previewHeading")}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
        <div className="flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {t("submit.previewHeading")}
          </h2>
        </div>
        <span className="text-[11px] font-medium text-slate-400">{t("submit.previewSub")}</span>
      </div>

      {/* Faithful miniature of ExamCard cover */}
      <div className="group/cover relative aspect-[4/3] overflow-hidden border-b border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
        <div className="absolute left-3 right-3 top-2.5 z-10 flex items-center justify-between gap-2">
          <ExamTypeBadge type={examType} />
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-2xs dark:bg-slate-900/95 dark:text-slate-200">
            {isPhotos ? (
              <Camera className="size-3 text-amber-600" />
            ) : isText ? (
              <AlignLeft className="size-3 text-violet-600" />
            ) : (
              <FileText className="size-3 text-sky-600" />
            )}
            {sizeChip}
          </span>
        </div>

        <div aria-hidden="true" className="absolute inset-x-[9%] bottom-0 top-10">
          <div className="h-full overflow-hidden rounded-t-lg border border-b-0 border-slate-200 bg-white shadow-md dark:border-slate-700 dark:bg-slate-900">
            {previewPhotoUrl ? (
              <img src={previewPhotoUrl} alt="" className="size-full object-cover object-top" />
            ) : pdfUrl ? (
              <ExamPdfCover
                url={pdfUrl}
                fallback={
                  <div className="size-full animate-pulse bg-slate-100 dark:bg-slate-800" />
                }
              />
            ) : isText ? (
              <>
                <div className="h-1.5 bg-violet-600/85" />
                <div className="space-y-1 px-3 pt-2">
                  <p className="truncate text-[9px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    {displayUni}
                  </p>
                  <p className="line-clamp-[14] whitespace-pre-wrap text-[9px] leading-snug text-slate-500 dark:text-slate-400">
                    {trimmedSnippet || "Part I — Multiple Choice\n1. Write your question here..."}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="h-1.5 bg-sky-600/85" />
                <div className="space-y-1.5 px-3 pt-2">
                  <p className="truncate text-[9px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    {displayUni}
                  </p>
                  <div className="space-y-1 pt-0.5">
                    {["w-full", "w-11/12", "w-9/12", "w-full", "w-8/12"].map((w, idx) => (
                      <div
                        key={idx}
                        className={cn("h-1 rounded-full bg-slate-200 dark:bg-slate-700", w)}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {onOpen && (
          <button
            type="button"
            onClick={onOpen}
            className="absolute inset-0 z-20 flex items-end justify-center pb-3 transition-colors hover:bg-slate-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-lg transition-transform group-hover/cover:scale-105">
              <Maximize2 className="size-3.5" aria-hidden="true" /> {t("submit.openPreview")}
            </span>
          </button>
        )}
      </div>

      {/* Card Body */}
      <div className="space-y-2 p-4">
        <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {displayCode && (
            <span className="shrink-0 font-mono text-sky-700 dark:text-sky-300">{displayCode}</span>
          )}
          {displayCode && <span aria-hidden="true">·</span>}
          <span className="truncate">{displayUni}</span>
        </p>

        <p
          className={cn(
            "line-clamp-2 font-serif text-base font-bold leading-snug",
            courseName.trim()
              ? "text-slate-900 dark:text-slate-100"
              : "text-slate-400 dark:text-slate-500",
          )}
        >
          {displayCourse}
        </p>

        <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
          {[departmentLabel.trim() || null, semLabel, langLabel].filter(Boolean).join(" · ")}
        </p>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {year && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {yearLabel(year, lang)}
            </span>
          )}
          {hasAnswers && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="size-3" /> {t("exams.answerKey")}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="truncate">
            {uploaderName.trim()
              ? t("exams.sharedBy", { name: uploaderName.trim() })
              : t("exams.sharedBy", { name: "Anonymous" })}
          </span>
          <span className="inline-flex shrink-0 items-center gap-2 opacity-60">
            <Download className="size-3" /> 0 <Eye className="size-3" /> 0
          </span>
        </div>

        {generatedTitle && (
          <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-snug text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            {generatedTitle}
          </p>
        )}
      </div>
    </section>
  );
}
