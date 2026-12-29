import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  Layers,
  ListChecks,
  Loader2,
  LogIn,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useIntegrations } from "@/hooks/use-integrations";
import { deleteAiStudyJobFn } from "@/lib/api/ai-study-db.functions";
import { listJobs, resumableJobs, deleteJob, subscribeJobs, type APlusJob } from "@/lib/aplus/jobs";
import type { APlusReport } from "@/lib/aplus/types";
import {
  regenerateAplusOutput,
  resumeAplus,
  retryAplusSection,
  runAplus,
  runningJobIds,
  upgradeAplus,
  verifyStudySetAnswers,
  type EngineProgress,
  type EngineResult,
} from "@/lib/aplus/engine";
import { mediaReady } from "@/lib/media-store";
import { cn } from "@/lib/utils";
import { UPLOAD_ACCEPT } from "./AIStudyHome";
import { APlusProgressDashboard } from "./APlusProgressDashboard";
import { APlusReportCard } from "./APlusReportCard";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A run cut off longer ago than this is offered, not restarted by itself. */
const AUTO_RESUME_MS = 15 * 60_000;

type Phase = "pick" | "batch" | "running" | "done" | "error" | "duplicate";

type Output = "notes" | "flashcards" | "exam";
/** A retry ("improve", no target) or a regeneration that waits for the student's yes. */
type Rebuild = { setId: string; target?: Output };

const OUTPUT_LABEL: Record<Output, string> = {
  notes: "Smart Notes",
  flashcards: "flashcards",
  exam: "exam questions",
};

interface QueueItem {
  id: string;
  file: File;
  status: "queued" | "running" | "done" | "failed";
  setId?: string;
  error?: string;
}

/**
 * Upload → automatic Smart Notes + Flashcards + Exam Quiz. Supports single or multiple files
 * (.pdf, .ppt/.pptx, .doc/.docx, .txt) as well as resumable/retryable stages and per-output regen.
 */
export function APlusUploader({
  open,
  initialFile,
  initialFiles,
  upgradeSetId,
  regenerateTarget,
  folderId,
  onClose,
  onReopen,
  onOpenSet,
}: {
  open: boolean;
  initialFile?: File | null;
  initialFiles?: File[] | null;
  /** Open in "improve" mode: re-run only the offline-built sections of this study set. */
  upgradeSetId?: string | null;
  /** Open in targeted regeneration mode for one output ("notes" | "flashcards" | "exam"). */
  regenerateTarget?: { setId: string; target: "notes" | "flashcards" | "exam" } | null;
  folderId?: string;
  onClose: () => void;
  /** Bring the window back while a run continues in the background. */
  onReopen?: () => void;
  onOpenSet: (setId: string, mode?: "notes" | "flashcards" | "quiz") => void;
}) {
  const { config } = useIntegrations();
  const [phase, setPhase] = useState<Phase>("pick");
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [result, setResult] = useState<Extract<EngineResult, { ok: true }> | null>(null);
  const [error, setError] = useState<{ message: string; jobId?: string; code?: string } | null>(
    null,
  );
  const [dup, setDup] = useState<{
    setId: string;
    fileName: string;
    file: File;
    files?: File[];
  } | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [pending, setPending] = useState<APlusJob[]>([]);
  /** Interrupted jobs the student waved away for this visit (they stay in the window's list). */
  const [dismissed, setDismissed] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const startedFor = useRef<File | null>(null);
  const startedBatchFor = useRef<File[] | null>(null);
  const upgradedFor = useRef<string | null>(null);
  const regenFor = useRef<string | null>(null);
  const [drag, setDrag] = useState(false);
  /** Nothing the student already has is replaced before they agree to it. */
  const [rebuild, setRebuild] = useState<Rebuild | null>(null);

  const creds = useCallback(() => {
    const provider = config.aiStudy?.provider || "gemini";
    const s = config.aiStudy?.providers?.[provider];
    return {
      provider,
      apiKey: s?.apiKey?.trim() || config.aiStudy?.apiKey?.trim() || undefined,
      baseUrl: s?.baseUrl || undefined,
      model: s?.model || undefined,
    };
  }, [config.aiStudy]);

  const handle = useCallback(
    (r: EngineResult, file?: File) => {
      if (r.ok) {
        setResult(r);
        setPhase("done");
        // The window may have been closed while this ran in the background: say so where they are.
        toast.success("Your A+ materials are ready", {
          action: { label: "Open", onClick: () => onOpenSet(r.setId, "notes") },
        });
      } else if ("duplicateOf" in r) {
        setDup({ ...r.duplicateOf, file: file! });
        setPhase("duplicate");
      } else if ("queued" in r && r.queued) {
        setError({ message: r.error, jobId: r.jobId, code: "queued" });
        setPhase("error");
        toast.info("Queued for background retry — you can close this page or click Retry later.");
      } else {
        setError({ message: r.error, jobId: r.jobId, code: r.code });
        setPhase("error");
      }
    },
    [onOpenSet],
  );

  const [stopping, setStopping] = useState(false);
  const [verifyingSet, setVerifyingSet] = useState(false);
  /** Only the newest run may update the window: a cancelled one can still be finishing. */
  const runRef = useRef(0);
  const notesToldFor = useRef<string | null>(null);

  const onVerificationUpdate = useCallback((setId: string, report: APlusReport) => {
    setResult((prev) => (prev && prev.setId === setId ? { ...prev, report } : prev));
  }, []);

  const verifyDoneSet = useCallback(
    async (setId: string) => {
      if (verifyingSet) return;
      setVerifyingSet(true);
      try {
        const res = await verifyStudySetAnswers({ setId, creds: creds() });
        if (res.ok) {
          setResult((prev) =>
            prev && prev.setId === setId ? { ...prev, report: res.report } : prev,
          );
          if (res.remainingUnverified === 0) {
            toast.success(`Verified ${res.confirmed} answer${res.confirmed === 1 ? "" : "s"}`);
          } else {
            toast.info(
              `Verified ${res.confirmed}; ${res.remainingUnverified} still could not be verified.`,
            );
          }
        } else {
          toast.error(res.error);
        }
      } finally {
        setVerifyingSet(false);
      }
    },
    [creds, verifyingSet],
  );

  /** A retry of an existing set keeps its job on Cancel: without it, it cannot be retried again. */
  const keepJobOnCancel = useRef(false);

  const launch = useCallback(
    async (
      run: (signal: AbortSignal, onProgress: (p: EngineProgress) => void) => Promise<EngineResult>,
      file?: File,
      keepJob = false,
    ) => {
      keepJobOnCancel.current = keepJob;
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      const id = ++runRef.current;
      setPhase("running");
      setStopping(false);
      setError(null);
      setProgress(null);
      const r = await run(ac.signal, (p) => {
        if (id === runRef.current) setProgress(p);
      });
      if (id === runRef.current) handle(r, file);
    },
    [handle],
  );

  const start = useCallback(
    (file: File, allowDuplicate = false) =>
      launch(
        (signal, onProgress) =>
          runAplus({
            file,
            folderId,
            allowDuplicate,
            creds: creds(),
            signal,
            onProgress,
            onVerificationUpdate,
          }),
        file,
      ),
    [creds, folderId, launch, onVerificationUpdate],
  );

  const startCombined = useCallback(
    (files: File[], allowDuplicate = false) =>
      launch(
        (signal, onProgress) =>
          runAplus({
            files,
            folderId,
            allowDuplicate,
            creds: creds(),
            signal,
            onProgress,
            onVerificationUpdate,
          }),
        files[0],
      ),
    [creds, folderId, launch, onVerificationUpdate],
  );

  const startBatchQueue = useCallback(
    async (files: File[]) => {
      const items: QueueItem[] = files.map((file, i) => ({
        id: `q-${Date.now()}-${i}`,
        file,
        status: "queued",
      }));
      setQueue(items);
      setPhase("batch");

      for (let i = 0; i < items.length; i++) {
        setQueue((prev) => prev.map((q, k) => (k === i ? { ...q, status: "running" } : q)));
        const ac = new AbortController();
        abortRef.current = ac;
        const r = await runAplus({
          file: items[i].file,
          folderId,
          allowDuplicate: false,
          creds: creds(),
          signal: ac.signal,
          onProgress: (p) => setProgress(p),
        });
        if (r.ok) {
          setQueue((prev) =>
            prev.map((q, k) => (k === i ? { ...q, status: "done", setId: r.setId } : q)),
          );
        } else if ("duplicateOf" in r) {
          setQueue((prev) =>
            prev.map((q, k) =>
              k === i ? { ...q, status: "done", setId: r.duplicateOf.setId } : q,
            ),
          );
        } else {
          setQueue((prev) =>
            prev.map((q, k) => (k === i ? { ...q, status: "failed", error: r.error } : q)),
          );
        }
      }
    },
    [creds, folderId],
  );

  const handleSelectedFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      if (files.length === 1) {
        void start(files[0]);
        return;
      }
      setQueue(
        files.map((file, i) => ({
          id: `q-${Date.now()}-${i}`,
          file,
          status: "queued",
        })),
      );
      setPhase("batch");
    },
    [start],
  );

  const resume = useCallback(
    (jobId: string) =>
      launch((signal, onProgress) =>
        resumeAplus({ jobId, creds: creds(), signal, onProgress, onVerificationUpdate }),
      ),
    [creds, launch, onVerificationUpdate],
  );

  const upgrade = useCallback(
    (setId: string) =>
      launch(
        (signal, onProgress) =>
          upgradeAplus({ setId, creds: creds(), signal, onProgress, onVerificationUpdate }),
        undefined,
        true,
      ),
    [creds, launch, onVerificationUpdate],
  );

  const regenerate = useCallback(
    (setId: string, target: "notes" | "flashcards" | "exam") =>
      launch((signal, onProgress) =>
        regenerateAplusOutput({
          setId,
          target,
          creds: creds(),
          signal,
          onProgress,
          onVerificationUpdate,
        }),
      ),
    [creds, launch, onVerificationUpdate],
  );

  const retryPartOrChapter = useCallback(
    (params: { jobId: string; setId?: string; chapterId?: string; target?: Output }) =>
      launch((signal, onProgress) =>
        retryAplusSection({ ...params, creds: creds(), signal, onProgress, onVerificationUpdate }),
      ),
    [creds, launch, onVerificationUpdate],
  );

  const cancel = () => {
    const jobId = progress?.jobId;
    abortRef.current?.abort();
    runRef.current++; // ignore whatever the abandoned run still reports
    if (jobId && !keepJobOnCancel.current) {
      deleteJob(jobId);
      void deleteAiStudyJobFn({ data: { jobId } }).catch(() => {});
    }
    setPending(resumableJobs());
    setPhase("pick");
    setProgress(null);
    toast.message(
      progress?.previewSetId
        ? "Cancelled. The notes already saved stay in your library."
        : "Cancelled.",
    );
  };

  // A refresh or a closed tab cuts a run off: pick it up again by itself.
  const resumeRef = useRef(resume);
  resumeRef.current = resume;
  useEffect(() => {
    let off = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        await mediaReady;
        const held = await runningJobIds();
        const cut = listJobs().find(
          (j) =>
            j.status === "running" && !held.has(j.id) && Date.now() - j.updatedAt < AUTO_RESUME_MS,
        );
        if (!cut || off || runRef.current > 0) return;
        toast.message(`Continuing “${cut.fileName}” where it stopped`);
        void resumeRef.current(cut.id);
      })();
    }, 1200);
    return () => {
      off = true;
      window.clearTimeout(timer);
    };
  }, []);

  const readNotes = useCallback(
    (setId: string) => {
      onOpenSet(setId, "notes");
      onClose();
    },
    [onOpenSet, onClose],
  );

  // Say it where the student is, once: the notes can be read before the rest is done.
  useEffect(() => {
    const setId = progress?.previewSetId;
    if (!setId || phase !== "running" || open || notesToldFor.current === setId) return;
    notesToldFor.current = setId;
    toast.success("Your Smart Notes are ready to read", {
      action: { label: "Read", onClick: () => onOpenSet(setId, "notes") },
    });
  }, [progress?.previewSetId, phase, open, onOpenSet]);

  // Auto-start single or multi-file batch when handed initialFiles.
  useEffect(() => {
    if (!open || !initialFiles?.length || startedBatchFor.current === initialFiles) return;
    startedBatchFor.current = initialFiles;
    if (phase === "running") {
      toast.message("Still working on your last file — add these when it finishes.");
    } else {
      handleSelectedFiles(initialFiles);
    }
  }, [open, initialFiles, phase, handleSelectedFiles]);

  useEffect(() => {
    if (!open || !initialFile || initialFiles?.length || startedFor.current === initialFile) return;
    startedFor.current = initialFile;
    if (phase === "running")
      toast.message("Still working on your last file — add this one when it's done.");
    else void start(initialFile);
  }, [open, initialFile, initialFiles, phase, start]);

  // "Improve with AI" on an existing set.
  useEffect(() => {
    if (!open || !upgradeSetId || upgradedFor.current === upgradeSetId) return;
    upgradedFor.current = upgradeSetId;
    if (phase === "running")
      toast.message("Still working on your last file — try again when it's done.");
    else setRebuild({ setId: upgradeSetId });
  }, [open, upgradeSetId, phase]);

  // Targeted single-output regeneration ("notes" | "flashcards" | "exam").
  useEffect(() => {
    if (!open || !regenerateTarget) return;
    const tag = `${regenerateTarget.setId}:${regenerateTarget.target}`;
    if (regenFor.current === tag) return;
    regenFor.current = tag;
    if (phase === "running")
      toast.message("Still working on your last file — try again when it's done.");
    else setRebuild(regenerateTarget);
  }, [open, regenerateTarget, phase]);

  // Keep the list of unfinished jobs current — also while the window is closed, so a run that was
  // cut off by a reload can be offered again (jobs go quiet when their tab dies: re-check by time too).
  useEffect(() => {
    const sync = () => setPending(resumableJobs());
    sync();
    const off = subscribeJobs(sync);
    const timer = window.setInterval(sync, 10_000);
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, []);

  // Closing the window never stops a run: it keeps going in the background (see the chip below) and
  // the engine notifies when it is done. Only an idle window is reset.
  useEffect(() => {
    if (!open && phase !== "running") {
      startedFor.current = null;
      startedBatchFor.current = null;
      upgradedFor.current = null;
      regenFor.current = null;
      setPhase("pick");
      setProgress(null);
      setResult(null);
      setError(null);
      setDup(null);
      setQueue([]);
      setRebuild(null);
    }
  }, [open, phase]);

  if (!open) {
    if (phase !== "running") {
      // Work that was cut off (tab closed, page reloaded, paused) is offered again, one tap to continue.
      const cutOff = pending.find(
        (j) => (j.status === "running" || j.status === "cancelled") && !dismissed.includes(j.id),
      );
      if (!cutOff) return null;
      return (
        <div
          role="status"
          className="mx-auto mt-2 flex w-[calc(100%-1.5rem)] max-w-3xl items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 sm:w-[calc(100%-3rem)]"
        >
          <RotateCcw className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p
            className="min-w-0 flex-1 truncate text-xs"
            title={`${cutOff.fileName} — continues where it stopped`}
          >
            <span className="font-bold">Unfinished upload</span>
            <span className="text-muted-foreground"> · {cutOff.fileName}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              onReopen?.();
              void resume(cutOff.id);
            }}
            className="shrink-0 rounded-lg bg-sky-600 px-3 py-1 text-xs font-bold text-white hover:bg-sky-700"
          >
            Resume
          </button>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setDismissed((d) => [...d, cutOff.id])}
            className="shrink-0 rounded-lg p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>
      );
    }
    const percent = Math.max(2, Math.min(100, progress?.percent ?? 2));
    return (
      <button
        type="button"
        onClick={onReopen}
        className="mx-auto mt-2 flex w-[calc(100%-1.5rem)] max-w-3xl items-center gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-left transition hover:border-sky-500 sm:w-[calc(100%-3rem)]"
        aria-label="Show A+ generation progress"
      >
        <Loader2 className="size-4 shrink-0 animate-spin text-sky-500" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs">
            <span className="font-bold">Building your A+ materials…</span>
            <span className="text-muted-foreground">
              {" "}
              {percent}% · {progress?.message ?? "Starting"}
            </span>
          </span>
          <span className="mt-1 block h-1 overflow-hidden rounded-full bg-sky-500/20">
            <span
              className="block h-full rounded-full bg-sky-500 transition-all"
              style={{ width: `${percent}%` }}
            />
          </span>
        </span>
        <span className="shrink-0 text-xs font-semibold text-sky-700 dark:text-sky-300">View</span>
      </button>
    );
  }

  const running = phase === "running";

  const confirmRebuild = () => {
    if (!rebuild) return;
    const { setId, target } = rebuild;
    setRebuild(null);
    if (target) void regenerate(setId, target);
    else void upgrade(setId);
  };
  const cancelRebuild = () => {
    setRebuild(null);
    // The window was opened only to ask this: close it again.
    if (phase === "pick") onClose();
  };
  const question = rebuild && (
    <AlertDialog open>
      <AlertDialogContent onEscapeKeyDown={cancelRebuild}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {rebuild.target
              ? `Replace your ${OUTPUT_LABEL[rebuild.target]}?`
              : "Replace the offline-built parts with AI?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {rebuild.target
              ? `The ${OUTPUT_LABEL[rebuild.target]} built from your document will be replaced with a new version. What the AI wrote is only replaced by new AI content.`
              : "The AI will rewrite the sections that were built offline and replace the flashcards and questions made from them. What the AI already wrote stays."}{" "}
            Cards and questions you added yourself are kept.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={cancelRebuild}>Keep what I have</AlertDialogCancel>
          <AlertDialogAction onClick={confirmRebuild}>
            {rebuild.target ? "Regenerate" : "Replace with AI version"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  // Opened only to ask: show the question by itself, not an empty upload window behind it.
  if (question && phase === "pick") return question;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Build study materials from your file"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
    >
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold">
              <Sparkles className="size-5 text-amber-500" /> A+ AI Learning Engine
            </h2>
            <p className="text-xs text-muted-foreground">
              Upload a lecture → Smart Notes, Flashcards and an Exam Quiz are built automatically.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => {
              if (running)
                toast.message("Still working in the background — we'll tell you when it's ready.");
              onClose();
            }}
            className="rounded-full p-2 text-muted-foreground hover:bg-muted"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {phase === "pick" && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  const dropped = Array.from(e.dataTransfer.files);
                  if (dropped.length) handleSelectedFiles(dropped);
                }}
                className={cn(
                  "rounded-2xl border-2 border-dashed p-10 text-center transition",
                  drag ? "border-sky-500 bg-sky-500/5" : "border-border",
                )}
              >
                <FileUp className="mx-auto size-10 text-muted-foreground" />
                <p className="mt-3 font-semibold">Drop any book, slide, or document file</p>
                <p className="text-xs text-muted-foreground">
                  PDF, EPUB, MOBI/AZW3, FB2, XPS, PowerPoint, Word, ODT/ODP, RTF, HTML, Markdown,
                  TXT, XLSX/CSV &amp; more — up to 100 MB each.
                </p>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="mt-4 rounded-xl bg-sky-600 px-5 py-2 text-sm font-bold text-white hover:bg-sky-700"
                >
                  Choose file(s)
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  className="hidden"
                  accept={UPLOAD_ACCEPT}
                  onChange={(e) => {
                    const selected = e.target.files ? Array.from(e.target.files) : [];
                    if (selected.length) handleSelectedFiles(selected);
                    e.target.value = "";
                  }}
                />
              </div>
              {pending.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Unfinished uploads</p>
                  {pending.slice(0, 4).map((j) => (
                    <div
                      key={j.id}
                      className="flex items-center gap-3 rounded-xl border border-border px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{j.fileName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {j.status === "failed"
                            ? (j.error ?? "Failed")
                            : j.status === "partial"
                              ? "Finished with gaps — resume to fill them"
                              : j.status === "cancelled"
                                ? "Paused"
                                : "Stopped before finishing"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void resume(j.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <RotateCcw className="size-3" /> Resume
                      </button>
                      <button
                        type="button"
                        aria-label="Discard"
                        onClick={() => {
                          deleteJob(j.id);
                          void deleteAiStudyJobFn({ data: { jobId: j.id } }).catch(() => {});
                          setPending(resumableJobs());
                        }}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {phase === "batch" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-muted/30 p-4">
                <p className="text-sm font-bold">
                  {queue.length} document{queue.length === 1 ? "" : "s"} queued
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Combine all documents into one unified course Study Set, or generate a separate
                  set for each file.
                </p>
              </div>
              <ul className="max-h-64 space-y-2 overflow-y-auto">
                {queue.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2"
                  >
                    <FileText className="size-4 shrink-0 text-sky-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{item.file.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {(item.file.size / 1024).toFixed(1)} KB
                        {item.status === "running" && progress?.message
                          ? ` · ${progress.message}`
                          : item.status === "failed" && item.error
                            ? ` · ${item.error}`
                            : item.status === "done"
                              ? " · Ready"
                              : ""}
                      </p>
                    </div>
                    {item.status === "running" && (
                      <Loader2 className="size-4 shrink-0 animate-spin text-sky-500" />
                    )}
                    {item.status === "done" && item.setId && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSet(item.setId!, "notes");
                          onClose();
                        }}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Open
                      </button>
                    )}
                    {item.status === "queued" && (
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() =>
                          setQueue((prev) => {
                            const next = prev.filter((q) => q.id !== item.id);
                            if (next.length === 0) setPhase("pick");
                            return next;
                          })
                        }
                        className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={queue.some((q) => q.status === "running") || queue.length === 0}
                  onClick={() => void startCombined(queue.map((q) => q.file))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  <Sparkles className="size-3.5" /> Combine into 1 Study Set
                </button>
                <button
                  type="button"
                  disabled={queue.some((q) => q.status === "running") || queue.length === 0}
                  onClick={() => void startBatchQueue(queue.map((q) => q.file))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                >
                  Generate Separately ({queue.length})
                </button>
                <button
                  type="button"
                  disabled={queue.some((q) => q.status === "running")}
                  onClick={() => {
                    setQueue([]);
                    setPhase("pick");
                  }}
                  className="rounded-xl px-3 py-2 text-xs text-muted-foreground hover:bg-muted"
                >
                  Back
                </button>
              </div>
            </div>
          )}

          {running && (
            <APlusProgressDashboard
              progress={progress}
              stopping={stopping}
              onReadNotes={readNotes}
              onPause={() => {
                setStopping(true);
                abortRef.current?.abort();
                toast.message(
                  "Pausing — your progress is saved. Resume it from the upload screen.",
                );
              }}
              onCancel={cancel}
              onRetryTask={
                progress?.jobId
                  ? (target) =>
                      void retryPartOrChapter({
                        jobId: progress.jobId!,
                        setId: progress.previewSetId ?? undefined,
                        target,
                      })
                  : undefined
              }
              onRetryChapter={
                progress?.jobId
                  ? (chapterId) =>
                      void retryPartOrChapter({
                        jobId: progress.jobId!,
                        setId: progress.previewSetId ?? undefined,
                        chapterId,
                      })
                  : undefined
              }
            />
          )}

          {phase === "done" && result && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/10 p-4">
                <CheckCircle2 className="size-8 text-emerald-500" />
                <div>
                  <p className="font-bold">
                    All materials are ready{result.partial ? " (with gaps)" : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Saved on this device — open them any time from your study sets.
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    icon: BookOpen,
                    label: "Smart Notes",
                    n: plural(result.report.coverage.filter((c) => c.notes).length, "chapter"),
                    mode: "notes",
                  },
                  {
                    icon: Layers,
                    label: "Flashcards",
                    n: plural(
                      result.report.coverage.reduce((a, c) => a + c.cards, 0),
                      "card",
                    ),
                    mode: "flashcards",
                  },
                  {
                    icon: ListChecks,
                    label: "Exam Quiz",
                    n: plural(
                      result.report.coverage.reduce((a, c) => a + c.questions, 0),
                      "question",
                    ),
                    mode: "quiz",
                  },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="flex flex-col justify-between rounded-2xl border border-border p-4 transition hover:border-sky-500 hover:bg-sky-500/5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSet(result.setId, c.mode as "notes" | "flashcards" | "quiz");
                        onClose();
                      }}
                      className="text-left"
                    >
                      <c.icon className="size-5 text-sky-500" />
                      <p className="mt-2 text-sm font-bold">{c.label}</p>
                      <p className="text-xs text-muted-foreground">{c.n}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void retryPartOrChapter({
                          jobId: result.jobId,
                          setId: result.setId,
                          target:
                            c.mode === "notes"
                              ? "notes"
                              : c.mode === "flashcards"
                                ? "flashcards"
                                : "exam",
                        })
                      }
                      className="mt-3 inline-flex w-fit items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <RotateCcw className="size-3" /> Retry {c.label}
                    </button>
                  </div>
                ))}
              </div>
              {result.partial && (
                <button
                  type="button"
                  onClick={() => void resume(result.jobId)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
                >
                  <RotateCcw className="size-4" /> Retry failed sections
                </button>
              )}
              <APlusReportCard
                report={result.report}
                compact
                verifying={verifyingSet}
                onVerifyAnswers={() => void verifyDoneSet(result.setId)}
                onUpgrade={() => setRebuild({ setId: result.setId })}
                onRetryChapter={(chapterId) =>
                  void retryPartOrChapter({
                    jobId: result.jobId,
                    setId: result.setId,
                    chapterId,
                  })
                }
                onRetryPart={(target) =>
                  void retryPartOrChapter({
                    jobId: result.jobId,
                    setId: result.setId,
                    target,
                  })
                }
              />
            </div>
          )}

          {phase === "error" && error && (
            <div className="space-y-4">
              <div
                className={`flex gap-3 rounded-2xl p-4 ${
                  error.code === "queued"
                    ? "bg-amber-500/10 text-amber-800 dark:text-amber-200"
                    : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                }`}
              >
                <AlertTriangle className="size-6 shrink-0" />
                <p className="text-sm">{error.message}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {error.code === "unauthenticated" && (
                  <a
                    href="/login?redirect=/ai-study"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
                  >
                    <LogIn className="size-4" /> Sign in to continue
                  </a>
                )}
                {error.jobId &&
                  !["empty", "no-ai", "nothing-to-improve", "busy", "unauthenticated"].includes(
                    error.code ?? "",
                  ) && (
                    <>
                      <button
                        type="button"
                        onClick={() => void resume(error.jobId!)}
                        className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white"
                      >
                        {error.code === "cancelled" ? "Resume" : "Retry"}
                      </button>
                      {(
                        [
                          ["notes", "Retry Notes"],
                          ["flashcards", "Retry Flashcards"],
                          ["exam", "Retry Exam"],
                        ] as const
                      ).map(([part, label]) => (
                        <button
                          key={part}
                          type="button"
                          onClick={() =>
                            void retryPartOrChapter({ jobId: error.jobId!, target: part })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold hover:bg-muted"
                        >
                          <RotateCcw className="size-3.5" /> {label}
                        </button>
                      ))}
                    </>
                  )}
                <button
                  type="button"
                  onClick={() => setPhase("pick")}
                  className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
                >
                  Choose another file
                </button>
              </div>
            </div>
          )}

          {phase === "duplicate" && dup && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-sky-500/10 p-4 text-sm">
                <p className="font-bold">You already uploaded this document</p>
                <p className="mt-1 text-muted-foreground">
                  “{dup.fileName}” was processed before and its materials are saved. Opening them is
                  instant and free.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onOpenSet(dup.setId, "notes");
                    onClose();
                  }}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white"
                >
                  Open existing materials
                </button>
                <button
                  type="button"
                  onClick={() => void start(dup.file, true)}
                  className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
                >
                  Generate again anyway
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {question}
    </div>
  );
}
