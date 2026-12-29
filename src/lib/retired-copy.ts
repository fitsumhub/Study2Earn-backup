/**
 * Sentences that shipped as built-in homepage copy and have since been corrected (old rates, old
 * exam rewards, made-up payouts). Admin saves whole sections, so a saved copy can still carry them.
 */
const RETIRED = new Set([
  "New: withdraw straight to USDT via Binance — no minimum wait.",
  "Study Verified MoE Books",
  "Simulate authentic Exit Exam pressure with chapter MCQs, instant explanations, and mistake tracking. Earn up to 200 XP per test.",
  "Exchange your XP for Ethiopian Birr (8 XP = 1 ETB) and withdraw it to a bank, Telebirr or Binance USDT.",
  "The timed chapter mock exams showed me which topics I still needed to revise. Practicing here boosted my confidence, and I withdrew my first 250 ETB to my CBE account within minutes!",
  "Reading verified MoE textbooks while earning XP makes studying addictive in the best way. My study group at ASTU uses Study2Earn daily for Calculus and Physics exam prep.",
  "The AI Study Sets feature is a game-changer! I upload lecture summaries and get instant 3D flashcards and mock questions. Plus, withdrawing 10 USDT to Binance was seamless.",
  "The Exit Exam (formerly Matric Exam) is a national standardized test that all first-year university students in Ethiopia must pass to continue their studies. It covers core subjects including Math, English, Physics, Biology, Chemistry, History, and more.",
  "You earn XP in two ways: verified reading time (every 30 minutes of PDF reading earns XP) and mock exam performance (up to 200 XP per chapter, with bonus XP for first-time passes). 8 XP = 1 ETB, withdrawable to any major Ethiopian bank.",
  "Share your unique referral link with a classmate. When they register and complete their first exam, you both earn bonus XP. There's no limit on how many friends you can refer.",
  "8 XP is 1 Ethiopian Birr",
  "Sample reviews",
  "What studying here can look like",
  "Illustrations only: these are not real students. Real reviews will replace them.",
  "Sample",
  "Master Your Exit Exams.",
  "Read freshman course textbooks, practise timed mock exit exams, and earn XP you can withdraw as Ethiopian Birr.",
  "Practise for the Ethiopian University Exit Exam Under Timed Conditions",
  "Start Preparing for Your Exit Exam Today",
  "What is the Ethiopian freshman Exit Exam?",
  "The Exit Exam is a national exam set by the Ministry of Education for students finishing an undergraduate degree. It is not the school-leaving (matric) exam. Study2Earn offers practice for freshman courses and exit exam practice sets for selected degree programmes.",
  "The course books follow the MoE freshman curriculum. Chapter mock exams are practice questions written in the style of the Exit Exam, not official exam papers. The Library also has extra reading, such as business books, poetry and novels.",
  "Share your unique referral link with a classmate. When they create an account with it, you both earn bonus XP.",
  "Exit exam preparation for Ethiopian universities",
  "Get ready for the exit exam",
  "XP Rewards on Pass",
  "Active Exit Exam Cohorts Across Ethiopian Universities:",
]);

const byId = (builtIn: unknown, item: unknown, index: number): unknown => {
  if (!Array.isArray(builtIn)) return undefined;
  const id = (item as { id?: unknown } | null)?.id;
  return (
    (id === undefined ? undefined : builtIn.find((b) => (b as { id?: unknown })?.id === id)) ??
    builtIn[index]
  );
};

/** Swaps each retired sentence for the built-in one at the same place; other wording is kept. */
export function dropRetired<T>(saved: T, builtIn: unknown): T {
  if (typeof saved === "string")
    return (RETIRED.has(saved) && typeof builtIn === "string" ? builtIn : saved) as T;
  if (Array.isArray(saved))
    return saved.map((item, i) => dropRetired(item, byId(builtIn, item, i))) as T;
  if (saved && typeof saved === "object")
    return Object.fromEntries(
      Object.entries(saved).map(([key, value]) => [
        key,
        dropRetired(value, (builtIn as Record<string, unknown> | undefined)?.[key]),
      ]),
    ) as T;
  return saved;
}
