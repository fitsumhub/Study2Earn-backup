import { ArrowUp, BookOpen, FileText, Layers, Plus, Sparkles, Square, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import type { StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { matchingCommands, routeInput } from "./command-router";
import type { PastedSourceNote, WorkspaceMode } from "./workspace-types";

export interface CopilotPromptBarProps {
  activeMode: WorkspaceMode;
  activeStudySet: StudySet | null;
  pastedNote: PastedSourceNote | null;
  isGenerating: boolean;
  aiDisabled?: boolean;
  suggestedPrompts?: string[];
  onDetachStudySet: () => void;
  onDetachPastedNote: () => void;
  onOpenAttachNotes: () => void;
  onSubmitPrompt: (prompt: string, displayLabel?: string) => void;
  onStopGenerating: () => void;
  onQuickAction: (actionId: string, promptText?: string) => void;
}

const MODE_CHIPS: Record<WorkspaceMode, Array<{ id: string; label: string; prompt?: string }>> = {
  tutor: [
    {
      id: "summarize",
      label: "Summarize concepts",
      prompt: "Give me a clear structured summary of the core concepts in this material.",
    },
    {
      id: "simplify",
      label: "Explain simply",
      prompt: "Explain the toughest concept here using everyday intuition and a concrete example.",
    },
    {
      id: "formulas",
      label: "Key formulas & rules",
      prompt: "List the essential formulas, laws, and definitions I must know for exams.",
    },
    {
      id: "traps",
      label: "Exam trap check",
      prompt: "What are the most common exam traps and misconceptions on this topic?",
    },
  ],
  notes: [
    { id: "regen_notes", label: "Enhance with AI" },
    {
      id: "extract_formulas",
      label: "Explain key rules",
      prompt:
        "Break down the key rules, theorems, or formulas in these notes with a concrete step-by-step example.",
    },
    {
      id: "compare_notes",
      label: "Compare concepts",
      prompt:
        "Create a concise side-by-side comparison table of the most easily confused concepts in these notes.",
    },
    { id: "notes_to_cards", label: "Make flashcards" },
  ],
  flashcards: [
    { id: "gen_more_cards", label: "Generate 5 cards" },
    { id: "filter_learning", label: "Drill Still Learning" },
    {
      id: "explain_topic",
      label: "Ask Tutor about deck",
      prompt: "Clarify the hardest definitions covered in my current flashcard deck.",
    },
  ],
  quiz: [
    { id: "gen_more_quiz", label: "Generate 5 MCQs" },
    {
      id: "quiz_strategy",
      label: "Explain distractor logic",
      prompt:
        "Walk me through common distractor patterns in multiple-choice questions for this subject.",
    },
  ],
};

export function CopilotPromptBar({
  activeMode,
  activeStudySet,
  pastedNote,
  isGenerating,
  aiDisabled = false,
  suggestedPrompts,
  onDetachStudySet,
  onDetachPastedNote,
  onOpenAttachNotes,
  onSubmitPrompt,
  onStopGenerating,
  onQuickAction,
}: CopilotPromptBarProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [cmdIndex, setCmdIndex] = useState(0);
  const [panelFocused, setPanelFocused] = useState(false);
  // While notes are being read, the suggestions wait until the chat panel is in use.
  const showChips = activeMode !== "notes" || panelFocused;
  const commands = matchingCommands(input);
  // Changing the text restarts the command highlight at the top. Done in the handler, not in an
  // effect, so a keystroke costs one render instead of a render plus a follow-up one.
  const updateInput = (value: string) => {
    setInput(value);
    setCmdIndex(0);
  };

  const chips = React.useMemo(() => {
    if (activeMode === "tutor" && Array.isArray(suggestedPrompts) && suggestedPrompts.length > 0) {
      return suggestedPrompts
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, idx) => ({
          id: `policy-${idx}`,
          label: p.length > 42 ? `${p.slice(0, 39)}...` : p,
          prompt: p,
        }));
    }
    const base = MODE_CHIPS[activeMode];
    if (activeMode !== "notes" || !activeStudySet) return base;
    const sub =
      `${activeStudySet.subject} ${activeStudySet.courseCode} ${activeStudySet.title}`.toLowerCase();
    const isStem =
      sub.includes("phys") ||
      sub.includes("math") ||
      sub.includes("chem") ||
      sub.includes("calculus") ||
      sub.includes("mechanics");
    if (isStem) {
      return [
        { id: "regen_notes", label: "Enhance with AI" },
        {
          id: "extract_formulas",
          label: "Explain formulas",
          prompt:
            "Break down the governing formulas, variable symbols, units, and boundary conditions in these notes.",
        },
        {
          id: "worked_example",
          label: "Worked problem",
          prompt:
            "Walk me through a step-by-step worked exam problem using the main concepts in these notes.",
        },
        { id: "notes_to_cards", label: "Make flashcards" },
      ];
    }
    return [
      { id: "regen_notes", label: "Enhance with AI" },
      {
        id: "extract_formulas",
        label: "Explain rules & examples",
        prompt: `Walk through the key rules, formal theorems, and practical examples in ${activeStudySet.title} step by step.`,
      },
      {
        id: "compare_notes",
        label: "Compare concepts",
        prompt: `Create a side-by-side comparison table of the most commonly confused concepts in ${activeStudySet.title}.`,
      },
      { id: "notes_to_cards", label: "Make flashcards" },
    ];
  }, [activeMode, activeStudySet, suggestedPrompts]);

  const placeholder = aiDisabled
    ? "AI Study assistant is currently paused by administrator policy."
    : activeStudySet
      ? `Ask about ${activeStudySet.courseCode || activeStudySet.title} (or type /)...`
      : pastedNote
        ? `Ask about "${pastedNote.title}" (or type /)...`
        : "Ask a study question, type / for commands, or load a course...";

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!input) {
      el.style.height = "auto";
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input, placeholder]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isGenerating || aiDisabled) return;
    updateInput("");
    // Automatic routing: slash commands and plain requests like "quiz me".
    const routed = routeInput(trimmed);
    if (routed?.kind === "action") onQuickAction(routed.actionId);
    else if (routed?.kind === "prompt") onSubmitPrompt(routed.prompt, routed.label);
    else onSubmitPrompt(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (commands.length > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        setCmdIndex((i) => (i + d + commands.length) % commands.length);
        return;
      }
      if (
        e.key === "Tab" ||
        (e.key === "Enter" && !e.shiftKey && input.trim() !== `/${commands[cmdIndex].name}`)
      ) {
        e.preventDefault();
        const c = commands[cmdIndex];
        updateInput(`/${c.name}${c.takesArg ? " " : ""}`);
        return;
      }
      if (e.key === "Escape") {
        updateInput("");
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div
      className={cn(
        "shrink-0 z-20 border-t border-border bg-card/95 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+4.25rem)] backdrop-blur-md md:pb-2.5 sm:px-6 print:hidden",
        // The notes above keep room for a scrollbar on both sides; match it so the columns line up.
        activeMode === "notes" && "overflow-hidden [scrollbar-gutter:stable_both-edges]",
      )}
    >
      <div
        className={cn(
          "mx-auto w-full space-y-2",
          activeMode !== "notes" ? "max-w-3xl" : activeStudySet?.aplus ? "max-w-6xl" : "max-w-4xl",
        )}
        onFocus={() => setPanelFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setPanelFocused(false);
        }}
      >
        {/* Dynamic Quick-Action Chips. Hidden ones stay in the tab order, and reaching one shows
            them all. Pressing on them keeps focus where it is, so they cannot close mid-click. */}
        <div className={showChips ? "relative" : "sr-only"} onMouseDown={(e) => e.preventDefault()}>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pr-6 scrollbar-none">
            {chips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                disabled={isGenerating || aiDisabled}
                onClick={() => onQuickAction(chip.id, chip.prompt)}
                className="inline-flex max-md:min-h-11 pointer-coarse:min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors duration-150 hover:border-sky-500/40 hover:bg-sky-500/10 hover:text-sky-700 disabled:opacity-50 focus-visible:rounded-full dark:text-slate-300 dark:hover:text-sky-300"
              >
                <Sparkles className="size-3 text-sky-600 dark:text-sky-400" aria-hidden />
                <span>{chip.label}</span>
              </button>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-card to-transparent sm:hidden"
          />
        </div>

        {commands.length > 0 && (
          <ul
            role="listbox"
            aria-label="Slash commands"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-md"
          >
            {commands.map((c, i) => (
              <li key={c.name} role="option" aria-selected={i === cmdIndex}>
                <button
                  type="button"
                  onMouseEnter={() => setCmdIndex(i)}
                  onClick={() => {
                    updateInput(`/${c.name}${c.takesArg ? " " : ""}`);
                    textareaRef.current?.focus();
                  }}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${i === cmdIndex ? "bg-sky-500/10" : ""}`}
                >
                  <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    /{c.name}
                  </span>
                  <span className="text-xs text-muted-foreground">{c.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Elevated Prompt Composer Container */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-card p-2.5 shadow-xs transition-colors duration-150 focus-within:border-sky-500/60 sm:flex sm:items-end sm:gap-2"
        >
          {/* Active Source Pills — stacked above the input on phones, inline with it from sm up (saves a row of height) */}
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 px-1 sm:mb-0 sm:shrink-0 sm:flex-nowrap sm:pb-1.5">
            {activeStudySet && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                <BookOpen className="size-3 shrink-0" aria-hidden />
                <span className="max-w-[200px] truncate max-sm:max-w-[110px]">
                  {activeStudySet.courseCode ? (
                    <>
                      <span className="font-mono">{activeStudySet.courseCode}</span>
                      {" · "}
                      {activeStudySet.title}
                    </>
                  ) : (
                    activeStudySet.title
                  )}
                </span>
                <button
                  type="button"
                  onClick={onDetachStudySet}
                  aria-label="Detach active course"
                  className="inline-flex items-center justify-center rounded-full p-0.5 hover:bg-sky-500/20 focus-visible:rounded-full max-md:-my-3 max-md:-mr-2.5 pointer-coarse:-my-3 pointer-coarse:-mr-2.5 max-md:size-11 pointer-coarse:size-11"
                >
                  <X className="size-2.5" />
                </button>
              </span>
            )}

            {pastedNote && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <FileText className="size-3 shrink-0" aria-hidden />
                <span className="max-w-[180px] truncate max-sm:max-w-[120px]">
                  {pastedNote.title} ({pastedNote.wordCount}w)
                </span>
                <button
                  type="button"
                  onClick={onDetachPastedNote}
                  aria-label="Detach pasted notes"
                  className="inline-flex items-center justify-center rounded-full p-0.5 hover:bg-emerald-500/20 focus-visible:rounded-full max-md:-my-3 max-md:-mr-2.5 pointer-coarse:-my-3 pointer-coarse:-mr-2.5 max-md:size-11 pointer-coarse:size-11"
                >
                  <X className="size-2.5" />
                </button>
              </span>
            )}

            {!activeStudySet && !pastedNote && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-500/20 bg-slate-500/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <Layers className="size-3" aria-hidden />
                <span>General AI Tutor</span>
              </span>
            )}

            <button
              type="button"
              onClick={onOpenAttachNotes}
              className="inline-flex max-md:min-h-11 pointer-coarse:min-h-11 items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition-colors duration-150 hover:border-sky-500/50 hover:text-sky-700 focus-visible:rounded-full dark:text-slate-300 dark:hover:text-sky-300"
            >
              <Plus className="size-2.5" aria-hidden />
              <span>{pastedNote ? "Edit Notes" : "Add Notes"}</span>
            </button>
          </div>

          {/* Composer Row */}
          <div className="flex items-end gap-2 px-1 sm:min-w-0 sm:flex-1 sm:pl-0">
            <textarea
              id="copilot-prompt-input"
              name="copilotPrompt"
              ref={textareaRef}
              value={input}
              disabled={aiDisabled}
              onChange={(e) => updateInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={placeholder}
              aria-label="Study copilot prompt input"
              className={cn(
                "max-md:min-h-11 pointer-coarse:min-h-11",
                "max-h-32 flex-1 resize-none bg-transparent py-1.5 text-sm text-foreground placeholder:text-slate-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:placeholder:text-slate-400",
                !input && "overflow-hidden",
              )}
            />

            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGenerating}
                aria-label="Stop generating"
                className="inline-flex h-8 max-md:min-h-11 pointer-coarse:min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-700 transition-colors duration-150 hover:bg-rose-500/20 focus-visible:rounded-xl dark:text-rose-400"
              >
                <Square className="size-3 fill-current" aria-hidden />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || aiDisabled}
                aria-label="Send study prompt"
                className="inline-flex size-8 max-md:size-11 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs shadow-sky-600/20 transition duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-slate-400 disabled:shadow-none focus-visible:rounded-xl"
              >
                <ArrowUp className="size-4" />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
