/**
 * Past-exam store — students upload photos of a previous exam paper (any
 * number of pages, e.g. 5 or 6), admins review them, and approved papers
 * show on /past-exams. Client-side demo store (localStorage); page images
 * live in media-store as `local:` pointers.
 */
import { deleteLocalFile } from "@/lib/media-store";

export type PastExamStatus = "pending" | "published" | "rejected";

export const EXAM_TYPES = ["Final", "Midterm", "Exit Exam", "Quiz", "Assignment"] as const;

export type PastExam = {
  id: string;
  title: string;
  course: string;
  university: string;
  department: string;
  /** Academic year, e.g. "2016 E.C." or "2024". */
  year: string;
  examType: string;
  notes: string;
  /** Ordered page photos (`local:` pointers or URLs). */
  pages: string[];
  authorId: string;
  authorName: string;
  status: PastExamStatus;
  rejectReason?: string;
  createdAt: number;
  updatedAt: number;
  views: number;
  autoApproved?: boolean;
};

export type PastExamControl = {
  submissionsEnabled: boolean;
  /** "auto" publishes instantly, "manual" waits for an admin. */
  approvalMode: "manual" | "auto";
  maxPages: number;
  maxPendingPerUser: number;
  blockedUserIds: string[];
};

export const DEFAULT_PAST_EXAM_CONTROL: PastExamControl = {
  submissionsEnabled: true,
  approvalMode: "manual",
  maxPages: 12,
  maxPendingPerUser: 5,
  blockedUserIds: [],
};

const KEY = "study2earn-past-exams";
const CONTROL_KEY = "study2earn-past-exams-control";
const EVENT = "study2earn-past-exams-change";

function isExam(x: unknown): x is PastExam {
  return !!x && typeof x === "object" && typeof (x as PastExam).id === "string";
}

export function readPastExams(): PastExam[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter(isExam).map((e) => ({ ...e, pages: Array.isArray(e.pages) ? e.pages : [] }))
      : [];
  } catch {
    return [];
  }
}

export function writePastExams(list: PastExam[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

export function subscribePastExams(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function readPastExamControl(): PastExamControl {
  if (typeof window === "undefined") return DEFAULT_PAST_EXAM_CONTROL;
  try {
    const raw = JSON.parse(localStorage.getItem(CONTROL_KEY) ?? "{}");
    return {
      ...DEFAULT_PAST_EXAM_CONTROL,
      ...raw,
      blockedUserIds: Array.isArray(raw.blockedUserIds) ? raw.blockedUserIds : [],
    };
  } catch {
    return DEFAULT_PAST_EXAM_CONTROL;
  }
}

export function patchPastExamControl(patch: Partial<PastExamControl>) {
  localStorage.setItem(CONTROL_KEY, JSON.stringify({ ...readPastExamControl(), ...patch }));
  window.dispatchEvent(new Event(EVENT));
}

export type PastExamInput = Pick<
  PastExam,
  "title" | "course" | "university" | "department" | "year" | "examType" | "notes" | "pages"
>;

export function submitPastExam(
  user: { id: string; name: string },
  input: PastExamInput,
): { ok: true; status: PastExamStatus } | { ok: false; error: string } {
  const control = readPastExamControl();
  if (!control.submissionsEnabled)
    return { ok: false, error: "Past exam uploads are closed right now." };
  if (control.blockedUserIds.includes(user.id))
    return { ok: false, error: "Your account can't upload past exams." };
  if (!input.course.trim()) return { ok: false, error: "Enter the course name." };
  if (!input.university.trim()) return { ok: false, error: "Enter the university." };
  if (!input.year.trim()) return { ok: false, error: "Enter the exam year." };
  if (input.pages.length === 0) return { ok: false, error: "Add at least one page photo." };
  if (input.pages.length > control.maxPages)
    return { ok: false, error: `You can upload up to ${control.maxPages} pages.` };

  const all = readPastExams();
  const auto = control.approvalMode === "auto";
  if (!auto) {
    const pending = all.filter((e) => e.authorId === user.id && e.status === "pending").length;
    if (pending >= control.maxPendingPerUser)
      return { ok: false, error: `You already have ${pending} papers waiting for review.` };
  }
  const now = Date.now();
  const title =
    input.title.trim() || `${input.course.trim()} — ${input.examType} ${input.year.trim()}`;
  const exam: PastExam = {
    ...input,
    title,
    id: `pe-${now}-${Math.random().toString(36).slice(2, 6)}`,
    authorId: user.id,
    authorName: user.name,
    status: auto ? "published" : "pending",
    createdAt: now,
    updatedAt: now,
    views: 0,
    autoApproved: auto || undefined,
  };
  writePastExams([exam, ...all]);
  return { ok: true, status: exam.status };
}

export function deleteOwnPastExam(userId: string, id: string) {
  const all = readPastExams();
  const target = all.find((e) => e.id === id && e.authorId === userId);
  if (!target || target.status === "published") return;
  target.pages.forEach(deleteLocalFile);
  writePastExams(all.filter((e) => e.id !== id));
}

export function setPastExamStatus(id: string, status: PastExamStatus, rejectReason?: string) {
  writePastExams(
    readPastExams().map((e) =>
      e.id === id
        ? {
            ...e,
            status,
            rejectReason: status === "rejected" ? rejectReason : undefined,
            updatedAt: Date.now(),
          }
        : e,
    ),
  );
}

export function removePastExam(id: string) {
  const all = readPastExams();
  all.find((e) => e.id === id)?.pages.forEach(deleteLocalFile);
  writePastExams(all.filter((e) => e.id !== id));
}

export function recordPastExamView(id: string) {
  writePastExams(readPastExams().map((e) => (e.id === id ? { ...e, views: e.views + 1 } : e)));
}
