import { CheckCircle2, Undo2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ArticleEditDto } from "@/lib/platform/types";

/** What a writer wants to change on a live article, with the approve / reject decision. */
export function ArticleEditReview({
  edit,
  categoryName,
  busy,
  onDecide,
}: {
  edit: ArticleEditDto;
  categoryName: string | null;
  busy: boolean;
  onDecide: (decision: "approve" | "reject", note?: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");

  return (
    <section
      aria-labelledby="edit-review"
      className="mb-6 rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-4 dark:border-amber-800 dark:bg-amber-950/20 sm:p-5"
    >
      <h2 id="edit-review" className="text-base font-bold">
        The writer changed this article — waiting for your decision
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Below is their new version. Readers still see the current one (in the editor underneath)
        until you approve.
      </p>

      <div className="mt-4 max-h-[28rem] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        {edit.coverUrl && (
          <img
            src={edit.coverUrl}
            alt={edit.coverAlt ?? ""}
            className="mb-3 aspect-[16/9] w-full max-w-md rounded-lg object-cover"
          />
        )}
        <h3 className="font-serif text-2xl font-bold">{edit.title}</h3>
        <p className="mt-1 text-xs text-slate-500">
          {[categoryName, ...edit.tags].filter(Boolean).join(" · ")}
        </p>
        <p className="mt-2 text-slate-600 dark:text-slate-300">{edit.excerpt}</p>
        {/* Sanitised by the server when the writer submitted it. */}
        <div
          className="prose prose-slate mt-3 max-w-none dark:prose-invert [&_img]:rounded-lg"
          dangerouslySetInnerHTML={{ __html: edit.contentHtml }}
        />
        {edit.contentHtmlAm && (
          <div lang="am" className="mt-6 border-t pt-4">
            <h3 className="font-bold">{edit.titleAm}</h3>
            <div dangerouslySetInnerHTML={{ __html: edit.contentHtmlAm }} />
          </div>
        )}
      </div>

      {rejecting ? (
        <div className="mt-4 space-y-2">
          <label htmlFor="edit-note" className="block text-sm font-semibold">
            Why are you rejecting it? The writer will see this.
          </label>
          <Textarea
            id="edit-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
          />
          <div className="flex gap-2">
            <Button
              variant="destructive"
              disabled={busy || note.trim().length < 5}
              onClick={() => onDecide("reject", note.trim())}
            >
              Reject changes
            </Button>
            <Button variant="outline" onClick={() => setRejecting(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button className="gap-1.5" disabled={busy} onClick={() => onDecide("approve")}>
            <CheckCircle2 className="size-4" /> Approve changes
          </Button>
          <Button variant="outline" className="gap-1.5" onClick={() => setRejecting(true)}>
            <Undo2 className="size-4" /> Reject
          </Button>
        </div>
      )}
    </section>
  );
}
