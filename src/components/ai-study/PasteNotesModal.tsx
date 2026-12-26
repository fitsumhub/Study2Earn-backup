import { FileText, Sparkles } from "lucide-react";
import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { detectSubjectFromText } from "./subject";
import type { PastedSourceNote } from "./workspace-types";

export interface PasteNotesModalProps {
  isOpen: boolean;
  initialNote?: PastedSourceNote | null;
  onClose: () => void;
  onLoadNotes: (note: PastedSourceNote, generateStructureNow: boolean) => void;
}

const SAMPLE_LECTURE_NOTES = `Lecture: Thermodynamic Laws & Ideal Gases (General Physics)

1. Zeroth Law of Thermodynamics
If system A is in thermal equilibrium with system C, and system B is also in thermal equilibrium with C, then A and B are in thermal equilibrium with each other. This defines temperature cleanly.

2. First Law of Thermodynamics (Conservation of Energy)
Formula: \\Delta U = Q - W
Where \\Delta U is change in internal energy, Q is heat added to the system (+Q enters, -Q leaves), and W is work done BY the system (+W expansion, -W compression).
Exam Trap: Chemistry textbooks sometimes write \\Delta U = Q + W (where W is work done ON the system). Always verify sign conventions!

3. Isothermal vs Adiabatic Processes
- Isothermal: Constant temperature (\\Delta T = 0), so \\Delta U = 0 for an ideal gas, and Q = W.
- Adiabatic: No heat exchange (Q = 0), so \\Delta U = -W and PV^\\gamma = constant.`;

export function PasteNotesModal({
  isOpen,
  initialNote,
  onClose,
  onLoadNotes,
}: PasteNotesModalProps) {
  const [title, setTitle] = useState(initialNote?.title ?? "");
  const [content, setContent] = useState(initialNote?.content ?? "");
  const [autoGenerate, setAutoGenerate] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setTitle(initialNote?.title ?? "");
      setContent(initialNote?.content ?? "");
    }
  }, [isOpen, initialNote]);

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    const inferredSubject = detectSubjectFromText(content) ?? "general";
    const derivedTitle =
      title.trim() ||
      content
        .trim()
        .split("\n")[0]
        .replace(/^#+\s*/, "")
        .slice(0, 60) ||
      "Pasted Lecture Notes";

    onLoadNotes(
      {
        id: initialNote?.id ?? `note-${Date.now().toString(36)}`,
        title: derivedTitle,
        content: content.trim(),
        subject: inferredSubject.charAt(0).toUpperCase() + inferredSubject.slice(1),
        wordCount,
        createdAt: new Date().toISOString(),
      },
      autoGenerate,
    );
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl rounded-2xl border border-border bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-lg font-semibold text-foreground">
            <span className="flex size-8 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
              <FileText className="size-4" aria-hidden />
            </span>
            <span>Paste lecture notes or chapter excerpt</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
            Load notes once to unlock synchronized AI Tutor, Smart Notes, Flashcards, and Exam Quiz.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pasted-notes-title"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Topic or chapter title
              </label>
              <button
                type="button"
                onClick={() => {
                  setTitle("Thermodynamics & Ideal Gases");
                  setContent(SAMPLE_LECTURE_NOTES);
                }}
                className="text-xs font-semibold text-sky-700 hover:underline focus-visible:rounded-md dark:text-sky-300"
              >
                Fill sample lecture notes
              </button>
            </div>
            <input
              id="pasted-notes-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Chapter 4 — Thermodynamics & Entropy"
              className="h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:placeholder:text-slate-400"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pasted-notes-body"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Notes content
              </label>
              <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {wordCount} words
              </span>
            </div>
            <textarea
              id="pasted-notes-body"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={8}
              placeholder="Paste slides, textbook sections, formulas, or lecture transcripts here..."
              className="w-full resize-y rounded-xl border border-border bg-background p-3 text-sm leading-relaxed text-foreground placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:placeholder:text-slate-400"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Sparkles className="size-4 text-sky-600 dark:text-sky-400" aria-hidden />
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Auto-structure Smart Notes immediately
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Extracts Core Concepts, Formulas, and Exam Traps right away.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoGenerate}
              onChange={(e) => setAutoGenerate(e.target.checked)}
              className="size-4 rounded border-border text-sky-600 focus:ring-sky-500"
            />
          </label>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl hover:bg-muted hover:text-foreground focus-visible:rounded-xl"
            >
              Cancel
            </Button>
            <button
              type="submit"
              disabled={!content.trim()}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-sky-600/20 transition hover:brightness-110 disabled:opacity-50 focus-visible:rounded-xl"
            >
              Load Notes into Workspace
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
