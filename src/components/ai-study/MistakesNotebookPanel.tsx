import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Loader2,
  MessageSquare,
  RotateCcw,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { useAuth } from "@/hooks/use-auth";
import { listAiStudyMistakesFn, resolveAiStudyMistakeFn } from "@/lib/api/ai-study-db.functions";
import type { StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

interface MistakeEntry {
  studySetId: string;
  setTitle: string;
  questionId: string;
  chapterTitle: string;
  questionText: string;
  correctAnswer: string;
  userAnswer: string;
  explanation: string;
  sourceRef?: string;
  missCount: number;
  resolved: boolean;
  lastMissedAt: string;
}

export function MistakesNotebookPanel({
  studySet,
  onAskTutor,
  onPracticeWeak,
}: {
  studySet: StudySet | null;
  onAskTutor: (prompt: string, label?: string) => void;
  onPracticeWeak?: (setId: string) => void;
}) {
  const { loggedIn } = useAuth();
  const [items, setItems] = useState<MistakeEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<"unresolved" | "all">("unresolved");
  const [scopeSetOnly, setScopeSetOnly] = useState(false);

  const load = useCallback(async () => {
    if (!loggedIn) return;
    setLoading(true);
    try {
      const res = await listAiStudyMistakesFn({
        data: { studySetId: scopeSetOnly && studySet ? studySet.id : undefined },
      });
      if (res.ok) setItems(res.data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [loggedIn, scopeSetOnly, studySet]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleResolved = async (item: MistakeEntry) => {
    const next = !item.resolved;
    setItems((prev) =>
      prev.map((m) =>
        m.studySetId === item.studySetId && m.questionId === item.questionId
          ? { ...m, resolved: next }
          : m,
      ),
    );
    const res = await resolveAiStudyMistakeFn({
      data: {
        studySetId: item.studySetId,
        questionId: item.questionId,
        resolved: next,
      },
    });
    if (res.ok) {
      toast.success(next ? "Marked mistake as mastered" : "Moved back to active mistakes");
    }
  };

  if (!loggedIn) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-8 text-center">
        <Flame className="mx-auto size-8 text-amber-500" />
        <p className="mt-2 text-sm font-bold">Sign in to use the Mistakes Notebook</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Questions you miss in quizzes and exams are tracked per account so you can review and
          master them.
        </p>
        <a
          href="/login?redirect=/ai-study"
          className="mt-4 inline-flex items-center rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
        >
          Sign In
        </a>
      </div>
    );
  }

  const shown = items.filter((m) => (filter === "unresolved" ? !m.resolved : true));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-muted/30 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("unresolved")}
            className={cn(
              "rounded-lg px-2.5 py-1 text-xs font-semibold",
              filter === "unresolved"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Needs Review ({items.filter((m) => !m.resolved).length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={cn(
              "rounded-lg px-2.5 py-1 text-xs font-semibold",
              filter === "all"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            All ({items.length})
          </button>
          {studySet && (
            <label className="ml-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={scopeSetOnly}
                onChange={(e) => setScopeSetOnly(e.target.checked)}
              />
              This course only
            </label>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
        >
          <RotateCcw className="size-3" /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading mistakes notebook…
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <CheckCircle2 className="mx-auto size-8 text-emerald-500" />
          <p className="mt-2 text-sm font-bold">
            {filter === "unresolved" ? "No unresolved mistakes!" : "No recorded mistakes yet."}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Missed exam or quiz questions will appear here automatically with their explanations and
            source references.
          </p>
        </div>
      ) : (
        <ul className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {shown.map((m) => (
            <li
              key={`${m.studySetId}:${m.questionId}`}
              className="rounded-2xl border border-border bg-card p-4 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                    {m.setTitle} · {m.chapterTitle}
                    {m.sourceRef ? ` (${m.sourceRef})` : ""}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">{m.questionText}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="size-3" /> Missed {m.missCount}x
                </span>
              </div>

              <div className="grid gap-2 rounded-xl bg-muted/40 p-2.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    Your answer:{" "}
                  </span>
                  <span>{m.userAnswer || "—"}</span>
                </div>
                <div>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Correct answer:{" "}
                  </span>
                  <span>{m.correctAnswer}</span>
                </div>
              </div>

              {m.explanation && (
                <p className="text-xs leading-relaxed text-muted-foreground">{m.explanation}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onAskTutor(
                      `I missed this question from "${m.chapterTitle}":\nQuestion: ${m.questionText}\nCorrect answer: ${m.correctAnswer}\n\nPlease explain the underlying concept simply with an example so I never miss it again.`,
                      `Explain mistake: ${m.chapterTitle}`,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-sky-700"
                >
                  <MessageSquare className="size-3" /> Explain with AI Tutor
                </button>
                {onPracticeWeak && (
                  <button
                    type="button"
                    onClick={() => onPracticeWeak(m.studySetId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                  >
                    Open Exam
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleResolved(m)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                >
                  <CheckCircle2 className="size-3.5 text-emerald-500" />
                  {m.resolved ? "Resolved" : "Mark Resolved"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
