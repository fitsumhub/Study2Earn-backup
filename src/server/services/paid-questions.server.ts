/**
 * Which questions may be on a paper that pays XP.
 *
 * The built-in banks (src/lib/exam-banks) and generators (src/lib/question-gen) are in the source
 * code, which has been public, so their answers must be treated as known to everyone. They are fine
 * for practice and never pay. A paper that pays is drawn only from questions that exist nowhere but
 * in the database: the ones staff write in the exam editor and publish.
 *
 * Fails closed: a live chapter without enough private questions is practice, with no XP.
 */
import type { ExamAccess } from "../../lib/exam-access";
import { examKey } from "../../lib/exam-access";
import { getCourseById, type ExamCourse, type MCQuestion } from "../../lib/exam-data";
import { getCachedChapterQuestions, loadCourseExamBank } from "../../lib/exam-banks/loader";
import { hasGeneratedCourse, loadGeneratedChapter } from "../../lib/question-gen";
import { contentWords, normText, numberSignature } from "../../lib/question-gen/build";
import { liveExamEdit, type LiveExamEdit } from "./exam-access.server";

/** Fewest private questions behind a paper that pays, whatever its length. */
export const MIN_PRIVATE_QUESTIONS = 20;

/** Twice the paper, so two students rarely get the same one, and never under the minimum. */
export const privateQuestionsNeeded = (questionsPerExam: number): number =>
  Math.max(MIN_PRIVATE_QUESTIONS, questionsPerExam * 2);

type Published = { stems: Set<string>; byAnswer: Map<string, Array<Set<string>>> };
const publishedByChapter = new Map<string, Published>();

const answerOf = (q: MCQuestion) => normText(q.options[q.correctIndex] ?? "");

async function publishedQuestions(courseId: string, chapterId: string): Promise<Published> {
  const key = examKey(courseId, chapterId);
  const hit = publishedByChapter.get(key);
  if (hit) return hit;
  await loadCourseExamBank(courseId);
  const known: MCQuestion[] = [...(getCachedChapterQuestions(courseId, chapterId) ?? [])];
  if (hasGeneratedCourse(courseId))
    known.push(...((await loadGeneratedChapter(courseId, chapterId)) ?? []));
  const out: Published = { stems: new Set(), byAnswer: new Map() };
  for (const q of known) {
    out.stems.add(normText(q.question));
    const list = out.byAnswer.get(answerOf(q)) ?? [];
    list.push(contentWords(q.question));
    out.byAnswer.set(answerOf(q), list);
  }
  publishedByChapter.set(key, out);
  return out;
}

/** The same question, or the same answer asked in nearly the same words. */
function isPublished(q: MCQuestion, known: Published): boolean {
  if (known.stems.has(normText(q.question))) return true;
  if (numberSignature(q.question)) return false; // other numbers make another calculation
  const words = contentWords(q.question);
  return (known.byAnswer.get(answerOf(q)) ?? []).some((other) => {
    let shared = 0;
    for (const w of words) if (other.has(w)) shared += 1;
    const union = words.size + other.size - shared;
    return union > 0 && shared / union >= 0.75;
  });
}

const privateCache = new Map<string, { version: string; questions: MCQuestion[] }>();

/** The published edit's questions that are not in the source code, each once. */
export async function privateQuestions(
  courseId: string,
  chapterId: string,
  edit: LiveExamEdit | null,
): Promise<MCQuestion[]> {
  if (!edit?.questions?.length) return [];
  const key = examKey(courseId, chapterId);
  const hit = privateCache.get(key);
  if (hit?.version === edit.version) return hit.questions;
  const known = await publishedQuestions(courseId, chapterId);
  const seen = new Set<string>();
  const questions = edit.questions.filter((q) => {
    const stem = normText(q.question);
    if (seen.has(stem) || isPublished(q, known)) return false;
    seen.add(stem);
    return true;
  });
  privateCache.set(key, { version: edit.version, questions });
  return questions;
}

export type PaidStatus = {
  /** True when a pass can pay XP right now. */
  pays: boolean;
  /** Private questions published for the chapter, and how many it needs. */
  have: number;
  need: number;
  questions: MCQuestion[];
};

export async function paidStatus(
  courseId: string,
  chapterId: string,
  access: ExamAccess,
): Promise<PaidStatus> {
  const course = getCourseById(courseId) as ExamCourse | undefined;
  const edit = access === "live" ? await liveExamEdit(courseId, chapterId) : null;
  const need = privateQuestionsNeeded(edit?.questionsPerExam ?? course?.questionsPerExam ?? 10);
  const questions = await privateQuestions(courseId, chapterId, edit);
  return {
    pays: access === "live" && questions.length >= need,
    have: questions.length,
    need,
    questions,
  };
}

/** The live chapters that pay, as `courseId:chapterId` keys. */
export async function payingChapters(live: Iterable<string>): Promise<string[]> {
  const out: string[] = [];
  for (const key of live) {
    const at = key.indexOf(":");
    const status = await paidStatus(key.slice(0, at), key.slice(at + 1), "live");
    if (status.pays) out.push(key);
  }
  return out;
}
