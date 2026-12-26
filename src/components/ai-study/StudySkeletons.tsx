import { cn } from "@/lib/utils";

/** Layout-shift-free skeleton placeholder for a textbook chapter while loading or hydrating. */
export function ChapterTextbookSkeleton({
  height,
  className,
}: {
  height?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading chapter"
      style={height ? { minHeight: height } : undefined}
      className={cn(
        "space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#111A2E]",
        className,
      )}
    >
      <div className="space-y-2.5 border-b border-border/60 pb-5 dark:border-white/[0.08]">
        <div className="h-3 w-36 animate-pulse rounded-full bg-muted" />
        <div className="h-7 w-3/4 animate-pulse rounded-lg bg-muted" />
        <div className="flex gap-2 pt-1">
          <div className="h-5 w-20 animate-pulse rounded-full bg-muted/80" />
          <div className="h-5 w-24 animate-pulse rounded-full bg-muted/80" />
        </div>
      </div>

      <div className="space-y-3">
        <div className="h-4 w-full animate-pulse rounded bg-muted/80" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-muted/80" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-muted/80" />
      </div>

      <div className="space-y-2 rounded-xl border border-sky-500/20 bg-sky-500/[0.05] p-4">
        <div className="h-3.5 w-32 animate-pulse rounded bg-sky-500/20" />
        <div className="h-3.5 w-full animate-pulse rounded bg-muted/70" />
        <div className="h-3.5 w-5/6 animate-pulse rounded bg-muted/70" />
      </div>

      <div className="space-y-3 pt-1">
        <div className="h-5 w-2/5 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted/80" />
        <div className="h-4 w-10/12 animate-pulse rounded bg-muted/80" />
      </div>
    </div>
  );
}

/** Tailored skeleton shown while a lazy-loaded AI Study tab, workspace panel, or modal resolves. */
export function StudyPanelSkeleton({
  variant = "notes",
  className,
}: {
  variant?: "notes" | "cards" | "quiz" | "list" | "dialog";
  className?: string;
}) {
  if (variant === "cards") {
    return (
      <div aria-busy="true" aria-label="Loading flashcards" className={cn("space-y-4", className)}>
        <div className="flex items-center justify-between gap-3">
          <div className="h-8 w-44 animate-pulse rounded-lg bg-muted" />
          <div className="h-8 w-28 animate-pulse rounded-lg bg-muted/80" />
        </div>
        <div className="mx-auto flex h-72 w-full max-w-xl flex-col items-center justify-center gap-4 rounded-3xl border border-border bg-card p-8 dark:border-white/[0.08] dark:bg-[#111A2E]">
          <div className="h-4 w-24 animate-pulse rounded-full bg-muted" />
          <div className="h-6 w-3/4 animate-pulse rounded-lg bg-muted" />
          <div className="h-6 w-1/2 animate-pulse rounded-lg bg-muted/80" />
          <div className="mt-4 h-9 w-36 animate-pulse rounded-xl bg-muted/70" />
        </div>
      </div>
    );
  }

  if (variant === "quiz") {
    return (
      <div
        aria-busy="true"
        aria-label="Loading practice exam"
        className={cn(
          "space-y-4 rounded-2xl border border-border bg-card p-6 dark:border-white/[0.08] dark:bg-[#111A2E]",
          className,
        )}
      >
        <div className="flex items-center justify-between">
          <div className="h-5 w-40 animate-pulse rounded-lg bg-muted" />
          <div className="h-5 w-20 animate-pulse rounded-full bg-muted/80" />
        </div>
        <div className="h-2 w-full animate-pulse rounded-full bg-muted/70" />
        <div className="h-6 w-4/5 animate-pulse rounded-lg bg-muted pt-2" />
        <div className="grid gap-2.5 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/70" />
          ))}
        </div>
      </div>
    );
  }

  if (variant === "list" || variant === "dialog") {
    return (
      <div
        aria-busy="true"
        aria-label="Loading study tools"
        className={cn("grid gap-3 sm:grid-cols-2", className)}
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="space-y-2.5 rounded-2xl border border-border bg-card p-4 dark:border-white/[0.08] dark:bg-[#111A2E]"
          >
            <div className="h-4 w-24 animate-pulse rounded-full bg-muted" />
            <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-full animate-pulse rounded bg-muted/70" />
          </div>
        ))}
      </div>
    );
  }

  return <ChapterTextbookSkeleton className={className} />;
}
