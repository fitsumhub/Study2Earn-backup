/** One "Save changes" button for every admin edit that lives in this browser until published. */
import { Loader2, Save, Undo2 } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { errorMessage } from "@/lib/api/client";
import {
  canDiscard,
  discard,
  markEditorBrowser,
  refresh,
  saveChanges,
  usePublishState,
} from "@/lib/publish-client";
import { PUBLISH_SLICES } from "@/lib/publish-keys";

export function SaveChangesBar() {
  const { loading, can } = usePlatformSession();
  const { changed, saving } = usePublishState();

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

  if (loading || !changed.length) return null;
  const names = [
    ...new Set(PUBLISH_SLICES.filter((s) => changed.includes(s.id)).map((s) => s.label)),
  ];
  const PAYMENT_SLICES = new Set<string>(["admin.settings", "rewards-control"]);
  const ACADEMIC_SLICES = new Set<string>([
    "library",
    "library-deleted",
    "categories",
    "admin.content",
    "admin.exams",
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
      await saveChanges();
      toast.success("Saved. Everyone now sees these changes.");
    } catch (e) {
      toast.error("Not saved", { description: errorMessage(e) });
    }
  };

  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-white px-4 py-3 shadow-xl dark:border-amber-700 dark:bg-slate-900"
    >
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
            if (window.confirm("Throw away your unsaved changes?")) discard();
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
  );
}
