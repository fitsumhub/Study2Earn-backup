/**
 * 12 ready-to-customize Broadcast Message draft templates for Ethiopian university students.
 * Placeholders in [brackets] remind admins to review and edit before sending.
 */
import type { NotificationSoundTone } from "@/lib/notification-sound";
import type { BroadcastAudience, BroadcastCategory } from "@/lib/platform/broadcast-schemas";

export type BroadcastDraftTemplate = {
  id: string;
  label: string;
  category: BroadcastCategory;
  audience: BroadcastAudience;
  soundTone: NotificationSoundTone;
  title: string;
  body: string;
  link: string;
  hint: string;
};

export const BROADCAST_DRAFT_TEMPLATES: BroadcastDraftTemplate[] = [
  {
    id: "bc-draft-welcome-freshman",
    label: "Freshman Welcome",
    category: "announcement",
    audience: "students",
    soundTone: "chime",
    title: "Welcome to Study2Earn — start earning Study XP!",
    body: "Explore MoE freshman textbooks in the Library, pass timed mock exams, and turn your study consistency into real rewards. Set your daily study goal today!",
    link: "/dashboard",
    hint: "Great for onboarding new cohorts at the start of a semester.",
  },
  {
    id: "bc-draft-exit-exam-mock",
    label: "New Exit Exam Mock",
    category: "exam",
    audience: "all",
    soundTone: "bell",
    title: "New [Course Name] mock exam pack is live!",
    body: "Fresh timed multiple-choice practice questions with instant explanations are now open. Score 60%+ on your first pass to unlock bonus Study XP.",
    link: "/exams",
    hint: "Replace [Course Name] with the newly published exam module.",
  },
  {
    id: "bc-draft-weekend-xp-boost",
    label: "Weekend XP Sprint",
    category: "reward",
    audience: "students",
    soundTone: "bell",
    title: "Weekend Study Sprint — [Date] focus challenge",
    body: "Log your reading sessions and complete chapter mocks between [Friday 6 PM] and [Sunday 11 PM EAT] to climb the leaderboard faster this week.",
    link: "/leaderboard",
    hint: "Fill in exact weekend dates before sending.",
  },
  {
    id: "bc-draft-payout-window",
    label: "Payout Window Open",
    category: "reward",
    audience: "students",
    soundTone: "bell",
    title: "[Month YYYY] withdrawal review window is open",
    body: "Reached the minimum balance? Double-check your Ethiopian bank account or Binance USDT details and submit your withdrawal request from the Rewards hub.",
    link: "/rewards",
    hint: "Confirm payout schedule and minimum thresholds before broadcasting.",
  },
  {
    id: "bc-draft-new-textbook",
    label: "New Library Book",
    category: "update",
    audience: "all",
    soundTone: "chime",
    title: "New textbook added: [Book Title]",
    body: "The updated [Subject / Course] PDF guide is now available in the Study2Earn Library with verified reading time tracking and progress sync.",
    link: "/library",
    hint: "Replace [Book Title] and [Subject / Course].",
  },
  {
    id: "bc-draft-scheduled-maintenance",
    label: "Planned Maintenance",
    category: "maintenance",
    audience: "all",
    soundTone: "alert",
    title: "Scheduled maintenance on [Date] at [Time EAT]",
    body: "Study2Earn will undergo a brief upgrade lasting roughly [15–30 minutes]. Please finish active mock exams before maintenance starts so no progress is lost.",
    link: "/dashboard",
    hint: "Always fill in the exact Addis Ababa (EAT) maintenance window.",
  },
  {
    id: "bc-draft-campus-spotlight",
    label: "University Notice",
    category: "announcement",
    audience: "university",
    soundTone: "chime",
    title: "Campus update for [University] students",
    body: "We've added [new past papers / study resources] tailored for your semester schedule. Open the Library and past-exam hub to check them out first!",
    link: "/blog?tab=papers",
    hint: "Select the target university in the Audience dropdown before sending.",
  },
  {
    id: "bc-draft-referral-drive",
    label: "Referral Campaign",
    category: "reward",
    audience: "students",
    soundTone: "chime",
    title: "Invite classmates & unlock referral bonus XP",
    body: "Studying with friends? Share your personal Study2Earn referral link with your dorm or study group and earn bonus XP when they join and start learning.",
    link: "/rewards?tab=referrals",
    hint: "Verify active referral bonuses in Admin → Referrals first.",
  },
  {
    id: "bc-draft-ai-study-tip",
    label: "AI Study Feature",
    category: "update",
    audience: "students",
    soundTone: "chime",
    title: "Turn lecture PDFs into flashcards in seconds",
    body: "Upload your handouts in AI Study to auto-generate concise lecture notes, flashcards, and practice quizzes tailored to Ethiopian university exams.",
    link: "/ai-study",
    hint: "Highlights the AI Study workflow during exam prep weeks.",
  },
  {
    id: "bc-draft-security-reminder",
    label: "Account Security Tip",
    category: "maintenance",
    audience: "all",
    soundTone: "alert",
    title: "Security reminder: keep your account protected",
    body: "Study2Earn staff will never ask for your password or OTP. Use a strong unique password and verify your payout account name matches your student profile.",
    link: "/profile",
    hint: "Recommended periodic safety alert for all users.",
  },
  {
    id: "bc-draft-midterm-countdown",
    label: "Midterm Countdown",
    category: "exam",
    audience: "students",
    soundTone: "bell",
    title: "Midterm prep week — protect your study streak!",
    body: "Review your Mistake Notebook, revisit weak chapters in the Library, and take one focused mock exam today to lock in confidence before test day.",
    link: "/exams/mistakes",
    hint: "Ideal 1–2 weeks before campus midterms or finals.",
  },
  {
    id: "bc-draft-student-feedback",
    label: "Feedback & Requests",
    category: "announcement",
    audience: "all",
    soundTone: "chime",
    title: "Which course or past exam should we add next?",
    body: "Tell us which MoE module, department guide, or campus feature would help your class most this semester. Reply anytime via our Contact page!",
    link: "/contact",
    hint: "Collects student demand for upcoming library and exam uploads.",
  },
];

const CUSTOM_DRAFTS_KEY = "study2earn-broadcast-custom-drafts";

export function readCustomBroadcastDrafts(): BroadcastDraftTemplate[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CUSTOM_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BroadcastDraftTemplate[]) : [];
  } catch {
    return [];
  }
}

export function writeCustomBroadcastDrafts(drafts: BroadcastDraftTemplate[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CUSTOM_DRAFTS_KEY, JSON.stringify(drafts.slice(0, 30)));
}
