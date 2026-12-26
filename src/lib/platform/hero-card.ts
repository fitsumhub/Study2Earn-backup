/**
 * The animated education scenes at the top of the homepage, managed in the admin. The artwork ships
 * with the app (src/assets/hero); an admin can replace any scene's artwork with an upload.
 */
import { RULES } from "../business-rules";
import { dropRetired } from "../retired-copy";

export const HERO_SCENE_IDS = ["student", "graduation", "ai", "exam", "success"] as const;
export type HeroSceneId = (typeof HERO_SCENE_IDS)[number];

export const HERO_SCENE_NAMES: Record<HeroSceneId, string> = {
  student: "Student life",
  graduation: "Graduation",
  ai: "AI learning",
  exam: "Exam excellence",
  success: "Future success",
};

/** One scene: its words, and optionally the admin's own artwork in place of the built-in one. */
export type HeroScene = {
  id: HeroSceneId;
  title: string;
  titleAm: string;
  points: [string, string, string];
  /** An uploaded file (/api/files/…); empty uses the built-in artwork. */
  imageUrl: string;
};

/** What the homepage panel shows: one scene, or all of them in turn. */
export type HeroShowcase = "rotate" | HeroSceneId;
export const HERO_SHOWCASES = ["rotate", ...HERO_SCENE_IDS] as const;

export type HeroCard = {
  showcase: HeroShowcase;
  scenes: HeroScene[];
  /** Off: the characters sit directly on the page, with no card or colour behind them. */
  background: boolean;
};

const scene = (
  id: HeroSceneId,
  title: string,
  titleAm: string,
  points: [string, string, string],
): HeroScene => ({ id, title, titleAm, points, imageUrl: "" });

export const DEFAULT_HERO: HeroCard = {
  showcase: "rotate",
  background: true,
  scenes: [
    scene("student", "Your university study desk", "ያንብቡ፣ XP ያግኙ", [
      "Read freshman course books, chapter by chapter",
      "Study on your phone or computer",
      "Earn 50 XP for every 30 minutes of reading",
    ]),
    scene("graduation", "Work towards graduation day", "ለምረቃ ይዘጋጁ", [
      "Exit exam preparation for Ethiopian universities",
      "Follow your progress course by course",
      "Claim certificates for what you complete",
    ]),
    scene("ai", "Learn with an AI study partner", "በ AI ይማሩ", [
      "Upload a PDF and get notes and flashcards",
      "Ask the AI tutor when a topic is hard",
      "Turn your own material into practice quizzes",
    ]),
    scene("exam", "Get ready for the exit exam", "ለፈተና ይለማመዱ", [
      "Timed practice papers with automatic marking",
      "An explanation for every question",
      "Review your mistakes before the real day",
    ]),
    scene("success", "Knowledge that pays off", "ያጠኑ፣ ብር ያግኙ", [
      `${RULES.xpPerEtb} XP is 1 Ethiopian Birr`,
      "Withdraw from 50 ETB to your bank or Telebirr",
      "Keep learning while you earn",
    ]),
  ],
};

/**
 * Saved settings from the earlier photo-and-payout panel have other scene ids and extra fields;
 * keep what still applies and take the defaults for the rest.
 */
export function normalizeHero(value: unknown): HeroCard {
  const v = (value ?? {}) as Partial<HeroCard>;
  const hero: HeroCard = {
    showcase: HERO_SHOWCASES.includes(v.showcase as HeroShowcase)
      ? (v.showcase as HeroShowcase)
      : DEFAULT_HERO.showcase,
    background: typeof v.background === "boolean" ? v.background : DEFAULT_HERO.background,
    scenes: DEFAULT_HERO.scenes.map((d) => v.scenes?.find((s) => s.id === d.id) ?? d),
  };
  return dropRetired(hero, DEFAULT_HERO);
}
