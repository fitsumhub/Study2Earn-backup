import { AlignLeft, Check, Copy, Download, Printer, Search, X } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useLang } from "@/hooks/use-lang";
import { countWords } from "@/lib/platform/text";
import { cn } from "@/lib/utils";
import { formatBytes } from "./ui";

const HEADING_LINE = /^(?:part|section|chapter)\s+[ivxlcdm0-9]+[:.\s—-]?/i;
const QUESTION_LINE = /^(?:q(?:uestion)?\s*)?\d+[.):]\s+/i;

function highlightMatches(text: string, query: string): ReactNode {
  if (!query) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  if (parts.length <= 1) return text;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark
        key={i}
        className="rounded bg-amber-200 px-0.5 text-slate-950 dark:bg-amber-400/35 dark:text-amber-100"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/**
 * Clean, distraction-free reader for exams submitted as pasted plain text.
 * Supports find-in-paper highlighting, font scaling, clipboard copy, print-to-PDF, and .txt download.
 */
export function ExamTextViewer({
  text,
  title,
  sizeBytes,
  downloadHref,
  downloadLabel,
}: {
  text: string;
  title: string;
  sizeBytes?: number | null;
  downloadHref?: string | null;
  downloadLabel?: string;
}) {
  const { t } = useLang();
  const uid = useId();
  const [query, setQuery] = useState("");
  const [large, setLarge] = useState(false);
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => text.split("\n"), [text]);
  const words = useMemo(() => countWords(text), [text]);
  const trimmedQ = query.trim();

  const matchCount = useMemo(() => {
    if (!trimmedQ) return 0;
    const lower = text.toLowerCase();
    const needle = trimmedQ.toLowerCase();
    let count = 0;
    let idx = 0;
    while ((idx = lower.indexOf(needle, idx)) !== -1) {
      count++;
      idx += needle.length;
    }
    return count;
  }, [text, trimmedQ]);

  const copyAll = async () => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      toast.success(t("exams.copiedText"));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t("common.somethingWrong"));
    }
  };

  return (
    <section
      aria-label={title}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Reader Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">
            <AlignLeft className="size-3" /> {t("exams.segText")}
          </span>
          <span className="font-medium">
            {t("exams.textStats", {
              words: words.toLocaleString(),
              lines: lines.length.toLocaleString(),
            })}
          </span>
          {sizeBytes ? <span className="text-slate-400">· {formatBytes(sizeBytes)}</span> : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 size-3.5 text-slate-400" />
            <input
              id={`${uid}-find`}
              name="findInPaper"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("exams.findInPaper")}
              aria-label={t("exams.findInPaper")}
              className="h-8 w-44 rounded-lg border border-slate-200 bg-white pl-7 pr-6 text-xs text-slate-900 outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-52"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          {trimmedQ && (
            <span className="rounded-md bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
              {matchCount}
            </span>
          )}
          <button
            type="button"
            onClick={() => setLarge((v) => !v)}
            aria-pressed={large}
            aria-label={t("blog.readerSize")}
            title={t("blog.readerSize")}
            className={cn(
              "h-8 rounded-lg border px-2 text-xs font-bold transition",
              large
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
            )}
          >
            {large ? "A-" : "A+"}
          </button>
          <button
            type="button"
            onClick={() => void copyAll()}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-600" />
            ) : (
              <Copy className="size-3.5" />
            )}
            <span className="hidden sm:inline">{t("exams.copyText")}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:inline-flex"
            title="Print / Save as PDF"
          >
            <Printer className="size-3.5" />
          </button>
          {downloadHref && (
            <a
              href={downloadHref}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white transition hover:bg-sky-700"
            >
              <Download className="size-3.5" />
              <span className="hidden sm:inline">{downloadLabel ?? ".txt"}</span>
            </a>
          )}
        </div>
      </div>

      {/* Paper Sheet */}
      <div className="max-h-[75vh] overflow-y-auto bg-slate-50/40 p-4 dark:bg-slate-950/30 sm:p-6">
        <div
          className={cn(
            "mx-auto max-w-3xl space-y-1.5 rounded-2xl border border-slate-200/80 bg-white p-5 font-sans text-slate-800 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-8",
            large ? "text-base leading-relaxed" : "text-sm leading-relaxed",
          )}
        >
          {lines.map((line, i) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={i} className="h-2" aria-hidden="true" />;
            const isHeading = HEADING_LINE.test(trimmed);
            const isQuestion = !isHeading && QUESTION_LINE.test(trimmed);
            return (
              <p
                key={i}
                className={cn(
                  "whitespace-pre-wrap break-words",
                  isHeading &&
                    "mt-4 border-b border-slate-100 pb-1 font-serif text-base font-bold text-slate-900 first:mt-0 dark:border-slate-800 dark:text-white",
                  isQuestion && "pt-1.5 font-medium text-slate-900 dark:text-slate-100",
                )}
              >
                {highlightMatches(line, trimmedQ)}
              </p>
            );
          })}
        </div>
      </div>
    </section>
  );
}
