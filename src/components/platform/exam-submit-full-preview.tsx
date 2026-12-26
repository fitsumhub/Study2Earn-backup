/**
 * "See it as students will": the paper being submitted, shown in the same readers the published
 * page uses (text, photos or PDF), with the answer key and the listing card on their own tabs.
 */
import { Eye, FileSearch, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useLang } from "@/hooks/use-lang";
import { cn } from "@/lib/utils";
import type { ExamSlotFile } from "./exam-file-slot";
import { ExamPdfPreview } from "./exam-pdf-preview";
import { ExamPhotoGallery } from "./exam-photo-gallery";
import { ExamTextViewer } from "./exam-text-viewer";

/** The photo pages of an upload, in order; empty when it is a PDF. */
export function photoPages(file: ExamSlotFile | null): string[] {
  if (!file || (file.kind !== "image" && !file.extraFiles?.length)) return [];
  return [file, ...(file.extraFiles ?? [])].map((p) => p.url ?? `/api/files/${p.id}`);
}

type Tab = "paper" | "answers" | "card";

export function ExamSubmitFullPreview({
  title,
  inputMode,
  paper,
  answer,
  paperText,
  answerText,
  card,
  onClose,
  eyebrow,
  notice,
  footer,
}: {
  title: string;
  inputMode: "files" | "text";
  paper: ExamSlotFile | null;
  answer: ExamSlotFile | null;
  paperText: string;
  answerText: string;
  /** The listing card, as it appears among other papers. */
  card?: ReactNode;
  onClose: () => void;
  /** For reviewers: a different heading line, warnings above the paper and a decision bar below. */
  eyebrow?: string;
  notice?: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useLang();
  const [tab, setTab] = useState<Tab>("paper");
  const closeRef = useRef<HTMLButtonElement>(null);
  const closing = useRef(onClose);
  closing.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // A reader that is full screen uses Escape for itself.
      if (e.key === "Escape" && !document.querySelector(".z-\\[1000\\]")) closing.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus();
    };
  }, []);

  const hasAnswers = !!answer || !!answerText.trim();
  const tabs: { id: Tab; label: string }[] = [
    { id: "paper", label: t("submit.previewPaper") },
    ...(hasAnswers ? [{ id: "answers" as const, label: t("exams.answerKey") }] : []),
    ...(card ? [{ id: "card" as const, label: t("submit.previewCard") }] : []),
  ];

  const reader = (which: "paper" | "answers") => {
    const heading = which === "answers" ? `${title} — ${t("exams.answerKey")}` : title;
    const file = which === "answers" ? answer : paper;
    const body = which === "answers" ? answerText : paperText;
    // The answer key is typed text whatever form the paper takes.
    if ((which === "answers" ? !answer : inputMode === "text") && body.trim())
      return <ExamTextViewer key={which} text={body} title={heading} />;
    // An answer file can accompany a typed paper.
    const usesFile = which === "answers" || inputMode === "files";
    const photos = photoPages(file);
    if (usesFile && photos.length)
      return (
        <ExamPhotoGallery key={which} photos={photos} title={heading} sizeBytes={file?.size} />
      );
    if (usesFile && file)
      return (
        <ExamPdfPreview
          key={which}
          url={file.url ?? `/api/files/${file.id}`}
          title={heading}
          pageCount={file.pageCount}
          sizeBytes={file.size}
        />
      );
    return (
      <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
        <FileSearch className="size-8 text-slate-400" aria-hidden="true" />
        <p className="max-w-xs text-sm text-slate-600 dark:text-slate-300">
          {t("submit.previewEmpty")}
        </p>
      </div>
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={eyebrow ?? t("submit.openPreview")}
      className="fixed inset-0 z-[200] flex flex-col bg-slate-950/70 backdrop-blur-sm sm:p-5"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden bg-slate-50 shadow-2xl dark:bg-slate-950 sm:rounded-3xl">
        <header className="border-b border-slate-200 bg-white px-4 pt-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                <Eye className="size-3.5" aria-hidden="true" /> {eyebrow ?? t("submit.previewNote")}
              </p>
              <h2 className="mt-0.5 line-clamp-2 font-serif text-base font-bold text-slate-900 dark:text-white sm:text-xl">
                {title}
              </h2>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label={t("common.close")}
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <X className="size-5" />
            </button>
          </div>
          <div role="tablist" className="mt-2 flex gap-1 overflow-x-auto">
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                onClick={() => setTab(x.id)}
                className={cn(
                  "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition-colors",
                  tab === x.id
                    ? "border-sky-600 text-sky-800 dark:text-sky-200"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
        </header>
        <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
          {notice}
          {tab === "card" ? <div className="mx-auto max-w-sm">{card}</div> : reader(tab)}
        </div>
        {footer && (
          <footer className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
