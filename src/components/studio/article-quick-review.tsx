/** Read a submission (or a change to a live article) and decide on it without leaving the list. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, PencilLine, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BADGES_KEY } from "@/components/cms/cms-shell";
import { AppLink, Skeleton } from "@/components/platform/ui";
import { studioHref } from "@/components/studio/studio-nav";
import { BlockWriter } from "@/components/studio/writer-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  getArticleForEditFn,
  reviewArticleEditFn,
  reviewArticleFn,
} from "@/lib/api/blog.functions";

export function ArticleQuickReview({
  id,
  categories,
  onClose,
}: {
  id: string;
  categories: { id: string; name: string }[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const article = useQuery({
    queryKey: ["platform", "cms", "article-quick", id],
    queryFn: async () => unwrap(getArticleForEditFn({ data: { id } })),
    refetchOnMount: "always",
  });
  const a = article.data;
  // A change to a live article takes the writer's new version; a new submission is the article.
  const change = a?.edit?.status === "pending" ? a.edit : null;
  const view = change ?? a;
  const waiting = !!change || a?.status === "pending";
  const category = categories.find((c) => c.id === view?.categoryId)?.name;

  const decide = async (decision: "approve" | "reject") => {
    setBusy(true);
    try {
      const data = { id, decision, note: note.trim() || null };
      if (change) await unwrap(reviewArticleEditFn({ data }));
      else await unwrap(reviewArticleFn({ data }));
      toast.success(
        decision === "approve" ? "Approved and published." : "Sent back to the writer.",
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["platform", "cms"] }),
        qc.invalidateQueries({ queryKey: BADGES_KEY }),
      ]);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[90vh] max-w-3xl flex-col gap-0 p-0"
      >
        <DialogHeader className="border-b border-slate-200 px-5 py-4 text-left dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-400">
            {change ? "Changes to a live article" : "New submission"}
          </p>
          <DialogTitle className="font-serif text-xl">{view?.title ?? "Loading…"}</DialogTitle>
          {view && (
            <p className="text-xs text-slate-500">
              {[category, ...view.tags].filter(Boolean).join(" · ")}
            </p>
          )}
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {article.isError && (
            <p className="text-sm text-rose-700">{errorMessage(article.error)}</p>
          )}
          {article.isPending && <Skeleton className="h-64 rounded-xl" />}
          {view && (
            <>
              {view.coverUrl && (
                <img
                  src={view.coverUrl}
                  alt={view.coverAlt ?? ""}
                  className="mb-4 aspect-[16/9] w-full rounded-xl object-cover"
                />
              )}
              <p className="text-slate-600 dark:text-slate-300">{view.excerpt}</p>
              {/* Sanitised by the server when it was saved. */}
              <div
                className="prose prose-slate mt-3 max-w-none dark:prose-invert [&_img]:rounded-lg"
                dangerouslySetInnerHTML={{ __html: view.contentHtml }}
              />
              {view.contentHtmlAm && (
                <div lang="am" className="mt-6 border-t pt-4">
                  <h3 className="font-bold">{view.titleAm}</h3>
                  <div dangerouslySetInnerHTML={{ __html: view.contentHtmlAm }} />
                </div>
              )}
            </>
          )}
        </div>

        {a && (
          <div className="border-t border-slate-200 px-5 py-3 dark:border-slate-800">
            {rejecting ? (
              <div className="space-y-2">
                <label htmlFor="article-note" className="block text-sm font-semibold">
                  What should the writer fix? They will see this.
                </label>
                <Textarea
                  id="article-note"
                  autoFocus
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    disabled={busy || note.trim().length < 5}
                    onClick={() => void decide("reject")}
                  >
                    Send back
                  </Button>
                  <Button variant="outline" onClick={() => setRejecting(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {waiting && (
                  <>
                    <Button
                      className="gap-1.5"
                      disabled={busy}
                      onClick={() => void decide("approve")}
                    >
                      {busy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                      Approve & publish
                    </Button>
                    <Button
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => setRejecting(true)}
                    >
                      <Undo2 className="size-4" /> Send back
                    </Button>
                  </>
                )}
                {a.createdBy && (
                  <span className="[&>button]:mt-0">
                    <BlockWriter writerId={a.createdBy} />
                  </span>
                )}
                <Button asChild variant="ghost" className="ml-auto gap-1.5">
                  <AppLink href={studioHref("blog", id)} onClick={onClose}>
                    <PencilLine className="size-4" /> Full editor
                  </AppLink>
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
