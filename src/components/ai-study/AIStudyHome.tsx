import {
  FileText,
  FileUp,
  GraduationCap,
  Images,
  Layers,
  MessageSquare,
  Upload,
} from "lucide-react";
import type { ReactNode } from "react";

import { APLUS_ACCEPT } from "@/lib/aplus/extract";
import type { StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

/** Book & document types that are turned into notes, flashcards and an exam. */
export const UPLOAD_ACCEPT = APLUS_ACCEPT;

const STEPS = ["Upload your file", "We write notes, cards and an exam", "Study"];

const SECONDARY_BUTTON =
  "inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:border-sky-500/50 hover:bg-sky-500/5";

/** The later of "edited" and "studied", for ordering materials by what was used last. */
const lastTouched = (s: StudySet) =>
  s.lastStudiedAt > s.updatedAt ? s.lastStudiedAt : s.updatedAt;

/**
 * What /ai-study opens on: a large upload box in the middle of the page, then the materials the
 * student already has.
 */
export function AIStudyHome({
  studySets,
  isDragging,
  loggedIn = true,
  onChooseFile,
  onOpenSet,
  onPasteNotes,
  onAskTutor,
  onMoreSources,
  onSeeAll,
  children,
}: {
  studySets: StudySet[];
  /** A file is being dragged over the page. */
  isDragging: boolean;
  loggedIn?: boolean;
  onChooseFile: () => void;
  onOpenSet: (setId: string, mode: "notes" | "flashcards" | "quiz") => void;
  onPasteNotes: () => void;
  onAskTutor: () => void;
  onMoreSources: () => void;
  onSeeAll: () => void;
  children?: ReactNode;
}) {
  const active = studySets.filter((s) => !s.isArchived);
  const recent = [...active]
    .sort((a, b) => lastTouched(b).localeCompare(lastTouched(a)))
    .slice(0, 6);

  return (
    <div className="space-y-6 pb-8">
      <section aria-labelledby="ai-study-upload-heading" className="pt-1 text-center">
        <h2
          id="ai-study-upload-heading"
          className="font-serif text-2xl font-bold tracking-tight sm:text-3xl"
        >
          Upload your PDF and start studying
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">
          Clear notes, flashcards and a practice exam are made for you automatically.
        </p>

        <div
          className={cn(
            "mt-5 rounded-3xl border-2 border-dashed px-5 py-8 transition sm:py-10",
            isDragging
              ? "border-sky-500 bg-sky-500/10"
              : "border-sky-500/40 bg-gradient-to-b from-sky-500/[0.08] to-transparent",
          )}
        >
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-600 to-blue-600 text-white shadow-lg shadow-sky-600/25">
            <FileUp className="size-8" aria-hidden />
          </div>
          <p className="mt-4 text-lg font-bold">
            {isDragging ? "Drop it here" : "Drag your PDF here, or"}
          </p>
          <button
            type="button"
            onClick={onChooseFile}
            className="mt-3 inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-sky-600 to-blue-600 px-10 py-3.5 text-base font-bold text-white shadow-lg shadow-sky-600/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Upload className="size-5" aria-hidden /> Upload PDF
          </button>
          <p className="mt-3 text-xs text-muted-foreground">
            PDF, EPUB, MOBI/AZW3, PowerPoint, Word, ODT/ODP, RTF, HTML, Markdown, TXT &amp; more ·
            up to 100 MB · multi-file &amp; scanned PDF OCR supported
          </p>
        </div>

        {!loggedIn && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-left text-xs text-amber-900 dark:text-amber-200">
            <span>
              Browsing curriculum preview. Sign in to upload documents, save AI notes &amp; track
              your progress across devices.
            </span>
            <a
              href="/login?redirect=/ai-study"
              className="shrink-0 rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white hover:bg-sky-700"
            >
              Sign In
            </a>
          </div>
        )}

        <ol className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          {STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-1.5">
              <span className="flex size-5 items-center justify-center rounded-full bg-sky-500/10 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={onPasteNotes} className={SECONDARY_BUTTON}>
            <FileText className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden /> Paste notes
          </button>
          <button type="button" onClick={onAskTutor} className={SECONDARY_BUTTON}>
            <MessageSquare className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden /> Ask
            the AI tutor
          </button>
          <button type="button" onClick={onMoreSources} className={SECONDARY_BUTTON}>
            <Images className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden /> Photos, audio
            or links
          </button>
        </div>
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="ai-study-recent-heading">
          <div className="mb-2 flex items-center justify-between">
            <h3 id="ai-study-recent-heading" className="text-sm font-bold">
              Continue studying
            </h3>
            {active.length > recent.length && (
              <button
                type="button"
                onClick={onSeeAll}
                className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
              >
                See all {active.length}
              </button>
            )}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {recent.map((set) => {
              const questions = set.aplus
                ? set.aplus.report.coverage.reduce((n, c) => n + c.questions, 0)
                : set.quizzes.length;
              const actions = [
                { mode: "notes", label: "Notes", icon: FileText, count: 0 },
                { mode: "flashcards", label: "Cards", icon: Layers, count: set.flashcards.length },
                { mode: "quiz", label: "Exam", icon: GraduationCap, count: questions },
              ] as const;
              return (
                <li
                  key={set.id}
                  className="min-w-0 rounded-2xl border border-border bg-card p-3.5 shadow-xs transition hover:border-sky-500/50"
                >
                  <button
                    type="button"
                    onClick={() => onOpenSet(set.id, "notes")}
                    className="block w-full text-left"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate text-sm font-bold">{set.title}</span>
                      {set.isSample && (
                        <span className="shrink-0 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300">
                          Sample set
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {set.courseCode} · {set.progress.overallPct}% mastered
                    </span>
                  </button>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    {actions.map(({ mode, label, icon: Icon, count }) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onOpenSet(set.id, mode)}
                        aria-label={`${label}: ${set.title}`}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-muted/60 px-1.5 py-1.5 text-xs font-semibold transition-colors hover:bg-sky-600 hover:text-white"
                      >
                        <Icon className="size-3.5 shrink-0" aria-hidden />
                        {label}
                        {count > 0 && <span className="tabular-nums opacity-70">{count}</span>}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {children}
    </div>
  );
}
