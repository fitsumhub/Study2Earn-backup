import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import type { SetLinkState } from "@/lib/study-set-link";

/** Shown instead of the workspace when the link's study set is not here. */
export function StudySetUnavailable({ state }: { state: NonNullable<SetLinkState> }) {
  if (state === "loading") {
    return (
      <p
        role="status"
        className="mt-16 flex items-center justify-center gap-2 text-sm text-muted-foreground"
      >
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading your study set…
      </p>
    );
  }
  const missing = state === "missing";
  return (
    <div
      role="alert"
      className="mx-auto mt-10 max-w-md rounded-3xl border border-border bg-card p-8 text-center"
    >
      <h2 className="font-serif text-xl font-bold text-foreground">
        {missing ? "Study set not found" : "Couldn't load your study sets"}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {missing
          ? "This link does not open one of your study sets. It may have been deleted, or the link may be wrong."
          : "Check your connection and try again."}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {!missing && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
          >
            Try again
          </button>
        )}
        <Link
          to="/ai-study"
          replace
          className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-foreground hover:bg-muted"
        >
          Back to your study sets
        </Link>
      </div>
    </div>
  );
}
