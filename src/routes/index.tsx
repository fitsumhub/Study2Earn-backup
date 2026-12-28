import { useLiveRates } from "@/hooks/use-live-rates";
import { RULES } from "@/lib/business-rules";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Atom,
  Award,
  BadgeCheck,
  Binary,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Coins,
  Cpu,
  Dna,
  Filter,
  Flame,
  GraduationCap,
  Landmark,
  Layers,
  Lightbulb,
  Medal,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";

import { SiteHeader, SiteFooter, BookCover } from "@/components/site-chrome";
import { SponsorAd } from "@/components/sponsor-ad";
import { Badge } from "@/components/ui/badge";
import { BankLogo } from "@/components/bank-logo";
import { BankPartnerShowcase } from "@/components/bank-partner-showcase";
import { UsdtLogo } from "@/components/usdt-logo";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { InsigniaCarousel } from "@/components/frames/InsigniaCarousel";
import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { ethiopianBanks, getBankById } from "@/lib/ethiopian-banks";
import { getEthiopianYear } from "@/lib/ethiopian-calendar";
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { useSiteContent } from "@/hooks/use-site-content";
import { getBookIdByShort } from "@/lib/book-lookup";
import { subjects } from "@/lib/mock-data";
import { getPlatformStats } from "@/lib/platform-stats";
import { ETHIOPIAN_EXAM_UNIVERSITIES } from "@/lib/curriculum-question-engine";
import type { FaqEntry } from "@/lib/site-content-store";
import { HeroStage } from "@/components/home/HeroStage";
import { EarningsSimulatorCard } from "@/components/home/EarningsSimulatorCard";
import { UniversityTrustStats } from "@/components/home/UniversityTrustStats";
import { unwrap } from "@/lib/api/client";
import { getHeroCardFn } from "@/lib/api/cms.functions";
import { examAccessFn } from "@/lib/api/money.functions";
import { DEFAULT_HERO } from "@/lib/platform/hero-card";
import { cn } from "@/lib/utils";
import { buildSeoHead, buildFaqPageSchema, JsonLd } from "@/lib/seo-metadata";

export const Route = createFileRoute("/")({
  head: () =>
    buildSeoHead({
      path: "/",
      title: "Study2Earn — Master your exams. Earn your future.",
      description:
        "Gamified Exit Exam prep platform built for Ethiopian freshman university students. Access the full MoE curriculum, take mock exams, practice with AI study sets, and withdraw earnings to Ethiopian banks or Binance USDT.",
    }),
  loader: async () => {
    const [heroResult, accessResult] = await Promise.allSettled([
      unwrap(getHeroCardFn()),
      unwrap(examAccessFn()),
    ]);
    return {
      heroCard: heroResult.status === "fulfilled" ? heroResult.value : DEFAULT_HERO,
      liveExamKeys:
        accessResult.status === "fulfilled" && accessResult.value.state === "ok"
          ? accessResult.value.live
          : [],
    };
  },
  component: HomePage,
});

// Select prominent Ethiopian banks to showcase in the trust & payout section
const FEATURED_BANKS = ethiopianBanks.slice(0, 8);

// Academic Stream classification for MoE curriculum books
const TRACK_MAPPING: Record<string, "natural" | "social" | "common"> = {
  Physics: "natural",
  Chemistry: "natural",
  Maths: "natural",
  Biology: "natural",
  English: "common",
  "English II": "common",
  Logic: "common",
  Fitness: "common",
  Psych: "social",
  Civics: "common",
  Geo: "social",
  Anthro: "social",
};

// Interactive Exit Exam sample questions from the MoE blueprint
const EXIT_EXAM_CHALLENGE_QUESTIONS = [
  {
    course: "General Physics (Phys 1011)",
    track: "Natural Science Track",
    topic: "Work, Energy & Momentum",
    question:
      "Under the Work-Energy Theorem for variable forces in a conservative field, what does the net external work done on a particle strictly equal?",
    options: [
      { id: "A", text: "The change in potential energy only (ΔU)" },
      { id: "B", text: "The net change in kinetic energy (W_net = ΔK)" },
      { id: "C", text: "The total instantaneous mechanical power squared" },
      { id: "D", text: "Zero under all dynamic acceleration states" },
    ],
    correctId: "B",
    rationale:
      "By integrating Newton's second law over displacement: W_net = ∫ F·dr = m ∫ v·dv = ½mv₂² - ½mv₁² = ΔK. This fundamental theorem is tested annually in the Ethiopian Exit Exam.",
    moeReference: "MoE Physics 1011 Syllabus — Unit 4 (Work & Energy)",
  },
  {
    course: "Logic & Critical Thinking",
    track: "Common Course",
    topic: "Informal Fallacies & Argumentation",
    question:
      "A speaker argues: 'We must reject the dean's curriculum reform proposal because he had personal disputes with staff 10 years ago.' Which logical fallacy is committed?",
    options: [
      { id: "A", text: "Ad Hominem (Abusive / Personal Attack)" },
      { id: "B", text: "Straw Man Fallacy" },
      { id: "C", text: "Begging the Question (Petitio Principii)" },
      { id: "D", text: "False Dilemma (Either-Or Fallacy)" },
    ],
    correctId: "A",
    rationale:
      "The speaker attacks the proponent's background instead of evaluating the substance, premises, and evidence of the curriculum reform proposal.",
    moeReference: "MoE Logic & Critical Thinking Module — Unit 3 (Fallacies of Relevance)",
  },
  {
    course: "Freshman Mathematics",
    track: "Natural & Social Sciences",
    topic: "Calculus — Trigonometric Limits",
    question: "What is the evaluated limit of (sin 3x) / x as x approaches 0?",
    options: [
      { id: "A", text: "0" },
      { id: "B", text: "1" },
      { id: "C", text: "3" },
      { id: "D", text: "Undefined / Does not exist" },
    ],
    correctId: "C",
    rationale:
      "Since lim_{u→0} (sin u)/u = 1, we rewrite (sin 3x)/x = 3 * (sin 3x)/(3x). As x→0, 3x→0, giving 3 * 1 = 3.",
    moeReference: "MoE Mathematics Freshman Blueprint — Unit 2 (Limits & Continuity)",
  },
];

/** Editorial Study-to-Cash Financial Card with Transparent Payout Mechanics */
function StudyEarningsCard({
  xp,
  currency = "etb",
  value,
}: {
  xp: number;
  currency?: "etb" | "usdt";
  value: number;
}) {
  const rates = useLiveRates();
  const hoursStudied = (xp / 100).toFixed(1);
  const examsPassed = Math.round(xp / 180);

  return (
    <div className="relative flex flex-col p-5 sm:p-5.5 rounded-2xl bg-[#0b1220] text-white border border-slate-700/60 shadow-xl">
      {/* Top Ledger Strip */}
      <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full size-2 bg-emerald-500" />
          </span>
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
            {currency === "etb" ? "Birr payouts after admin review" : "Binance USDT payouts"}
          </span>
        </div>
        <span className="text-[11px] font-mono text-brand-gold font-bold bg-amber-500/10 px-2.5 py-0.5 rounded-md border border-amber-500/25">
          {currency === "etb"
            ? `${rates.rate} XP = 1.00 ETB`
            : `${rates.usdtXp.toLocaleString()} XP ≈ 1.00 USDT`}
        </span>
      </div>

      {/* Main Study Equivalence Metrics */}
      <div className="grid grid-cols-2 gap-3 my-4">
        <div className="rounded-xl bg-[#141d30] p-3 sm:p-3.5 border border-slate-700/50">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              MoE Study Time
            </p>
            <Clock className="size-3 text-emerald-400" />
          </div>
          <p className="text-xl sm:text-2xl font-serif font-bold text-white mt-1 tabular-nums">
            ~{hoursStudied}{" "}
            <span className="text-xs font-sans text-slate-400 font-normal">hours</span>
          </p>
          <p className="text-[10px] text-emerald-400 mt-1.5 flex items-center gap-1 font-medium">
            <CheckCircle2 className="size-3 shrink-0" /> Verified Reading
          </p>
        </div>
        <div className="rounded-xl bg-[#141d30] p-3 sm:p-3.5 border border-slate-700/50">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              Mocks Passed
            </p>
            <Award className="size-3 text-brand-gold" />
          </div>
          <p className="text-xl sm:text-2xl font-serif font-bold text-white mt-1 tabular-nums">
            {examsPassed}{" "}
            <span className="text-xs font-sans text-slate-400 font-normal">tests</span>
          </p>
          <p className="text-[10px] text-brand-gold mt-1.5 flex items-center gap-1 font-medium">
            <Award className="size-3 shrink-0" /> {RULES.examPassPercent}%+ Pass Score
          </p>
        </div>
      </div>

      {/* Cash Payout Summary */}
      <div className="rounded-xl bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent p-4 border border-amber-500/30 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            {currency === "etb" ? "Bank withdrawal" : "USDT withdrawal"}
          </p>
          <p className="font-serif text-2xl sm:text-3xl font-extrabold text-white tabular-nums leading-tight mt-0.5">
            {currency === "etb" ? value.toLocaleString() : value.toFixed(2)}{" "}
            <span className="text-sm font-sans font-bold text-brand-gold">
              {currency === "etb" ? "ETB" : "USDT"}
            </span>
          </p>
        </div>
        <div className="text-right flex flex-col items-end gap-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-400/25">
            <CheckCircle2 className="size-3" /> 0% Fee
          </span>
          <p className="text-[10px] text-slate-400 font-medium">
            {currency === "etb" ? "3–5 business days" : "Zero Gas Transfer"}
          </p>
        </div>
      </div>

      {/* Destination Bank Note */}
      <div className="mt-3.5 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5 font-medium">
          {currency === "etb" ? (
            <>
              <Landmark className="size-3.5 text-brand-gold" /> CBE · Awash · Telebirr · Dashen ·
              BoA
            </>
          ) : (
            <>
              <Coins className="size-3.5 text-brand-gold" /> Binance Pay (Tether USD)
            </>
          )}
        </span>
        <span className="font-mono text-emerald-400 text-[10px] font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
          {currency === "etb" ? `Min: ${rates.minEtb} ETB` : `Min: ${rates.minUsdt} USDT`}
        </span>
      </div>
    </div>
  );
}

/** Interactive Mini Exit Exam Question Practice Challenge */
function ExitExamQuickChallenge() {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<number, string>>({});

  const currentQ = EXIT_EXAM_CHALLENGE_QUESTIONS[currentQuestionIndex];
  const selectedOption = selectedOptions[currentQuestionIndex] ?? null;
  const hasSubmitted = selectedOption !== null;
  const isCorrect = selectedOption === currentQ.correctId;

  const totalQuestions = EXIT_EXAM_CHALLENGE_QUESTIONS.length;
  const answeredCount = Object.keys(selectedOptions).length;

  const handleSelect = (optionId: string) => {
    if (hasSubmitted) return;
    setSelectedOptions((prev) => ({ ...prev, [currentQuestionIndex]: optionId }));
  };

  const handleNext = () => {
    setCurrentQuestionIndex((prev) => (prev + 1) % totalQuestions);
  };

  const handleReset = () => {
    setSelectedOptions({});
    setCurrentQuestionIndex(0);
  };

  return (
    <div className="relative w-full max-w-3xl lg:max-w-4xl overflow-hidden rounded-3xl bg-white/95 dark:bg-[#18233B] backdrop-blur-xl border border-sky-200/90 dark:border-white/[0.08] shadow-[0_24px_60px_-15px_rgba(14,116,204,0.2)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] text-left mt-10 transition-colors">
      {/* Top luminous gradient bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 via-blue-500 to-cyan-400" />

      <div className="p-5 sm:p-7">
        {/* Challenge Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-sky-100 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 dark:bg-sky-500/15 border border-sky-200/90 dark:border-sky-500/30 px-3 py-1 text-[11px] font-mono font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              Interactive Exit Exam Challenge
            </span>

            {/* Interactive Q1/Q2/Q3 switcher pills */}
            <div className="inline-flex items-center gap-1 rounded-full bg-slate-100/90 dark:bg-slate-800/90 p-1 border border-slate-200/80 dark:border-slate-700/80">
              {EXIT_EXAM_CHALLENGE_QUESTIONS.map((q, idx) => {
                const isActive = idx === currentQuestionIndex;
                const ans = selectedOptions[idx];
                const solvedCorrect = ans !== undefined && ans === q.correctId;
                const solvedWrong = ans !== undefined && ans !== q.correctId;
                return (
                  <button
                    key={q.course}
                    type="button"
                    onClick={() => setCurrentQuestionIndex(idx)}
                    aria-label={`Jump to Question ${idx + 1}: ${q.course}`}
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold transition-all",
                      isActive
                        ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs"
                        : solvedCorrect
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : solvedWrong
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
                            : "text-slate-600 hover:text-sky-700 dark:text-slate-300 dark:hover:text-sky-300",
                    )}
                  >
                    Q{idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-2.5 py-0.5 rounded-full">
              {currentQ.course}
            </span>
            <span className="rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold px-2.5 py-0.5 border border-amber-200/80 dark:border-amber-500/30">
              {currentQ.track}
            </span>
          </div>
        </div>

        {/* Question Prompt */}
        <div className="py-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
              <Sparkles className="size-3.5" />
              Topic: {currentQ.topic}
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Question {currentQuestionIndex + 1} of {totalQuestions}
            </span>
          </div>
          <p className="font-serif text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
            &ldquo;{currentQ.question}&rdquo;
          </p>
        </div>

        {/* Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-1">
          {currentQ.options.map((opt) => {
            const isSelected = selectedOption === opt.id;
            const isTargetCorrect = opt.id === currentQ.correctId;
            let btnStyle =
              "bg-sky-50/55 border-sky-200/90 text-slate-800 hover:bg-sky-100/75 hover:border-sky-400 hover:-translate-y-0.5 hover:shadow-md dark:bg-[#111A2E] dark:border-white/[0.08] dark:text-slate-100 dark:hover:bg-[#1e2c4a] dark:hover:border-sky-500/60 cursor-pointer";

            if (hasSubmitted) {
              if (isTargetCorrect) {
                btnStyle =
                  "bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold shadow-sm dark:bg-emerald-500/15 dark:border-emerald-400 dark:text-emerald-100";
              } else if (isSelected && !isTargetCorrect) {
                btnStyle =
                  "bg-rose-50 border-rose-400 text-rose-950 dark:bg-rose-500/15 dark:border-rose-400 dark:text-rose-100";
              } else {
                btnStyle =
                  "bg-slate-50/75 border-slate-200/70 text-slate-400 opacity-75 dark:bg-[#111A2E]/60 dark:border-white/[0.08] dark:text-slate-400";
              }
            }

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelect(opt.id)}
                disabled={hasSubmitted}
                className={cn(
                  "group flex items-start gap-3 rounded-xl border p-3.5 sm:p-4 text-left text-xs sm:text-[13px] transition-all relative shadow-xs",
                  btnStyle,
                )}
              >
                <span
                  className={cn(
                    "size-6 rounded-lg grid place-items-center text-[11px] font-bold shrink-0 font-mono transition-colors",
                    hasSubmitted && isTargetCorrect
                      ? "bg-emerald-600 text-white"
                      : hasSubmitted && isSelected
                        ? "bg-rose-600 text-white"
                        : "bg-white border border-sky-200 text-sky-700 group-hover:bg-sky-600 group-hover:text-white group-hover:border-sky-600 dark:bg-slate-800 dark:border-slate-600 dark:text-sky-300 dark:group-hover:bg-sky-500 dark:group-hover:text-white",
                  )}
                >
                  {hasSubmitted && isTargetCorrect ? (
                    <Check className="size-3.5" />
                  ) : hasSubmitted && isSelected ? (
                    <X className="size-3.5" />
                  ) : (
                    opt.id
                  )}
                </span>
                <span className="leading-snug pt-0.5 flex-1">{opt.text}</span>
              </button>
            );
          })}
        </div>

        {/* Hint bar before answering OR Feedback & Rationale after submitting */}
        {!hasSubmitted ? (
          <div className="mt-4 pt-3.5 border-t border-sky-100 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="size-3.5 text-amber-500 dark:text-sky-400" />
              Pick an answer to see the explanation
            </span>
            <Link
              to="/exams"
              className="inline-flex items-center gap-1 font-bold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 hover:underline"
            >
              <span>Open Full Mock Exams</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-sky-50/85 dark:bg-[#111A2E] border border-sky-200/80 dark:border-white/[0.08] p-4 space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 text-xs font-bold",
                  isCorrect
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-700 dark:text-rose-400",
                )}
              >
                {isCorrect ? (
                  <>
                    <CheckCircle2 className="size-4" /> Correct Answer! Well done!
                  </>
                ) : (
                  <>
                    <X className="size-4" /> Incorrect. Correct answer is{" "}
                    <span className="font-mono underline">{currentQ.correctId}</span> — review the
                    explanation:
                  </>
                )}
              </span>
            </div>

            <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
              {currentQ.rationale}
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-sky-200/80 dark:border-slate-700 px-2.5 py-1 text-[10px] text-sky-700 dark:text-sky-300 font-mono">
              <BookOpen className="size-3 shrink-0" />
              <span>{currentQ.moeReference}</span>
            </div>

            <div className="pt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-sky-200/70 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-800 border border-sky-200 dark:border-slate-700 px-3 py-1.5 text-xs text-sky-700 dark:text-sky-300 font-bold hover:bg-sky-50 dark:hover:bg-slate-700 transition"
                >
                  <ArrowRight className="size-3.5" />
                  <span>Try Next Question</span>
                </button>
                {answeredCount === totalQuestions && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  >
                    <RotateCcw className="size-3" /> Reset ({answeredCount}/{totalQuestions})
                  </button>
                )}
              </div>
              <Link
                to="/exams"
                className="inline-flex items-center gap-1.5 text-xs text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 px-4 py-1.5 rounded-lg font-bold shadow-md shadow-sky-500/20 transition-all"
              >
                <span>Take Full 50-Q Timed Mock Exam</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function HomePage() {
  const rates = useLiveRates();
  const { loggedIn } = useAuth();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const showLoggedIn = mounted && loggedIn;
  const { heroCard, liveExamKeys } = Route.useLoaderData();
  const stats = getPlatformStats(liveExamKeys);
  const { books } = useLibraryProgress();
  const { content } = useSiteContent();
  const {
    hero,
    trustStrip,
    cohorts,
    faqs,
    faqSection,
    payoutStat,
    howItWorks,
    exitExam,
    testimonials,
    finalCta,
  } = content;

  // Currency & slider state in the bank section
  const [calcCurrency, setCalcCurrency] = useState<"etb" | "usdt">("etb");
  const [pickedXp, setCalcXp] = useState<number | null>(null);
  const calcXp = pickedXp ?? (calcCurrency === "etb" ? rates.toXp(200) : rates.usdtXp * 5);
  const calculatedEtb = rates.toEtb(calcXp);
  const calculatedUsdt = rates.toUsdt(calcXp);
  const calculatedValue = calcCurrency === "etb" ? calculatedEtb : calculatedUsdt;

  // Track filter state in the Freshman Curriculum Library section
  const [selectedTrack, setSelectedTrack] = useState<string>("all");

  // Dynamic filter for subjects
  const filteredSubjects = subjects.filter((b) => {
    if (selectedTrack === "all") return true;
    return TRACK_MAPPING[b.short] === selectedTrack;
  });

  // Interactive Flashcard flip state for AI Study Hub spotlight
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  const liveCourseIds = new Set(liveExamKeys.map((key) => key.split(":")[0]));

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col selection:bg-brand-gold/30">
      <JsonLd data={buildFaqPageSchema(faqs)} />
      <SiteHeader />

      {/* ─── Hero Section ────────────────────────────────────────────── */}
      <header className="relative overflow-hidden bg-gradient-to-b from-white/85 via-sky-50/75 to-blue-100/50 dark:from-[#111A2E] dark:via-[#111A2E] dark:to-[#0B1120] text-slate-900 dark:text-white pt-10 pb-14 md:pt-14 md:pb-20 xl:pt-16 xl:pb-24 border-b border-sky-200/70 dark:border-white/[0.08]">
        <div
          className="pointer-events-none absolute inset-0 opacity-85 dark:opacity-45"
          style={{ backgroundImage: "var(--s2e-pattern)" }}
          aria-hidden="true"
        />
        {/* Decorative background glows */}
        <div className="pointer-events-none absolute -top-32 -right-32 size-[520px] xl:size-[620px] rounded-full bg-gradient-to-br from-sky-300/25 to-blue-400/15 dark:from-sky-500/5 dark:to-blue-600/5 blur-3xl" />
        <div className="pointer-events-none absolute top-1/3 -left-32 size-[440px] xl:size-[520px] rounded-full bg-sky-400/15 dark:bg-sky-400/[0.07] blur-3xl" />
        <div className="pointer-events-none absolute bottom-10 right-1/4 size-[360px] rounded-full bg-emerald-400/10 dark:bg-emerald-400/5 blur-3xl" />

        <div className="relative mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 sm:px-6 lg:px-8 lg:grid lg:grid-cols-12 lg:gap-8 xl:gap-12 2xl:gap-16 lg:items-center">
          {/* Left Column: Value Prop & Conversion Engine */}
          <div className="min-w-0 lg:col-span-7 section-enter">
            {/* High-impact status pill */}
            <div className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border border-sky-200/90 dark:border-sky-500/30 bg-white/95 dark:bg-slate-900/80 p-1 pr-4 backdrop-blur-md shadow-xs">
              <span className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-xs">
                <span className="relative inline-flex size-2 rounded-full bg-emerald-300" />
                {hero.eyebrow}
              </span>
              {hero.eyebrowFlash && (
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>{hero.eyebrowFlash}</span>
                </span>
              )}
            </div>

            {/* Striking Typographic Scale Headline */}
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[46px] xl:text-[58px] 2xl:text-[66px] font-black leading-[1.08] tracking-tight text-slate-900 dark:text-white">
              {hero.headline}{" "}
              <span className="block mt-1 sm:mt-2 bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200 bg-clip-text text-transparent italic">
                {hero.headlineAccent}
              </span>
            </h1>

            {/* Amharic Motto & Verification Tag */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-900 dark:border-amber-400/25 dark:text-amber-200 shadow-2xs">
                <span className="text-amber-600 dark:text-amber-300">🇪🇹</span>
                <span>{hero.amharic}</span>
              </span>
              {hero.amharicCaption && (
                <span className="text-xs font-medium text-slate-500">{hero.amharicCaption}</span>
              )}
            </div>

            {/* Description */}
            <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600 max-w-xl xl:max-w-2xl font-normal">
              {hero.description}
            </p>

            {/* Conversion-Optimized CTA Buttons */}
            <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 xl:gap-2.5 2xl:gap-4">
              {showLoggedIn ? (
                <Link
                  to="/dashboard"
                  className="group relative inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3.5 xl:px-5.5 2xl:px-8 2xl:py-4 text-sm xl:text-[14.5px] 2xl:text-base font-bold text-white shadow-lg shadow-sky-500/25 hover:from-sky-600 hover:to-blue-700 hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="size-4 text-white transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              ) : (
                <Link
                  to="/register"
                  search={{ ref: undefined, redirect: undefined }}
                  className="group relative inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3.5 xl:px-5.5 2xl:px-8 2xl:py-4 text-sm xl:text-[14.5px] 2xl:text-base font-bold text-white shadow-lg shadow-sky-500/25 hover:from-sky-600 hover:to-blue-700 hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
                >
                  <span>{hero.primaryCta}</span>
                  <ArrowRight className="size-4 text-white transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              )}

              <Link
                to="/library"
                className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-sky-200 bg-white px-5 py-3.5 xl:px-4.5 2xl:px-6 2xl:py-4 text-sm xl:text-[14.5px] 2xl:text-base font-bold text-sky-900 shadow-xs hover:border-sky-300 hover:bg-sky-50 hover:-translate-y-0.5 transition-all duration-200 dark:border-white/[0.08] dark:bg-[#18233B] dark:text-sky-200 dark:hover:border-sky-400/40 dark:hover:bg-[#1e2c4a]"
              >
                <BookOpen className="size-4.5 text-sky-600 dark:text-sky-400 transition-transform duration-200 group-hover:scale-105" />
                <span>{hero.secondaryCta}</span>
              </Link>

              <Link
                to="/ai-study"
                className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-amber-300/80 bg-amber-50/70 px-4 py-3.5 xl:px-3.5 2xl:px-5 2xl:py-4 text-sm 2xl:text-[15px] font-bold text-amber-950 shadow-xs hover:bg-amber-100/80 hover:-translate-y-0.5 transition-all duration-200 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25"
              >
                <Sparkles className="size-4 text-amber-600 dark:text-sky-300" />
                <span>{hero.tertiaryCta}</span>
                {hero.tertiaryBadge && (
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-sky-400/20 dark:text-sky-200">
                    {hero.tertiaryBadge}
                  </span>
                )}
              </Link>
            </div>

            {/* High-Value Trust Metric Pills Directly Under Primary CTAs */}
            <div className="mt-6 flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs text-slate-600">
              {[
                { Icon: Landmark, color: "text-amber-600", label: trustStrip[0] },
                { Icon: BadgeCheck, color: "text-blue-600", label: trustStrip[1] },
                { Icon: ShieldCheck, color: "text-emerald-600", label: trustStrip[2] },
              ]
                .filter((item) => item.label.trim().length > 0)
                .map(({ Icon, color, label }, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3 py-1 font-semibold text-slate-800 shadow-2xs dark:border-white/[0.08] dark:bg-[#18233B] dark:text-slate-200"
                  >
                    <Icon className={cn("size-3.5 shrink-0", color)} />
                    <span>{label}</span>
                  </span>
                ))}
            </div>

            {/* Quick Course Jump Pills */}
            <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-white/[0.08]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 mb-2.5 flex items-center gap-1.5">
                <Zap className="size-3 text-amber-500 dark:text-sky-400" />
                <span>Popular High-Yield Exit Exam Courses:</span>
              </p>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {[
                  {
                    label: "General Physics (Phys 1011)",
                    to: "/exams/general-physics",
                    courseId: "general-physics",
                    icon: Atom,
                    color: "text-amber-500",
                    bg: "bg-amber-500/10",
                  },
                  {
                    label: "Freshman Mathematics",
                    to: "/exams/math-natural",
                    courseId: "math-natural",
                    icon: Binary,
                    color: "text-blue-500",
                    bg: "bg-blue-500/10",
                  },
                  {
                    label: "General Biology",
                    to: "/exams/general-biology",
                    courseId: "general-biology",
                    icon: Dna,
                    color: "text-emerald-500",
                    bg: "bg-emerald-500/10",
                  },
                  {
                    label: "Critical Thinking",
                    to: "/library/read/bk-logic",
                    courseId: null,
                    icon: Lightbulb,
                    color: "text-purple-500",
                    bg: "bg-purple-500/10",
                  },
                  {
                    label: "Civics & Ethics",
                    to: "/exams/moral-citizenship",
                    courseId: "moral-citizenship",
                    icon: Scale,
                    color: "text-rose-500",
                    bg: "bg-rose-500/10",
                  },
                  {
                    label: "Emerging Technologies",
                    to: "/exams/emerging-tech",
                    courseId: "emerging-tech",
                    icon: Cpu,
                    color: "text-cyan-500",
                    bg: "bg-cyan-500/10",
                  },
                ]
                  .filter((c) => c.courseId === null || liveCourseIds.has(c.courseId))
                  .map((c) => {
                    const IconComponent = c.icon;
                    return (
                      <Link
                        key={c.label}
                        to={c.to}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-brand-navy hover:text-brand-navy hover:shadow-xs hover:-translate-y-0.5 transition-all duration-150 group/pill dark:border-white/[0.08] dark:bg-[#18233B] dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:text-sky-300"
                      >
                        <span
                          className={cn(
                            "size-4 rounded-md grid place-items-center transition-colors group-hover/pill:scale-110",
                            c.bg,
                          )}
                        >
                          <IconComponent className={cn("size-3", c.color)} />
                        </span>
                        <span>{c.label}</span>
                      </Link>
                    );
                  })}
              </div>
            </div>
          </div>

          {/* Right Column: Deeply Integrated 3D Product Showcase Card */}
          <div className="mt-10 min-w-0 lg:mt-0 lg:col-span-5 relative section-enter delay-150">
            <div className="relative mx-auto max-w-md sm:max-w-lg lg:max-w-none">
              {heroCard.background ? (
                <>
                  {/* Multi-layered ambient illumination halo */}
                  <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-brand-gold/20 via-emerald-500/10 to-blue-600/10 blur-3xl opacity-70 dark:opacity-35" />

                  {/* Main Product Showcase Card */}
                  <div className="group relative overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/10 border border-slate-200/80 transition-all duration-500 hover:shadow-[0_25px_60px_-12px_rgba(15,23,42,0.22)] dark:bg-[#18233B] dark:border-white/[0.08] dark:ring-white/[0.08]">
                    {/* Ethiopian Flag Tricolor Micro-Ribbon on Top */}
                    <div className="relative z-30 h-1.5 w-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500" />

                    <HeroStage hero={heroCard} />
                  </div>
                </>
              ) : (
                <HeroStage hero={heroCard} />
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ─── UNIVERSITY BAR & 3D ANIMATED STATS ──────────────────────── */}
      <UniversityTrustStats
        showCohorts={cohorts.enabled && cohorts.items.length > 0}
        cohortTitle={cohorts.title}
        cohortItems={cohorts.items}
        stats={[
          {
            icon: BookOpen,
            label: "Available Textbooks",
            value: rates.text(String(stats.bookCount)),
            badge: `${getEthiopianYear()} E.C. exit exam`,
            badgeColor:
              "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30",
            sub: rates.text("Based on the MoE curriculum"),
            iconBg:
              "bg-gradient-to-br from-sky-500 via-blue-600 to-slate-900 shadow-lg shadow-blue-600/25",
            borderAccent: "hover:border-sky-400/80 dark:hover:border-sky-400/60",
            topBar: "from-sky-500 via-blue-600 to-cyan-400",
            glowRgba: "rgba(14, 165, 233, 0.2)",
            dotColor: "bg-sky-500",
            ringColor: "bg-sky-400",
          },
          {
            icon: ClipboardList,
            label: "Live Chapter Exams",
            value: rates.text(String(stats.chapterExamCount)),
            badge: "Published & Graded",
            badgeColor:
              "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30",
            sub: rates.text("Open to take right now"),
            iconBg:
              "bg-gradient-to-br from-amber-400 via-amber-500 to-orange-600 shadow-lg shadow-amber-500/30",
            borderAccent: "hover:border-amber-400/80 dark:hover:border-amber-400/60",
            topBar: "from-amber-400 via-orange-500 to-yellow-400",
            glowRgba: "rgba(245, 158, 11, 0.22)",
            dotColor: "bg-amber-500",
            ringColor: "bg-amber-400",
          },
          {
            icon: GraduationCap,
            label: "Open Courses",
            value: rates.text(String(stats.courseCount)),
            badge: "Natural & Social Tracks",
            badgeColor:
              "bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30",
            sub: rates.text("Courses with live exams"),
            iconBg:
              "bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 shadow-lg shadow-emerald-600/25",
            borderAccent: "hover:border-emerald-400/80 dark:hover:border-emerald-400/60",
            topBar: "from-emerald-500 via-teal-500 to-green-400",
            glowRgba: "rgba(16, 185, 129, 0.2)",
            dotColor: "bg-emerald-500",
            ringColor: "bg-emerald-400",
          },
          {
            icon: Coins,
            label: payoutStat.label,
            value: rates.text(payoutStat.value),
            badge: payoutStat.badge,
            badgeColor:
              "bg-purple-50 text-purple-800 border-purple-200/80 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-400/30",
            sub: rates.text(payoutStat.sub),
            iconBg:
              "bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700 shadow-lg shadow-purple-600/25",
            borderAccent: "hover:border-purple-400/80 dark:hover:border-purple-400/60",
            topBar: "from-violet-500 via-purple-600 to-indigo-400",
            glowRgba: "rgba(139, 92, 246, 0.22)",
            dotColor: "bg-purple-500",
            ringColor: "bg-violet-400",
          },
        ]}
      />

      {/* ─── OFFICIAL ETHIOPIAN BANK & CRYPTO PAYOUT SHOWCASE ────────── */}
      <section className="mx-auto w-full max-w-7xl 2xl:max-w-[1440px] overflow-x-hidden px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-gradient-to-br from-white via-slate-50 to-amber-50/20 dark:from-[#111A2E] dark:via-[#111A2E] dark:to-[#111A2E] p-5 sm:p-8 lg:p-9 xl:p-12 shadow-xl shadow-slate-200/40 dark:shadow-2xl relative overflow-hidden">
          {/* Subtle background glow */}
          <div className="pointer-events-none absolute -right-20 -bottom-20 size-72 rounded-full bg-brand-gold/10 dark:bg-amber-500/5 blur-3xl" />

          <div className="relative z-10 lg:grid lg:grid-cols-12 lg:gap-8 xl:gap-12 lg:items-center">
            {/* Left Column: Bank Explainer */}
            <div className="min-w-0 lg:col-span-6 xl:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-100/80 dark:bg-amber-500/15 px-3.5 py-1 text-xs font-bold text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 shadow-2xs">
                <Landmark className="size-3.5 text-brand-gold dark:text-amber-400" />
                Real Financial Rewards
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-brand-navy dark:text-white leading-tight">
                Direct Cash Payouts to Any Ethiopian Bank, Telebirr or Binance USDT
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Study2Earn is the first education platform in Ethiopia that pays you real Birr for
                studying. Convert verified reading minutes and mock exam high scores into cash. We
                deposit directly to your bank account or Binance crypto wallet with zero transaction
                fees.
              </p>

              {/* Bank logos showcase tiles */}
              <BankPartnerShowcase banks={FEATURED_BANKS} />

              {/* Guarantees */}
              <div className="pt-3 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> 0%
                  Transaction Fees
                </span>
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> Minimum{" "}
                  {rates.minEtb} ETB (or {rates.minUsdt} USDT) Payout
                </span>
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> CBE,
                  Awash, Dashen & Telebirr
                </span>
              </div>
            </div>

            {/* Right Column: Interactive Conversion Calculator & Study Earnings Card */}
            <div className="mt-8 min-w-0 lg:mt-0 lg:col-span-6 xl:col-span-5">
              <EarningsSimulatorCard
                currency={calcCurrency}
                onCurrencyChange={(next) => {
                  setCalcCurrency(next);
                  setCalcXp(null);
                }}
                xp={calcXp}
                onXpChange={setCalcXp}
                calculatedEtb={calculatedEtb}
                calculatedUsdt={calculatedUsdt}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ─── AI STUDY HUB SPOTLIGHT ──────────────────────────────────── */}
      <section className="mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20">
        <div className="rounded-3xl bg-gradient-to-br from-white via-sky-50/90 to-blue-100/80 dark:from-[#111A2E] dark:via-[#111A2E] dark:to-[#111A2E] p-5 sm:p-8 lg:p-9 xl:p-12 text-slate-900 dark:text-white border border-sky-200/90 dark:border-white/[0.08] relative overflow-hidden shadow-xl">
          {/* Luminous white-blue ambient orbs */}
          <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-sky-300/25 dark:bg-sky-500/[0.07] blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 size-96 rounded-full bg-blue-300/20 dark:bg-blue-500/[0.07] blur-3xl" />

          <div className="relative lg:grid lg:grid-cols-12 lg:gap-8 xl:gap-12 lg:items-center">
            {/* Left Column: AI Study sets info */}
            <div className="min-w-0 lg:col-span-6 xl:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/90 dark:bg-sky-500/15 px-3.5 py-1 text-xs font-bold text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 shadow-2xs">
                <Sparkles className="size-3.5 text-sky-600 dark:text-sky-300" />
                Curriculum-Trained AI Study Sets
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight text-slate-900 dark:text-white">
                Convert Lecture Slides &amp; Course PDFs into High-Yield Flashcards and Practice
                Quizzes
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Upload your freshman course handouts, lecture slides, or past exam documents. Our AI
                Study engine automatically extracts key concepts, generates interactive flashcards,
                multiple-choice quizzes, and exam cheat sheets customized for Ethiopian
                universities.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 xl:gap-3 pt-2">
                {[
                  {
                    icon: Layers,
                    title: "Smart Flashcards",
                    desc: "Interactive concept recall with mastery tracking",
                  },
                  {
                    icon: ClipboardList,
                    title: "AI Quiz Generator",
                    desc: "Exit Exam style MCQs with rationale",
                  },
                  {
                    icon: Zap,
                    title: "Instant Summaries",
                    desc: "High-yield formulas & definitions",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="min-w-0 rounded-xl bg-white/90 dark:bg-[#18233B] border border-sky-200/80 dark:border-white/[0.08] p-3 xl:p-3.5 shadow-2xs transition hover:bg-white dark:hover:bg-[#1e2c4a]"
                  >
                    <item.icon className="size-5 text-sky-600 dark:text-sky-400 mb-2" />
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-3">
                <Link
                  to="/ai-study"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3.5 font-bold text-white hover:from-sky-600 hover:to-blue-700 transition shadow-lg shadow-sky-500/25"
                >
                  <Sparkles className="size-4" />
                  Try AI Study Sets Now
                </Link>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Supports PDF, PPTX, DOCX, TXT &amp; Audio
                </span>
              </div>
            </div>

            {/* Right Column: Real Interactive Flip Card */}
            <div className="mt-8 min-w-0 lg:mt-0 lg:col-span-6 xl:col-span-5 perspective-1000">
              <div
                onClick={() => setIsCardFlipped(!isCardFlipped)}
                className={cn(
                  "relative w-full min-h-[360px] sm:min-h-[350px] lg:min-h-[380px] xl:min-h-[340px] cursor-pointer transition-transform duration-700 preserve-3d select-none",
                  isCardFlipped ? "rotate-y-180" : "",
                )}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    setIsCardFlipped(!isCardFlipped);
                  }
                }}
                aria-label="3D AI Flashcard. Click to flip between question and formula derivation."
              >
                {/* ── Front Face ── */}
                <div className="absolute inset-0 backface-hidden rounded-2xl border border-sky-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#18233B] backdrop-blur-md p-6 shadow-xl flex flex-col justify-between">
                  <div className="flex items-center justify-between pb-3 border-b border-sky-100 dark:border-white/15">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-sky-100 dark:bg-sky-500/25 text-sky-700 dark:text-sky-300 font-mono text-[10px] font-bold px-2 py-0.5 border border-sky-200 dark:border-sky-500/40 shadow-xs">
                        PHYS 1011
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        General Physics — Mechanics
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-white/70 font-mono">
                      Card 1 of 18 · Exit Exam Prep
                    </span>
                  </div>

                  <div className="py-4 space-y-3 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center justify-center gap-1.5">
                      <Sparkles className="size-3" />
                      Exit Exam Concept Prompt
                    </p>
                    <p className="font-serif text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                      &quot;State the Work-Energy Theorem for variable forces and define the exact
                      condition for conservation of mechanical energy.&quot;
                    </p>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 dark:bg-sky-500/20 px-3.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/40">
                      <RotateCcw className="size-3" />
                      <span>Click anywhere to reveal derivation ↻</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-white/75 pt-3 border-t border-sky-100 dark:border-white/10">
                    <span className="flex items-center gap-1">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      Concept Mastery: 85%
                    </span>
                    <span className="text-sky-600 dark:text-sky-400 font-bold">Example card</span>
                  </div>
                </div>

                {/* ── Back Face (Derivation & Formula) ── */}
                <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border border-brand-gold/40 dark:border-sky-400/30 bg-gradient-to-br from-[#1b264e] via-[#151f40] to-[#0e1630] backdrop-blur-md p-6 shadow-2xl flex flex-col justify-between text-left">
                  <div className="flex items-center justify-between pb-2 border-b border-white/15">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-emerald-500/20 text-emerald-400 font-mono text-[10px] font-bold px-2 py-0.5 border border-emerald-500/30">
                        SOLUTION DERIVATION
                      </span>
                      <span className="text-xs font-bold text-brand-gold">Analytical Proof</span>
                    </div>
                    <RotateCcw className="size-3.5 text-brand-gold" />
                  </div>

                  <div className="space-y-2.5 py-2">
                    <p className="text-xs font-mono text-cyan-300 bg-black/40 rounded-lg p-2.5 border border-cyan-500/20">
                      W_net = ∫[r₁→r₂] F·dr = m ∫[v₁→v₂] v·dv = ½mv₂² - ½mv₁² = ΔK
                    </p>
                    <div className="text-[12px] text-white/80 space-y-1">
                      <p>
                        <strong className="text-white">Conservation Condition:</strong> Holds when
                        non-conservative work <code className="text-amber-300">W_nc = 0</code>{" "}
                        (conservative field only), giving{" "}
                        <code className="text-amber-300">ΔK + ΔU = 0 → E₁ = E₂</code>.
                      </p>
                      <p className="text-[11px] text-emerald-400 font-semibold">
                        ✓ High-yield formula from the freshman physics course
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-white/70 pt-2 border-t border-white/10">
                    <span className="text-[10px] text-brand-gold">
                      Click to flip back to question
                    </span>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-white">
                      Press Space / Tap
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── COLLECTIBLE PROFILE FRAMES SHOWCASE ─────────────────────── */}
      <section className="mx-auto w-full min-w-0 max-w-7xl 2xl:max-w-[1440px] overflow-x-hidden px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20">
        <div className="text-center mb-4 sm:mb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-gold/15 px-3 py-1 text-xs font-bold text-amber-900 border border-brand-gold/30 mb-2.5">
            <Trophy className="size-3.5 text-brand-gold" />
            Exclusive Academic Collectibles
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-brand-navy">
            Showcase Your Distinction with Academic Insignias
          </h2>
          <p className="mt-2 text-sm text-slate-500 max-w-xl mx-auto">
            Climb the Ethiopian university leaderboard, earn XP, and unlock prestigious collectible
            insignia frames for your achievements.
          </p>
        </div>

        <InsigniaCarousel />

        <div className="mt-8 text-center">
          <Link
            to="/rewards"
            className="inline-flex items-center gap-2 text-sm font-bold text-brand-navy hover:text-brand-gold underline decoration-brand-gold underline-offset-4 transition-colors dark:text-sky-300 dark:hover:text-sky-200 dark:decoration-sky-400"
          >
            <span>Explore All Collectible Frames in Rewards Catalog</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* ─── How it works ────────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 sm:px-6 lg:px-8 py-12 sm:py-20 border-t border-slate-200/80 dark:border-white/[0.08]">
        <div className="text-center mb-10 sm:mb-14">
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
            {howItWorks.title}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-slate-500">{howItWorks.subtitle}</p>
        </div>

        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {/* Connector line for desktop */}
          <div className="hidden md:block absolute top-14 left-[calc(16.67%+1rem)] right-[calc(16.67%+1rem)] h-px bg-gradient-to-r from-brand-gold/30 via-brand-gold/60 to-brand-gold/30 dark:from-sky-500/20 dark:via-sky-400/40 dark:to-sky-500/20" />

          {howItWorks.steps
            .map((st, i) => ({
              n: String(i + 1).padStart(2, "0"),
              t: st.title,
              d: rates.text(st.description),
            }))
            .map((step) => (
              <div
                key={step.n}
                className="card-iso-3d rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-8 relative group dark:bg-[#18233B] dark:border-white/[0.08]"
              >
                <div className="size-12 sm:size-14 rounded-2xl bg-brand-navy text-brand-gold grid place-items-center font-serif text-xl sm:text-2xl font-bold mb-5 shadow-sm border border-brand-navy/15 group-hover:scale-105 transition-transform dark:bg-sky-600 dark:text-white dark:border-sky-400/30">
                  {step.n}
                </div>
                <h3 className="font-serif text-lg sm:text-xl font-bold text-brand-navy">
                  {step.t}
                </h3>
                <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">{step.d}</p>
              </div>
            ))}
        </div>
      </section>

      {/* ─── MoE Subject Library with Academic Track Tabs ────────────── */}
      <section className="mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200 mb-2">
              <BookOpen className="size-3.5 text-emerald-600" />
              Based on the MoE freshman curriculum
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
              Freshman Curriculum Library
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Course books and reading-time tracking across academic streams.
            </p>
          </div>
          <Link
            to="/library"
            className="text-xs sm:text-sm font-bold text-brand-navy underline decoration-brand-gold underline-offset-4 hover:text-brand-gold transition-colors shrink-0 dark:text-sky-300 dark:decoration-sky-400 dark:hover:text-sky-200"
          >
            Explore Complete Library ({stats.bookCount} Available) →
          </Link>
        </div>

        {/* Academic Stream Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-8 border-b border-slate-200/80 dark:border-white/[0.08] pb-3">
          {[
            { id: "all", label: "Featured Books", count: "Top 6" },
            {
              id: "natural",
              label: "Natural Science & Engineering",
              count: "Phys, Chem, Math, Bio",
            },
            { id: "social", label: "Social Science", count: "Geo, Psych, Anthro" },
            {
              id: "common",
              label: "Common Freshman Courses",
              count: "Logic, English I & II, Civics, Fitness",
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedTrack(tab.id)}
              className={cn(
                "rounded-xl px-4 py-2 text-xs font-bold transition-all border flex items-center gap-2",
                selectedTrack === tab.id
                  ? "bg-brand-navy text-white border-brand-navy shadow-sm dark:bg-sky-600 dark:border-sky-500"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900 dark:bg-[#18233B] dark:text-slate-200 dark:border-white/[0.08] dark:hover:bg-[#1e2c4a] dark:hover:text-white",
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-mono",
                  selectedTrack === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-500 dark:bg-[#111A2E] dark:text-slate-300",
                )}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Dynamic Book Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4 sm:gap-5 xl:gap-6">
          {filteredSubjects.slice(0, selectedTrack === "all" ? 6 : 12).map((b) => {
            const bookId = getBookIdByShort(b.short);
            const matchedBook = books.find((lb) => lb.id === bookId);
            const coverUrl = matchedBook?.coverUrl;
            const inner = (
              <>
                <div className="mb-4 transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-[1.02]">
                  <BookCover short={b.short} id={bookId} name={b.name} coverUrl={coverUrl} />
                </div>
                <h3 className="text-sm font-bold leading-tight group-hover:text-brand-navy transition-colors">
                  {b.name}
                </h3>
                {matchedBook && (
                  <p className="text-xs text-slate-500 mt-1">{matchedBook.pages} pages</p>
                )}
              </>
            );
            return bookId ? (
              <Link
                key={b.name}
                to="/library/read/$bookId"
                params={{ bookId }}
                className="group block rounded-xl ring-1 ring-black/5 hover:shadow-xl transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy"
              >
                {inner}
              </Link>
            ) : (
              <Link
                key={b.name}
                to="/library"
                className="group block rounded-xl ring-1 ring-black/5 hover:shadow-xl transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy"
              >
                {inner}
              </Link>
            );
          })}
        </div>
      </section>

      {/* ─── Exit Exam Mock Simulation CTA with Interactive Challenge ─ */}
      <section className="bg-gradient-to-b from-white/88 via-sky-50/82 to-blue-100/70 dark:from-[#111A2E] dark:via-[#111A2E] dark:to-[#111A2E] py-20 text-slate-900 dark:text-white relative overflow-hidden border-y border-sky-200/80 dark:border-white/[0.08]">
        <div
          className="pointer-events-none absolute inset-0 opacity-70 dark:opacity-35"
          style={{ backgroundImage: "var(--s2e-pattern)" }}
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-sky-300/25 dark:bg-sky-500/[0.07] blur-3xl" />

        <div className="mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 sm:px-6 lg:px-8 flex flex-col items-center text-center relative z-10">
          <div className="size-16 rounded-2xl bg-sky-100 dark:bg-white/10 flex items-center justify-center mb-6 ring-1 ring-sky-200 dark:ring-white/20 shadow-md">
            <ClipboardList className="size-8 text-sky-600 dark:text-sky-400" />
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold mb-4 max-w-3xl text-slate-900 dark:text-white">
            {exitExam.headline}
          </h2>
          <p className="text-slate-600 dark:text-slate-300 text-base sm:text-lg mb-8 max-w-2xl leading-relaxed">
            {exitExam.description}
          </p>

          <div className="flex flex-col sm:flex-row gap-4 mb-2">
            <Link
              to="/exams"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-4 font-bold text-white transition-all hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-sky-500/25"
            >
              <span>{exitExam.primaryLabel}</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/exams/mistakes"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-white/10 hover:bg-sky-50 dark:hover:bg-white/15 px-7 py-4 font-bold text-sky-900 dark:text-white transition-all border border-sky-200 dark:border-white/20 hover:-translate-y-0.5 active:translate-y-0 shadow-xs"
            >
              <span>{exitExam.secondaryLabel}</span>
            </Link>
          </div>

          {/* Interactive Live Challenge Component */}
          <ExitExamQuickChallenge />

          <div className="mt-12 flex flex-wrap items-center justify-center gap-6 md:gap-10 text-sm text-slate-600 dark:text-slate-300">
            {exitExam.highlights
              .filter((f) => f.trim().length > 0)
              .map((f, idx) => (
                <div key={`${f}-${idx}`} className="flex items-center gap-2 font-medium">
                  <span className="text-sky-600 dark:text-sky-400 font-bold">✓</span> {f}
                </div>
              ))}
          </div>
        </div>
      </section>

      {/* ─── National Leaderboard Teaser ─────────────────────────────── */}
      <section className="mx-auto max-w-4xl lg:max-w-5xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <Trophy className="size-5 text-brand-gold" />
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
            National Top Scholars
          </h2>
        </div>
        <p className="text-slate-500 text-sm mb-5">
          Rankings come from XP students have earned. Sign in to see where you stand.
        </p>
        <Link
          to="/leaderboard"
          className="inline-flex items-center gap-2 text-sm font-bold text-brand-navy dark:text-sky-300 hover:text-brand-gold dark:hover:text-sky-200 underline decoration-brand-gold dark:decoration-sky-400 underline-offset-4 transition-colors"
        >
          <span>View Full National & University Leaderboards</span>
          <ArrowRight className="size-4" />
        </Link>
      </section>

      {/* ─── Student Testimonials ───────────────────────────────────── */}
      {testimonials.items.length > 0 && (
        <section className="mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24 border-t border-slate-200/80 dark:border-white/[0.08] pt-16">
          <div className="text-center mb-12">
            {testimonials.badge && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-800 mb-3 dark:border-sky-400/25 dark:bg-sky-500/10 dark:text-sky-300">
                <span className="size-1.5 rounded-full bg-amber-500 dark:bg-sky-400" />
                {testimonials.badge}
              </span>
            )}
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
              {testimonials.title}
            </h2>
            {testimonials.subtitle && (
              <p className="mt-2 text-sm text-slate-500">{testimonials.subtitle}</p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 xl:gap-6">
            {testimonials.items.map((t) => (
              <div
                key={t.id}
                className="card-iso-3d min-w-0 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between hover:shadow-lg transition-all dark:border-white/[0.08] dark:bg-[#18233B]"
              >
                <div>
                  <div className="flex gap-1 text-amber-400 mb-3">
                    {Array.from({ length: Math.min(5, Math.max(1, t.rating)) }).map((_, i) => (
                      <Star key={i} className="size-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed italic">"{t.quote}"</p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-brand-navy">{t.author}</p>
                    <p className="text-[11px] text-slate-500">{t.university}</p>
                    <p className="text-[10px] text-slate-400">{t.department}</p>
                  </div>
                  {testimonials.cardBadge && (
                    <div className="shrink-0 text-right">
                      <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 dark:text-sky-300 dark:bg-sky-500/15 dark:border-sky-400/25">
                        {testimonials.cardBadge}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ─── FAQ Section ─────────────────────────────────────────────── */}
      <section className="mx-auto max-w-3xl lg:max-w-4xl px-4 sm:px-6 lg:px-8 pb-20 sm:pb-28">
        <div className="text-center mb-10">
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
            {faqSection.title}
          </h2>
          {faqSection.subtitle && (
            <p className="mt-2 text-sm text-slate-500">{faqSection.subtitle}</p>
          )}
        </div>
        <FaqList faqs={faqs} />
      </section>

      {/* ─── Final CTA Banner ────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl 2xl:max-w-7xl px-4 sm:px-6 lg:px-8 pb-16">
        <div className="rounded-3xl bg-gradient-to-br from-white via-sky-50 to-blue-100/90 dark:from-[#111A2E] dark:via-[#111A2E] dark:to-[#111A2E] p-8 sm:p-12 text-slate-900 dark:text-white text-center shadow-xl relative overflow-hidden border border-sky-200/90 dark:border-white/[0.08]">
          <div className="pointer-events-none absolute -right-20 -bottom-20 size-64 bg-sky-300/25 dark:bg-sky-500/[0.07] rounded-full blur-3xl" />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 dark:bg-white/10 text-xs font-semibold text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-white/10 mb-4">
            <GraduationCap className="size-3.5" />
            {finalCta.badge}
          </span>
          <h2 className="font-serif text-2xl sm:text-4xl font-bold mb-3 tracking-tight text-slate-900 dark:text-white">
            {finalCta.headline}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto mb-8 leading-relaxed">
            {finalCta.description}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
            {!showLoggedIn && (
              <Link
                to="/register"
                search={{ ref: undefined, redirect: undefined }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-4 font-bold text-white transition-all hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-sky-500/25"
              >
                <span>{finalCta.primaryLabel}</span>
                <ArrowRight className="size-4" />
              </Link>
            )}
            <Link
              to="/library"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-white/10 hover:bg-sky-50 dark:hover:bg-white/15 px-6 py-4 font-bold text-sky-900 dark:text-white transition-all border border-sky-200 dark:border-white/15 shadow-xs"
            >
              <span>{finalCta.secondaryLabel}</span>
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

function FaqList({ faqs }: { faqs: FaqEntry[] }) {
  const rates = useLiveRates();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#18233B]">
      {faqs.map((faq, i) => (
        <div key={faq.id}>
          <button
            type="button"
            onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04]"
          >
            <span className="font-semibold text-brand-navy text-sm sm:text-base">{faq.q}</span>
            <ChevronDown
              className={`size-5 shrink-0 text-slate-400 transition-transform duration-200 ${open === i ? "rotate-180" : ""}`}
            />
          </button>
          {open === i && (
            <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed animate-in fade-in-0 slide-in-from-top-1 duration-200">
              {rates.text(faq.a)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
