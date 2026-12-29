import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  Compass,
  Copy,
  FileText,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  Pin,
  Scale,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import React, { useId, useState } from "react";
import { isTableSeparatorRow, normalizeAiMarkdown, splitTableRow } from "@/lib/aplus/markdown";
import {
  CITATION_CLASS,
  readCitation,
  readMathBlock,
  renderKatex,
  repairInlineMath,
} from "@/lib/math-text";
import { splitQuestionAnswer, withAnswerLine } from "@/lib/quiz-item";
import { cn } from "@/lib/utils";
import { cleanNoteTitle, NOTE_ICONS, noteKind, noteRow } from "./smart-notes-style";

export { renderKatex };

interface MarkdownRendererProps {
  content: string;
  className?: string;
  highlightKeyPoints?: boolean;
  compact?: boolean;
  /** Hide the answer of "Question: … Answer: …" items behind a toggle. */
  hideAnswers?: boolean;
  /** Smart Notes cards: section icons and coloured question, mistake and answer rows. */
  noteCards?: boolean;
}

/** An exam question whose answer stays hidden until asked for. */
function QuizItem({ question, answer }: { question: React.ReactNode; answer: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <div>{question}</div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="my-1 inline-flex min-h-7 items-center rounded-lg border border-border px-2.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-muted max-md:min-h-11 pointer-coarse:min-h-11 dark:border-white/[0.08] dark:text-sky-300 print:hidden cursor-pointer"
      >
        {open ? "Hide answer" : "Show answer"}
      </button>
      <div id={id} hidden={!open} className="border-l-2 border-sky-500/40 pl-3 print:!block">
        {answer}
      </div>
    </div>
  );
}

export function MarkdownRenderer({
  content,
  className,
  highlightKeyPoints = false,
  compact = false,
  hideAnswers = false,
  noteCards = false,
}: MarkdownRendererProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleCopyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  /**
   * Evaluates bold text tokens and applies rich colorful main-point badge styling
   * or high-contrast scholarly emphasis.
   */
  const renderBoldBadgeOrText = (rawBoldText: string, keyId: number) => {
    const trimmed = rawBoldText.trim();
    const lower = trimmed.toLowerCase();

    // Only style explicit callout label prefixes as compact pills (never arbitrary prose phrases)
    const isExplicitLabel = trimmed.endsWith(":");

    if (
      isExplicitLabel &&
      (lower.startsWith("core takeaway") ||
        lower.startsWith("golden rule") ||
        lower.startsWith("key takeaway"))
    ) {
      return (
        <span
          key={`bold-${keyId}`}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 my-0.5"
        >
          <Sparkles className="size-3 shrink-0" aria-hidden />
          <span>{renderFormattedText(trimmed)}</span>
        </span>
      );
    }

    if (
      isExplicitLabel &&
      (lower.startsWith("exam tip") ||
        lower.startsWith("marking criteria") ||
        lower.startsWith("high-yield"))
    ) {
      return (
        <span
          key={`bold-${keyId}`}
          className="inline-flex items-center gap-1 rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300 my-0.5"
        >
          <GraduationCap className="size-3 shrink-0" aria-hidden />
          <span>{renderFormattedText(trimmed)}</span>
        </span>
      );
    }

    if (
      isExplicitLabel &&
      (lower.startsWith("examiner trap") ||
        lower.startsWith("exam trap") ||
        lower.startsWith("warning") ||
        lower.startsWith("pitfall"))
    ) {
      return (
        <span
          key={`bold-${keyId}`}
          className="inline-flex items-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/10 px-1.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-400 my-0.5"
        >
          <AlertTriangle className="size-3 shrink-0" aria-hidden />
          <span>{renderFormattedText(trimmed)}</span>
        </span>
      );
    }

    // Default Bold with Highlight Mode or clean editorial strong emphasis
    if (highlightKeyPoints) {
      return (
        <mark
          key={`bold-${keyId}`}
          className="rounded px-1 py-0.5 font-semibold bg-amber-500/20 text-foreground border-b border-amber-500/50"
        >
          {renderFormattedText(trimmed)}
        </mark>
      );
    }

    return (
      <strong key={`bold-${keyId}`} className="font-semibold text-foreground">
        {renderFormattedText(trimmed)}
      </strong>
    );
  };

  // Parse lines into tokens
  const citationChip = (citation: { label: string; title: string }, key: number) => (
    <span key={`cite-${key}`} className={CITATION_CLASS} title={citation.title}>
      {citation.label}
    </span>
  );

  const renderFormattedText = (text: string): React.ReactNode[] => {
    // Process inline bold, italic, code, math
    const parts: React.ReactNode[] = [];
    let remaining = repairInlineMath(text);
    let key = 0;

    while (remaining.length > 0) {
      // $$...$$ inside a line of prose reads as inline math; a `$$` with no partner is dropped.
      const doubled = remaining.match(/^\$\$([^$\n]+)\$\$/);
      if (!doubled && remaining.startsWith("$$")) {
        remaining = remaining.slice(2);
        continue;
      }

      // Inline math $...$
      const mathMatch = doubled ?? remaining.match(/^\$([^$\n]+)\$/);
      if (mathMatch) {
        const mathExpr = mathMatch[1].trim();
        parts.push(
          <span
            key={`math-${key++}`}
            className="inline-katex inline-block align-baseline rounded bg-muted/50 px-1 py-0.25 font-medium text-foreground"
            dangerouslySetInnerHTML={{ __html: renderKatex(mathExpr, false) }}
          />,
        );
        remaining = remaining.slice(mathMatch[0].length);
        continue;
      }

      // Inline code `...`
      const codeMatch = remaining.match(/^`([^`]+)`/);
      if (codeMatch) {
        parts.push(
          <code
            key={`code-${key++}`}
            className="rounded-md border border-border/70 bg-muted px-1.5 py-0.5 font-mono text-[0.86em] font-medium text-sky-700 dark:text-sky-300"
          >
            {codeMatch[1]}
          </code>,
        );
        remaining = remaining.slice(codeMatch[0].length);
        continue;
      }

      // Bold **...**
      const boldMatch = remaining.match(/^\*\*([^*]+)\*\*/);
      if (boldMatch) {
        const bold = boldMatch[1];
        // Citations inside bold text are chips beside it, not part of the label.
        const cited = bold.match(/\s*(\[[^\]]*\])$/);
        const trailing = cited && readCitation(cited[1]);
        parts.push(renderBoldBadgeOrText(trailing ? bold.slice(0, cited.index) : bold, key++));
        if (trailing) parts.push(citationChip(trailing, key++));
        remaining = remaining.slice(boldMatch[0].length);
        continue;
      }

      // Italic *...*
      const italicMatch = remaining.match(/^\*([^*]+)\*/);
      if (italicMatch) {
        parts.push(
          <em
            key={`italic-${key++}`}
            className="italic text-slate-700 dark:text-slate-300 font-serif"
          >
            {renderFormattedText(italicMatch[1])}
          </em>,
        );
        remaining = remaining.slice(italicMatch[0].length);
        continue;
      }

      // Markdown Link [text](url)
      const linkMatch = remaining.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/);
      if (linkMatch) {
        parts.push(
          <a
            key={`link-${key++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-indigo-600 underline underline-offset-2 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300 transition-colors"
          >
            <span>{linkMatch[1]}</span>
          </a>,
        );
        remaining = remaining.slice(linkMatch[0].length);
        continue;
      }

      const citation = readCitation(remaining);
      if (citation) {
        parts.push(citationChip(citation, key++));
        remaining = remaining.slice(citation.length);
        continue;
      }

      // Plain character
      const nextSpecial = remaining.search(/[$`*[]/);
      if (nextSpecial === -1) {
        parts.push(remaining);
        break;
      } else if (nextSpecial === 0) {
        parts.push(remaining[0]);
        remaining = remaining.slice(1);
      } else {
        parts.push(remaining.slice(0, nextSpecial));
        remaining = remaining.slice(nextSpecial);
      }
    }

    return parts;
  };

  /** A list item or paragraph, with its answer tucked away when it is a quiz item. */
  const renderItem = (text: string): React.ReactNode => {
    const quiz = hideAnswers ? splitQuestionAnswer(text) : null;
    return quiz ? (
      <QuizItem
        question={renderFormattedText(quiz.question)}
        answer={renderFormattedText(quiz.answer)}
      />
    ) : (
      renderFormattedText(text)
    );
  };
  /** Joins a question to an answer written on the following line. */
  const itemAt = (item: string, next: number) =>
    hideAnswers ? withAnswerLine(item, lines, next) : { text: item, next };

  // Helper to render decorative thematic H2 banners
  const renderThematicH2 = (titleText: string, keyId: number) => {
    const lower = titleText.toLowerCase();

    let icon = <BookOpen className="size-5 text-indigo-600 dark:text-indigo-400" />;
    let borderAccent = "border-l-indigo-600 dark:border-l-indigo-400";
    let bgTint = "bg-indigo-50/50 dark:bg-indigo-950/20";
    let badgeText = "Foundational Knowledge";

    if (lower.includes("overview") || lower.includes("syllabus")) {
      icon = <FileText className="size-5 text-blue-600 dark:text-blue-400" />;
      borderAccent = "border-l-blue-600 dark:border-l-blue-400";
      bgTint = "bg-blue-50/50 dark:bg-blue-950/20";
      badgeText = "Executive Summary";
    } else if (lower.includes("objective")) {
      icon = <GraduationCap className="size-5 text-purple-600 dark:text-purple-400" />;
      borderAccent = "border-l-purple-600 dark:border-l-purple-400";
      bgTint = "bg-purple-50/50 dark:bg-purple-950/20";
      badgeText = "Targeted Outcomes";
    } else if (
      lower.includes("comparative") ||
      lower.includes("matrix") ||
      lower.includes("table")
    ) {
      icon = <Scale className="size-5 text-sky-600 dark:text-sky-400" />;
      borderAccent = "border-l-sky-600 dark:border-l-sky-400";
      bgTint = "bg-sky-50/50 dark:bg-sky-950/20";
      badgeText = "Comparative Matrix";
    } else if (lower.includes("formula") || lower.includes("law") || lower.includes("theorem")) {
      icon = <Zap className="size-5 text-amber-600 dark:text-amber-400" />;
      borderAccent = "border-l-amber-600 dark:border-l-amber-400";
      bgTint = "bg-amber-50/50 dark:bg-amber-950/20";
      badgeText = "Governing Formulas";
    } else if (lower.includes("trap") || lower.includes("confusion") || lower.includes("pitfall")) {
      icon = <AlertTriangle className="size-5 text-rose-600 dark:text-rose-400" />;
      borderAccent = "border-l-rose-600 dark:border-l-rose-400";
      bgTint = "bg-rose-50/50 dark:bg-rose-950/20";
      badgeText = "Examiner Traps";
    } else if (
      lower.includes("protocol") ||
      lower.includes("problem-solving") ||
      lower.includes("step-by-step")
    ) {
      icon = <Compass className="size-5 text-teal-600 dark:text-teal-400" />;
      borderAccent = "border-l-teal-600 dark:border-l-teal-400";
      bgTint = "bg-teal-50/50 dark:bg-teal-950/20";
      badgeText = "Problem Solving Protocol";
    } else if (
      lower.includes("terminology") ||
      lower.includes("definition") ||
      lower.includes("glossary")
    ) {
      icon = <Pin className="size-5 text-cyan-600 dark:text-cyan-400" />;
      borderAccent = "border-l-cyan-600 dark:border-l-cyan-400";
      bgTint = "bg-cyan-50/50 dark:bg-cyan-950/20";
      badgeText = "Academic Lexicon";
    } else if (lower.includes("rule") || lower.includes("strategy") || lower.includes("takeaway")) {
      icon = <Award className="size-5 text-yellow-600 dark:text-yellow-400" />;
      borderAccent = "border-l-yellow-600 dark:border-l-yellow-400";
      bgTint = "bg-yellow-50/50 dark:bg-yellow-950/20";
      badgeText = "High-Yield Exit Exam";
    }

    return (
      <div
        key={`h2-banner-${keyId}`}
        className={cn(
          "mt-10 mb-4 rounded-xl border-l-4 p-4 sm:p-5 transition-colors border border-slate-200/70 dark:border-slate-800 shadow-2xs scroll-mt-36",
          borderAccent,
          bgTint,
        )}
      >
        <div className="flex items-center gap-2 mb-1.5">
          {icon}
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {badgeText}
          </span>
        </div>
        <h2 className="scroll-mt-20 font-serif text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {renderFormattedText(titleText)}
        </h2>
      </div>
    );
  };

  // Split content into blocks (normalize escaped `\n` for all surfaces using MarkdownRenderer)
  const blocks: React.ReactNode[] = [];
  const lines = normalizeAiMarkdown(content).split("\n");
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Code blocks ```
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim() || "code";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      const fullCode = codeLines.join("\n");
      const currentIdx = blockKey++;

      blocks.push(
        <div
          key={`code-block-${currentIdx}`}
          className="my-4 overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1117] text-slate-200 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2 text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-mono uppercase font-bold text-xs text-amber-400">
              <Terminal className="size-3.5" />
              {lang}
            </span>
            <button
              type="button"
              aria-label={`Copy ${lang} code`}
              onClick={() => handleCopyCode(fullCode, currentIdx)}
              className="flex max-md:min-h-11 pointer-coarse:min-h-11 items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            >
              {copiedIndex === currentIdx ? (
                <>
                  <Check className="size-3 text-emerald-400" />
                  <span className="text-emerald-400 font-bold">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-sm leading-relaxed text-slate-100">
            <code>{fullCode}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Math block $$ (single-line or multi-line)
    const mathBlock = readMathBlock(lines, i);
    if (mathBlock) {
      const mathContent = mathBlock.tex.trim();
      i = mathBlock.next;

      if (mathContent) {
        blocks.push(
          <div
            key={`math-block-${blockKey++}`}
            className="my-4 overflow-x-auto rounded-2xl border-2 border-amber-300/70 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-amber-500/10 p-5 text-center shadow-xs dark:border-amber-500/40 dark:bg-amber-950/20"
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-2.5">
              <Zap className="size-3.5 text-amber-500" />
              <span>Formula</span>
            </div>
            <div
              className="flex justify-center overflow-x-auto py-1 text-slate-900 dark:text-amber-100"
              dangerouslySetInnerHTML={{
                __html: renderKatex(mathContent, true),
              }}
            />
          </div>,
        );
      }
      // A citation or sentence written after the closing $$ stays ordinary text.
      if (mathBlock.after.trim()) {
        blocks.push(
          <p
            key={`math-after-${blockKey++}`}
            className={cn(
              "my-2 leading-relaxed text-slate-700 dark:text-slate-200",
              compact ? "text-xs sm:text-[13px]" : "text-sm",
            )}
          >
            {renderFormattedText(mathBlock.after.trim())}
          </p>,
        );
      }
      continue;
    }

    // Headings
    if (line.startsWith("# ")) {
      blocks.push(
        <div
          key={`h1-${blockKey++}`}
          className="mt-2 mb-5 border-b border-border pb-3 scroll-mt-36"
        >
          <h1 className="scroll-mt-20 font-serif text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-tight">
            {renderFormattedText(line.slice(2))}
          </h1>
        </div>,
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(renderThematicH2(line.slice(3), blockKey++));
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      const NoteIcon = noteCards ? NOTE_ICONS[noteKind(line.slice(4))] : null;
      blocks.push(
        <h3
          key={`h3-${blockKey++}`}
          className="scroll-mt-20 mt-6 mb-2 font-serif text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2"
        >
          <span className="size-2 rounded-full bg-indigo-500 shrink-0">
            {NoteIcon && <NoteIcon aria-hidden />}
          </span>
          <span>
            {renderFormattedText(noteCards ? cleanNoteTitle(line.slice(4)) : line.slice(4))}
          </span>
        </h3>,
      );
      i++;
      continue;
    }
    if (line.startsWith("#### ")) {
      blocks.push(
        <h4
          key={`h4-${blockKey++}`}
          className="scroll-mt-20 mt-4 mb-1 text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
        >
          {renderFormattedText(line.slice(5))}
        </h4>,
      );
      i++;
      continue;
    }
    if (line.startsWith("##### ") || line.startsWith("###### ")) {
      const headingText = line.replace(/^#{5,6}\s+/, "");
      blocks.push(
        <h5
          key={`h5-${blockKey++}`}
          className="scroll-mt-20 mt-3 mb-1 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          {renderFormattedText(headingText)}
        </h5>,
      );
      i++;
      continue;
    }

    // Blockquote & Vibrant Callouts
    if (line.startsWith("> ")) {
      const bText = line.slice(2);
      const lower = bText.toLowerCase();

      const isTip =
        lower.includes("exam tip") || lower.includes("high-yield") || bText.includes("🎯");
      const isWarn =
        lower.includes("trap") ||
        lower.includes("warning") ||
        lower.includes("pitfall") ||
        bText.includes("⚠️");
      const isTakeaway =
        lower.includes("takeaway") || lower.includes("core takeaway") || bText.includes("💡");
      const isFormula =
        lower.includes("calculation") || lower.includes("shortcut") || bText.includes("⚡");

      let cardStyle =
        "border-l-4 border-indigo-500 bg-indigo-50/70 text-indigo-950 dark:bg-indigo-950/30 dark:text-indigo-200 border border-indigo-200/60 dark:border-indigo-900/40";
      let headerIcon = (
        <Lightbulb className="size-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
      );
      let headerLabel = "Key Note";

      if (isTakeaway) {
        cardStyle =
          "border-l-4 border-emerald-500 bg-emerald-50/80 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-900/40";
        headerIcon = (
          <Sparkles className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        );
        headerLabel = "Core Theoretical Takeaway";
      } else if (isTip) {
        cardStyle =
          "border-l-4 border-indigo-600 bg-indigo-50/80 text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-200 border border-indigo-200/80 dark:border-indigo-900/50";
        headerIcon = (
          <GraduationCap className="size-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
        );
        headerLabel = "High-Yield University Exam Tip";
      } else if (isWarn) {
        cardStyle =
          "border-l-4 border-rose-500 bg-rose-50/80 text-rose-950 dark:bg-rose-950/30 dark:text-rose-200 border border-rose-200/80 dark:border-rose-900/40";
        headerIcon = <AlertTriangle className="size-4 text-rose-600 dark:text-rose-400 shrink-0" />;
        headerLabel = "Crucial Examiner Trap to Avoid";
      } else if (isFormula) {
        cardStyle =
          "border-l-4 border-amber-500 bg-amber-50/80 text-amber-950 dark:bg-amber-950/30 dark:text-amber-200 border border-amber-200/80 dark:border-amber-900/40";
        headerIcon = <Zap className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />;
        headerLabel = "Calculation Shortcut & Method";
      }

      blocks.push(
        <div
          key={`quote-${blockKey++}`}
          className={cn(
            "my-4 rounded-2xl p-4 sm:p-5 text-sm sm:text-base leading-relaxed shadow-xs transition",
            cardStyle,
          )}
        >
          <div className="flex items-center gap-2 mb-2 font-bold text-xs uppercase tracking-wider">
            {headerIcon}
            <span>{headerLabel}</span>
          </div>
          <div>{renderFormattedText(bText)}</div>
        </div>,
      );
      i++;
      continue;
    }

    // Horizontal Rule
    if (line.trim() === "---" || line.trim() === "***") {
      blocks.push(
        <hr key={`hr-${blockKey++}`} className="my-8 border-slate-200/90 dark:border-slate-800" />,
      );
      i++;
      continue;
    }

    // Markdown Table with Executive Collegiate Styling (handles missing dividers, escaped \|, ragged rows)
    if (line.trim().startsWith("|") && line.trim().includes("|", 1)) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith("|") &&
        lines[i].trim().includes("|", 1)
      ) {
        tableLines.push(lines[i]);
        i++;
      }
      if (tableLines.length >= 2) {
        const headerCols = splitTableRow(tableLines[0]);
        const hasDivider = isTableSeparatorRow(tableLines[1]);
        const bodyRows = tableLines.slice(hasDivider ? 2 : 1).map((r) => {
          const cells = splitTableRow(r);
          while (cells.length < headerCols.length) cells.push("");
          return cells.slice(0, Math.max(headerCols.length, cells.length));
        });

        blocks.push(
          <div
            key={`table-${blockKey++}`}
            className="my-5 overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white font-bold tracking-wide border-b-2 border-amber-400/40">
                    {headerCols.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="py-3.5 px-4 font-bold text-xs uppercase tracking-wider text-slate-100"
                      >
                        {renderFormattedText(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {bodyRows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="odd:bg-white even:bg-slate-50/70 hover:bg-indigo-50/50 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800 transition"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="py-3 px-4 text-slate-800 dark:text-slate-200 leading-relaxed font-medium"
                        >
                          {renderFormattedText(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>,
        );
        continue;
      }
    }

    // List item (Unordered: * or -), preserving visual nesting for indented bullets
    if (line.trim().startsWith("* ") || line.trim().startsWith("- ")) {
      const indent = line.match(/^(\s*)/)?.[1].replace(/\t/g, "  ").length ?? 0;
      const depth = indent >= 4 ? 2 : indent >= 2 ? 1 : 0;
      const item = itemAt(line.trim().slice(2), i + 1);
      const isBoldStart = item.text.startsWith("**");

      blocks.push(
        <div
          key={`li-${blockKey++}`}
          data-note-row={noteCards ? noteRow(item.text) : undefined}
          className={cn(
            "flex items-start gap-2.5 my-1.5 leading-relaxed text-slate-700 dark:text-slate-200",
            compact ? "text-xs sm:text-[13px]" : "text-sm",
            depth === 1 && "pl-5",
            depth === 2 && "pl-10",
          )}
        >
          <span
            className={cn(
              "mt-2 size-1.5 shrink-0 rounded-full",
              depth > 0
                ? "border border-slate-400 bg-transparent dark:border-slate-500"
                : isBoldStart
                  ? "bg-sky-600 dark:bg-sky-400"
                  : "bg-slate-400 dark:bg-slate-500",
            )}
          />
          <div className="min-w-0 flex-1">{renderItem(item.text)}</div>
        </div>,
      );
      i = item.next;
      continue;
    }

    // List item (Ordered: 1. 2. etc.) with Circular Number Badge
    const orderedMatch = line.trim().match(/^(\d+)\.\s+(.*)/);
    if (orderedMatch) {
      const item = itemAt(orderedMatch[2], i + 1);
      blocks.push(
        <div
          key={`oli-${blockKey++}`}
          data-note-row={noteCards ? noteRow(item.text) : undefined}
          className={cn(
            "flex items-start gap-2.5 my-1.5 leading-relaxed text-slate-700 dark:text-slate-200",
            compact ? "text-xs sm:text-[13px]" : "text-sm",
          )}
        >
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-sky-500/25 bg-sky-500/10 text-xs font-semibold tabular-nums text-sky-700 dark:text-sky-300">
            {orderedMatch[1]}
          </span>
          <div className="min-w-0 flex-1">{renderItem(item.text)}</div>
        </div>,
      );
      i = item.next;
      continue;
    }

    // Empty line
    if (!line.trim()) {
      blocks.push(<div key={`spacer-${blockKey++}`} className="h-2" />);
      i++;
      continue;
    }

    // Standard paragraph with enhanced typography
    const item = itemAt(line, i + 1);
    // The toggle is made of blocks, which a <p> cannot hold.
    const Tag = hideAnswers && splitQuestionAnswer(item.text) ? "div" : "p";
    blocks.push(
      <Tag
        key={`p-${blockKey++}`}
        className={cn(
          "my-2 leading-relaxed font-sans text-slate-700 dark:text-slate-200",
          compact ? "text-xs sm:text-[13px]" : "text-sm",
        )}
      >
        {renderItem(item.text)}
      </Tag>,
    );
    i = item.next;
  }

  return (
    <div
      className={cn(
        "space-y-1 text-slate-700 dark:text-slate-200 leading-relaxed font-sans selection:bg-amber-300/60 selection:text-slate-950",
        className,
      )}
    >
      {blocks}
    </div>
  );
}
