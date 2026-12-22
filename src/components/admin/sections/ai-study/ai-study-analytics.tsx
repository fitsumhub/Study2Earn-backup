import {
  Activity,
  AlertTriangle,
  BookOpen,
  Brain,
  FileText,
  Flame,
  GraduationCap,
  HelpCircle,
  Loader2,
  Pencil,
  RefreshCw,
  SpellCheck,
  Zap,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAdminAiStudy } from "@/lib/admin-ai-study-store";

export function AiStudyAnalytics({ onRunBenchmark }: { onRunBenchmark?: () => void }) {
  const { overview, loading, error, refresh } = useAdminAiStudy();

  const summary = overview?.summary ?? {
    totalSets: 0,
    totalDocuments: 0,
    totalWords: 0,
    totalFlashcards: 0,
    totalQuizzes: 0,
    totalWritten: 0,
    totalFillBlanks: 0,
    totalAttempts: 0,
    avgQuizScorePct: 0,
    unresolvedMistakes: 0,
    resolvedMistakes: 0,
    callsToday: 0,
    uploadsToday: 0,
    tokensToday: 0,
  };
  const mastery = overview?.masteryDistribution ?? {
    mastered: 0,
    familiar: 0,
    learning: 0,
    unfamiliar: 0,
    totalReviewed: 0,
  };
  const totalMasteryDenom = Math.max(
    1,
    mastery.mastered + mastery.familiar + mastery.learning + mastery.unfamiliar,
  );
  const masteredPct = Math.round((mastery.mastered / totalMasteryDenom) * 100);
  const familiarPct = Math.round((mastery.familiar / totalMasteryDenom) * 100);
  const learningPct = Math.round((mastery.learning / totalMasteryDenom) * 100);
  const unfamiliarPct = Math.round((mastery.unfamiliar / totalMasteryDenom) * 100);

  const subjectCounts = overview?.subjectCounts ?? {};
  const topWeakTopics = overview?.topWeakTopics ?? [];
  const recentAttempts = overview?.recentAttempts ?? [];

  return (
    <div className="space-y-6">
      {/* ── Top Visual Header ── */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400">
            <Activity className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                AI Study Mastery Telemetry &amp; Platform Analytics
              </h3>
              <Badge className="bg-cyan-50 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300 border-cyan-200">
                Live Postgres
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Platform-wide Postgres metrics across student documents, SRS cards, exam quiz
              attempts, and AI quotas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void refresh()}
            className="rounded-xl gap-1.5 text-xs font-semibold"
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Refresh DB Metrics
          </Button>
          {onRunBenchmark && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRunBenchmark}
              className="rounded-xl gap-1.5 text-xs font-semibold border-slate-200 hover:bg-slate-50 dark:border-slate-700"
            >
              <Zap className="size-3.5 text-amber-500" />
              Run Engine Latency Benchmark
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300"
        >
          Could not load Postgres analytics: {error}
        </div>
      )}

      {/* ── KPI 5-Box Grid ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card className="rounded-2xl border-slate-200 dark:border-slate-800 p-4 space-y-1 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Curricula</span>
            <BookOpen className="size-4 text-blue-500" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {summary.totalSets}
          </p>
          <span className="text-[10px] text-slate-400">
            {summary.totalDocuments} uploaded files
          </span>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-slate-800 p-4 space-y-1 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Flashcards</span>
            <Brain className="size-4 text-amber-500" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-amber-600 dark:text-amber-400">
            {summary.totalFlashcards}
          </p>
          <span className="text-[10px] text-slate-400">Active Recall Cards</span>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-slate-800 p-4 space-y-1 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Exam MCQs</span>
            <HelpCircle className="size-4 text-purple-500" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-purple-600 dark:text-purple-400">
            {summary.totalQuizzes}
          </p>
          <span className="text-[10px] text-slate-400">
            {summary.totalAttempts} quiz attempts ({summary.avgQuizScorePct}% avg)
          </span>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-slate-800 p-4 space-y-1 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Written &amp; Cloze
            </span>
            <Pencil className="size-4 text-emerald-500" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {summary.totalWritten + summary.totalFillBlanks}
          </p>
          <span className="text-[10px] text-slate-400">
            {summary.totalWritten} written · {summary.totalFillBlanks} cloze
          </span>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-slate-800 p-4 space-y-1 bg-white dark:bg-slate-900 shadow-2xs col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Today&apos;s Usage
            </span>
            <SpellCheck className="size-4 text-teal-500" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-teal-600 dark:text-teal-400">
            {summary.callsToday}
          </p>
          <span className="text-[10px] text-slate-400">
            {summary.uploadsToday} uploads · {summary.totalWords.toLocaleString()} words extracted
          </span>
        </Card>
      </div>

      {/* ── Spaced Repetition Mastery Distribution & Subjects ── */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-4 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-serif text-sm font-bold text-slate-900 dark:text-white">
                Spaced Repetition Mastery Distribution
              </h4>
              <p className="text-[11px] text-slate-400">
                Real Postgres flashcard review state across students ({mastery.totalReviewed}{" "}
                records)
              </p>
            </div>
            <Flame className="size-5 text-amber-500" />
          </div>

          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-emerald-700 dark:text-emerald-300">Mastered</span>
                <span className="font-mono">
                  {masteredPct}% ({mastery.mastered})
                </span>
              </div>
              <Progress value={masteredPct} className="h-2 bg-emerald-100" />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-blue-700 dark:text-blue-300">Familiar</span>
                <span className="font-mono">
                  {familiarPct}% ({mastery.familiar})
                </span>
              </div>
              <Progress value={familiarPct} className="h-2 bg-blue-100" />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-amber-700 dark:text-amber-300">Learning</span>
                <span className="font-mono">
                  {learningPct}% ({mastery.learning})
                </span>
              </div>
              <Progress value={learningPct} className="h-2 bg-amber-100" />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-500 dark:text-slate-400">Unfamiliar / Unreviewed</span>
                <span className="font-mono">
                  {unfamiliarPct}% ({mastery.unfamiliar})
                </span>
              </div>
              <Progress value={unfamiliarPct} className="h-2 bg-slate-100" />
            </div>
          </div>
        </Card>

        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-4 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-serif text-sm font-bold text-slate-900 dark:text-white">
                Curriculum Subject Allocation
              </h4>
              <p className="text-[11px] text-slate-400">
                Platform study sets across academic faculties
              </p>
            </div>
            <GraduationCap className="size-5 text-indigo-500" />
          </div>

          <div className="space-y-2 pt-1 max-h-56 overflow-y-auto">
            {Object.keys(subjectCounts).length === 0 ? (
              <p className="text-xs text-muted-foreground">No study sets in Postgres yet.</p>
            ) : (
              Object.entries(subjectCounts).map(([subj, count]) => {
                const pct = Math.round((count / Math.max(1, summary.totalSets)) * 100);
                return (
                  <div
                    key={subj}
                    className="flex items-center justify-between text-xs rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5"
                  >
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{subj}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-400 text-[11px]">{count} sets</span>
                      <Badge variant="outline" className="text-[10px] font-bold">
                        {pct}%
                      </Badge>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* ── Real Student Missed Concepts (Mistakes Notebook Telemetry) ── */}
      <Card className="rounded-3xl border-amber-200 bg-amber-50/40 p-5 space-y-3 dark:border-amber-900/60 dark:bg-amber-950/20">
        <div className="flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-amber-600" />
            <h4 className="font-serif text-sm font-bold">
              High-Yield Remediation Matrix (Real Student Quiz Mistakes)
            </h4>
          </div>
          <span className="text-xs font-medium">
            {summary.unresolvedMistakes} open · {summary.resolvedMistakes} resolved
          </span>
        </div>
        {topWeakTopics.length === 0 ? (
          <p className="text-xs text-muted-foreground">No missed exam questions recorded yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {topWeakTopics.map((item) => (
              <span
                key={item.topic}
                title={item.sampleQuestion}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1 text-xs font-semibold text-amber-950 border border-amber-200 shadow-2xs dark:bg-slate-900 dark:text-amber-200 dark:border-amber-800"
              >
                <span>{item.topic}</span>
                <span className="rounded-full bg-amber-100 px-1.5 py-0.2 font-mono text-[10px] text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                  {item.unresolvedCount} open / {item.resolvedCount} fixed
                </span>
              </span>
            ))}
          </div>
        )}
      </Card>

      {/* ── Recent Student Quiz Attempts ── */}
      <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-5 space-y-3 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <FileText className="size-4 text-sky-600" />
          <h4 className="font-serif text-sm font-bold text-slate-900 dark:text-white">
            Recent Student Quiz Attempts ({recentAttempts.length})
          </h4>
        </div>
        {recentAttempts.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No completed quiz attempts recorded in Postgres yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Student</th>
                  <th className="py-1.5 pr-3 font-medium">Study Set</th>
                  <th className="py-1.5 pr-3 font-medium">Mode</th>
                  <th className="py-1.5 pr-3 font-medium">Score</th>
                  <th className="py-1.5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {recentAttempts.slice(0, 15).map((a) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="py-1.5 pr-3 font-medium">{a.ownerName}</td>
                    <td className="py-1.5 pr-3 max-w-[220px] truncate">{a.setTitle}</td>
                    <td className="py-1.5 pr-3 uppercase text-[10px] font-mono">{a.mode}</td>
                    <td className="py-1.5 pr-3 font-bold tabular-nums">
                      {a.scorePct}% ({a.correctCount}/{a.totalQuestions})
                    </td>
                    <td className="py-1.5 text-muted-foreground">
                      {new Date(a.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
