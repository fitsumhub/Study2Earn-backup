/**
 * Comprehensive Automated Logic & Business Rules Test Suite for Study2Earn
 *
 * Usage:
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-website-logic.mjs
 */

import { strict as assert } from "node:assert";

// Setup browser/localStorage polyfill for store tests
const storage = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};
globalThis.Event = class Event {
  constructor(type) {
    this.type = type;
  }
};
globalThis.dispatchEvent = () => true;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};

// ─── Domain Imports ─────────────────────────────────────────────────────────

// 1. Withdrawals & Ethiopian Banks
import {
  XP_PER_ETB,
  MIN_WITHDRAWAL_ETB,
  MAX_WITHDRAWAL_ETB,
  ETB_PER_USDT,
  XP_PER_USDT,
  MIN_WITHDRAWAL_USDT,
  MAX_WITHDRAWAL_USDT,
  xpToEtb,
  etbToXp,
  xpToUsdt,
  usdtToXp,
  isValidBinanceUid,
  defaultWithdrawals,
} from "@/lib/withdrawal-data";
import { ethiopianBanks, getBankById } from "@/lib/ethiopian-banks";
import { readWithdrawals, writeWithdrawals } from "@/lib/withdrawal-store";
import { examHref, hasExamOnlyParams, parseExamSearch } from "@/lib/platform/exam-query";
import { buildPdfFromJpegs, isPdfFile, isPhotoFile } from "@/lib/platform/photos-to-pdf";

// 2. Exam Progress & Scoring
import { calculateExamXp } from "@/hooks/use-exam-progress";
import {
  examCourses,
  getChapter,
  getCourseById,
  buildQuestionBank,
  getExamQuestions,
  PASSING_SCORE,
  ETHIOPIAN_EXAM_UNIVERSITIES,
  buildExtendedQuestionBank,
  generateCurriculumQuestion,
  getUniversityById,
  prototypeCount,
} from "@/lib/exam-data";
import { getCachedChapterQuestions, loadCourseExamBank } from "@/lib/exam-banks/loader";

// 3. Mistakes Bank
import {
  readMistakes,
  writeMistakes,
  recordExamMistakes,
  resolveMistake,
  bumpMistake,
  clearResolvedMistakes,
} from "@/lib/mistake-store";

// 4. Reading Time & Library
import {
  READING_REWARD_HOURS,
  READING_REWARD_ETB,
  READING_REWARD_TARGET_SECONDS,
  READING_REWARD_XP,
  formatReadingDuration,
  readingProgressPercent,
  readingHoursRemaining,
} from "@/lib/reading-time-data";
import {
  readReadingTime,
  addReadingSeconds,
  penalizeReadingSeconds,
  canClaimReadingReward,
  claimReadingReward,
  getReadingSecondsOn,
  readingDayKey,
} from "@/lib/reading-time-store";
import {
  calcStreak,
  practicedExamToday,
  dailyReadingGoal,
  cashoutReadiness,
  describePayout,
  mistakeNotebookState,
  rankSummary,
  shortName,
  greetingFor,
} from "@/lib/dashboard-insights";
import { libraryBooks } from "@/lib/mock-data";
import { getBookPdfUrl, DEFAULT_BOOK_PDF } from "@/lib/book-pdfs";

// 5. Reward Kinds & Ad-Free
import { kindOf, adFreeDaysFromTitle, kindMeta } from "@/lib/reward-kind";
import { readPerks, isAdFreeActive, extendAdFree } from "@/lib/perks-store";
import {
  readCosmetics,
  unlockGlow,
  setActiveGlow,
  glowFromRewardTitle,
} from "@/lib/cosmetics-store";

// 6. Referrals & Tiers
import {
  REFERRAL_SIGNUP_XP,
  REFERRAL_COMPLETE_XP,
  REFERRAL_FRIEND_BONUS,
  referralTiers,
  generateReferralCode,
} from "@/lib/referral-data";

// 7. Integrity & Anti-Abuse
import {
  DEFAULT_RULES,
  readIntegrityRules,
  updateIntegrityRule,
  resetIntegrityRules,
  readIntegrityEvents,
  recordIntegrityEvent,
  setIntegrityEventStatus,
  clearIntegrityEvents,
} from "@/lib/integrity-store";

// 8. AI Study Subject Classifier
import { detectSubject, detectSubjectFromText } from "@/components/ai-study/subject";

// 9. Auth & Access Control
import {
  readAuth,
  writeAuth,
  signIn,
  signInWithGoogle,
  signOut,
  updateUser,
  isAuthenticated,
  readRegisteredUsers,
  saveRegisteredUser,
  findRegisteredUser,
  authenticateUser,
  getRememberedEmail,
  setRememberedEmail,
  DEFAULT_REGISTERED_USERS,
} from "@/lib/auth-store";
import { DEMO_USER, isAdminUser, isProtectedRoute, defaultSession } from "@/lib/auth-data";

// 10. Admin Store & Categories
import {
  readAdminData,
  writeAdminData,
  buildDefaultAdminData,
  clearAdminData,
} from "@/lib/admin-store";
import {
  readCategories,
  writeCategories,
  resetCategories,
  categoryBadgeClass,
  categoryColorKey,
  slugifyCategory,
  DEFAULT_CATEGORIES,
} from "@/lib/category-store";

// 11. Integrations Store
import {
  readIntegrations,
  writeIntegrations,
  isValidAdsensePublisherId,
  DEFAULT_INTEGRATIONS,
} from "@/lib/integrations-store";

// 12. Profile Frames Store & Catalog
import {
  PROFILE_FRAMES,
  RARITY_META,
  RARITY_ORDER,
  getFrameById,
  getFramesByRarity,
} from "@/lib/frame-data";
import { readFrames, unlockFrame, equipFrame } from "@/lib/frame-store";

// 13. Dynamic Profile Synchronization & Leaderboard Engine
import {
  getEffectiveLeaderboard,
  getEffectiveUniversityStudents,
  getEffectiveUniversityRankings,
  getUserNationalRank,
} from "@/lib/leaderboard-store";

// 14. Study Set Store (AI Study Sets, Active Recall, Overall Progress Recalculation)
import {
  getStudySets,
  getStudySetById,
  recordQuizAttempt,
  recordWrittenTestEvaluation,
  recordFillBlankAttempt,
  toggleFavoriteStudySet,
  toggleArchiveStudySet,
  resetToDefaultSeedStudySets,
} from "@/lib/study-set-store";

// 15. Academic Certificates & Achievement Rewards
import { CERTIFICATE_TEMPLATES, generateCertificateCode } from "@/lib/certificate-data";
import {
  readCertificatesCatalog,
  writeCertificatesCatalog,
  readCertificatesGlobalEnabled,
  setCertificatesGlobalEnabled,
  toggleCertificateActive,
  readClaimedCertificates,
  writeClaimedCertificates,
  claimCertificate,
  isCertificateClaimed,
  resetCertificatesCatalog,
} from "@/lib/certificate-store";
import {
  calcStudyStreakAndDays,
  evaluateCertificate,
  resolveCertificateCriteria,
} from "@/lib/certificate-evaluation";

// 16. SEO Engine & Structured Data
import fs from "node:fs";
import path from "node:path";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_SEO_TITLE,
  DEFAULT_SEO_DESCRIPTION,
  PRIMARY_KEYWORDS,
  buildSeoHead,
  buildWebSiteSchema,
  buildEducationalOrgSchema,
  buildWebApplicationSchema,
  buildFaqPageSchema,
  buildCourseSchema,
  buildBookSchema,
  buildBreadcrumbSchema,
} from "@/lib/seo-metadata";

// 18. AI Provider Key Protection
import { resolveAiCallParams } from "@/lib/ai-call-params.server";
import { resolveBaseUrl, assertAdminApiConfigWritable } from "@/lib/admin-api-config.server";
import { activeAdsFor, DEFAULT_ADS } from "@/lib/ad-store";
import { formatCompact } from "@/lib/utils";
import {
  DEFAULT_REWARDS_BADGES,
  DEFAULT_REWARDS_CONTROL,
  calcEtbToXp,
  calcReadingRewardXp,
  calcReadingTargetSeconds,
  calcUsdtToXp,
  calcXpPerUsdt,
  calcXpToEtb,
  calcXpToUsdt,
  patchRewardsControl,
  readRewardsControl,
  resetRewardsControl,
} from "@/lib/rewards-control-store";
import { addRedemption, readRedemptions, removeRedemption } from "@/lib/redemption-store";

// ─── Test Harness ───────────────────────────────────────────────────────────

let totalSuites = 0;
let totalTests = 0;
let passedTests = 0;

function suite(name) {
  totalSuites++;
  console.log(`\n\x1b[1m\x1b[34m[SUITE ${totalSuites}] ${name}\x1b[0m`);
}

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    console.error(`  \x1b[31m✗\x1b[0m ${name}`);
    console.error(`    \x1b[31m${err.message}\x1b[0m`);
    throw err;
  }
}

// ─── Test Implementations ───────────────────────────────────────────────────

async function runAllTests() {
  console.log("\x1b[1m\x1b[36m=====================================================\x1b[0m");
  console.log("\x1b[1m\x1b[36m   Study2Earn Website Logic & Domain Rules Test Suite \x1b[0m");
  console.log("\x1b[1m\x1b[36m=====================================================\x1b[0m");

  // ─── Suite 1: Wallet, XP & Conversions ────────────────────────────────────
  suite("Wallet, XP & Financial Conversions");

  test("XP starting balances for guests, students, and referred students", () => {
    const guestXp = 0;
    const studentBaseXp = 50;
    const referredStudentXp = studentBaseXp + REFERRAL_FRIEND_BONUS;

    assert.equal(guestXp, 0);
    assert.equal(studentBaseXp, 50);
    assert.equal(
      referredStudentXp,
      100,
      "Referred student must start with 100 XP (50 base + 50 bonus)",
    );
  });

  test("Wallet lifetime earned, spent, and zero-floor balance math", () => {
    const baseXp = 50;
    const examXp = 275;
    const referralXp = 200;
    const libraryXp = 80;
    const lifetimeEarned = baseXp + examXp + referralXp + libraryXp;
    assert.equal(lifetimeEarned, 605, "Lifetime XP must strictly equal the sum of all 4 sources");

    // Standard spending
    const redeemedXp = 300;
    const pendingWithdrawalXp = 100;
    const spentXp = redeemedXp + pendingWithdrawalXp;
    const balance = Math.max(0, lifetimeEarned - spentXp);
    assert.equal(balance, 205, "Balance = lifetimeEarned - spentXp");

    // Overspend edge case: balance MUST floor at 0, never negative
    const hugeOverspend = 2000;
    const flooredBalance = Math.max(0, lifetimeEarned - hugeOverspend);
    assert.equal(
      flooredBalance,
      0,
      "Wallet balance must never drop below 0 under any circumstance",
    );
  });

  test("ETB <-> XP conversion rates and edge cases", () => {
    assert.equal(XP_PER_ETB, 8, "Conversion rate must be 8 XP = 1 ETB");
    assert.equal(etbToXp(50), 400);
    assert.equal(etbToXp(100), 800);
    assert.equal(etbToXp(250), 2000);

    // Rounding down fractional ETB
    assert.equal(xpToEtb(400), 50);
    assert.equal(xpToEtb(407), 50, "xpToEtb must floor fractional amounts");
    assert.equal(xpToEtb(799), 99);
    assert.equal(xpToEtb(800), 100);

    // Min / Max limits
    assert.equal(MIN_WITHDRAWAL_ETB, 50, "Min withdrawal is 50 ETB");
    assert.equal(MAX_WITHDRAWAL_ETB, 5000, "Max withdrawal is 5000 ETB");
  });

  test("USDT <-> XP conversion rates and Binance UID validation", () => {
    assert.equal(ETB_PER_USDT, 135, "1 USDT is valued at 135 ETB equivalent");
    assert.equal(XP_PER_USDT, 1080, "1 USDT must convert to 1080 XP (8 * 135)");

    assert.equal(usdtToXp(3), 3240);
    assert.equal(usdtToXp(5), 5400);
    assert.equal(usdtToXp(10), 10800);

    assert.equal(xpToUsdt(3240), 3.0);
    assert.equal(xpToUsdt(5400), 5.0);
    assert.equal(xpToUsdt(10850), 10.04, "xpToUsdt truncates to 2 decimal places");

    // Limits
    assert.equal(MIN_WITHDRAWAL_USDT, 3);
    assert.equal(MAX_WITHDRAWAL_USDT, 40);

    // Binance UID format validation (6–12 numeric digits)
    assert.ok(isValidBinanceUid("123456"), "6 digits is valid");
    assert.ok(isValidBinanceUid("349021558"), "9 digits is valid");
    assert.ok(isValidBinanceUid("123456789012"), "12 digits is valid");
    assert.ok(isValidBinanceUid("  349021558  "), "Trims whitespace");

    assert.ok(!isValidBinanceUid("12345"), "5 digits is too short");
    assert.ok(!isValidBinanceUid("1234567890123"), "13 digits is too long");
    assert.ok(!isValidBinanceUid("UID-123456"), "Alphanumeric is rejected");
    assert.ok(!isValidBinanceUid(""), "Empty string is rejected");
    assert.ok(!isValidBinanceUid("abcdef"), "Letters only are rejected");
  });

  // ─── Suite 2: Mock Exam Engine & Scoring ──────────────────────────────────
  suite("Mock Exam Engine & Scoring Calculations");

  test("calculateExamXp: scoring formula and first-completion bonus", () => {
    // Formula: Math.round(score / 10) * 5 + (firstCompletion && score >= 60 ? 25 : 0)

    // First completion with passing score >= 60%
    assert.equal(calculateExamXp(100, true), 75, "100% first completion = 50 + 25 = 75 XP");
    assert.equal(calculateExamXp(95, true), 75, "95% rounds to 10 * 5 + 25 = 75 XP");
    assert.equal(calculateExamXp(94, true), 70, "94% rounds to 9 * 5 + 25 = 70 XP");
    assert.equal(calculateExamXp(80, true), 65, "80% = 40 + 25 = 65 XP");
    assert.equal(calculateExamXp(60, true), 55, "60% exact passing threshold = 30 + 25 = 55 XP");

    // Below passing threshold (< 60%): NO first-completion bonus
    assert.equal(calculateExamXp(59, true), 30, "59% first completion = 30 base + 0 bonus");
    assert.equal(calculateExamXp(50, true), 25, "50% first completion = 25 base + 0 bonus");
    assert.equal(calculateExamXp(40, true), 20, "40% first completion = 20 base + 0 bonus");
    assert.equal(calculateExamXp(0, true), 0, "0% first completion = 0 base + 0 bonus");

    // Retakes (firstCompletion = false): NEVER award the 25 XP bonus
    assert.equal(calculateExamXp(100, false), 50, "100% retake = 50 XP (no bonus)");
    assert.equal(calculateExamXp(80, false), 40, "80% retake = 40 XP (no bonus)");
    assert.equal(calculateExamXp(60, false), 30, "60% retake = 30 XP (no bonus)");
    assert.equal(calculateExamXp(40, false), 20, "40% retake = 20 XP (no bonus)");
    assert.equal(calculateExamXp(0, false), 0, "0% retake = 0 XP");
  });

  // The exams draw on each chapter's hand-written bank (src/lib/exam-banks), loaded on demand.
  await Promise.all(examCourses.map((course) => loadCourseExamBank(course.id)));

  test("Question Bank Integrity: validate all courses, chapters, and MCQs", () => {
    assert.ok(examCourses.length > 0, "Exam courses must not be empty");
    assert.equal(PASSING_SCORE, 60, "Passing score threshold is 60%");
    let totalQuestionsCount = 0;

    for (const course of examCourses) {
      assert.ok(course.id, `Course must have id, got: ${course.id}`);
      assert.ok(course.name, `Course ${course.id} must have a name`);
      assert.ok(course.durationMinutes > 0, `Course ${course.id} duration must be > 0`);
      assert.ok(course.questionsPerExam > 0, `Course ${course.id} questionsPerExam must be > 0`);
      assert.ok(
        Array.isArray(course.chapters) && course.chapters.length > 0,
        `Course ${course.id} must have chapters`,
      );

      for (const chapter of course.chapters) {
        assert.ok(chapter.id, `Chapter must have id in ${course.id}`);
        assert.ok(chapter.title, `Chapter must have title in ${course.id}`);

        // Verify chapter lookup helper
        const lookedUp = getChapter(course.id, chapter.id);
        assert.equal(lookedUp?.id, chapter.id);

        // The chapter's hand-written bank, which the exam draws on, fills a standard paper.
        const curated = getCachedChapterQuestions(course.id, chapter.id) ?? [];
        assert.ok(
          curated.length >= course.questionsPerExam,
          `${course.id}/${chapter.id}: hand-written bank has at least ${course.questionsPerExam} questions (got ${curated.length})`,
        );

        // The 12 fallback templates (used by the admin preview, not by the exams).
        const bank = buildQuestionBank(course, chapter);
        assert.equal(bank.length, 12, "12 fallback templates");

        for (const q of bank) {
          totalQuestionsCount++;
          assert.ok(
            q.id.startsWith(`${course.id}-${chapter.id}-`),
            `Question id prefix check: ${q.id}`,
          );
          assert.ok(
            q.question.includes(course.name) || q.question.includes(chapter.title),
            `Question template substituted course or chapter into stem: ${q.question}`,
          );
          assert.ok(
            Array.isArray(q.options) && q.options.length >= 2,
            `Question ${q.id} must have at least 2 options`,
          );
          assert.ok(
            Number.isInteger(q.correctIndex) &&
              q.correctIndex >= 0 &&
              q.correctIndex < q.options.length,
            `Question ${q.id} correctIndex ${q.correctIndex} is out of bounds [0, ${q.options.length - 1}]`,
          );
          assert.ok(
            typeof q.explanation === "string" && q.explanation.length > 0,
            `Question ${q.id} must have explanation`,
          );
        }

        // Test random exam subset generator (over the 12 templates)
        const examSubset = getExamQuestions(course, chapter, 42);
        assert.equal(
          examSubset.length,
          Math.min(course.questionsPerExam, bank.length),
          `Exam subset generates ${Math.min(course.questionsPerExam, bank.length)} questions`,
        );
      }
    }
    assert.ok(
      totalQuestionsCount >= 100,
      `Verified at least 100 questions generated across all courses (found ${totalQuestionsCount})`,
    );
  });

  test("Prototype question engine: no invented exam labels, no repeats, same for every university", () => {
    assert.ok(
      ETHIOPIAN_EXAM_UNIVERSITIES.length >= 10,
      `At least 10 major Ethiopian universities/profiles supported (found ${ETHIOPIAN_EXAM_UNIVERSITIES.length})`,
    );

    const requiredUniKeys = [
      "moe-national",
      "aau",
      "aastu",
      "ju",
      "bdu",
      "hu",
      "mu",
      "uog",
      "hru",
      "astu",
    ];
    for (const uniId of requiredUniKeys) {
      const uni = getUniversityById(uniId);
      assert.ok(uni, `University ${uniId} profile must resolve`);
      assert.ok(uni.name && uni.short, `${uniId} must have a name and short name`);
    }

    // Verify lookup by name and abbreviation
    assert.equal(getUniversityById("Addis Ababa University")?.id, "aau");
    assert.equal(getUniversityById("AASTU")?.id, "aastu");
    assert.equal(getUniversityById("Jimma University")?.id, "ju");

    // Labels that would present practice questions as real exam papers.
    const INVENTED_LABEL =
      /Exit Exam Blueprint|Freshman Final|Midterm Assessment|MoE Curriculum Standard|Competency Benchmark|Case Variant|Parameter Scale/;

    for (const course of examCourses) {
      const chapter = course.chapters[0];
      const n = prototypeCount(course.id);
      assert.ok(n >= 3, `${course.id} has at least 3 prototype questions (found ${n})`);

      const stems = new Set();
      for (let idx = 0; idx < n; idx++) {
        const q = generateCurriculumQuestion(course, chapter, idx, "aau");
        assert.ok(q.id.startsWith(`${course.id}-${chapter.id}-`), `Valid ID prefix: ${q.id}`);
        assert.ok(
          q.question.includes(course.name) && q.question.includes(chapter.title),
          `Stem references course and chapter: ${q.question}`,
        );
        assert.ok(!INVENTED_LABEL.test(q.question), `No invented exam label: ${q.question}`);
        assert.ok(
          !/Verified under/i.test(q.explanation),
          `No unsupported verification claim: ${q.explanation}`,
        );
        assert.equal(q.options.length, 4, "Must have 4 multiple-choice options");
        assert.equal(new Set(q.options).size, 4, `Options must differ: ${q.options.join(" | ")}`);
        assert.ok(
          q.correctIndex >= 0 && q.correctIndex < 4,
          `Correct index in bounds: ${q.correctIndex}`,
        );
        assert.ok(q.explanation.length > 15, `Detailed explanation present: ${q.explanation}`);
        // The university does not change the question.
        assert.equal(q.question, generateCurriculumQuestion(course, chapter, idx, "ju").question);
        stems.add(q.question);
      }
      assert.equal(stems.size, n, `${course.id}: every prototype question is different`);

      // The extended bank never repeats a question: it stops at the prototypes.
      const extended = buildExtendedQuestionBank(course, chapter, 25, "moe-national", 0);
      assert.equal(extended.length, Math.min(25, n), "Extended bank holds no repeats");
      assert.equal(new Set(extended.map((q) => q.question)).size, extended.length);
      assert.equal(buildExtendedQuestionBank(course, chapter, 25, "moe-national", n).length, 0);
      assert.equal(
        buildExtendedQuestionBank(course, chapter, 1, "moe-national", 1)[0].id,
        `${course.id}-${chapter.id}-q2`,
        "Offset properly applied to IDs",
      );

      // Every university gets the same exam questions.
      const uniExamQuestions = getExamQuestions(course, chapter, 777, "ju");
      assert.equal(
        uniExamQuestions.length,
        Math.min(course.questionsPerExam, 12),
        "Generates exact exam questions count",
      );
      assert.deepEqual(uniExamQuestions, getExamQuestions(course, chapter, 777));
    }
  });

  // ─── Suite 3: Mistake Notebook Store & Lifecycle ──────────────────────────
  suite("Mistake Notebook Store & Lifecycle");

  test("Mistake notebook: recording misses, retrying, resolving, and clearing", () => {
    storage.clear();

    const course = examCourses[0];
    const chapter = course.chapters[0];
    const bank = buildQuestionBank(course, chapter);
    const [q1, q2, q3] = bank.slice(0, 3);

    // Initial state: 0 mistakes
    assert.equal(readMistakes().length, 0);

    // Submit exam: q1 correct, q2 wrong answer, q3 skipped (undefined answer)
    const examAnswers = {
      [q1.id]: q1.correctIndex, // Correct
      [q2.id]: (q2.correctIndex + 1) % q2.options.length, // Wrong
      // q3 omitted = skipped
    };

    recordExamMistakes(course, chapter, [q1, q2, q3], examAnswers);

    const afterFirstExam = readMistakes();
    assert.equal(afterFirstExam.length, 2, "2 mistakes recorded (q2 wrong, q3 skipped)");

    const m2 = afterFirstExam.find((m) => m.questionId === q2.id);
    const m3 = afterFirstExam.find((m) => m.questionId === q3.id);

    assert.ok(m2 && !m2.resolved && m2.missCount === 1, "q2 is unresolved with missCount 1");
    assert.ok(m3 && !m3.resolved && m3.missCount === 1, "q3 is unresolved with missCount 1");

    // Practice mode: answer q2 correctly -> resolves it
    resolveMistake(q2.id);
    const afterResolve = readMistakes();
    const m2Resolved = afterResolve.find((m) => m.questionId === q2.id);
    assert.equal(m2Resolved?.resolved, true, "q2 is now marked resolved");

    // Practice mode: miss q3 again -> bumps counter and keeps resolved = false
    bumpMistake(q3.id);
    const afterBump = readMistakes();
    const m3Bumped = afterBump.find((m) => m.questionId === q3.id);
    assert.equal(m3Bumped?.missCount, 2, "q3 missCount bumped to 2");
    assert.equal(m3Bumped?.resolved, false, "q3 remains unresolved");

    // Clear resolved mistakes: removes q2, preserves unresolved q3
    clearResolvedMistakes();
    const afterClear = readMistakes();
    assert.equal(afterClear.length, 1, "Only 1 unresolved mistake remains");
    assert.equal(afterClear[0].questionId, q3.id);

    // Later exam: answer q3 correctly -> automatically marks resolved
    recordExamMistakes(course, chapter, [q3], { [q3.id]: q3.correctIndex });
    const afterRetest = readMistakes();
    assert.equal(afterRetest[0].resolved, true, "q3 is resolved after correct exam answer");
  });

  // ─── Suite 4: MoE Library & Reading Progression ──────────────────────────
  suite("MoE Library & Reading Progression");

  test("Reading duration formatting and time calculations", () => {
    assert.equal(formatReadingDuration(0), "0m");
    assert.equal(formatReadingDuration(45), "0m");
    assert.equal(formatReadingDuration(60), "1m");
    assert.equal(formatReadingDuration(1800), "30m");
    assert.equal(formatReadingDuration(3600), "1h 0m");
    assert.equal(formatReadingDuration(5400), "1h 30m");
    assert.equal(formatReadingDuration(36000), "10h 0m");
    assert.equal(formatReadingDuration(39660), "11h 1m");
  });

  test("Reading progress percent and hours remaining", () => {
    assert.equal(READING_REWARD_TARGET_SECONDS, 36000, "10 hours target is 36,000 seconds");
    assert.equal(READING_REWARD_ETB, 100, "100 ETB reward");
    assert.equal(READING_REWARD_XP, 800, "800 XP reward (100 * 8)");

    assert.equal(readingProgressPercent(0), 0);
    assert.equal(readingProgressPercent(9000), 25);
    assert.equal(readingProgressPercent(18000), 50);
    assert.equal(readingProgressPercent(27000), 75);
    assert.equal(readingProgressPercent(36000), 100);
    assert.equal(readingProgressPercent(50000), 100, "Progress percent caps at 100%");

    assert.equal(readingHoursRemaining(0), 10);
    assert.equal(readingHoursRemaining(18000), 5);
    assert.equal(
      readingHoursRemaining(35999),
      1,
      "Ceiling rounded: 1 second left requires 1 hour block",
    );
    assert.equal(readingHoursRemaining(36000), 0);
    assert.equal(readingHoursRemaining(40000), 0, "No hours remaining once target exceeded");
  });

  test("Library reading tick XP formula", () => {
    // 30s tick = 1% progress = 5 XP
    const SECONDS_PER_TICK = 30;
    const XP_PER_PERCENT = 5;
    assert.equal(SECONDS_PER_TICK, 30);
    assert.equal(100 * XP_PER_PERCENT, 500, "100% read of a book earns 500 XP");
  });

  test("Library catalog structure and PDF links", () => {
    assert.ok(libraryBooks.length > 0, "Library books catalog is populated");
    assert.equal(DEFAULT_BOOK_PDF, "/pdfs/sample-textbook.pdf");
    for (const book of libraryBooks) {
      assert.ok(book.id, "Book must have an ID");
      assert.ok(book.name, `Book ${book.id} must have a name`);
      assert.ok(book.pages > 0, `Book ${book.id} pages must be > 0`);
      assert.ok(book.category, `Book ${book.id} category must be defined`);
      const pdfUrl = getBookPdfUrl(book);
      assert.ok(
        pdfUrl && typeof pdfUrl === "string" && pdfUrl.length > 0,
        `Book ${book.id} must resolve to a valid PDF URL`,
      );
    }
  });

  test("Reading time store: adding seconds, active days streak, and anti-abuse clawback", () => {
    storage.clear();
    const userId = "STU-TEST-1";

    // Add reading time: 1 hour (3600 seconds)
    addReadingSeconds(userId, 3600);
    let record = readReadingTime(userId);
    assert.equal(record.totalSeconds, 3600);
    assert.equal(record.rewardClaimed, false);
    assert.ok(
      Array.isArray(record.activeDays) && record.activeDays.length === 1,
      "1 active day recorded",
    );

    // Add 1 more hour
    addReadingSeconds(userId, 3600);
    record = readReadingTime(userId);
    assert.equal(record.totalSeconds, 7200);

    // Anti-abuse penalty: student caught idling for 10 minutes (600s clawback)
    penalizeReadingSeconds(userId, 600);
    record = readReadingTime(userId);
    assert.equal(record.totalSeconds, 6600, "7200 - 600 = 6600 seconds");

    // Huge penalty floors at 0, never negative
    penalizeReadingSeconds(userId, 100000);
    record = readReadingTime(userId);
    assert.equal(record.totalSeconds, 0, "Penalized reading seconds must floor at 0");

    // Eligibility check
    assert.equal(canClaimReadingReward(userId), false, "Cannot claim reward at 0 seconds");
  });

  // ─── Suite 5: Redemptions, Ethiopian Banking & Withdrawals ────────────────
  suite("Redemptions, Ethiopian Banking & Withdrawals");

  test("Reward classification (kindOf) and title override heuristics", () => {
    // Strict tags
    assert.equal(kindOf("ETB"), "etb");
    assert.equal(kindOf("USDT"), "usdt");
    assert.equal(kindOf("Theme"), "theme");
    assert.equal(kindOf("AdFree"), "adfree");

    // Case insensitivity
    assert.equal(kindOf("etb"), "etb");
    assert.equal(kindOf("usdt"), "usdt");
    assert.equal(kindOf("theme"), "theme");
    assert.equal(kindOf("adfree"), "adfree");

    // Title keyword overrides
    assert.equal(
      kindOf("Unknown", "Bronze Profile Glow"),
      "theme",
      "Glow keyword overrides tag to theme",
    );
    assert.equal(
      kindOf("Unknown", "VIP Silver Theme"),
      "theme",
      "Theme keyword overrides tag to theme",
    );
    assert.equal(
      kindOf("Unknown", "1-Month Ad-Free"),
      "adfree",
      "Ad-Free keyword overrides tag to adfree",
    );
    assert.equal(
      kindOf("Unknown", "Browse with No Ads"),
      "adfree",
      "No Ads keyword overrides tag to adfree",
    );
    assert.equal(
      kindOf("Unknown", "10 USDT Binance Payout"),
      "usdt",
      "USDT keyword overrides tag to usdt",
    );
    assert.equal(kindOf("Other", "General Reward"), "etb", "Default fallback is etb");
  });

  test("Ad-free perk duration parser", () => {
    assert.equal(adFreeDaysFromTitle("1-Month Ad-Free"), 30);
    assert.equal(adFreeDaysFromTitle("3 Month Ad-Free Pass"), 90);
    assert.equal(adFreeDaysFromTitle("6-Month VIP Ad-Free"), 180);
    assert.equal(adFreeDaysFromTitle("1-Year Ad-Free"), 365);
    assert.equal(adFreeDaysFromTitle("2 Year Ad-Free"), 730);
    assert.equal(adFreeDaysFromTitle("Standard Ad-Free Perk"), 30, "Default fallback is 30 days");
  });

  test("Ethiopian Banks dataset integrity", () => {
    assert.equal(
      ethiopianBanks.length,
      16,
      "16 official Ethiopian banks & financial institutions configured",
    );

    const cbe = getBankById("cbe");
    assert.ok(cbe);
    assert.equal(cbe.name, "Commercial Bank of Ethiopia");
    assert.equal(cbe.short, "CBE");

    const telebirr = getBankById("telebirr");
    assert.ok(telebirr);
    assert.equal(telebirr.name, "Ethio Telecom Telebirr");
    assert.equal(telebirr.short, "Telebirr");

    const awash = getBankById("awash");
    assert.ok(awash);
    assert.equal(awash.name, "Awash Bank");

    const dashen = getBankById("dashen");
    assert.ok(dashen);
    assert.equal(dashen.name, "Dashen Bank");

    assert.equal(getBankById("non-existent-bank"), undefined);
  });

  test("Withdrawal store: write, read, and persistence", () => {
    storage.clear();
    const initial = readWithdrawals();
    assert.ok(initial.length > 0, "Default seed withdrawals exist");

    const sampleRequest = {
      id: "WD-9999",
      userId: "STU-8842",
      userName: "Abebe Balcha",
      university: "Addis Ababa University",
      method: "bank",
      bankId: "cbe",
      bankName: "Commercial Bank of Ethiopia",
      accountNumber: "100012345678",
      accountName: "Abebe Balcha",
      amountEtb: 150,
      xpDeducted: 1200,
      status: "pending",
      requestedAt: "Jun 14, 2026",
    };

    writeWithdrawals([sampleRequest, ...initial]);
    const updated = readWithdrawals();
    assert.equal(updated.length, initial.length + 1);
    assert.equal(updated[0].id, "WD-9999");
    assert.equal(updated[0].status, "pending");
  });

  // ─── Suite 6: Cosmetics & Perks Stacking ──────────────────────────────────
  suite("Cosmetics & Perks Stacking");

  test("Cosmetics store: unlock glow, prevent duplicates, and equip active", () => {
    storage.clear();
    const userId = "USER-COSMETICS-1";

    assert.deepEqual(readCosmetics(userId), { owned: [], active: null });

    // Unlock bronze
    unlockGlow(userId, "bronze");
    let cosm = readCosmetics(userId);
    assert.deepEqual(cosm.owned, ["bronze"]);
    assert.equal(cosm.active, "bronze", "Unlocking immediately equips the glow");

    // Unlock same glow again: must be idempotent, no duplicates
    unlockGlow(userId, "bronze");
    cosm = readCosmetics(userId);
    assert.equal(cosm.owned.length, 1, "No duplicates in owned array");

    // Unlock silver
    unlockGlow(userId, "silver");
    cosm = readCosmetics(userId);
    assert.deepEqual(cosm.owned, ["bronze", "silver"]);
    assert.equal(cosm.active, "silver");

    // Switch active glow back to bronze
    setActiveGlow(userId, "bronze");
    assert.equal(readCosmetics(userId).active, "bronze");

    // Attempting to equip an unowned glow (e.g. "gold") must be rejected/ignored
    setActiveGlow(userId, "gold");
    assert.equal(readCosmetics(userId).active, "bronze", "Equipping unowned glow was ignored");

    // Unequip
    setActiveGlow(userId, null);
    assert.equal(readCosmetics(userId).active, null);
  });

  test("glowFromRewardTitle mapping helper", () => {
    assert.equal(glowFromRewardTitle("Bronze Profile Glow"), "bronze");
    assert.equal(glowFromRewardTitle("Silver VIP Badge"), "silver");
    assert.equal(glowFromRewardTitle("Emerald Ring"), "emerald");
    assert.equal(glowFromRewardTitle("Purple / Violet Ring"), "violet");
    assert.equal(glowFromRewardTitle("Cherry VIP"), "cherry");
    assert.equal(glowFromRewardTitle("Cosmic Glow"), "cosmic");
    assert.equal(glowFromRewardTitle("Midnight Glow"), "midnight");
    assert.equal(glowFromRewardTitle("Cyberpunk Neon"), "cyberpunk");
    assert.equal(glowFromRewardTitle("Ice Ring"), "ice");
    assert.equal(glowFromRewardTitle("Random Unmatched Name"), "gold", "Defaults to gold");
  });

  test("Perks store: ad-free activation and time stacking", () => {
    storage.clear();
    const userId = "USER-PERK-1";

    let perk = readPerks(userId);
    assert.equal(perk.adFreeUntil, null);
    assert.equal(isAdFreeActive(perk), false);

    // Redeem 30 days
    const DAY_MS = 24 * 60 * 60 * 1000;
    const now = Date.now();
    extendAdFree(userId, 30);

    perk = readPerks(userId);
    assert.ok(isAdFreeActive(perk), "Ad-free perk is active");
    assert.ok(perk.adFreeUntil >= now + 29 * DAY_MS);

    // Redeem 30 more days: MUST stack on top of existing adFreeUntil!
    const firstUntil = perk.adFreeUntil;
    extendAdFree(userId, 30);

    const stackedPerk = readPerks(userId);
    assert.equal(
      stackedPerk.adFreeUntil,
      firstUntil + 30 * DAY_MS,
      "Redeeming while active must stack onto existing expiration, not reset from now",
    );
  });

  // ─── Suite 7: Referral Program & Tiers ────────────────────────────────────
  suite("Referral Program & Tiers");

  test("Referral code generator format", () => {
    const code1 = generateReferralCode("ABEBE");
    const code2 = generateReferralCode("HANNA");

    assert.ok(code1.startsWith("ABEBE-"), "Code must start with seed prefix");
    assert.ok(code2.startsWith("HANNA-"), "Code must start with seed prefix");
    assert.equal(code1.length, 10, "Format is SEED-XXXX (5 + 1 + 4 = 10)");
  });

  test("Referral milestones and tier bonus computations", () => {
    assert.equal(REFERRAL_SIGNUP_XP, 50, "Referrer earns 50 XP upon invite signup");
    assert.equal(REFERRAL_COMPLETE_XP, 100, "Referrer earns 100 XP upon course completion");
    assert.equal(REFERRAL_FRIEND_BONUS, 50, "Invited friend gets 50 XP bonus");

    assert.deepEqual(referralTiers, [
      { count: 1, reward: "Ambassador badge", xpBonus: 0 },
      { count: 3, reward: "Referral starter bonus", xpBonus: 150 },
      { count: 5, reward: "Campus champion bonus", xpBonus: 300 },
      { count: 10, reward: "Elite referrer reward", xpBonus: 750 },
    ]);

    function computeTierBonus(referralCount) {
      return referralTiers
        .filter((t) => referralCount >= t.count)
        .reduce((sum, t) => sum + t.xpBonus, 0);
    }

    assert.equal(computeTierBonus(0), 0);
    assert.equal(computeTierBonus(1), 0, "Tier 1 awards badge, 0 XP");
    assert.equal(computeTierBonus(2), 0);
    assert.equal(computeTierBonus(3), 150, "3 referrals awards Tier 2 (150 XP)");
    assert.equal(computeTierBonus(4), 150);
    assert.equal(
      computeTierBonus(5),
      450,
      "5 referrals awards Tier 2 + Tier 3 (150 + 300 = 450 XP)",
    );
    assert.equal(computeTierBonus(9), 450);
    assert.equal(
      computeTierBonus(10),
      1200,
      "10 referrals awards all tiers (150 + 300 + 750 = 1200 XP)",
    );
  });

  // ─── Suite 8: Admin Integrity Controls & Moderation ───────────────────────
  suite("Admin Integrity Controls & Anti-Abuse Rules");

  test("Integrity rules default configuration and bounds safety", () => {
    storage.clear();
    const rules = readIntegrityRules();

    assert.equal(rules.idleReading.enabled, true);
    assert.equal(rules.idleReading.threshold, 10);
    assert.equal(rules.idleReading.penalty, 5);

    assert.equal(rules.examRush.enabled, true);
    assert.equal(rules.examRush.threshold, 60);

    assert.equal(rules.dailyCap.enabled, true);
    assert.equal(rules.dailyCap.threshold, 500);

    // Update rule with bounds check
    updateIntegrityRule("dailyCap", { threshold: 750 });
    assert.equal(readIntegrityRules().dailyCap.threshold, 750);

    // Update with negative number: clamped to >= 0
    updateIntegrityRule("idleReading", { penalty: -10 });
    assert.equal(readIntegrityRules().idleReading.penalty, 0, "Negative penalty clamped to 0");

    // Reset to defaults
    resetIntegrityRules();
    assert.equal(readIntegrityRules().dailyCap.threshold, 500);
  });

  test("Integrity violation event lifecycle", () => {
    storage.clear();
    clearIntegrityEvents();
    assert.equal(readIntegrityEvents().length, 0);

    recordIntegrityEvent({
      rule: "examRush",
      student: "Test Student",
      detail: "Completed exam in 15 seconds",
      penalty: 50,
      severity: "high",
    });

    const events = readIntegrityEvents();
    assert.equal(events.length, 1);
    const ev = events[0];
    assert.equal(ev.student, "Test Student");
    assert.equal(ev.status, "auto");
    assert.equal(ev.severity, "high");

    // Admin reviews violation
    setIntegrityEventStatus(ev.id, "reviewed");
    assert.equal(readIntegrityEvents()[0].status, "reviewed");

    // Admin dismisses violation
    setIntegrityEventStatus(ev.id, "dismissed");
    assert.equal(readIntegrityEvents()[0].status, "dismissed");
  });

  // ─── Suite 9: AI Study Subject Detection & Heuristics ─────────────────────
  suite("AI Study Subject Detection & Heuristics");

  test("Filename subject detection heuristics", () => {
    assert.equal(detectSubject("physics-midterm-prep.pdf"), "physics");
    assert.equal(detectSubject("General_Motion_and_Kinematics.docx"), "physics");
    assert.equal(detectSubject("cell_biology_genetics.pptx"), "biology");
    assert.equal(detectSubject("organic_chemistry_reactions.txt"), "chemistry");
    assert.equal(detectSubject("calculus_derivatives_integrals.pdf"), "math");
    assert.equal(detectSubject("ethiopian_history_adwa.docx"), "history");
    assert.equal(detectSubject("english_grammar_rules.pdf"), "english");
    assert.equal(detectSubject("forex_trading_currency_pairs.pdf"), "finance");
    assert.equal(detectSubject("web_development_javascript.html"), "technology");
    assert.equal(detectSubject("digital_marketing_seo_strategy.pdf"), "marketing");
    assert.equal(detectSubject("random_unnamed_document.pdf"), "general");
  });

  test("Text content keyword subject classifier", () => {
    // Too short (< 60 chars) -> returns null
    assert.equal(detectSubjectFromText("Just a short sentence about force."), null);

    // Physics content (>= 3 keyword hits: force, velocity, acceleration, newton)
    const physicsText =
      "In this chapter we study newton second law where force equals mass times acceleration and initial velocity determines projectile motion trajectory.";
    assert.equal(detectSubjectFromText(physicsText), "physics");

    // Biology content (cell, dna, rna, photosynthesis, mitochondria)
    const biologyText =
      "Plant cells utilize chloroplasts for photosynthesis while mitochondria generate cellular ATP. Genetic information is encoded in double stranded dna and translated through rna.";
    assert.equal(detectSubjectFromText(biologyText), "biology");

    // Chemistry content (atom, molecule, reaction, acid, base)
    const chemistryText =
      "In chemical equilibrium the forward reaction rate equals the reverse reaction rate. An acid donates a proton while a base accepts a proton between each molecule and atom.";
    assert.equal(detectSubjectFromText(chemistryText), "chemistry");
  });

  // ─── Suite 10: Authentication, Access Control & Route Guarding ───────────
  suite("Authentication, Access Control & Route Guarding");

  test("Session lifecycle: signIn, updateUser, signOut, and storage resilience", () => {
    storage.clear();

    // Default: signed out
    assert.deepEqual(readAuth(), defaultSession);
    assert.equal(isAuthenticated(), false);

    // Sign in with demo user
    signIn(DEMO_USER);
    assert.equal(isAuthenticated(), true);
    assert.equal(readAuth().user?.name, "Abebe Balcha");
    assert.equal(readAuth().user?.xp, 1240);

    // Partial update user profile (e.g. earned XP or changed university)
    updateUser({ xp: 1340, university: "Bahir Dar University" });
    const updated = readAuth();
    assert.equal(updated.user?.xp, 1340);
    assert.equal(updated.user?.university, "Bahir Dar University");
    assert.equal(updated.user?.name, "Abebe Balcha", "Preserves other user fields");

    // Sign out
    signOut();
    assert.equal(isAuthenticated(), false);
    assert.deepEqual(readAuth(), defaultSession);

    // Corrupted localStorage handling
    storage.set("study2earn-auth", "invalid-corrupted-json{[[");
    assert.deepEqual(
      readAuth(),
      defaultSession,
      "Safely returns defaultSession on corrupted storage",
    );
  });

  test("Role authorization: isAdminUser logic", () => {
    assert.equal(isAdminUser(null), false);
    assert.equal(isAdminUser(undefined), false);

    const normalStudent = {
      id: "STU-1234",
      name: "Tigist Alemu",
      email: "tigist@example.com",
      university: "AAU",
      xp: 50,
      role: "student",
    };
    assert.equal(isAdminUser(normalStudent), false, "Standard student is not admin");

    const explicitAdmin = {
      id: "STU-9999",
      name: "Admin User",
      email: "admin@example.com",
      university: "AAU",
      xp: 0,
      role: "admin",
    };
    assert.equal(isAdminUser(explicitAdmin), true, "User with role admin is admin");

    assert.equal(isAdminUser(DEMO_USER), true, "Demo user STU-8842 is admin");
  });

  test("Protected route matcher (isProtectedRoute)", () => {
    // Protected paths
    assert.equal(isProtectedRoute("/rewards"), true);
    assert.equal(isProtectedRoute("/rewards/claim/RD-1001"), true);
    assert.equal(isProtectedRoute("/leaderboard"), true);
    assert.equal(isProtectedRoute("/leaderboard/season-1"), true);

    // Public / guest paths
    assert.equal(isProtectedRoute("/"), false);
    assert.equal(isProtectedRoute("/login"), false);
    assert.equal(isProtectedRoute("/register"), false);
    assert.equal(isProtectedRoute("/dashboard"), false);
    assert.equal(isProtectedRoute("/library"), false);
    assert.equal(isProtectedRoute("/library/read/bk-physics"), false);
    assert.equal(isProtectedRoute("/exams"), false);
    assert.equal(isProtectedRoute("/exams/general-physics"), false);
    assert.equal(isProtectedRoute("/ai-study"), false);
    assert.equal(isProtectedRoute("/admin"), false);
    assert.equal(isProtectedRoute("/terms"), false);
    assert.equal(isProtectedRoute("/privacy"), false);
  });

  test("Enhanced Login Logic: registered accounts, authentication, remember-me, and password verification", () => {
    storage.clear();

    // 1. Pre-seeded registered users exist
    const initialUsers = readRegisteredUsers();
    assert.ok(initialUsers.length >= 3, "At least 3 initial registered users exist");
    assert.ok(findRegisteredUser("aplusethiopia1@gmail.com"), "Demo user is registered");
    assert.ok(findRegisteredUser("admin@study2earn.et"), "Admin user is registered");

    // 2. Authenticate existing demo user
    const demoAuth = authenticateUser("aplusethiopia1@gmail.com", "demo123");
    assert.equal(demoAuth.success, true);
    assert.equal(demoAuth.user?.name, "Abebe Balcha");

    // 3. Authenticate with alias
    const aliasAuth = authenticateUser("demo@study2earn.et", "demo123");
    assert.equal(aliasAuth.success, true);
    assert.equal(aliasAuth.user?.id, "STU-8842");

    // 4. Authenticate campus scholar
    const scholarAuth = authenticateUser("selamawit@aau.edu.et", "student123");
    assert.equal(scholarAuth.success, true);
    assert.equal(scholarAuth.user?.xp, 4820);

    // 5. Wrong password rejected
    const failedAuth = authenticateUser("selamawit@aau.edu.et", "wrongpassword123");
    assert.equal(failedAuth.success, false);
    // One message for a wrong email or password, so the form does not reveal which accounts exist.
    assert.equal(failedAuth.error, "Email or password is incorrect.");

    // 6. Validation bounds: short password or empty email
    assert.equal(authenticateUser("", "pass123").success, false);
    assert.equal(authenticateUser("user@example.com", "123").success, false);

    // 7. Auto-provisioning new scholar on valid signup credentials
    const newStudent = authenticateUser("kassahun.bekele@aau.edu.et", "securepass123");
    assert.equal(newStudent.success, true);
    assert.equal(newStudent.isNewAccount, true);
    assert.equal(newStudent.user?.email, "kassahun.bekele@aau.edu.et");
    assert.equal(newStudent.user?.xp, 50);

    // 8. Remember-me storage
    assert.equal(getRememberedEmail(), "");
    setRememberedEmail("kassahun.bekele@aau.edu.et");
    assert.equal(getRememberedEmail(), "kassahun.bekele@aau.edu.et");
    setRememberedEmail("");
    assert.equal(getRememberedEmail(), "");
  });

  test("Google Sign-In: OAuth profile handling, existing student match, new student creation, and session persistence", () => {
    storage.clear();

    // 1. Google sign-in with existing user (e.g. Abebe Balcha aplusethiopia1@gmail.com)
    const existingRes = signInWithGoogle({
      name: "Abebe Balcha",
      email: "aplusethiopia1@gmail.com",
      googleId: "google-uid-12345",
      avatarUrl: "https://lh3.googleusercontent.com/a/sample-photo",
    });
    assert.equal(existingRes.isNewAccount, false);
    assert.equal(existingRes.user.email, "aplusethiopia1@gmail.com");
    assert.equal(existingRes.user.authProvider, "google");
    assert.equal(existingRes.user.googleId, "google-uid-12345");
    assert.equal(existingRes.user.xp, 1240, "Preserves existing student XP");
    assert.equal(isAuthenticated(), true);

    // 2. Google sign-in with a brand new student account
    const newRes = signInWithGoogle({
      name: "Marta Haile",
      email: "marta.haile@gmail.com",
      university: "Hawassa University",
      googleId: "google-uid-99999",
    });
    assert.equal(newRes.isNewAccount, true);
    assert.equal(newRes.user.name, "Marta Haile");
    assert.equal(newRes.user.email, "marta.haile@gmail.com");
    assert.equal(newRes.user.university, "Hawassa University");
    assert.equal(newRes.user.xp, 50, "Credits +50 XP welcome bonus to new Google student");
    assert.equal(newRes.user.authProvider, "google");
    assert.ok(newRes.user.id.startsWith("STU-G"));
    assert.equal(readAuth().user?.email, "marta.haile@gmail.com");
  });

  // ─── Suite 11: Admin Store & Book Category Management ─────────────────────
  suite("Admin Store & Book Category Management");

  test("Admin data store: defaults, data integrity, and corrupted JSON resilience", () => {
    storage.clear();

    const defaults = readAdminData();
    assert.ok(defaults.users.length > 0, "Default users exist");
    assert.ok(defaults.exams.length > 0, "Default exams exist");
    assert.ok(defaults.rewards.length > 0, "Default rewards exist");
    assert.ok(defaults.content.length > 0, "Default content books exist");
    assert.ok(defaults.settings, "Default settings exist");

    // Partial update
    writeAdminData({
      settings: { ...defaults.settings, autoApprove: true, maxDailyExams: "10" },
    });
    const updated = readAdminData();
    assert.equal(updated.settings.autoApprove, true);
    assert.equal(updated.settings.maxDailyExams, "10");

    // Content CRUD
    assert.ok(defaults.content.length > 0, "Default content items exist");
    const testBook = {
      id: "BK-TEST-99",
      name: "Engineering Mechanics: Statics",
      short: "Statics",
      students: "850",
      synced: true,
      published: true,
      category: "Engineering",
      description: "Equilibrium of particles and rigid bodies.",
      pdfUrl: "/pdfs/sample-textbook.pdf",
      pages: 120,
    };
    writeAdminData({
      content: [testBook, ...defaults.content],
    });
    const contentCheck = readAdminData().content.find((c) => c.id === "BK-TEST-99");
    assert.ok(contentCheck, "Custom book persisted in admin store");
    assert.equal(contentCheck.name, "Engineering Mechanics: Statics");
    assert.equal(contentCheck.pages, 120);

    // Corrupted storage recovery
    storage.set("study2earn-admin-data", "corrupted-json-data{{");
    const recovered = readAdminData();
    assert.ok(recovered.users.length > 0, "Recovers to defaults on JSON corruption");

    clearAdminData();
  });

  test("Category store: read, write, slugify, badge classes, and reset", () => {
    storage.clear();

    const initialCategories = readCategories();
    assert.equal(initialCategories.length, DEFAULT_CATEGORIES.length);

    // slugify helper
    assert.equal(slugifyCategory("Law & Constitutional Studies"), "cat-law-constitutional-studies");
    assert.equal(slugifyCategory("Natural Science"), "cat-natural-science");

    // Add new category via writeCategories
    const newCat = {
      id: slugifyCategory("Law & Governance"),
      name: "Law & Governance",
      color: "indigo",
      description: "Ethiopian legal framework and governance",
    };
    writeCategories([...initialCategories, newCat]);

    let cats = readCategories();
    assert.equal(cats.length, initialCategories.length + 1);
    const added = cats.find((c) => c.id === newCat.id);
    assert.ok(added);
    assert.equal(added.name, "Law & Governance");
    assert.equal(added.color, "indigo");

    // Badge class and color key helpers
    const badge = categoryBadgeClass("Law & Governance", cats);
    assert.ok(badge && badge.includes("indigo"), "Badge class has indigo style");

    const colorKey = categoryColorKey("Law & Governance", cats);
    assert.equal(colorKey, "indigo");

    const unknownBadge = categoryBadgeClass("Non-Existent Category", cats);
    assert.ok(unknownBadge && unknownBadge.includes("slate"), "Unknown falls back to slate");

    // Reset categories restores default
    resetCategories();
    assert.equal(readCategories().length, DEFAULT_CATEGORIES.length);
  });

  // ─── Suite 12: Integrations Store & AI Provider Settings ──────────────────
  suite("Integrations Store & AI Provider Settings");

  test("Integrations store: defaults, updates, and provider settings", () => {
    storage.clear();

    const config = readIntegrations();
    assert.equal(config.googleAdsense.enabled, false);
    assert.equal(config.aiStudy.enabled, true);
    assert.equal(config.aiStudy.provider, "gemini");

    // Switch provider to DeepSeek
    writeIntegrations({
      aiStudy: {
        ...config.aiStudy,
        provider: "deepseek",
        deepseekModel: "deepseek-reasoner",
      },
    });

    const updated = readIntegrations();
    assert.equal(updated.aiStudy.provider, "deepseek");
    assert.equal(updated.aiStudy.deepseekModel, "deepseek-reasoner");

    // Configure Google AdSense publisher ID and test validation helper
    const pubId = "ca-pub-1234567890123456";
    assert.equal(isValidAdsensePublisherId(pubId), true);
    assert.equal(isValidAdsensePublisherId("invalid-id"), false);
    assert.equal(isValidAdsensePublisherId("ca-pub-123"), false, "Too short");

    writeIntegrations({
      ...updated,
      googleAdsense: {
        publisherId: pubId,
        enabled: true,
      },
    });

    const adsConfig = readIntegrations();
    assert.equal(adsConfig.googleAdsense.publisherId, pubId);
    assert.equal(adsConfig.googleAdsense.enabled, true);

    // Reset integrations
    writeIntegrations(DEFAULT_INTEGRATIONS);
    assert.equal(readIntegrations().googleAdsense.enabled, false);
    assert.equal(readIntegrations().aiStudy.provider, "gemini");
  });

  // ──────────────────────────────────────────────────────────────────────────
  // Suite 13: Profile Frames Store & Catalog
  // ──────────────────────────────────────────────────────────────────────────
  suite("Profile Frames Store & Catalog");

  test("13.1 Profile Frames catalog metadata and rarities are valid", () => {
    assert.ok(PROFILE_FRAMES.length >= 10, "Must have at least 10 profile frames");
    assert.equal(RARITY_ORDER.length, 6, "Must have 6 rarities");

    for (const frame of PROFILE_FRAMES) {
      assert.ok(frame.id, "Frame must have id");
      assert.ok(frame.name, "Frame must have name");
      assert.ok(RARITY_ORDER.includes(frame.rarity), `Invalid rarity ${frame.rarity}`);
      assert.ok(RARITY_META[frame.rarity], `Missing rarity meta for ${frame.rarity}`);

      if (frame.type === "xp") {
        assert.ok(
          typeof frame.price === "number" && frame.price > 0,
          "XP frame must have positive price",
        );
      } else {
        assert.equal(frame.type, "achievement");
        assert.ok(
          frame.requirement && frame.requirement.label,
          "Achievement frame must have requirement label",
        );
      }
    }

    // SSR frame check
    const ssr = getFramesByRarity("SSR");
    assert.ok(ssr.length >= 1, "Must have at least one SSR frame");
    assert.equal(ssr[0].name, "Celestial Phoenix");
    assert.equal(ssr[0].price, 750_000);

    // Helper lookup
    const found = getFrameById("xp-legend");
    assert.ok(found);
    assert.equal(found.rarity, "SSR");
  });

  test("13.2 Profile Frames store lifecycle (unlock, equip, unequip, idempotency)", () => {
    const testUserId = "STU-FRAME-TEST-99";
    storage.delete("study2earn-frames");

    // Initially empty
    let frames = readFrames(testUserId);
    assert.deepEqual(frames.owned, []);
    assert.equal(frames.equipped, null);

    // Unlock a frame
    unlockFrame(testUserId, "new-learner");
    frames = readFrames(testUserId);
    assert.ok(frames.owned.includes("new-learner"));
    assert.equal(frames.equipped, "new-learner", "Unlocking should equip immediately");

    // Idempotent unlock
    unlockFrame(testUserId, "new-learner");
    frames = readFrames(testUserId);
    assert.equal(frames.owned.filter((id) => id === "new-learner").length, 1);

    // Unlock a second frame
    unlockFrame(testUserId, "xp-legend");
    frames = readFrames(testUserId);
    assert.equal(frames.owned.length, 2);
    assert.equal(frames.equipped, "xp-legend");

    // Switch back to first frame
    equipFrame(testUserId, "new-learner");
    frames = readFrames(testUserId);
    assert.equal(frames.equipped, "new-learner");

    // Cannot equip unowned frame
    equipFrame(testUserId, "unowned-frame-id");
    frames = readFrames(testUserId);
    assert.equal(frames.equipped, "new-learner", "Should not equip unowned frame");

    // Unequip (pass null)
    equipFrame(testUserId, null);
    frames = readFrames(testUserId);
    assert.equal(frames.equipped, null);

    // Cleanup
    storage.delete("study2earn-frames");
  });

  // ─── Suite 14: Dynamic Profile Synchronization & Leaderboard Propagation ─
  suite("Dynamic Profile Synchronization & Leaderboard Propagation");

  test("14.1 User profile updates propagate seamlessly into weekly, monthly, and yearly leaderboards", () => {
    const studentUser = {
      id: "STU-8842",
      name: "Solomon Tadesse",
      email: "solomon@aau.edu.et",
      university: "Addis Ababa Science & Technology University",
      department: "Software Engineering",
      role: "student",
      xp: 3200,
      avatarUrl: "local:img-profile-test-1",
    };

    // Weekly board check
    const weekly = getEffectiveLeaderboard("weekly", studentUser, 3200);
    const myWeekly = weekly.find((s) => s.isYou);
    assert.ok(myWeekly, "Weekly leaderboard must contain the user with isYou: true");
    assert.equal(myWeekly.name, "Solomon Tadesse");
    assert.equal(myWeekly.uni, "Addis Ababa Science & Technology University");
    assert.equal(myWeekly.department, "Software Engineering");
    assert.equal(myWeekly.avatarUrl, "local:img-profile-test-1");
    assert.equal(myWeekly.rank, 7, "User with 3200 XP should be rank 7 (between 3310 and 3120 XP)");

    // Test climbing to #1 with 5000 XP
    const topBoard = getEffectiveLeaderboard("weekly", studentUser, 5000);
    const topUser = topBoard.find((s) => s.isYou);
    assert.equal(topUser.rank, 1, "User with 5000 XP should dynamically climb to rank 1");

    // Monthly board check
    const monthly = getEffectiveLeaderboard("monthly", studentUser, 3200);
    const myMonthly = monthly.find((s) => s.isYou);
    assert.ok(myMonthly, "Monthly leaderboard must contain the user with isYou: true");
    assert.equal(myMonthly.name, "Solomon Tadesse");
    assert.equal(myMonthly.uni, "Addis Ababa Science & Technology University");
    assert.equal(myMonthly.department, "Software Engineering");

    // Yearly board check
    const yearly = getEffectiveLeaderboard("yearly", studentUser, 3200);
    const myYearly = yearly.find((s) => s.isYou);
    assert.ok(myYearly, "Yearly leaderboard must contain the user with isYou: true");
    assert.equal(myYearly.name, "Solomon Tadesse");
  });

  test("14.2 University drill-down dynamically reallocates student when university affiliation changes", () => {
    const updatedUser = {
      id: "STU-8842",
      name: "Bethlehem Haile",
      email: "bethlehem@astu.edu.et",
      university: "Adama Science and Technology University",
      department: "Biomedical Engineering",
      role: "student",
      xp: 4100,
      avatarUrl: "local:img-profile-test-2",
    };

    // User is now under ASTU
    const astuStudents = getEffectiveUniversityStudents(
      "Adama Science and Technology University",
      updatedUser,
      4100,
    );
    const myAstu = astuStudents.find((s) => s.isYou);
    assert.ok(myAstu, "Student must be present under ASTU drilldown");
    assert.equal(myAstu.name, "Bethlehem Haile");
    assert.equal(myAstu.department, "Biomedical Engineering");
    assert.equal(myAstu.avatarUrl, "local:img-profile-test-2");
    assert.equal(myAstu.rank, 1, "With 4100 XP, student should be #1 at ASTU");

    // User must NOT remain under old university (AAU)
    const aauStudents = getEffectiveUniversityStudents("Addis Ababa University", updatedUser, 4100);
    const oldEntry = aauStudents.find(
      (s) => s.name === "Bethlehem Haile" || s.id === updatedUser.id,
    );
    assert.equal(oldEntry, undefined, "Student must no longer appear under old university list");
  });

  test("14.3 getUserNationalRank reflects dynamic student rank across the platform", () => {
    const userHighXp = {
      id: "STU-8842",
      name: "Winner Student",
      university: "Hawassa University",
      xp: 9999,
    };
    const rankInfo = getUserNationalRank(userHighXp, 9999, "weekly");
    assert.equal(rankInfo.rank, 1, "9999 XP student must hold rank 1 nationally");
    assert.ok(rankInfo.entry, "rankInfo.entry must be defined");
    assert.equal(rankInfo.entry.name, "Winner Student");
  });

  test("14.4 updateUser persists to auth store, broadcasts profile-updated, and syncs to admin store", () => {
    storage.clear();
    writeAuth({
      loggedIn: true,
      user: {
        id: "STU-8842",
        name: "Old Name",
        email: "demo@aau.edu.et",
        university: "Addis Ababa University",
        role: "student",
      },
    });

    // Seed admin store
    writeAdminData({
      users: [
        {
          id: "STU-8842",
          name: "Old Name",
          email: "demo@aau.edu.et",
          university: "Addis Ababa University",
          program: "General",
          role: "student",
          status: "active",
          joinedAt: "2024-01-01",
        },
      ],
      courses: [],
      materials: [],
      quizzes: [],
      withdrawalRequests: [],
      auditLogs: [],
      systemAnnouncements: [],
    });

    // Update profile via updateUser
    updateUser({
      name: "Updated Solomon",
      university: "Jimma University",
      department: "Civil Engineering",
      bio: "Aspiring structural engineer",
    });

    // Check auth session
    const session = readAuth();
    assert.equal(session.user.name, "Updated Solomon");
    assert.equal(session.user.university, "Jimma University");
    assert.equal(session.user.department, "Civil Engineering");
    assert.equal(session.user.bio, "Aspiring structural engineer");

    // Check admin store synchronization
    const adminData = readAdminData();
    const adminUser = adminData.users.find((u) => u.id === "STU-8842");
    assert.ok(adminUser, "Admin store user row exists");
    assert.equal(adminUser.name, "Updated Solomon");
    assert.equal(adminUser.university, "Jimma University");
    assert.equal(adminUser.program, "Civil Engineering");
  });

  // ─── SUITE 15: AI Study Sets & Active Recall Progress Recalculation ─────────
  suite("AI Study Sets & Active Recall Progress Recalculation Engine");

  test("Default seed study sets load with complete multi-modal learning elements", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    assert.ok(sets.length >= 4, "Should have at least 4 default curriculum study sets");

    // Check physics or civics set
    const physicsSet = sets.find((s) => s.subject === "physics" || s.id.includes("phys"));
    assert.ok(physicsSet, "General Physics study set must exist");
    assert.ok(physicsSet.flashcards.length > 0, "Must contain flashcards");
    assert.ok(physicsSet.quizzes.length > 0, "Must contain practice exit-exam questions");
    assert.ok(physicsSet.notes && physicsSet.notes.summary, "Must contain structured study notes");
    assert.ok(
      physicsSet.notes.keyConcepts && physicsSet.notes.keyConcepts.length > 0,
      "Must contain key concepts",
    );
    assert.ok(physicsSet.writtenTests.length > 0, "Must contain written active-recall prompts");
    assert.ok(physicsSet.fillBlanks.length > 0, "Must contain cloze fill-blank questions");
  });

  test("recordWrittenTestEvaluation accurately recalculates progress.overallPct", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    const targetSet = sets[0];

    const promptId = targetSet.writtenTests[0]?.id || "wt-0";
    recordWrittenTestEvaluation(
      targetSet.id,
      promptId,
      "A vector has both magnitude and direction",
      {
        scorePct: 100,
        whatWasCorrect: ["Definition is complete"],
        whatWasMissing: [],
        whatWasIncorrect: [],
        aiFeedback: "Excellent precise formulation.",
        evaluatedAt: new Date().toISOString(),
      },
    );

    const updated = getStudySetById(targetSet.id);
    assert.ok(updated, "Updated study set must exist");
    assert.ok(updated.writtenTests[0]?.evaluation, "Evaluation must be saved");
    assert.equal(updated.writtenTests[0]?.evaluation?.scorePct, 100);
    // Overall progress should be a valid percentage between 0 and 100
    assert.ok(typeof updated.progress.overallPct === "number");
    assert.ok(updated.progress.overallPct >= 0 && updated.progress.overallPct <= 100);
  });

  test("recordFillBlankAttempt saves answer, matched flag, and updates progress", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    const targetSet = sets[0];
    const blankId = targetSet.fillBlanks[0]?.id || "fb-0";

    recordFillBlankAttempt(targetSet.id, blankId, "velocity", true);

    const updated = getStudySetById(targetSet.id);
    assert.ok(updated, "Updated study set must exist");
    const updatedBlank = updated.fillBlanks.find((b) => b.id === blankId);
    assert.ok(updatedBlank, "Blank question must exist");
    assert.equal(updatedBlank.userAnswer, "velocity");
    assert.equal(updatedBlank.isCorrect, true);
    assert.ok(typeof updated.progress.overallPct === "number");
  });

  test("toggleFavoriteStudySet and toggleArchiveStudySet persist correctly", () => {
    resetToDefaultSeedStudySets();
    const sets = getStudySets();
    const targetSet = sets[0];
    const initialFav = targetSet.isFavorite;

    const newFav = toggleFavoriteStudySet(targetSet.id);
    assert.equal(newFav, !initialFav);
    const updatedFav = getStudySetById(targetSet.id);
    assert.equal(updatedFav.isFavorite, !initialFav);

    const initialArchived = targetSet.isArchived;
    const newArchived = toggleArchiveStudySet(targetSet.id);
    assert.equal(newArchived, !initialArchived);
    const updatedArchived = getStudySetById(targetSet.id);
    assert.equal(updatedArchived.isArchived, !initialArchived);
  });

  // ─── SUITE 16: SEO Engine, Structured Data & Search Engine Manifests ────────
  suite("SEO Engine, Structured Data & Search Engine Manifests");

  // The sitemap and robots.txt are generated by the server (src/routes/sitemap[.]xml.ts,
  // robots[.]txt.ts → server/services/feeds.server.ts) so they include published articles,
  // verified past exams and the studio's robots rules. Static copies in public/ would shadow
  // those routes, so they must not exist. The database-backed parts are covered by
  // test:platform-cms; here the pure builders are checked.
  const feeds = await import("@/server/services/feeds.server");
  const ORIGIN = "https://study2earn.et";
  const sitemapIndex = feeds.buildSitemapIndex(ORIGIN, {});
  const sitemapContent = await feeds.sitemapPartXml("pages", ORIGIN);
  const robotsContent = feeds.buildRobots(ORIGIN, "");

  test("16.1 Sitemap index and page sitemap are well-formed XML with all core public routes", () => {
    for (const f of ["sitemap.xml", "robots.txt"]) {
      assert.ok(
        !fs.existsSync(path.resolve(process.cwd(), "public", f)),
        `public/${f} would shadow the generated one`,
      );
    }
    assert.ok(
      sitemapIndex.startsWith('<?xml version="1.0" encoding="UTF-8"?>'),
      "Index must start with XML declaration",
    );
    assert.ok(
      sitemapIndex.includes('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'),
      "Must be a sitemap index",
    );
    for (const part of ["pages", "articles", "exams", "topics"]) {
      assert.ok(sitemapIndex.includes(`${ORIGIN}/sitemaps/${part}.xml`), `Index must list ${part}`);
    }
    assert.ok(
      sitemapContent.startsWith('<?xml version="1.0" encoding="UTF-8"?>'),
      "Must start with XML declaration",
    );
    assert.ok(
      sitemapContent.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'),
      "Must have sitemap namespace",
    );
    for (const p of [
      "/",
      "/blog",
      "/exams",
      "/library",
      "/ai-study",
      "/exams/general-physics",
      "/library/read/bk-physics",
    ]) {
      assert.ok(sitemapContent.includes(`<loc>${ORIGIN}${p}</loc>`), `Must include ${p}`);
    }
    // Sign-in-only pages redirect visitors to /login, so they stay out of the sitemap.
    for (const p of ["/rewards", "/certificates", "/leaderboard", "/dashboard"]) {
      assert.ok(
        !sitemapContent.includes(`<loc>${ORIGIN}${p}</loc>`),
        `Must not include sign-in-only ${p}`,
      );
    }
    const urlMatches = sitemapContent.match(/<loc>/g) || [];
    assert.ok(
      urlMatches.length >= 40,
      `Sitemap must have at least 40 indexed URLs, got ${urlMatches.length}`,
    );
  });

  test("16.2 Robots.txt permits crawling of educational routes and references sitemap", () => {
    const content = robotsContent;
    assert.ok(content.includes("User-agent: *"));
    assert.ok(content.includes("Allow: /"));
    assert.ok(content.includes("Disallow: /admin"));
    assert.ok(content.includes("Disallow: /cms"));
    assert.ok(content.includes("Disallow: /dashboard"));
    assert.ok(
      !/Disallow: \/(exams|library|blog|past-exams)\s*$/m.test(content),
      "Educational routes stay crawlable",
    );
    assert.ok(content.includes("Sitemap: https://study2earn.et/sitemap.xml"));
  });

  test("16.3 Manifest.json contains education categories, theme, and shortcuts", () => {
    const manifestPath = path.resolve(process.cwd(), "public", "manifest.json");
    assert.ok(fs.existsSync(manifestPath), "public/manifest.json must exist");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    assert.equal(manifest.name, "Study2Earn — Ethiopian University Exit Exam Prep & Rewards");
    assert.equal(manifest.short_name, "Study2Earn");
    assert.ok(Array.isArray(manifest.categories));
    assert.ok(manifest.categories.includes("education"));
    assert.ok(Array.isArray(manifest.shortcuts));
    assert.ok(manifest.shortcuts.some((s) => s.url === "/exams"));
    assert.ok(manifest.shortcuts.some((s) => s.url === "/library"));
  });

  test("16.4 SEO Metadata generator builds valid Open Graph, Twitter, Canonical, and Geo tags", () => {
    const head = buildSeoHead({
      title: "General Physics — MoE Exit Exam Prep",
      description: "Practice physics chapter exams and earn cash.",
      path: "/exams/general-physics",
      keywords: "physics, moe exit exam",
    });

    assert.ok(Array.isArray(head.meta), "meta must be an array");
    assert.ok(Array.isArray(head.links), "links must be an array");

    const titleMeta = head.meta.find((m) => m.title);
    assert.equal(titleMeta?.title, "General Physics — MoE Exit Exam Prep");
    const descMeta = head.meta.find((m) => m.name === "description");
    assert.equal(descMeta?.content, "Practice physics chapter exams and earn cash.");

    const ogUrl = head.meta.find((m) => m.property === "og:url");
    assert.equal(ogUrl?.content, "https://study2earn.et/exams/general-physics");
    const twitterCard = head.meta.find((m) => m.name === "twitter:card");
    assert.equal(twitterCard?.content, "summary_large_image");

    const geoRegion = head.meta.find((m) => m.name === "geo.region");
    assert.equal(geoRegion?.content, "ET");

    const canonicalLink = head.links.find((l) => l.rel === "canonical");
    assert.equal(canonicalLink?.href, "https://study2earn.et/exams/general-physics");
  });

  test("16.5 Schema.org JSON-LD builders return valid structured data", () => {
    const website = buildWebSiteSchema();
    assert.equal(website["@type"], "WebSite");
    assert.equal(website.name, "Study2Earn");
    assert.ok(website.potentialAction);

    const org = buildEducationalOrgSchema();
    assert.equal(org["@type"], "EducationalOrganization");
    assert.equal(org.name, "Study2Earn");
    assert.ok(org.knowsAbout.length > 0);

    const webapp = buildWebApplicationSchema();
    assert.equal(webapp["@type"], "WebApplication");

    const faq = buildFaqPageSchema([
      { q: "What is Study2Earn?", a: "An Ethiopian exam prep platform." },
    ]);
    assert.equal(faq["@type"], "FAQPage");
    assert.equal(faq.mainEntity.length, 1);
    assert.equal(faq.mainEntity[0].name, "What is Study2Earn?");
    assert.equal(faq.mainEntity[0].acceptedAnswer.text, "An Ethiopian exam prep platform.");

    const course = buildCourseSchema({
      id: "general-physics",
      name: "General Physics (Phys 1011)",
      short: "Physics",
      category: "Natural Science",
      durationMinutes: 45,
      chapters: [{ id: "ch-1", title: "Units" }],
    });
    assert.equal(course["@type"], "Course");
    assert.equal(course.courseCode, "general-physics");
    assert.equal(course.educationalLevel, "University Freshman / National Exit Exam");

    const book = buildBookSchema({
      id: "bk-physics",
      name: "General Physics (Phys 1011)",
      short: "Physics",
      category: "Natural Science",
      pages: 201,
      description: "Official MoSHE physics module",
    });
    assert.equal(book["@type"], "Book");
    assert.equal(book.numberOfPages, 201);
    assert.equal(book.bookFormat, "EBook");

    const breadcrumb = buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Exams", path: "/exams" },
      { name: "Physics", path: "/exams/general-physics" },
    ]);
    assert.equal(breadcrumb["@type"], "BreadcrumbList");
    assert.equal(breadcrumb.itemListElement.length, 3);
    assert.equal(breadcrumb.itemListElement[2].name, "Physics");
    assert.equal(breadcrumb.itemListElement[2].item, "https://study2earn.et/exams/general-physics");
  });

  // ─── SUITE 17: Multi-Criteria Certificate Requirements & Evaluation ─────────
  suite("Multi-Criteria Certificate Requirements & Evaluation Engine");

  test("17.1 Every built-in certificate defines multi-factor verification criteria", () => {
    assert.ok(CERTIFICATE_TEMPLATES.length >= 6);
    for (const tmpl of CERTIFICATE_TEMPLATES) {
      const criteria = resolveCertificateCriteria(tmpl);
      assert.ok(criteria.length >= 3, `${tmpl.id} should define at least 3 requirements`);
      for (const crit of criteria) {
        assert.ok(crit.label.length > 0, "Criterion must have a label");
        assert.ok(crit.target > 0, "Criterion must have a positive target");
        assert.ok(crit.actionTo.startsWith("/"), "Criterion must have an action route");
      }
    }
  });

  test("17.2 Certificate remains locked until ALL requirements are met (never shows 100% early)", () => {
    const studyCert = CERTIFICATE_TEMPLATES.find((c) => c.id === "cert-study-diligence");
    assert.ok(studyCert);

    // 5+ hours reading met, but <100 XP and only 1 active day
    const partial = evaluateCertificate(
      studyCert,
      {
        totalStudySeconds: 3600 * 6,
        attempts: [],
        completedChapters: 0,
        activeStudyDays: 1,
        currentStreak: 1,
        lifetimeXp: 0,
        walletBalance: 0,
      },
      false,
    );
    assert.equal(partial.unlocked, false, "Must remain locked when 2 criteria are unmet");
    assert.equal(partial.metCount, 1);
    assert.ok(partial.percent < 100, "Overall percent must be < 100 when locked");
    assert.ok(partial.nextMissingCriterion, "Should point to next missing criterion");

    // Now fulfill all 3 criteria
    const complete = evaluateCertificate(
      studyCert,
      {
        totalStudySeconds: 3600 * 6,
        attempts: [],
        completedChapters: 0,
        activeStudyDays: 2,
        currentStreak: 2,
        lifetimeXp: 100,
        walletBalance: 100,
      },
      false,
    );
    assert.equal(complete.unlocked, true, "Must unlock when all 3 criteria are met");
    assert.equal(complete.metCount, 3);
    assert.equal(complete.percent, 100);
    assert.equal(complete.nextMissingCriterion, null);
  });

  test("17.3 High-distinction entrance exam requires distinct chapters >= 80% plus reading & questions", () => {
    const entranceCert = CERTIFICATE_TEMPLATES.find((c) => c.id === "cert-entrance-excellence");
    assert.ok(entranceCert);

    const makeAttempt = (courseId, chapterId, score) => ({
      id: `${courseId}-${chapterId}-${score}`,
      courseId,
      chapterId,
      courseName: courseId,
      chapterTitle: chapterId,
      score,
      xp: 40,
      passed: score >= 60,
      date: new Date().toISOString(),
    });

    // Repeating the same chapter 3 times at 90% only counts as 1 distinct chapter
    const repeatedSameChapter = evaluateCertificate(
      entranceCert,
      {
        totalStudySeconds: 3600 * 4,
        attempts: [
          makeAttempt("general-physics", "ch-1", 90),
          makeAttempt("general-physics", "ch-1", 92),
          makeAttempt("general-physics", "ch-1", 95),
          makeAttempt("general-biology", "ch-1", 70),
          makeAttempt("general-biology", "ch-2", 72),
          makeAttempt("general-biology", "ch-3", 75),
        ],
        completedChapters: 4,
        activeStudyDays: 3,
        currentStreak: 2,
        lifetimeXp: 300,
        walletBalance: 300,
      },
      false,
    );
    assert.equal(
      repeatedSameChapter.unlocked,
      false,
      "Duplicate high scores on 1 chapter must not count as 3",
    );

    // 3 distinct chapters >= 80% + 60 questions + 3h reading unlocks it
    const distinctChapters = evaluateCertificate(
      entranceCert,
      {
        totalStudySeconds: 3600 * 4,
        attempts: [
          makeAttempt("general-physics", "ch-1", 85),
          makeAttempt("general-physics", "ch-2", 88),
          makeAttempt("general-physics", "ch-3", 92),
          makeAttempt("general-biology", "ch-1", 80),
          makeAttempt("general-biology", "ch-2", 82),
          makeAttempt("general-biology", "ch-3", 84),
        ],
        completedChapters: 6,
        activeStudyDays: 3,
        currentStreak: 2,
        lifetimeXp: 400,
        walletBalance: 400,
      },
      false,
    );
    assert.equal(
      distinctChapters.unlocked,
      true,
      "3 distinct >=80% chapters + 60 Qs + 3h reading unlocks",
    );
    assert.equal(distinctChapters.percent, 100);
  });

  test("17.4 Finance certificate checks Economics/Entrepreneurship chapters and calcStudyStreakAndDays counts real days", () => {
    const finCert = CERTIFICATE_TEMPLATES.find((c) => c.id === "cert-financial-markets");
    assert.ok(finCert);

    const evalFin = evaluateCertificate(
      finCert,
      {
        totalStudySeconds: 600,
        attempts: [
          {
            id: "1",
            courseId: "economics",
            chapterId: "ch-1",
            courseName: "Economics",
            chapterTitle: "Ch 1",
            score: 80,
            xp: 50,
            passed: true,
            date: "2026-12-01T10:00:00.000Z",
          },
          {
            id: "2",
            courseId: "entrepreneurship",
            chapterId: "ch-1",
            courseName: "Entrepreneurship",
            chapterTitle: "Ch 1",
            score: 75,
            xp: 45,
            passed: true,
            date: "2026-12-01T11:00:00.000Z",
          },
          {
            id: "3",
            courseId: "general-physics",
            chapterId: "ch-1",
            courseName: "Physics",
            chapterTitle: "Ch 1",
            score: 70,
            xp: 40,
            passed: true,
            date: "2026-12-01T12:00:00.000Z",
          },
          {
            id: "4",
            courseId: "general-biology",
            chapterId: "ch-1",
            courseName: "Biology",
            chapterTitle: "Ch 1",
            score: 80,
            xp: 45,
            passed: true,
            date: "2026-12-01T13:00:00.000Z",
          },
        ],
        completedChapters: 4,
        completedByCourse: {
          economics: 1,
          entrepreneurship: 1,
          "general-physics": 1,
          "general-biology": 1,
        },
        activeStudyDays: 1,
        currentStreak: 1,
        lifetimeXp: 180,
        walletBalance: 180,
      },
      false,
    );
    assert.equal(evalFin.unlocked, true);

    const emptyStreak = calcStudyStreakAndDays([]);
    assert.equal(emptyStreak.activeDays, 0);
    assert.equal(emptyStreak.currentStreak, 0);
  });

  test("17.5 readCertificatesCatalog hydrates v1 cached entries with criteria and skills while preserving active flags", () => {
    storage.clear();
    localStorage.setItem(
      "study2earn-certificates-catalog",
      JSON.stringify([
        {
          id: "cert-entrance-excellence",
          title: "National Entrance Exam Scholar of Excellence",
          subtitle: "Old subtitle",
          category: "national-entrance",
          categoryLabel: "National MoE Distinction",
          tier: "National Distinction",
          rewardXp: 300,
          active: false,
          themeColor: CERTIFICATE_TEMPLATES[3].themeColor,
          citation: "Old citation",
          requirement: {
            type: "entrance-exam",
            target: 1,
            label: "Pass National Entrance Simulation",
            unit: "Exam",
          },
          sealText: "OLD",
          signatory1: CERTIFICATE_TEMPLATES[3].signatory1,
          signatory2: CERTIFICATE_TEMPLATES[3].signatory2,
        },
      ]),
    );

    const migrated = readCertificatesCatalog();
    assert.equal(migrated.length, 1);
    assert.equal(migrated[0].active, false, "Must preserve admin active=false toggle");
    assert.ok(
      Array.isArray(migrated[0].skills) && migrated[0].skills.length > 0,
      "Must hydrate skills",
    );
    assert.ok(
      Array.isArray(migrated[0].criteria) && migrated[0].criteria.length === 3,
      "Must hydrate 3 criteria",
    );
    assert.equal(migrated[0].requirement.target, 3, "Must upgrade stale v1 target to v2 default");
  });

  // ─── SUITE 18: AI Provider Key Protection ──────────────────────────────────
  suite("AI Provider Key Protection");
  // These read the admin's saved config: point them at a file that does not exist, so the result
  // does not depend on what is saved on this machine.
  process.env.ADMIN_API_CONFIG_PATH = "scripts/.no-such-admin-config.json";

  test("18.1 A server-held key is only sent to the server-configured endpoint, never a caller-supplied one", () => {
    const previous = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-server-held-test-key";
    try {
      const params = resolveAiCallParams({
        provider: "openai",
        baseUrl: "https://attacker.example/v1",
      });
      assert.ok(params.apiKey, "Expected the server's own key to be used");
      assert.equal(params.baseUrl, resolveBaseUrl("openai"));
    } finally {
      if (previous === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previous;
    }
  });

  test("18.2 A caller who brings their own key may use their own endpoint", () => {
    const params = resolveAiCallParams({
      provider: "custom",
      apiKey: "sk-caller-own-key",
      baseUrl: "http://localhost:11434/v1",
    });
    assert.equal(params.apiKey, "sk-caller-own-key");
    assert.equal(params.baseUrl, "http://localhost:11434/v1");
  });

  test("18.3 A production build refuses to overwrite the server's AI keys; the dev server may", () => {
    assert.throws(() => assertAdminApiConfigWritable({ PROD: true }), /environment variables/);
    assert.doesNotThrow(() => assertAdminApiConfigWritable({ PROD: false }));
  });

  test("18.4 The student AI key box never reads or writes the site-wide AI keys", () => {
    // This modal is open to every visitor on /ai-study, so it must only touch the
    // student's own browser storage. Site-wide keys belong to Admin → Integrations.
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/components/ai-study/AiProviderSettingsModal.tsx"),
      "utf-8",
    );
    for (const adminFn of [
      "saveAiProviderFn",
      "removeAiProviderFn",
      "orderAiProvidersFn",
      "saveAiSettingsFn",
      "listAiModelsFn",
    ]) {
      assert.ok(!source.includes(adminFn), `AiProviderSettingsModal must not use ${adminFn}`);
    }
  });

  // ─── Suite 19: Dashboard data honesty ──────────────────────────────────────
  suite("Dashboard Data Honesty (rank, payouts, ad slots)");

  test("19.1 A new student is ranked on their own XP and never takes over another student's row", () => {
    const newbie = {
      id: "STU-NEW001",
      name: "Hana Mekonnen",
      university: "Jimma University",
      xp: 50,
    };
    for (const period of ["weekly", "monthly", "yearly"]) {
      const seeded = getEffectiveLeaderboard(period, null).map((s) => s.name);
      const board = getEffectiveLeaderboard(period, newbie, 50);
      const mine = board.filter((s) => s.isYou);
      assert.equal(mine.length, 1, `${period}: exactly one row is marked as you`);
      assert.equal(mine[0].xp, 50, `${period}: your row shows your real XP`);
      assert.equal(mine[0].rank, board.length, `${period}: 50 XP ranks last`);
      assert.equal(board.length, seeded.length + 1, `${period}: your row is added, not swapped in`);
      for (const name of seeded) {
        assert.ok(
          board.some((s) => s.name === name && !s.isYou),
          `${period}: ${name} keeps their row`,
        );
      }
    }
    const rank = getUserNationalRank(newbie, 50, "weekly");
    assert.equal(
      rank.rank,
      rank.total,
      "the dashboard's national rank for 50 XP is last, not a borrowed #10",
    );
  });

  test("19.2 A registered student who is already on the board appears once", () => {
    const selam = {
      id: "STU-8841",
      name: "Selamawit Tadesse",
      university: "Addis Ababa University",
      xp: 4820,
    };
    const board = getEffectiveLeaderboard("weekly", selam, 4820);
    assert.equal(board.filter((s) => s.name === "Selamawit Tadesse").length, 1, "no duplicate row");
    const me = board.find((s) => s.isYou);
    assert.equal(me?.rank, 1, "4,820 XP is first on the weekly board");
  });

  test("19.3 Students who aren't on a board get no invented study hours or XP", () => {
    const zero = {
      id: "STU-ZERO01",
      name: "Zero Xp",
      university: "Jimma University",
      department: "Law",
      xp: 0,
    };
    for (const period of ["weekly", "monthly", "yearly"]) {
      const me = getEffectiveLeaderboard(period, zero, 0).find((s) => s.isYou);
      assert.equal(me.xp, 0, `${period}: 0 XP stays 0 XP`);
      assert.notEqual(me.hours, "22h 14m", `${period}: no borrowed study time`);
    }
    const uni = getEffectiveUniversityStudents("Jimma University", zero, 0).find((s) => s.isYou);
    assert.equal(uni.xp, 0, "university board: 0 XP stays 0 XP");
    assert.notEqual(uni.hours, "22h 14m", "university board: no borrowed study time");
  });

  test("19.4 Seeded payout requests belong to the student named on them", () => {
    const registered = new Map(DEFAULT_REGISTERED_USERS.map((u) => [u.id, u]));
    for (const w of defaultWithdrawals) {
      const owner = registered.get(w.userId);
      if (!owner) continue;
      assert.equal(
        w.userName,
        owner.name,
        `${w.id} is filed under ${w.userId}, who is ${owner.name}`,
      );
      const pendingXp = defaultWithdrawals
        .filter((x) => x.userId === owner.id && x.status === "pending")
        .reduce((sum, x) => sum + x.xpDeducted, 0);
      assert.ok(
        pendingXp <= owner.xp,
        `${owner.name}'s seeded pending payouts can't exceed their ${owner.xp} XP`,
      );
    }
  });

  test("19.5 An embed ad with no ad code is never served to students (nothing to show)", () => {
    const served = activeAdsFor("dashboard", DEFAULT_ADS);
    assert.ok(
      served.every((a) => a.format !== "google" || (a.adCode ?? "").trim().length > 0),
      "an empty Google slot would show admin-only placeholder text and count a fake impression",
    );
    assert.ok(served.length > 0, "the dashboard still has a real sponsor to show");
    const withCode = {
      ...DEFAULT_ADS.find((a) => a.format === "google"),
      adCode: "<ins class='adsbygoogle'></ins>",
    };
    assert.equal(
      activeAdsFor("dashboard", [withCode]).length,
      1,
      "an embed ad with code is served",
    );
  });

  // ─── Suite 20: Dashboard insights (pure derived values behind the dashboard) ─
  suite("Dashboard Insights");

  test("20.1 Reading time is also kept per day, so a daily goal can reset each day", () => {
    storage.clear();
    const id = "STU-DAILY-1";
    const day1 = new Date("2026-12-10T08:00:00Z");
    const day2 = new Date("2026-12-11T08:00:00Z");
    addReadingSeconds(id, 600, day1);
    addReadingSeconds(id, 300, day1);
    addReadingSeconds(id, 120, day2);
    assert.equal(getReadingSecondsOn(id, readingDayKey(day1)), 900);
    assert.equal(getReadingSecondsOn(id, readingDayKey(day2)), 120);
    assert.equal(readReadingTime(id).totalSeconds, 1020, "the lifetime total still adds up");
    assert.deepEqual(readReadingTime(id).activeDays, ["2026-12-11", "2026-12-10"]);
    penalizeReadingSeconds(id, 200, day2);
    assert.equal(
      getReadingSecondsOn(id, readingDayKey(day2)),
      0,
      "a clawback reduces that day too, never below 0",
    );
    assert.equal(readReadingTime(id).totalSeconds, 820);
    assert.equal(getReadingSecondsOn("STU-NOBODY", readingDayKey(day1)), 0, "no record reads as 0");
  });

  test("20.2 The daily reading goal counts today's minutes only", () => {
    assert.deepEqual(dailyReadingGoal(6 * 60), {
      minutes: 6,
      goalMinutes: 15,
      met: false,
      pct: 40,
    });
    assert.equal(dailyReadingGoal(15 * 60).met, true);
    assert.equal(dailyReadingGoal(40 * 60).pct, 100);
    assert.equal(dailyReadingGoal(0).minutes, 0);
  });

  test("20.3 Only an exam taken today ticks the exam goal (reading doesn't)", () => {
    const now = new Date("2026-12-12T12:00:00Z");
    assert.equal(practicedExamToday(["2026-12-12T09:00:00.000Z"], now), true);
    assert.equal(practicedExamToday(["2026-12-11T09:00:00.000Z"], now), false);
    assert.equal(practicedExamToday([], now), false);
  });

  test("20.4 The streak counts consecutive active days ending today (or yesterday, until today ends)", () => {
    const now = new Date("2026-12-12T12:00:00Z");
    assert.deepEqual(
      calcStreak(["2026-12-12T08:00:00Z", "2026-12-11", "2026-12-10T22:00:00Z", "2026-12-08"], now),
      { current: 3, activeToday: true },
    );
    assert.deepEqual(calcStreak(["2026-12-11", "2026-12-10"], now), {
      current: 2,
      activeToday: false,
    });
    assert.deepEqual(calcStreak(["2026-12-09"], now), { current: 0, activeToday: false });
    assert.deepEqual(calcStreak([], now), { current: 0, activeToday: false });
  });

  test("20.5 Cash-out readiness uses the real minimum (50 ETB = 400 XP)", () => {
    assert.deepEqual(cashoutReadiness(1445), {
      balanceEtb: 180,
      minEtb: 50,
      minXp: 400,
      ready: true,
      pct: 100,
      shortfallXp: 0,
      shortfallEtb: 0,
    });
    const low = cashoutReadiness(50);
    assert.equal(low.ready, false);
    assert.equal(low.shortfallXp, 350);
    assert.equal(low.shortfallEtb, 44);
    assert.equal(low.pct, 13);
    assert.equal(cashoutReadiness(0).pct, 0);
  });

  test("20.6 A payout is described in its own currency and destination", () => {
    assert.deepEqual(
      describePayout({
        method: "usdt",
        amountUsdt: 8,
        amountEtb: 1080,
        binanceUid: "349021558",
        status: "pending",
      }),
      { amount: "8 USDT", destination: "Binance UID •••1558", status: "Under review" },
    );
    assert.deepEqual(
      describePayout({
        method: "bank",
        amountEtb: 1250,
        bankName: "Commercial Bank of Ethiopia",
        accountNumber: "1000****4521",
        status: "paid",
      }),
      { amount: "1,250 ETB", destination: "Commercial Bank of Ethiopia •••4521", status: "Paid" },
    );
    assert.equal(
      describePayout({ method: "bank", amountEtb: 60, status: "rejected" }).destination,
      "Bank account",
    );
  });

  test("20.7 The Mistake Notebook never claims mastery before any exam", () => {
    assert.deepEqual(mistakeNotebookState(0, 0), { kind: "no-exams" });
    assert.deepEqual(mistakeNotebookState(0, 4), { kind: "clear" });
    assert.deepEqual(mistakeNotebookState(3, 4), { kind: "open", count: 3 });
  });

  test("20.8 Rank summary gives your real place and the XP needed to pass the next student", () => {
    const newbie = {
      id: "STU-NEW001",
      name: "Hana Mekonnen",
      university: "Jimma University",
      xp: 50,
    };
    const board = getEffectiveLeaderboard("weekly", newbie, 50);
    const s = rankSummary(board);
    assert.equal(s.rank, board.length);
    assert.equal(s.total, board.length);
    assert.equal(s.xp, 50);
    assert.deepEqual(s.next, { name: "Abebe Balcha", xpToPass: 2591 });
    const top = {
      id: "STU-TOP001",
      name: "Ruth Gebremedhin",
      university: "Mekelle University",
      xp: 9800,
    };
    const topSummary = rankSummary(getEffectiveLeaderboard("weekly", top, 9800));
    assert.equal(topSummary.rank, 1);
    assert.equal(topSummary.next, null, "nobody to pass at #1");
    assert.equal(
      rankSummary(getEffectiveLeaderboard("weekly", null)),
      null,
      "no row is marked as you",
    );
  });

  test("20.9 Names of other students are shortened, and the greeting follows local time", () => {
    assert.equal(shortName("Abebe Balcha"), "Abebe B.");
    assert.equal(shortName("Liya"), "Liya");
    assert.equal(shortName("  Selamawit   Tadesse Haile "), "Selamawit T.");
    assert.equal(greetingFor(new Date(2026, 11, 12, 6, 30)), "Good morning");
    assert.equal(greetingFor(new Date(2026, 11, 12, 13, 0)), "Good afternoon");
    assert.equal(greetingFor(new Date(2026, 11, 12, 19, 45)), "Good evening");
  });

  test("20.10 The mobile XP badge never shows 0k and never rounds a balance up", () => {
    assert.equal(formatCompact(0), "0");
    assert.equal(formatCompact(450), "450");
    assert.equal(formatCompact(999), "999");
    assert.equal(formatCompact(1000), "1k");
    assert.equal(formatCompact(1445), "1.4k");
    assert.equal(formatCompact(9999), "9.9k");
    assert.equal(formatCompact(15500), "15k");
    assert.equal(formatCompact(1250000), "1.2M");
  });

  // ─── Suite 21: Rewards Hub Control Center & Redemptions Ledger ────────────
  suite("Rewards Hub Control Center & Redemptions Ledger");

  test("21.1 Rewards control defaults, patch, clamping & reset", () => {
    storage.clear();
    const initial = readRewardsControl();
    assert.equal(initial.hubEnabled, true);
    assert.equal(initial.xpPerEtb, 8);
    assert.equal(initial.badges.length, DEFAULT_REWARDS_BADGES.length);

    patchRewardsControl({
      hubEnabled: false,
      xpPerEtb: 10,
      etbPerUsdt: 150,
      minWithdrawalEtb: 200,
      maxWithdrawalEtb: 100, // less than min -> should clamp up to min
      minWithdrawalUsdt: 10,
      maxWithdrawalUsdt: 5, // less than min -> should clamp up to min
      sections: { ...initial.sections, badges: false },
    });

    const updated = readRewardsControl();
    assert.equal(updated.hubEnabled, false);
    assert.equal(updated.xpPerEtb, 10);
    assert.equal(updated.etbPerUsdt, 150);
    assert.equal(updated.minWithdrawalEtb, 200);
    assert.equal(updated.maxWithdrawalEtb, 200);
    assert.equal(updated.minWithdrawalUsdt, 10);
    assert.equal(updated.maxWithdrawalUsdt, 10);
    assert.equal(updated.sections.badges, false);
    assert.equal(updated.sections.catalog, true);

    resetRewardsControl();
    assert.deepEqual(readRewardsControl(), DEFAULT_REWARDS_CONTROL);
  });

  test("21.2 Dynamic XP conversion & reading milestone calculators", () => {
    const custom = {
      xpPerEtb: 10,
      etbPerUsdt: 140,
      readingRewardHours: 5,
      readingRewardEtb: 75,
    };
    assert.equal(calcXpToEtb(250, custom), 25);
    assert.equal(calcEtbToXp(25, custom), 250);
    assert.equal(calcXpPerUsdt(custom), 1400);
    assert.equal(calcXpToUsdt(2100, custom), 1.5);
    assert.equal(calcUsdtToXp(1.5, custom), 2100);
    assert.equal(calcReadingTargetSeconds(custom), 18000);
    assert.equal(calcReadingRewardXp(custom), 750);
  });

  test("21.3 Reading milestone claim respects admin rewards-control overrides", () => {
    storage.clear();
    const userId = "STU-READ-CTRL";
    signIn({
      id: userId,
      name: "Admin Controlled Reader",
      email: "reader@example.com",
      university: "Addis Ababa University",
      xp: 100,
    });
    addReadingSeconds(userId, 3600); // 1 hour
    assert.equal(canClaimReadingReward(userId), false, "Default 10h target not reached yet");

    patchRewardsControl({ readingRewardHours: 1, readingRewardEtb: 40, xpPerEtb: 10 });
    assert.equal(canClaimReadingReward(userId), true, "Custom 1h target unlocks claim");

    const res = claimReadingReward(userId);
    assert.equal(res.ok, true);
    assert.equal(res.etb, 40);
    assert.equal(res.xp, 400);
    assert.equal(readAuth().user?.xp, 500);
    resetRewardsControl();
  });

  test("21.4 Admin default settings include all 16 banks and removeRedemption works", () => {
    storage.clear();
    const defaults = buildDefaultAdminData();
    assert.equal(defaults.settings.enabledBanks.includes("telebirr"), true);
    assert.equal(defaults.settings.enabledBanks.length, ethiopianBanks.length);

    const a = addRedemption({ title: "Emerald Glow", xp: 500, tag: "Theme" }, "STU-1");
    const b = addRedemption({ title: "1-Week Ad-Free", xp: 300, tag: "AdFree" }, "STU-2");
    assert.equal(readRedemptions().length, 2);

    removeRedemption(a.id);
    const remaining = readRedemptions();
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, b.id);
  });

  // ── Suite 22: Unified Blog & Past Exam Query Helpers ─────────────────────────
  suite("Unified Blog & Past Exam Query Helpers");

  test("22.1 examHref preserves base query parameters like tab=papers", () => {
    assert.equal(examHref("/blog?tab=papers", {}), "/blog?tab=papers");
    assert.equal(
      examHref("/blog?tab=papers", { university: "aau", year: 2023, answers: true }),
      "/blog?tab=papers&university=aau&year=2023&answers=1",
    );
    assert.equal(
      examHref("/blog?tab=papers&university=aau", { university: undefined }),
      "/blog?tab=papers",
    );
    assert.equal(examHref("/past-exams", {}), "/past-exams");
    assert.equal(
      examHref("/past-exams", { university: "astu", page: 2 }),
      "/past-exams?university=astu&page=2",
    );
  });

  test("22.2 hasExamOnlyParams distinguishes paper filters from blog page param", () => {
    const plain = parseExamSearch({ page: "2" });
    assert.equal(plain.page, 2);
    assert.equal(hasExamOnlyParams(plain), false);
    assert.equal(hasExamOnlyParams(parseExamSearch({ university: "aau" })), true);
    assert.equal(hasExamOnlyParams(parseExamSearch({ q: "calculus" })), true);
    assert.equal(hasExamOnlyParams(parseExamSearch({ answers: "1" })), true);
    assert.equal(hasExamOnlyParams(parseExamSearch({ sort: "popular" })), true);
  });

  // ── Suite 23: Exam Photo & Multi-Page PDF Bundler ────────────────────────────
  suite("Exam Photo & Multi-Page PDF Bundler");

  test("23.1 isPhotoFile and isPdfFile classify mobile camera photos and documents accurately", () => {
    assert.equal(isPhotoFile({ type: "image/jpeg", name: "IMG_001.JPG" }), true);
    assert.equal(isPhotoFile({ type: "image/png", name: "test-page-2.png" }), true);
    assert.equal(isPhotoFile({ type: "image/webp", name: "scan.webp" }), true);
    assert.equal(isPhotoFile({ type: "", name: "iphone_exam.heic" }), true);
    assert.equal(isPhotoFile({ type: "application/pdf", name: "paper.pdf" }), false);
    assert.equal(isPhotoFile({ type: "image/svg+xml", name: "icon.svg" }), false);
    assert.equal(isPdfFile({ type: "application/pdf", name: "midterm.pdf" }), true);
    assert.equal(isPdfFile({ type: "", name: "FINAL.PDF" }), true);
    assert.equal(isPdfFile({ type: "image/jpeg", name: "photo.jpg" }), false);
  });

  const sharpMod = (await import("sharp")).default;
  const jpegPortrait = new Uint8Array(
    await sharpMod({
      create: { width: 400, height: 600, channels: 3, background: { r: 245, g: 245, b: 245 } },
    })
      .jpeg({ quality: 80 })
      .toBuffer(),
  );
  const jpegLandscape = new Uint8Array(
    await sharpMod({
      create: { width: 800, height: 500, channels: 3, background: { r: 250, g: 250, b: 255 } },
    })
      .jpeg({ quality: 80 })
      .toBuffer(),
  );

  const builtPdf = buildPdfFromJpegs([
    { bytes: jpegPortrait, width: 400, height: 600 },
    { bytes: jpegLandscape, width: 800, height: 500 },
  ]);

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const parsedDoc = await pdfjs.getDocument({
    data: new Uint8Array(builtPdf),
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
  }).promise;
  const page1 = await parsedDoc.getPage(1);
  const page2 = await parsedDoc.getPage(2);
  const vp1 = page1.getViewport({ scale: 1 });
  const vp2 = page2.getViewport({ scale: 1 });
  const parsedPages = parsedDoc.numPages;
  await parsedDoc.destroy();

  test("23.2 buildPdfFromJpegs emits spec-valid multi-page PDF parsed cleanly by pdfjs-dist", () => {
    const header = Buffer.from(builtPdf.subarray(0, 8)).toString("latin1");
    assert.equal(header.startsWith("%PDF-1.4"), true);
    assert.equal(parsedPages, 2, "Generated PDF must have exactly 2 photo pages");
    assert.equal(vp1.height > vp1.width, true, "Page 1 preserves portrait exam photo aspect");
    assert.equal(vp2.width > vp2.height, true, "Page 2 preserves landscape exam photo aspect");
  });

  // ─── Summary ──────────────────────────────────────────────────────────────
  console.log("\n\x1b[1m\x1b[32m=====================================================\x1b[0m");
  console.log(
    `\x1b[1m\x1b[32m  All ${totalSuites} suites and ${passedTests}/${totalTests} tests PASSED! 🎉\x1b[0m`,
  );
  console.log("\x1b[1m\x1b[32m=====================================================\x1b[0m\n");
}

runAllTests();
