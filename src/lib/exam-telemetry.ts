/**
 * Pure aggregation helpers turning real Postgres `mock_exam_attempts` rows into
 * per-paper, per-course/program, and section-wide telemetry for Mock Exams and Exit Exams.
 */
import { getCourseById } from "./exam-data";

export type TelemetryAttempt = {
  courseId: string;
  chapterId: string;
  score: number;
  passed: boolean;
  xp: number;
};

export type AttemptStats = {
  attempts: number;
  passed: number;
  passRate: number | null;
  avgScore: number | null;
  xpPaid: number;
};

const EMPTY_STATS: AttemptStats = {
  attempts: 0,
  passed: 0,
  passRate: null,
  avgScore: null,
  xpPaid: 0,
};

type Accum = { attempts: number; passed: number; scoreSum: number; xpPaid: number };

function finalize(acc?: Accum): AttemptStats {
  if (!acc || acc.attempts === 0) return EMPTY_STATS;
  return {
    attempts: acc.attempts,
    passed: acc.passed,
    passRate: Math.round((acc.passed / acc.attempts) * 100),
    avgScore: Math.round(acc.scoreSum / acc.attempts),
    xpPaid: acc.xpPaid,
  };
}

function addTo(acc: Accum, a: TelemetryAttempt) {
  acc.attempts += 1;
  if (a.passed) acc.passed += 1;
  acc.scoreSum += Number.isFinite(a.score) ? a.score : 0;
  acc.xpPaid += Number.isFinite(a.xp) ? a.xp : 0;
}

export type ExamTelemetry = {
  totals: AttemptStats;
  byCourseId: Map<string, AttemptStats>;
  byPaperKey: Map<string, AttemptStats>;
};

export function examPaperKey(courseId: string, chapterId: string): string {
  return `${courseId}:${chapterId}`;
}

export function buildExamTelemetry(
  attempts: TelemetryAttempt[],
  level: "mock" | "exit",
): ExamTelemetry {
  const totalAcc: Accum = { attempts: 0, passed: 0, scoreSum: 0, xpPaid: 0 };
  const courseAcc = new Map<string, Accum>();
  const paperAcc = new Map<string, Accum>();

  for (const a of attempts) {
    const courseLevel = getCourseById(a.courseId)?.level;
    const isExit = courseLevel === "exit";
    if ((level === "exit") !== isExit) continue;

    addTo(totalAcc, a);

    let cAcc = courseAcc.get(a.courseId);
    if (!cAcc) {
      cAcc = { attempts: 0, passed: 0, scoreSum: 0, xpPaid: 0 };
      courseAcc.set(a.courseId, cAcc);
    }
    addTo(cAcc, a);

    const pKey = examPaperKey(a.courseId, a.chapterId);
    let pAcc = paperAcc.get(pKey);
    if (!pAcc) {
      pAcc = { attempts: 0, passed: 0, scoreSum: 0, xpPaid: 0 };
      paperAcc.set(pKey, pAcc);
    }
    addTo(pAcc, a);
  }

  const byCourseId = new Map<string, AttemptStats>();
  for (const [k, v] of courseAcc) byCourseId.set(k, finalize(v));

  const byPaperKey = new Map<string, AttemptStats>();
  for (const [k, v] of paperAcc) byPaperKey.set(k, finalize(v));

  return {
    totals: finalize(totalAcc),
    byCourseId,
    byPaperKey,
  };
}

export function formatAttemptChip(stats: AttemptStats | undefined): string | null {
  if (!stats || stats.attempts === 0) return null;
  const parts = [`${stats.attempts} attempt${stats.attempts === 1 ? "" : "s"}`];
  if (stats.passRate !== null) parts.push(`${stats.passRate}% pass`);
  if (stats.avgScore !== null) parts.push(`${stats.avgScore}% avg`);
  return parts.join(" · ");
}
