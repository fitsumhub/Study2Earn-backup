/** One "Save changes" button for every admin edit that lives in this browser until published. */
import { AlertTriangle, Loader2, Save, Undo2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { errorMessage } from "@/lib/api/client";
import { parseBlockedExams, type BlockedExam } from "@/lib/exam-quality";
import {
  canDiscard,
  discard,
  discardStale,
  isExamPublishBlock,
  markEditorBrowser,
  refresh,
  restoreStale,
  saveChanges,
  usePublishState,
} from "@/lib/publish-client";
import { PUBLISH_SLICES } from "@/lib/publish-keys";

export function SaveChangesBar() {
  const { loading, can } = usePlatformSession();
  const { changed, saving, stale } = usePublishState();
  const [blockedExams, setBlockedExams] = useState<BlockedExam[]>([]);
  const barRef = useRef<HTMLDivElement>(null);

  const visible = !loading && (changed.length > 0 || stale.length > 0 || blockedExams.length > 0);

  // The bar sits over the bottom of the page. Pad the page by its height while it is shown, so the
  // last buttons (e.g. Publish at the foot of a list) can still be reached on desktop and mobile.
  useEffect(() => {
    const el = barRef.current;
    if (!visible || !el) return;
    const apply = () => {
      document.body.style.paddingBottom = `${el.offsetHeight + 24}px`;
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.body.style.paddingBottom = "";
    };
  }, [visible]);

  // The stores write straight to browser storage, so look for edits rather than waiting to be told.
  useEffect(() => {
    markEditorBrowser();
    refresh();
    const timer = window.setInterval(refresh, 1500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!changed.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length]);

  if (!visible) return null;
  const names = [
    ...new Set(PUBLISH_SLICES.filter((s) => changed.includes(s.id)).map((s) => s.label)),
  ];
  const staleNames = [
    ...new Set(PUBLISH_SLICES.filter((s) => stale.includes(s.id)).map((s) => s.label)),
  ];
  const PAYMENT_SLICES = new Set<string>(["admin.settings", "rewards-control"]);
  const ACADEMIC_SLICES = new Set<string>([
    "library",
    "library-deleted",
    "categories",
    "admin.content",
    "admin.exams",
    "model-exams",
    "mock-courses",
  ]);
  const allowed =
    can("settings.manage") ||
    changed.every(
      (id) =>
        (can("academics.manage") && ACADEMIC_SLICES.has(id)) ||
        (can("payments.manage") && PAYMENT_SLICES.has(id)),
    );

  const save = async () => {
    try {
      setBlockedExams([]);
      await saveChanges();
      toast.success("Saved. Everyone now sees these changes.");
    } catch (e) {
      if (isExamPublishBlock(e)) {
        const list = parseBlockedExams(e);
        setBlockedExams(list);
        toast.error("Some exams could not be published", {
          description:
            list.length > 0
              ? `${list.length} exam${list.length !== 1 ? "s" : ""} reverted to Draft. Your other edits were kept.`
              : errorMessage(e),
        });
        return;
      }
      toast.error("Not saved", { description: errorMessage(e) });
    }
  };

  return (
    <div
      ref={barRef}
      role="region"
      aria-label="Unsaved changes"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl space-y-2.5 rounded-2xl border border-amber-300 bg-white px-4 py-3 shadow-xl dark:border-amber-700 dark:bg-slate-900"
    >
      {blockedExams.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/8 px-3 py-2.5 text-xs text-rose-900 dark:text-rose-200"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
              Publish blocked — reverted to Draft (your other edits were kept)
            </p>
            <button
              type="button"
              aria-label="Dismiss publish errors"
              onClick={() => setBlockedExams([])}
              className="rounded p-0.5 text-rose-700/80 hover:text-rose-900 dark:text-rose-300 cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <ul className="mt-1.5 max-h-40 space-y-1 overflow-y-auto pr-1">
            {blockedExams.map((item) => (
              <li key={item.id} className="leading-snug">
                <span className="font-mono font-semibold">{item.id}</span>{" "}
                <span className="font-medium">{item.title}</span>:{" "}
                <span className="opacity-90">{item.reasons.join(" · ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {stale.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800/60">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Older copies in this browser</p>
            <p className="truncate text-xs text-slate-500" title={staleNames.join(", ")}>
              {staleNames.join(", ")} differ from the published version. Nothing was changed.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => restoreStale()}>
            Restore as draft
          </Button>
          <Button variant="outline" size="sm" onClick={() => discardStale()}>
            Discard and use published
          </Button>
        </div>
      )}

      {changed.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">
              {allowed ? "You have unsaved changes" : "Sign in as admin to save these changes"}
            </p>
            <p className="truncate text-xs text-slate-500" title={names.join(", ")}>
              {names.join(", ")}
            </p>
          </div>
          {canDiscard() && (
            <Button
              variant="outline"
              disabled={saving}
              className="gap-1.5"
              onClick={() => {
                if (window.confirm("Throw away your unsaved changes?")) {
                  setBlockedExams([]);
                  discard();
                }
              }}
            >
              <Undo2 className="size-4" /> Discard
            </Button>
          )}
          <Button disabled={saving || !allowed} className="gap-1.5" onClick={() => void save()}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      )}
    </div>
  );
}
