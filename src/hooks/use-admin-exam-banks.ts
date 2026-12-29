/**
 * Staff-only hook to fetch real curated server question bank health reports (counts + quality
 * issues/warnings, zero answer keys). Used so the Admin CMS reflects what students actually take.
 */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { unwrap } from "@/lib/api/client";
import { adminExamBankReportsFn } from "@/lib/api/money.functions";
import type { AdminExam } from "@/lib/admin-types";
import {
  evaluateExamQuality,
  getMaxChapterXp,
  isTemplateQuestion,
  type ExamQualityReport,
} from "@/lib/exam-quality";
import type { ServerBankReport } from "@/server/services/mock-exams.server";
import { RULES } from "@/lib/business-rules";

export type ServerBankReportsMap = Record<string, ServerBankReport>;

export function useAdminExamBankReports(enabled = true) {
  return useQuery({
    queryKey: ["admin", "exam-bank-reports"],
    queryFn: () => unwrap(adminExamBankReportsFn()),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

/**
 * How many questions the listed exams really have: the server's bank while an exam still holds the
 * placeholder templates, else the admin's own. Null until the server's counts have loaded.
 */
export function totalBankQuestions(
  exams: readonly AdminExam[],
  serverReports?: ServerBankReportsMap,
): number | null {
  if (!serverReports) return null;
  let total = 0;
  for (const exam of exams) {
    const own = exam.questionBank ?? [];
    const placeholders = own.every((q) => isTemplateQuestion(q));
    const server = serverReports[`${exam.courseId}:${exam.chapterId}`]?.count ?? 0;
    total += placeholders ? server : own.length;
  }
  return total;
}

/** The question total as the overview shows it: a number, or why there is none yet. */
export function useBankQuestionTotal(exams: readonly AdminExam[], allowed: boolean): string {
  const reports = useAdminExamBankReports(allowed);
  const total = useMemo(() => totalBankQuestions(exams, reports.data), [exams, reports.data]);
  if (total !== null) return `${total.toLocaleString()} questions`;
  return allowed && reports.isLoading ? "Counting questions…" : "Question count unavailable";
}

export type EffectiveExamQuality = {
  report: ExamQualityReport;
  bankCount: number;
  source: "server" | "custom";
};

/**
 * Evaluate an exam using the real server curated bank whenever the admin's local `questionBank`
 * is still empty or untouched placeholder templates. Custom edited banks are evaluated directly.
 */
export function resolveEffectiveExamQuality(
  exam: AdminExam,
  serverReports?: ServerBankReportsMap,
): EffectiveExamQuality {
  const localBank = exam.questionBank ?? [];
  const placeholderOnly = localBank.length === 0 || localBank.every((q) => isTemplateQuestion(q));
  const serverKey = exam.courseId && exam.chapterId ? `${exam.courseId}:${exam.chapterId}` : "";
  const serverEntry = serverKey ? serverReports?.[serverKey] : undefined;

  if (placeholderOnly && serverEntry && serverEntry.count > 0) {
    const serverMaxXp = getMaxChapterXp();
    const warnings = [...serverEntry.report.warnings];
    if (
      typeof exam.xpReward === "number" &&
      exam.xpReward > serverMaxXp &&
      !warnings.some((w) => w.code === "xp_above_server_max")
    ) {
      warnings.push({
        code: "xp_above_server_max",
        severity: "warning",
        message: `Displayed XP (${exam.xpReward}) is above the server maximum (${serverMaxXp} XP per chapter at ${RULES.examPassPercent}%+). Students can earn at most ${serverMaxXp} XP.`,
        fix: "xp",
      });
    }
    return {
      bankCount: serverEntry.count,
      source: "server",
      report: {
        ...serverEntry.report,
        warnings,
      },
    };
  }

  return {
    bankCount: localBank.length,
    source: "custom",
    report: evaluateExamQuality({
      id: exam.id,
      title: exam.title,
      chapterTitle: exam.chapterTitle,
      published: exam.published,
      questions: exam.questions,
      xpReward: exam.xpReward,
      questionBank: localBank,
    }),
  };
}
