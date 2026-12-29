/**
 * Study Coach store — the "automatic" layer behind AI Study.
 *
 *  - Spaced repetition (simplified SM-2) scheduled automatically whenever a
 *    flashcard is rated.
 *  - Daily activity log → streak + daily goal.
 *  - Per-course exam dates → auto-sized daily workload.
 *  - `buildCoachPlan` turns all of that (plus weak topics) into a prioritised
 *    "today" checklist.
 *
 * In-memory cache backed by Supabase Postgres (`ai_study_flashcard_progress` + `user_state`).
 * Never writes to browser localStorage.
 */
import type { FlashcardMastery, StudySet } from "@/lib/study-set-store";
import { getActiveStorageUserId, scopedKey } from "@/lib/user-scope";

const SRS_KEY = () => scopedKey("study2earn-coach-srs-v1");
const ACT_KEY = () => scopedKey("study2earn-coach-activity-v1");
const GOAL_KEY = () => scopedKey("study2earn-coach-goal-v1");
const EXAM_KEY = () => scopedKey("study2earn-coach-exams-v1");
const EVENT = "study2earn-coach-change";

const DAY = 86_400_000;

export type SrsEntry = { due: number; interval: number; ease: number; reps: number };

const coachMemory = new Map<string, unknown>();
const coachSyncTimers = new Map<string, number>();

function serverStateKeyOf(localKey: string): string | null {
  if (localKey.startsWith("study2earn-coach-activity-v1")) return "coach:activity";
  if (localKey.startsWith("study2earn-coach-goal-v1")) return "coach:goal";
  if (localKey.startsWith("study2earn-coach-exams-v1")) return "coach:exams";
  return null;
}

function syncCoachKeyToServer(localKey: string, value: unknown) {
  if (typeof window === "undefined" || !getActiveStorageUserId()) return;
  const stateKey = serverStateKeyOf(localKey);
  if (!stateKey) return;
  window.clearTimeout(coachSyncTimers.get(stateKey));
  const timer = window.setTimeout(() => {
    void import("@/lib/api/ai-study-db.functions")
      .then(({ setUserStateFn }) => setUserStateFn({ data: { key: stateKey, value } }))
      .catch(() => {});
  }, 400);
  coachSyncTimers.set(stateKey, timer);
}

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  return coachMemory.has(key) ? (coachMemory.get(key) as T) : fallback;
}

function write(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  coachMemory.set(key, value);
  syncCoachKeyToServer(key, value);
  window.dispatchEvent(new Event(EVENT));
}

/** Hydrate activity/streak, daily goal, and exam dates from Postgres `user_state`. */
export function hydrateCoachStateFromServer(userState: Record<string, unknown> | undefined) {
  if (typeof window === "undefined" || !userState) return;
  let changed = false;
  if (userState["coach:activity"] && typeof userState["coach:activity"] === "object") {
    coachMemory.set(ACT_KEY(), userState["coach:activity"]);
    changed = true;
  }
  if (typeof userState["coach:goal"] === "number") {
    coachMemory.set(GOAL_KEY(), userState["coach:goal"]);
    changed = true;
  }
  if (userState["coach:exams"] && typeof userState["coach:exams"] === "object") {
    coachMemory.set(EXAM_KEY(), userState["coach:exams"]);
    changed = true;
  }
  if (changed) window.dispatchEvent(new Event(EVENT));
}

export function subscribeCoach(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/* ── Spaced repetition ───────────────────────────────────────────── */

/**
 * Where a card goes next, given its current schedule and the rating just given. Pure: the same
 * rules drive both the real rescheduling and the "next review in …" hint on the rating buttons.
 */
export function nextSrs(
  prev: SrsEntry | undefined,
  mastery: FlashcardMastery,
  now = Date.now(),
): SrsEntry {
  const start = prev ?? { due: now, interval: 0, ease: 2.5, reps: 0 };
  let { interval, ease, reps } = start;

  if (mastery === "unfamiliar") {
    reps = 0;
    interval = 0; // see it again in ~10 minutes
    ease = Math.max(1.3, ease - 0.2);
  } else if (mastery === "learning") {
    interval = Math.max(1, Math.round(interval * 1.2) || 1);
    ease = Math.max(1.3, ease - 0.05);
    reps += 1;
  } else if (mastery === "familiar") {
    interval = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease);
    reps += 1;
  } else {
    // Easy always waits longer than Good would (otherwise the two buttons could show the same time).
    const good = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease);
    interval = reps === 0 ? 3 : Math.max(Math.round(Math.max(interval, 1) * ease * 1.3), good + 1);
    ease = Math.min(3, ease + 0.1);
    reps += 1;
  }

  return {
    due: interval === 0 ? now + 10 * 60_000 : now + interval * DAY,
    interval,
    ease,
    reps,
  };
}

/** "10 min", "1 day", "3 days", "2 weeks", "3 months": a short wait for a button label. */
export function formatWait(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const days = Math.round(ms / DAY);
  if (days < 1) {
    const hours = Math.round(ms / 3_600_000);
    return `${hours} hr`;
  }
  if (days < 14) return days === 1 ? "1 day" : `${days} days`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  const months = Math.round(days / 30);
  return months < 12 ? `${months} months` : `${Math.round(months / 12)} yr`;
}

/** How long until the card is next shown for each of the four ratings (for the button hints). */
export function previewWaits(
  cardId: string,
  now = Date.now(),
  srs: Record<string, SrsEntry> = read(SRS_KEY(), {}),
): Record<FlashcardMastery, string> {
  const prev = srs[cardId];
  const wait = (m: FlashcardMastery) => formatWait(nextSrs(prev, m, now).due - now);
  return {
    unfamiliar: wait("unfamiliar"),
    learning: wait("learning"),
    familiar: wait("familiar"),
    mastered: wait("mastered"),
  };
}

/** Reschedule a card from the rating the learner just gave it. */
export function reviewCard(cardId: string, mastery: FlashcardMastery, now = Date.now()): SrsEntry {
  const all = read<Record<string, SrsEntry>>(SRS_KEY(), {});
  const next = nextSrs(all[cardId], mastery, now);
  all[cardId] = next;
  write(SRS_KEY(), all);
  return next;
}

/** Merge spaced-repetition schedule rows loaded from Postgres into the active user's cache. */
export function hydrateCoachSrsFromServer(
  entries: Array<{
    cardId: string;
    srsDue: number;
    srsInterval: number;
    srsEase: number;
    srsReps: number;
  }>,
) {
  if (typeof window === "undefined" || entries.length === 0) return;
  const all = read<Record<string, SrsEntry>>(SRS_KEY(), {});
  let changed = false;
  for (const e of entries) {
    if (!e.cardId || e.srsReps <= 0) continue;
    const prev = all[e.cardId];
    if (!prev || e.srsReps >= prev.reps) {
      all[e.cardId] = {
        due: e.srsDue,
        interval: e.srsInterval,
        ease: e.srsEase,
        reps: e.srsReps,
      };
      changed = true;
    }
  }
  if (changed) write(SRS_KEY(), all);
}

/** Current schedule map (for batch lookups). */
export function readSrsMap(): Record<string, SrsEntry> {
  return read<Record<string, SrsEntry>>(SRS_KEY(), {});
}

export type CardSchedule = "due" | "new" | "later";

export function cardSchedule(
  card: { id: string; reviewCount: number },
  srs: Record<string, SrsEntry> = read(SRS_KEY(), {}),
  now = Date.now(),
): CardSchedule {
  const e = srs[card.id];
  if (!e) return card.reviewCount > 0 ? "due" : "new";
  return e.due <= now ? "due" : "later";
}

/* ── Activity, streak, goal ──────────────────────────────────────── */

function dayKey(ts = Date.now()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Count study actions (cards rated, questions answered…) for today. */
export function logActivity(n = 1) {
  const act = read<Record<string, number>>(ACT_KEY(), {});
  const k = dayKey();
  act[k] = (act[k] ?? 0) + n;
  // keep ~1 year
  const keys = Object.keys(act).sort();
  while (keys.length > 366) delete act[keys.shift() as string];
  write(ACT_KEY(), act);
}

export function getDailyGoal(): number {
  return read<number>(GOAL_KEY(), 20);
}

export function setDailyGoal(n: number) {
  write(GOAL_KEY(), Math.max(5, Math.min(200, Math.round(n))));
}

export type StreakInfo = {
  current: number;
  best: number;
  today: number;
  goal: number;
  /** Last 7 days, oldest → newest. */
  week: Array<{ key: string; count: number; hit: boolean }>;
};

export function getStreak(now = Date.now()): StreakInfo {
  const act = read<Record<string, number>>(ACT_KEY(), {});
  const goal = getDailyGoal();
  const today = act[dayKey(now)] ?? 0;

  // A day keeps the streak alive with any activity; today doesn't break it
  // until the day is over.
  let current = 0;
  for (let i = today > 0 ? 0 : 1; ; i++) {
    if ((act[dayKey(now - i * DAY)] ?? 0) > 0) current++;
    else break;
  }

  let best = 0;
  let run = 0;
  const days = Object.keys(act).sort();
  let prev: number | null = null;
  for (const k of days) {
    if ((act[k] ?? 0) <= 0) continue;
    const t = new Date(`${k}T00:00:00`).getTime();
    run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }

  const week = Array.from({ length: 7 }, (_, i) => {
    const key = dayKey(now - (6 - i) * DAY);
    const count = act[key] ?? 0;
    return { key, count, hit: count >= goal };
  });
  return { current, best: Math.max(best, current), today, goal, week };
}

/* ── Exam dates ──────────────────────────────────────────────────── */

export function getExamDates(): Record<string, string> {
  return read<Record<string, string>>(EXAM_KEY(), {});
}

export function setExamDate(setId: string, isoDate: string | null) {
  const all = getExamDates();
  if (isoDate) all[setId] = isoDate;
  else delete all[setId];
  write(EXAM_KEY(), all);
}

/* ── Plan ────────────────────────────────────────────────────────── */

export type CoachTask = {
  id: string;
  kind: "review" | "weak" | "new" | "exam" | "start";
  setId: string;
  setTitle: string;
  title: string;
  detail: string;
  /** Which workspace mode the primary button opens. */
  mode: "flashcards" | "quiz" | "tutor";
  priority: number;
  count?: number;
};

export type CoachPlan = {
  tasks: CoachTask[];
  dueTotal: number;
  newTotal: number;
  /** Cards the plan suggests for today, sized to the nearest exam. */
  suggestedToday: number;
  nextExam: { setId: string; setTitle: string; daysLeft: number } | null;
};

export function buildCoachPlan(sets: StudySet[], now = Date.now()): CoachPlan {
  const srs = read<Record<string, SrsEntry>>(SRS_KEY(), {});
  const exams = getExamDates();
  const tasks: CoachTask[] = [];
  let dueTotal = 0;
  let newTotal = 0;
  let suggestedToday = 0;
  let nextExam: CoachPlan["nextExam"] = null;

  for (const set of sets) {
    if (set.isArchived) continue;
    const due = set.flashcards.filter((c) => cardSchedule(c, srs, now) === "due");
    const fresh = set.flashcards.filter((c) => cardSchedule(c, srs, now) === "new");
    dueTotal += due.length;
    newTotal += fresh.length;

    const examIso = exams[set.id];
    const daysLeft = examIso
      ? Math.ceil((new Date(`${examIso}T00:00:00`).getTime() - now) / DAY)
      : null;
    const upcoming = daysLeft !== null && daysLeft >= 0;
    if (upcoming && (!nextExam || daysLeft < nextExam.daysLeft)) {
      nextExam = { setId: set.id, setTitle: set.title, daysLeft };
    }

    // Spread what's not yet mastered over the days left (cap at 60/day).
    const unmastered = set.flashcards.filter((c) => c.mastery !== "mastered").length;
    const perDay = upcoming ? Math.min(60, Math.ceil(unmastered / Math.max(1, daysLeft))) : 0;
    suggestedToday += perDay;

    if (due.length > 0) {
      tasks.push({
        id: `review-${set.id}`,
        kind: "review",
        setId: set.id,
        setTitle: set.title,
        title: `Review ${due.length} due card${due.length === 1 ? "" : "s"}`,
        detail: `${set.title} — spaced repetition says these are about to fade.`,
        mode: "flashcards",
        priority: 100 + due.length + (upcoming && daysLeft! <= 7 ? 50 : 0),
        count: due.length,
      });
    }
    if (
      set.weakTopics.length > 0 &&
      Boolean(set.lastStudiedAt) &&
      (!set.isSample || set.progress.quizAccuracyPct > 0 || set.progress.lastStudiedMode === "quiz")
    ) {
      tasks.push({
        id: `weak-${set.id}`,
        kind: "weak",
        setId: set.id,
        setTitle: set.title,
        title: `Fix weak spots: ${set.weakTopics.slice(0, 2).join(", ")}`,
        detail: `${set.title} — quiz yourself on what you missed.`,
        mode: "quiz",
        priority: 80 + set.weakTopics.length,
      });
    }
    if (fresh.length > 0) {
      const take = Math.min(fresh.length, Math.max(5, perDay || 10));
      tasks.push({
        id: `new-${set.id}`,
        kind: "new",
        setId: set.id,
        setTitle: set.title,
        title: `Learn ${take} new card${take === 1 ? "" : "s"}`,
        detail: `${set.title} — ${fresh.length} not started yet.`,
        mode: "flashcards",
        priority: 40 + (upcoming ? 20 : 0),
        count: take,
      });
    }
    if (upcoming && daysLeft! <= 14) {
      tasks.push({
        id: `exam-${set.id}`,
        kind: "exam",
        setId: set.id,
        setTitle: set.title,
        title: `Practice exam — ${daysLeft === 0 ? "exam is today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}`,
        detail: `${set.title} — timed practice builds exam stamina.`,
        mode: "quiz",
        priority: 120 - daysLeft!,
      });
    }
  }

  if (tasks.length === 0 && sets.length > 0) {
    const first = sets.find((s) => !s.isArchived) ?? sets[0];
    tasks.push({
      id: `start-${first.id}`,
      kind: "start",
      setId: first.id,
      setTitle: first.title,
      title: "Start with a quick quiz",
      detail: `${first.title} — your answers teach the coach what to schedule.`,
      mode: "quiz",
      priority: 10,
    });
  }

  tasks.sort((a, b) => b.priority - a.priority);
  return { tasks: tasks.slice(0, 5), dueTotal, newTotal, suggestedToday, nextExam };
}

/** Plain-text digest the chat can hand to the AI for a personalised plan. */
export function coachDigest(sets: StudySet[]): string {
  const plan = buildCoachPlan(sets);
  const s = getStreak();
  const lines = [
    `Streak: ${s.current} day(s); studied ${s.today}/${s.goal} today.`,
    `Cards due for review: ${plan.dueTotal}; new cards: ${plan.newTotal}.`,
    plan.nextExam
      ? `Next exam: ${plan.nextExam.setTitle} in ${plan.nextExam.daysLeft} day(s).`
      : "No exam date set.",
    ...sets
      .filter((x) => !x.isArchived)
      .slice(0, 6)
      .map(
        (x) =>
          `- ${x.title}: ${x.progress.overallPct}% overall, quiz ${x.progress.quizAccuracyPct}%` +
          (x.weakTopics.length ? `, weak: ${x.weakTopics.join(", ")}` : ""),
      ),
  ];
  return lines.join("\n");
}
