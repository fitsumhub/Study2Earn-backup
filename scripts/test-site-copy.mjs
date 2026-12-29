/**
 * The words on screen must match what the server actually does: rates, rewards and no made-up
 * payouts or endorsements. Copies an admin saved from older built-in wording are brought up to date.
 * Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-site-copy.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { makeHarness } from "./lib/test-kit.mjs";

const t0 = Date.now();
const { check, assert, eq, finish } = makeHarness();

const { DEFAULT_SITE_CONTENT, normalizeSiteContent } = await import("@/lib/site-content-store");
const { DEFAULT_HERO, normalizeHero } = await import("@/lib/platform/hero-card");
const { RULES, examPassXp, fullScoreExamsForXp, readingHoursForXp } =
  await import("@/lib/business-rules");

/** Claims the app does not honour. */
const BANNED = [
  [/up to 200 XP|እስከ 200 XP|\+100[–-]200 XP/i, "an exam pays at most 75 XP, once"],
  [/(?<![\d,])8 XP\b/, "the rate is 10 XP = 1 ETB"],
  [/verified MoE|MoE[- ]verified/i, "nothing here is verified by the Ministry"],
  [/5 XP (\/|every|per) 30 ?sec/i, "reading pays 50 XP per 30 minutes"],
  [/any Ethiopian bank/i, "payouts go to the listed banks only"],
  [/first education platform/i, "nobody has shown this to be true"],
  [/courses, each with chapter practice exams/i, "not every course has published exams"],
  [/xp \/ 180\b/, "use fullScoreExamsForXp: an exam pays at most 75 XP"],
  [/500 XP each/i, "a referral pays 100 XP"],
  [/\+5 XP/, "neither flashcards nor the footer button pay XP"],
  [/I withdrew|withdrawing \d+ USDT|Withdrew \d/i, "no made-up withdrawals"],
  [
    /no minimum wait|within minutes|instant(ly)? (payout|mobile money|transfer|settlement)/i,
    "payouts take 3–5 business days",
  ],
];

/** Where old wording is allowed to stay: question banks, seeded papers and the upgrade list itself. */
const SKIP = ["lib/exam-banks", "server/db/seed", "lib/retired-copy.ts", "routeTree.gen.ts"];

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sources(path);
    else if (/\.(ts|tsx)$/.test(name)) yield path;
  }
}

await check("no page or component repeats a claim the app does not honour", () => {
  const found = [];
  for (const path of sources("src")) {
    const rel = relative("src", path).split(sep).join("/");
    if (SKIP.some((s) => rel.startsWith(s))) continue;
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const [pattern, why] of BANNED)
          if (pattern.test(line)) found.push(`${rel}:${i + 1} (${why})`);
      });
  }
  assert(!found.length, `${found.length} lines: ${found.join("; ")}`);
});

await check("the homepage calculator never promises more than the server pays", () => {
  for (const xp of [500, 2_000, 5_250, 10_000]) {
    const exams = fullScoreExamsForXp(xp);
    assert(exams * examPassXp(100) >= xp, `${exams} exams cannot earn ${xp} XP`);
    assert((exams - 1) * examPassXp(100) < xp, `${exams} exams is more than ${xp} XP needs`);
  }
  eq(fullScoreExamsForXp(2_000), 27);
  eq(readingHoursForXp(2_000), 20);
});

await check("the built-in homepage states the server's numbers", () => {
  const [, exams, payout] = DEFAULT_SITE_CONTENT.howItWorks.steps;
  assert(exams.description.includes(`${examPassXp(100)} XP`), exams.description);
  assert(payout.description.includes(`${RULES.xpPerEtb} XP = 1 ETB`), payout.description);
});

const OLD_PAYOUT_STEP =
  "Exchange your XP for Ethiopian Birr (8 XP = 1 ETB) and withdraw it to a bank, Telebirr or Binance USDT.";
const OLD_FAQ =
  "You earn XP in two ways: verified reading time (every 30 minutes of PDF reading earns XP) and mock exam performance (up to 200 XP per chapter, with bonus XP for first-time passes). 8 XP = 1 ETB, withdrawable to any major Ethiopian bank.";
const OLD_REVIEW =
  "The timed chapter mock exams showed me which topics I still needed to revise. Practicing here boosted my confidence, and I withdrew my first 250 ETB to my CBE account within minutes!";

await check("a saved copy of old built-in wording is brought up to date", () => {
  const saved = structuredClone(DEFAULT_SITE_CONTENT);
  saved.howItWorks.steps[0].title = "Study Verified MoE Books";
  saved.howItWorks.steps[2].description = OLD_PAYOUT_STEP;
  saved.faqs[1].a = OLD_FAQ;
  // Older builds shipped invented reviews. A saved copy of one is dropped; a real one stays.
  const review = { university: "Jimma University", department: "Medicine", rating: 5 };
  saved.testimonials.items = [
    { ...review, id: "rev-1", author: "Kidus Yohannes", quote: OLD_REVIEW },
    { ...review, id: "rev-9", author: "A real student", quote: "Real words." },
  ];
  const now = normalizeSiteContent(saved);
  eq(now.howItWorks.steps[0].title, DEFAULT_SITE_CONTENT.howItWorks.steps[0].title);
  eq(now.howItWorks.steps[2].description, DEFAULT_SITE_CONTENT.howItWorks.steps[2].description);
  eq(now.faqs[1].a, DEFAULT_SITE_CONTENT.faqs[1].a);
  eq(now.testimonials.items.map((item) => item.id).join(), "rev-9");
});

await check("an admin's own wording is left alone", () => {
  const saved = structuredClone(DEFAULT_SITE_CONTENT);
  saved.howItWorks.steps[2].description = "Cash out every Friday at our campus desk.";
  saved.faqs[1].a = "Read, practise and earn.";
  const now = normalizeSiteContent(saved);
  eq(now.howItWorks.steps[2].description, "Cash out every Friday at our campus desk.");
  eq(now.faqs[1].a, "Read, practise and earn.");
});

await check("a saved hero scene with the old rate is corrected; custom points stay", () => {
  const saved = structuredClone(DEFAULT_HERO);
  const success = saved.scenes.find((s) => s.id === "success");
  success.points = ["8 XP is 1 Ethiopian Birr", "Our own second point", "Our own third point"];
  const now = normalizeHero(saved).scenes.find((s) => s.id === "success");
  eq(now.points[0], `${RULES.xpPerEtb} XP is 1 Ethiopian Birr`);
  eq(now.points[1], "Our own second point");
});

finish(t0);
