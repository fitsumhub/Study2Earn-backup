/** Read a submitted paper and decide on it without leaving the list. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, PencilLine, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BADGES_KEY } from "@/components/cms/cms-shell";
import type { ExamSlotFile } from "@/components/platform/exam-file-slot";
import { ExamSubmitFullPreview } from "@/components/platform/exam-submit-full-preview";
import { AppLink } from "@/components/platform/ui";
import { BlockSubmitter } from "@/components/studio/exam-controls";
import { studioHref } from "@/components/studio/studio-nav";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, unwrap } from "@/lib/api/client";
import { getExamForEditFn, reviewExamFn } from "@/lib/api/exams.functions";
import type { ExamEditorDto, ExamFileDto } from "@/lib/platform/types";

const slot = (f: ExamFileDto | null, extra: ExamFileDto[] = []): ExamSlotFile | null =>
  f
    ? ({
        ...f,
        size: f.size + extra.reduce((n, x) => n + x.size, 0),
        pageCount: extra.length ? extra.length + 1 : f.pageCount,
        extraFiles: extra,
      } as ExamSlotFile)
    : null;

export function ExamQuickReview({
  id,
  onClose,
  onDecided,
}: {
  id: string;
  onClose: () => void;
  onDecided: () => void;
}) {
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const exam = useQuery({
    queryKey: ["platform", "cms", "exam-quick", id],
    queryFn: async () => unwrap(getExamForEditFn({ data: { id } })),
    refetchOnMount: "always",
  });
  const x: ExamEditorDto | undefined = exam.data;

  const decide = async (decision: "verify" | "reject") => {
    setBusy(true);
    try {
      await unwrap(reviewExamFn({ data: { id, decision, reason: reason.trim() || null } }));
      toast.success(
        decision === "verify" ? "Approved and published." : "Sent back to the submitter.",
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["platform", "cms"] }),
        qc.invalidateQueries({ queryKey: BADGES_KEY }),
      ]);
      onDecided();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (exam.isError) {
    toast.error(errorMessage(exam.error));
    onClose();
    return null;
  }
  if (!x) return null;

  const proposed = [
    x.submission?.proposedUniversity && `university “${x.submission.proposedUniversity}”`,
    x.submission?.proposedDepartment && `department “${x.submission.proposedDepartment}”`,
    x.submission?.proposedCourse && `course “${x.submission.proposedCourse}”`,
  ].filter(Boolean);
  const warn =
    "flex gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100";

  return (
    <ExamSubmitFullPreview
      title={x.title}
      eyebrow={x.submitter ? `Submitted by ${x.submitter.name}` : "Review paper"}
      inputMode={x.file ? "files" : "text"}
      paper={slot(x.file, x.extraFiles)}
      answer={slot(x.answerFile, x.answerExtraFiles)}
      paperText={x.paperText ?? ""}
      answerText={x.answerText ?? ""}
      onClose={onClose}
      notice={
        <div className="mb-3 space-y-2 empty:hidden">
          {x.similar.length > 0 && (
            <div className={warn}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                Possible duplicate of{" "}
                {x.similar.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && "; "}
                    <a href={`/past-exams/${s.slug}`} target="_blank" rel="noreferrer">
                      <u>{s.title}</u>
                    </a>
                  </span>
                ))}
              </p>
            </div>
          )}
          {proposed.length > 0 && (
            <div className={warn}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                The submitter typed a new {proposed.join(", ")}. Open the full editor to match it
                before approving.
              </p>
            </div>
          )}
          {x.submission?.note && (
            <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">
              <strong>Note from the submitter:</strong> {x.submission.note}
            </p>
          )}
        </div>
      }
      footer={
        rejecting ? (
          <div className="space-y-2">
            <label htmlFor="quick-reason" className="block text-sm font-semibold">
              What should the submitter fix?
            </label>
            <Textarea
              id="quick-reason"
              autoFocus
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="flex gap-2">
              <Button
                variant="destructive"
                disabled={busy || reason.trim().length < 5}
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
            {x.canReview && x.status !== "verified" && (
              <Button className="gap-1.5" disabled={busy} onClick={() => void decide("verify")}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Approve & publish
              </Button>
            )}
            {x.canReview && x.status !== "rejected" && x.status !== "archived" && (
              <Button variant="outline" className="gap-1.5" onClick={() => setRejecting(true)}>
                <Undo2 className="size-4" /> Send back
              </Button>
            )}
            {x.submitter && <BlockSubmitter writerId={x.submitter.id} />}
            <Button asChild variant="ghost" className="ml-auto gap-1.5">
              <AppLink href={studioHref("pastExams", id)} onClick={onClose}>
                <PencilLine className="size-4" /> Full editor
              </AppLink>
            </Button>
          </div>
        )
      }
    />
  );
}
